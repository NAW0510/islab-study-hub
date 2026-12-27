"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
import { Copy, Hammer, Pencil, Puzzle, Search, Trash2, X } from "lucide-react";
import { weekNumberFor } from "@/lib/report-template";
import type { StudyFormula, VocabDomain } from "@/lib/types";
import { useUrlFilters } from "@/lib/use-url-filters";
import { normalizeSearch, todayISO } from "@/lib/utils";
import { domainIndex } from "@/lib/vocab/format";
import { ListItemMotion, ViewSwap } from "../../motion";
import { NavSlot } from "../../shell/nav-slot";
import { SlideGroup } from "../../slide-group";
import { EmptyState, PageHeader } from "../../ui";
import { DomainChip } from "../../vocab/domain-chip";
import { preloadLibraryWorld } from "../../vocab/library/world-preload";
import { FormulaButtons, FormulaDetail, useFormulaActions, type TermRef } from "./formula-detail";

/** The filter's value for formulas without a field. */
const NO_FIELD = "tanpa";

type Filters = { bidang?: string; q?: string };

/** The crafting table stands in the book: making or changing a formula goes there, and so does "Susun ulang". */
const tableHref = (id: string) => `/studi?buku=rumus&rakit=${id}`;
const GAME_HREF = "/studi?buku=rumus&main=mulai";
const toTable = { onPointerEnter: preloadLibraryWorld, onFocus: preloadLibraryWorld };

/** Opens or closes a formula in the address, so Back closes it. */
function show(id: string | null) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set("rumus", id);
  else url.searchParams.delete("rumus");
  if (id) window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

