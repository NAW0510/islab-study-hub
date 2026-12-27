"use client";

import { memo, useLayoutEffect, useRef } from "react";
import { formulaHtml } from "@/lib/study/formulas/render";
import { cn } from "@/lib/utils";

const cache = new Map<string, string>();

/** Typeset once per formula: the inventory shows the same hundred blocks over and over. */
export function texHtml(latex: string): string {
  let html = cache.get(latex);
  if (html === undefined) {
    html = formulaHtml(latex);
    if (cache.size > 2000) cache.clear();
    cache.set(latex, html);
  }
  return html;
}

export const Tex = memo(function Tex({ latex, className }: { latex: string; className?: string }) {
  return <span className={className} dangerouslySetInnerHTML={{ __html: texHtml(latex) }} />;
});

/** A formula that shrinks to stay inside its box (a cell, the result, a card); it never grows. */
export const FitTex = memo(function FitTex({ latex, className }: { latex: string; className?: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const outer = box.current;
    const el = inner.current;
    if (!outer || !el) return;
    const fit = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (w === 0 || h === 0) return;
      el.style.setProperty("--fit", String(Math.min(1, outer.clientWidth / w, outer.clientHeight / h)));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(outer);
    void document.fonts?.ready.then(fit);
    return () => observer.disconnect();
  }, [latex]);
  return (
    <span ref={box} className={cn("craft-fit", className)}>
      <span ref={inner} className="craft-fit-inner" dangerouslySetInnerHTML={{ __html: texHtml(latex) }} />
    </span>
  );
});
