import { describe, expect, it } from "vitest";
import type { FormulaPlay } from "../../types";
import { place, typeOnBoard } from "./bench";
import { isSymbol } from "./catalog";
import { FORMULA_CONFIG } from "./config";
import { fromLatex, toLatex } from "./latex";
import { bestOf, clockOf, nextOf, queueOf, recordsOf } from "./plays";
import { ALIKE, build, check, chooseHole, compareRows, fill, fitsHard, giveUp, hint, keyOf, leftOn, newRound, pieceFor, pieceName, sameFormula, stepHole, type Round } from "./round";
import { ROOT, some, tag, type StoredRow } from "./tree";

const read = (tex: string): StoredRow => {
  const parsed = fromLatex(tex);
  if ("error" in parsed) throw new Error(parsed.error);
  return parsed.row;
};
/** The same shuffle every time. */
const dice = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const same = (a: string, b: string) => sameFormula(tag(read(a)), tag(read(b)));

const FORMULAS = [
  "\\bar{x}=\\frac{1}{n}\\sum_{i=1}^{n}x_i",
  "x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}",
  "P(A\\mid B)=\\frac{P(B\\mid A)P(A)}{P(B)}",
  "\\sigma(z)_i=\\frac{e^{z_i}}{\\sum_{j}e^{z_j}}",
  "E=mc^2",
  "f(x)=\\frac{1}{\\sigma\\sqrt{2\\pi}}e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}}",
  "f'(x)=\\lim_{h\\to 0}\\frac{f(x+h)-f(x)}{h}",
  "H(X)=-\\sum_{x}p(x)\\log p(x)",
  "R=\\begin{bmatrix}\\cos\\theta&-\\sin\\theta\\\\\\sin\\theta&\\cos\\theta\\end{bmatrix}",
  "A=\\operatorname{softmax}\\left(\\frac{QK^{T}}{\\sqrt{d_k}}\\right)V",
  "\\sqrt[3]{x}+\\text{sisa}",
];

describe("mudah", () => {
  it.each(FORMULAS)("%s can be filled in to the end", (tex) => {
    let r = newRound(read(tex), "mudah", dice(7));
    expect(r.holes.length).toBeGreaterThan(0);
    expect(r.holes.length).toBeLessThanOrEqual(FORMULA_CONFIG.play.HOLES);
    expect(r.pieces.filter((p) => p?.decoy)).toHaveLength(FORMULA_CONFIG.play.DECOYS.mudah);
    expect(leftOn(r).reduce((a, b) => a + b, 0)).toBe(r.holes.length + FORMULA_CONFIG.play.DECOYS.mudah);
    while (r.state === "playing") {
      const hole = r.holes[0];
      r = fill(r, hole.id, r.pieces.findIndex((p) => p?.key === hole.key));
    }
    expect(r.state).toBe("solved");
    expect(toLatex(r.bench.board)).toBe(toLatex(read(tex)));
    expect([r.mistakes, r.hints]).toEqual([0, 0]);
  });

  it("refuses a wrong block, counts it, and keeps the hole", () => {
    const r = newRound(read("E=mc^2"), "mudah", dice(3));
    const [hole] = r.holes;
    const wrong = fill(r, hole.id, r.pieces.findIndex((p) => p !== null && p.key !== hole.key));
    expect(wrong.mistakes).toBe(1);
    expect(wrong.wrong).toEqual([hole.id]);
    expect(wrong.bench.board).toBe(r.bench.board);
    expect(wrong.bench.note?.tone).toBe("refuse");
    expect(fill(r, null, 0)).toBe(r);
    expect(fill(r, hole.id, r.pieces.indexOf(null))).toBe(r);
  });

  it("takes either of two equal blocks, and keeps the equals sign in place", () => {
    let r = newRound(read("x+x=2"), "mudah", dice(5));
    expect(r.holes.map((h) => h.key)).toEqual(["sym:x", "sym:+", "sym:x", "sym:2"]);
    const x = r.pieces.findIndex((p) => p?.key === "sym:x");
    expect(leftOn(r)[x]).toBe(2);
    r = fill(r, r.holes[2].id, x);
    expect(leftOn(r)[x]).toBe(1);
    // On to the next hole by itself.
    expect(r.bench.selected).toBe(r.holes[2].id);
  });

  it("walks the holes and gives one away as a hint", () => {
    let r = newRound(read("E=mc^2"), "mudah", dice(9));
    r = stepHole(r, -1);
    expect(r.bench.selected).toBe(r.holes[3].id);
    r = stepHole(r, 1);
    expect(r.bench.selected).toBe(r.holes[0].id);
    r = hint(chooseHole(r, r.holes[1].id));
    expect(r.hints).toBe(1);
    expect(r.holes.map((h) => h.key)).toEqual(["sym:E", "sym:c", "sym:2"]);
  });

  it("takes out what there is when nothing else would be left", () => {
    expect(newRound(read("="), "mudah", dice(1)).holes).toHaveLength(1);
  });
});

