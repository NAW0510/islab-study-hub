"use client";

import type { KeyboardEvent } from "react";
import { ArrowRight, Minus, Plus, X } from "lucide-react";
import { activeCells, resultOf, type Bench, type Source } from "@/lib/study/formulas/bench";
import { FORMULA_CONFIG } from "@/lib/study/formulas/config";
import { toLatex } from "@/lib/study/formulas/latex";
import { missingSlots, refusal, rolesFor, unusedCells } from "@/lib/study/formulas/recipes";
import type { MatrixEnv } from "@/lib/study/formulas/tree";
import { cn } from "@/lib/utils";
import { BlockFace } from "./blocks";
import type { Carrying } from "./use-carry";

const ENVS: { env: MatrixEnv; label: string }[] = [
  { env: "bmatrix", label: "[ ] siku" },
  { env: "pmatrix", label: "( ) biasa" },
  { env: "vmatrix", label: "| | determinan" },
  { env: "Vmatrix", label: "‖ ‖ ganda" },
  { env: "cases", label: "{ bersyarat" },
  { env: "matrix", label: "tanpa kurung" },
];

/**
 * The crafting grid: nine cells whose place is their meaning, an arrow, and
 * what they make. In Matriks mode every cell is a cell of the matrix.
 */
export function CraftGrid({
  bench,
  carrying,
  onMode,
  onSize,
  onEnv,
  onKey,
  onTake,
  onClear,
}: {
  bench: Bench;
  carrying: Carrying;
  onMode: (mode: "petak" | "matriks") => void;
  onSize: (rows: number, columns: number) => void;
  onEnv: (env: MatrixEnv) => void;
  onKey: (i: number, key: string) => void;
  /** The result straight to the caret. */
  onTake: () => void;
  onClear: () => void;
}) {
  const { grid } = bench;
  const { carry, over } = carrying;
  const cells = activeCells(grid);
  const isMatrix = grid.mode === "matriks";
  const { rows, columns, env } = grid.matrix;
  const max = FORMULA_CONFIG.craft.MATRIX_UI_MAX;
  const roles = isMatrix ? null : rolesFor(grid.cells[4]);
  const unused = new Set(isMatrix ? [] : unusedCells(grid.cells));
  const result = resultOf(grid);
  const missing = missingSlots(result);
  const resultSource: Source = { from: "hasil" };

  const cellKey = (i: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.key === "Enter" || e.key === " ") return;
    const width = isMatrix ? columns : 3;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -width, ArrowDown: width }[e.key];
    if (step !== undefined) {
      e.preventDefault();
      e.currentTarget.parentElement?.querySelectorAll<HTMLElement>(".craft-cell")[i + step]?.focus();
      return;
    }
    if (e.key.length === 1 || e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      onKey(i, e.key);
    }
  };

  return (
    <section className="craft-bench" aria-label="Petak rakit">
      <div className="craft-bench-head">
        <div className="craft-tabs" role="group" aria-label="Cara merakit">
          <button type="button" aria-pressed={!isMatrix} onClick={() => onMode("petak")}>
            Petak
          </button>
          <button type="button" aria-pressed={isMatrix} onClick={() => onMode("matriks")}>
            Matriks
          </button>
        </div>
        {isMatrix && (
          <div className="craft-matrix-tools">
            <Stepper label="baris" value={rows} max={max} onChange={(n) => onSize(n, columns)} />
            <Stepper label="kolom" value={columns} max={max} onChange={(n) => onSize(rows, n)} />
            <select className="craft-select" aria-label="Kurung matriks" value={env} onChange={(e) => onEnv(e.target.value as MatrixEnv)}>
              {ENVS.map((x) => (
                <option key={x.env} value={x.env}>
                  {x.label}
                </option>
              ))}
            </select>
          </div>
        )}
        <button type="button" className="craft-tool ml-auto" onClick={onClear} disabled={cells.every((c) => c.length === 0)}>
          <X className="size-3.5" aria-hidden="true" /> Kosongkan
        </button>
      </div>

      <div className="craft-line">
        <div
          className="craft-cells"
          role="group"
          aria-label={isMatrix ? `Matriks ${rows} kali ${columns}` : "Petak 3 kali 3"}
          style={{ gridTemplateColumns: `repeat(${isMatrix ? columns : 3}, var(--cell))` }}
          data-size={isMatrix ? Math.max(rows, columns) : 3}
        >
          {cells.map((row, i) => {
            const role = roles?.[i] ?? null;
            const name = isMatrix ? `baris ${Math.floor(i / columns) + 1} kolom ${(i % columns) + 1}` : (role?.label ?? "tidak dipakai");
            const source: Source = { from: "petak", i };
            const isOver = over?.to === "petak" && over.i === i;
            const refused = !isMatrix && carry ? refusal(grid.cells, i, carry.row) !== null : false;
            const away = carry?.source.from === "petak" && carry.source.i === i;
            return (
              <button
                key={i}
                type="button"
                className="craft-cell"
                data-drop={`petak:${i}`}
                data-source={JSON.stringify(source)}
                data-over={isOver || undefined}
                data-refused={(carry && refused) || undefined}
                data-open={(carry && !refused) || undefined}
                data-idle={(!isMatrix && !role) || undefined}
                data-unused={unused.has(i) || undefined}
                data-away={away || undefined}
                aria-label={`Petak ${name}${row.length > 0 ? `, isinya ${toLatex(row)}` : ", kosong"}${unused.has(i) ? ", tidak ikut dirakit" : ""}`}
                onPointerDown={carrying.press(row.length > 0 ? source : null)}
                onKeyDown={cellKey(i)}
                onClick={(e) => {
                  if (e.detail !== 0) return; // pointers are handled by the carry
                  if (carry) carrying.putDown({ to: "petak", i });
                  else if (row.length > 0) carrying.lift(source, e.currentTarget.getBoundingClientRect());
                }}
              >
                {row.length > 0 ? <BlockFace row={row} /> : <span className="craft-role">{isMatrix ? `${Math.floor(i / columns) + 1},${(i % columns) + 1}` : role?.label}</span>}
              </button>
            );
          })}
        </div>

        <ArrowRight className="craft-arrow" data-on={result !== null || undefined} aria-hidden="true" strokeWidth={3} />

        <div className="craft-result-side">
          <button
            type="button"
            className="craft-cell craft-result"
            data-source={JSON.stringify(resultSource)}
            data-away={carry?.source.from === "hasil" || undefined}
            disabled={!result}
            aria-label={result ? `Hasil rakitan: ${toLatex(result)}` : "Hasil rakitan, masih kosong"}
            onPointerDown={carrying.press(result ? resultSource : null)}
            onClick={(e) => e.detail === 0 && carrying.lift(resultSource, e.currentTarget.getBoundingClientRect())}
          >
            {result ? <BlockFace row={result} className="craft-block-result" /> : <span className="craft-role">hasil</span>}
          </button>
          <button type="button" className={cn("craft-tool", result && "craft-tool-strong")} disabled={!result} onClick={onTake}>
            Taruh di papan
          </button>
          {missing > 0 && <p className="craft-small">{missing} slot masih kosong</p>}
        </div>
      </div>
    </section>
  );
}

function Stepper({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (n: number) => void }) {
  return (
    <span className="craft-stepper">
      <button type="button" aria-label={`Kurangi ${label}`} disabled={value <= 1} onClick={() => onChange(value - 1)}>
        <Minus className="size-3" />
      </button>
      <span aria-live="polite">
        {value} {label}
      </span>
      <button type="button" aria-label={`Tambah ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus className="size-3" />
      </button>
    </span>
  );
}
