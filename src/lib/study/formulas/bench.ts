/**
 * The crafting table as a state machine: the board, the grid, the caret, the
 * selection and undo. Pure; the components draw it and turn pointers and keys
 * into the calls below. Whatever is carried stays where it came from until it
 * is put down, so letting go anywhere else changes nothing.
 */

import { blockById, isOperator, isSymbol } from "./catalog";
import { FORMULA_CONFIG as C } from "./config";
import { CELL, craft, craftMatrix, emptyCells, isScriptTemplate, refusal, spreadScript, unusedCells, type Recipe } from "./recipes";
import {
  attach, backspace, caretAfter, checkTree, copyRow, countNodes, depthOf, dropOn, find, firstEmpty, insert, leaveSlot, moveCaret, moveCaretVertical, remove, replaceNode,
  ROOT, rowAt, safeCaret, some, sym, tag, type, untag, wrap, wrapSlot, zoneLabel, type Caret, type Edit, type FNode, type MatrixEnv, type Row, type StoredRow,
} from "./tree";
import type { BoardDrop } from "./zones";

export type MatrixGrid = { rows: number; columns: number; env: MatrixEnv; cells: Row[] };
export type Grid = { mode: "petak" | "matriks"; cells: Row[]; matrix: MatrixGrid };
type Table = { board: Row; grid: Grid };

/** What the status line under the grid says; `n` tells two equal notes apart. */
export type Note = { text: string; tone: "info" | "refuse"; n: number };

export type Bench = Table & {
  caret: Caret;
  /** The block on the board the tools work on. */
  selected: string | null;
  past: Table[];
  future: Table[];
  note: Note | null;
};

export type Source = { from: "inventaris"; id: string } | { from: "petak"; i: number } | { from: "papan"; id: string } | { from: "hasil" } | { from: "potongan"; i: number };
export type Carry = { row: Row; source: Source };
export type Target = { to: "petak"; i: number } | { to: "papan"; drop: BoardDrop } | { to: "buang" };

export const emptyGrid = (): Grid => ({ mode: "petak", cells: emptyCells(), matrix: { rows: 2, columns: 2, env: "bmatrix", cells: emptyCells(4) } });

export function newBench(tree: StoredRow = []): Bench {
  const board = tag(tree);
  return { board, grid: emptyGrid(), caret: { at: ROOT, i: board.length }, selected: null, past: [], future: [], note: null };
}

// ------------------------------------------------------------------ small steps

/** Something to say on the status line. */
export const note = (b: Bench, text: string, tone: Note["tone"] = "info"): Bench => ({ ...b, note: { text, tone, n: (b.note?.n ?? 0) + 1 } });

/** A change undo can take back. */
function change(b: Bench, next: Partial<Bench>): Bench {
  const past = [...b.past, { board: b.board, grid: b.grid }].slice(-C.craft.HISTORY);
  return { ...b, note: null, ...next, past, future: [] };
}

function tooBig(row: Row): string | null {
  if (countNodes(row) > C.MAX_NODES) return `Rumus maksimal ${C.MAX_NODES} balok.`;
  return depthOf(row) > C.MAX_DEPTH ? "Rumus terlalu bersarang." : null;
}

function edit(b: Bench, e: Edit, extra: Partial<Bench> = {}): Bench {
  const big = tooBig(e.root);
  if (big) return note(b, big, "refuse");
  if (e.root === b.board && Object.keys(extra).length === 0) return { ...b, caret: safeCaret(e.root, e.caret), selected: null };
  return change(b, { board: e.root, caret: safeCaret(e.root, e.caret), selected: null, ...extra });
}

// ------------------------------------------------------------------ the grid

export const activeCells = (g: Grid): Row[] => (g.mode === "petak" ? g.cells : g.matrix.cells);
const withCells = (g: Grid, cells: Row[]): Grid => (g.mode === "petak" ? { ...g, cells } : { ...g, matrix: { ...g.matrix, cells } });

export const resultOf = (g: Grid): Row | null => (g.mode === "petak" ? craft(g.cells) : craftMatrix(g.matrix.cells, g.matrix.columns, g.matrix.env));

/** The grid once its result is taken: blocks that had no part in it stay. */
function afterTaking(g: Grid): Grid {
  if (g.mode === "matriks") return withCells(g, emptyCells(g.matrix.cells.length));
  const unused = new Set(unusedCells(g.cells));
  return withCells(g, g.cells.map((row, i) => (unused.has(i) ? row : [])));
}

/** A lone structure still waiting for its parts: another block takes its place instead of standing next to it. */
const isBareStructure = (row: Row) => row.length === 1 && (wrapSlot(row[0]) !== null || (row[0].t === "op" && !some(row, (n) => n.t === "sym")));