/** Puts a formula together the way a hand would: pick a pile, aim at a caret. */
function assemble(r: Round, row: StoredRow): Round {
  // Everything at once stands for the many small moves; the stock and the comparison are what is tested.
  return build(r, { ...r.bench, board: tag(row) });
}

describe("sulit", () => {
  it.each(FORMULAS)("%s has every block it needs", (tex) => {
    const r = newRound(read(tex), "sulit", dice(11));
    expect(r.bench.board).toEqual([]);
    expect(r.rows * r.columns).toBeLessThanOrEqual(FORMULA_CONFIG.play.CELLS);
    const done = assemble(r, read(tex));
    expect(done.bench.note).toBeNull();
    expect(done.state).toBe("solved");
    expect(leftOn(done).reduce((a, b) => a + b, 0)).toBe(FORMULA_CONFIG.play.DECOYS.sulit);
  });

  it("is built by place and ends by itself", () => {
    let r = newRound(read("E=mc^2"), "sulit", dice(2));
    const put = (ch: string, drop?: Parameters<typeof place>[2]) => {
      const i = pieceFor(r, ch);
      const carry = { row: tag(r.pieces[i]?.make ?? []), source: { from: "potongan" as const, i } };
      r = build(r, place(r.bench, carry, drop ?? { to: "papan", drop: { kind: "caret", caret: { at: ROOT, i: r.bench.board.length } } }));
    };
    for (const ch of "E=mc") put(ch);
    expect(r.state).toBe("playing");
    expect(leftOn(r)[pieceFor(r, "E")]).toBe(0);
    put("2", { to: "papan", drop: { kind: "zone", id: r.bench.board[3].id, zone: "sup" } });
    expect(r.state).toBe("solved");
    expect(r.mistakes).toBe(0);
  });

  it("holds only what lies on the table", () => {
    const r = newRound(read("a+b"), "sulit", dice(4));
    const over = build(r, { ...r.bench, board: tag(read("a+a")) });
    expect(over.bench.board).toEqual([]);
    expect(over.bench.note?.text).toContain("sudah tidak ada");
    const bar = build(r, typeOnBoard(typeOnBoard(r.bench, "a"), "/"));
    expect(bar.bench.note?.text).toContain("ecahan");
  });

  it("checks: order counts, unfinished is not a mistake", () => {
    const r = newRound(read("a+b=c"), "sulit", dice(6));
    const half = check(assemble(r, read("a+b")));
    expect(half.mistakes).toBe(0);
    expect(half.bench.note?.text).toContain("Kurang 2 balok");
    const turned = check(assemble(r, read("b+a=c")));
    expect(turned.state).toBe("playing");
    expect(turned.mistakes).toBe(1);
    expect(turned.wrong.length).toBeGreaterThan(0);
    expect(check(r).mistakes).toBe(0);
  });

  it("only counts a hint, and giving up shows the formula", () => {
    const r = newRound(read("E=mc^2"), "sulit", dice(6));
    expect(hint(r).hints).toBe(1);
    expect(hint(r).bench).toBe(r.bench);
    const over = giveUp(r);
    expect(over.state).toBe("given-up");
    expect(toLatex(over.bench.board)).toBe("E = mc^{2}");
    expect(giveUp(over)).toBe(over);
    expect(hint(over)).toBe(over);
    expect(check(over)).toBe(over);
  });

  it("knows when a formula has too many different blocks", () => {
    expect(fitsHard(read("E=mc^2"))).toBe(true);
    expect(fitsHard(read("a+b+c+d+e+f+g+h+i+j+k+l+m+n+o+p+q+r+s+t+u+v+w+x+y"))).toBe(false);
  });
});

