/**
 * The crafting rule of the table: position is meaning. The block in the
 * middle is the base; what stands around it becomes its power, its index, its
 * limits, … A structure in the middle (fraction bar, ∑, √, brackets) gives
 * the cells meanings of its own. Pure: the grid asks for the roles, whether a
 * block may be placed, and what the nine cells make.
 */

import { asBase, countEmpty, isTemplate, wrapSlot, matrix, script, withSlot, wrapRow, type FNode, type MatrixEnv, type Row, type StoredRow } from "./tree";

/** Row by row: 0 1 2 / 3 4 5 / 6 7 8. */
export const CELL = { TL: 0, T: 1, TR: 2, L: 3, C: 4, R: 5, BL: 6, B: 7, BR: 8 } as const;
export const CELL_COUNT = 9;

export type Cells = Row[];
export const emptyCells = (n = CELL_COUNT): Cells => Array.from({ length: n }, () => []);

export type Role = { key: "base" | "left" | "right" | "sup" | "sub" | "num" | "den" | "upper" | "lower" | "body" | "deg" | "accent"; label: string };
export type Roles = (Role | null)[];

const role = (key: Role["key"], label: string): Role => ({ key, label });

const only = (row: Row): FNode | null => (row.length === 1 ? row[0] : null);
/** A structure that still waits for its main part: the cells around it are its slots. */
const isOpen = (n: FNode) => (n.t === "op" ? isTemplate(n) : wrapSlot(n) !== null);
const emptyAccent = (row: Row) => {
  const n = only(row);
  return n?.t === "accent" && isOpen(n);
};

/** What each cell means for this middle block; null: nothing belongs there. */
export function rolesFor(centre: Row): Roles {
  const roles: Roles = Array.from({ length: CELL_COUNT }, () => null);
  const set = (i: number, key: Role["key"], label: string) => {
    roles[i] = role(key, label);
  };
  set(CELL.C, "base", "dasar");
  set(CELL.L, "left", "kiri");
  const n = only(centre);
  if (n && isOpen(n)) {
    switch (n.t) {
      case "frac":
        set(CELL.T, "num", n.kind === "binom" ? "dari n" : "pembilang");
        set(CELL.B, "den", n.kind === "binom" ? "pilih k" : "penyebut");
        set(CELL.R, "right", "kanan");
        return roles;
      case "op":
        set(CELL.T, "upper", "batas atas");
        set(CELL.B, "lower", "batas bawah");
        set(CELL.R, "body", "isi");
        set(CELL.TR, "sup", "pangkat isi");
        set(CELL.BR, "sub", "indeks isi");
        return roles;
      case "root":
        set(CELL.TL, "deg", "derajat");
        set(CELL.R, "body", "isi akar");
        set(CELL.TR, "sup", "pangkat isi");
        set(CELL.BR, "sub", "indeks isi");
        return roles;
      case "fence":
        set(CELL.R, "body", "isi kurung");
        set(CELL.TR, "sup", "pangkat");
        set(CELL.BR, "sub", "indeks");
        return roles;
      case "accent":
        set(CELL.B, "body", "isi");
        set(CELL.R, "right", "kanan");
        set(CELL.TR, "sup", "pangkat");
        set(CELL.BR, "sub", "indeks");
        return roles;
      default:
        break;
    }
  }
  set(CELL.R, "right", "kanan");
  set(CELL.TR, "sup", "pangkat");
  set(CELL.BR, "sub", "indeks");
  set(CELL.T, "accent", "topi / garis");
  return roles;
}

