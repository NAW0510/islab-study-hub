"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Pause, Play, RotateCcw, Settings2, SkipForward, Timer, X } from "lucide-react";
import { logPomodoroSessions } from "@/lib/actions/pomodoro";
import {
  advance,
  choose,
  cleanSettings,
  clock,
  durationOf,
  LIMITS,
  PHASE_LABELS,
  PHASES,
  pause,
  progress,
  remaining,
  reset,
  skip,
  start,
  withSettings,
  type Corner,
  type Phase,
  type Settings,
  type Transition,
} from "@/lib/pomodoro/model";
import { readState, todayOf, updateState, usePomodoro, withLogs, writeState, type PomodoroState } from "@/lib/pomodoro/store";
import { cn } from "@/lib/utils";

/**
 * The Pomodoro timer: a round button in a corner of every page (drag it to
 * another corner), with a ring that fills as the phase runs, red for focus,
 * green for a break, blue for the long break. Pressing it opens the panel:
 * the time, Mulai/Jeda, Ulang, Lewati, the phase, the cycle, today's tally,
 * and the settings. Spec: docs/SPEC_POMODORO.md.
 *
 * The state lives in localStorage (lib/pomodoro/store.ts), so the timer
 * carries on across pages, reloads and tabs. Finished focus sessions are
 * queued there and sent to the database (pomodoro_sessions) for the
 * Dashboard; whatever cannot be sent now (offline) is sent later.
 */

const newId = () => crypto.randomUUID();
/** The prefix the timer puts in the tab's title while it runs ("24:13 Fokus · "). */
const TITLE_PREFIX = /^(?:⏸ )?\d{2,3}:\d{2} (?:Fokus|Istirahat panjang|Istirahat) · /;
const DRAG_START_PX = 6;
const NOTICE_MS = 8000;

// ── Sound ────────────────────────────────────────────────────────────────

let audio: AudioContext | null = null;

/** Browsers only let a page make sound after you press something on it; the timer's own buttons do. */
function unlockAudio() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
  } catch {
    audio = null;
  }
}

/** A short chime made on the spot (no sound file): rising back to focus, falling into a break. */
function chime(next: Phase) {
  if (!audio || audio.state !== "running") return;
  const notes = next === "fokus" ? [523.25, 659.25, 783.99] : [783.99, 659.25, 523.25];
  const t0 = audio.currentTime + 0.02;
  notes.forEach((frequency, i) => {
    if (!audio) return;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = "sine";
    osc.frequency.value = frequency;
    const t = t0 + i * 0.18;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.16, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + 0.85);
  });
}

// ── Sending sessions ─────────────────────────────────────────────────────

let flushing = false;

/**
 * Sends the queued focus sessions. A batch the database refuses outright is
 * sent one by one and whatever it still refuses is dropped (a session paused
 * for days, say), so one bad session never blocks the rest. Any other
 * failure (offline, the database unreachable) keeps them for the next try.
 */
async function flush(onSaved: () => void) {
  if (flushing) return;
  const batch = readState().pending.slice(0, 50);
  if (batch.length === 0) return;
  flushing = true;
  try {
    const done = new Set<string>();
    const result = await logPomodoroSessions(batch);
    if (!result) batch.forEach((log) => done.add(log.id));
    else if ("rejected" in result) {
      for (const log of batch) {
        const single = await logPomodoroSessions([log]);
        if (!single || "rejected" in single) done.add(log.id);
      }
    }
    if (done.size === 0) return;
    updateState((state) => ({ ...state, pending: state.pending.filter((p) => !done.has(p.id)) }));
    onSaved();
  } catch {
    // offline, or the app was just updated: kept for the next try
  } finally {
    flushing = false;
  }
}

/** Changes the stored state as of this moment, and says which moment that was. */
function changeNow(change: (state: PomodoroState, now: number) => PomodoroState): number {
  const now = Date.now();
  updateState((state) => change(state, now));
  return now;
}

function noticeFor(transition: Transition, settings: Settings): string {
  if (transition.ended !== "fokus") return "Istirahat selesai. Waktunya fokus.";
  const kind = transition.next === "panjang" ? "Istirahat panjang" : "Istirahat";
  return `Fokus selesai. ${kind} ${settings[transition.next]} menit.`;
}

// ── The button and its panel ─────────────────────────────────────────────

