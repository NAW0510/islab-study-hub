/** What the rounds of "Susun ulang" say: which formula comes next, and which ones need another go. */

import type { FormulaPlay, FormulaPlayMode } from "../../types";
import { FORMULA_CONFIG } from "./config";

const P = FORMULA_CONFIG.play;

export type PlayRecord = {
  rounds: number;
  last: FormulaPlay;
  /** Mistakes and hints per round, over the last few; giving up weighs as several. */
  trouble: number;
  /** The last round went badly enough to ask for another. */
  repeat: boolean;
};

const troubleOf = (p: FormulaPlay) => p.mistakes + p.hints + (p.solved ? 0 : P.GIVEN_UP);

/** By formula. `plays` come newest first, as they are read. */
export function recordsOf(plays: readonly FormulaPlay[]): Map<string, PlayRecord> {
  const byFormula = new Map<string, FormulaPlay[]>();
  for (const p of plays) byFormula.set(p.formula_id, [...(byFormula.get(p.formula_id) ?? []), p]);
  return new Map(
    [...byFormula].map(([id, list]) => {
      const recent = list.slice(0, P.RECENT);
      return [id, { rounds: list.length, last: list[0], trouble: recent.reduce((n, p) => n + troubleOf(p), 0) / recent.length, repeat: troubleOf(list[0]) >= P.REPEAT_FROM }];
    }),
  );
}

/** The order to play in: never played, then the most trouble, then the longest ago. */
export function queueOf(ids: readonly string[], records: ReadonlyMap<string, PlayRecord>): string[] {
  return ids
    .map((id, i) => ({ id, i, record: records.get(id) }))
    .sort((a, b) => {
      if (!a.record || !b.record) return a.record ? 1 : b.record ? -1 : a.i - b.i;
      return b.record.trouble - a.record.trouble || Date.parse(a.record.last.played_at) - Date.parse(b.record.last.played_at) || a.i - b.i;
    })
    .map((x) => x.id);
}

/** After `current`: the first not yet played in this sitting, then round again. Null when there is no other formula. */
export function nextOf(queue: readonly string[], current: string | null, sitting: ReadonlySet<string>): string | null {
  const others = queue.filter((id) => id !== current);
  return others.find((id) => !sitting.has(id)) ?? others[0] ?? null;
}

/** The fastest round without a mistake or a hint. */
export function bestOf(plays: readonly FormulaPlay[], formula: string, mode: FormulaPlayMode): number | null {
  const clean = plays.filter((p) => p.formula_id === formula && p.mode === mode && p.solved && p.mistakes + p.hints === 0);
  return clean.length > 0 ? Math.min(...clean.map((p) => p.seconds)) : null;
}

/** 72 → "1:12". */
export const clockOf = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
