"use client";

import "./craft.css";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { ArrowLeft, ArrowRight, Eraser, Flag, Lightbulb, Redo2, RotateCcw, Undo2, Volume2, VolumeX } from "lucide-react";
import { addScript, clearBoard, dropLabel, eraseForward, eraseOnBoard, leaveOnBoard, moveOnBoard, note, pick, place, redo, setCaret, typeOnBoard, undo, type Bench, type Carry, type Target } from "@/lib/study/formulas/bench";
import { FORMULA_CONFIG } from "@/lib/study/formulas/config";
import { bestOf, clockOf } from "@/lib/study/formulas/plays";
import { formulaHtml } from "@/lib/study/formulas/render";
import { build, check, chooseHole, fill, fitsHard, giveUp, hint, holeIds, leftOn, newRound, pieceFor, pieceName, stepHole, type Round } from "@/lib/study/formulas/round";
import { tag } from "@/lib/study/formulas/tree";
import type { FormulaPlay, FormulaPlayMode, StudyFormula } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";
import { BlockFace } from "./blocks";
import { FormulaBoard, type BoardHandle } from "./formula-board";
import { SymbolList } from "./formula-detail";
import { fanfare, setSound, soundOn, tok } from "./sound";
import type { TableScene } from "./table-scene";
import { Tabletop, useTable } from "./tabletop";
import { FitTex } from "./tex";
import { useCarry } from "./use-carry";

const P = FORMULA_CONFIG.play;
const MODE_KEY = "rumus:main:v1";
const MODES: { mode: FormulaPlayMode; label: string; title: string }[] = [
  { mode: "mudah", label: "Mudah", title: "Kerangkanya sudah ada, isi slotnya" },
  { mode: "sulit", label: "Sulit", title: "Susun dari papan kosong" },
];
const HISTORY = 4;

function readMode(): FormulaPlayMode {
  try {
    return localStorage.getItem(MODE_KEY) === "sulit" ? "sulit" : "mudah";
  } catch {
    return "mudah";
  }
}

export type FinishedRound = Omit<FormulaPlay, "played_at">;

type Shared = {
  scene: TableScene | null;
  formula: StudyFormula;
  /** This formula's rounds, newest first. */
  plays: readonly FormulaPlay[];
  /** The formula after this one; absent when there is no other. */
  next: StudyFormula | null;
  /** The book has opened: the clock may run. */
  ready: boolean;
  leaving: boolean;
  onFinished: (round: FinishedRound) => void;
  onNext: () => void;
};

/**
 * "Susun ulang" (docs/SPEC_RUMUS.md §5): a formula of the collection taken
 * apart and put together again, on the same table as crafting. Its blocks lie
 * on the wood in piles, a few that do not belong among them; the board above
 * holds the formula with holes (mudah) or nothing yet (sulit). The rules are
 * lib/study/formulas/round.ts.
 */
export default function Rebuild({ onClose, ...shared }: Shared & { onClose: () => void }) {
  const { formula, leaving } = shared;
  const [wanted, setWanted] = useState(readMode);
  const [again, setAgain] = useState(0);
  const [sound, setSoundState] = useState(soundOn);
  const hard = useMemo(() => fitsHard(formula.tree), [formula.tree]);
  const mode = hard ? wanted : "mudah";

  const choose = (m: FormulaPlayMode) => {
    setWanted(m);
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {
      // Private mode: the choice lasts until the book closes.
    }
  };
  // Leaving hands the keyboard back to where it came from.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    return () => before?.focus?.({ preventScroll: true });
  }, []);

  return (
    <div tabIndex={-1} className="craft craft-game" role="group" aria-label={`Susun ulang: ${formula.name}`} inert={leaving} data-leaving={leaving || undefined}>
      <header className="craft-side">
        <button type="button" className="btn btn-ghost btn-sm -ml-2" onClick={onClose}>
          <ArrowLeft className="size-4" aria-hidden="true" /> <span className="craft-wide">Kembali ke koleksi</span>
          <span className="craft-narrow">Koleksi</span>
        </button>
        <div className="craft-title">
          <p className="eyebrow mt-3">Susun ulang</p>
          <h2 className="display text-[clamp(1.75rem,1.3rem+1.6vw,2.5rem)] leading-tight break-words">{formula.name}</h2>
          {formula.meaning.trim() && <p className="craft-game-meaning mt-2 text-sm text-text-2">{formula.meaning}</p>}
        </div>
        <div className="craft-actions">
          <div className="segmented segmented-sm" role="group" aria-label="Tingkat">
            {MODES.map((m) => (
              <button
                key={m.mode}
                type="button"
                className="segmented-item"
                aria-pressed={mode === m.mode}
                disabled={m.mode === "sulit" && !hard}
                title={m.mode === "sulit" && !hard ? "Balok rumus ini terlalu banyak untuk satu meja" : m.title}
                onClick={() => choose(m.mode)}
              >
                {m.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            aria-pressed={sound}
            aria-label={sound ? "Matikan bunyi" : "Nyalakan bunyi"}
            title={sound ? "Bunyi nyala" : "Bunyi mati"}
            onClick={() => {
              setSound(!sound);
              setSoundState(!sound);
            }}
          >
            {sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
          </button>
        </div>
      </header>
      <Play
        key={`${formula.id}:${formula.updated_at}:${mode}:${again}`}
        {...shared}
        mode={mode}
        sound={sound}
        onAgain={() => setAgain(again + 1)}
        onHarder={mode === "mudah" && hard ? () => choose("sulit") : null}
        onClose={onClose}
      />
    </div>
  );
}

/** Whole seconds while `running`; a hidden tab does not count. */
function useStopwatch(running: boolean): number {
  const total = useRef(0);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      if (!document.hidden) total.current += now - last;
      last = now;
      setSeconds(Math.min(P.SECONDS_MAX, Math.floor(total.current / 1000)));
    }, 250);
    return () => window.clearInterval(id);
  }, [running]);
  return seconds;
}

