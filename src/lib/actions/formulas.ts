"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "../auth";
import { isOperator, isSymbol } from "../study/formulas/catalog";
import { FORMULA_CONFIG as C } from "../study/formulas/config";
import { symbolsOf, toLatex } from "../study/formulas/latex";
import { checkTree } from "../study/formulas/tree";
import type { ActionResult, FormulaPlay, FormulaSymbol, StudyFormula } from "../types";
import { todayISO } from "../utils";
import { dbError } from "./form";

/**
 * Server Actions for the Ruang Studi's Rumus (spec: docs/SPEC_RUMUS.md).
 * The browser sends the block tree only: it is checked here block by block
 * and the LaTeX is written from it, so what is shown always matches what was
 * built. Meanings are the user's own words; nothing is filled in for them.
 */

function formulaDbError(error: { code?: string; message: string }): { error: string } {
  // Trigger messages are written for people (a field that is gone).
  if (error.code === "23503") return { error: error.message };
  if (error.code === "23514") return { error: "Ada isian yang tidak valid. Periksa lagi nama dan panjang teksnya." };
  return dbError(error);
}

export type FormulaInput = {
  name: string;
  /** StoredRow; untrusted, see checkTree. */
  tree: unknown;
  meaning: string;
  symbols: FormulaSymbol[];
  domain_id: string | null;
  learned_on: string;
};

function formulaRow(input: FormulaInput): { error: string } | Omit<StudyFormula, "id" | "created_at" | "updated_at"> {
  const name = String(input?.name ?? "").trim().replace(/\s+/g, " ");
  if (!name) return { error: "Nama rumus wajib diisi." };
  if (name.length > C.NAME_MAX) return { error: `Nama rumus maksimal ${C.NAME_MAX} karakter.` };
  const checked = checkTree(input.tree, isSymbol, isOperator, true);
  if ("error" in checked) return checked;
  if (checked.row.length === 0) return { error: "Papan rumusnya masih kosong." };
  const latex = toLatex(checked.row);
  if (latex.length > C.LATEX_MAX) return { error: "Rumus terlalu panjang." };
  const meaning = String(input.meaning ?? "").trim();
  if (meaning.length > C.MEANING_MAX) return { error: `Penjelasan maksimal ${C.MEANING_MAX} karakter.` };

  // Only symbols the formula really has, each once, and only those with a meaning.
  const given = new Map((Array.isArray(input.symbols) ? input.symbols : []).map((s) => [String(s?.tex), String(s?.meaning ?? "").trim()]));
  const symbols: FormulaSymbol[] = [];
  for (const tex of symbolsOf(checked.row)) {
    const text = given.get(tex);
    if (!text) continue;
    if (text.length > C.SYMBOL_MEANING_MAX) return { error: `Arti simbol maksimal ${C.SYMBOL_MEANING_MAX} karakter.` };
    if (symbols.length < C.SYMBOLS_MAX) symbols.push({ tex, meaning: text });
  }
  return {
    name,
    tree: checked.row,
    latex,
    meaning,
    symbols,
    domain_id: input.domain_id || null,
    learned_on: /^\d{4}-\d{2}-\d{2}$/.test(input.learned_on) ? input.learned_on : todayISO(),
  };
}

export type SaveFormulaResult = { error: string } | { formula: StudyFormula };

export async function createFormula(input: FormulaInput): Promise<SaveFormulaResult> {
  const row = formulaRow(input);
  if ("error" in row) return row;
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("study_formulas").insert(row).select("*").single();
  if (error) return formulaDbError(error);
  revalidatePath("/", "layout");
  return { formula: data as StudyFormula };
}

export async function updateFormula(id: string, input: FormulaInput): Promise<SaveFormulaResult> {
  const row = formulaRow(input);
  if ("error" in row) return row;
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("study_formulas").update(row).eq("id", id).is("deleted_at", null).select("*").single();
  if (error) return formulaDbError(error);
  revalidatePath("/", "layout");
  return { formula: data as StudyFormula };
}

export async function deleteFormula(id: string): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("study_formulas").update({ deleted_at: new Date().toISOString() }).eq("id", id);
  if (error) return formulaDbError(error);
  revalidatePath("/", "layout");
}

/** Undo for deleteFormula (the toast's "Urungkan"). */
export async function restoreFormula(id: string): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("study_formulas").update({ deleted_at: null }).eq("id", id);
  if (error) return formulaDbError(error);
  revalidatePath("/", "layout");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const whole = (value: unknown, max: number) => Math.max(0, Math.min(max, Math.round(Number(value) || 0)));

/**
 * One finished round of "Susun ulang". It carries the id the browser gave it,
 * so sending it again after a failure does nothing.
 *
 * No revalidatePath: the next round is already on the table, and the book
 * keeps the round itself; it reads the page again when the game is left.
 */
export async function recordPlay(play: Omit<FormulaPlay, "played_at">): Promise<ActionResult> {
  if (!UUID.test(String(play?.id)) || !UUID.test(String(play?.formula_id)) || (play.mode !== "mudah" && play.mode !== "sulit")) return { error: "Ronde ini tidak bisa dicatat." };
  const { supabase } = await requireUser();
  const row = {
    id: play.id,
    formula_id: play.formula_id,
    mode: play.mode,
    solved: play.solved === true,
    seconds: whole(play.seconds, C.play.SECONDS_MAX),
    mistakes: whole(play.mistakes, 999),
    hints: whole(play.hints, 999),
  };
  const { error } = await supabase.from("study_formula_plays").upsert(row, { onConflict: "id", ignoreDuplicates: true });
  if (error) return formulaDbError(error);
}
