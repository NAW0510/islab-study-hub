/**
 * A formula as a tree of blocks: the one source of truth of the Rumus book.
 * LaTeX is derived from it (latex.ts), the crafting table edits it, the
 * database stores it without ids. Everything here is pure: each edit returns
 * a new tree and the place the caret goes next.
 *
 * A row is a list of nodes side by side. A structure (fraction, power, root,
 * …) holds rows in named slots; an empty slot is an empty row and shows as a
 * small square until something is put in it. Optional slots (a power, a
 * limit, a root's degree) are simply absent while unused.
 */

import { FORMULA_CONFIG as C } from "./config";

export type FenceMark = "(" | ")" | "[" | "]" | "\\{" | "\\}" | "|" | "\\|" | "\\langle" | "\\rangle" | "\\lfloor" | "\\rfloor" | "\\lceil" | "\\rceil" | ".";
export type AccentName =
  | "hat" | "widehat" | "bar" | "overline" | "vec" | "tilde" | "widetilde" | "dot" | "ddot" | "check" | "underline"
  | "mathbf" | "boldsymbol" | "mathrm" | "mathsf";
export type MatrixEnv = "matrix" | "pmatrix" | "bmatrix" | "Bmatrix" | "vmatrix" | "Vmatrix" | "cases";

type Shape<R> =
  | { t: "sym"; v: string }
  | { t: "text"; v: string }
  | { t: "script"; base: R; sup?: R; sub?: R }
  | { t: "frac"; kind: "frac" | "binom"; num: R; den: R }
  | { t: "root"; body: R; deg?: R }
  | { t: "op"; v: string; lower?: R; upper?: R }
  | { t: "fence"; l: FenceMark; r: FenceMark; body: R }
  | { t: "accent"; a: AccentName; body: R }
  | { t: "matrix"; env: MatrixEnv; cells: R[][] };

/** As kept in the database: no ids. */
export type StoredNode = Shape<StoredNode[]>;
export type StoredRow = StoredNode[];

/** As edited: every node has an id, unique within what is on the table. */
export type FNode = Shape<FNode[]> & { id: string };
export type Row = FNode[];

export const FENCE_MARKS: readonly FenceMark[] = ["(", ")", "[", "]", "\\{", "\\}", "|", "\\|", "\\langle", "\\rangle", "\\lfloor", "\\rfloor", "\\lceil", "\\rceil", "."];
export const ACCENTS: readonly AccentName[] = ["hat", "widehat", "bar", "overline", "vec", "tilde", "widetilde", "dot", "ddot", "check", "underline", "mathbf", "boldsymbol", "mathrm", "mathsf"];
export const MATRIX_ENVS: readonly MatrixEnv[] = ["matrix", "pmatrix", "bmatrix", "Bmatrix", "vmatrix", "Vmatrix", "cases"];

/** Which row: a node's slot, or the formula itself (`node` null). */
export type SlotRef = { node: string | null; slot: string };
/** Between two blocks of a row: `i` blocks stand before it. */
export type Caret = { at: SlotRef; i: number };
export type Edit = { root: Row; caret: Caret };

export const ROOT: SlotRef = { node: null, slot: "root" };

/** Stands where "Susun ulang" took a block out (round.ts): looks like an empty slot, and is a block of its own. */
export const HOLE = "\\square";

// ------------------------------------------------------------------ ids

let counter = 0;
const nextId = () => `n${(++counter).toString(36)}`;

/** A stored row with fresh ids. */
export function tag(row: readonly StoredNode[]): Row {
  return row.map((node) => ({ ...mapShape(node, tag), id: nextId() }) as FNode);
}

/** A row without ids, ready for the database. */
export function untag(row: Row): StoredRow {
  return row.map((node) => {
    const { id: _id, ...rest } = node;
    void _id;
    return mapShape(rest as Shape<Row>, untag);
  });
}

/** The same blocks again, with ids of their own. */
export const copyRow = (row: Row): Row => tag(untag(row));

