"use client";

import "./craft.css";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { BookOpen, ClipboardPaste, CornerLeftUp, Redo2, Trash2, Undo2, Volume2, VolumeX, X } from "lucide-react";
import {
  addScript, clearBoard, clearGrid, dropLabel, eraseForward, eraseOnBoard, fromDraft, insertTree, isEmptyBench, leaveOnBoard, loadRecipe, moveOnBoard, newBench, pick, place, putAtCaret, redo, remember,
  resizeMatrix, resultOf, selectParent, setCaret, setMatrixEnv, setMatrixSize, setMode, setText, toDraft, typeInCell, typeOnBoard, undo, wrapWith,
  type Bench, type Carry, type Source, type Target,
} from "@/lib/study/formulas/bench";
import type { TabId } from "@/lib/study/formulas/catalog";
import { FORMULA_CONFIG } from "@/lib/study/formulas/config";
import { toLatex } from "@/lib/study/formulas/latex";
import { countEmpty, find, untag, type StoredRow } from "@/lib/study/formulas/tree";
import type { StudyFormula, VocabDomain } from "@/lib/types";
import { useToast } from "../../toast";
import { BlockFace } from "./blocks";
import { CraftGrid } from "./craft-grid";
import { FormulaBoard, type BoardHandle } from "./formula-board";
import { Inventory } from "./inventory";
import { setSound, soundOn, tok } from "./sound";
import { PasteLatex, RecipeBook, SaveFormula } from "./table-dialogs";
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

/** Quick structures around the block at hand. */
const WRAPS: { label: string; tex: string; make: StoredRow }[] = [
  { label: "Pecahan", tex: "\\tfrac{\\square}{\\square}", make: [{ t: "frac", kind: "frac", num: [], den: [] }] },
  { label: "Akar", tex: "\\sqrt{\\square}", make: [{ t: "root", body: [] }] },
  { label: "Kurung", tex: "(\\square)", make: [{ t: "fence", l: "(", r: ")", body: [] }] },
  { label: "Topi", tex: "\\hat{\\square}", make: [{ t: "accent", a: "hat", body: [] }] },
  { label: "Garis atas", tex: "\\overline{\\square}", make: [{ t: "accent", a: "overline", body: [] }] },
  { label: "Vektor", tex: "\\vec{\\square}", make: [{ t: "accent", a: "vec", body: [] }] },
  { label: "Tebal", tex: "\\mathbf{x}", make: [{ t: "accent", a: "mathbf", body: [] }] },
];

/**
 * The crafting table (spec: docs/SPEC_RUMUS.md §2, §4): a sheet for the
 * formula, a grid where place is meaning, and an inventory of every symbol.
 * It covers the page but not the Pomodoro button or the toasts. What is on it
 * is kept as a draft in this browser until it is saved or cleared.
 */
