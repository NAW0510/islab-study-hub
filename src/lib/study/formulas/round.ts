/**
 * One round of "Susun ulang" (docs/SPEC_RUMUS.md §5): a formula taken apart,
 * its blocks on the table between a few that do not belong, to be put
 * together again. Pure, like the workbench it is played on (bench.ts).
 *
 *   mudah   the formula stands on the board with holes in it; each block goes
 *           into its hole, and a wrong one is refused at once;
 *   sulit   the board is empty. Everything is built by place, as on the
 *           workbench, and compared with the formula as a whole.
 *
 * Order counts: a + b is not b + a. What counts as the same formula is what
 * looks the same: {x_i}^2 is x_i^2, however it came about.
 */

import type { FormulaPlayMode } from "../../types";
import { newBench, note, type Bench } from "./bench";
import { BLOCKS, isSymbol, symbolLabel } from "./catalog";
import { FORMULA_CONFIG } from "./config";
import { toLatex } from "./latex";
import { countEmpty, find, HOLE, isLeaf, isTemplate, OPENERS, replaceNode, slotsOf, tag, typedSymbol, type FNode, type Row, type StoredNode, type StoredRow } from "./tree";

const P = FORMULA_CONFIG.play;

/** A pile of equal blocks. */
export type Piece = { key: string; make: StoredRow; count: number; decoy: boolean };

export type Round = {
  mode: FormulaPlayMode;
  answer: StoredRow;
  /** The table's cells, row by row; what is left on each pile follows from the board (`leftOn`). */
  pieces: (Piece | null)[];
  rows: number;
  columns: number;
  bench: Bench;
  /** Mudah: which block each hole waits for, in reading order. */
  holes: { id: string; key: string }[];
  /** Blocks on the board (or the hole) just found wrong. */
  wrong: string[];
  mistakes: number;
  hints: number;
  state: "playing" | "solved" | "given-up";
};

// ------------------------------------------------------------------ what a formula is made of

/** A block with its power and index: how a formula reads, whichever way it was nested. */
type Item = { node: FNode; sup?: Row; sub?: Row };

const isLoose = (n: FNode) => (n.t === "frac" && n.kind === "frac") || (n.t === "op" && !isTemplate(n));

function itemsOf(row: Row): Item[] {
  return row.flatMap((n): Item[] => {
    if (n.t !== "script") return [{ node: n }];
    const own = { ...(n.sup ? { sup: n.sup } : {}), ...(n.sub ? { sub: n.sub } : {}) };
    const last = n.base.at(-1);
    // Still without a base: it is its own block, which no formula has.
    if (!last) return [{ node: n }];
    // On screen only the last block of an unbracketed base carries the power.
    const before = itemsOf(n.base.slice(0, -1));
    const [only, ...more] = itemsOf([last]);
    const clash = (only.sup && own.sup) || (only.sub && own.sub);
    if (more.length > 0 || clash || isLoose(only.node)) return [...before, { node: { t: "fence", l: "(", r: ")", body: [last], id: n.id }, ...own }];
    return [...before, { ...only, ...own }];
  });
}

/** Equal keys are the same block: interchangeable on the table. */
export function keyOf(n: StoredNode | FNode): string {
  switch (n.t) {
    case "sym":
    case "text":
    case "op":
      return `${n.t}:${n.v}`;
    case "script":
      return "script";
    case "frac":
      return n.kind;
    case "root":
      return n.deg === undefined ? "root" : "root:deg";
    case "fence":
      return `fence:${n.l}${n.r}`;
    case "accent":
      return `accent:${n.a}`;
    case "matrix":
      return `${n.env}:${n.cells.length}x${n.cells[0].length}`;
  }
}

const slotsIn = (x: Item): Map<string, Row> =>
  new Map([...(x.node.t === "script" ? [] : slotsOf(x.node).map((s): [string, Row] => [s.name, s.row])), ...(x.sup ? [["^", x.sup] as [string, Row]] : []), ...(x.sub ? [["_", x.sub] as [string, Row]] : [])]);

const printItem = (x: Item): string => `${keyOf(x.node)}{${[...slotsIn(x)].map(([name, row]) => `${name}:${print(row)}`).join(";")}}`;
/** Two rows that print alike look alike. */
const print = (row: Row): string => itemsOf(row).map(printItem).join(" ");

export const sameFormula = (a: Row, b: Row): boolean => print(a) === print(b);

/** Every block in it, the insides included. */
function nodesIn(row: Row): FNode[] {
  return itemsOf(row).flatMap((x) => [x.node, ...[...slotsIn(x).values()].flatMap(nodesIn)]);
}