function mapShape<A, B>(node: Shape<A>, f: (row: A) => B): Shape<B> {
  switch (node.t) {
    case "sym":
    case "text":
      return { ...node };
    case "script":
      return { t: "script", base: f(node.base), ...(node.sup !== undefined ? { sup: f(node.sup) } : {}), ...(node.sub !== undefined ? { sub: f(node.sub) } : {}) };
    case "frac":
      return { t: "frac", kind: node.kind, num: f(node.num), den: f(node.den) };
    case "root":
      return { t: "root", body: f(node.body), ...(node.deg !== undefined ? { deg: f(node.deg) } : {}) };
    case "op":
      return { t: "op", v: node.v, ...(node.lower !== undefined ? { lower: f(node.lower) } : {}), ...(node.upper !== undefined ? { upper: f(node.upper) } : {}) };
    case "fence":
      return { t: "fence", l: node.l, r: node.r, body: f(node.body) };
    case "accent":
      return { t: "accent", a: node.a, body: f(node.body) };
    case "matrix":
      return { t: "matrix", env: node.env, cells: node.cells.map((cells) => cells.map(f)) };
  }
}

// ------------------------------------------------------------------ slots

export type Slot<R = Row> = { name: string; row: R; optional: boolean };

/** The slots a node has now, in reading order. */
export function slotsOf<R>(node: Shape<R>): Slot<R>[] {
  const out: Slot<R>[] = [];
  const add = (name: string, row: R | undefined, optional = false) => {
    if (row !== undefined) out.push({ name, row, optional });
  };
  switch (node.t) {
    case "script":
      add("base", node.base);
      add("sup", node.sup, true);
      add("sub", node.sub, true);
      break;
    case "frac":
      add("num", node.num);
      add("den", node.den);
      break;
    case "root":
      add("deg", node.deg, true);
      add("body", node.body);
      break;
    case "op":
      add("lower", node.lower, true);
      add("upper", node.upper, true);
      break;
    case "fence":
    case "accent":
      add("body", node.body);
      break;
    case "matrix":
      node.cells.forEach((cells, r) => cells.forEach((cell, c) => add(`c${r}-${c}`, cell)));
      break;
  }
  return out;
}

/** The node with one slot set (or, for an optional slot, removed with `undefined`). */
export function withSlot(node: FNode, name: string, row: Row | undefined): FNode {
  if (node.t === "matrix") {
    const [r, c] = name.slice(1).split("-").map(Number);
    return { ...node, cells: node.cells.map((cells, i) => (i === r ? cells.map((cell, j) => (j === c ? (row ?? []) : cell)) : cells)) };
  }
  const next = { ...node } as Record<string, unknown>;
  if (row === undefined) delete next[name];
  else next[name] = row;
  return next as unknown as FNode;
}

export const isLeaf = (node: Shape<unknown>) => node.t === "sym" || node.t === "text";

/** A structure nothing has been put in yet: a fraction bar, an empty root, a bare ∑. */
export function isTemplate(node: FNode): boolean {
  if (isLeaf(node)) return false;
  return slotsOf(node).every((s) => s.row.length === 0);
}

/** The first node of `row` for which `test` holds, depth first. */
export function some(row: Row, test: (node: FNode) => boolean): boolean {
  return row.some((node) => test(node) || slotsOf(node).some((s) => some(s.row, test)));
}

/** Slots that still show their little square. */
export function countEmpty(row: Row): number {
  let n = 0;
  for (const node of row) for (const s of slotsOf(node)) n += s.row.length === 0 ? 1 : countEmpty(s.row);
  return n;
}

export function countNodes(row: readonly Shape<unknown>[]): number {
  let n = 0;
  for (const node of row) {
    n += 1;
    for (const s of slotsOf(node)) n += countNodes(s.row as readonly Shape<unknown>[]);
  }
  return n;
}

export function depthOf(row: readonly Shape<unknown>[]): number {
  let deepest = 0;
  for (const node of row) for (const s of slotsOf(node)) deepest = Math.max(deepest, depthOf(s.row as readonly Shape<unknown>[]));
  return row.length === 0 ? deepest : deepest + 1;
}

// ------------------------------------------------------------------ reading and writing by reference

export type Found = { node: FNode; at: SlotRef; i: number };

export function find(root: Row, id: string, at: SlotRef = ROOT): Found | null {
  for (let i = 0; i < root.length; i++) {
    const node = root[i];
    if (node.id === id) return { node, at, i };
    for (const s of slotsOf(node)) {
      const hit = find(s.row, id, { node: node.id, slot: s.name });
      if (hit) return hit;
    }
  }
  return null;
}

