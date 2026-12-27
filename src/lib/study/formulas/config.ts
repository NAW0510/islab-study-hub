/**
 * Every tunable number of the Rumus book (docs/SPEC_RUMUS.md): the limits of
 * one formula, the crafting table, and the feel of carrying a block. The
 * limits are repeated as checks in the study_formulas migration where the
 * database can hold them.
 */
export const FORMULA_CONFIG = {
  /** One formula. */
  MAX_NODES: 400,
  MAX_DEPTH: 14,
  /** Largest matrix a formula may hold (pasted LaTeX included). */
  MATRIX_MAX: 8,
  TEXT_MAX: 60,
  LATEX_MAX: 8000,
  NAME_MAX: 120,
  MEANING_MAX: 4000,
  SYMBOL_MEANING_MAX: 200,
  SYMBOLS_MAX: 60,

  /** The crafting table. */
  craft: {
    /** Rows and columns the grid offers in Matriks mode. */
    MATRIX_UI_MAX: 5,
    /** The hotbar under the inventory: the blocks used last. */
    HOTBAR: 9,
    /** Undo steps kept while the table is open. */
    HISTORY: 100,
    /** Search shows at most this many blocks. */
    SEARCH_MAX: 60,
  },

  /** Carrying a block. */
  carry: {
    /** Pointer travel (px) before a press becomes a drag; below it, a press is a click that picks the block up. */
    DRAG_START: 6,
    /** How far outside a block (px) the board still offers its zones. */
    REACH: 44,
    /** Share of a block's half-size that counts as its middle ("bungkus" / "ganti"). */
    MIDDLE: 0.42,
  },

  /** The little "tok" of a placed block (Web Audio, no file). */
  sound: { GAIN: 0.05, PLACE_HZ: 190, TAKE_HZ: 260, REFUSE_HZ: 110, SECONDS: 0.07 },

  /** A draft is written this long after the last change (ms). */
  DRAFT_DELAY: 400,
} as const;
