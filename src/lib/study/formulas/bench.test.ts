import { describe, expect, it } from "vitest";
import {
  activeCells, addScript, clearBoard, dropLabel, eraseForward, eraseOnBoard, fromDraft, insertTree, isEmptyBench, loadRecipe, moveOnBoard, newBench, pick, place, putAtCaret, redo, remember, resizeMatrix,
  resultOf, selectParent, setCaret, setMatrixSize, setMode, setText, toDraft, toolTarget, typeInCell, typeOnBoard, undo, wrapWith, type Bench, type Carry, type Source, type Target,
} from "./bench";
import { fromLatex, toLatex } from "./latex";
import { CELL, RECIPES } from "./recipes";
import { ROOT, type StoredRow } from "./tree";
import { aimAt, nodeAt, resolveDrop, zoneOf, type NodeBox } from "./zones";

const read = (tex: string): StoredRow => (fromLatex(tex) as { row: StoredRow }).row;
const inv = (id: string): Source => ({ from: "inventaris", id });
const move = (b: Bench, source: Source, target: Target) => place(b, pick(b, source) as Carry, target);
const cell = (i: number): Target => ({ to: "petak", i });
const end = (b: Bench): Target => ({ to: "papan", drop: { kind: "caret", caret: { at: ROOT, i: b.board.length } } });
const typed = (text: string, b = newBench()) => [...text].reduce(typeOnBoard, b);
const tex = (b: Bench) => toLatex(b.board);

describe("the table", () => {
  it("says what letting go would do", () => {
    const b = typed("x");
    const two = pick(b, inv("2")) as Carry;
    const at = (zone: "sup" | "sub") => dropLabel(b, two, { to: "papan", drop: { kind: "zone", id: b.board[0].id, zone } });
    expect(at("sup")).toBe("pangkat");
    expect(at("sub")).toBe("indeks");
    expect(dropLabel(b, two, end(b))).toBe("di sini");
    expect(dropLabel(newBench(), two, end(newBench()))).toBeNull();
    expect(dropLabel(b, two, cell(CELL.C))).toBeNull();
  });

  it("crafts a sum and takes it to the board", () => {
    let b = newBench();
    b = move(b, inv("\\sum"), cell(CELL.C));
    b = move(b, inv("n"), cell(CELL.T));
    for (const v of ["i", "=", "1"]) b = move(b, inv(v), cell(CELL.B));
    b = move(b, inv("x"), cell(CELL.R));
    b = move(b, inv("i"), cell(CELL.BR));
    expect(toLatex(resultOf(b.grid) ?? [])).toBe("\\sum_{i = 1}^{n}x_{i}");
    b = move(b, { from: "hasil" }, end(b));
    expect(tex(b)).toBe("\\sum_{i = 1}^{n}x_{i}");
    expect(activeCells(b.grid).every((c) => c.length === 0)).toBe(true);
    b = undo(b);
    expect(tex(b)).toBe("");
    expect(resultOf(b.grid)).not.toBeNull();
    expect(tex(redo(b))).toBe("\\sum_{i = 1}^{n}x_{i}");
  });

  it("nests: a result goes back to the middle and gets a power", () => {
    let b = newBench();
    b = move(b, inv("frac([]/[])"), cell(CELL.C));
    b = move(b, inv("a"), cell(CELL.T));
    b = move(b, inv("b"), cell(CELL.B));
    b = move(b, { from: "hasil" }, cell(CELL.C));
    b = move(b, inv("2"), cell(CELL.TR));
    expect(toLatex(resultOf(b.grid) ?? [])).toBe("\\mathopen{}\\left(\\frac{a}{b}\\right)^{2}");
  });

  it("refuses a cell without a meaning, says why, and changes nothing", () => {
    let b = move(newBench(), inv("x"), cell(CELL.C));
    const before = b.grid;
    b = move(b, inv("2"), cell(CELL.B));
    expect(b.note?.tone).toBe("refuse");
    expect(b.grid).toBe(before);
  });

  it("spreads an empty power over the grid with a hint", () => {
    const b = move(newBench(), inv("script([]^[2])"), cell(CELL.C));
    expect(b.note?.text).toContain("tengah");
    expect(b.grid.cells[CELL.TR]).toHaveLength(1);
  });

  it("replaces a bare structure in the middle, and adds to letters", () => {
    let b = move(newBench(), inv("\\sum"), cell(CELL.C));
    b = move(b, inv("root([])"), cell(CELL.C));
    expect(b.grid.cells[CELL.C].map((n) => n.t)).toEqual(["root"]);
    b = move(newBench(), inv("a"), cell(CELL.C));
    b = move(b, inv("b"), cell(CELL.C));
    expect(b.grid.cells[CELL.C]).toHaveLength(2);
  });

  it("moves blocks between cells, to the board and to the bin", () => {
    let b = move(newBench(), inv("x"), cell(CELL.C));
    b = move(b, { from: "petak", i: CELL.C }, cell(CELL.L));
    expect(b.grid.cells[CELL.L]).toHaveLength(1);
    expect(b.grid.cells[CELL.C]).toHaveLength(0);
    b = move(b, { from: "petak", i: CELL.L }, end(b));
    expect(tex(b)).toBe("x");
    b = move(b, { from: "papan", id: b.board[0].id }, cell(CELL.C));
    expect(tex(b)).toBe("");
    expect(b.grid.cells[CELL.C]).toHaveLength(1);
    b = move(b, { from: "petak", i: CELL.C }, { to: "buang" });
    expect(isEmptyBench(b)).toBe(true);
  });

  it("types into a cell and makes a matrix", () => {
    let b = setMode(newBench(), "matriks");
    [..."abcd"].forEach((ch, i) => (b = typeInCell(b, i, ch)));
    expect(toLatex(resultOf(b.grid) ?? [])).toBe("\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}");
    b = setMatrixSize(b, 2, 3);
    expect(toLatex(resultOf(b.grid) ?? [])).toBe("\\begin{bmatrix} a & b & \\square \\\\ c & d & \\square \\end{bmatrix}");
    b = typeInCell(b, 0, "Backspace");
    expect(activeCells(b.grid)[0]).toHaveLength(0);
    expect(setMatrixSize(b, 9, 0).grid.matrix).toMatchObject({ rows: 5, columns: 1 });
  });

  it("fills the grid from every recipe", () => {
    for (const r of RECIPES) expect(resultOf(loadRecipe(newBench(), r).grid), r.id).not.toBeNull();
  });
});