export function rowAt(root: Row, at: SlotRef): Row | null {
  if (at.node === null) return root;
  const owner = find(root, at.node);
  return owner ? (slotsOf(owner.node).find((s) => s.name === at.slot)?.row ?? null) : null;
}

/** `root` with one node changed: `f` returns what stands in its place. */
function replace(root: Row, id: string, f: (node: FNode) => Row): Row {
  let changed = false;
  const out: Row = [];
  for (const node of root) {
    if (node.id === id) {
      out.push(...f(node));
      changed = true;
      continue;
    }
    let next = node;
    for (const s of slotsOf(node)) {
      const row = replace(s.row, id, f);
      if (row !== s.row) {
        next = withSlot(next, s.name, row);
        changed = true;
        break; // ids are unique: only one slot can hold it
      }
    }
    out.push(next);
  }
  return changed ? out : root;
}

export const replaceNode = (root: Row, id: string, row: Row): Row => replace(root, id, () => row);

export function setRow(root: Row, at: SlotRef, row: Row): Row {
  if (at.node === null) return row;
  return replace(root, at.node, (node) => [withSlot(node, at.slot, row)]);
}

/** A caret that surely exists: clamped to its row, or the end of the formula when its row is gone. */
export function safeCaret(root: Row, caret: Caret): Caret {
  const row = rowAt(root, caret.at);
  if (!row) return { at: ROOT, i: root.length };
  return { at: caret.at, i: Math.max(0, Math.min(caret.i, row.length)) };
}

export const sameCaret = (a: Caret, b: Caret) => a.at.node === b.at.node && a.at.slot === b.at.slot && a.i === b.i;

// ------------------------------------------------------------------ the caret

/** Every place the caret can stand, in reading order. */
export function carets(row: Row, at: SlotRef = ROOT): Caret[] {
  const out: Caret[] = [];
  row.forEach((node, i) => {
    out.push({ at, i });
    for (const s of slotsOf(node)) out.push(...carets(s.row, { node: node.id, slot: s.name }));
  });
  out.push({ at, i: row.length });
  return out;
}

export function moveCaret(root: Row, caret: Caret, by: -1 | 1): Caret {
  const all = carets(root);
  const here = all.findIndex((c) => sameCaret(c, caret));
  return all[Math.max(0, Math.min(all.length - 1, here + by))] ?? { at: ROOT, i: root.length };
}

const ABOVE: Record<string, string> = { den: "num", sub: "sup", lower: "upper", base: "sup", body: "deg" };
const BELOW: Record<string, string> = { num: "den", sup: "sub", upper: "lower", base: "sub", deg: "body" };

/** Up or down: to the slot above or below, in the nearest structure that has one. */
export function moveCaretVertical(root: Row, caret: Caret, by: -1 | 1): Caret {
  let at = caret.at;
  while (at.node !== null) {
    const owner = find(root, at.node);
    if (!owner) break;
    let target: string | undefined;
    if (owner.node.t === "matrix") {
      const [r, c] = at.slot.slice(1).split("-").map(Number);
      target = `c${r + by}-${c}`;
    } else target = (by < 0 ? ABOVE : BELOW)[at.slot];
    const slot = slotsOf(owner.node).find((s) => s.name === target);
    if (slot) return { at: { node: owner.node.id, slot: slot.name }, i: slot.row.length };
    at = owner.at;
  }
  return caret;
}

/** Right after a node. */
export function caretAfter(root: Row, id: string): Caret {
  const hit = find(root, id);
  return hit ? { at: hit.at, i: hit.i + 1 } : { at: ROOT, i: root.length };
}

/** The first empty slot inside `row` (so filling a template goes on by itself), or null. */
export function firstEmpty(row: Row): Caret | null {
  for (const node of row) {
    for (const s of slotsOf(node)) {
      if (s.row.length === 0) return { at: { node: node.id, slot: s.name }, i: 0 };
      const inner = firstEmpty(s.row);
      if (inner) return inner;
    }
  }
  return null;
}

// ------------------------------------------------------------------ building

const node = <T extends Shape<Row>>(shape: T): FNode => ({ ...shape, id: nextId() }) as FNode;

