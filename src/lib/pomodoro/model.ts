/**
 * The Pomodoro timer as pure functions: a run's state in, the next state
 * (and what happened) out. No clock and no storage, so every rule is
 * testable; the floating button (components/shell/pomodoro.tsx) feeds it
 * `Date.now()` and keeps the state in localStorage (lib/pomodoro/store.ts).
 *
 * A cycle: focus, short break, focus, short break … and after every
 * `every`-th focus a long break instead. Time is kept as an end timestamp
 * while running, so it stays right across reloads, sleeping tabs and
 * several tabs at once.
 */

export type Phase = "fokus" | "istirahat" | "panjang";

export const PHASES: readonly Phase[] = ["fokus", "istirahat", "panjang"];

export const PHASE_LABELS: Record<Phase, string> = {
  fokus: "Fokus",
  istirahat: "Istirahat",
  panjang: "Istirahat panjang",
};

/** Where the button sits. */
export type Corner = "kanan-bawah" | "kiri-bawah" | "kanan-atas" | "kiri-atas";

export type Settings = {
  /** Minutes per phase. */
  fokus: number;
  istirahat: number;
  panjang: number;
  /** A long break after this many focus sessions. */
  every: number;
  /** The next phase starts by itself when one ends. */
  autoStart: boolean;
  sound: boolean;
  /** A system notification when a phase ends while the tab is hidden (needs the browser's permission). */
  notify: boolean;
  corner: Corner;
};

/** The classic Pomodoro: 25 minutes of focus, 5 of rest, 15 after every fourth. */
export const DEFAULT_SETTINGS: Settings = {
  fokus: 25,
  istirahat: 5,
  panjang: 15,
  every: 4,
  autoStart: false,
  sound: true,
  notify: false,
  corner: "kanan-bawah",
};

/** Bounds of the settings (minutes; sessions). */
export const LIMITS = {
  fokus: [1, 180],
  istirahat: [1, 60],
  panjang: [1, 90],
  every: [2, 8],
} as const;

/** A focus phase that ran at least this long is logged even when cut short. */
export const MIN_LOGGED_MS = 60_000;

export type Status = "idle" | "running" | "paused";

export type Run = {
  phase: Phase;
  /** Focus sessions finished in this cycle (0 … every − 1). */
  round: number;
  status: Status;
  /** While running: when the phase ends (ms since epoch). */
  endsAt: number | null;
  /** While idle or paused: what is left (ms). */
  left: number;
  /** The phase being run, for the log: its id, when it first started, how long it has run without pauses. */
  runId: string | null;
  startedAt: number | null;
  ranMs: number;
  /** While running: when it last started or resumed. */
  resumedAt: number | null;
};

/** One focus session, as it goes to the database (pomodoro_sessions). */
export type SessionLog = {
  id: string;
  started_at: string;
  ended_at: string;
  planned_minutes: number;
  focus_seconds: number;
  completed: boolean;
};

export type Transition = { ended: Phase; next: Phase; log: SessionLog | null; completed: boolean };

export const durationOf = (phase: Phase, settings: Settings) => settings[phase] * 60_000;

/** A fresh phase, waiting to start. */
export function idleRun(phase: Phase, round: number, settings: Settings): Run {
  return { phase, round, status: "idle", endsAt: null, left: durationOf(phase, settings), runId: null, startedAt: null, ranMs: 0, resumedAt: null };
}

export const initialRun = (settings: Settings) => idleRun("fokus", 0, settings);

/** Milliseconds left at `now`. */
export function remaining(run: Run, now: number): number {
  return run.status === "running" && run.endsAt !== null ? Math.max(0, run.endsAt - now) : run.left;
}

/** How far through the phase (0 … 1). */
export function progress(run: Run, settings: Settings, now: number): number {
  const total = durationOf(run.phase, settings);
  return total > 0 ? Math.min(1, Math.max(0, 1 - remaining(run, now) / total)) : 0;
}