/** Why a block cannot go in a cell, or null when it can. */
export function refusal(cells: Cells, i: number, row: Row): string | null {
  if (i === CELL.C) return null;
  const centre = cells[CELL.C];
  const r = rolesFor(centre)[i];
  if (!r) {
    const n = only(centre);
    if (n?.t === "frac" && isOpen(n) && (i === CELL.TR || i === CELL.BR)) return "Rakit pecahannya dulu, lalu taruh hasilnya di tengah untuk dipangkatkan.";
    return "Petak ini tidak punya arti untuk balok di tengah.";
  }
  if (r.key === "accent" && !emptyAccent(row)) return "Petak atas hanya untuk topi, garis, atau panah vektor.";
  return null;
}

/** Cells that hold blocks the middle block has no use for (its meaning changed under them). */
export function unusedCells(cells: Cells): number[] {
  const roles = rolesFor(cells[CELL.C]);
  return cells.flatMap((row, i) => (row.length > 0 && (!roles[i] || (roles[i]?.key === "accent" && !emptyAccent(row))) ? [i] : []));
}

/** What the nine cells make, or null while the middle is empty. */
export function craft(cells: Cells): Row | null {
  const centre = cells[CELL.C];
  if (centre.length === 0) return null;
  const roles = rolesFor(centre);
  const unused = new Set(unusedCells(cells));
  const at = (key: Role["key"]): Row => {
    const i = roles.findIndex((r) => r?.key === key);
    return i >= 0 && !unused.has(i) ? cells[i] : [];
  };
  const powered = (base: Row): Row => {
    const sup = at("sup");
    const sub = at("sub");
    if (sup.length === 0 && sub.length === 0) return base;
    // One power on a block that already has the other: a single x with both, not (x²) with an index.
    const n = only(base);
    if (n?.t === "script" && (sup.length === 0 || n.sup === undefined) && (sub.length === 0 || n.sub === undefined)) {
      let next: FNode = n;
      if (sup.length > 0) next = withSlot(next, "sup", sup);
      if (sub.length > 0) next = withSlot(next, "sub", sub);
      return [next];
    }
    return [script(asBase(base), sup.length > 0 ? sup : undefined, sub.length > 0 ? sub : undefined)];
  };

  const single = only(centre);
  const n = single && isOpen(single) ? single : null;
  let made: Row;
  if (n?.t === "frac") made = [{ ...n, num: at("num"), den: at("den").length > 0 ? at("den") : n.den }, ...at("right")];
  else if (n?.t === "op") {
    let next: FNode = n;
    if (at("upper").length > 0) next = withSlot(next, "upper", at("upper"));
    if (at("lower").length > 0) next = withSlot(next, "lower", at("lower"));
    made = [next, ...powered(at("body"))];
  } else if (n?.t === "root") {
    const deg = at("deg");
    made = [{ ...n, body: powered(at("body")), ...(deg.length > 0 ? { deg } : {}) }];
  } else if (n?.t === "fence") made = powered([{ ...n, body: at("body") }]);
  else if (n?.t === "accent") made = [...powered([{ ...n, body: at("body") }]), ...at("right")];
  else {
    const mark = only(at("accent"));
    const base = mark ? [wrapRow(mark, centre)] : centre;
    made = [...powered(base), ...at("right")];
  }
  return [...at("left"), ...made];
}

/** In Matriks mode every cell is a cell of the matrix. */
export function craftMatrix(cells: Cells, columns: number, env: MatrixEnv): Row | null {
  if (cells.every((c) => c.length === 0)) return null;
  const rows = Math.ceil(cells.length / columns);
  return [matrix(env, Array.from({ length: rows }, (_, r) => Array.from({ length: columns }, (_, c) => cells[r * columns + c] ?? [])))];
}

/** Slots of a result that still wait for a block. */
export const missingSlots = (result: Row | null) => (result ? countEmpty(result) : 0);

/** Whether a block is one the grid spreads over its cells instead of placing it: an empty power or index. */
export function isScriptTemplate(row: Row): boolean {
  const n = only(row);
  return n?.t === "script" && n.base.length === 0;
}