/** Blocks into a cell, or the reason why not. */
function intoCell(g: Grid, i: number, row: Row): { grid: Grid; hint?: string } | { refused: string } {
  const cells = activeCells(g);
  if (!cells[i]) return { refused: "Petaknya sudah tidak ada." };
  if (g.mode === "petak") {
    if (isScriptTemplate(row)) {
      const spread = spreadScript(cells, row);
      if (spread) return { grid: withCells(g, spread.cells), hint: spread.hint };
    }
    const why = refusal(cells, i, row);
    if (why) return { refused: why };
  }
  const swap = isBareStructure(cells[i]) && (i === CELL.C || i === CELL.T);
  const next = [...cells];
  next[i] = g.mode === "petak" && swap ? row : [...cells[i], ...row];
  return { grid: withCells(g, next) };
}

// ------------------------------------------------------------------ carrying

/** Pick something up. Null when there is nothing there. */
export function pick(b: Bench, source: Source): Carry | null {
  switch (source.from) {
    case "inventaris": {
      const block = blockById(source.id);
      return block ? { row: tag(block.make), source } : null;
    }
    case "petak": {
      const row = activeCells(b.grid)[source.i];
      return row && row.length > 0 ? { row, source } : null;
    }
    case "papan": {
      const hit = find(b.board, source.id);
      return hit ? { row: [hit.node], source } : null;
    }
    case "hasil": {
      const row = resultOf(b.grid);
      return row ? { row, source } : null;
    }
    // A block of "Susun ulang": its round knows it (round.ts).
    case "potongan":
      return null;
  }
}

function dropBoard(root: Row, drop: BoardDrop, row: Row): Edit {
  return drop.kind === "caret" ? insert(root, drop.caret, row) : dropOn(root, drop.id, drop.zone, row);
}

/** Put down what is carried. A refused place says why and changes nothing. */
export function place(b: Bench, carry: Carry, target: Target): Bench {
  const { source } = carry;
  if (target.to === "buang") {
    if (source.from === "petak") return change(b, { grid: withCells(b.grid, activeCells(b.grid).map((row, i) => (i === source.i ? [] : row))) });
    if (source.from === "papan") return edit(b, remove(b.board, source.id));
    if (source.from === "hasil") return change(b, { grid: afterTaking(b.grid) });
    return b;
  }

  if (target.to === "petak") {
    if (source.from === "petak" && source.i === target.i) return b;
    if (source.from === "hasil") {
      // Back into the grid it was made of: the result becomes the middle block of the next step.
      if (b.grid.mode === "matriks") return note(b, "Taruh matriksnya di papan, atau kembali ke mode Petak dulu.", "refuse");
      const cells = activeCells(afterTaking(b.grid));
      const put = intoCell(withCells(b.grid, cells), target.i, carry.row);
      return "refused" in put ? note(b, put.refused, "refuse") : change(b, { grid: put.grid });
    }
    const from = source.from === "petak" ? withCells(b.grid, activeCells(b.grid).map((row, i) => (i === source.i ? [] : row))) : b.grid;
    // Blocks from the board get ids of their own: the ones there leave with the edit below.
    const put = intoCell(from, target.i, source.from === "papan" ? copyRow(carry.row) : carry.row);
    if ("refused" in put) return note(b, put.refused, "refuse");
    const hint = put.hint;
    const next = source.from === "papan" ? edit(b, remove(b.board, source.id), { grid: put.grid }) : change(b, { grid: put.grid });
    return hint ? note(next, hint) : next;
  }

  if (source.from !== "papan") {
    const extra: Partial<Bench> =
      source.from === "petak"
        ? { grid: withCells(b.grid, activeCells(b.grid).map((row, i) => (i === source.i ? [] : row))) }
        : source.from === "hasil"
          ? { grid: afterTaking(b.grid) }
          : {};
    const next = edit(b, dropBoard(b.board, target.drop, carry.row), extra);
    return selectText(next, carry.row);
  }

  // A move on the board: a copy lands first, then the original goes, so the place it was aimed at still exists.
  const own = target.drop.kind === "zone" ? target.drop.id : target.drop.caret.at.node;
  if (own !== null && some(carry.row, (n) => n.id === own)) return b;
  if (target.drop.kind === "caret") {
    const hit = find(b.board, source.id);
    const { at, i } = target.drop.caret;
    if (hit && hit.at.node === at.node && hit.at.slot === at.slot && (i === hit.i || i === hit.i + 1)) return b;
  }
  const copy = copyRow(carry.row);
  const landed = dropBoard(b.board, target.drop, copy);
  const left = find(landed.root, source.id) ? remove(landed.root, source.id).root : landed.root;
  return edit(b, { root: left, caret: firstEmpty(copy) ?? caretAfter(left, copy[copy.length - 1].id) });
}

