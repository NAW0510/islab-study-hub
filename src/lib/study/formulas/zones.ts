/**
 * Where a carried block would land on the board, from the boxes the typeset
 * formula takes on screen. Pure geometry (px): the board measures, this
 * decides, recipes and tree do the rest.
 */

import { FORMULA_CONFIG as C } from "./config";
import { ROOT, type Caret, type SlotRef, type Zone } from "./tree";

export type Box = { left: number; top: number; right: number; bottom: number };
/** `slot`: the name of the slot it stands in ("num", "base", …); absent in the formula's own row. */
export type NodeBox = Box & { id: string; depth: number; slot?: string };
/** An empty slot's little square. */
export type SlotBox = Box & { at: SlotRef };

export type BoardDrop = { kind: "caret"; caret: Caret } | { kind: "zone"; id: string; zone: Zone };

export const sameDrop = (a: BoardDrop | null, b: BoardDrop | null) => JSON.stringify(a) === JSON.stringify(b);

/** Room around an empty slot (px) that still means that slot. */
const SLOT_MARGIN = 9;
/** A thin block (i, |) is treated as at least this wide, so its zones stay reachable. */
const MIN_HALF = 13;

export const distance = (b: Box, x: number, y: number) => Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom));

export function emptyAt(empties: readonly SlotBox[], x: number, y: number): SlotBox | null {
  let best: SlotBox | null = null;
  let least = SLOT_MARGIN;
  for (const b of empties) {
    const d = distance(b, x, y);
    if (d <= least) {
      best = b;
      least = d;
    }
  }
  return best;
}

/**
 * The block meant by a point: the innermost one under it, or the nearest one
 * around it. Outside, the outermost of equally near blocks wins, so the right
 * side of a fraction means the fraction and not its last letter.
 */
export function nodeAt(nodes: readonly NodeBox[], x: number, y: number, reach: number = C.carry.REACH): NodeBox | null {
  let best: NodeBox | null = null;
  let least = Infinity;
  for (const b of nodes) {
    const d = distance(b, x, y);
    if (d > reach) continue;
    const near = Math.abs(d - least) < 1.5;
    if (!best || (!near && d < least) || (near && (d === 0 ? b.depth > best.depth : b.depth < best.depth))) {
      best = b;
      least = Math.min(d, least);
    }
  }
  return best;
}

/** Beside a short denominator, this far (px) from its last block still means that block. */
const BESIDE = 40;

/**
 * The block a drop or a click is aimed at. Inside a structure, but on none of
 * its blocks, a point beside one of them (level with it) means that block:
 * right of the "a" in a wide fraction's denominator goes after the a. A base
 * is left out: beside it is beside its power as well.
 */
export function aimAt(nodes: readonly NodeBox[], x: number, y: number): NodeBox | null {
  const hit = nodeAt(nodes, x, y);
  if (!hit || distance(hit, x, y) > 0) return hit;
  let best = hit;
  let least = BESIDE;
  for (const b of nodes) {
    if (b.depth <= hit.depth || b.slot === "base" || y < b.top || y > b.bottom || b.left < hit.left - 1 || b.right > hit.right + 1) continue;
    const d = distance(b, x, y);
    if (d < least - 1.5 || (d <= least + 1.5 && best !== hit && b.depth < best.depth)) {
      best = b;
      least = Math.min(d, least);
    }
  }
  return best;
}

export function zoneOf(b: Box, x: number, y: number): Zone {
  const u = (x - (b.left + b.right) / 2) / Math.max(MIN_HALF, (b.right - b.left) / 2);
  const v = (y - (b.top + b.bottom) / 2) / Math.max(MIN_HALF, (b.bottom - b.top) / 2);
  if (Math.abs(u) < C.carry.MIDDLE && Math.abs(v) < C.carry.MIDDLE) return "middle";
  if (u > C.carry.MIDDLE && v < -C.carry.MIDDLE) return "sup";
  if (u > C.carry.MIDDLE && v > C.carry.MIDDLE) return "sub";
  if (Math.abs(u) >= Math.abs(v)) return u < 0 ? "left" : "right";
  return v < 0 ? "top" : "bottom";
}

export function resolveDrop(nodes: readonly NodeBox[], empties: readonly SlotBox[], length: number, x: number, y: number): BoardDrop {
  const slot = emptyAt(empties, x, y);
  if (slot) return { kind: "caret", caret: { at: slot.at, i: 0 } };
  const node = aimAt(nodes, x, y);
  if (node) return { kind: "zone", id: node.id, zone: zoneOf(node, x, y) };
  const left = Math.min(...nodes.map((n) => n.left));
  return { kind: "caret", caret: { at: ROOT, i: nodes.length > 0 && x < left ? 0 : length } };
}