/** "24:05", rounded up so it shows 25:00 at the start and 00:01 in the last second. */
export function clock(ms: number): string {
  const seconds = Math.ceil(Math.max(0, ms) / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export function start(run: Run, now: number, id: string): Run {
  if (run.status === "running") return run;
  if (run.status === "paused") return { ...run, status: "running", endsAt: now + run.left, resumedAt: now };
  return { ...run, status: "running", endsAt: now + run.left, runId: id, startedAt: now, ranMs: 0, resumedAt: now };
}

export function pause(run: Run, now: number): Run {
  if (run.status !== "running" || run.endsAt === null) return run;
  return { ...run, status: "paused", left: Math.max(0, run.endsAt - now), endsAt: null, ranMs: run.ranMs + Math.max(0, now - (run.resumedAt ?? now)), resumedAt: null };
}

/** How long the phase has run by `now`, pauses left out. */
function ranBy(run: Run, now: number): number {
  return run.ranMs + (run.status === "running" && run.resumedAt !== null ? Math.max(0, now - run.resumedAt) : 0);
}

/** The log of a focus phase that ends at `at` (null for breaks, and for focus too short to count). */
function logOf(run: Run, settings: Settings, at: number, completed: boolean): SessionLog | null {
  if (run.phase !== "fokus" || run.runId === null || run.startedAt === null) return null;
  const ran = Math.min(ranBy(run, at), at - run.startedAt);
  if (!completed && ran < MIN_LOGGED_MS) return null;
  return {
    id: run.runId,
    started_at: new Date(run.startedAt).toISOString(),
    ended_at: new Date(at).toISOString(),
    planned_minutes: settings.fokus,
    focus_seconds: Math.max(1, Math.round(ran / 1000)),
    completed,
  };
}

/** What follows a phase, and the cycle's round after it. */
export function following(phase: Phase, round: number, settings: Settings): { phase: Phase; round: number } {
  if (phase !== "fokus") return { phase: "fokus", round: phase === "panjang" ? 0 : round };
  const done = round + 1;
  return done >= settings.every ? { phase: "panjang", round: done } : { phase: "istirahat", round: done };
}

/**
 * Ends the current phase at `at` (because its time is up, or because you
 * skipped it) and sets up the next one: running from `at` when it should
 * start by itself, else waiting.
 */
function finish(run: Run, settings: Settings, at: number, completed: boolean, nextId: () => string): { run: Run; transition: Transition } {
  const log = logOf(run, settings, at, completed);
  const next = following(run.phase, run.round, settings);
  const waiting = idleRun(next.phase, next.round, settings);
  const auto = completed && settings.autoStart;
  return {
    run: auto ? start(waiting, at, nextId()) : waiting,
    transition: { ended: run.phase, next: next.phase, log, completed },
  };
}

/**
 * Moves time on: every phase whose end has passed is finished (several, if
 * the tab slept through them with "Mulai otomatis" on).
 */
export function advance(run: Run, settings: Settings, now: number, nextId: () => string): { run: Run; transitions: Transition[] } {
  const transitions: Transition[] = [];
  let current = run;
  // A bound, not a limit anyone reaches: a day of 1-minute phases.
  for (let i = 0; i < 1440 && current.status === "running" && current.endsAt !== null && current.endsAt <= now; i++) {
    const done = finish(current, settings, current.endsAt, true, nextId);
    transitions.push(done.transition);
    current = done.run;
  }
  return { run: current, transitions };
}

/** "Lewati": ends this phase now (a focus that ran a minute or more is logged as cut short) and waits at the next. */
export function skip(run: Run, settings: Settings, now: number): { run: Run; transition: Transition } {
  return finish(run, settings, now, false, () => "");
}

/** "Ulang": the same phase from the top, waiting. A focus that ran a minute or more is logged as cut short. */
export function reset(run: Run, settings: Settings, now: number): { run: Run; log: SessionLog | null } {
  const log = run.status === "idle" ? null : logOf(run, settings, now, false);
  return { run: idleRun(run.phase, run.round, settings), log };
}

/** Picks a phase by hand (the tabs in the panel): it waits, full length. */
export function choose(run: Run, settings: Settings, phase: Phase, now: number): { run: Run; log: SessionLog | null } {
  const log = run.status === "idle" ? null : logOf(run, settings, now, false);
  return { run: idleRun(phase, run.round, settings), log };
}

/** New settings: a waiting phase takes its new length at once; a running or paused one keeps its own. */
export function withSettings(run: Run, settings: Settings): Run {
  const round = Math.min(run.round, settings.every);
  return run.status === "idle" ? idleRun(run.phase, round, settings) : { ...run, round };
}

/** Settings read back from storage: anything missing or out of bounds falls back. */
export function cleanSettings(value: unknown): Settings {
  const input = (value && typeof value === "object" ? value : {}) as Partial<Record<keyof Settings, unknown>>;
  const minutes = (key: keyof typeof LIMITS) => {
    const n = Number(input[key]);
    const [min, max] = LIMITS[key];
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : DEFAULT_SETTINGS[key];
  };
  const flag = (key: "autoStart" | "sound" | "notify") => (typeof input[key] === "boolean" ? (input[key] as boolean) : DEFAULT_SETTINGS[key]);
  const corners: Corner[] = ["kanan-bawah", "kiri-bawah", "kanan-atas", "kiri-atas"];
  return {
    fokus: minutes("fokus"),
    istirahat: minutes("istirahat"),
    panjang: minutes("panjang"),
    every: minutes("every"),
    autoStart: flag("autoStart"),
    sound: flag("sound"),
    notify: flag("notify"),
    corner: corners.includes(input.corner as Corner) ? (input.corner as Corner) : DEFAULT_SETTINGS.corner,
  };
}

/** A run read back from storage: anything that does not hold together starts over. */
export function cleanRun(value: unknown, settings: Settings): Run {
  const r = (value && typeof value === "object" ? value : null) as Partial<Run> | null;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  if (!r || !PHASES.includes(r.phase as Phase) || !["idle", "running", "paused"].includes(r.status as string)) return initialRun(settings);
  const status = r.status as Status;
  const endsAt = num(r.endsAt);
  if (status === "running" && endsAt === null) return initialRun(settings);
  return {
    phase: r.phase as Phase,
    round: Math.min(Math.max(0, Math.round(num(r.round) ?? 0)), settings.every),
    status,
    endsAt: status === "running" ? endsAt : null,
    left: Math.max(0, num(r.left) ?? durationOf(r.phase as Phase, settings)),
    runId: typeof r.runId === "string" ? r.runId : null,
    startedAt: num(r.startedAt),
    ranMs: Math.max(0, num(r.ranMs) ?? 0),
    resumedAt: status === "running" ? num(r.resumedAt) : null,
  };
}
