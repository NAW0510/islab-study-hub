"use client";

import { memo, useMemo, type KeyboardEvent, type RefObject } from "react";
import { Search, X } from "lucide-react";
import { blockById, blocksIn, searchBlocks, TABS, type Block, type TabId } from "@/lib/study/formulas/catalog";
import { FORMULA_CONFIG } from "@/lib/study/formulas/config";
import type { Source } from "@/lib/study/formulas/bench";
import { BlockFace } from "./blocks";
import type { Carrying } from "./use-carry";

const { HOTBAR, SEARCH_MAX } = FORMULA_CONFIG.craft;

/**
 * Every block there is, in tabs, with a search over all of them, and the
 * hotbar of what was used last. The whole panel is also the bin for blocks
 * brought back from the board or the grid.
 */
export function Inventory({
  tab,
  query,
  hotbar,
  carrying,
  searchRef,
  onTab,
  onQuery,
  onQuick,
}: {
  tab: TabId;
  query: string;
  hotbar: readonly string[];
  carrying: Carrying;
  searchRef: RefObject<HTMLInputElement | null>;
  onTab: (tab: TabId) => void;
  onQuery: (q: string) => void;
  onQuick: (id: string) => void;
}) {
  const searching = query.trim() !== "";
  const shown = useMemo(() => (query.trim() ? searchBlocks(query, SEARCH_MAX) : blocksIn(tab)), [query, tab]);
  const { carry, over } = carrying;
  const returning = carry !== null && carry.source.from !== "inventaris";
  const used = hotbar.map(blockById).filter((b): b is Block => b !== undefined);

  const tabKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = TABS[(i + step + TABS.length) % TABS.length];
    onTab(next.id);
    e.currentTarget.parentElement?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
  };

  return (
    <section className="craft-inventory" aria-label="Inventaris simbol" data-drop="buang" data-over={(returning && over?.to === "buang") || undefined}>
      <div className="craft-search">
        <Search className="craft-search-icon" aria-hidden="true" />
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && shown[0] && searching) {
              e.preventDefault();
              onQuick(shown[0].id);
            }
          }}
          placeholder="Cari: akar, sigma, rata-rata, \int …"
          aria-label="Cari simbol"
          autoComplete="off"
          spellCheck={false}
        />
        {searching && (
          <button type="button" className="craft-search-clear" aria-label="Hapus pencarian" onClick={() => onQuery("")}>
            <X className="size-4" />
          </button>
        )}
      </div>

      <div className="craft-recent">
        <p className="craft-small" id="craft-recent">
          Terakhir dipakai
        </p>
        <div className="craft-hotbar" role="group" aria-labelledby="craft-recent">
          {Array.from({ length: HOTBAR }, (_, i) =>
            used[i] ? <BlockSlot key={used[i].id} block={used[i]} press={carrying.press} lift={carrying.lift} away={isAway(carrying, used[i].id)} /> : <span key={`kosong-${i}`} className="craft-slot" aria-hidden="true" />,
          )}
        </div>
      </div>

      <div className="craft-tabs" role="tablist" aria-label="Kelompok simbol">
        {TABS.map((t, i) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            data-tab={t.id}
            aria-selected={!searching && t.id === tab}
            tabIndex={t.id === tab ? 0 : -1}
            onClick={() => onTab(t.id)}
            onKeyDown={(e) => tabKey(e, i)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="craft-shelf" role="tabpanel" aria-label={searching ? "Hasil pencarian" : TABS.find((t) => t.id === tab)?.label}>
        {shown.length === 0 ? (
          <p className="craft-small craft-none">
            Tidak ada simbol untuk “{query.trim()}”. Coba nama lain, bahasa Inggris, atau nama LaTeX-nya.
          </p>
        ) : (
          <div className="craft-slots">
            {shown.map((b) => (
              <BlockSlot key={b.id} block={b} press={carrying.press} lift={carrying.lift} away={isAway(carrying, b.id)} />
            ))}
          </div>
        )}
      </div>

      {returning && <p className="craft-bin">{carry?.source.from === "hasil" ? "Lepas di sini untuk membatalkan rakitan" : "Lepas di sini untuk membuang"}</p>}
    </section>
  );
}

const isAway = (c: Carrying, id: string) => c.carry?.source.from === "inventaris" && c.carry.source.id === id;

const BlockSlot = memo(function BlockSlot({ block, press, lift, away }: { block: Block; press: Carrying["press"]; lift: Carrying["lift"]; away: boolean }) {
  const source: Source = { from: "inventaris", id: block.id };
  return (
    <button
      type="button"
      className="craft-slot"
      data-source={JSON.stringify(source)}
      data-away={away || undefined}
      title={block.label}
      aria-label={block.label}
      onPointerDown={press(source, { scrolls: true })}
      onClick={(e) => e.detail === 0 && lift(source, e.currentTarget.getBoundingClientRect())}
    >
      <BlockFace row={block.make} />
    </button>
  );
});
