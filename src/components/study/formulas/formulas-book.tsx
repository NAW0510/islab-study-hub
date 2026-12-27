"use client";

import "./book.css";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, Hammer, List, Puzzle, X } from "lucide-react";
import { recordPlay } from "@/lib/actions/formulas";
import { callAction } from "@/lib/call-action";
import { weekNumberFor } from "@/lib/report-template";
import { TABLE_CONFIG } from "@/lib/study/formulas/config";
import { nextOf, queueOf, recordsOf } from "@/lib/study/formulas/plays";
import { formulaHtml } from "@/lib/study/formulas/render";
import { clampTurn, columnsFor, turnTo } from "@/lib/study/formulas/sheets";
import { currentScheme, onSchemeChange } from "@/lib/theme";
import type { FormulaPlay, StudyFormula, VocabDomain } from "@/lib/types";
import { cn, todayISO } from "@/lib/utils";
import { domainIndex } from "@/lib/vocab/format";
import { decideWorldMode, probeWebGL2 } from "@/lib/vocab/library/world-mode";
import { asDomainColor, DOMAIN_TONE_CLASS, type DomainColor } from "@/lib/vocab/seed-domains";
import { useToast } from "../../toast";
import { drawFront } from "../../vocab/library/world/card-texture";
import { colorReader, coverColors, fogOf, uiColors, type ColorReader } from "../../vocab/library/world/palette";
import { FormulaButtons, FormulaDetail, PlayLine, useFormulaActions, type TermRef } from "./formula-detail";
import { FormulaSheets, type SheetItem } from "./formula-sheets";
import { loadRebuild, loadTable, loadWorkbench } from "./formulas-load";
import type RebuildComponent from "./rebuild";
import type { FinishedRound } from "./rebuild";
import type { SceneSheet, TableColors, TableScene } from "./table-scene";
import type WorkbenchComponent from "./workbench";

const { ui: UI } = TABLE_CONFIG;
/** The cover's size when no sheet is on screen to measure (a direct visit). */
const SHEET = { width: 560, height: 294 };
const NO_FIELD = "tanpa";
/** The filter for formulas whose last round of "Susun ulang" went badly. */
const REPEAT = "ulang";
/** `?main=mulai`: whichever formula is due. */
const ANY_ROUND = "mulai";
const BOOK_COLOR: DomainColor = "domain-8";

export type FormulasClosing = { to: () => DOMRect | null; done: () => void };

const toCss = (c: readonly number[]) => `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0")).join("")}`;