export function Pomodoro() {
  const state = usePomodoro();
  const { settings, run } = state;
  const router = useRouter();
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  const rootRef = useRef<HTMLDivElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"timer" | "settings">("timer");
  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  // The Dashboard shows the sessions; refresh it when one was just saved while you are on it.
  const onSaved = useCallback(() => {
    if (pathRef.current === "/") router.refresh();
  }, [router]);

  const announce = useCallback((transition: Transition, current: Settings) => {
    const message = noticeFor(transition, current);
    setNotice(message);
    if (current.sound) chime(transition.next);
    if (current.notify && document.visibilityState === "hidden" && "Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(transition.ended === "fokus" ? "Fokus selesai" : "Istirahat selesai", { body: message, tag: "pomodoro" });
      } catch {
        // some browsers only notify from a service worker; the chime and the title still tell
      }
    }
  }, []);

  /** Moves time on: finishes phases whose time is up, logs and announces them. */
  const tick = useCallback(() => {
    const current = readState();
    const t = Date.now();
    setNow(t);
    const { run: next, transitions } = advance(current.run, current.settings, t, newId);
    if (transitions.length === 0) return;
    writeState(withLogs({ ...current, run: next }, transitions.flatMap((tr) => (tr.log ? [tr.log] : []))));
    announce(transitions[transitions.length - 1], current.settings);
    void flush(onSaved);
  }, [announce, onSaved]);

  // While it runs: a tick on every whole second, and one timer at the very end (hidden tabs throttle loops, less so a single timer).
  useEffect(() => {
    if (run.status !== "running" || run.endsAt === null) return;
    let timer = 0;
    const loop = () => {
      tick();
      timer = window.setTimeout(loop, Math.max(50, (remaining(readState().run, Date.now()) % 1000) + 20));
    };
    loop();
    const end = window.setTimeout(tick, Math.max(0, run.endsAt - Date.now()) + 30);
    const onVisible = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(end);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [run.status, run.endsAt, tick]);

  // Sessions left unsent (offline, a closed tab): send them now and whenever the network is back.
  useEffect(() => {
    void flush(onSaved);
    const onOnline = () => void flush(onSaved);
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [onSaved]);

  // The time in the tab's title while it runs or waits paused; Next sets a fresh title on every page, the next tick puts it back.
  useEffect(() => {
    const base = document.title.replace(TITLE_PREFIX, "");
    document.title =
      run.status === "idle" ? base : `${run.status === "paused" ? "⏸ " : ""}${clock(remaining(run, now))} ${PHASE_LABELS[run.phase]} · ${base}`;
  }, [run, now, pathname]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // The panel closes with Escape or a press elsewhere.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      fabRef.current?.focus();
    };
    const onDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  // ── What the buttons do ──
  const toggleRun = () => {
    unlockAudio();
    setNow(changeNow((s, t) => ({ ...s, run: s.run.status === "running" ? pause(s.run, t) : start(s.run, t, newId()) })));
  };
  const restart = () => {
    setNow(
      changeNow((s, t) => {
        const r = reset(s.run, s.settings, t);
        return withLogs({ ...s, run: r.run }, r.log ? [r.log] : []);
      }),
    );
    void flush(onSaved);
  };
  const next = () => {
    setNow(
      changeNow((s, t) => {
        const r = skip(s.run, s.settings, t);
        return withLogs({ ...s, run: r.run }, r.transition.log ? [r.transition.log] : []);
      }),
    );
    void flush(onSaved);
  };
  const pick = (phase: Phase) => {
    if (phase === run.phase) return;
    setNow(
      changeNow((s, t) => {
        const r = choose(s.run, s.settings, phase, t);
        return withLogs({ ...s, run: r.run }, r.log ? [r.log] : []);
      }),
    );
    void flush(onSaved);
  };
  const setSettings = (patch: Partial<Settings>) =>
    updateState((s) => {
      const merged = cleanSettings({ ...s.settings, ...patch });
      return { ...s, settings: merged, run: withSettings(s.run, merged) };
    });

  // ── Dragging the button to another corner ──
  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    dragRef.current = { x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < DRAG_START_PX) return;
    if (!d.moved) setOpen(false);
    d.moved = true;
    setDrag({ x: dx, y: dy });
  };
  const onPointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d?.moved) return;
    suppressClick.current = true;
    setDrag(null);
    const corner = `${event.clientX < window.innerWidth / 2 ? "kiri" : "kanan"}-${event.clientY < window.innerHeight / 2 ? "atas" : "bawah"}` as Corner;
    setSettings({ corner });
  };

  const left = remaining(run, now);
  const started = run.status !== "idle" || left < durationOf(run.phase, settings);
  const today = todayOf(state);
  const session = Math.min(settings.every, run.phase === "fokus" ? run.round + 1 : run.round);
  const label = `Pomodoro: ${PHASE_LABELS[run.phase]} ${clock(left)}${run.status === "paused" ? ", dijeda" : run.status === "running" ? " tersisa" : ""}`;

  return (
    <div ref={rootRef} className="pomodoro print:hidden" data-corner={settings.corner} data-phase={run.phase} data-status={run.status}>
      {open && (
        <section id={panelId} role="dialog" aria-label="Pomodoro" className="pomodoro-panel card">
          <div className="flex items-center justify-between gap-2">
            <p className="eyebrow text-text">{view === "timer" ? "Pomodoro" : "Pengaturan Pomodoro"}</p>
            <span className="-mr-1.5 flex">
              <button
                type="button"
                className="icon-btn size-8"
                aria-pressed={view === "settings"}
                aria-label={view === "settings" ? "Kembali ke timer" : "Pengaturan"}
                title={view === "settings" ? "Kembali ke timer" : "Pengaturan"}
                onClick={() => setView((v) => (v === "timer" ? "settings" : "timer"))}
              >
                <Settings2 className="size-4" />
              </button>
              <button type="button" className="icon-btn size-8" aria-label="Tutup Pomodoro" onClick={() => setOpen(false)}>
                <X className="size-4" />
              </button>
            </span>
          </div>

          {view === "timer" ? (
            <>
              <div className="segmented segmented-sm mt-3 flex w-full" role="group" aria-label="Fase">
                {PHASES.map((phase) => (
                  <button key={phase} type="button" aria-pressed={run.phase === phase} className="segmented-item flex-1" onClick={() => pick(phase)}>
                    {phase === "panjang" ? "Panjang" : PHASE_LABELS[phase]}
                  </button>
                ))}
              </div>
              <p className="display mt-5 text-center text-[3.5rem] leading-none tabular-nums">{clock(left)}</p>
              <div className="mt-3 flex items-center justify-center gap-2 text-xs text-muted">
                <span className="flex gap-1" aria-hidden="true">
                  {Array.from({ length: settings.every }, (_, i) => (
                    <span key={i} className="pomodoro-dot" data-done={i < run.round || undefined} data-now={(run.phase === "fokus" && i === run.round) || undefined} />
                  ))}
                </span>
                <span>
                  Sesi {session} dari {settings.every}
                </span>
              </div>
              <div className="mt-5 flex items-center justify-center gap-2">
                <button type="button" className="icon-btn" aria-label="Ulang fase ini" title="Ulang fase ini" disabled={!started} onClick={restart}>
                  <RotateCcw className="size-4" />
                </button>
                <button type="button" className="btn btn-primary min-w-28" onClick={toggleRun}>
                  {run.status === "running" ? <Pause className="size-4" /> : <Play className="size-4" />}
                  {run.status === "running" ? "Jeda" : run.status === "paused" ? "Lanjut" : "Mulai"}
                </button>
                <button type="button" className="icon-btn" aria-label="Lewati ke fase berikutnya" title="Lewati ke fase berikutnya" onClick={next}>
                  <SkipForward className="size-4" />
                </button>
              </div>
              <p className="mt-5 border-t border-border pt-3 text-xs text-muted">
                Hari ini: {today.sessions} sesi · {Math.round(today.seconds / 60)} menit fokus
                {state.pending.length > 0 && ` · ${state.pending.length} menunggu tersimpan`}
              </p>
            </>
          ) : (
            <PomodoroSettings settings={settings} onChange={setSettings} />
          )}
        </section>
      )}

      {notice && !open && (
        <p className="pomodoro-bubble" aria-hidden="true">
          {notice}
        </p>
      )}

      <button
        ref={fabRef}
        type="button"
        className="pomodoro-fab"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title="Pomodoro (geser ke pojok lain)"
        data-dragging={drag ? "" : undefined}
        style={drag ? { transform: `translate(${drag.x}px, ${drag.y}px)` } : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          dragRef.current = null;
          setDrag(null);
        }}
        onClick={() => {
          if (suppressClick.current) {
            suppressClick.current = false;
            return;
          }
          unlockAudio();
          setNow(Date.now());
          setView("timer");
          setOpen((o) => !o);
        }}
      >
        <svg viewBox="0 0 56 56" className="pomodoro-ring" aria-hidden="true">
          <circle cx="28" cy="28" r="25" className="pomodoro-track" />
          <circle cx="28" cy="28" r="25" className="pomodoro-progress" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - progress(run, settings, now)} />
        </svg>
        {started ? <span className="pomodoro-time">{clock(left)}</span> : <Timer className="size-5" aria-hidden="true" />}
      </button>

      <p className="sr-only" aria-live="polite">
        {notice}
      </p>
    </div>
  );
}