/** A text block just put on the board is selected, ready for its words. */
function selectText(b: Bench, row: Row): Bench {
  const [only] = row;
  return row.length === 1 && only.t === "text" && find(b.board, only.id) ? { ...b, selected: only.id } : b;
}

/** A block straight to the caret (double click, search + Enter, the quick way out of the grid). */
/** What letting go here would do, in a word ("pangkat"); null where there is nothing to say. */
export function dropLabel(b: Bench, carry: Carry, over: Target | null): string | null {
  if (over?.to !== "papan" || b.board.length === 0) return null;
  const { drop } = over;
  if (drop.kind === "caret") return drop.caret.at.node ? "isi slot" : "di sini";
  const node = find(b.board, drop.id)?.node;
  return node ? zoneLabel(node, drop.zone, carry.row) : null;
}

export function putAtCaret(b: Bench, source: Source): Bench {
  const carry = pick(b, source);
  return carry ? place(b, carry, { to: "papan", drop: { kind: "caret", caret: b.caret } }) : b;
}

/** What the hotbar keeps: a new block comes first, one already there stays where it is. */
export function remember(hotbar: readonly string[], id: string): string[] {
  return hotbar.includes(id) ? [...hotbar] : [id, ...hotbar].slice(0, C.craft.HOTBAR);
}

// ------------------------------------------------------------------ the board by hand

export function typeOnBoard(b: Bench, ch: string): Bench {
  const e = type(b.board, b.caret, ch);
  return e ? edit(b, e) : b;
}

export const eraseOnBoard = (b: Bench): Bench => (b.selected ? edit(b, remove(b.board, b.selected)) : edit(b, backspace(b.board, b.caret)));

/** Delete: the block after the caret. */
export function eraseForward(b: Bench): Bench {
  if (b.selected) return edit(b, remove(b.board, b.selected));
  const next = rowAt(b.board, b.caret.at)?.[b.caret.i];
  return next ? edit(b, remove(b.board, next.id)) : b;
}

export function moveOnBoard(b: Bench, key: "left" | "right" | "up" | "down" | "home" | "end"): Bench {
  const caret =
    key === "home"
      ? { at: ROOT, i: 0 }
      : key === "end"
        ? { at: ROOT, i: b.board.length }
        : key === "left" || key === "right"
          ? moveCaret(b.board, b.caret, key === "left" ? -1 : 1)
          : moveCaretVertical(b.board, b.caret, key === "up" ? -1 : 1);
  return { ...b, caret, selected: null };
}

export const setCaret = (b: Bench, caret: Caret, selected: string | null = null): Bench => ({ ...b, caret: safeCaret(b.board, caret), selected });

/** From the selected block to the structure around it. */
export function selectParent(b: Bench): Bench {
  const hit = b.selected ? find(b.board, b.selected) : null;
  return hit?.at.node ? { ...b, selected: hit.at.node, caret: caretAfter(b.board, hit.at.node) } : b;
}

export const leaveOnBoard = (b: Bench): Bench => ({ ...b, caret: leaveSlot(b.board, b.caret), selected: null });

/** The block the tools work on: the selected one, or the one before the caret. */
export function toolTarget(b: Bench): FNode | null {
  if (b.selected) return find(b.board, b.selected)?.node ?? null;
  return rowAt(b.board, b.caret.at)?.[b.caret.i - 1] ?? null;
}

/** "Pangkat", "Indeks": an empty slot on the block at hand, ready to fill. */
export function addScript(b: Bench, where: "sup" | "sub"): Bench {
  const node = toolTarget(b);
  if (!node) return edit(b, insert(b.board, b.caret, [tag([where === "sup" ? { t: "script", base: [], sup: [] } : { t: "script", base: [], sub: [] }])[0]]));
  return edit(b, attach(b.board, node.id, where));
}

/** "Akar", "Pecahan", "Kurung", "Topi": around the block at hand, or empty at the caret. */
export function wrapWith(b: Bench, make: StoredRow): Bench {
  const [template] = tag(make);
  const node = toolTarget(b);
  return edit(b, node ? wrap(b.board, node.id, template) : insert(b.board, b.caret, [template]));
}

export function setText(b: Bench, id: string, value: string): Bench {
  const hit = find(b.board, id);
  if (hit?.node.t !== "text") return b;
  // Typing in the field is one change, not one per letter.
  const board = replaceNode(b.board, id, [{ ...hit.node, v: value }]);
  return { ...b, board };
}

/** Rows and columns of a matrix on the board, one more or one less at its end. */
export function resizeMatrix(b: Bench, id: string, rows: number, columns: number): Bench {
  const node = find(b.board, id)?.node;
  if (node?.t !== "matrix") return b;
  const r = node.cells.length + rows;
  const c = node.cells[0].length + columns;
  if (r < 1 || c < 1 || r > C.MATRIX_MAX || c > C.MATRIX_MAX) return note(b, `Matriks antara 1×1 dan ${C.MATRIX_MAX}×${C.MATRIX_MAX}.`, "refuse");
  const cells = Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_, j) => node.cells[i]?.[j] ?? []));
  return { ...change(b, { board: replaceNode(b.board, id, [{ ...node, cells }]) }), selected: id };
}

