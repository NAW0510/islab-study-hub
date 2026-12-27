/**
 * Lays a flat element onto four points of the screen: the grid's cells on the
 * top of the crafting table, a formula's sheet in the hologram above it. Pure:
 * the scene projects the corners, this makes the CSS `matrix3d` (used with
 * `transform-origin: 0 0`), and the browser does the rest, clicks included.
 */

export type Point = readonly [number, number];
/** Top left, top right, bottom right, bottom left. */
export type Quad = readonly [Point, Point, Point, Point];

/** The projective map of a `width` × `height` box onto `to`: [a b c; d e f; g h 1], or null when the corners do not make a quad. */
export function quadMatrix(width: number, height: number, to: Quad): readonly number[] | null {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = to;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const sx = x0 - x1 + x2 - x3;
  const sy = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  if (!(width > 0) || !(height > 0) || !Number.isFinite(den) || Math.abs(den) < 1e-6) return null;
  const g = (sx * dy2 - dx2 * sy) / den;
  const h = (dx1 * sy - sx * dy1) / den;
  return [(x1 - x0 + g * x1) / width, (x3 - x0 + h * x3) / height, x0, (y1 - y0 + g * y1) / width, (y3 - y0 + h * y3) / height, y0, g / width, h / height];
}

/** The same map as CSS; null when there is nothing to show. */
export function quadTransform(width: number, height: number, to: Quad): string | null {
  const m = quadMatrix(width, height, to);
  if (!m) return null;
  const [a, b, c, d, e, f, g, h] = m.map((v) => Number(v.toPrecision(9)));
  return `matrix3d(${a},${d},0,${g},${b},${e},0,${h},0,0,1,0,${c},${f},0,1)`;
}

/** Where a point of the box lands. */
export function mapPoint(m: readonly number[], [x, y]: Point): Point {
  const w = m[6] * x + m[7] * y + 1;
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
}
