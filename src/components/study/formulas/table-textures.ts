import { TABLE_CONFIG } from "@/lib/study/formulas/config";
import { cellsOnTop } from "@/lib/study/formulas/sheets";

/**
 * The crafting table's faces, painted pixel by pixel: our own planks, cells
 * and tools (a ruler and compasses on the front, a root sign on the sides).
 * One canvas pixel is one pixel of the look; whoever shows them keeps them
 * unsmoothed. The colours belong to the picture, not to the UI.
 */
const WOOD = "#b98a55";
const FRAME = "#6d4a2a";
const PIT = "#3f2917";
const CELL = "#d8b886";
const INK = "#3b2a1a";
const RULER = "#f2c230";
const STEEL = "#d9dde2";
const STEEL_DARK = "#4c545f";
const RED = "#e23b2e";
const BLUE = "#2b5fd0";

const shade = (hex: string, k: number) =>
  `rgb(${[1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)))).join(",")})`;

/** The same wood every time. */
function noise(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

type Pen = (x: number, y: number, colour: string, w?: number, h?: number) => void;

function paint(width: number, height: number, seed: number, draw: (px: Pen, random: () => number) => void): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  draw((x, y, colour, w = 1, h = 1) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  }, noise(seed));
  return canvas;
}

function planks(px: Pen, random: () => number, size: number, base: string, rows: number) {
  const tall = size / rows;
  for (let r = 0; r < rows; r++) {
    const top = Math.round(r * tall);
    const bottom = Math.round((r + 1) * tall);
    const plank = 0.93 + random() * 0.14;
    for (let y = top; y < bottom; y++) for (let x = 0; x < size; x++) px(x, y, shade(base, plank * (0.95 + random() * 0.1) * (random() > 0.93 ? 0.88 : 1)));
    px(0, bottom - 1, shade(base, 0.66), size, 1);
    px(Math.floor(random() * size), top, shade(base, 0.68), 1, bottom - top);
  }
}

/** Seen from above: a wooden frame around rows × columns sunken cells. */
export function drawTop(rows = 3, columns = 3): HTMLCanvasElement {
  const { size, left, top } = cellsOnTop(rows, columns);
  const { CELL: STEP } = TABLE_CONFIG.top;
  return paint(size, size, 7, (px, random) => {
    planks(px, random, size, FRAME, Math.max(4, Math.round(size / 8)));
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < columns; c++) {
        const x = Math.round(left * size) + c * STEP;
        const y = Math.round(top * size) + r * STEP;
        const inner = STEP - 2;
        px(x, y, PIT, STEP, STEP);
        for (let a = 0; a < inner; a++) for (let b = 0; b < inner; b++) px(x + 1 + a, y + 1 + b, shade(CELL, 0.94 + random() * 0.12));
        // A hole in the wood: dark on top and left, light below and right.
        px(x + 1, y + 1, shade(CELL, 0.7), inner, 1);
        px(x + 1, y + 1, shade(CELL, 0.7), 1, inner);
        px(x + 1, y + inner, shade(CELL, 1.12), inner, 1);
        px(x + inner, y + 1, shade(CELL, 1.12), 1, inner);
      }
  });
}

function side(seed: number, tools: (px: Pen) => void): HTMLCanvasElement {
  const n = TABLE_CONFIG.top.SIDE_PX;
  return paint(n, n, seed, (px, random) => {
    planks(px, random, n, WOOD, 4);
    // The frame of the top runs down the corners.
    px(0, 0, shade(FRAME, 0.9), n, 4);
    px(0, 4, shade(FRAME, 0.62), n, 1);
    px(0, 0, shade(FRAME, 0.8), 3, n);
    px(n - 3, 0, shade(FRAME, 0.8), 3, n);
    for (let i = 0; i < 40; i++) px(Math.floor(random() * n), Math.floor(random() * 4), shade(FRAME, 1.12));
    tools(px);
  });
}

/** Front and back: a ruler and a pair of compasses. */
export const drawFrontFace = () =>
  side(11, (px) => {
    px(6, 10, INK, 5, 19);
    px(7, 11, RULER, 3, 17);
    for (let y = 12; y < 28; y += 2) px(9, y, INK);
    px(20, 9, STEEL_DARK, 3, 3);
    for (let i = 0; i < 14; i++) {
      const out = Math.floor(i / 3);
      px(20 - out, 12 + i, STEEL_DARK, 2, 1);
      px(21 + out, 12 + i, STEEL_DARK, 2, 1);
      px(20 - out, 12 + i, STEEL);
      px(22 + out, 12 + i, STEEL);
    }
    px(16, 26, RED, 2, 2);
  });

/** Left and right: √x. */
export const drawSideFace = () =>
  side(23, (px) => {
    for (const [x, y] of [[7, 19], [8, 18], [9, 19], [10, 21], [11, 23], [12, 25], [13, 22], [14, 19], [15, 16], [16, 13], [17, 11]]) px(x, y, INK, 2, 3);
    px(17, 10, INK, 9, 2);
    px(24, 10, INK, 2, 4);
    for (const [x, y] of [[19, 17], [23, 17], [21, 19], [19, 21], [23, 21]]) px(x, y, BLUE, 2, 2);
  });

export const drawBottom = () => paint(16, 16, 5, (px, random) => planks(px, random, 16, FRAME, 2));
