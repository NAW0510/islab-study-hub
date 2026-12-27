"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Copy, Hammer, Pencil, Search, Trash2, X } from "lucide-react";
import { deleteFormula, restoreFormula } from "@/lib/actions/formulas";
import { callAction } from "@/lib/call-action";
import { weekNumberFor } from "@/lib/report-template";
import type { StudyFormula, VocabDomain } from "@/lib/types";
import { useUrlFilters } from "@/lib/use-url-filters";
import { normalizeSearch, todayISO } from "@/lib/utils";
import { domainIndex } from "@/lib/vocab/format";
import { ListItemMotion, ViewSwap } from "../../motion";
import { NavSlot } from "../../shell/nav-slot";
import { SlideGroup } from "../../slide-group";
import { useToast } from "../../toast";
import { EmptyState, PageHeader } from "../../ui";
import { DomainChip } from "../../vocab/domain-chip";

const loadWorkbench = () => import("./workbench");
/** The crafting table, its symbols and KaTeX arrive when it opens (or when the pointer nears its button). */
const Workbench = dynamic(loadWorkbench, { ssr: false });

/** The filter's value for formulas without a field. */
const NO_FIELD = "tanpa";

type Filters = { bidang?: string; q?: string };
type TermRef = { id: string; term: string; domains: string[] };

