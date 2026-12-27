"use client";

import { kindOf } from "@/lib/study/formulas/catalog";
import { toLatex } from "@/lib/study/formulas/latex";
import type { Row, StoredRow } from "@/lib/study/formulas/tree";
import { cn } from "@/lib/utils";
import { FitTex } from "./tex";

/** A block as it looks everywhere on the table: a little cube, its top in the colour of its kind. */
export function BlockFace({ row, className }: { row: Row | StoredRow; className?: string }) {
  const only = row.length === 1 ? row[0] : null;
  return (
    <span className={cn("craft-block", className)} data-kind={only ? kindOf(only) : "susunan"} data-wide={row.length > 1 || undefined}>
      <FitTex latex={toLatex(row)} />
    </span>
  );
}
