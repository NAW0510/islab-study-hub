/**
 * The Rumus book's late loads: its UI (formulas-book.tsx, with KaTeX), its
 * scene (table-scene.ts, with three.js), the crafting UI (workbench.tsx,
 * with every symbol) and "Susun ulang" (rebuild.tsx). Heading for the book or
 * idling on the shelf starts the first two, being in the book the others. Loaded by hand rather than through
 * next/dynamic: a Suspense boundary holds new content back for about 300 ms
 * after its fallback. Failures reset.
 */
let engine: Promise<typeof import("./table-scene")> | null = null;
let ui: Promise<typeof import("./formulas-book")> | null = null;
let bench: Promise<typeof import("./workbench")> | null = null;
let game: Promise<typeof import("./rebuild")> | null = null;

export function loadTable(): Promise<typeof import("./table-scene")> {
  engine ??= import("./table-scene").catch((error) => {
    engine = null;
    throw error;
  });
  return engine;
}

export function loadFormulasUi(): Promise<typeof import("./formulas-book")> {
  ui ??= import("./formulas-book").catch((error) => {
    ui = null;
    throw error;
  });
  return ui;
}

export function loadWorkbench(): Promise<typeof import("./workbench")> {
  bench ??= import("./workbench").catch((error) => {
    bench = null;
    throw error;
  });
  return bench;
}

export function loadRebuild(): Promise<typeof import("./rebuild")> {
  game ??= import("./rebuild").catch((error) => {
    game = null;
    throw error;
  });
  return game;
}

/** Warm the book, unless the visitor asked to save data; the scene is skipped under reduced motion. */
export function preloadFormulas() {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (connection?.saveData) return;
  void loadFormulasUi().catch(() => undefined);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  void loadTable().catch(() => undefined);
}