// ── Settings ─────────────────────────────────────────────────────────────

const CORNERS: { value: Corner; label: string }[] = [
  { value: "kanan-bawah", label: "Kanan bawah" },
  { value: "kiri-bawah", label: "Kiri bawah" },
  { value: "kanan-atas", label: "Kanan atas" },
  { value: "kiri-atas", label: "Kiri atas" },
];

function PomodoroSettings({ settings, onChange }: { settings: Settings; onChange: (patch: Partial<Settings>) => void }) {
  const [denied, setDenied] = useState(false);

  async function toggleNotify(on: boolean) {
    if (!on) return onChange({ notify: false });
    if (!("Notification" in window)) return setDenied(true);
    const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    setDenied(permission !== "granted");
    onChange({ notify: permission === "granted" });
  }

  return (
    <div className="mt-3 space-y-3 text-sm">
      <div className="grid grid-cols-3 gap-2">
        <NumberField label="Fokus" unit="menit" value={settings.fokus} range={LIMITS.fokus} onCommit={(v) => onChange({ fokus: v })} />
        <NumberField label="Istirahat" unit="menit" value={settings.istirahat} range={LIMITS.istirahat} onCommit={(v) => onChange({ istirahat: v })} />
        <NumberField label="Panjang" unit="menit" value={settings.panjang} range={LIMITS.panjang} onCommit={(v) => onChange({ panjang: v })} />
      </div>
      <NumberField label="Istirahat panjang setiap" unit="sesi fokus" value={settings.every} range={LIMITS.every} onCommit={(v) => onChange({ every: v })} inline />
      <div className="space-y-2 border-t border-border pt-3">
        <Check label="Mulai fase berikutnya otomatis" checked={settings.autoStart} onChange={(v) => onChange({ autoStart: v })} />
        <Check label="Bunyi saat fase selesai" checked={settings.sound} onChange={(v) => onChange({ sound: v })} />
        <Check label="Notifikasi saat tab lain terbuka" checked={settings.notify} onChange={(v) => void toggleNotify(v)} />
        {denied && <p className="hint">Browser tidak mengizinkan notifikasi. Bunyi dan judul tab tetap memberi tahu.</p>}
      </div>
      <div className="border-t border-border pt-3">
        <label className="label" htmlFor="pomodoro-corner">
          Posisi tombol
        </label>
        <select id="pomodoro-corner" className="input" value={settings.corner} onChange={(e) => onChange({ corner: e.target.value as Corner })}>
          {CORNERS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <p className="hint">Atau geser tombolnya ke pojok lain.</p>
      </div>
      <p className="text-xs text-muted">Waktu yang sedang berjalan tetap; panjang baru berlaku di fase berikutnya.</p>
    </div>
  );
}

/** A number that is applied when you leave the field or press Enter, so typing "45" never passes through "4". */
function NumberField({
  label,
  unit,
  value,
  range,
  onCommit,
  inline = false,
}: {
  label: string;
  unit: string;
  value: number;
  range: readonly [number, number];
  onCommit: (value: number) => void;
  inline?: boolean;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const n = Number(draft);
    if (draft.trim() !== "" && Number.isFinite(n)) onCommit(Math.min(range[1], Math.max(range[0], Math.round(n))));
    setDraft(null);
  };
  const input = (
    <input
      id={id}
      type="number"
      inputMode="numeric"
      min={range[0]}
      max={range[1]}
      value={draft ?? String(value)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
      className={cn("input tabular-nums", inline ? "w-16" : "w-full")}
      aria-describedby={`${id}-unit`}
    />
  );
  return inline ? (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm">
        {label}
      </label>
      {input}
      <span id={`${id}-unit`} className="text-xs text-muted">
        {unit}
      </span>
    </div>
  ) : (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {input}
      <span id={`${id}-unit`} className="sr-only">
        {unit}
      </span>
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-(--accent)" />
      <span>{label}</span>
    </label>
  );
}
