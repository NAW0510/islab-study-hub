import { TABLE_CONFIG } from "./config";

const { sheets: S, camera: CAM } = TABLE_CONFIG;

/**
 * The collection above the table: sheets in rows on a gently curved wall that
 * turns sideways. A sheet's column and row follow from its place in the list
 * (newest first, down a column, then the next column); `turn` is the column
 * at the left edge of the view.
 */

export const rowsFor = (count: number) => (count <= 1 ? 1 : S.ROWS);
export const columnsOf = (count: number) => Math.ceil(count / rowsFor(count));

/** Columns that fit the free part of the view (px), 1 … COLUMNS. */
export function columnsFor(freeWidth: number, viewHeight: number): number {
  const distance = CAM.OVERVIEW.position[2] - S.CENTER[2];
  const unit = viewHeight / (2 * Math.tan((CAM.FOV * Math.PI) / 360) * distance);
  return Math.max(1, Math.min(S.COLUMNS, Math.floor(freeWidth / (S.STEP * unit))));
}

/** The farthest the wall turns: its last column at the right edge. */
export const maxTurn = (count: number, columns: number) => Math.max(0, columnsOf(count) - columns);
export const clampTurn = (turn: number, count: number, columns: number) => Math.max(0, Math.min(maxTurn(count, columns), turn));

/** The nearest turn that shows a sheet. */
export function turnTo(index: number, turn: number, count: number, columns: number): number {
  const column = Math.floor(index / rowsFor(count));
  return clampTurn(column < turn ? column : column > turn + columns - 1 ? column - columns + 1 : turn, count, columns);
}

export type SheetPlace = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** 1 in view, fading to 0 just outside it. */
  shown: number;
};

export function sheetPlace(index: number, turn: number, count: number, columns: number): SheetPlace {
  const rows = rowsFor(count);
  const visible = Math.min(columns, Math.max(1, columnsOf(count)));
  const offset = Math.floor(index / rows) - turn - (visible - 1) / 2;
  const angle = (offset * S.STEP) / S.RADIUS;
  const outside = Math.abs(offset) - (visible - 1) / 2;
  return {
    x: S.CENTER[0] + Math.sin(angle) * S.RADIUS,
    y: S.CENTER[1] + ((rows - 1) / 2 - (index % rows)) * S.ROW_STEP,
    // The wall bends toward the viewer at its ends, and every sheet faces the middle.
    z: S.CENTER[2] + (1 - Math.cos(angle)) * S.RADIUS,
    yaw: -angle,
    shown: 1 - Math.max(0, Math.min(1, outside / S.FADE)),
  };
}

/**
 * The cells' place on the table's top, as shares of its side: the wood shows
 * around them, and a matrix larger than 3 × 3 gets smaller cells.
 */
export function cellsOnTop(rows: number, columns: number) {
  const { FRAME, CELL } = TABLE_CONFIG.top;
  const size = FRAME * 2 + CELL * Math.max(3, rows, columns);
  const w = (columns * CELL) / size;
  const h = (rows * CELL) / size;
  return { size, left: (1 - w) / 2, top: (1 - h) / 2, width: w, height: h };
}
