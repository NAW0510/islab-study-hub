import type { Metadata } from "next";
import type { BroadTerm } from "@/components/vocab/broad-term";
import { DomainManager } from "@/components/vocab/domain-manager";
import { requireUser } from "@/lib/auth";
import { countBy } from "@/lib/queries";
import type { VocabDomain } from "@/lib/types";

export const metadata: Metadata = { title: "Kelola domain" };

export default async function VocabDomainsPage() {
  const { supabase } = await requireUser();

  const [domainsRes, termsRes, extrasRes] = await Promise.all([
    supabase.from("vocab_domains").select("*").is("deleted_at", null).order("name"),
    // Every term: the counts below, and the "Saran domain" (terms that read like a field).
    supabase.from("vocab_terms").select("id, term, aliases, definition, domain_id, domain_source, domain_scores").is("deleted_at", null),
    // Extra domains count too (one term, many domains). Empty until their migration reaches the database.
    supabase.from("vocab_term_domains").select("domain_id, term:vocab_terms!inner(deleted_at)").is("term.deleted_at", null),
  ]);

  const terms = (termsRes.data ?? []) as (BroadTerm & { domain_id: string | null })[];
  const rows = [
    ...terms.filter((t) => t.domain_id).map((t) => ({ domain_id: t.domain_id })),
    ...((extrasRes.data ?? []) as { domain_id: string }[]),
  ];

  return <DomainManager domains={(domainsRes.data ?? []) as VocabDomain[]} termCounts={countBy(rows, (r) => r.domain_id)} terms={terms} />;
}