/** The block as it lies on the table: a structure with its slots empty. */
function bare(n: FNode): StoredNode {
  switch (n.t) {
    case "sym":
    case "text":
      return { t: n.t, v: n.v };
    case "script":
      return { t: "script", base: [], ...(n.sup ? { sup: [] } : {}), ...(n.sub ? { sub: [] } : {}) };
    case "frac":
      return { t: "frac", kind: n.kind, num: [], den: [] };
    case "root":
      return { t: "root", body: [], ...(n.deg !== undefined ? { deg: [] } : {}) };
    case "op":
      return { t: "op", v: n.v, ...(n.lower !== undefined ? { lower: [] } : {}), ...(n.upper !== undefined ? { upper: [] } : {}) };
    case "fence":
      return { t: "fence", l: n.l, r: n.r, body: [] };
    case "accent":
      return { t: "accent", a: n.a, body: [] };
    case "matrix":
      return { t: "matrix", env: n.env, cells: n.cells.map((r) => r.map(() => [])) };
  }
}

function pile(nodes: readonly FNode[]): Piece[] {
  const piles = new Map<string, Piece>();
  for (const n of nodes) {
    const key = keyOf(n);
    const make = [bare(n)];
    const known = piles.get(key);
    if (!known) piles.set(key, { key, make, count: 1, decoy: false });
    else {
      known.count += 1;
      // One ∑ with a limit and one without: the pile holds the plain one, and place gives the limits.
      if (n.t === "op" && toLatex(known.make) !== toLatex(make)) known.make = [{ t: "op", v: n.v }];
    }
  }
  return [...piles.values()];
}

// ------------------------------------------------------------------ blocks that do not belong

/** Symbols one could mistake for each other. Letters and digits also have their neighbours. */
export const ALIKE: readonly (readonly string[])[] = [
  ["+", "-", "\\pm", "\\mp"],
  ["\\cdot", "\\times", "\\div"],
  ["=", "\\approx", "\\neq", "\\equiv", "\\sim"],
  ["<", ">", "\\leq", "\\geq"],
  ["x", "y", "z"],
  ["n", "m", "N"],
  ["i", "j", "k"],
  ["e", "\\pi"],
  ["\\mu", "\\sigma", "\\lambda", "\\rho"],
  ["\\alpha", "\\beta", "\\gamma"],
  ["\\theta", "\\phi", "\\psi", "\\omega"],
  ["\\epsilon", "\\delta", "\\eta"],
  ["\\Sigma", "\\Pi", "\\Omega", "\\Delta"],
  ["\\sin", "\\cos", "\\tan"],
  ["\\log", "\\ln", "\\exp"],
  ["\\partial", "\\nabla", "d"],
  ["\\in", "\\notin", "\\subset"],
  ["\\cup", "\\cap"],
  ["\\to", "\\Rightarrow", "\\mapsto"],
  ["\\mid", ",", ";"],
  ["\\forall", "\\exists"],
];
const ANY = ["x", "2", "n", "+", "1", "a", "y", "k"];

function alike(v: string): string[] {
  const near = ALIKE.filter((g) => g.includes(v)).flat();
  if (/^[0-9A-Za-z]$/.test(v)) {
    const code = v.charCodeAt(0);
    near.push(...[code - 1, code + 1].map((c) => String.fromCharCode(c)).filter((c) => /^[0-9A-Za-z]$/.test(c)));
  }
  return near;
}

function shuffle<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function decoys(taken: readonly Piece[], inFormula: ReadonlySet<string>, count: number, random: () => number): Piece[] {
  const symbols = taken.flatMap((p) => (p.make[0].t === "sym" ? [p.make[0].v] : []));
  const free = (v: string) => isSymbol(v) && !inFormula.has(`sym:${v}`);
  const near = shuffle([...new Set(symbols.flatMap(alike))].filter(free), random);
  const picked = [...new Set([...near, ...ANY.filter(free)])].slice(0, Math.max(0, count));
  return picked.map((v) => ({ key: `sym:${v}`, make: [{ t: "sym", v }], count: 1, decoy: true }));
}

// ------------------------------------------------------------------ a new round

/** Never taken out in Mudah: they say where the sides and the arguments are. */
const KEPT = new Set(["=", ",", ";", ":", "'"]);

const SIZES: readonly (readonly [number, number])[] = [[3, 3], [3, 4], [4, 4], [4, 5], [5, 5]];

const leavesIn = (row: Row): FNode[] => row.flatMap((n) => (isLeaf(n) ? [n] : slotsOf(n).flatMap((s) => leavesIn(s.row))));

/** Whether its different blocks fit on the table, so it can be built from nothing. */
export const fitsHard = (tree: StoredRow): boolean => pile(nodesIn(tag(tree))).length <= P.CELLS;

