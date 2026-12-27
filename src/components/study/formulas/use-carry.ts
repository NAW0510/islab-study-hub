"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import type { Carry, Source, Target } from "@/lib/study/formulas/bench";
import { FORMULA_CONFIG } from "@/lib/study/formulas/config";

const { DRAG_START } = FORMULA_CONFIG.carry;
/** A finger holds a block this long (ms) before it lifts out of a list that scrolls. */
const HOLD = 200;
/** A finger hides what is under it: a block dragged by touch rides this far above it (px), and lands there. */
const ABOVE_FINGER = 38;
/** Two clicks on one block within this time (ms) put it at the caret. */
const DOUBLE = 350;

type Options = {
  pick: (source: Source) => Carry | null;
  /** `null`: let go where nothing takes it. `dragged` tells a drag from a second click. */
  drop: (carry: Carry, target: Target | null, dragged: boolean) => void;
  /** Double click or Shift + click: straight to the caret. */
  quick: (source: Source) => void;
  /** Where a point on the board would put it. */
  boardTarget: (x: number, y: number) => Target | null;
};

export type Carrying = {
  carry: Carry | null;
  /** True while the button (or finger) holds it; false while it hangs on the pointer after a click. */
  dragging: boolean;
  over: Target | null;
  /**
   * For anything that can be picked up. `scrolls`: it sits in a list a finger scrolls, so a finger holds it first.
   * `onClick`: what a click without dragging does instead of picking it up (the board selects).
   */
  press: (source: Source | null, options?: { scrolls?: boolean; onClick?: (x: number, y: number) => void }) => (e: ReactPointerEvent) => void;
  /** Keyboard: pick up without a pointer; the next Enter on a place puts it down, Enter again on the block puts it at the caret. */
  lift: (source: Source, at: DOMRect) => void;
  /** Keyboard: put down here. */
  putDown: (target: Target) => void;
  cancel: () => void;
};

const same = (a: Target | null, b: Target | null) => JSON.stringify(a) === JSON.stringify(b);

/**
 * One way of carrying for every hand: drag with a mouse or a finger, click a
 * block and then a place, or Enter and Enter. The thing carried follows the
 * pointer without rendering React (its element moves by transform); React
 * hears only when the place under it changes. `ghostRef` is that element.
 */
