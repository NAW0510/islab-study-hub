import katex from "katex";
import { describe, expect, it } from "vitest";
import { BLOCKS, blockById, blocksIn, isOperator, isSymbol, searchBlocks, TABS } from "./catalog";
import { FORMULA_CONFIG } from "./config";
import { fromLatex, symbolsOf, toLatex } from "./latex";
import { CELL, craft, craftMatrix, emptyCells, missingSlots, RECIPES, refusal, rolesFor, spreadScript, unusedCells } from "./recipes";
import {
  attach, backspace, carets, checkTree, countEmpty, dropOn, find, insert, moveCaret, moveCaretVertical, remove, ROOT, safeCaret, sym, tag, type, untag, wrap,
  type Caret, type Row, type StoredRow,
} from "./tree";

const render = (tex: string) => katex.renderToString(tex, { throwOnError: true, strict: false, trust: true, displayMode: true });
const block = (id: string): Row => {
  const b = blockById(id);
  if (!b) throw new Error(`no block ${id}`);
  return tag(b.make);
};
const read = (tex: string): StoredRow => {
  const r = fromLatex(tex);
  if ("error" in r) throw new Error(`${tex}: ${r.error}`);
  return r.row;
};
const letters = (text: string): Row => [...text].map(sym);
const typed = (text: string): { root: Row; caret: Caret } => {
  let state = { root: [] as Row, caret: { at: ROOT, i: 0 } as Caret };
  for (const ch of text) {
    const next = type(state.root, state.caret, ch);
    if (!next) throw new Error(`refused ${ch}`);
    state = next;
  }
  return state;
};

/** Formulas a student meets; each must survive tree → LaTeX → tree. */
const FORMULAS: Record<string, string> = {
  abc: "x = \\frac{-b \\pm \\sqrt{b^{2} - 4ac}}{2a}",
  mean: "\\bar{x} = \\frac{1}{n}\\sum_{i = 1}^{n}x_{i}",
  normal: "f(x) = \\frac{1}{\\sigma\\sqrt{2\\pi}}e^{-\\frac{1}{2}\\mathopen{}\\left(\\frac{x - \\mu}{\\sigma}\\right)^{2}}",
  matrix: "\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}",
  cases: "f(x) = \\begin{cases} x & \\text{jika }x > 0 \\\\ 0 & \\text{lainnya} \\end{cases}",
  bayes: "P(A \\mid B) = \\frac{P(B \\mid A)P(A)}{P(B)}",
  softmax: "\\operatorname{softmax}(z)_{i} = \\frac{e^{z_{i}}}{\\sum_{j}e^{z_{j}}}",
  limit: "\\lim_{x \\to 0}\\frac{\\sin x}{x} = 1",
  nested: "\\sqrt[3]{\\frac{a_{1}^{2}}{\\mathopen{}\\left|b\\right|}}",
  binom: "\\binom{n}{k} = \\frac{n!}{k!(n - k)!}",
  gradient: "w \\leftarrow w - \\eta\\nabla\\mathcal{L}(w)",
  argmin: "\\hat{\\theta} = \\operatorname*{argmin}_{\\theta}\\mathcal{L}(\\theta)",
  interval: "[0,1)",
};