export function newRound(tree: StoredRow, mode: FormulaPlayMode, random: () => number): Round {
  const answer = tag(tree);
  const inFormula = new Set(nodesIn(answer).map(keyOf));
  let board = answer;
  let holes: Round["holes"] = [];
  let own: Piece[];
  if (mode === "mudah") {
    const all = leavesIn(answer);
    const worth = all.filter((n) => !(n.t === "sym" && KEPT.has(n.v)));
    const pool = worth.length > 0 ? worth : all;
    const out = new Set(shuffle(pool, random).slice(0, P.HOLES).map((n) => n.id));
    const taken = pool.filter((n) => out.has(n.id));
    holes = taken.map((n) => ({ id: n.id, key: keyOf(n) }));
    board = taken.reduce((row, n) => replaceNode(row, n.id, [{ t: "sym", v: HOLE, id: n.id }]), answer);
    own = pile(taken);
  } else {
    board = [];
    own = pile(nodesIn(answer));
  }
  const lying = shuffle([...own, ...decoys(own, inFormula, Math.min(P.DECOYS[mode], P.CELLS - own.length), random)], random);
  const [rows, columns] = SIZES.find(([r, c]) => r * c >= lying.length) ?? SIZES[SIZES.length - 1];
  const pieces = Array.from({ length: rows * columns }, (_, i) => lying[i] ?? null);
  const bench: Bench = { ...newBench(), board, selected: holes[0]?.id ?? null };
  return { mode, answer: tree, pieces, rows, columns, bench, holes, wrong: [], mistakes: 0, hints: 0, state: "playing" };
}

/** How many of each pile still lie on the table. */
export function leftOn(r: Round): number[] {
  const used = new Map<string, number>();
  if (r.mode === "sulit") for (const n of nodesIn(r.bench.board)) used.set(keyOf(n), (used.get(keyOf(n)) ?? 0) + 1);
  const waiting = new Map<string, number>();
  for (const h of r.holes) waiting.set(h.key, (waiting.get(h.key) ?? 0) + 1);
  return r.pieces.map((p) => {
    if (!p) return 0;
    if (r.mode === "sulit") return Math.max(0, p.count - (used.get(p.key) ?? 0));
    return p.decoy ? p.count : (waiting.get(p.key) ?? 0);
  });
}

const NAMES = new Map(BLOCKS.map((b) => [toLatex(b.make), b.label]));

/** What a block is called, for its tooltip and the status line. */
export function pieceName(p: Pick<Piece, "make">): string {
  const [n] = p.make;
  const known = NAMES.get(toLatex(p.make));
  if (known) return known;
  switch (n.t) {
    case "sym":
    case "op":
      return symbolLabel(n.v);
    case "text":
      return `teks “${n.v}”`;
    case "frac":
      return n.kind === "binom" ? "kombinasi" : "pecahan";
    case "root":
      return "akar";
    case "fence":
      return `kurung ${n.l.replace("\\", "")} ${n.r.replace("\\", "")}`;
    case "matrix":
      return `matriks ${n.cells.length}×${n.cells[0].length}`;
    default:
      return "balok";
  }
}

/** The pile a typed character takes from, or -1. */
export function pieceFor(r: Round, ch: string): number {
  const fence = OPENERS[ch];
  const key = ch === "/" ? "frac" : fence ? `fence:${fence[0]}${fence[1]}` : `sym:${typedSymbol(ch)}`;
  return r.pieces.findIndex((p) => p?.key === key);
}

// ------------------------------------------------------------------ mudah

export const holeIds = (r: Round): ReadonlySet<string> => new Set(r.holes.map((h) => h.id));

export const chooseHole = (r: Round, id: string): Round => (r.holes.some((h) => h.id === id) ? { ...r, bench: { ...r.bench, selected: id }, wrong: [] } : r);

/** To the hole before or after the chosen one, round the ends. */
export function stepHole(r: Round, by: -1 | 1): Round {
  if (r.holes.length === 0) return r;
  const at = r.holes.findIndex((h) => h.id === r.bench.selected);
  return chooseHole(r, r.holes[(at + by + r.holes.length) % r.holes.length].id);
}

function filled(r: Round, id: string, make: StoredRow): Round {
  const at = r.holes.findIndex((h) => h.id === id);
  const board = replaceNode(r.bench.board, id, [{ ...tag(make)[0], id }]);
  const holes = r.holes.filter((h) => h.id !== id);
  const next = holes[at] ?? holes[0] ?? null;
  return { ...r, holes, wrong: [], bench: { ...r.bench, board, selected: next?.id ?? null, note: null }, state: holes.length === 0 ? "solved" : r.state };
}

