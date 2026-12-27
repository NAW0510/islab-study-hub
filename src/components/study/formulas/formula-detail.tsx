"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Copy, Pencil, Puzzle, Trash2 } from "lucide-react";
import { deleteFormula, restoreFormula } from "@/lib/actions/formulas";
import { callAction } from "@/lib/call-action";
import type { PlayRecord } from "@/lib/study/formulas/plays";
import type { FormulaSymbol, StudyFormula } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { useToast } from "../../toast";

/** An Istilah Teknis, with every domain it belongs to. */
export type TermRef = { id: string; term: string; domains: string[] };

const TERMS = 8;

/** Delete (with "Urungkan") and copy, the same from the list and from the book. */
export function useFormulaActions(onRemoved?: (id: string) => void) {
  const router = useRouter();
  const toast = useToast();
  const [, startTransition] = useTransition();
  const remove = (x: StudyFormula) => {
    onRemoved?.(x.id);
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
  return { remove, copy };
}

/** What a formula says: itself, large, what it is for, its symbols, and the terms of its field. */
export function FormulaDetail({
  formula: x,
  terms,
  html,
  children,
}: {
  formula: StudyFormula;
  /** Istilah Teknis of the same field. */
  terms: TermRef[];
  /** Typeset HTML of the formula (`display`) or of one of its symbols. */
  html: (latex: string, display: boolean) => string;
  /** Between what it says and the terms of its field. */
  children?: ReactNode;
}) {
  const [all, setAll] = useState(false);
  return (
    <>
      <div className="formula-sheet formula-sheet-lg" tabIndex={0} role="group" aria-label={`Rumus ${x.name}`} dangerouslySetInnerHTML={{ __html: html(x.latex, true) }} />
      {x.meaning.trim() && <p className="mt-4 whitespace-pre-wrap text-[0.9375rem] text-text-2">{x.meaning}</p>}
      <SymbolList symbols={x.symbols} html={html} />
      {children}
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
    </>
  );
}

/** What its symbols stand for, those with a meaning. */
export function SymbolList({ symbols, html }: { symbols: readonly FormulaSymbol[]; html: (latex: string, display: boolean) => string }) {
  const shown = symbols.filter((s) => s.meaning.trim());
  if (shown.length === 0) return null;
  return (
    <dl className="mt-5 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2 border-t border-border pt-4">
      {shown.map((s) => (
        <div key={s.tex} className="contents">
          <dt className="text-right" dangerouslySetInnerHTML={{ __html: html(s.tex, false) }} />
          <dd className="text-[0.9375rem] text-text-2">{s.meaning}</dd>
        </div>
      ))}
    </dl>
  );
}

/** How "Susun ulang" went with this formula, and the way into it. */
export function PlayLine({ record, onPlay, onNear }: { record: PlayRecord | undefined; onPlay: () => void; onNear?: () => void }) {
  const last = record?.last;
  const slips = last ? last.mistakes + last.hints : 0;
  return (
    <div className="mt-5 flex items-center justify-between gap-3 border-t border-border pt-4">
      <p className="min-w-0 text-sm text-text-2">
        {last ? (
          <>
            {record.repeat && <span className="font-semibold text-text">Perlu diulang. </span>}
            {record.rounds} ronde, terakhir {formatDate(last.played_at, { withYear: false })}: {last.solved ? (slips === 0 ? "tanpa salah" : `${last.mistakes} salah, ${last.hints} petunjuk`) : "menyerah"}
          </>
        ) : (
          "Belum pernah disusun ulang."
        )}
      </p>
      <button type="button" className="btn btn-secondary btn-sm shrink-0" onClick={onPlay} onPointerEnter={onNear} onFocus={onNear}>
        <Puzzle className="size-4" aria-hidden="true" /> Susun ulang
      </button>
    </div>
  );
}

export function FormulaButtons({ onEdit, onCopy, onRemove, onNearEdit }: { onEdit: () => void; onCopy: () => void; onRemove: () => void; onNearEdit?: () => void }) {
  return (
    // From the left: the Pomodoro button floats over a panel's right corner.
    <div className="mt-6 flex flex-wrap items-center gap-2">
      <button type="button" className="btn btn-primary" onClick={onEdit} onPointerEnter={onNearEdit}>
        <Pencil className="size-4" aria-hidden="true" /> Ubah
      </button>
      <button type="button" className="btn" onClick={onCopy}>
        <Copy className="size-4" aria-hidden="true" /> Salin LaTeX
      </button>
      <button type="button" className="icon-btn size-10" aria-label="Hapus rumus" title="Hapus" onClick={onRemove}>
        <Trash2 className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
