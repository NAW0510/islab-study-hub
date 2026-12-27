"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { TABLE_CONFIG } from "@/lib/study/formulas/config";
import { clampTurn, columnsOf, maxTurn, rowsFor, turnTo } from "@/lib/study/formulas/sheets";
import type { StudyFormula } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DOMAIN_TONE_CLASS, type DomainColor } from "@/lib/vocab/seed-domains";
import type { SceneSheet } from "./table-scene";
import { FitTex } from "./tex";

const { sheets: S } = TABLE_CONFIG;

export type SheetItem = { formula: StudyFormula; color: DomainColor; field: string | null };

/**
 * The collection: every formula on a sheet of coloured glass. Over the 3D
 * table only the sheets around the view exist, each laid onto its place by the
 * scene; the wall turns by dragging, by the wheel, by ← → and by the buttons
 * under it. Without the scene (`flat`) they are a plain scrolling grid.
 */
export function FormulaSheets({
  items,
  flat,
  picked,
  turn,
  columns,
  hidden,
  onTurn,
  onPick,
  onPlaced,
}: {
  items: readonly SheetItem[];
  flat: boolean;
  picked: string | null;
  turn: number;
  columns: number;
  /** Crafting: they are gone from view and out of reach. */
  hidden: boolean;
  onTurn: (turn: number) => void;
  onPick: (id: string | null) => void;
  /** The sheets that exist right now, for the scene to place. */
  onPlaced: (sheets: SceneSheet[]) => void;
}) {
  const count = items.length;
  const rows = rowsFor(count);
  const last = maxTurn(count, columns);
  const els = useRef(new Map<string, HTMLElement>());
  const drag = useRef<{ id: number; x: number; turn: number; moved: boolean } | null>(null);
  const settle = useRef(0);
  const turnRef = useRef(turn);
  useEffect(() => {
    turnRef.current = turn;
  }, [turn]);

  const from = flat ? 0 : Math.max(0, (Math.floor(turn) - 1) * rows);
  const to = flat ? count : (Math.ceil(turn) + columns + 1) * rows;
  const shown = useMemo(() => items.slice(from, to).map((item, i) => ({ ...item, index: from + i })), [items, from, to]);
  useLayoutEffect(() => {
    if (flat) return;
    onPlaced(shown.flatMap(({ formula, index }) => (els.current.has(formula.id) ? [{ id: formula.id, el: els.current.get(formula.id) as HTMLElement, index }] : [])));
  }, [flat, shown, onPlaced]);
  const register = useCallback((id: string, el: HTMLElement | null) => {
    if (el) els.current.set(id, el);
    else els.current.delete(id);
  }, []);

  const go = useCallback((next: number) => onTurn(clampTurn(next, count, columns)), [onTurn, count, columns]);

  // The wheel turns the wall and lets it come to rest on a whole column.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el || flat) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      const by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const next = clampTurn(turnRef.current + (by * (e.deltaMode === 1 ? 16 : 1)) / S.DRAG, count, columns);
      turnRef.current = next;
      onTurn(next);
      window.clearTimeout(settle.current);
      settle.current = window.setTimeout(() => onTurn(clampTurn(Math.round(turnRef.current), count, columns)), 180);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      window.clearTimeout(settle.current);
    };
  }, [flat, count, columns, onTurn]);

  const onDown = (e: ReactPointerEvent) => {
    if (flat || e.button !== 0 || !e.isPrimary) return;
    drag.current = { id: e.pointerId, x: e.clientX, turn: turnRef.current, moved: false };
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved) {
      if (Math.abs(e.clientX - d.x) < 6) return;
      d.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    go(d.turn - (e.clientX - d.x) / S.DRAG);
  };
  const onUp = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (d.moved) go(Math.round(turnRef.current));
    else if (e.type === "pointerup" && !(e.target as Element).closest("button")) onPick(null);
    // The click that ends a drag is not a pick (it comes right after this).
    window.setTimeout(() => (drag.current = null), 0);
  };
  // ← → turn it from a sheet, and from nowhere in particular: a sheet that turns out of view takes the focus with it.
  useEffect(() => {
    if (flat || hidden) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target !== document.body && !root.current?.contains(e.target as Node)) return;
      e.preventDefault();
      go(Math.round(turnRef.current) + (e.key === "ArrowRight" ? 1 : -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flat, hidden, go]);

  const firstShown = Math.round(turn) * rows + 1;
  const lastShown = Math.min(count, (Math.round(turn) + columns) * rows);

  return (
    <div className="rumus-wall" data-flat={flat || undefined} data-hidden={hidden || undefined} inert={hidden}>
      <div ref={root} className="rumus-wall-reach" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <ul className="rumus-sheets" aria-label="Rumus">
          {shown.map(({ formula, color, field, index }) => (
            <Sheet
              key={formula.id}
              formula={formula}
              color={color}
              field={field}
              picked={picked === formula.id}
              dim={picked !== null && picked !== formula.id}
              register={register}
              onOpen={(id) => {
                if (drag.current?.moved) return;
                if (!flat) go(turnTo(index, Math.round(turn), count, columns));
                onPick(picked === id ? null : id);
              }}
            />
          ))}
        </ul>
      </div>
      {!flat && last > 0 && (
        <nav className="rumus-pages" aria-label="Putar koleksi">
          <button type="button" className="icon-btn size-9" aria-label="Rumus yang lebih baru" disabled={turn <= 0} onClick={() => go(Math.round(turn) - columns)}>
            <ChevronLeft className="size-4" />
          </button>
          <span className="tabular-nums" aria-live="polite">
            {firstShown}–{lastShown} dari {count}
          </span>
          <button type="button" className="icon-btn size-9" aria-label="Rumus yang lebih lama" disabled={turn >= columnsOf(count) - columns} onClick={() => go(Math.round(turn) + columns)}>
            <ChevronRight className="size-4" />
          </button>
        </nav>
      )}
    </div>
  );
}

const Sheet = memo(function Sheet({
  formula,
  color,
  field,
  picked,
  dim,
  register,
  onOpen,
}: {
  formula: StudyFormula;
  color: DomainColor;
  field: string | null;
  picked: boolean;
  dim: boolean;
  register: (id: string, el: HTMLElement | null) => void;
  onOpen: (id: string) => void;
}) {
  const ref = useCallback((el: HTMLLIElement | null) => register(formula.id, el), [register, formula.id]);
  return (
    <li ref={ref} className={cn("rumus-sheet", DOMAIN_TONE_CLASS[color])} data-picked={picked || undefined} data-dim={dim || undefined} style={{ "--sheet": `var(--${color})` } as CSSProperties}>
      <button type="button" aria-pressed={picked} aria-label={`${formula.name}${field ? `, ${field}` : ""}. Buka`} onClick={() => onOpen(formula.id)} onDragStart={(e) => e.preventDefault()}>
        <span className="rumus-sheet-name">{formula.name}</span>
        <FitTex latex={formula.latex} className="rumus-sheet-tex" />
      </button>
    </li>
  );
});
