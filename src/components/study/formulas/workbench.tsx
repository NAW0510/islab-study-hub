"use client";

import "./craft.css";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, BookOpen, ClipboardPaste, CornerLeftUp, Eraser, Redo2, Trash2, Undo2, Volume2, VolumeX } from "lucide-react";
import {
  addScript, clearBoard, clearGrid, dropLabel, eraseForward, eraseOnBoard, fromDraft, insertTree, isEmptyBench, leaveOnBoard, loadRecipe, moveOnBoard, newBench, pick, place, putAtCaret, redo, remember,
  resizeMatrix, resultOf, selectParent, setCaret, setMatrixEnv, setMatrixSize, setMode, setText, toDraft, typeInCell, typeOnBoard, undo, wrapWith,
  type Bench, type Carry, type Source, type Target,
} from "@/lib/study/formulas/bench";
import type { TabId } from "@/lib/study/formulas/catalog";
import { FORMULA_CONFIG } from "@/lib/study/formulas/config";
import { toLatex } from "@/lib/study/formulas/latex";
import { quadTransform } from "@/lib/study/formulas/quad";
import { cellsOnTop } from "@/lib/study/formulas/sheets";
import { countEmpty, find, untag, type StoredRow } from "@/lib/study/formulas/tree";
import type { StudyFormula, VocabDomain } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useToast } from "../../toast";
import { BlockFace } from "./blocks";
import { cellsOf, CraftGrid } from "./craft-grid";
import { FormulaBoard, type BoardHandle } from "./formula-board";
import { Inventory } from "./inventory";
import { setSound, soundOn, tok } from "./sound";
import { PasteLatex, RecipeBook, SaveFormula } from "./table-dialogs";
import type { TableScene } from "./table-scene";
import { Tex } from "./tex";
import { useCarry } from "./use-carry";

const HOTBAR_KEY = "rumus:saku:v1";
const draftKey = (formula?: StudyFormula) => `rumus:draf:v1:${formula?.id ?? "baru"}`;

function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function writeJson(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or full storage: the table still works, only the draft is not kept.
  }
}

/** What a key press is, from React or from the window. */
type Press = Pick<globalThis.KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "preventDefault"> & { target: EventTarget | null };

/** Quick structures around the block at hand; the first ones carry their name where there is room. */
const WRAPS: { label: string; tex: string; named?: "roomy"; make: StoredRow }[] = [
  { label: "Pecahan", tex: "\\tfrac{\\square}{\\square}", named: "roomy", make: [{ t: "frac", kind: "frac", num: [], den: [] }] },
  { label: "Akar", tex: "\\sqrt{\\square}", named: "roomy", make: [{ t: "root", body: [] }] },
  { label: "Kurung", tex: "(\\square)", make: [{ t: "fence", l: "(", r: ")", body: [] }] },
  { label: "Topi", tex: "\\hat{\\square}", make: [{ t: "accent", a: "hat", body: [] }] },
  { label: "Garis atas", tex: "\\overline{\\square}", make: [{ t: "accent", a: "overline", body: [] }] },
  { label: "Vektor", tex: "\\vec{\\square}", make: [{ t: "accent", a: "vec", body: [] }] },
  { label: "Tebal", tex: "\\mathbf{x}", make: [{ t: "accent", a: "mathbf", body: [] }] },
];

/**
 * Crafting (spec: docs/SPEC_RUMUS.md §2, §4), inside the Rumus book: a board
 * for the formula floating over the 3D table, the table's top as the grid
 * where place is meaning, and every symbol in a panel. What is on it is kept
 * as a draft in this browser until it is saved or cleared.
 *
 * The scene (table-scene.ts) turns its camera so the table's top fills the
 * box this layout keeps for it, and lays the cells on the wood. Without a
 * scene the top is drawn flat and the cells are laid on it here.
 */
