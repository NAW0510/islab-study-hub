"use client";

import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type Ref } from "react";
import type { Bench, Carry, Target } from "@/lib/study/formulas/bench";
import { toLatex } from "@/lib/study/formulas/latex";
import { boardHtml } from "@/lib/study/formulas/render";
import { find, type Caret, type SlotRef } from "@/lib/study/formulas/tree";
import { aimAt, distance, emptyAt, nodeAt, resolveDrop, type BoardDrop, type Box, type NodeBox, type SlotBox } from "@/lib/study/formulas/zones";

export type BoardHandle = {
  /** Where a carried block would land at a point of the screen. */
  target: (x: number, y: number) => Target | null;
  /** The block under a point, for picking it up. */
  nodeUnder: (x: number, y: number) => string | null;
  /** The caret (and selection) a click at a point asks for. */
  caretAt: (x: number, y: number) => { caret: Caret; selected: string | null };
  focus: () => void;
};

type Measured = { nodes: NodeBox[]; empties: SlotBox[] };

const FONT = { MAX: 2.5, MIN: 1.05 };
/** KaTeX's glyph boxes are taller than the ink in them. */
const INK = 0.14;

/** The boxes of every block and empty slot, from the glyphs that are really drawn (KaTeX's own spans overflow). */
function measure(root: HTMLElement): Measured {
  const boxes = new Map<HTMLElement, Box>();
  const grow = (from: Element, r: { left: number; top: number; right: number; bottom: number }) => {
    for (let el = from.closest<HTMLElement>("[data-n], [data-s]"); el && root.contains(el); el = el.parentElement?.closest<HTMLElement>("[data-n], [data-s]") ?? null) {
      const b = boxes.get(el);
      if (b) {
        b.left = Math.min(b.left, r.left);
        b.top = Math.min(b.top, r.top);
        b.right = Math.max(b.right, r.right);
        b.bottom = Math.max(b.bottom, r.bottom);
      } else boxes.set(el, { left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    }
  };
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    if (!text.parentElement || !/[^\s\u200b]/.test(text.textContent ?? "")) continue;
    range.selectNodeContents(text);
    const r = range.getBoundingClientRect();
    const trim = r.height * INK;
    grow(text.parentElement, { left: r.left, right: r.right, top: r.top + trim, bottom: r.bottom - trim });
  }
  for (const el of root.querySelectorAll<HTMLElement>(".frac-line, .overline-line, .underline-line, .hide-tail, .svg-align, .stretchy")) {
    const r = el.getBoundingClientRect();
    if (r.width > 0) grow(el, r);
  }
  const nodes: NodeBox[] = [];
  const empties: SlotBox[] = [];
  for (const [el, b] of boxes) {
    if (el.dataset.n) {
      let depth = 0;
      for (let up = el.parentElement?.closest("[data-n]"); up; up = up.parentElement?.closest("[data-n]")) depth += 1;
      const slot = el.parentElement?.closest<HTMLElement>("[data-s]")?.dataset.s?.split(".")[1];
      nodes.push({ ...b, id: el.dataset.n, depth, slot });
    } else if (el.dataset.s && el.querySelector(":scope > .fx-empty, :scope > * > .fx-empty") && !el.querySelector("[data-n]")) {
      const [node, slot] = el.dataset.s.split(".");
      empties.push({ ...b, at: { node, slot } });
    }
  }
  return { nodes, empties };
}

const sameSlot = (a: SlotRef, b: SlotRef) => a.node === b.node && a.slot === b.slot;

/** Where a drop shows, relative to the paper: the space beside, above or on the block it is aimed at. */
function dropBox(m: Measured, drop: BoardDrop, bench: Bench): { box: Box; shape: "bar" | "box" | "ring" } | null {
  if (drop.kind === "caret") {
    const slot = m.empties.find((e) => sameSlot(e.at, drop.caret.at));
    if (slot) return { box: slot, shape: "ring" };
    const all = m.nodes.filter((n) => n.depth === 0);
    if (all.length === 0) return null;
    const x = drop.caret.i === 0 ? Math.min(...all.map((n) => n.left)) - 8 : Math.max(...all.map((n) => n.right)) + 4;
    return { box: { left: x, right: x + 4, top: Math.min(...all.map((n) => n.top)), bottom: Math.max(...all.map((n) => n.bottom)) }, shape: "bar" };
  }
  const b = m.nodes.find((n) => n.id === drop.id);
  if (!b) return null;
  const w = b.right - b.left;
  const h = b.bottom - b.top;
  const side = Math.max(14, Math.min(26, h * 0.5));
  const limits = find(bench.board, drop.id)?.node.t === "op";
  const above = { left: (b.left + b.right) / 2 - Math.max(side, w) / 2, right: (b.left + b.right) / 2 + Math.max(side, w) / 2, top: b.top - side - 4, bottom: b.top - 4 };
  const below = { ...above, top: b.bottom + 4, bottom: b.bottom + side + 4 };
  switch (drop.zone) {
    case "left":
      return { box: { left: b.left - 6, right: b.left - 2, top: b.top, bottom: b.bottom }, shape: "bar" };
    case "right":
      return { box: { left: b.right + 2, right: b.right + 6, top: b.top, bottom: b.bottom }, shape: "bar" };
    case "sup":
      return { box: limits ? above : { left: b.right, right: b.right + side, top: b.top - side * 0.55, bottom: b.top + side * 0.45 }, shape: "box" };
    case "sub":
      return { box: limits ? below : { left: b.right, right: b.right + side, top: b.bottom - side * 0.45, bottom: b.bottom + side * 0.55 }, shape: "box" };
    case "top":
      return { box: above, shape: "box" };
    case "bottom":
      return { box: below, shape: "box" };
    case "middle":
      return { box: b, shape: "ring" };
  }
}

type Marks = { caret: Box | null; caretSlot: Box | null; selected: Box | null; drop: { box: Box; shape: string } | null; carried: Box | null; wrong: Box[] };
const NO_MARKS: Marks = { caret: null, caretSlot: null, selected: null, drop: null, carried: null, wrong: [] };
const NONE: readonly string[] = [];

/**
 * The sheet the formula is built on: real KaTeX, with every block and slot
 * tagged by id so it can be found again on screen. The caret, the selection
 * and the place a carried block would land are drawn over it.
 */
export function FormulaBoard({
  bench,
  carry,
  over,
  onPress,
  onKeyDown,
  onEnter,
  aims = null,
  wrong = NONE,
  done = false,
  hint = "Seret balok atau hasil rakitan ke sini, atau langsung mengetik",
  help = "Ketik huruf, angka, ^ untuk pangkat, _ untuk indeks, / untuk pecahan. Tombol panah menggeser kursor, Spasi keluar dari slot.",
  ref,
}: {
  bench: Bench;
  carry: Carry | null;
  over: Target | null;
  onPress: (e: ReactPointerEvent) => void;
  onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => void;
  /** Enter while something is carried: it lands at the caret. */
  onEnter: () => void;
  /** "Susun ulang": only these blocks take a drop, each as a whole. */
  aims?: ReadonlySet<string> | null;
  /** Blocks marked as out of place. */
  wrong?: readonly string[];
  /** Finished: shown, no longer edited. */
  done?: boolean;
  /** What an empty board says. */
  hint?: string;
  /** For screen readers: how to use it by keyboard. */
  help?: string;
  ref: Ref<BoardHandle>;
}) {
  const paper = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const measured = useRef<Measured | null>(null);
  const [marks, setMarks] = useState<Marks>(NO_MARKS);
  const [focused, setFocused] = useState(false);
  const [fontsReady, setFontsReady] = useState(0);
  const html = useMemo(() => (bench.board.length > 0 ? boardHtml(toLatex(bench.board, { tags: true })) : ""), [bench.board]);
  const latex = useMemo(() => toLatex(bench.board), [bench.board]);

  const boxes = useCallback((): Measured => {
    if (!measured.current) measured.current = sheet.current ? measure(sheet.current) : { nodes: [], empties: [] };
    return measured.current;
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      target: (x, y) => {
        const m = boxes();
        if (!aims) return { to: "papan", drop: resolveDrop(m.nodes, m.empties, bench.board.length, x, y) };
        const near = nodeAt(m.nodes.filter((n) => aims.has(n.id)), x, y);
        return near ? { to: "papan", drop: { kind: "zone", id: near.id, zone: "middle" } } : null;
      },
      nodeUnder: (x, y) => nodeAt(boxes().nodes, x, y, 6)?.id ?? null,
      caretAt: (x, y) => {
        const m = boxes();
        const slot = emptyAt(m.empties, x, y);
        if (slot) return { caret: { at: slot.at, i: 0 }, selected: null };
        const near = aimAt(m.nodes, x, y);
        const hit = near && find(bench.board, near.id);
        if (!near || !hit) {
          const left = Math.min(...m.nodes.map((n) => n.left));
          return { caret: { at: { node: null, slot: "root" }, i: x < left ? 0 : bench.board.length }, selected: null };
        }
        const after = x >= (near.left + near.right) / 2;
        return { caret: { at: hit.at, i: hit.i + (after ? 1 : 0) }, selected: distance(near, x, y) < 4 ? near.id : null };
      },
      focus: () => paper.current?.focus({ preventScroll: true }),
    }),
    [aims, bench.board, boxes],
  );

  // The formula fills the sheet but never leaves it: its size follows its length.
  const fit = useCallback(() => {
    const box = paper.current;
    const el = sheet.current;
    if (!box || !el) return;
    el.style.fontSize = `${FONT.MAX}rem`;
    const room = { w: box.clientWidth - 56, h: box.clientHeight - 36 };
    const scale = Math.min(1, room.w / Math.max(1, el.offsetWidth), room.h / Math.max(1, el.offsetHeight));
    el.style.fontSize = `${Math.max(FONT.MIN, FONT.MAX * scale)}rem`;
    measured.current = null;
  }, []);

  const draw = useCallback(() => {
    const box = paper.current;
    if (!box) return;
    const origin = box.getBoundingClientRect();
    const local = (b: Box): Box => ({ left: b.left - origin.left + box.scrollLeft, right: b.right - origin.left + box.scrollLeft, top: b.top - origin.top, bottom: b.bottom - origin.top });
    const m = boxes();
    const at = bench.caret;
    const slot = m.empties.find((e) => sameSlot(e.at, at.at));
    let caret: Box | null = null;
    if (!slot) {
      const row = at.at.node === null ? bench.board : (find(bench.board, at.at.node)?.node as Record<string, unknown> | undefined);
      const list = Array.isArray(row) ? row : rowOf(row, at.at.slot);
      const before = list && at.i > 0 ? m.nodes.find((n) => n.id === list[at.i - 1]?.id) : null;
      const after = list ? m.nodes.find((n) => n.id === list[at.i]?.id) : null;
      const by = before ?? after;
      if (by) {
        const x = before && after ? (before.right + after.left) / 2 : before ? before.right + 1.5 : (after as NodeBox).left - 1.5;
        caret = local({ left: x - 1, right: x + 1, top: by.top - 2, bottom: by.bottom + 2 });
      }
    }
    const boardDrop = over?.to === "papan" ? over.drop : null;
    const drop = boardDrop ? dropBox(m, boardDrop, bench) : null;
    const selected = bench.selected ? m.nodes.find((n) => n.id === bench.selected) : null;
    const carriedId = carry?.source.from === "papan" ? carry.source.id : null;
    const carried = carriedId ? m.nodes.find((n) => n.id === carriedId) : null;
    setMarks({
      caret,
      caretSlot: slot ? local(slot) : null,
      selected: selected ? local(selected) : null,
      drop: drop ? { box: local(drop.box), shape: drop.shape } : null,
      carried: carried ? local(carried) : null,
      wrong: m.nodes.filter((n) => wrong.includes(n.id)).map(local),
    });
  }, [bench, boxes, carry, over, wrong]);

  useLayoutEffect(fit, [fit, html, fontsReady]);
  useLayoutEffect(draw, [draw, html, fontsReady]);
  useEffect(() => {
    const box = paper.current;
    if (!box) return;
    // KaTeX's fonts arrive on first use, a moment after the first layout.
    let alive = true;
    const again = () => alive && setFontsReady((n) => n + 1);
    void document.fonts?.ready.then(again);
    const observer = new ResizeObserver(again);
    observer.observe(box);
    const moved = () => (measured.current = null);
    window.addEventListener("scroll", moved, { capture: true, passive: true });
    return () => {
      alive = false;
      observer.disconnect();
      window.removeEventListener("scroll", moved, { capture: true });
    };
  }, []);
  useEffect(() => {
    void document.fonts?.ready.then(() => setFontsReady((n) => n + 1));
  }, [html]);

  return (
    <div
      ref={paper}
      className="craft-paper"
      data-drop="papan"
      data-over={over?.to === "papan" || undefined}
      data-empty={bench.board.length === 0 || undefined}
      data-done={done || undefined}
      tabIndex={0}
      role="textbox"
      aria-multiline="false"
      aria-label={`Papan rumus. ${latex ? `Isinya: ${latex}` : "Masih kosong."}`}
      aria-describedby="craft-board-help"
      onPointerDown={onPress}
      onKeyDown={(e) => {
        if (e.key === "Enter" && carry) {
          e.preventDefault();
          onEnter();
        } else onKeyDown(e);
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <p id="craft-board-help" className="sr-only">
        {help}
      </p>
      {bench.board.length === 0 ? (
        <p className="craft-paper-hint" aria-hidden="true">
          {carry ? "Lepas di sini" : hint}
          {focused && !carry && <span className="craft-caret craft-caret-inline" />}
        </p>
      ) : (
        <div ref={sheet} className="craft-formula" dangerouslySetInnerHTML={{ __html: html }} />
      )}
      <div className="craft-marks" aria-hidden="true">
        {marks.carried && bench.board.length > 0 && <Mark box={marks.carried} className="craft-mark-carried" pad={3} />}
        {marks.wrong.map((box, i) => (
          <Mark key={i} box={box} className="craft-mark-wrong" pad={4} />
        ))}
        {marks.selected && !carry && <Mark box={marks.selected} className="craft-mark-selected" pad={4} />}
        {marks.caretSlot && !carry && bench.board.length > 0 && <Mark box={marks.caretSlot} className="craft-mark-slot" pad={3} focused={focused} />}
        {marks.caret && !carry && focused && !aims && !done && bench.board.length > 0 && !bench.selected && <Mark box={marks.caret} className="craft-caret" pad={0} />}
        {marks.drop && carry && bench.board.length > 0 && <Mark box={marks.drop.box} className="craft-mark-drop" shape={marks.drop.shape} pad={marks.drop.shape === "ring" ? 4 : 0} />}
      </div>
    </div>
  );
}

function rowOf(node: Record<string, unknown> | undefined, slot: string): { id: string }[] | null {
  if (!node) return null;
  if (node.t === "matrix") {
    const [r, c] = slot.slice(1).split("-").map(Number);
    return (node.cells as { id: string }[][][])[r]?.[c] ?? null;
  }
  return (node[slot] as { id: string }[] | undefined) ?? null;
}

function Mark({ box, className, pad, shape, focused }: { box: Box; className: string; pad: number; shape?: string; focused?: boolean }) {
  return (
    <span
      className={className}
      data-shape={shape}
      data-focused={focused || undefined}
      style={{ left: box.left - pad, top: box.top - pad, width: box.right - box.left + pad * 2, height: box.bottom - box.top + pad * 2 }}
    />
  );
}
