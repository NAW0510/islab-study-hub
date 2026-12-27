"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { quadTransform } from "@/lib/study/formulas/quad";
import { cellsOnTop } from "@/lib/study/formulas/sheets";
import type { TableScene } from "./table-scene";
import { drawTop } from "./table-textures";

/**
 * The table under a layout, for crafting and for "Susun ulang": the layout
 * keeps a box free for the table's top and one for the board, and the scene
 * turns its camera until they match, then lays the cells on the wood.
 * Without a scene the top is drawn flat (Tabletop) and the cells are laid on
 * it here.
 */
export function useTable(scene: TableScene | null, rows: number, columns: number) {
  const tableTop = useRef<HTMLDivElement>(null);
  const boardBox = useRef<HTMLDivElement>(null);
  const cells = useRef<HTMLDivElement>(null);

  const lay = useCallback(() => {
    const top = tableTop.current?.getBoundingClientRect();
    const above = boardBox.current?.getBoundingClientRect();
    const el = cells.current;
    if (!top || !above || !el) return;
    if (scene) return scene.setCraftLayout(top, above);
    const on = cellsOnTop(rows, columns);
    const l = top.left + on.left * top.width;
    const t = top.top + on.top * top.height;
    const r = l + on.width * top.width;
    const b = t + on.height * top.height;
    el.style.transform = quadTransform(el.offsetWidth, el.offsetHeight, [[l, t], [r, t], [r, b], [l, b]]) ?? "";
    el.style.visibility = "visible";
  }, [scene, rows, columns]);
  useLayoutEffect(() => {
    lay();
    const observer = new ResizeObserver(lay);
    if (tableTop.current) observer.observe(tableTop.current);
    if (boardBox.current) observer.observe(boardBox.current);
    // On a phone the whole layout can scroll.
    const scroller = tableTop.current?.closest(".craft");
    scroller?.addEventListener("scroll", lay, { passive: true });
    return () => {
      observer.disconnect();
      scroller?.removeEventListener("scroll", lay);
    };
  }, [lay]);
  // In the layout phase both ways: a new round takes the table over from the last one in one commit.
  useLayoutEffect(() => () => scene?.setCells(null, 3, 3), [scene]);
  useLayoutEffect(() => scene?.setCells(cells.current, rows, columns), [scene, rows, columns]);

  return { tableTop, boardBox, cells };
}

/** The place of the table's top: empty for the scene to fill, or (`flat`) the wood itself, drawn from above. */
export function Tabletop({ flat, rows, columns, ref }: { flat: boolean; rows: number; columns: number; ref: RefObject<HTMLDivElement | null> }) {
  const wood = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = wood.current;
    if (!flat || !canvas) return;
    const top = drawTop(rows, columns);
    canvas.width = top.width;
    canvas.height = top.height;
    canvas.getContext("2d")?.drawImage(top, 0, 0);
  }, [flat, rows, columns]);
  return (
    <div ref={ref} className="craft-tabletop" data-flat={flat || undefined}>
      {flat && <canvas ref={wood} aria-hidden="true" />}
    </div>
  );
}