describe("the same formula", () => {
  it("is what looks the same", () => {
    expect(same("{x_i}^2", "x_i^2")).toBe(true);
    expect(same("{ab}^2", "ab^2")).toBe(true);
    expect(same("10^2", "{10}^{2}")).toBe(true);
    expect(same("a+b", "b+a")).toBe(false);
    expect(same("x^2", "x_2")).toBe(false);
    expect(same("\\frac{a}{b}", "\\frac{b}{a}")).toBe(false);
    expect(same("\\sum_{i}x", "\\sum^{i}x")).toBe(false);
    expect(same("(x)", "[x]")).toBe(false);
  });

  it("names the blocks that are out of place", () => {
    const built = tag(read("x=\\frac{-b\\pm\\sqrt{b^3-4ac}}{2a}"));
    const { wrong, missing } = compareRows(built, tag(read(FORMULAS[1])));
    expect(missing).toBe(1);
    expect(wrong).toHaveLength(1);
    expect(some(built, (n) => n.id === wrong[0] && n.t === "sym" && n.v === "3")).toBe(true);
    // A missing power leaves its base right.
    expect(compareRows(tag(read("E=mc")), tag(read("E=mc^2")))).toEqual({ wrong: [], missing: 1 });
    expect(compareRows([], tag(read("\\frac{a}{b}")))).toEqual({ wrong: [], missing: 3 });
  });
});

describe("the blocks on the table", () => {
  it("offers only symbols there are, never one of the formula", () => {
    for (const v of ALIKE.flat()) expect(isSymbol(v), v).toBe(true);
    for (let seed = 1; seed < 40; seed++)
      for (const mode of ["mudah", "sulit"] as const) {
        const r = newRound(read(FORMULAS[seed % FORMULAS.length]), mode, dice(seed));
        const keys = r.pieces.flatMap((p) => (p ? [p.key] : []));
        expect(new Set(keys).size).toBe(keys.length);
        const own = new Set(tag(r.answer).map(keyOf));
        for (const p of r.pieces) if (p?.decoy) expect(own.has(p.key)).toBe(false);
      }
  });

  it("have names", () => {
    const r = newRound(read(FORMULAS[1]), "sulit", dice(1));
    for (const p of r.pieces) if (p) expect(pieceName(p), p.key).toMatch(/\S/);
  });
});

describe("which formula next", () => {
  const play = (formula_id: string, day: number, over: Partial<FormulaPlay> = {}): FormulaPlay => ({
    id: `${formula_id}-${day}`, formula_id, mode: "mudah", solved: true, seconds: 40, mistakes: 0, hints: 0, played_at: `2026-12-${String(day).padStart(2, "0")}T08:00:00Z`, ...over,
  });
  // Newest first, as they are read.
  const plays = [play("lama", 1), play("baru", 20), play("sulit", 21, { mistakes: 4 }), play("menyerah", 10, { solved: false })].sort((a, b) => b.played_at.localeCompare(a.played_at));

  it("never played first, then the most trouble, then the longest ago", () => {
    expect(queueOf(["baru", "lama", "sulit", "belum", "menyerah"], recordsOf(plays))).toEqual(["belum", "menyerah", "sulit", "lama", "baru"]);
  });

  it("marks what needs repeating by its last round only", () => {
    const records = recordsOf([play("sulit", 25), ...plays]);
    expect(records.get("sulit")?.repeat).toBe(false);
    expect(records.get("menyerah")?.repeat).toBe(true);
    expect(records.get("lama")?.repeat).toBe(false);
    expect(records.get("sulit")?.rounds).toBe(2);
  });

  it("does not come back to a formula while others wait", () => {
    expect(nextOf(["a", "b", "c"], "a", new Set(["a", "b"]))).toBe("c");
    expect(nextOf(["a", "b"], "a", new Set(["a", "b"]))).toBe("b");
    expect(nextOf(["a"], "a", new Set())).toBeNull();
  });

  it("keeps the fastest clean round", () => {
    const list = [play("a", 3, { seconds: 50 }), play("a", 2, { seconds: 31 }), play("a", 1, { seconds: 9, hints: 2 })];
    expect(bestOf(list, "a", "mudah")).toBe(31);
    expect(bestOf(list, "a", "sulit")).toBeNull();
    expect(clockOf(72)).toBe("1:12");
    expect(clockOf(9)).toBe("0:09");
  });
});
