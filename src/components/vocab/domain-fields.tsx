"use client";

import { useState } from "react";
import type { VocabDomain } from "@/lib/types";
import { cn } from "@/lib/utils";
import { asDomainColor, DOMAIN_COLOR_LABELS, DOMAIN_COLORS, DOMAIN_TONE_CLASS } from "@/lib/vocab/seed-domains";

/**
 * A domain's fields (name, description, colour, parent), shared by the
 * domain form in Kelola domain and the "Jadikan domain" dialog.
 */
export function DomainFields({
  idPrefix,
  defaults,
  parents,
  topLabel = "— Bidang (tanpa induk) —",
}: {
  idPrefix: string;
  defaults: { name?: string; description?: string; color?: string; parent_id?: string | null };
  /** The fields it may become a branch of. */
  parents: VocabDomain[];
  topLabel?: string;
}) {
  const [color, setColor] = useState(asDomainColor(defaults.color ?? "domain-1"));

  return (
    <div className="mt-4 space-y-3">
      <div>
        <label className="label" htmlFor={`${idPrefix}-name`}>
          Nama
        </label>
        <input id={`${idPrefix}-name`} name="name" defaultValue={defaults.name} required maxLength={60} className="input" />
      </div>
      <div>
        <label className="label" htmlFor={`${idPrefix}-desc`}>
          Deskripsi
        </label>
        <textarea id={`${idPrefix}-desc`} name="description" defaultValue={defaults.description} rows={2} maxLength={1000} className="input" />
        <p className="hint">Dipakai untuk klasifikasi. Sebutkan kata kunci khas domain ini.</p>
      </div>
      <div>
        <span className="label">Warna</span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Warna domain">
          {DOMAIN_COLORS.filter((c) => c !== "domain-none").map((c) => (
            <label key={c} className="cursor-pointer" title={DOMAIN_COLOR_LABELS[c]}>
              <input type="radio" name="color" value={c} checked={color === c} onChange={() => setColor(c)} className="sr-only" />
              <span className={cn("flex size-7 items-center justify-center rounded-full border-2", color === c ? "border-text" : "border-transparent")}>
                <span className={cn("chip-tone size-4 rounded-full border-0 p-0", DOMAIN_TONE_CLASS[c])} style={{ backgroundColor: `var(--${c})` }} />
              </span>
              <span className="sr-only">{DOMAIN_COLOR_LABELS[c]}</span>
            </label>
          ))}
        </div>
      </div>
      <div>
        <label className="label" htmlFor={`${idPrefix}-parent`}>
          Induk
        </label>
        <select id={`${idPrefix}-parent`} name="parent_id" defaultValue={defaults.parent_id ?? ""} className="input">
          <option value="">{topLabel}</option>
          {parents.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
        <p className="hint">Domain yang sudah punya cabang tidak bisa dijadikan cabang.</p>
      </div>
    </div>
  );
}
