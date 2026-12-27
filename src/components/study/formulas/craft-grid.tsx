"use client";

import { useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from "react";
import { ArrowUp, Minus, Plus, X } from "lucide-react";
import { activeCells, resultOf, type Bench, type Source } from "@/lib/study/formulas/bench";
import { FORMULA_CONFIG } from "@/lib/study/formulas/config";
import { toLatex } from "@/lib/study/formulas/latex";
import { missingSlots, refusal, rolesFor, unusedCells } from "@/lib/study/formulas/recipes";
import type { MatrixEnv } from "@/lib/study/formulas/tree";
import { BlockFace } from "./blocks";
import { drawTop } from "./table-textures";
import type { Carrying } from "./use-carry";

const ENVS: { env: MatrixEnv; label: string }[] = [
  { env: "bmatrix", label: "[ ] siku" },
  { env: "pmatrix", label: "( ) biasa" },
  { env: "vmatrix", label: "| | determinan" },
  { env: "Vmatrix", label: "‖ ‖ ganda" },
  { env: "cases", label: "{ bersyarat" },
  { env: "matrix", label: "tanpa kurung" },
];

/** The cells on the table right now: 3 × 3, or the matrix's own size. */
export const cellsOf = ({ grid }: Bench) => (grid.mode === "matriks" ? { rows: grid.matrix.rows, columns: grid.matrix.columns } : { rows: 3, columns: 3 });

/**
 * The table's part of the layout: how to craft on its left, the crafting grid
 * on its top, what the grid makes floating on its right.
 *
 * `topRef` is an empty box: the place kept free for the table's top, which
 * the 3D scene fills (table-scene.ts). `cellsRef` holds the cells, laid onto
 * that top by the scene. Without the scene (`flat`) the box shows the top
 * itself, drawn from above.
 */
export function CraftGrid({
  bench,
  carrying,
  flat,
  topRef,
  cellsRef,
  onMode,
  onSize,
  onEnv,
  onKey,
  onTake,
  onClear,
}: {
  bench: Bench;
  carrying: Carrying;
  flat: boolean;
  topRef: RefObject<HTMLDivElement | null>;
  cellsRef: RefObject<HTMLDivElement | null>;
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
  const { env } = grid.matrix;
  const { rows, columns } = cellsOf(bench);
  const max = FORMULA_CONFIG.craft.MATRIX_UI_MAX;
  const roles = isMatrix ? null : rolesFor(grid.cells[4]);
  const unused = new Set(isMatrix ? [] : unusedCells(grid.cells));
  const result = resultOf(grid);
  const missing = missingSlots(result);
  const resultSource: Source = { from: "hasil" };

  const wood = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = wood.current;
    if (!flat || !canvas) return;
    const top = drawTop(rows, columns);
    canvas.width = top.width;
    canvas.height = top.height;
    canvas.getContext("2d")?.drawImage(top, 0, 0);
  }, [flat, rows, columns]);

  const cellKey = (i: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.key === "Enter" || e.key === " ") return;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[e.key];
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
    <section className="craft-stand" aria-label="Petak rakit">
      <div className="craft-ways">
        <div className="segmented segmented-sm" role="group" aria-label="Cara merakit">
          <button type="button" className="segmented-item" aria-pressed={!isMatrix} onClick={() => onMode("petak")}>
            Petak
          </button>
          <button type="button" className="segmented-item" aria-pressed={isMatrix} onClick={() => onMode("matriks")}>
            Matriks
          </button>
        </div>
        {isMatrix && (
          <>
            <Stepper label="baris" value={rows} max={max} onChange={(n) => onSize(n, columns)} />
            <Stepper label="kolom" value={columns} max={max} onChange={(n) => onSize(rows, n)} />
            <select className="craft-select" aria-label="Kurung matriks" value={env} onChange={(e) => onEnv(e.target.value as MatrixEnv)}>
              {ENVS.map((x) => (
                <option key={x.env} value={x.env}>
                  {x.label}
                </option>
              ))}
            </select>
          </>
        )}
        <button type="button" className="craft-tool" onClick={onClear} disabled={cells.every((c) => c.length === 0)}>
          <X className="size-3.5" aria-hidden="true" /> Kosongkan
        </button>
      </div>

      <div ref={topRef} className="craft-tabletop" data-flat={flat || undefined}>
        {flat && <canvas ref={wood} aria-hidden="true" />}
      </div>

      <div
        ref={cellsRef}
        className="craft-cells"
        role="group"
        aria-label={isMatrix ? `Matriks ${rows} kali ${columns}` : "Petak 3 kali 3"}
        style={{ gridTemplate: `repeat(${rows}, 100px) / repeat(${columns}, 100px)` }}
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
              {/* A new block is a new element, so it sets again (craft-set). */}
              {row.length > 0 ? <BlockFace key={toLatex(row)} row={row} /> : <span className="craft-role">{isMatrix ? `${Math.floor(i / columns) + 1},${(i % columns) + 1}` : role?.label}</span>}
            </button>
          );
        })}
      </div>

      <div className="craft-result-side">
        <button
          type="button"
          className="craft-result"
          data-source={JSON.stringify(resultSource)}
          data-away={carry?.source.from === "hasil" || undefined}
          disabled={!result}
          aria-label={result ? `Hasil rakitan: ${toLatex(result)}` : "Hasil rakitan, masih kosong"}
          onPointerDown={carrying.press(result ? resultSource : null)}
          onClick={(e) => e.detail === 0 && carrying.lift(resultSource, e.currentTarget.getBoundingClientRect())}
        >
          {result ? <BlockFace row={result} className="craft-block-result" /> : <span className="craft-small">hasil</span>}
        </button>
        <button type="button" className="btn btn-primary btn-sm" disabled={!result} onClick={onTake}>
          <ArrowUp className="size-3.5" aria-hidden="true" /> Taruh di papan
        </button>
        {missing > 0 && <p className="craft-small">{missing} slot masih kosong</p>}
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