/** Ruang Studi › Rumus: every formula, by field; one opens in a dialog (`?rumus=<id>`). */
export function FormulaBrowser({
  formulas,
  html,
  domains,
  terms,
  programStart,
  missing,
  initial,
}: {
  formulas: StudyFormula[];
  /** Typeset HTML by LaTeX: every formula and every symbol with a meaning. */
  html: Record<string, string>;
  domains: VocabDomain[];
  terms: TermRef[];
  programStart: string;
  missing: boolean;
  initial: Filters;
}) {
  const params = useSearchParams();
  const { filters: f, update } = useUrlFilters(initial);
  const searchRef = useRef<HTMLInputElement>(null);
  const { remove, copy } = useFormulaActions(() => show(null));
  const index = useMemo(() => domainIndex(domains), [domains]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of formulas) m.set(x.domain_id ?? NO_FIELD, (m.get(x.domain_id ?? NO_FIELD) ?? 0) + 1);
    return m;
  }, [formulas]);

  const opened = formulas.find((x) => x.id === params.get("rumus"));

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) && !target.isContentEditable && !target.closest("[role='dialog'], dialog")) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (missing) {
    return (
      <>
        <PageHeader title="Rumus" description="Rumus yang kamu rakit sendiri." />
        <EmptyState
          title="Tabel Rumus belum ada di database ini"
          description="Migrasi study_formulas belum diterapkan di database yang dipakai aplikasi. Setelah diterapkan, halaman ini langsung bisa dipakai."
        />
      </>
    );
  }

  const fields = domains.filter((d) => counts.has(d.id));
  const active = f.bidang === NO_FIELD || (f.bidang && index.has(f.bidang)) ? f.bidang : undefined;
  const thisWeek = weekNumberFor(programStart, todayISO());
  const newThisWeek = formulas.filter((x) => weekNumberFor(programStart, x.learned_on) === thisWeek).length;
  const words = normalizeSearch(f.q ?? "").split(/\s+/).filter(Boolean);
  const shown = formulas.filter((x) => {
    if (active && (x.domain_id ?? NO_FIELD) !== active) return false;
    if (words.length === 0) return true;
    const hay = normalizeSearch(`${x.name} ${x.meaning} ${x.latex} ${x.symbols.map((s) => s.meaning).join(" ")} ${x.domain_id ? (index.get(x.domain_id)?.name ?? "") : ""}`);
    return words.every((w) => hay.includes(w));
  });

  const craftButton = (
    <Link href={tableHref("baru")} className="btn btn-primary" {...toTable}>
      <Hammer className="size-4" aria-hidden="true" /> Rakit rumus
    </Link>
  );

  return (
    <>
      <PageHeader
        title="Rumus"
        description={`${formulas.length} rumus · ${fields.length} bidang · ${newThisWeek} baru minggu ini`}
        actions={
          <>
            {formulas.length > 0 && (
              <Link href={GAME_HREF} className="btn btn-secondary" {...toTable}>
                <Puzzle className="size-4" aria-hidden="true" /> Susun ulang
              </Link>
            )}
            {craftButton}
          </>
        }
      />

      <NavSlot>
        <div role="group" aria-label="Pilih bidang">
          <SlideGroup className="segmented segmented-sm">
            <button type="button" className="segmented-item" aria-pressed={!active} onClick={() => update({ bidang: undefined })}>
              Semua <span className="opacity-60 tabular-nums">{formulas.length}</span>
            </button>
            {fields.map((d) => (
              <button key={d.id} type="button" className="segmented-item" aria-pressed={active === d.id} onClick={() => update({ bidang: d.id })}>
                {d.name} <span className="opacity-60 tabular-nums">{counts.get(d.id)}</span>
              </button>
            ))}
            {counts.has(NO_FIELD) && fields.length > 0 && (
              <button type="button" className="segmented-item" aria-pressed={active === NO_FIELD} onClick={() => update({ bidang: NO_FIELD })}>
                Tanpa bidang <span className="opacity-60 tabular-nums">{counts.get(NO_FIELD)}</span>
              </button>
            )}
          </SlideGroup>
        </div>
      </NavSlot>

      {formulas.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2" role="search">
          <div className="relative min-w-52 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              ref={searchRef}
              type="search"
              value={f.q ?? ""}
              onChange={(e) => update({ q: e.target.value || undefined })}
              placeholder="Cari nama, penjelasan, arti simbol…  ( / )"
              className="input pl-9"
              aria-label="Cari rumus"
            />
          </div>
          {(f.q || active) && (
            <button type="button" onClick={() => update({ q: undefined, bidang: undefined })} className="inline-flex min-h-11 items-center gap-1 text-sm text-accent hover:text-accent-hover">
              <X className="size-3.5" aria-hidden="true" /> Hapus filter
            </button>
          )}
        </div>
      )}

      {shown.length === 0 ? (
        <EmptyState
          shapes={[
            ["plus", "yellow"],
            ["square", "blue"],
            ["x", "red"],
          ]}
          title={formulas.length === 0 ? "Belum ada rumus" : "Tidak ada rumus yang cocok"}
          description={formulas.length === 0 ? "Rakit rumus pertamamu di meja rakit: seret simbolnya, tentukan pangkatnya, lalu simpan." : "Coba kata kunci lain atau pilih bidang lain."}
          action={formulas.length === 0 ? craftButton : undefined}
        />
      ) : (
        <ViewSwap key={active ?? "semua"}>
          <ul className="grid gap-3.5 md:grid-cols-2" aria-label="Rumus">
            {shown.map((x) => (
              <ListItemMotion key={x.id} glide={false}>
                <li className="card flex flex-col p-5">
                  <div className="flex items-start gap-3">
                    <h2 className="min-w-0 flex-1 font-display text-[1.0625rem] leading-snug font-semibold tracking-tight break-words">
                      <button type="button" className="text-left hover:text-accent" onClick={() => show(x.id)}>
                        {x.name}
                      </button>
                    </h2>
                    <span className="shrink-0 font-display text-xs text-muted tabular-nums" title={`Dipelajari ${x.learned_on}`}>
                      W{weekNumberFor(programStart, x.learned_on)}
                    </span>
                  </div>
                  {/* Wide formulas scroll inside their card; focusable so the keyboard can scroll them too. */}
                  <div className="formula-sheet my-3" tabIndex={0} role="group" aria-label={`Rumus ${x.name}`} dangerouslySetInnerHTML={{ __html: html[x.latex] ?? "" }} />
                  {x.meaning.trim() && <p className="line-clamp-2 text-[0.9375rem] text-text-2">{x.meaning}</p>}
                  <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-4">
                    {!active && x.domain_id && index.has(x.domain_id) && <DomainChip domain={index.get(x.domain_id) ?? null} />}
                    <span className="ml-auto flex gap-1">
                      <button type="button" className="icon-btn size-9" aria-label={`Salin LaTeX ${x.name}`} title="Salin LaTeX" onClick={() => copy(x)}>
                        <Copy className="size-4" />
                      </button>
                      <Link href={tableHref(x.id)} className="icon-btn size-9" aria-label={`Ubah ${x.name}`} title="Ubah" {...toTable}>
                        <Pencil className="size-4" />
                      </Link>
                      <button type="button" className="icon-btn size-9" aria-label={`Hapus ${x.name}`} title="Hapus" onClick={() => remove(x)}>
                        <Trash2 className="size-4" />
                      </button>
                    </span>
                  </div>
                </li>
              </ListItemMotion>
            ))}
          </ul>
        </ViewSwap>
      )}

      {opened && (
        <FormulaDialog
          key={opened.id}
          formula={opened}
          html={html}
          domain={opened.domain_id ? (index.get(opened.domain_id) ?? null) : null}
          terms={opened.domain_id ? terms.filter((t) => t.domains.includes(opened.domain_id as string)) : []}
          onClose={() => show(null)}
          onCopy={() => copy(opened)}
          onRemove={() => remove(opened)}
        />
      )}
    </>
  );
}

function FormulaDialog({
  formula: x,
  html,
  domain,
  terms,
  onClose,
  onCopy,
  onRemove,
}: {
  formula: StudyFormula;
  html: Record<string, string>;
  domain: VocabDomain | null;
  terms: TermRef[];
  onClose: () => void;
  onCopy: () => void;
  onRemove: () => void;
}) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} className="dialog w-[min(44rem,calc(100vw-2rem))]" aria-label={x.name} onClose={() => !ref.current?.open && onClose()} onClick={(e) => e.target === e.currentTarget && ref.current?.close()}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold tracking-tight break-words">{x.name}</h2>
          {domain && (
            <div className="mt-2">
              <DomainChip domain={domain} />
            </div>
          )}
        </div>
        <button type="button" className="icon-btn -mt-1 -mr-2 size-9" aria-label="Tutup" onClick={() => ref.current?.close()}>
          <X className="size-4" />
        </button>
      </div>
      <FormulaDetail formula={x} terms={terms} html={(latex) => html[latex] ?? ""} />
      <FormulaButtons onEdit={() => router.push(tableHref(x.id))} onNearEdit={preloadLibraryWorld} onCopy={onCopy} onRemove={onRemove} />
    </dialog>
  );
}