export function useCarry(ghostRef: RefObject<HTMLDivElement | null>, options: Options): Carrying {
  const [carry, setCarry] = useState<Carry | null>(null);
  const [dragging, setDragging] = useState(false);
  const [over, setOver] = useState<Target | null>(null);
  const live = useRef({ options, carry, dragging, over, x: 0, y: 0, lastClick: { key: "", at: 0 } });
  useEffect(() => {
    live.current.options = options;
    live.current.carry = carry;
    live.current.dragging = dragging;
    live.current.over = over;
    follow(ghostRef.current, live.current.x, live.current.y);
  });

  // While a finger drags, the page must not scroll under it or open its long-press menu. The listeners are
  // there from the start: a browser decides when the finger lands whether a page may stop its scrolling.
  useEffect(() => {
    const stop = (e: Event) => {
      if (live.current.dragging && e.cancelable) e.preventDefault();
    };
    document.addEventListener("touchmove", stop, { passive: false });
    document.addEventListener("contextmenu", stop);
    return () => {
      document.removeEventListener("touchmove", stop);
      document.removeEventListener("contextmenu", stop);
    };
  }, []);

  const targetAt = useCallback((x: number, y: number): Target | null => {
    const spot = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop]");
    const drop = spot?.dataset.drop;
    if (!drop) return null;
    if (drop === "papan") return live.current.options.boardTarget(x, y);
    if (drop === "buang") return { to: "buang" };
    return drop.startsWith("petak:") ? { to: "petak", i: Number(drop.slice(6)) } : null;
  }, []);

  const moveTo = useCallback(
    (x: number, y: number) => {
      const s = live.current;
      s.x = x;
      s.y = y;
      follow(ghostRef.current, x, y);
      const next = targetAt(x, y);
      if (!same(next, s.over)) {
        s.over = next;
        setOver(next);
      }
    },
    [ghostRef, targetAt],
  );

  const end = useCallback(() => {
    live.current.carry = null;
    live.current.dragging = false;
    live.current.over = null;
    setCarry(null);
    setDragging(false);
    setOver(null);
  }, []);

  const begin = useCallback((source: Source, x: number, y: number, held: boolean): boolean => {
    const picked = live.current.options.pick(source);
    if (!picked) return false;
    live.current.carry = picked;
    live.current.dragging = held;
    live.current.x = x;
    live.current.y = y;
    setCarry(picked);
    setDragging(held);
    return true;
  }, []);

  const press = useCallback(
    (source: Source | null, { scrolls = false, onClick }: { scrolls?: boolean; onClick?: (x: number, y: number) => void } = {}) =>
      (e: ReactPointerEvent) => {
        if (e.button !== 0 || !e.isPrimary) return;
        // Something already hangs on the pointer: this press puts it down (see the effect below).
        if (live.current.carry) return;
        const { clientX: x0, clientY: y0, pointerId, pointerType, shiftKey } = e;
        const hold = scrolls && pointerType !== "mouse";
        const lifted = pointerType === "mouse" ? 0 : ABOVE_FINGER;
        let held = false;
        let timer = 0;
        const finish = () => {
          window.clearTimeout(timer);
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onCancel);
        };
        const onMove = (m: PointerEvent) => {
          if (m.pointerId !== pointerId) return;
          if (!held) {
            if (hold || !source || Math.hypot(m.clientX - x0, m.clientY - y0) < DRAG_START) return;
            held = begin(source, m.clientX, m.clientY - lifted, true);
            if (!held) return finish();
          }
          moveTo(m.clientX, m.clientY - lifted);
        };
        const onUp = (u: PointerEvent) => {
          if (u.pointerId !== pointerId) return;
          finish();
          const s = live.current;
          if (held) {
            const carried = s.carry;
            const target = targetAt(u.clientX, u.clientY - lifted);
            end();
            if (carried) s.options.drop(carried, target, true);
            return;
          }
          if (onClick) return onClick(u.clientX, u.clientY);
          if (!source) return;
          const key = JSON.stringify(source);
          const now = u.timeStamp;
          if (shiftKey || (s.lastClick.key === key && now - s.lastClick.at < DOUBLE)) {
            s.lastClick = { key: "", at: 0 };
            s.options.quick(source);
            return;
          }
          s.lastClick = { key, at: now };
          begin(source, u.clientX, u.clientY, false);
        };
        const onCancel = (c: PointerEvent) => {
          if (c.pointerId !== pointerId) return;
          finish();
          if (held) end();
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onCancel);
        if (hold) {
          timer = window.setTimeout(() => {
            held = source !== null && begin(source, x0, y0 - lifted, true);
          }, HOLD);
        }
      },
    [begin, end, moveTo, targetAt],
  );

  // Hanging on the pointer after a click: it follows, and the next press puts it down.
  const hanging = carry !== null && !dragging;
  useEffect(() => {
    if (!hanging) return;
    const onMove = (e: PointerEvent) => e.pointerType === "mouse" && moveTo(e.clientX, e.clientY);
    /** True when the press put something down (and nothing else may happen with it). */
    const settle = (e: PointerEvent): boolean => {
      const s = live.current;
      const carried = s.carry;
      if (!carried) return false;
      const source = (e.target instanceof Element ? e.target : null)?.closest<HTMLElement>("[data-source]")?.dataset.source;
      const target = targetAt(e.clientX, e.clientY);
      end();
      // The second click of a double click on the same block goes to the caret instead.
      if (source && s.lastClick.key === source && e.timeStamp - s.lastClick.at < DOUBLE) {
        s.lastClick = { key: "", at: 0 };
        s.options.quick(carried.source);
        return true;
      }
      // Another block of the inventory: that one is wanted now.
      if (!target || (target.to === "buang" && source && source !== JSON.stringify(carried.source))) return false;
      s.options.drop(carried, target, false);
      return true;
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || !e.isPrimary) return;
      if (e.pointerType === "mouse") {
        if (settle(e)) {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      // A finger may be scrolling: only a tap puts the block down.
      const { clientX, clientY, pointerId } = e;
      const done = (u: PointerEvent) => {
        if (u.pointerId !== pointerId) return;
        window.removeEventListener("pointerup", done);
        window.removeEventListener("pointercancel", done);
        if (u.type === "pointerup" && Math.hypot(u.clientX - clientX, u.clientY - clientY) < DRAG_START * 2) settle(u);
      };
      window.addEventListener("pointerup", done);
      window.addEventListener("pointercancel", done);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerdown", onDown, { capture: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown, { capture: true });
    };
  }, [hanging, end, moveTo, targetAt]);

  const lift = useCallback(
    (source: Source, at: DOMRect) => {
      const carried = live.current.carry;
      if (carried && JSON.stringify(carried.source) === JSON.stringify(source)) {
        end();
        return live.current.options.quick(source);
      }
      begin(source, at.left + at.width / 2, at.top + at.height / 2, false);
    },
    [begin, end],
  );
  const putDown = useCallback(
    (target: Target) => {
      const carried = live.current.carry;
      end();
      if (carried) live.current.options.drop(carried, target, false);
    },
    [end],
  );

  return { carry, dragging, over, press, lift, putDown, cancel: end };
}

function follow(ghost: HTMLElement | null, x: number, y: number) {
  if (ghost) ghost.style.transform = `translate(${x}px, ${y}px)`;
}