describe("catalogue", () => {
  it("has a block of its own under every id, and blocks in every tab", () => {
    expect(new Set(BLOCKS.map((b) => b.id)).size).toBe(BLOCKS.length);
    for (const tab of TABS) expect(blocksIn(tab.id).length, tab.id).toBeGreaterThan(8);
    expect(BLOCKS.length).toBeGreaterThan(230);
  });

  it("renders every block, plain and tagged, and accepts it back", () => {
    for (const b of BLOCKS) {
      expect(() => render(toLatex(b.make)), b.id).not.toThrow();
      expect(() => render(toLatex(tag(b.make), { tags: true })), b.id).not.toThrow();
      expect(checkTree(b.make, isSymbol, isOperator, false), b.id).toEqual({ row: b.make });
    }
  });

  it("finds blocks by Indonesian, English and LaTeX names", () => {
    const first = (q: string) => searchBlocks(q, 10).map((b) => b.id);
    expect(first("akar")[0]).toBe("root([])");
    expect(first("akar pangkat n")).toContain("root([],[])");
    expect(first("sigma")).toEqual(expect.arrayContaining(["\\sigma", "\\Sigma", "\\sum"]));
    expect(first("\\alpha")[0]).toBe("\\alpha");
    expect(first("\\int")[0]).toBe("\\int");
    expect(first("\\frac").length).toBeGreaterThan(0);
    expect(first("pangkat")[0]).toBe("script([]^[])");
    expect(first("standard deviation")).toContain("\\sigma");
    expect(first("x")[0]).toBe("x");
    expect(first("X")[0]).toBe("X");
    expect(first("zzz")).toEqual([]);
    expect(searchBlocks("a", 5)).toHaveLength(5);
  });
});

describe("LaTeX", () => {
  it.each(Object.entries(FORMULAS))("%s survives LaTeX and back", (_, tex) => {
    const tree = read(tex);
    expect(toLatex(tree)).toBe(tex);
    expect(read(toLatex(tree))).toEqual(tree);
    expect(() => render(tex)).not.toThrow();
    expect(checkTree(tree, isSymbol, isOperator, true)).toEqual({ row: tree });
  });

  it("puts an id on every block without changing the spacing", () => {
    for (const tex of Object.values(FORMULAS)) {
      const row = tag(read(tex));
      const plain = render(tex);
      const tagged = render(toLatex(row, { tags: true }));
      const ids: string[] = [];
      const walk = (r: Row) => r.forEach((n) => (ids.push(n.id), Object.values(n).forEach((v) => Array.isArray(v) && (Array.isArray(v[0]) ? v.flat() : [v]).forEach((x) => Array.isArray(x) && walk(x as Row)))));
      walk(row);
      for (const id of ids) expect(tagged, `${tex} ${id}`).toContain(`data-n="${id}"`);
      expect(tagged.match(/class="mspace"/g)?.length, tex).toBe(plain.match(/class="mspace"/g)?.length);
    }
  });

  it("reads what people paste", () => {
    expect(toLatex(read("$$x^2+y_1$$"))).toBe("x^{2} + y_{1}");
    expect(toLatex(read("\\frac12"))).toBe("\\frac{1}{2}");
    expect(toLatex(read("\\dfrac{a}{b} \\le \\left( c \\right)"))).toBe("\\frac{a}{b} \\leq (c)");
    expect(toLatex(read("\\sum\\limits_{i=1}^n i"))).toBe("\\sum_{i = 1}^{n}i");
    expect(toLatex(read("f'(x)"))).toBe("f'(x)");
    expect(toLatex(read("{x^2}^3"))).toBe("{x^{2}}^{3}");
    expect(toLatex(read("|x|"))).toBe("|x|");
  });

  it("names what it cannot read", () => {
    const error = (tex: string) => (fromLatex(tex) as { error: string }).error;
    expect(error("\\foo + \\bar{x}")).toContain("\\foo");
    expect(error("(a+b")).toContain("tidak ditutup");
    expect(error("a+b)")).toContain("tanpa pasangan");
    expect(error("\\frac{a}")).toBeTruthy();
    expect(error("a}")).toBeTruthy();
    expect(error("a & b")).toBeTruthy();
    expect(error("")).toBeTruthy();
    expect(error("\\begin{align} a \\end{align}")).toContain("align");
    expect(error("\\href{https://x.y}{a}")).toContain("\\href");
  });

  it("lists the symbols that need a meaning", () => {
    expect(symbolsOf(read(FORMULAS.mean))).toEqual(["\\bar{x}", "n", "i", "x_{i}"]);
    expect(symbolsOf(read(FORMULAS.abc))).toEqual(["x", "b", "a", "c"]);
    expect(symbolsOf(read("E = mc^2"))).toEqual(["E", "m", "c"]);
    expect(symbolsOf(read("\\sigma_x^2 = \\pi"))).toEqual(["\\sigma_{x}", "x"]);
  });
});