/** Opens or closes something in the address, so Back closes it. */
function go(patch: Record<string, string | null>, how: "push" | "replace") {
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(patch)) {
    if (v) url.searchParams.set(k, v);
    else url.searchParams.delete(k);
  }
  if (how === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

/**
 * Ruang Studi › Rumus: every formula, by field. "Rakit rumus" opens the
 * crafting table over the page (`?rakit=baru`, `?rakit=<id>` to change one);
 * a formula opens in a dialog (`?rumus=<id>`).
 */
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
  const router = useRouter();
  const toast = useToast();
  const params = useSearchParams();
  const { filters: f, update } = useUrlFilters(initial);
  const [, startTransition] = useTransition();
  const searchRef = useRef<HTMLInputElement>(null);
  /** The address entry that opened the table is ours, so closing it can go back instead of leaving a dead entry. */
  const pushed = useRef(false);
  const index = useMemo(() => domainIndex(domains), [domains]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of formulas) m.set(x.domain_id ?? NO_FIELD, (m.get(x.domain_id ?? NO_FIELD) ?? 0) + 1);
    return m;
  }, [formulas]);

  const crafting = params.get("rakit");
  const changing = crafting && crafting !== "baru" ? formulas.find((x) => x.id === crafting) : undefined;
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

  const openTable = (id: string) => {
    pushed.current = true;
    go({ rakit: id, rumus: null }, "push");
  };
  const closeTable = () => {
    if (pushed.current) {
      pushed.current = false;
      window.history.back();
    } else go({ rakit: null }, "replace");
  };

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

  const remove = (x: StudyFormula) => {
    go({ rumus: null }, "replace");
    startTransition(async () => {
      const result = await callAction(() => deleteFormula(x.id));
      if (result?.error) return toast({ message: result.error });
      router.refresh();
      toast({
        message: `“${x.name}” dihapus.`,
        actionLabel: "Urungkan",
        onAction: () =>
          void callAction(() => restoreFormula(x.id)).then((r) => {
            if (r?.error) toast({ message: r.error });
            router.refresh();
          }),
      });
    });
  };
  const copy = (x: StudyFormula) =>
    void navigator.clipboard.writeText(x.latex).then(
      () => toast({ message: "LaTeX disalin." }),
      () => toast({ message: "Peramban menolak akses papan klip." }),
    );

  const craftButton = (
    <button type="button" className="btn btn-primary" onClick={() => openTable("baru")} onPointerEnter={() => void loadWorkbench()} onFocus={() => void loadWorkbench()}>
      <Hammer className="size-4" aria-hidden="true" /> Rakit rumus
    </button>
  );

  return (
    <>
      <PageHeader title="Rumus" description={`${formulas.length} rumus · ${fields.length} bidang · ${newThisWeek} baru minggu ini`} actions={craftButton} />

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
                      <button type="button" className="text-left hover:text-accent" onClick={() => go({ rumus: x.id }, "push")}>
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
                      <button type="button" className="icon-btn size-9" aria-label={`Ubah ${x.name}`} title="Ubah" onPointerEnter={() => void loadWorkbench()} onClick={() => openTable(x.id)}>
                        <Pencil className="size-4" />
                      </button>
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

      {opened && !crafting && (
        <FormulaDialog
          key={opened.id}
          formula={opened}
          html={html}
          domain={opened.domain_id ? (index.get(opened.domain_id) ?? null) : null}
          terms={opened.domain_id ? terms.filter((t) => t.domains.includes(opened.domain_id as string)) : []}
          onClose={() => go({ rumus: null }, "replace")}
          onCopy={() => copy(opened)}
          onEdit={() => openTable(opened.id)}
          onRemove={() => remove(opened)}
        />
      )}

      {crafting && (crafting === "baru" || changing) && (
        <Workbench
          key={crafting}
          formula={changing}
          domains={domains}
          onClose={closeTable}
          onSaved={(saved) => {
            closeTable();
            toast({ message: changing ? `“${saved.name}” diperbarui.` : `“${saved.name}” masuk ke buku Rumus.` });
            router.refresh();
          }}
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
  onEdit,
  onRemove,
}: {
  formula: StudyFormula;
  html: Record<string, string>;
  domain: VocabDomain | null;
  /** Istilah Teknis of the same field. */
  terms: TermRef[];
  onClose: () => void;
  onCopy: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const symbols = x.symbols.filter((s) => s.meaning.trim());
  const [all, setAll] = useState(false);
  const TERMS = 8;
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
      <div className="formula-sheet formula-sheet-lg" tabIndex={0} role="group" aria-label={`Rumus ${x.name}`} dangerouslySetInnerHTML={{ __html: html[x.latex] ?? "" }} />
      {x.meaning.trim() && <p className="mt-4 whitespace-pre-wrap text-[0.9375rem] text-text-2">{x.meaning}</p>}
      {symbols.length > 0 && (
        <dl className="mt-5 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2 border-t border-border pt-4">
          {symbols.map((s) => (
            <div key={s.tex} className="contents">
              <dt className="text-right" dangerouslySetInnerHTML={{ __html: html[s.tex] ?? "" }} />
              <dd className="text-[0.9375rem] text-text-2">{s.meaning}</dd>
            </div>
          ))}
        </dl>
      )}
      {terms.length > 0 && (
        <div className="mt-5 border-t border-border pt-4">
          <h3 className="label">Istilah di bidang ini</h3>
          <div className="flex flex-wrap gap-1.5">
            {(all ? terms : terms.slice(0, TERMS)).map((t) => (
              <Link key={t.id} href={`/studi/istilah?term=${t.id}`} className="chip bg-surface-2 text-text-2 hover:text-accent">
                {t.term}
              </Link>
            ))}
            {!all && terms.length > TERMS && (
              <button type="button" className="chip bg-surface-2 text-accent" onClick={() => setAll(true)}>
                {terms.length - TERMS} lagi
              </button>
            )}
          </div>
        </div>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" className="btn" onClick={onRemove}>
          <Trash2 className="size-4" aria-hidden="true" /> Hapus
        </button>
        <button type="button" className="btn" onClick={onCopy}>
          <Copy className="size-4" aria-hidden="true" /> Salin LaTeX
        </button>
        <button type="button" className="btn btn-primary" onClick={onEdit}>
          <Pencil className="size-4" aria-hidden="true" /> Ubah
        </button>
      </div>
    </dialog>
  );
}