export default function Workbench({
  scene,
  formula,
  domains,
  leaving,
  onSaved,
  onClose,
}: {
  scene: TableScene | null;
  /** Being edited; absent for a new one. */
  formula?: StudyFormula;
  domains: readonly VocabDomain[];
  /** On its way out: fading, and out of reach. */
  leaving: boolean;
  onSaved: (formula: StudyFormula) => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const key = draftKey(formula);
  const [first] = useState(() => {
    const draft = fromDraft(readJson(key));
    return { bench: draft ?? newBench(formula?.tree ?? []), restored: draft !== null };
  });
  const [bench, setBench] = useState<Bench>(first.bench);
  const [restored, setRestored] = useState(first.restored);
  const [tab, setTab] = useState<TabId>("angka");
  const [query, setQuery] = useState("");
  const [hotbar, setHotbar] = useState<string[]>(() => {
    const kept = readJson(HOTBAR_KEY);
    return Array.isArray(kept) ? kept.filter((x): x is string => typeof x === "string").slice(0, FORMULA_CONFIG.craft.HOTBAR) : [];
  });
  const [sound, setSoundState] = useState(soundOn);
  const [dialog, setDialog] = useState<"resep" | "tempel" | "simpan" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const board = useRef<BoardHandle>(null);
  const search = useRef<HTMLInputElement>(null);
  const tableTop = useRef<HTMLDivElement>(null);
  const boardBox = useRef<HTMLDivElement>(null);
  const cells = useRef<HTMLDivElement>(null);
  const saved = useRef(false);

  const noise = useCallback((kind: "take" | "place" | "refuse") => sound && tok(kind), [sound]);

  /** After a change by hand: say it with a sound, and keep the hotbar. */
  const after = (next: Bench, source: Source | null) => {
    if (next === bench) return;
    const refused = next.note?.tone === "refuse" && next.note.n !== bench.note?.n;
    noise(refused ? "refuse" : "place");
    if (!refused && source?.from === "inventaris") {
      const kept = remember(hotbar, source.id);
      setHotbar(kept);
      writeJson(HOTBAR_KEY, kept);
    }
    setBench(next);
  };
  const change = (f: (b: Bench) => Bench) => after(f(bench), null);

  const carrying = useCarry(ghost, {
    pick: (source) => {
      const carry = pick(bench, source);
      if (carry) noise("take");
      return carry;
    },
    drop: (carry: Carry, target: Target | null, dragged) => {
      // Dragged off its place and let go over bare wood: thrown away. A click there puts it back.
      const thrown = dragged && (carry.source.from === "papan" || carry.source.from === "petak");
      const to = target ?? (thrown ? ({ to: "buang" } as const) : null);
      if (!to || (to.to === "buang" && carry.source.from === "inventaris")) return;
      after(place(bench, carry, to), carry.source);
      if (to.to === "papan") board.current?.focus();
    },
    quick: (source) => {
      after(putAtCaret(bench, source), source);
      board.current?.focus();
    },
    boardTarget: (x, y) => board.current?.target(x, y) ?? null,
  });
  const { carry, dragging } = carrying;

  // The draft follows a moment after the last change.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (saved.current) return;
      const untouched = formula ? toLatex(bench.board) === formula.latex && bench.grid.cells.every((c) => c.length === 0) : isEmptyBench(bench);
      writeJson(key, untouched ? null : toDraft(bench));
    }, FORMULA_CONFIG.DRAFT_DELAY);
    return () => window.clearTimeout(timer);
  }, [bench, formula, key]);

  // Closing a dialog hands the keyboard back to the sheet.
  useEffect(() => {
    if (dialog === null) board.current?.focus();
  }, [dialog]);

  // The table under the layout: its top in the box kept for it, the cells on the wood.
  const { rows, columns } = cellsOf(bench);
  const lay = useCallback(() => {
    const top = tableTop.current?.getBoundingClientRect();
    const above = boardBox.current?.getBoundingClientRect();
    const el = cells.current;
    if (!top || !above || !el) return;
    if (scene) return scene.setCraftLayout(top, above);
    const on = cellsOnTop(rows, columns);
    const l = top.left + on.left * top.width;
    const t = top.top + on.top * top.height;
    const r = l + on.width * top.width;
    const b = t + on.height * top.height;
    el.style.transform = quadTransform(el.offsetWidth, el.offsetHeight, [[l, t], [r, t], [r, b], [l, b]]) ?? "";
    el.style.visibility = "visible";
  }, [scene, rows, columns]);
  useLayoutEffect(() => {
    lay();
    const observer = new ResizeObserver(lay);
    if (tableTop.current) observer.observe(tableTop.current);
    if (boardBox.current) observer.observe(boardBox.current);
    return () => observer.disconnect();
  }, [lay]);
  useLayoutEffect(() => scene?.setCells(cells.current, rows, columns), [scene, rows, columns]);
  useEffect(() => () => scene?.setCells(null, 3, 3), [scene]);

  // Leaving hands the keyboard back to where it came from.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    return () => before?.focus?.({ preventScroll: true });
  }, []);

  const startOver = () => {
    setRestored(false);
    writeJson(key, null);
    setBench(newBench(formula?.tree ?? []));
    board.current?.focus();
  };

  const save = () => {
    if (bench.board.length === 0) {
      const waiting = resultOf(bench.grid) !== null;
      return toast({ message: waiting ? "Taruh dulu hasil rakitannya di papan." : "Papan rumusnya masih kosong." });
    }
    const empty = countEmpty(bench.board);
    if (empty > 0) return toast({ message: `Masih ada ${empty} slot kosong di papan. Isi atau hapus dulu.` });
    setDialog("simpan");
  };

  const boardKey = (e: Press) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const moves = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", Home: "home", End: "end" } as const;
    if (e.key in moves) {
      e.preventDefault();
      setBench(moveOnBoard(bench, moves[e.key as keyof typeof moves]));
    } else if (e.key === "Backspace") {
      e.preventDefault();
      change(eraseOnBoard);
    } else if (e.key === "Delete") {
      e.preventDefault();
      change(eraseForward);
    } else if (e.key === "Enter") {
      e.preventDefault();
      setBench(leaveOnBoard(bench));
    } else if (e.key === "\\") {
      e.preventDefault();
      setQuery("\\");
      search.current?.focus();
    } else if (e.key.length === 1) {
      e.preventDefault();
      change((b) => typeOnBoard(b, e.key));
    }
  };

  const tableKey = (e: Press) => {
    const field = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if (e.key === "Escape") {
      e.preventDefault();
      if (carry) carrying.cancel();
      else if (field && query) {
        setQuery("");
        board.current?.focus();
      } else if (bench.selected) setBench({ ...bench, selected: null });
      else onClose();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !field && /^[zy]$/i.test(e.key)) {
      e.preventDefault();
      setBench(e.key.toLowerCase() === "y" || e.shiftKey ? redo(bench) : undo(bench));
      return;
    }
    // Nothing in particular has the focus (a click beside everything): typing still goes to the board.
    if ((e.target === root.current || e.target === document.body) && (e.key.length === 1 || /^(Backspace|Delete|Arrow)/.test(e.key))) {
      board.current?.focus();
      boardKey(e);
    }
  };
  // The focus falls to the page when what had it goes away (a button that turns off).
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.target === document.body && dialog === null && !leaving) tableKey(e);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const selected = bench.selected ? find(bench.board, bench.selected) : null;
  const tree = useMemo(() => untag(bench.board), [bench.board]);
  const aim = carry ? dropLabel(bench, carry, carrying.over) : null;
  const status = carry
    ? dragging
      ? "Lepas di petak atau di papan."
      : "Pilih petak atau tempat di papan untuk menaruhnya."
    : (bench.note?.text ??
      (bench.grid.mode === "matriks" ? "Setiap petak adalah satu sel matriks." : "Balok di tengah adalah dasarnya, petak di sekitarnya menentukan artinya."));

  return (
    <div
      ref={root}
      tabIndex={-1}
      className="craft"
      role="group"
      aria-label={formula ? `Meja rakit: ${formula.name}` : "Meja rakit"}
      inert={leaving}
      data-leaving={leaving || undefined}
      data-carrying={carry ? (dragging ? "drag" : "click") : undefined}
      onKeyDown={tableKey}
      onScroll={lay}
    >
      <header className="craft-side">
        <button type="button" className="btn btn-ghost btn-sm -ml-2" onClick={onClose}>
          <ArrowLeft className="size-4" aria-hidden="true" /> <span className="craft-wide">Kembali ke koleksi</span>
          <span className="craft-narrow">Koleksi</span>
        </button>
        <div className="craft-title">
          <p className="eyebrow mt-3">Meja rakit</p>
          <h2 className="display text-[clamp(1.75rem,1.3rem+1.6vw,2.5rem)] leading-tight break-words">{formula ? formula.name : "Rumus baru"}</h2>
          <p className="mt-2 text-sm text-text-2">Seret simbol ke meja, lalu taruh hasilnya di papan.</p>
        </div>
        <div className="craft-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={save}>
            <span>
              Simpan<span className="craft-wide"> ke buku</span>
            </span>
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDialog("resep")}>
            <BookOpen className="size-4" aria-hidden="true" /> Resep
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDialog("tempel")} aria-label="Tempel LaTeX">
            <ClipboardPaste className="size-4" aria-hidden="true" /> <span className="craft-wide">Tempel LaTeX</span>
          </button>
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
        {restored && !isEmptyBench(bench) && (
          <p className="craft-restored">
            Draf terakhirmu dipulihkan.{" "}
            <button type="button" onClick={startOver}>
              {formula ? "Kembali ke versi tersimpan" : "Mulai kosong"}
            </button>
          </p>
        )}
      </header>

      <div className="craft-centre">
        <div className="craft-strip no-scrollbar" role="toolbar" aria-label="Alat rumus">
          <ToolButton label="Pangkat" named tex="x^{\square}" onClick={() => (change((b) => addScript(b, "sup")), board.current?.focus())} />
          <ToolButton label="Indeks" named tex="x_{\square}" onClick={() => (change((b) => addScript(b, "sub")), board.current?.focus())} />
          {WRAPS.map((w) => (
            <ToolButton key={w.label} label={w.label} named={w.named} tex={w.tex} onClick={() => (change((b) => wrapWith(b, w.make)), board.current?.focus())} />
          ))}
          <span className="craft-strip-gap" />
          <button type="button" className="craft-tool craft-tool-icon" aria-label="Urungkan" title="Urungkan (Ctrl+Z)" disabled={bench.past.length === 0} onClick={() => setBench(undo(bench))}>
            <Undo2 className="size-4" />
          </button>
          <button type="button" className="craft-tool craft-tool-icon" aria-label="Ulangi" title="Ulangi (Ctrl+Y)" disabled={bench.future.length === 0} onClick={() => setBench(redo(bench))}>
            <Redo2 className="size-4" />
          </button>
          <button type="button" className="craft-tool craft-tool-icon" aria-label="Bersihkan papan" title="Bersihkan papan" disabled={bench.board.length === 0} onClick={() => change(clearBoard)}>
            <Eraser className="size-4" />
          </button>
        </div>

        <section ref={boardBox} className="craft-board" aria-label="Papan rumus">
          <FormulaBoard
            ref={board}
            bench={bench}
            carry={carry}
            over={carrying.over}
            onPress={(e) => {
              const id = board.current?.nodeUnder(e.clientX, e.clientY) ?? null;
              carrying.press(id ? { from: "papan", id } : null, {
                onClick: (x, y) => {
                  const at = board.current?.caretAt(x, y);
                  if (at) setBench((b) => setCaret(b, at.caret, at.selected));
                },
              })(e);
            }}
            onKeyDown={boardKey}
            onEnter={() => carrying.putDown({ to: "papan", drop: { kind: "caret", caret: bench.caret } })}
          />
          {selected && !carry && (
            <div className="craft-selected" role="toolbar" aria-label="Alat balok terpilih">
              {selected.node.t === "text" && (
                <input
                  key={selected.node.id}
                  className="craft-text-field"
                  aria-label="Isi teks"
                  maxLength={FORMULA_CONFIG.TEXT_MAX}
                  defaultValue={selected.node.v}
                  autoFocus
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setBench(setText(bench, selected.node.id, e.target.value))}
                  onKeyDown={(e) => e.key === "Enter" && board.current?.focus()}
                />
              )}
              {selected.node.t === "matrix" && (
                <>
                  <button type="button" className="craft-tool" onClick={() => change((b) => resizeMatrix(b, selected.node.id, 1, 0))}>
                    + baris
                  </button>
                  <button type="button" className="craft-tool" onClick={() => change((b) => resizeMatrix(b, selected.node.id, -1, 0))}>
                    − baris
                  </button>
                  <button type="button" className="craft-tool" onClick={() => change((b) => resizeMatrix(b, selected.node.id, 0, 1))}>
                    + kolom
                  </button>
                  <button type="button" className="craft-tool" onClick={() => change((b) => resizeMatrix(b, selected.node.id, 0, -1))}>
                    − kolom
                  </button>
                </>
              )}
              {selected.at.node && (
                <button type="button" className="craft-tool" onClick={() => setBench(selectParent(bench))}>
                  <CornerLeftUp className="size-3.5" aria-hidden="true" /> Pilih luarnya
                </button>
              )}
              <button type="button" className="craft-tool" onClick={() => change(eraseOnBoard)}>
                <Trash2 className="size-3.5" aria-hidden="true" /> Hapus
              </button>
            </div>
          )}
        </section>

        <p className="craft-status" role="status" data-tone={!carry && bench.note?.tone === "refuse" ? "refuse" : undefined} key={bench.note?.n}>
          <span>{status}</span>
          {carry && !dragging && (
            <button type="button" className="craft-tool" onClick={carrying.cancel}>
              Batal
            </button>
          )}
        </p>

        <CraftGrid
          bench={bench}
          carrying={carrying}
          flat={scene === null}
          topRef={tableTop}
          cellsRef={cells}
          onMode={(mode) => change((b) => setMode(b, mode))}
          onSize={(r, c) => change((b) => setMatrixSize(b, r, c))}
          onEnv={(env) => change((b) => setMatrixEnv(b, env))}
          onKey={(i, k) => change((b) => typeInCell(b, i, k))}
          onTake={() => {
            change((b) => putAtCaret(b, { from: "hasil" }));
            board.current?.focus();
          }}
          onClear={() => change(clearGrid)}
        />
      </div>

      <Inventory
        tab={tab}
        query={query}
        hotbar={hotbar}
        carrying={carrying}
        searchRef={search}
        onTab={(t) => {
          setTab(t);
          setQuery("");
        }}
        onQuery={setQuery}
        onQuick={(id) => {
          const source: Source = { from: "inventaris", id };
          after(putAtCaret(bench, source), source);
          setQuery("");
          board.current?.focus();
        }}
      />

      <div ref={ghost} className="craft-ghost" data-small={carrying.over?.to === "papan" || undefined} aria-hidden="true">
        {carry && <BlockFace row={carry.row} className="craft-block-ghost" />}
        {aim && <span className="craft-ghost-label">{aim}</span>}
      </div>

      {dialog === "resep" && (
        <RecipeBook
          onClose={() => setDialog(null)}
          onPick={(r) => {
            setDialog(null);
            change((b) => loadRecipe(b, r));
          }}
        />
      )}
      {dialog === "tempel" && (
        <PasteLatex
          onClose={() => setDialog(null)}
          onPaste={(row) => {
            setDialog(null);
            change((b) => insertTree(b, row));
          }}
        />
      )}
      {dialog === "simpan" && (
        <SaveFormula
          tree={tree}
          formula={formula}
          domains={domains}
          onClose={() => setDialog(null)}
          onSaved={(f) => {
            saved.current = true;
            writeJson(key, null);
            setDialog(null);
            onSaved(f);
          }}
        />
      )}
    </div>
  );
}

function ToolButton({ label, tex, named = false, onClick }: { label: string; tex: string; named?: boolean | "roomy"; onClick: () => void }) {
  return (
    <button type="button" className={cn("craft-tool craft-tool-tex", !named && "craft-tool-icon")} aria-label={label} title={label} onClick={onClick}>
      <Tex latex={tex} /> {named && <span data-roomy={named === "roomy" || undefined}>{label}</span>}
    </button>
  );
}