describe("the board", () => {
  it("moves a power next to its base without losing either", () => {
    let b = typed("x^2");
    const script = b.board[0] as { id: string; sup: { id: string }[] } & (typeof b.board)[0];
    b = move(b, { from: "papan", id: (script as { sup: { id: string }[] }).sup[0].id }, { to: "papan", drop: { kind: "zone", id: script.id, zone: "right" } });
    expect(tex(b)).toBe("x2");
  });

  it("leaves a block that is dropped on itself or inside itself alone", () => {
    const b = typed("a/b");
    const f = b.board[0] as { id: string; num: { id: string }[] } & (typeof b.board)[0];
    const inside = (f as { num: { id: string }[] }).num[0].id;
    expect(move(b, { from: "papan", id: f.id }, { to: "papan", drop: { kind: "zone", id: inside, zone: "sup" } })).toBe(b);
    expect(move(b, { from: "papan", id: f.id }, { to: "papan", drop: { kind: "caret", caret: { at: ROOT, i: 1 } } })).toBe(b);
  });

  it("reorders and swaps in place", () => {
    let b = typed("abc");
    b = move(b, { from: "papan", id: b.board[0].id }, end(b));
    expect(tex(b)).toBe("bca");
    b = move(b, { from: "papan", id: b.board[2].id }, { to: "papan", drop: { kind: "zone", id: b.board[0].id, zone: "sub" } });
    expect(tex(b)).toBe("b_{a}c");
  });

  it("gives the block at hand a power, an index, a root", () => {
    let b = typed("ab");
    expect(toolTarget(b)?.t).toBe("sym");
    b = typeOnBoard(addScript(b, "sup"), "2");
    expect(tex(b)).toBe("ab^{2}");
    b = setCaret(b, { at: ROOT, i: 0 }, b.board[0].id);
    b = wrapWith(b, [{ t: "root", body: [] }]);
    expect(tex(b)).toBe("\\sqrt{a}b^{2}");
    expect(tex(addScript(newBench(), "sub"))).toBe("{\\square}_{\\square}");
    b = selectParent(setCaret(b, b.caret, (b.board[0] as unknown as { body: { id: string }[] }).body[0].id));
    expect(b.selected).toBe(b.board[0].id);
    expect(tex(eraseOnBoard(b))).toBe("b^{2}");
  });

  it("erases forward, clears, and undoes step by step", () => {
    let b = moveOnBoard(typed("abc"), "home");
    b = eraseForward(b);
    expect(tex(b)).toBe("bc");
    b = clearBoard(b);
    expect(tex(b)).toBe("");
    b = undo(undo(b));
    expect(tex(b)).toBe("abc");
    expect(undo(newBench()).board).toEqual([]);
  });

  it("puts a block at the caret, asks a text block for its words, and resizes a matrix", () => {
    let b = putAtCaret(typed("x"), inv('"teks"'));
    expect(b.selected).toBe(b.board[1].id);
    b = setText(b, b.board[1].id, "jika ");
    expect(tex(b)).toBe("x\\text{jika }");
    let m = insertTree(newBench(), read("\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}"));
    m = resizeMatrix(m, m.board[0].id, 0, -1);
    expect(tex(m)).toBe("\\begin{bmatrix} a \\\\ c \\end{bmatrix}");
    expect(resizeMatrix(m, m.board[0].id, 0, -1).note?.tone).toBe("refuse");
  });

  it("refuses a formula that grows too large", () => {
    let b = insertTree(newBench(), Array.from({ length: 400 }, () => ({ t: "sym", v: "x" }) as const));
    expect(b.board).toHaveLength(400);
    b = typeOnBoard(b, "y");
    expect(b.board).toHaveLength(400);
    expect(b.note?.tone).toBe("refuse");
  });
});

