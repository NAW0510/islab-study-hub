"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Layers } from "lucide-react";
import { promoteTermToDomain, undoPromote, type PromoteResult } from "@/lib/actions/vocab";
import { callAction } from "@/lib/call-action";
import type { VocabDomain, VocabTerm } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useDismissedBroad } from "@/lib/vocab/broad-dismissed";
import { broadSuggestion, mentionCounts, nextDomainColor, type BroadSuggestion } from "@/lib/vocab/broad-term";
import { ActionForm, SubmitButton } from "../action-form";
import { useToast } from "../toast";
import { DomainFields } from "./domain-fields";

/**
 * "Lebih cocok jadi domain?": a term too broad to be a term ("Biologi") is
 * offered as a domain, with the reasons (lib/vocab/broad-term.ts). Taking it
 * opens "Jadikan domain" (name, description, colour and parent, filled in
 * from the term); "Tetap istilah" hides the suggestion for good.
 */

type Promoted = Extract<PromoteResult, { domainId: string }>;
type TermRef = Pick<VocabTerm, "id" | "term">;
export type OnPromoted = (term: TermRef, result: Promoted, parentName: string | null) => void;
/** What a suggestion is read from. */
export type BroadTerm = Pick<VocabTerm, "id" | "term" | "aliases" | "definition" | "domain_source" | "domain_scores">;

/** The suggestions for these terms, minus the ones you kept as terms. */
export function useBroadSuggestions(terms: readonly BroadTerm[], domains: readonly VocabDomain[]) {
  const [dismissed, dismiss] = useDismissedBroad();
  const all = useMemo(() => {
    const mentions = mentionCounts(terms);
    const found = new Map<string, BroadSuggestion>();
    for (const term of terms) {
      const suggestion = broadSuggestion(term, domains, mentions.get(term.id) ?? 0);
      if (suggestion) found.set(term.id, suggestion);
    }
    return found;
  }, [terms, domains]);
  const visible = useMemo(() => new Map([...all].filter(([id]) => !dismissed.has(id))), [all, dismissed]);
  return [visible, dismiss] as const;
}

/** What to say once a term became a domain, with "Urungkan". */
export function usePromotedToast(refresh: () => void): OnPromoted {
  const toast = useToast();
  return useCallback(
    (term, result, parentName) => {
      const where = parentName ? `cabang ${parentName}` : "domain utama";
      const after =
        result.embed === "failed"
          ? " Klasifikasi ulang gagal; jalankan lagi dari Kelola domain."
          : result.moved > 0
            ? ` ${result.moved} istilah kini masuk ke sana.`
            : "";
      toast({
        message: `“${term.term}” sekarang ${where}.${after}`,
        actionLabel: "Urungkan",
        onAction: () => {
          void callAction(() => undoPromote(term.id, result.domainId)).then((r) => {
            toast({ message: r?.error ?? `“${term.term}” kembali jadi istilah.` });
            refresh();
          });
        },
      });
      refresh();
    },
    [toast, refresh],
  );
}

export function BroadNotice({
  term,
  suggestion,
  domainList,
  onDismiss,
  onPromoted,
  className,
  variant = "drawer",
}: {
  term: TermRef;
  suggestion: BroadSuggestion;
  domainList: VocabDomain[];
  onDismiss: (id: string) => void;
  onPromoted: OnPromoted;
  className?: string;
  /** "drawer": inside the term's detail; "list": one of many, titled by the term. */
  variant?: "drawer" | "list";
}) {
  const [open, setOpen] = useState(false);
  const parent = suggestion.parentId ? domainList.find((d) => d.id === suggestion.parentId) : null;

  return (
    <section className={cn("rounded-card border border-dashed border-border-strong p-3.5", className)} aria-labelledby={`luas-${term.id}`}>
      {variant === "list" ? (
        <h3 id={`luas-${term.id}`} className="font-display text-base font-semibold tracking-tight break-words">
          {term.term}
        </h3>
      ) : (
        <h3 id={`luas-${term.id}`} className="eyebrow mb-1.5 flex items-center gap-1.5 text-text">
          <Layers className="size-3.5" aria-hidden="true" /> Lebih cocok jadi domain?
        </h3>
      )}
      <p className={cn("text-sm", variant === "list" && "mt-0.5 text-muted")}>
        {variant === "drawer" && <>“{term.term}” tampak seperti bidang ilmu, bukan istilah. </>}
        Sarannya:{" "}
        {parent ? (
          <>
            cabang dari <span className="font-semibold">{parent.name}</span>.
          </>
        ) : (
          <span className="font-semibold">domain utama.</span>
        )}
      </p>
      <ul className="mt-1.5 space-y-0.5 text-xs text-muted">
        {suggestion.reasons.map((r) => (
          <li key={r.kind}>· {r.text}</li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>
          Jadikan domain
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onDismiss(term.id)}>
          Tetap istilah
        </button>
      </div>
      {open && (
        <PromoteDialog
          term={term}
          suggestion={suggestion}
          domainList={domainList}
          onClose={() => setOpen(false)}
          onPromoted={(result, parentName) => onPromoted(term, result, parentName)}
        />
      )}
    </section>
  );
}

/** "Jadikan domain": the new domain's fields, filled in from the term, to check before it is made. */
export function PromoteDialog({
  term,
  suggestion,
  domainList,
  onClose,
  onPromoted,
}: {
  term: TermRef;
  suggestion: BroadSuggestion;
  domainList: VocabDomain[];
  onClose: () => void;
  onPromoted: (result: Promoted, parentName: string | null) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const done = useRef<{ result: Promoted; parentName: string | null } | null>(null);
  const fields = domainList.filter((d) => !d.parent_id);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={`Jadikan ${term.term} domain`}
      className="dialog w-[min(32rem,calc(100vw-2rem))]"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <ActionForm
        action={async (formData) => {
          const result = await promoteTermToDomain(term.id, formData);
          if ("error" in result) return result;
          const parentId = String(formData.get("parent_id") ?? "");
          done.current = { result, parentName: fields.find((f) => f.id === parentId)?.name ?? null };
        }}
        onSuccess={() => {
          const promoted = done.current;
          ref.current?.close();
          if (promoted) onPromoted(promoted.result, promoted.parentName);
        }}
      >
        <h2 className="font-display text-lg font-semibold tracking-tight">Jadikan “{term.term}” domain</h2>
        <p className="mt-1 text-sm text-muted">
          Istilah ini dihapus (bisa diurungkan). Lalu istilah yang domainnya belum kamu tetapkan dikelompokkan ulang, kini dengan domain ini sebagai
          pilihan.
        </p>
        <DomainFields
          idPrefix={`luas-${term.id}`}
          defaults={{ name: suggestion.name, description: suggestion.description, color: nextDomainColor(domainList), parent_id: suggestion.parentId }}
          parents={fields}
          topLabel="— Domain utama (tanpa induk) —"
        />
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => ref.current?.close()}>
            Batal
          </button>
          <SubmitButton>Jadikan domain</SubmitButton>
        </div>
      </ActionForm>
    </dialog>
  );
}