/** A block into a hole: it stays when it is the right one, and counts as a mistake when it is not. */
export function fill(r: Round, id: string | null, piece: number): Round {
  const p = r.pieces[piece];
  const hole = r.holes.find((h) => h.id === id);
  if (r.state !== "playing" || !p || !hole) return r;
  if (hole.key === p.key) return filled(r, hole.id, p.make);
  return { ...r, mistakes: r.mistakes + 1, wrong: [hole.id], bench: note({ ...r.bench, selected: hole.id }, `Bukan ${pieceName(p)} di slot itu.`, "refuse") };
}

// ------------------------------------------------------------------ sulit

/** The board after a move. It can hold only what lies on the table, and the round ends by itself once it is right. */
export function build(r: Round, bench: Bench): Round {
  if (r.state !== "playing" || bench === r.bench) return r;
  if (bench.board !== r.bench.board) {
    const stock = new Map(r.pieces.flatMap((p) => (p ? [[p.key, p.count] as const] : [])));
    for (const n of nodesIn(bench.board)) {
      const key = keyOf(n);
      const left = (stock.get(key) ?? 0) - 1;
      stock.set(key, left);
      if (left < 0 && key !== "script") return { ...r, bench: note(r.bench, `Itu butuh ${pieceName({ make: [bare(n)] })}, dan di meja sudah tidak ada.`, "refuse") };
    }
  }
  const solved = sameFormula(bench.board, tag(r.answer));
  return { ...r, bench: solved ? { ...bench, selected: null, note: null } : bench, wrong: bench.board === r.bench.board ? r.wrong : [], state: solved ? "solved" : r.state };
}

export type Difference = { wrong: string[]; missing: number };

/** Which blocks are not where the formula has them, and how many it still lacks. */
export function compareRows(built: Row, answer: Row): Difference {
  const a = itemsOf(built);
  const b = itemsOf(answer);
  // The longest way to read both alike; blocks equal inside and out weigh more.
  const weight = a.map((x) => b.map((y) => (keyOf(x.node) !== keyOf(y.node) ? 0 : printItem(x) === printItem(y) ? 3 : 2)));
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], weight[i][j] ? weight[i][j] + best[i + 1][j + 1] : 0);
  const out: Difference = { wrong: [], missing: 0 };
  let i = 0;
  let j = 0;
  const lacks = (y: Item) => (out.missing += 1 + [...slotsIn(y).values()].reduce((n, row) => n + nodesIn(row).length, 0));
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && weight[i][j] && best[i][j] === weight[i][j] + best[i + 1][j + 1]) {
      const mine = slotsIn(a[i]);
      const theirs = slotsIn(b[j]);
      for (const name of new Set([...mine.keys(), ...theirs.keys()])) {
        const inner = compareRows(mine.get(name) ?? [], theirs.get(name) ?? []);
        out.wrong.push(...inner.wrong);
        out.missing += inner.missing;
      }
      i += 1;
      j += 1;
    } else if (j >= b.length || (i < a.length && best[i][j] === best[i + 1][j])) {
      out.wrong.push(a[i].node.id);
      i += 1;
    } else {
      lacks(b[j]);
      j += 1;
    }
  }
  return out;
}

/** "Periksa": marks what is wrong, as one mistake. Being unfinished is not one. */
export function check(r: Round): Round {
  if (r.state !== "playing") return r;
  const say = (text: string, tone: "info" | "refuse" = "info") => note({ ...r.bench, selected: null }, text, tone);
  if (r.bench.board.length === 0) return { ...r, bench: say("Papannya masih kosong.") };
  const empty = countEmpty(r.bench.board);
  const { wrong, missing } = compareRows(r.bench.board, tag(r.answer));
  // A power sign or a slot still waiting for its block shows for itself.
  const marked = wrong.filter((id) => {
    const n = find(r.bench.board, id)?.node;
    return n !== undefined && n.t !== "script";
  });
  if (marked.length === 0) return { ...r, wrong: [], bench: say(empty > 0 ? `Sejauh ini benar. Masih ada ${empty} slot kosong.` : `Sejauh ini benar. Kurang ${missing} balok lagi.`) };
  return { ...r, wrong: marked, mistakes: r.mistakes + 1, bench: say(`${marked.length} balok belum di tempatnya.`, "refuse") };
}

// ------------------------------------------------------------------ both

/** Mudah: the chosen hole gets its block. Sulit: only counted; the formula shows for a moment. */
export function hint(r: Round): Round {
  if (r.state !== "playing") return r;
  if (r.mode === "sulit") return { ...r, hints: r.hints + 1 };
  const hole = r.holes.find((h) => h.id === r.bench.selected) ?? r.holes[0];
  const p = r.pieces.find((x) => x?.key === hole?.key);
  return hole && p ? { ...filled(r, hole.id, p.make), hints: r.hints + 1 } : r;
}

export function giveUp(r: Round): Round {
  if (r.state !== "playing") return r;
  return { ...r, holes: [], wrong: [], bench: { ...newBench(r.answer), selected: null }, state: "given-up" };
}