export const sym = (v: string): FNode => node({ t: "sym", v });
export const frac = (num: Row, den: Row): FNode => node({ t: "frac", kind: "frac", num, den });
export const fence = (body: Row, l: FenceMark = "(", r: FenceMark = ")"): FNode => node({ t: "fence", l, r, body });
export const script = (base: Row, sup?: Row, sub?: Row): FNode => node({ t: "script", base, ...(sup ? { sup } : {}), ...(sub ? { sub } : {}) });
export const matrix = (env: MatrixEnv, cells: Row[][]): FNode => node({ t: "matrix", env, cells });

const isNumber = (row: Row) => row.length > 0 && row.every((n) => n.t === "sym" && (/^\d$/.test(n.v) || n.v === "." || n.v === "{,}"));

/**
 * A power or an index applies to the whole base: a base of several blocks, or
 * one that would read ambiguously (a fraction, a power, a ∑ with its limits),
 * gets parentheses first.
 */
export function asBase(row: Row): Row {
  if (row.length === 0 || isNumber(row)) return row;
  if (row.length > 1) return [fence(row)];
  const [only] = row;
  const loose = (only.t === "frac" && only.kind === "frac") || only.t === "script" || (only.t === "op" && !isTemplate(only));
  return loose ? [fence(row)] : row;
}

/** The slot a structure takes something into when it is dropped on a block ("bungkus"), or null when it has none. */
export function wrapSlot(node: FNode): string | null {
  switch (node.t) {
    case "script":
      return node.base.length === 0 ? "base" : null;
    case "frac":
      return node.num.length === 0 ? "num" : null;
    case "root":
    case "fence":
    case "accent":
      return node.body.length === 0 ? "body" : null;
    case "matrix":
      return isTemplate(node) ? "c0-0" : null;
    default:
      return null;
  }
}

/** A structure put around some blocks. */
export function wrapRow(template: FNode, row: Row): FNode {
  const slot = wrapSlot(template);
  if (!slot) return template;
  return withSlot(template, slot, template.t === "script" ? asBase(row) : row);
}

// ------------------------------------------------------------------ editing

export function insert(root: Row, caret: Caret, row: Row): Edit {
  const here = safeCaret(root, caret);
  const into = rowAt(root, here.at) ?? root;
  const next = setRow(root, here.at, [...into.slice(0, here.i), ...row, ...into.slice(here.i)]);
  // A template asks for its first slot; anything else leaves the caret behind it.
  return { root: next, caret: firstEmpty(row) ?? { at: here.at, i: here.i + row.length } };
}

/** An optional slot that lost its last block disappears, and a power without powers is just its base. */
function tidy(root: Row, at: SlotRef): Edit | null {
  if (at.node === null) return null;
  const owner = find(root, at.node);
  if (!owner) return null;
  const slot = slotsOf(owner.node).find((s) => s.name === at.slot);
  if (!slot || slot.row.length > 0 || !slot.optional) return null;
  const trimmed = withSlot(owner.node, at.slot, undefined);
  if (trimmed.t === "script" && trimmed.sup === undefined && trimmed.sub === undefined) {
    return { root: replaceNode(root, owner.node.id, trimmed.base), caret: { at: owner.at, i: owner.i + trimmed.base.length } };
  }
  return { root: replaceNode(root, owner.node.id, [trimmed]), caret: { at: owner.at, i: owner.i + 1 } };
}

/** Take a node out (dragged away, thrown in the bin, "Hapus"). */
export function remove(root: Row, id: string): Edit {
  const hit = find(root, id);
  if (!hit) return { root, caret: { at: ROOT, i: root.length } };
  const next = replaceNode(root, id, []);
  return tidy(next, hit.at) ?? { root: next, caret: { at: hit.at, i: hit.i } };
}

/**
 * Put `row` in a power or index place of a node. Limits of a ∑ count as such;
 * a node that already has a power takes the blocks into it; the only block of
 * a power's base hands them to that power.
 */