/** The cells an empty power or index fills: its power top right, its index bottom right. */
export function spreadScript(cells: Cells, row: Row): { cells: Cells; hint: string } | null {
  const n = only(row);
  if (n?.t !== "script" || n.base.length > 0) return null;
  const next = [...cells];
  if (n.sup && n.sup.length > 0) next[CELL.TR] = n.sup;
  if (n.sub && n.sub.length > 0) next[CELL.BR] = n.sub;
  const where = n.sup !== undefined && n.sub !== undefined ? "pangkat di kanan atas, indeks di kanan bawah" : n.sup !== undefined ? "pangkat di kanan atas" : "indeks di kanan bawah";
  return { cells: next, hint: `Taruh dasarnya di tengah, ${where}.` };
}

// ------------------------------------------------------------------ the recipe book

export type Recipe = { id: string; label: string; hint: string; cells: StoredRow[] };

const s = (v: string): StoredRow => [...(v.startsWith("\\") ? [v] : v)].map((c) => ({ t: "sym", v: c }));
const cells = (at: Partial<Record<keyof typeof CELL, StoredRow>>): StoredRow[] => {
  const out: StoredRow[] = Array.from({ length: CELL_COUNT }, () => []);
  for (const [k, v] of Object.entries(at)) out[CELL[k as keyof typeof CELL]] = v;
  return out;
};

export const RECIPES: readonly Recipe[] = [
  { id: "pangkat", label: "Pangkat", hint: "Pangkat di kanan atas dasarnya.", cells: cells({ C: s("x"), TR: s("2") }) },
  { id: "indeks", label: "Indeks", hint: "Indeks di kanan bawah dasarnya.", cells: cells({ C: s("x"), BR: s("i") }) },
  { id: "pangkat-indeks", label: "Pangkat dan indeks", hint: "Keduanya boleh dipakai bersama.", cells: cells({ C: s("x"), TR: s("2"), BR: s("i") }) },
  { id: "pecahan", label: "Pecahan", hint: "Garis pecahan di tengah, pembilang di atas, penyebut di bawah.", cells: cells({ C: [{ t: "frac", kind: "frac", num: [], den: [] }], T: s("a"), B: s("b") }) },
  { id: "akar", label: "Akar kuadrat", hint: "Tanda akar di tengah, isinya di kanan.", cells: cells({ C: [{ t: "root", body: [] }], R: s("x") }) },
  { id: "akar-n", label: "Akar pangkat n", hint: "Derajatnya di kiri atas tanda akar.", cells: cells({ C: [{ t: "root", body: [] }], TL: s("3"), R: s("x") }) },
  { id: "jumlah", label: "Jumlah berbatas", hint: "Batas di atas dan di bawah ∑, yang dijumlah di kanan.", cells: cells({ C: [{ t: "op", v: "\\sum" }], T: s("n"), B: s("i=1"), R: s("x"), BR: s("i") }) },
  { id: "integral", label: "Integral tentu", hint: "Batas di atas dan di bawah ∫, isinya di kanan.", cells: cells({ C: [{ t: "op", v: "\\int" }], T: s("b"), B: s("a"), R: s("xdx") }) },
  { id: "limit", label: "Limit", hint: "Yang mendekati ditaruh di bawah lim.", cells: cells({ C: [{ t: "op", v: "\\lim" }], B: [...s("x"), ...s("\\to"), ...s("0")], R: [...s("f"), { t: "fence", l: "(", r: ")", body: s("x") }] }) },
  { id: "kurung", label: "Kurung berpangkat", hint: "Kurung di tengah, isinya di kanan, pangkat di kanan atas.", cells: cells({ C: [{ t: "fence", l: "(", r: ")", body: [] }], R: s("a+b"), TR: s("2") }) },
  { id: "topi", label: "Topi dan garis atas", hint: "Tanda di petak atas, hurufnya di tengah.", cells: cells({ C: s("x"), T: [{ t: "accent", a: "bar", body: [] }] }) },
];


