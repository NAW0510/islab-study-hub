import type { Metadata } from "next";
import { FormulaBrowser } from "@/components/study/formulas/formula-browser";
import { requireUser } from "@/lib/auth";
import { getProfile, loadVocabTerms } from "@/lib/queries";
import { DEFAULT_PROGRAM_START } from "@/lib/report-template";
import { formulaHtml } from "@/lib/study/formulas/render";
import { loadFormulas } from "@/lib/study/queries";
import type { VocabDomain, VocabTerm } from "@/lib/types";

export const metadata: Metadata = { title: "Rumus · Ruang Studi" };

function one(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
}

/** Ruang Studi › Rumus: every formula. Typeset here on the server, so the list itself needs no KaTeX in the browser. */
export default async function FormulasRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { supabase } = await requireUser();
  const sp = await searchParams;
  const [{ formulas, missing }, domainsRes, termsRes, profile] = await Promise.all([
    loadFormulas(supabase),
    supabase.from("vocab_domains").select("*").is("deleted_at", null).order("name"),
    loadVocabTerms(supabase),
    getProfile(supabase),
  ]);
  const terms = (termsRes.data ?? []) as unknown as VocabTerm[];
  const html: Record<string, string> = {};
  for (const f of formulas) {
    html[f.latex] ??= formulaHtml(f.latex);
    for (const s of f.symbols) html[s.tex] ??= formulaHtml(s.tex, false);
  }
  const initial = { bidang: one(sp.bidang), q: one(sp.q) };
  return (
    <FormulaBrowser
      key={JSON.stringify(initial)}
      formulas={formulas}
      html={html}
      domains={(domainsRes.data ?? []) as VocabDomain[]}
      terms={terms.map((t) => ({ id: t.id, term: t.term, domains: [t.domain_id, ...(t.extra_domains ?? []).map((d) => d.domain_id)].filter((d): d is string => !!d) }))}
      missing={missing}
      programStart={profile?.program_start ?? DEFAULT_PROGRAM_START}
      initial={initial}
    />
  );
}