export function attach(root: Row, id: string, where: "sup" | "sub", row: Row = []): Edit {
  const hit = find(root, id);
  if (!hit) return { root, caret: { at: ROOT, i: root.length } };
  const put = (owner: FNode, slot: string): Edit => {
    const before = slotsOf(owner).find((s) => s.name === slot)?.row ?? [];
    const next = replaceNode(root, owner.id, [withSlot(owner, slot, [...before, ...row])]);
    const at = { node: owner.id, slot };
    return { root: next, caret: firstEmpty(row) ?? { at, i: before.length + row.length } };
  };
  if (hit.node.t === "op") return put(hit.node, where === "sup" ? "upper" : "lower");
  if (hit.node.t === "script") return put(hit.node, where);
  if (hit.at.slot === "base" && hit.at.node !== null) {
    const owner = find(root, hit.at.node)?.node;
    if (owner?.t === "script" && owner.base.length === 1) return put(owner, where);
  }
  const made = where === "sup" ? script(asBase([hit.node]), row) : script(asBase([hit.node]), undefined, row);
  return { root: replaceNode(root, id, [made]), caret: firstEmpty(row) ?? { at: { node: made.id, slot: where }, i: row.length } };
}

/** Put a structure around a node, and go on to its next empty slot. */
export function wrap(root: Row, id: string, template: FNode): Edit {
  const hit = find(root, id);
  if (!hit || !wrapSlot(template)) return { root, caret: { at: ROOT, i: root.length } };
  const made = wrapRow(template, [hit.node]);
  const next = replaceNode(root, id, [made]);
  return { root: next, caret: firstEmpty([made]) ?? caretAfter(next, made.id) };
}

export type Zone = "left" | "right" | "sup" | "sub" | "top" | "bottom" | "middle";

/** What a zone around a block does with the blocks carried there (shown next to the pointer), or null when it does nothing. */
export function zoneLabel(target: FNode, zone: Zone, carried: Row): string | null {
  const only = carried.length === 1 ? carried[0] : null;
  switch (zone) {
    case "left":
      return "di kiri";
    case "right":
      return "di kanan";
    case "sup":
      return target.t === "op" ? "batas atas" : "pangkat";
    case "sub":
      return target.t === "op" ? "batas bawah" : "indeks";
    case "top":
      if (target.t === "op") return "batas atas";
      if (only?.t === "accent" && wrapSlot(only)) return "bungkus";
      return "pembilang";
    case "bottom":
      return target.t === "op" ? "batas bawah" : "penyebut";
    case "middle":
      if (only && wrapSlot(only)) return "bungkus";
      return "ganti";
  }
}

/** Drop blocks in a zone around a block on the board. */
export function dropOn(root: Row, id: string, zone: Zone, carried: Row): Edit {
  const hit = find(root, id);
  if (!hit) return insert(root, { at: ROOT, i: root.length }, carried);
  const only = carried.length === 1 ? carried[0] : null;
  if (zone === "left") return insert(root, { at: hit.at, i: hit.i }, carried);
  if (zone === "right") return insert(root, { at: hit.at, i: hit.i + 1 }, carried);
  if (zone === "sup" || zone === "sub") return attach(root, id, zone, carried);
  if (hit.node.t === "op" && zone !== "middle") return attach(root, id, zone === "top" ? "sup" : "sub", carried);
  if (only && wrapSlot(only) && (zone === "middle" || (zone === "top" && only.t === "accent"))) return wrap(root, id, only);
  if (zone === "middle") {
    const next = replaceNode(root, id, carried);
    return { root: next, caret: firstEmpty(carried) ?? { at: hit.at, i: hit.i + carried.length } };
  }
  const made = zone === "top" ? frac(carried, [hit.node]) : frac([hit.node], carried);
  const next = replaceNode(root, id, [made]);
  return { root: next, caret: firstEmpty([made]) ?? caretAfter(next, made.id) };
}

/** Leave the slot the caret is in: right after its structure. */
export function leaveSlot(root: Row, caret: Caret): Caret {
  return caret.at.node === null ? { at: ROOT, i: root.length } : caretAfter(root, caret.at.node);
}