export function clearBoard(b: Bench): Bench {
  return b.board.length === 0 ? b : change(b, { board: [], caret: { at: ROOT, i: 0 }, selected: null });
}

export const insertTree = (b: Bench, row: StoredRow): Bench => edit(b, insert(b.board, b.caret, tag(row)));

// ------------------------------------------------------------------ the grid by hand

export function setMode(b: Bench, mode: Grid["mode"]): Bench {
  return b.grid.mode === mode ? b : change(b, { grid: { ...b.grid, mode } });
}

/** A new size keeps every cell that still exists where it stood. */
export function setMatrixSize(b: Bench, rows: number, columns: number): Bench {
  const m = b.grid.matrix;
  const max = C.craft.MATRIX_UI_MAX;
  const r = Math.max(1, Math.min(max, rows));
  const c = Math.max(1, Math.min(max, columns));
  if (r === m.rows && c === m.columns) return b;
  const cells = Array.from({ length: r * c }, (_, k) => {
    const i = Math.floor(k / c);
    const j = k % c;
    return i < m.rows && j < m.columns ? m.cells[i * m.columns + j] : [];
  });
  return change(b, { grid: { ...b.grid, matrix: { ...m, rows: r, columns: c, cells } } });
}

export const setMatrixEnv = (b: Bench, env: MatrixEnv): Bench => change(b, { grid: { ...b.grid, matrix: { ...b.grid.matrix, env } } });

export const loadRecipe = (b: Bench, recipe: Recipe): Bench =>
  note(change(b, { grid: { ...b.grid, mode: "petak", cells: recipe.cells.map((row) => tag(row)) } }), `${recipe.label}: ${recipe.hint}`);

export const clearGrid = (b: Bench): Bench => (activeCells(b.grid).every((r) => r.length === 0) ? b : change(b, { grid: withCells(b.grid, emptyCells(activeCells(b.grid).length)) }));

/** A key pressed on a cell: a letter goes in, Backspace takes the last block out. */
export function typeInCell(b: Bench, i: number, key: string): Bench {
  const cells = activeCells(b.grid);
  if (key === "Backspace" || key === "Delete") {
    if (cells[i].length === 0) return b;
    return change(b, { grid: withCells(b.grid, cells.map((row, j) => (j === i ? row.slice(0, -1) : row))) });
  }
  if (!/^[A-Za-z0-9+\-=<>!,.|/]$/.test(key)) return b;
  const put = intoCell(b.grid, i, [sym(key)]);
  return "refused" in put ? note(b, put.refused, "refuse") : change(b, { grid: put.grid });
}

// ------------------------------------------------------------------ undo

export function undo(b: Bench): Bench {
  const last = b.past.at(-1);
  if (!last) return b;
  return { ...b, ...last, caret: safeCaret(last.board, b.caret), selected: null, note: null, past: b.past.slice(0, -1), future: [{ board: b.board, grid: b.grid }, ...b.future] };
}

export function redo(b: Bench): Bench {
  const [next, ...rest] = b.future;
  if (!next) return b;
  return { ...b, ...next, caret: safeCaret(next.board, b.caret), selected: null, note: null, past: [...b.past, { board: b.board, grid: b.grid }], future: rest };
}

// ------------------------------------------------------------------ drafts

export type Draft = { v: 1; board: StoredRow; cells: StoredRow[] };

export const isEmptyBench = (b: Bench) => b.board.length === 0 && b.grid.cells.every((r) => r.length === 0) && b.grid.matrix.cells.every((r) => r.length === 0);

export const toDraft = (b: Bench): Draft => ({ v: 1, board: untag(b.board), cells: b.grid.cells.map(untag) });

/** A draft read back from the browser; null when it is not one (or no longer fits the catalogue). */
export function fromDraft(value: unknown): Bench | null {
  if (typeof value !== "object" || value === null || (value as Draft).v !== 1) return null;
  const read = (x: unknown): StoredRow | null => {
    const checked = checkTree(x, isSymbol, isOperator, false);
    return "row" in checked ? checked.row : null;
  };
  const board = read((value as Draft).board);
  if (!board) return null;
  const raw = (value as Draft).cells;
  const cells = Array.isArray(raw) && raw.length === emptyCells().length ? raw.map((c) => read(c) ?? []) : emptyCells();
  const b = newBench(board);
  return { ...b, grid: { ...b.grid, cells: cells.map((c) => tag(c as StoredRow)) } };
}

