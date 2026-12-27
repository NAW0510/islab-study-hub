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

  /** "Susun ulang": one formula taken apart and put together again. */
  play: {
    /** Mudah: at most this many blocks are taken out of the skeleton. */
    HOLES: 10,
    /** Blocks on the table that are not in the formula. */
    DECOYS: { mudah: 3, sulit: 4 },
    /** The table holds at most 5 × 5 different blocks (equal ones lie on one pile). */
    CELLS: 25,
    /** Sulit: a hint shows the whole formula for this long (s). */
    PEEK: 3,
    /** Which formula next, and what needs repeating: the last rounds that count, and what giving up weighs in mistakes. */
    RECENT: 5,
    GIVEN_UP: 5,
    /** A last round with this many mistakes and hints together asks for another one. */
    REPEAT_FROM: 3,
    /** The longest round the database keeps (s). */
    SECONDS_MAX: 7200,
  },

  /** The little "tok" of a placed block (Web Audio, no file). */
  sound: { GAIN: 0.05, PLACE_HZ: 190, TAKE_HZ: 260, REFUSE_HZ: 110, SECONDS: 0.07, DONE_HZ: [392, 523, 659], DONE_STEP: 0.1 },

  /** A draft is written this long after the last change (ms). */
  DRAFT_DELAY: 400,
} as const;

/**
 * The Rumus book as it opens: the sheet lifts off the shelf, lands, breaks
 * into pixels and grows into a crafting table; its light holds the formulas
 * (the collection) or the board (crafting). World units are arbitrary; times
 * are seconds.
 */
export const TABLE_CONFIG = {
  /** The closed book it arrives as (the same as the other two). */
  book: { HEIGHT: 2.1, THICKNESS: 0.26, ASPECT: 1.9 },
  /** The table it becomes: a block of SIDE × TALL × SIDE, resting at REST. */
  table: {
    SIDE: 2.15,
    TALL: 1.6,
    REST: [0, -1.4, 0.8] as const,
    REST_SCALE: 0.8,
    /** Turned a little while the collection shows, straight while crafting. */
    YAW: 0.5,
    /** It grows in this many steps, like stacked blocks. */
    STEPS: 9,
  },
  /** Its top, in texture pixels: the wooden frame around the cells, one cell (its dark rim included). */
  top: { FRAME: 4, CELL: 10, /** Pixels across a side face. */ SIDE_PX: 32 },
  /** The collection: glass sheets on a curved wall. */
  sheets: {
    CENTER: [0, 2.05, -1.1] as const,
    WIDTH: 1.95,
    HEIGHT: 1.16,
    /** Layout size of a sheet (px); the scene lays it onto its place. */
    PX: [300, 178] as const,
    STEP: 2.24,
    ROW_STEP: 1.44,
    RADIUS: 7.5,
    TILT: -0.08,
    ROWS: 2,
    COLUMNS: 4,
    /** How far past the edge (columns) a sheet has faded away. */
    FADE: 0.7,
    /** A picked sheet comes this much closer. */
    LIFT: 0.35,
    /** Sheets float up and down by this much. */
    BOB: 0.025,
    /** A new formula flies in from the board in this long. */
    ARRIVE: 0.9,
    /** Pointer travel (px) that turns the wall by one column. */
    DRAG: 210,
  },
  camera: {
    FOV: 34,
    BOOK: { position: [0, 4.4, 7.6] as const, target: [0, -0.2, 0.6] as const },
    OVERVIEW: { position: [0, 2.8, 12.4] as const, target: [0, 0.78, -0.3] as const },
    /** Phones: what the book's head covers (a share of the screen), times this, moves the camera back. */
    HEAD_BACK: 0.7,
    /** Crafting: looking down at the table's top by this angle (radians from level). */
    PITCH: 0.92,
    LEAN: 0.3,
    /** Collection ↔ crafting. */
    TURN: 0.95,
  },
  /** The opening, in seconds from the click. Any input jumps to its end. */
  open: {
    LIFT: 0.8,
    COVER: 0.5,
    MORPH_AT: 0.65,
    MORPH_TIME: 1.15,
    BEAM_AT: 1.7,
    BEAM_TIME: 0.6,
    CONTENT_AT: 1.85,
    CONTENT_TIME: 1.0,
    CAMERA_AT: 1.0,
    CAMERA_TIME: 2.0,
    UI_AT: 2.3,
    END: 3.2,
    /** Coming back from a page, or by a link: start here, already a table. */
    RESUME_AT: 1.8,
    RESUME_COVER: 0.35,
  },
  close: { CONTENT_TIME: 0.35, MORPH_AT: 0.2, MORPH_TIME: 0.6, FLY_AT: 0.7, FLY_TIME: 0.7, CLEAR_AT: 0.95, END: 1.45 },
  holo: { BEAM: 0.2, SPARKS: 48, /** How long the sparks celebrate a finished round (s). */ CHEER: 1.6 },
  ui: { PANEL: 400, LEFT: 240, WIDE: 960, /** The page's widest content (90rem). */ PAGE: 1440 },
} as const;