export function backspace(root: Row, caret: Caret): Edit {
  const here = safeCaret(root, caret);
  const row = rowAt(root, here.at) ?? root;
  if (here.i > 0) {
    const before = row[here.i - 1];
    if (isLeaf(before) || isTemplate(before)) {
      return { root: setRow(root, here.at, [...row.slice(0, here.i - 1), ...row.slice(here.i)]), caret: { at: here.at, i: here.i - 1 } };
    }
    // Into the structure rather than losing all of it at once.
    const last = slotsOf(before).at(-1) as Slot;
    return { root, caret: { at: { node: before.id, slot: last.name }, i: last.row.length } };
  }
  if (here.at.node === null) return { root, caret: here };
  const tidied = tidy(root, here.at);
  if (tidied) return tidied;
  const owner = find(root, here.at.node) as Found;
  if (isTemplate(owner.node)) return remove(root, owner.node.id);
  // Taking away a wrapper keeps what is in it.
  if ((owner.node.t === "fence" || owner.node.t === "accent" || (owner.node.t === "root" && !owner.node.deg)) && here.at.slot === "body") {
    return { root: replaceNode(root, owner.node.id, owner.node.body), caret: { at: owner.at, i: owner.i } };
  }
  return { root, caret: moveCaret(root, here, -1) };
}

/** What a "/" takes as its numerator: the blocks since the last sign. */
const STOPS = new Set(["+", "-", "=", "<", ">", ",", ";", ":", "\\pm", "\\mp", "\\leq", "\\geq", "\\neq", "\\approx", "\\sim", "\\to", "\\Rightarrow", "\\iff", "\\mid"]);

const TYPED: Record<string, string> = { "*": "\\cdot", "%": "\\%", "×": "\\times", "÷": "\\div", "·": "\\cdot", "−": "-", "∞": "\\infty", "≤": "\\leq", "≥": "\\geq", "≠": "\\neq" };
/** The symbol a key stands for: "*" is ⋅. */
export const typedSymbol = (ch: string): string => TYPED[ch] ?? ch;
export const OPENERS: Record<string, [FenceMark, FenceMark]> = { "(": ["(", ")"], "[": ["[", "]"], "{": ["\\{", "\\}"] };