describe("the crafting grid", () => {
  const cells = (at: Partial<Record<keyof typeof CELL, Row>>) => {
    const out = emptyCells();
    for (const [k, v] of Object.entries(at)) out[CELL[k as keyof typeof CELL]] = v;
    return out;
  };
  const made = (at: Parameters<typeof cells>[0]) => toLatex(craft(cells(at)) ?? []);

  it("reads position as meaning", () => {
    expect(made({ C: letters("x"), TR: letters("2") })).toBe("x^{2}");
    expect(made({ C: letters("x"), BR: letters("i") })).toBe("x_{i}");
    expect(made({ C: letters("x"), TR: letters("2"), BR: letters("i"), L: letters("3"), R: letters("y") })).toBe("3x_{i}^{2}y");
    expect(made({ C: block("frac([]/[])"), T: letters("a"), B: letters("b") })).toBe("\\frac{a}{b}");
    expect(made({ C: block("\\sum"), T: letters("n"), B: letters("i=1"), R: letters("x"), BR: letters("i") })).toBe("\\sum_{i = 1}^{n}x_{i}");
    expect(made({ C: block("root([])"), TL: letters("3"), R: letters("x"), TR: letters("2") })).toBe("\\sqrt[3]{x^{2}}");
    expect(made({ C: block("([])"), R: letters("a+b"), TR: letters("2") })).toBe("(a + b)^{2}");
    expect(made({ C: letters("x"), T: block("bar([])") })).toBe("\\bar{x}");
    expect(made({ C: block("hat([])"), B: letters("y"), BR: letters("i") })).toBe("\\hat{y}_{i}");
  });

  it("puts brackets around a base that needs them, and none around a number", () => {
    expect(made({ C: letters("a+b"), TR: letters("2") })).toBe("(a + b)^{2}");
    expect(made({ C: letters("10"), TR: letters("3") })).toBe("{10}^{3}");
    expect(made({ C: tag(read("\\frac{a}{b}")), TR: letters("2") })).toBe("\\mathopen{}\\left(\\frac{a}{b}\\right)^{2}");
    expect(made({ C: tag(read("x_i")), TR: letters("2") })).toBe("x_{i}^{2}");
  });

  it("refuses cells without a meaning and says why", () => {
    expect(refusal(cells({ C: letters("x") }), CELL.B, letters("2"))).toBeTruthy();
    expect(refusal(cells({ C: letters("x") }), CELL.TR, letters("2"))).toBeNull();
    expect(refusal(cells({ C: letters("x") }), CELL.T, letters("2"))).toContain("topi");
    expect(refusal(cells({ C: letters("x") }), CELL.T, block("hat([])"))).toBeNull();
    expect(refusal(cells({ C: block("frac([]/[])") }), CELL.TR, letters("2"))).toContain("pecahan");
    expect(refusal(emptyCells(), CELL.C, letters("2"))).toBeNull();
  });

  it("keeps blocks whose cell lost its meaning out of the result", () => {
    const c = cells({ C: letters("x"), TL: letters("3"), TR: letters("2") });
    expect(unusedCells(c)).toEqual([CELL.TL]);
    expect(toLatex(craft(c) as Row)).toBe("x^{2}");
    expect(craft(cells({ TR: letters("2") }))).toBeNull();
    expect(missingSlots(craft(cells({ C: block("frac([]/[])"), T: letters("a") })))).toBe(1);
  });

  it("spreads an empty power over its cells", () => {
    const spread = spreadScript(emptyCells(), block("script([]^[2])"));
    expect(spread && untag(spread.cells[CELL.TR])).toEqual([{ t: "sym", v: "2" }]);
    expect(spreadScript(emptyCells(), letters("x"))).toBeNull();
  });

  it("makes a matrix in Matriks mode", () => {
    const four = [letters("a"), letters("b"), letters("c"), letters("d")];
    expect(toLatex(craftMatrix(four, 2, "bmatrix") as Row)).toBe("\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}");
    expect(craftMatrix(emptyCells(4), 2, "bmatrix")).toBeNull();
  });

  it("every recipe makes something complete that renders", () => {
    for (const recipe of RECIPES) {
      const c = recipe.cells.map((r) => tag(r));
      const result = craft(c);
      expect(result, recipe.id).not.toBeNull();
      expect(unusedCells(c), recipe.id).toEqual([]);
      expect(missingSlots(result), recipe.id).toBe(0);
      expect(() => render(toLatex(result as Row)), recipe.id).not.toThrow();
      expect(checkTree(untag(result as Row), isSymbol, isOperator, true), recipe.id).toEqual({ row: untag(result as Row) });
    }
    expect(rolesFor([])[CELL.C]?.label).toBe("dasar");
  });
});

