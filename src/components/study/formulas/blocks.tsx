"use client";

import { kindOf } from "@/lib/study/formulas/catalog";
import { toLatex } from "@/lib/study/formulas/latex";
import type { Row, StoredRow } from "@/lib/study/formulas/tree";
import { cn } from "@/lib/utils";
import { FitTex } from "./tex";

/** A block, in the colour of its kind: a pane of glass, and a pixel block once it lies on the table (craft.css). */
export function BlockFace({ row, className }: { row: Row | StoredRow; className?: string }) {
  const only = row.length === 1 ? row[0] : null;
  return (
    <span className={cn("craft-block", className)} data-kind={only ? kindOf(only) : "susunan"} data-wide={row.length > 1 || undefined}>
      <FitTex latex={toLatex(row)} />
    </span>
  );
}