/** What is open inside the book lives in the address, so Back closes it. */
function go(patch: Record<string, string | null>, how: "push" | "replace") {
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(patch)) {
    if (v) url.searchParams.set(k, v);
    else url.searchParams.delete(k);
  }
  if (how === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

/**
 * The Rumus book, opened over the Perpustakaan: it turns into a crafting
 * table, and the hologram above it holds the formulas.
 *
 *   the collection  every formula on a sheet of glass, newest first; a sheet
 *                   opens its panel (`?rumus=<id>`);
 *   crafting        `?rakit=baru` or `?rakit=<id>`: the camera looks down at
 *                   the table, whose top is the grid (workbench.tsx);
 *   "Susun ulang"   `?main=<id>` (or `mulai`): on the same table, a formula
 *                   taken apart to be put together again (rebuild.tsx).
 *
 * With hardware WebGL2 and motion allowed the table is 3D (table-scene.ts);
 * otherwise the same content stands on a plain backdrop. `from` is where the
 * sheet rested on the shelf; without it the book comes back already open.
 */
export function FormulasBook({
  formulas: stored,
  plays: storedPlays,
  domains,
  terms,
  programStart,
  missing,
  onExit,
  from,
  closing,
  coverMeta,
  onCovered,
  onLifted,
}: {
  formulas: StudyFormula[];
  /** Rounds of "Susun ulang", newest first. */
  plays: FormulaPlay[];
  domains: VocabDomain[];
  terms: TermRef[];
  programStart: string;
  /** The tables are not in this database yet. */
  missing: boolean;
  onExit: () => void;
  from: DOMRect | null;
  closing: FormulasClosing | null;
  coverMeta: string;
  onCovered: (covered: boolean) => void;
  onLifted: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const params = useSearchParams();
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const readerRef = useRef<ColorReader | null>(null);
  const sceneRef = useRef<TableScene | null>(null);
  const [scene, setScene] = useState<TableScene | null>(null);
  const [mode, setMode] = useState<"pending" | "gl" | "dom">("pending");
  const [ready, setReady] = useState(false);
  const [field, setField] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  const [saved, setSaved] = useState<StudyFormula | null>(null);
  const [Workbench, setWorkbench] = useState<typeof WorkbenchComponent | null>(null);
  const [Rebuild, setRebuild] = useState<typeof RebuildComponent | null>(null);
  /** What is on the table; it stays a moment after leaving, to fade. */
  const [bench, setBench] = useState<{ key: string; formula?: StudyFormula; game?: boolean } | null>(null);
  /** Rounds finished since the page was read, newest first. */
  const [played, setPlayed] = useState<FormulaPlay[]>([]);
  const size = useSyncExternalStore(subscribeSize, readSize, () => "0x0");
  const dark = useSyncExternalStore(onSchemeChange, currentScheme, () => "light" as const) === "dark";
  /** The address entry that opened the table is ours, so closing it goes back instead of leaving a dead entry. */
  const pushed = useRef(false);
  const [width, height] = size.split("x").map(Number);
  const wide = width >= UI.WIDE;

  // ------------------------------------------------------------ the formulas
  // A formula just saved is here before the page has read it again.
  const known = saved ? stored.find((x) => x.id === saved.id) : undefined;
  if (saved && known && Date.parse(known.updated_at) >= Date.parse(saved.updated_at)) setSaved(null);
  const formulas = useMemo(() => {
    if (!saved) return stored;
    return stored.some((x) => x.id === saved.id) ? stored.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...stored];
  }, [stored, saved]);
  const plays = useMemo(() => {
    const read = new Set(storedPlays.map((p) => p.id));
    return [...played.filter((p) => !read.has(p.id)), ...storedPlays];
  }, [played, storedPlays]);
  const records = useMemo(() => recordsOf(plays), [plays]);
  const index = useMemo(() => domainIndex(domains), [domains]);
  const fieldOf = useCallback(
    (id: string | null): VocabDomain | null => {
      const own = id ? index.get(id) : undefined;
      return own ? ((own.parent_id ? index.get(own.parent_id) : undefined) ?? own) : null;
    },
    [index],
  );
  const fields = useMemo(() => {
    const counts = new Map<string, { id: string; name: string; color: DomainColor; count: number }>();
    for (const x of formulas) {
      const f = fieldOf(x.domain_id);
      const id = f?.id ?? NO_FIELD;
      const entry = counts.get(id) ?? { id, name: f?.name ?? "Tanpa bidang", color: f ? asDomainColor(f.color) : "domain-none", count: 0 };
      entry.count += 1;
      counts.set(id, entry);
    }
    return [...counts.values()].sort((a, b) => (a.id === NO_FIELD ? 1 : b.id === NO_FIELD ? -1 : b.count - a.count || a.name.localeCompare(b.name, "id")));
  }, [formulas, fieldOf]);
  const repeats = formulas.filter((x) => records.get(x.id)?.repeat).length;
  const active = field && (field === REPEAT ? repeats > 0 : fields.some((f) => f.id === field)) ? field : null;
  const items = useMemo<SheetItem[]>(
    () =>
      formulas
        .map((formula) => {
          const f = fieldOf(formula.domain_id);
          return { formula, id: f?.id ?? NO_FIELD, color: f ? asDomainColor(f.color) : ("domain-none" as DomainColor), field: f?.name ?? null };
        })
        .filter((x) => !active || (active === REPEAT ? records.get(x.formula.id)?.repeat : x.id === active)),
    [formulas, fieldOf, active, records],
  );
  const count = items.length;

  const rakit = missing || closing ? null : params.get("rakit");
  const changing = rakit && rakit !== "baru" ? formulas.find((x) => x.id === rakit) : undefined;
  const making = rakit !== null && (rakit === "baru" || changing !== undefined);
  if (making && bench?.key !== rakit) setBench({ key: rakit, formula: changing });

  // "Susun ulang": the shown formulas, in the order they are due.
  const main = missing || closing || making ? null : params.get("main");
  const queue = useMemo(() => queueOf(items.map((x) => x.formula.id), records), [items, records]);
  const game = main ? formulas.find((x) => x.id === main) : undefined;
  if (game && (!bench?.game || bench.formula !== game)) setBench({ key: "main", formula: game, game: true });
  const sitting = useMemo(() => new Set(played.map((p) => p.formula_id)), [played]);
  const nextId = game ? nextOf(queue, game.id, sitting) : null;
  const due = nextOf(queue, null, sitting);
  useEffect(() => {
    if (main === ANY_ROUND) go({ main: due }, "replace");
  }, [main, due]);
  /** At the table, crafting or playing: the camera looks down at it. */
  const crafting = making || game !== undefined;
  useEffect(() => {
    if (crafting || !bench) return;
    const id = window.setTimeout(() => setBench(null), 300);
    return () => window.clearTimeout(id);
  }, [crafting, bench]);
  const picked = crafting || closing ? null : (formulas.find((x) => x.id === params.get("rumus")) ?? null);

  // The left column stands at the page's edge, which a very wide window moves inwards (.atlas-side).
  const left = wide ? Math.max(0, (width - UI.PAGE) / 2 + 24) + UI.LEFT : 0;
  const free = width - (wide ? left + 24 + (picked ? UI.PANEL + 16 : 0) : 0);
  const columns = columnsFor(free, Math.max(1, height));

  const pick = useCallback((id: string | null) => go({ rumus: id }, "replace"), []);
  const { remove, copy } = useFormulaActions(() => {
    setSaved(null);
    pick(null);
  });
  const nearBench = useCallback(() => {
    void loadWorkbench()
      .then((m) => setWorkbench(() => m.default))
      .catch(() => toast({ message: "Meja rakit gagal dimuat. Periksa koneksimu lalu coba lagi." }));
  }, [toast]);
  const craft = (id: string) => {
    nearBench();
    pushed.current = true;
    go({ rakit: id }, "push");
  };
  const nearGame = useCallback(() => {
    void loadRebuild()
      .then((m) => setRebuild(() => m.default))
      .catch(() => toast({ message: "Susun ulang gagal dimuat. Periksa koneksimu lalu coba lagi." }));
  }, [toast]);
  const play = (id: string | null) => {
    if (!id) return;
    nearGame();
    pushed.current = true;
    go({ main: id }, "push");
  };
  const leaveTable = useCallback(() => {
    if (pushed.current) {
      pushed.current = false;
      window.history.back();
    } else go({ rakit: null, main: null }, "replace");
  }, []);
  // Rounds are kept here while the game lasts; once it is left, the page reads them with the rest.
  const unread = useRef(false);
  const inGame = game !== undefined;
  useEffect(() => {
    if (inGame || !unread.current) return;
    unread.current = false;
    router.refresh();
  }, [inGame, router]);
  const finished = (round: FinishedRound) => {
    setPlayed((list) => [{ ...round, played_at: new Date().toISOString() }, ...list]);
    const send = () =>
      void callAction(() => recordPlay(round)).then((result) => {
        if (result?.error) toast({ message: `Rondenya belum tercatat. ${result.error}`, actionLabel: "Coba lagi", onAction: send });
        else unread.current = true;
      });
    send();
  };

  // ------------------------------------------------------------ mode
  useEffect(() => {
    // The library under the book has already asked the device (world-host.tsx); a direct visit asks here.
    const known = document.querySelector<HTMLElement>("[data-library-page]")?.dataset.libraryWorld;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const decided =
      known === "gl" && !reducedMotion
        ? "gl"
        : known === "dom"
          ? "dom"
          : decideWorldMode({ reducedMotion, noWorld: new URLSearchParams(window.location.search).has("noworld"), ...probeWebGL2() });
    const id = requestAnimationFrame(() => setMode(decided));
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(id);
      html.style.overflow = overflow;
    };
  }, []);

  // ------------------------------------------------------------ the table
  const latest = useRef({ onCovered, onLifted });
  useEffect(() => {
    latest.current = { onCovered, onLifted };
  });
  useEffect(() => {
    if (mode !== "gl") return;
    const root = rootRef.current;
    const stage = stageRef.current;
    const backdrop = backdropRef.current;
    if (!root || !stage || !backdrop) return;
    let cancelled = false;
    const reader = colorReader(root);
    readerRef.current = reader;
    performance.mark("rumus:loading");
    loadTable()
      .then(async ({ createTable }) => {
        if (cancelled) return;
        const sheet = document.querySelector<HTMLElement>('[data-term-id="buku-rumus"] .library-sheet');
        const box = from ? { width: from.width, height: from.height } : sheet ? sheet.getBoundingClientRect() : SHEET;
        const title = document.querySelector(".library-title");
        const meta = document.querySelector(".library-meta");
        const fonts = {
          display: title ? getComputedStyle(title).fontFamily : getComputedStyle(document.body).fontFamily,
          body: meta ? getComputedStyle(meta).fontFamily : getComputedStyle(document.body).fontFamily,
        };
        const { main, deep } = coverColors(reader, BOOK_COLOR);
        const face = drawFront({ id: "buku-rumus", term: "Rumus", meta: coverMeta, definition: "", main, deep }, uiColors(reader), fonts, box.width, box.height, 2);
        const isDark = currentScheme() === "dark";
        const table = await createTable({
          host: stage,
          backdrop,
          cover: face.canvas,
          aspect: box.width / Math.max(1, box.height),
          from,
          colors: readColours(reader, isDark),
          dark: isDark,
          onStarted: () => latest.current.onLifted(),
          onCovered: () => latest.current.onCovered(true),
          onSettled: () => setReady(true),
        });
        if (cancelled) return table.dispose();
        sceneRef.current = table;
        setScene(table);
      })
      .catch(() => {
        if (!cancelled) setMode("dom");
      });
    return () => {
      cancelled = true;
      sceneRef.current?.dispose();
      sceneRef.current = null;
      setScene(null);
      reader.dispose();
      readerRef.current = null;
    };
    // Built once per opening; later changes reach it through its methods.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Without the scene: the fog fades in, then everything is there.
  useEffect(() => {
    if (mode !== "dom") return;
    const backdrop = backdropRef.current;
    if (!backdrop) return;
    const reader = colorReader(rootRef.current ?? document.body);
    backdrop.style.backgroundColor = readColours(reader, dark).fog;
    reader.dispose();
    backdrop.style.opacity = "1";
    const id = window.setTimeout(() => {
      latest.current.onCovered(true);
      setReady(true);
    }, 320);
    return () => window.clearTimeout(id);
  }, [mode, dark]);

  useEffect(() => {
    const reader = readerRef.current;
    if (!reader || !scene) return;
    reader.reset();
    scene.setScheme(dark, readColours(reader, dark));
  }, [dark, scene]);
  useEffect(() => {
    if (!scene) return;
    const side = rootRef.current?.querySelector<HTMLElement>(".atlas-side");
    const panel = !wide && picked ? (rootRef.current?.querySelector<HTMLElement>(".atlas-panel")?.offsetHeight ?? height * 0.58) + 12 : 0;
    // Phones: the book's head runs across the top; the picture stands a little lower.
    const head = wide || picked || !side ? 0 : Math.max(0, side.getBoundingClientRect().bottom - navHeight());
    scene.setInsets(Math.round(left), wide && picked ? UI.PANEL : 0, Math.round(panel), Math.round(head));
  }, [scene, wide, left, picked, width, height, ready]);
  useEffect(() => scene?.setPicked(picked?.id ?? null), [scene, picked]);
  useEffect(() => scene?.setCrafting(crafting), [scene, crafting]);

  // The wall: where it stands, and which sheets are up.
  const at = clampTurn(turn, count, columns);
  useEffect(() => scene?.setTurn(at), [scene, at]);
  const placed = useCallback((sheets: SceneSheet[]) => scene?.setSheets(sheets, count, columns), [scene, count, columns]);
  // A formula asked for by its address is turned into view.
  const asked = picked ? items.findIndex((x) => x.formula.id === picked.id) : -1;
  const [turnedFor, setTurnedFor] = useState<string | null>(null);
  if (picked && asked >= 0 && turnedFor !== `${picked.id}:${columns}`) {
    setTurnedFor(`${picked.id}:${columns}`);
    setTurn(turnTo(asked, at, count, columns));
  } else if (!picked && turnedFor) setTurnedFor(null);

  // What happens at the table: at once when the address asks for it, else once the book has settled.
  useEffect(() => {
    if (missing) return;
    if (making && !Workbench) nearBench();
    if (inGame && !Rebuild) nearGame();
    if (!ready || crafting || (Workbench && Rebuild)) return;
    const id = window.setTimeout(() => {
      nearBench();
      nearGame();
    }, 1200);
    return () => window.clearTimeout(id);
  }, [Workbench, Rebuild, missing, making, inGame, crafting, ready, nearBench, nearGame]);

  // The way out.
  useEffect(() => {
    if (!closing) return;
    latest.current.onCovered(false);
    const table = sceneRef.current;
    if (table) {
      const id = requestAnimationFrame(() => void table.close(closing.to()).then(closing.done));
      return () => cancelAnimationFrame(id);
    }
    const backdrop = backdropRef.current;
    if (backdrop) backdrop.style.opacity = "0";
    const id = window.setTimeout(closing.done, 320);
    return () => window.clearTimeout(id);
  }, [closing]);

  // Esc: out of the panel, then out of the book (the crafting table handles its own).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || closing || crafting || e.defaultPrevented) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
      if (picked) pick(null);
      else onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picked, closing, crafting, onExit, pick]);

  const thisWeek = weekNumberFor(programStart, todayISO());
  const newThisWeek = formulas.filter((x) => weekNumberFor(programStart, x.learned_on) === thisWeek).length;
  const pickedField = picked ? fieldOf(picked.domain_id) : null;

  return (
    <div
      ref={rootRef}
      className="atlas rumus theme-scope"
      data-mode={mode}
      data-ready={(ready && !closing) || undefined}
      data-closing={closing ? "" : undefined}
      data-panel={picked ? "" : undefined}
      data-crafting={crafting ? "" : undefined}
    >
      <div ref={backdropRef} className="atlas-backdrop" aria-hidden="true" />
      <div ref={stageRef} className="atlas-stage" />

      {mode !== "pending" && count > 0 && (
        <FormulaSheets key={active ?? "semua"} items={items} flat={mode === "dom"} picked={picked?.id ?? null} turn={at} columns={columns} hidden={crafting} onTurn={setTurn} onPick={pick} onPlaced={placed} />
      )}
      {formulas.length === 0 && !crafting && (
        <div className="rumus-empty">
          <p className="display text-2xl">{missing ? "Tabel Rumus belum ada di database ini" : "Belum ada rumus"}</p>
          <p className="mt-2 text-sm text-text-2">
            {missing ? "Migrasi study_formulas belum diterapkan di database yang dipakai aplikasi." : "Rakit yang pertama: seret simbolnya ke meja, tentukan pangkatnya, lalu simpan."}
          </p>
        </div>
      )}

      <div className="atlas-side no-scrollbar" inert={crafting}>
        <header className="atlas-head">
          <button type="button" className="btn btn-ghost btn-sm -ml-2" onClick={onExit}>
            <ArrowLeft className="size-4" aria-hidden="true" /> Semua buku
          </button>
          <p className="eyebrow mt-3">Buku</p>
          <h1 className="display text-[clamp(2.25rem,1.6rem+2.6vw,3.5rem)] leading-none">Rumus</h1>
          <p className="mt-2 text-sm text-muted">
            {formulas.length} rumus · {fields.filter((f) => f.id !== NO_FIELD).length} bidang · {newThisWeek} baru minggu ini
          </p>
        </header>
        {!missing && (
          <div className="atlas-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => craft("baru")} onPointerEnter={nearBench} onFocus={nearBench}>
              <Hammer className="size-4" aria-hidden="true" /> Rakit rumus
            </button>
            {due && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => play(due)} onPointerEnter={nearGame} onFocus={nearGame}>
                <Puzzle className="size-4" aria-hidden="true" /> Susun ulang
              </button>
            )}
            <Link href="/studi/rumus" className="btn btn-secondary btn-sm">
              <List className="size-4" aria-hidden="true" /> Daftar rumus
            </Link>
          </div>
        )}
        {fields.length > 0 && (
          <ul className="atlas-legend" aria-label="Saring rumus">
            {[...(repeats > 0 ? [{ id: REPEAT, name: "Perlu diulang", color: null, count: repeats }] : []), ...fields].map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  className="atlas-legend-item"
                  aria-pressed={active === f.id}
                  onClick={() => {
                    setField(active === f.id ? null : f.id);
                    setTurn(0);
                    pick(null);
                  }}
                >
                  {f.color ? (
                    <span className={cn("chip-tone size-2.5 shrink-0 rounded-full p-0", DOMAIN_TONE_CLASS[f.color])} style={{ backgroundColor: `var(--${f.color})` }} />
                  ) : (
                    <Puzzle className="-mx-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="flex-1 truncate">{f.name}</span>
                  <span className="text-xs text-muted tabular-nums">{f.count}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {picked && (
        <section className="atlas-panel" aria-label={picked.name} key={picked.id}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="eyebrow">
                {pickedField?.name ?? "Tanpa bidang"} · W{weekNumberFor(programStart, picked.learned_on)}
              </p>
              <h2 className="display mt-1 text-[1.75rem] leading-tight text-balance break-words">{picked.name}</h2>
            </div>
            <button type="button" className="icon-btn -mt-1 -mr-2 size-9 shrink-0" aria-label="Tutup rumus" onClick={() => pick(null)}>
              <X className="size-4" />
            </button>
          </div>
          <div className="atlas-panel-body mt-4">
            <FormulaDetail formula={picked} terms={picked.domain_id ? terms.filter((t) => t.domains.includes(picked.domain_id as string)) : []} html={formulaHtml}>
              <PlayLine record={records.get(picked.id)} onPlay={() => play(picked.id)} onNear={nearGame} />
            </FormulaDetail>
          </div>
          <FormulaButtons onEdit={() => craft(picked.id)} onNearEdit={nearBench} onCopy={() => copy(picked)} onRemove={() => remove(picked)} />
        </section>
      )}

      {bench?.game && bench.formula && Rebuild && mode !== "pending" && (mode === "dom" || scene) && (
        <Rebuild
          key="main"
          scene={scene}
          formula={bench.formula}
          plays={plays.filter((p) => p.formula_id === bench.formula?.id)}
          next={formulas.find((x) => x.id === nextId) ?? null}
          ready={ready}
          leaving={!inGame}
          onFinished={finished}
          onNext={() => go({ main: nextId }, "replace")}
          onClose={leaveTable}
        />
      )}
      {bench && !bench.game && Workbench && mode !== "pending" && (mode === "dom" || scene) && (
        <Workbench
          key={`meja-${bench.key}`} // the panel beside it is keyed by the same formula
          scene={scene}
          formula={bench.formula}
          domains={domains}
          leaving={!making}
          onClose={leaveTable}
          onSaved={(x) => {
            setSaved(x);
            setField(null);
            setTurn(0);
            pushed.current = false;
            go({ rakit: null, rumus: x.id }, "replace");
            toast({ message: bench.formula ? `“${x.name}” diperbarui.` : `“${x.name}” masuk ke buku Rumus.` });
            if (!bench.formula) sceneRef.current?.arrive(x.id);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function readColours(reader: ColorReader, dark: boolean): TableColors {
  return {
    holo: reader.read("var(--holo)"),
    fog: toCss(fogOf(dark ? 1 : 0, 0, [0.5, 0.5, 0.5])),
    paper: reader.read("var(--paper)"),
    ink: reader.read("var(--paper-ink)"),
    deep: coverColors(reader, BOOK_COLOR).deep,
  };
}

/** The top bar's height (it measures itself into --nav-h). */
const navHeight = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0;

function subscribeSize(onChange: () => void) {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}
const readSize = () => `${window.innerWidth}x${window.innerHeight}`;