describe("the board", () => {
  it("types formulas", () => {
    expect(toLatex(typed("x^2 +y_i").root)).toBe("x^{2} + y_{i}");
    expect(toLatex(typed("a+2x/3 =c").root)).toBe("a + \\frac{2x}{3} = c");
    expect(toLatex(typed("(a+b)/c").root)).toBe("\\frac{a + b}{c}");
    expect(toLatex(typed("(a+b)^2").root)).toBe("(a + b)^{2}");
    expect(toLatex(typed("x_i^2").root)).toBe("x_{i^{2}}");
    expect(toLatex(typed("x_i ^2").root)).toBe("x_{i}^{2}");
    expect(type([], { at: ROOT, i: 0 }, "é")).toBeNull();
  });

  it("walks the caret through every slot and back", () => {
    const { root } = typed("a+x^2 /b");
    const all = carets(root);
    let c: Caret = { at: ROOT, i: 0 };
    for (let i = 1; i < all.length; i++) {
      c = moveCaret(root, c, 1);
      expect(c).toEqual(all[i]);
    }
    expect(moveCaret(root, c, 1)).toEqual(c);
    for (let i = all.length - 2; i >= 0; i--) c = moveCaret(root, c, -1);
    expect(c).toEqual({ at: ROOT, i: 0 });
    expect(safeCaret(root, { at: { node: "gone", slot: "num" }, i: 3 })).toEqual({ at: ROOT, i: root.length });
  });

  it("goes up and down between the halves of a fraction and the cells of a matrix", () => {
    const { root, caret } = typed("a/b");
    expect(moveCaretVertical(root, caret, -1).at.slot).toBe("num");
    expect(moveCaretVertical(root, moveCaretVertical(root, caret, -1), 1).at.slot).toBe("den");
    expect(moveCaretVertical(root, caret, 1)).toEqual(caret);
    const m = tag(read(FORMULAS.matrix));
    expect(moveCaretVertical(m, { at: { node: m[0].id, slot: "c0-1" }, i: 0 }, 1).at.slot).toBe("c1-1");
  });

  it("backspaces a block at a time and never loses a whole structure", () => {
    let s = typed("x^2");
    s = backspace(s.root, s.caret);
    expect(countEmpty(s.root)).toBe(1);
    s = backspace(s.root, s.caret);
    expect(toLatex(s.root)).toBe("x");
    s = backspace(s.root, s.caret);
    expect(s.root).toEqual([]);
    expect(backspace(s.root, s.caret).root).toEqual([]);

    const paren = typed("(ab)");
    const inside = backspace(paren.root, paren.caret);
    expect(toLatex(inside.root)).toBe("(ab)");
    const start: Caret = { at: { node: paren.root[0].id, slot: "body" }, i: 0 };
    expect(toLatex(backspace(paren.root, start).root)).toBe("ab");
  });

  it("drops blocks around a block", () => {
    const [x] = letters("x");
    const on = (zone: Parameters<typeof dropOn>[2], carried: Row) => toLatex(dropOn([x], x.id, zone, carried).root);
    expect(on("sup", letters("2"))).toBe("x^{2}");
    expect(on("sub", letters("i"))).toBe("x_{i}");
    expect(on("left", letters("2"))).toBe("2x");
    expect(on("right", letters("y"))).toBe("xy");
    expect(on("bottom", letters("2"))).toBe("\\frac{x}{2}");
    expect(on("top", letters("1"))).toBe("\\frac{1}{x}");
    expect(on("middle", letters("y"))).toBe("y");
    expect(on("middle", block("root([])"))).toBe("\\sqrt{x}");
    expect(on("top", block("hat([])"))).toBe("\\hat{x}");
    expect(on("middle", block("script([]^[2])"))).toBe("x^{2}");
  });

  it("gives limits to a sum, and adds to a power that is there", () => {
    const root = block("\\sum");
    const once = attach(root, root[0].id, "sup", letters("n"));
    expect(toLatex(dropOn(once.root, once.root[0].id, "bottom", letters("i")).root)).toBe("\\sum_{i}^{n}");
    const p = typed("x^2").root;
    expect(toLatex(attach(p, p[0].id, "sup", letters("n")).root)).toBe("x^{2n}");
    expect(toLatex(attach(p, (p[0] as { base: Row }).base[0].id, "sub", letters("i")).root)).toBe("x_{i}^{2}");
  });

  it("wraps, removes and collapses", () => {
    const root = letters("ab");
    expect(toLatex(wrap(root, root[1].id, block("bar([])")[0]).root)).toBe("a\\bar{b}");
    const p = typed("x^2").root;
    const two = (p[0] as { sup: Row }).sup[0];
    expect(toLatex(remove(p, two.id).root)).toBe("x");
    expect(find(p, two.id)?.at.slot).toBe("sup");
    expect(insert(root, { at: ROOT, i: 1 }, block("frac([]/[])")).caret.at.slot).toBe("num");
  });
});