export default function Workbench({
  formula,
  domains,
  onSaved,
  onClose,
}: {
  /** Being edited; absent for a new one. */
  formula?: StudyFormula;
  domains: readonly VocabDomain[];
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

  // The page behind stays put, and focus starts on the sheet: typing works at once.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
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

  const boardKey = (e: KeyboardEvent<HTMLDivElement>) => {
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

  const tableKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const field = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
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
    // Nothing in particular has the focus (a click on bare wood): typing still goes to the sheet.
    if (e.target === root.current && (e.key.length === 1 || /^(Backspace|Delete|Arrow)/.test(e.key))) {
      board.current?.focus();
      boardKey(e);
      return;
    }
    // Tab stays on the table; the Pomodoro button and the browser are a click away.
    if (e.key === "Tab" && root.current) {
      const all = [...root.current.querySelectorAll<HTMLElement>("button:not(:disabled), input, select, [tabindex='0']")].filter((el) => el.tabIndex >= 0 && el.offsetParent !== null);
      const edge = e.shiftKey ? all[0] : all.at(-1);
      if (document.activeElement === edge) {
        e.preventDefault();
        (e.shiftKey ? all.at(-1) : all[0])?.focus();
      }
    }
  };

  const selected = bench.selected ? find(bench.board, bench.selected) : null;
  const tree = useMemo(() => untag(bench.board), [bench.board]);
  const aim = carry ? dropLabel(bench, carry, carrying.over) : null;
  const status = carry
    ? dragging
      ? "Lepas di petak atau di papan."
      : "Pilih petak atau tempat di papan untuk menaruhnya."
    : (bench.note?.text ??
      (bench.grid.mode === "matriks" ? "Setiap petak adalah satu sel matriks." : "Balok di tengah adalah dasarnya, petak di sekitarnya menentukan artinya."));

  return createPortal(
    <div
      ref={root}
      tabIndex={-1}
      className="craft"
      role="dialog"
      aria-modal="true"
      aria-label={formula ? `Meja rakit: ${formula.name}` : "Meja rakit"}
      data-carrying={carry ? (dragging ? "drag" : "click") : undefined}
      onKeyDown={tableKey}
    >
      <header className="craft-head">
        <h2 className="craft-title">{formula ? formula.name : "Meja rakit"}</h2>
        <div className="craft-head-tools">
          <HeadButton label="Resep" icon={<BookOpen className="size-4" />} onClick={() => setDialog("resep")} />
          <HeadButton label="Tempel LaTeX" icon={<ClipboardPaste className="size-4" />} onClick={() => setDialog("tempel")} />
          <button
            type="button"
            className="craft-tool craft-tool-icon"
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
          <button type="button" className="craft-save" onClick={save}>
            Simpan
          </button>
          <button type="button" className="craft-tool craft-tool-icon" aria-label="Tutup meja rakit" title="Tutup (Esc)" onClick={onClose}>
            <X className="size-4" />
          </button>
        </div>
      </header>

      <div className="craft-body">
        <section className="craft-top" aria-label="Papan rumus">
          <div className="craft-strip" role="toolbar" aria-label="Alat rumus">
            <span className="craft-strip-group">
              <ToolButton label="Pangkat" tex="x^{\square}" onClick={() => (change((b) => addScript(b, "sup")), board.current?.focus())} />
              <ToolButton label="Indeks" tex="x_{\square}" onClick={() => (change((b) => addScript(b, "sub")), board.current?.focus())} />
              {WRAPS.map((w) => (
                <ToolButton key={w.label} label={w.label} tex={w.tex} onClick={() => (change((b) => wrapWith(b, w.make)), board.current?.focus())} />
              ))}
            </span>
            {selected && (
              <span className="craft-strip-group craft-strip-selected">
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
              </span>
            )}
            <span className="craft-strip-group craft-strip-end">
              <button type="button" className="craft-tool craft-tool-icon" aria-label="Urungkan" title="Urungkan (Ctrl+Z)" disabled={bench.past.length === 0} onClick={() => setBench(undo(bench))}>
                <Undo2 className="size-4" />
              </button>
              <button type="button" className="craft-tool craft-tool-icon" aria-label="Ulangi" title="Ulangi (Ctrl+Y)" disabled={bench.future.length === 0} onClick={() => setBench(redo(bench))}>
                <Redo2 className="size-4" />
              </button>
              <button type="button" className="craft-tool" disabled={bench.board.length === 0} onClick={() => change(clearBoard)}>
                Bersihkan
              </button>
            </span>
          </div>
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
          {restored && !isEmptyBench(bench) && (
            <p className="craft-restored">
              Draf terakhirmu dipulihkan.{" "}
              <button type="button" onClick={startOver}>
                {formula ? "Kembali ke versi tersimpan" : "Mulai kosong"}
              </button>
            </p>
          )}
        </section>

        <div className="craft-left">
          <CraftGrid
            bench={bench}
            carrying={carrying}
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
          <p className="craft-status" role="status" data-tone={!carry && bench.note?.tone === "refuse" ? "refuse" : undefined} key={bench.note?.n}>
            {status}
            {carry && !dragging && (
              <button type="button" className="craft-tool" onClick={carrying.cancel}>
                Batal
              </button>
            )}
          </p>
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
      </div>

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
    </div>,
    document.body,
  );
}

function HeadButton({ label, icon, onClick }: { label: string; icon: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className="craft-tool" onClick={onClick}>
      {icon} <span className="craft-tool-label">{label}</span>
    </button>
  );
}

function ToolButton({ label, tex, onClick }: { label: string; tex: string; onClick: () => void }) {
  return (
    <button type="button" className="craft-tool craft-tool-tex" aria-label={label} onClick={onClick}>
      <Tex latex={tex} /> <span>{label}</span>
    </button>
  );
}
