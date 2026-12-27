import { describe, expect, it } from "vitest";
import { TABLE_CONFIG } from "./config";
import { mapPoint, quadMatrix, quadTransform, type Quad } from "./quad";
import { cellsOnTop, clampTurn, columnsFor, columnsOf, maxTurn, rowsFor, sheetPlace, turnTo } from "./sheets";

describe("quad: a flat box on four screen points", () => {
  const table: Quad = [
    [472, 383],
    [746, 383],
    [767, 629],
    [451, 629],
  ];
  it("puts every corner exactly on its point", () => {
    const m = quadMatrix(300, 300, table)!;
    for (const [from, to] of [
      [[0, 0], table[0]],
      [[300, 0], table[1]],
      [[300, 300], table[2]],
      [[0, 300], table[3]],
    ] as const) {
      const [x, y] = mapPoint(m, from);
      expect(x).toBeCloseTo(to[0], 6);
      expect(y).toBeCloseTo(to[1], 6);
    }
  });
  it("keeps the middle column in the middle and shortens what is farther away", () => {
    const m = quadMatrix(300, 300, table)!;
    expect(mapPoint(m, [150, 0])[0]).toBeCloseTo(609, 0);
    const back = mapPoint(m, [0, 100])[1] - mapPoint(m, [0, 0])[1];
    const front = mapPoint(m, [0, 300])[1] - mapPoint(m, [0, 200])[1];
    expect(front).toBeGreaterThan(back);
  });
  it("is a plain scale and move for a rectangle", () => {
    expect(quadTransform(100, 50, [[10, 20], [210, 20], [210, 120], [10, 120]])).toBe("matrix3d(2,0,0,0,0,2,0,0,0,0,1,0,10,20,0,1)");
  });
  it("shows nothing for corners on one line or an empty box", () => {
    expect(quadTransform(100, 100, [[0, 0], [10, 0], [20, 0], [30, 0]])).toBeNull();
    expect(quadTransform(0, 100, table)).toBeNull();
  });
});

describe("sheets: the collection on its wall", () => {
  it("fits its columns to the free width", () => {
    expect(columnsFor(1366 - 240, 768)).toBe(4);
    expect(columnsFor(1366 - 240 - 400, 768)).toBeGreaterThanOrEqual(2);
    expect(columnsFor(375, 812)).toBe(1);
    expect(columnsFor(6000, 768)).toBe(TABLE_CONFIG.sheets.COLUMNS);
  });
  it("shows at most eight, and turns no farther than its last column", () => {
    for (const count of [0, 1, 2, 7, 8, 9, 60]) {
      const last = maxTurn(count, 4);
      for (const turn of [0, last]) {
        const shown = Array.from({ length: count }, (_, i) => sheetPlace(i, turn, count, 4)).filter((p) => p.shown > 0.99).length;
        expect(shown).toBeLessThanOrEqual(8);
        expect(shown).toBeGreaterThanOrEqual(Math.min(count, 7));
      }
    }
    expect(clampTurn(99, 60, 4)).toBe(26);
    expect(clampTurn(-3, 60, 4)).toBe(0);
  });
  it("centres what there is", () => {
    expect(rowsFor(1)).toBe(1);
    expect(columnsOf(8)).toBe(4);
    const one = sheetPlace(0, 0, 1, 4);
    expect(one).toMatchObject({ x: 0, y: TABLE_CONFIG.sheets.CENTER[1], shown: 1 });
    const pair = [0, 2].map((i) => sheetPlace(i, 0, 3, 4));
    expect(pair[0].x).toBeCloseTo(-pair[1].x, 9);
  });
  it("turns just far enough to show a sheet", () => {
    expect(turnTo(0, 5, 60, 4)).toBe(0);
    expect(turnTo(13, 5, 60, 4)).toBe(5);
    expect(turnTo(20, 5, 60, 4)).toBe(7);
  });
  it("lays the cells in the middle of the wood", () => {
    const three = cellsOnTop(3, 3);
    expect(three.size).toBe(38);
    expect(three.left).toBeCloseTo(4 / 38);
    expect(three.width).toBeCloseTo(30 / 38);
    // A small matrix keeps the cell size of the grid; a large one shrinks its cells.
    expect(cellsOnTop(1, 2).size).toBe(38);
    expect(cellsOnTop(5, 5).size).toBe(58);
    const wide = cellsOnTop(2, 5);
    expect(wide.top).toBeCloseTo((1 - wide.height) / 2);
  });
});