describe("drafts and the hotbar", () => {
  it("survive the browser's storage", () => {
    let b = typed("x^2+");
    b = move(b, inv("\\sum"), cell(CELL.C));
    const back = fromDraft(JSON.parse(JSON.stringify(toDraft(b)))) as Bench;
    expect(tex(back)).toBe(tex(b));
    expect(back.grid.cells[CELL.C]).toHaveLength(1);
    expect(fromDraft({ v: 1, board: [{ t: "sym", v: "\\evil" }], cells: [] })).toBeNull();
    expect(fromDraft("x")).toBeNull();
  });

  it("keep what was used last, without shuffling what is there", () => {
    expect(remember(["a", "b"], "b")).toEqual(["a", "b"]);
    expect(remember(["a", "b"], "c")).toEqual(["c", "a", "b"]);
    expect(remember([..."123456789"], "x")).toHaveLength(9);
  });
});

describe("zones", () => {
  const box = (id: string, left: number, top: number, right: number, bottom: number, depth = 0): NodeBox => ({ id, left, top, right, bottom, depth });
  const x = box("x", 100, 100, 130, 140);

  it("reads the place around a block", () => {
    expect(zoneOf(x, 115, 120)).toBe("middle");
    expect(zoneOf(x, 134, 98)).toBe("sup");
    expect(zoneOf(x, 134, 142)).toBe("sub");
    expect(zoneOf(x, 140, 120)).toBe("right");
    expect(zoneOf(x, 92, 120)).toBe("left");
    expect(zoneOf(x, 115, 95)).toBe("top");
    expect(zoneOf(x, 115, 148)).toBe("bottom");
  });

  it("means the innermost block under the pointer, the outermost beside it", () => {
    const frac = box("f", 95, 60, 135, 180);
    const num = { ...x, depth: 1 };
    expect(nodeAt([frac, num], 115, 120)?.id).toBe("x");
    expect(nodeAt([frac, num], 150, 120)?.id).toBe("f");
    expect(nodeAt([frac, num], 400, 120)).toBeNull();
  });

  it("falls into empty slots, and to the ends when far away", () => {
    const slot = { left: 200, top: 100, right: 220, bottom: 120, at: { node: "n", slot: "sup" } };
    expect(resolveDrop([x], [slot], 1, 205, 95)).toEqual({ kind: "caret", caret: { at: slot.at, i: 0 } });
    expect(resolveDrop([x], [], 1, 500, 120)).toEqual({ kind: "caret", caret: { at: ROOT, i: 1 } });
    expect(resolveDrop([x], [], 1, 10, 120)).toEqual({ kind: "caret", caret: { at: ROOT, i: 0 } });
    expect(resolveDrop([], [], 0, 10, 10)).toEqual({ kind: "caret", caret: { at: ROOT, i: 0 } });
  });
});

describe("aiming inside a structure", () => {
  // A wide fraction over a short denominator, "2a", next to x² with its power.
  const frac: NodeBox = { id: "f", depth: 0, left: 0, top: 0, right: 200, bottom: 80 };
  const two: NodeBox = { id: "2", depth: 1, left: 85, top: 48, right: 100, bottom: 74, slot: "den" };
  const a: NodeBox = { id: "a", depth: 1, left: 101, top: 52, right: 115, bottom: 74, slot: "den" };
  const power: NodeBox = { id: "s", depth: 0, left: 220, top: 10, right: 250, bottom: 50 };
  const base: NodeBox = { id: "x", depth: 1, left: 220, top: 26, right: 238, bottom: 50, slot: "base" };
  const nodes = [frac, two, a, power, base];

  it("means the block beside the point", () => {
    expect(aimAt(nodes, 128, 62)?.id).toBe("a");
    expect(aimAt(nodes, 60, 62)?.id).toBe("2");
    expect(resolveDrop(nodes, [], 2, 128, 62)).toEqual({ kind: "zone", id: "a", zone: "right" });
  });

  it("still means the structure far from its blocks, on the bar, and outside", () => {
    expect(aimAt(nodes, 180, 62)?.id).toBe("f");
    expect(aimAt(nodes, 108, 42)?.id).toBe("f");
    expect(aimAt(nodes, 206, 40)?.id).toBe("f");
    expect(aimAt(nodes, 244, 44)?.id).toBe("s");
  });
});
