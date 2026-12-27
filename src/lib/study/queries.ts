import type { SupabaseClient } from "@supabase/supabase-js";
import type { FormulaPlay, StudyFormula, StudyLanguage, StudyWord } from "../types";

const LANGUAGE_COLUMNS = "id, name, code, countries, color, created_at, updated_at";
const WORD_COLUMNS = "id, language_id, word, reading, meaning, example, notes, region, learned_on, created_at, updated_at";

const FORMULA_COLUMNS = "id, name, tree, latex, meaning, symbols, domain_id, learned_on, created_at, updated_at";
const PLAY_COLUMNS = "id, formula_id, mode, solved, seconds, mistakes, hints, played_at";
/** Rounds read for the practice order: enough to know every formula's recent past. */
const PLAYS_READ = 1000;

/** The table is not in this database yet: its migration has not reached it. */
const isMissingTable = (e: { code?: string } | null) => !!e && (e.code === "42P01" || e.code === "PGRST205");

export type StudyData = {
  languages: StudyLanguage[];
  words: StudyWord[];
  /** The tables are not in this database yet (the migration has not reached it): everything reads as empty. */
  missing: boolean;
};

/**
 * Every live language (oldest first, the order they were added) and word
 * (newest first). Light enough for the Bahasa page and the Perpustakaan's
 * atlas. A database without the Bahasa tables reads as empty instead of
 * breaking the Ruang Studi.
 */
export async function loadStudy(supabase: SupabaseClient): Promise<StudyData> {
  const [languages, words] = await Promise.all([
    supabase.from("study_languages").select(LANGUAGE_COLUMNS).is("deleted_at", null).order("created_at"),
    supabase
      .from("study_words")
      .select(WORD_COLUMNS)
      .is("deleted_at", null)
      .order("learned_on", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);
  const missing = [languages.error, words.error].some(isMissingTable);
  return {
    languages: (languages.data ?? []) as StudyLanguage[],
    words: (words.data ?? []) as StudyWord[],
    missing,
  };
}

export type FormulaData = {
  formulas: StudyFormula[];
  /** Rounds of "Susun ulang", newest first. */
  plays: FormulaPlay[];
  missing: boolean;
};

/** Every live formula (newest first) and its rounds. Reads as empty where the Rumus tables do not exist yet. */
export async function loadFormulas(supabase: SupabaseClient): Promise<FormulaData> {
  const [formulas, plays] = await Promise.all([
    supabase
      .from("study_formulas")
      .select(FORMULA_COLUMNS)
      .is("deleted_at", null)
      .order("learned_on", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("study_formula_plays").select(PLAY_COLUMNS).order("played_at", { ascending: false }).limit(PLAYS_READ),
  ]);
  return {
    formulas: (formulas.data ?? []) as StudyFormula[],
    plays: (plays.data ?? []) as FormulaPlay[],
    missing: [formulas.error, plays.error].some(isMissingTable),
  };
}