describe("checkTree", () => {
  const check = (value: unknown, complete = true) => checkTree(value, isSymbol, isOperator, complete);

  it("refuses unknown shapes, symbols and sizes", () => {
    expect(check("x")).toHaveProperty("error");
    expect(check([{ t: "html", v: "<b>" }])).toHaveProperty("error");
    expect(check([{ t: "sym", v: "\\href{javascript:alert(1)}{x}" }])).toHaveProperty("error");
    expect(check([{ t: "accent", a: "href", body: [{ t: "sym", v: "x" }] }])).toHaveProperty("error");
    expect(check([{ t: "op", v: "\\includegraphics" }])).toHaveProperty("error");
    expect(check([{ t: "matrix", env: "bmatrix", cells: [[[]], [[], []]] }], false)).toHaveProperty("error");
    expect(check(Array.from({ length: FORMULA_CONFIG.MAX_NODES + 1 }, () => ({ t: "sym", v: "x" })))).toHaveProperty("error");
    let deep: StoredRow = [{ t: "sym", v: "x" }];
    for (let i = 0; i < FORMULA_CONFIG.MAX_DEPTH + 2; i++) deep = [{ t: "root", body: deep }];
    expect(check(deep)).toHaveProperty("error");
  });

  it("drops extra fields, cleans text, and refuses empty slots only when saving", () => {
    expect(check([{ t: "sym", v: "x", id: "n1", evil: 1 }])).toEqual({ row: [{ t: "sym", v: "x" }] });
    expect(check([{ t: "text", v: "jika \\input{x} $y$" }])).toEqual({ row: [{ t: "text", v: "jika inputx y" }] });
    const half: StoredRow = [{ t: "frac", kind: "frac", num: [{ t: "sym", v: "a" }], den: [] }];
    expect(check(half)).toHaveProperty("error");
    expect(check(half, false)).toEqual({ row: half });
  });

  it("gives and takes ids", () => {
    const row = tag(read(FORMULAS.abc));
    expect(untag(row)).toEqual(read(FORMULAS.abc));
    expect(JSON.stringify(untag(row))).not.toContain('"id"');
  });
});