const MOVES = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", Home: "home", End: "end" } as const;

function Play({
  scene,
  formula,
  plays,
  next,
  ready,
  leaving,
  mode,
  sound,
  onFinished,
  onNext,
  onAgain,
  onHarder,
  onClose,
}: Shared & {
  mode: FormulaPlayMode;
  sound: boolean;
  onAgain: () => void;
  /** The same formula from an empty board; null when that is where it is, or cannot be. */
  onHarder: (() => void) | null;
  onClose: () => void;
}) {
  const [round, setRound] = useState<Round>(() => newRound(formula.tree, mode, Math.random));
  /** The fastest clean round before this one. */
  const [best] = useState(() => bestOf(plays, formula.id, mode));
  const [peek, setPeek] = useState(false);
  const board = useRef<BoardHandle>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const onward = useRef<HTMLButtonElement>(null);
  const { bench, rows, columns } = round;
  const { tableTop, boardBox, cells } = useTable(scene, rows, columns);
  const playing = round.state === "playing";
  const free = mode === "sulit";
  const seconds = useStopwatch(playing && ready && !leaving);
  const left = useMemo(() => leftOn(round), [round]);
  const aims = useMemo(() => (free ? null : holeIds(round)), [free, round]);

  const noise = useCallback((kind: "take" | "place" | "refuse") => sound && tok(kind), [sound]);

  /** The round after a move: its sound, and its end. */
  const apply = (to: Round) => {
    if (to === round) return;
    setRound(to);
    const refused = to.mistakes > round.mistakes || (to.bench.note?.tone === "refuse" && to.bench.note.n !== round.bench.note?.n);
    if (to.state === "playing") {
      noise(refused ? "refuse" : "place");
      return;
    }
    setPeek(false);
    if (to.state === "solved") {
      if (sound) fanfare();
      scene?.cheer();
    }
    onFinished({ id: crypto.randomUUID(), formula_id: formula.id, mode, solved: to.state === "solved", seconds, mistakes: to.mistakes, hints: to.hints });
  };
  /** Moves of the caret and the selection: nothing the round counts. */
  const look = (bench: Bench) => setRound({ ...round, bench });
  const say = (text: string) => {
    noise("refuse");
    look(note(bench, text, "refuse"));
  };

  /** A block of the table where the keyboard is: into the chosen hole, or at the caret. */
  const put = (i: number) => {
    const p = round.pieces[i];
    if (!p || left[i] === 0) return;
    if (!free) return apply(fill(round, bench.selected, i));
    const carry: Carry = { row: tag(p.make), source: { from: "potongan", i } };
    apply(build(round, place(bench, carry, { to: "papan", drop: { kind: "caret", caret: bench.caret } })));
  };

  const carrying = useCarry(ghost, {
    pick: (source) => {
      if (!playing) return null;
      let carry: Carry | null = null;
      if (source.from === "potongan") {
        const p = round.pieces[source.i];
        carry = p && left[source.i] > 0 ? { row: tag(p.make), source } : null;
      } else if (free) carry = pick(bench, source);
      if (carry) noise("take");
      return carry;
    },
    drop: (carry, target, dragged) => {
      const { source } = carry;
      if (!free) {
        if (source.from === "potongan" && target?.to === "papan" && target.drop.kind === "zone") apply(fill(round, target.drop.id, source.i));
      } else {
        // Dragged off the board and let go anywhere else: back onto its pile.
        const to: Target | null = target ?? (dragged && source.from === "papan" ? { to: "buang" } : null);
        if (!to || (to.to === "buang" && source.from !== "papan")) return;
        apply(build(round, { ...place(bench, carry, to), selected: null }));
      }
      if (target?.to === "papan") board.current?.focus();
    },
    quick: (source) => {
      if (playing && source.from === "potongan") put(source.i);
      board.current?.focus();
    },
    boardTarget: (x, y) => board.current?.target(x, y) ?? null,
  });
  const { carry, dragging, over } = carrying;

  useEffect(() => board.current?.focus(), []);
  // The end of a round: on to the next with Enter.
  useEffect(() => {
    if (!playing) onward.current?.focus({ preventScroll: true });
  }, [playing]);
  useEffect(() => {
    if (!peek) return;
    const id = window.setTimeout(() => setPeek(false), P.PEEK * 1000);
    return () => window.clearTimeout(id);
  }, [peek]);

  const boardKey = (e: KeyboardEvent | ReactKeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !playing) return;
    const move = e.key in MOVES ? MOVES[e.key as keyof typeof MOVES] : null;
    const typed = e.key.length === 1;
    if (!move && !typed && !(free && /^(Backspace|Delete|Enter)$/.test(e.key))) return;
    e.preventDefault();
    if (!free) {
      if (move) return setRound(stepHole(round, move === "left" || move === "up" ? -1 : 1));
      if (e.key === " ") return;
      const i = pieceFor(round, e.key);
      return i < 0 || left[i] === 0 ? say(`“${e.key}” tidak ada di meja.`) : put(i);
    }
    if (move) return look(moveOnBoard(bench, move));
    if (e.key === "Backspace") return apply(build(round, eraseOnBoard(bench)));
    if (e.key === "Delete") return apply(build(round, eraseForward(bench)));
    if (e.key === "Enter") return look(leaveOnBoard(bench));
    if (/^[\^_ )\]}]$/.test(e.key)) return apply(build(round, typeOnBoard(bench, e.key)));
    const i = pieceFor(round, e.key);
    if (i < 0 || left[i] === 0) return say(`“${e.key}” tidak ada di meja.`);
    // Brackets and the fraction bar go around what is there, as on the workbench.
    if (/^[/([{]$/.test(e.key)) return apply(build(round, typeOnBoard(bench, e.key)));
    put(i);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (leaving || e.defaultPrevented) return;
      if (e.key === "Escape") {
        e.preventDefault();
        if (carry) carrying.cancel();
        else if (free && bench.selected) look({ ...bench, selected: null });
        else onClose();
      } else if (free && playing && (e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) {
        e.preventDefault();
        apply(build(round, e.key.toLowerCase() === "y" || e.shiftKey ? redo(bench) : undo(bench)));
      } else if (e.target === document.body && (e.key.length === 1 || /^(Backspace|Delete|Arrow)/.test(e.key))) {
        // Nothing in particular has the focus: typing still goes to the board.
        board.current?.focus();
        boardKey(e);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const cellKey = (i: number) => (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    for (let k = i + step; k >= 0 && k < left.length; k += step) {
      const cell = cells.current?.children[k];
      if (cell instanceof HTMLButtonElement) return cell.focus();
    }
  };

  const aim = carry && free ? dropLabel(bench, carry, over) : null;
  const status = carry
    ? dragging
      ? free
        ? "Lepas di papan. Letaknya menentukan artinya."
        : "Lepas di slotnya."
      : free
        ? "Pilih tempatnya di papan."
        : "Pilih slotnya."
    : (bench.note?.text ??
      (!playing ? "" : free ? "Semua baloknya ada di meja, ditambah beberapa pengecoh." : `${round.holes.length} slot lagi. Ada ${P.DECOYS.mudah} balok pengecoh di meja.`));

  return (
    <div className="craft-play" data-carrying={carry ? (dragging ? "drag" : "click") : undefined}>
      <div className="craft-centre">
        <div className="craft-strip no-scrollbar" role="toolbar" aria-label="Alat rumus" hidden={!free}>
          <button type="button" className="craft-tool" disabled={!playing} onClick={() => (apply(build(round, addScript(bench, "sup"))), board.current?.focus())}>
            Pangkat
          </button>
          <button type="button" className="craft-tool" disabled={!playing} onClick={() => (apply(build(round, addScript(bench, "sub"))), board.current?.focus())}>
            Indeks
          </button>
          <span className="craft-strip-gap" />
          <button type="button" className="craft-tool craft-tool-icon" aria-label="Urungkan" title="Urungkan (Ctrl+Z)" disabled={!playing || bench.past.length === 0} onClick={() => apply(build(round, undo(bench)))}>
            <Undo2 className="size-4" />
          </button>
          <button type="button" className="craft-tool craft-tool-icon" aria-label="Ulangi" title="Ulangi (Ctrl+Y)" disabled={!playing || bench.future.length === 0} onClick={() => apply(build(round, redo(bench)))}>
            <Redo2 className="size-4" />
          </button>
          <button type="button" className="craft-tool craft-tool-icon" aria-label="Bersihkan papan" title="Bersihkan papan" disabled={!playing || bench.board.length === 0} onClick={() => apply(build(round, clearBoard(bench)))}>
            <Eraser className="size-4" />
          </button>
        </div>

        <section ref={boardBox} className="craft-board" aria-label="Papan rumus" data-peek={peek || undefined}>
          <FormulaBoard
            ref={board}
            bench={bench}
            carry={carry}
            over={over}
            aims={aims}
            wrong={round.wrong}
            done={!playing}
            hint="Seret balok dari meja ke sini, mulai dari mana saja"
            help={
              free
                ? "Ketik huruf dan angka yang ada di meja, ^ untuk pangkat, _ untuk indeks, / untuk pecahan. Balok lain diambil dari meja dengan Enter."
                : "Tombol panah memilih slot. Ketik huruf atau angkanya, atau ambil balok dari meja dengan Enter lalu tekan Enter lagi di papan."
            }
            onPress={(e) => {
              if (!playing) return;
              const id = free ? (board.current?.nodeUnder(e.clientX, e.clientY) ?? null) : null;
              carrying.press(id ? { from: "papan", id } : null, {
                onClick: (x, y) => {
                  if (free) {
                    const at = board.current?.caretAt(x, y);
                    if (at) setRound((r) => ({ ...r, bench: setCaret(r.bench, at.caret, at.selected) }));
                    return;
                  }
                  const hit = board.current?.target(x, y);
                  if (hit?.to === "papan" && hit.drop.kind === "zone") setRound(chooseHole(round, hit.drop.id));
                },
              })(e);
            }}
            onKeyDown={boardKey}
            onEnter={() => {
              if (free) carrying.putDown({ to: "papan", drop: { kind: "caret", caret: bench.caret } });
              else if (bench.selected) carrying.putDown({ to: "papan", drop: { kind: "zone", id: bench.selected, zone: "middle" } });
            }}
          />
          {peek && (
            <div className="craft-peek" role="status" aria-label={`Rumusnya: ${formula.latex}`}>
              <FitTex latex={formula.latex} />
            </div>
          )}
        </section>

        <p className="craft-status" role="status" data-tone={!carry && bench.note?.tone === "refuse" ? "refuse" : undefined} key={bench.note?.n}>
          {status && <span>{status}</span>}
          {carry && !dragging && (
            <button type="button" className="craft-tool" onClick={carrying.cancel}>
              Batal
            </button>
          )}
        </p>

        <section className="craft-stand" aria-label="Meja" data-drop={free ? "buang" : undefined}>
          <Tabletop flat={scene === null} rows={rows} columns={columns} ref={tableTop} />
          <div ref={cells} className="craft-cells" role="group" aria-label="Balok di meja" style={{ gridTemplate: `repeat(${rows}, 100px) / repeat(${columns}, 100px)` }}>
            {round.pieces.map((p, i) => {
              const source = { from: "potongan", i } as const;
              const held = carry?.source.from === "potongan" && carry.source.i === i;
              const count = left[i] - (held && left[i] > 1 ? 1 : 0);
              if (!p || left[i] === 0) return <span key={i} className="craft-cell" aria-hidden="true" />;
              const name = pieceName(p);
              return (
                <button
                  key={i}
                  type="button"
                  className="craft-cell"
                  data-source={JSON.stringify(source)}
                  data-away={(held && left[i] === 1) || undefined}
                  title={name}
                  aria-label={count > 1 ? `${name}, ${count} buah` : name}
                  aria-disabled={!playing || undefined}
                  onPointerDown={carrying.press(source)}
                  onKeyDown={cellKey(i)}
                  onClick={(e) => e.detail === 0 && carrying.lift(source, e.currentTarget.getBoundingClientRect())}
                  style={{ "--i": i } as React.CSSProperties}
                >
                  <BlockFace row={p.make} />
                  {count > 1 && (
                    <span className="craft-count" aria-hidden="true">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <aside className="craft-round" aria-label="Ronde ini" data-state={round.state}>
        {!playing && (
          <div role="status">
            <p className="display text-[1.75rem] leading-tight">{round.state === "solved" ? "Tersusun!" : "Ini susunannya"}</p>
            <p className="mt-1 text-sm text-text-2">{verdict(round, seconds, best)}</p>
          </div>
        )}
        <dl className="craft-score">
          <Score label="Waktu" value={clockOf(seconds)} />
          <Score label="Salah" value={String(round.mistakes)} />
          <Score label="Petunjuk" value={String(round.hints)} />
        </dl>
        {playing ? (
          <>
            <div className="craft-round-actions">
              {free && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => (apply(check(round)), board.current?.focus())}>
                  Periksa
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={peek}
                title={free ? `Melihat rumusnya ${P.PEEK} detik` : "Mengisi slot yang dipilih"}
                onClick={() => {
                  if (free) setPeek(true);
                  apply(hint(round));
                  board.current?.focus();
                }}
              >
                <Lightbulb className="size-4" aria-hidden="true" /> Petunjuk
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => apply(giveUp(round))}>
                <Flag className="size-4" aria-hidden="true" /> Menyerah
              </button>
            </div>
            {plays.length > 0 && (
              <div className="craft-past">
                <h3 className="label">Ronde sebelumnya</h3>
                <ul>
                  {plays.slice(0, HISTORY).map((p) => (
                    <li key={p.id}>
                      <span>
                        {formatDate(p.played_at, { withYear: false })} · {p.mode === "mudah" ? "Mudah" : "Sulit"}
                      </span>
                      <span className="tabular-nums">{p.solved ? `${clockOf(p.seconds)} · ${p.mistakes} salah` : "menyerah"}</span>
                    </li>
                  ))}
                </ul>
                {best !== null && <p className="craft-small mt-2">Tercepat tanpa salah dan petunjuk: {clockOf(best)}</p>}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="craft-round-actions">
              <button ref={onward} type="button" className="btn btn-primary btn-sm" onClick={next ? onNext : onAgain}>
                {next ? (
                  <>
                    Rumus berikutnya <ArrowRight className="size-4" aria-hidden="true" />
                  </>
                ) : (
                  "Main lagi"
                )}
              </button>
              {next && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={onAgain}>
                  <RotateCcw className="size-4" aria-hidden="true" /> Main lagi
                </button>
              )}
              {round.state === "solved" && onHarder && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={onHarder}>
                  Coba yang Sulit
                </button>
              )}
            </div>
            <div className="craft-learned">
              <SymbolList symbols={formula.symbols} html={formulaHtml} />
            </div>
          </>
        )}
      </aside>

      <div ref={ghost} className="craft-ghost" data-small={over?.to === "papan" || undefined} aria-hidden="true">
        {carry && <BlockFace row={carry.row} className="craft-block-ghost" />}
        {aim && <span className="craft-ghost-label">{aim}</span>}
      </div>
    </div>
  );
}

function verdict(r: Round, seconds: number, best: number | null): string {
  if (r.state === "given-up") return "Rumus ini masuk ke daftar Perlu diulang.";
  if (r.mistakes + r.hints >= P.REPEAT_FROM) return "Rumus ini masuk ke daftar Perlu diulang, supaya lebih lancar.";
  if (r.mistakes + r.hints > 0) return r.mode === "mudah" ? "Semua slot terisi." : "Rumusnya sudah utuh lagi.";
  if (best !== null && seconds < best) return `Tanpa salah, dan lebih cepat dari sebelumnya (${clockOf(best)}).`;
  return "Tanpa salah dan tanpa petunjuk.";
}

function Score({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={cn("tabular-nums")}>{value}</dd>
    </div>
  );
}