/** One typed character, or null when the board has no use for it. */
export function type(root: Row, caret: Caret, ch: string): Edit | null {
  const here = safeCaret(root, caret);
  const row = rowAt(root, here.at) ?? root;
  if (ch === " ") return { root, caret: here.at.node !== null && here.i === row.length ? leaveSlot(root, here) : here };
  if (ch === "^" || ch === "_") {
    const slot = ch === "^" ? "sup" : "sub";
    if (here.i === 0) return insert(root, here, [ch === "^" ? script([], []) : script([], undefined, [])]);
    return attach(root, row[here.i - 1].id, slot);
  }
  if (ch === "/") {
    let from = here.i;
    while (from > 0) {
      const n = row[from - 1];
      if (n.t === "sym" && STOPS.has(n.v)) break;
      if (n.t === "op") break;
      from -= 1;
    }
    const num = row.slice(from, here.i);
    // One pair of parentheses around the numerator has done its work.
    const inner = num.length === 1 && num[0].t === "fence" && num[0].l === "(" && num[0].r === ")" ? num[0].body : num;
    const made = frac(inner, []);
    return {
      root: setRow(root, here.at, [...row.slice(0, from), made, ...row.slice(here.i)]),
      caret: { at: { node: made.id, slot: inner.length > 0 ? "den" : "num" }, i: 0 },
    };
  }
  if (OPENERS[ch]) {
    const [l, r] = OPENERS[ch];
    const made = fence([], l, r);
    return insert(root, here, [made]);
  }
  if (ch === ")" || ch === "]" || ch === "}") {
    // Out of the nearest pair of brackets.
    let at = here.at;
    while (at.node !== null) {
      const owner = find(root, at.node) as Found;
      if (owner.node.t === "fence") return { root, caret: { at: owner.at, i: owner.i + 1 } };
      at = owner.at;
    }
    return null;
  }
  const v = TYPED[ch] ?? ch;
  if (!/^[A-Za-z0-9+\-=<>!,.:;|']$/.test(v) && !v.startsWith("\\")) return null;
  return insert(root, here, [sym(v)]);
}

// ------------------------------------------------------------------ validation

/** Letters the text block may hold: enough for "jika x > 0", nothing LaTeX would read as a command. */
export const cleanText = (value: string) => value.replace(/[\\{}$%#&_^~`]/g, "").replace(/\s+/g, " ").slice(0, C.TEXT_MAX);

export type Checked = { row: StoredRow } | { error: string };

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/**
 * A tree from outside (the browser's request, a draft, the database): only the
 * known shapes and symbols pass, everything else in it is dropped or refused.
 * `complete` also refuses empty slots, for saving.
 */
export function checkTree(value: unknown, isSymbol: (v: string) => boolean, isOp: (v: string) => boolean, complete: boolean): Checked {
  let nodes = 0;
  class Refused extends Error {}
  const refuse = (message: string): never => {
    throw new Refused(message);
  };
  const row = (x: unknown, depth: number): StoredRow => {
    if (!Array.isArray(x)) return refuse("Susunan rumus tidak dikenal.");
    if (depth > C.MAX_DEPTH) return refuse("Rumus terlalu bersarang.");
    return x.map((n) => one(n, depth));
  };
  const slot = (x: unknown, depth: number): StoredRow => {
    const out = row(x, depth + 1);
    if (complete && out.length === 0) refuse("Masih ada slot kosong di rumus ini.");
    return out;
  };
  const one = (x: unknown, depth: number): StoredNode => {
    nodes += 1;
    if (nodes > C.MAX_NODES) refuse(`Rumus terlalu panjang (maksimal ${C.MAX_NODES} balok).`);
    if (!isObject(x)) return refuse("Susunan rumus tidak dikenal.");
    switch (x.t) {
      case "sym":
        return typeof x.v === "string" && isSymbol(x.v) ? { t: "sym", v: x.v } : refuse("Ada simbol yang tidak dikenal.");
      case "text": {
        const v = typeof x.v === "string" ? cleanText(x.v) : "";
        return v.trim() ? { t: "text", v } : refuse("Balok teks masih kosong.");
      }
      case "script": {
        if (x.sup === undefined && x.sub === undefined) return refuse("Susunan rumus tidak dikenal.");
        return {
          t: "script",
          base: slot(x.base, depth),
          ...(x.sup !== undefined ? { sup: slot(x.sup, depth) } : {}),
          ...(x.sub !== undefined ? { sub: slot(x.sub, depth) } : {}),
        };
      }
      case "frac":
        return { t: "frac", kind: x.kind === "binom" ? "binom" : "frac", num: slot(x.num, depth), den: slot(x.den, depth) };
      case "root":
        return { t: "root", body: slot(x.body, depth), ...(x.deg !== undefined ? { deg: slot(x.deg, depth) } : {}) };
      case "op": {
        if (typeof x.v !== "string" || !isOp(x.v)) return refuse("Ada simbol yang tidak dikenal.");
        return {
          t: "op",
          v: x.v,
          ...(x.lower !== undefined ? { lower: slot(x.lower, depth) } : {}),
          ...(x.upper !== undefined ? { upper: slot(x.upper, depth) } : {}),
        };
      }
      case "fence": {
        if (!FENCE_MARKS.includes(x.l as FenceMark) || !FENCE_MARKS.includes(x.r as FenceMark)) return refuse("Ada kurung yang tidak dikenal.");
        return { t: "fence", l: x.l as FenceMark, r: x.r as FenceMark, body: slot(x.body, depth) };
      }
      case "accent":
        return ACCENTS.includes(x.a as AccentName) ? { t: "accent", a: x.a as AccentName, body: slot(x.body, depth) } : refuse("Ada tanda yang tidak dikenal.");
      case "matrix": {
        const cells = x.cells;
        if (!MATRIX_ENVS.includes(x.env as MatrixEnv) || !Array.isArray(cells) || cells.length === 0 || cells.length > C.MATRIX_MAX) return refuse("Ukuran matriks tidak valid.");
        const width = Array.isArray(cells[0]) ? cells[0].length : 0;
        if (width === 0 || width > C.MATRIX_MAX || cells.some((r) => !Array.isArray(r) || r.length !== width)) return refuse("Ukuran matriks tidak valid.");
        return { t: "matrix", env: x.env as MatrixEnv, cells: (cells as unknown[][]).map((r) => r.map((cell) => slot(cell, depth))) };
      }
      default:
        return refuse("Susunan rumus tidak dikenal.");
    }
  };
  try {
    return { row: row(value, 0) };
  } catch (e) {
    if (e instanceof Refused) return { error: e.message };
    throw e;
  }
}
