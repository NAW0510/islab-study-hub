"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { createFormula, updateFormula } from "@/lib/actions/formulas";
import { callAction } from "@/lib/call-action";
import { FORMULA_CONFIG as C } from "@/lib/study/formulas/config";
import { fromLatex, symbolsOf, toLatex } from "@/lib/study/formulas/latex";
import { craft, RECIPES, type Recipe } from "@/lib/study/formulas/recipes";
import { tag, type StoredRow } from "@/lib/study/formulas/tree";
import type { StudyFormula, VocabDomain } from "@/lib/types";
import { cn, todayISO } from "@/lib/utils";
import { ActionForm, SubmitButton } from "../../action-form";
import { FitTex, Tex } from "./tex";

/** A modal over the table, open for as long as it is mounted. */
function TableDialog({ title, wide = false, onClose, children }: { title: string; wide?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    dialog?.querySelector<HTMLElement>("form input, textarea")?.focus();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={cn("dialog", wide ? "w-[min(56rem,calc(100vw-2rem))]" : "w-[min(36rem,calc(100vw-2rem))]")}
      aria-label={title}
      // React's development double mount closes and reopens it: only a dialog that stays closed counts.
      onClose={() => !ref.current?.open && onClose()}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
        <button type="button" className="icon-btn -mt-1 -mr-2 size-9" aria-label="Tutup" onClick={() => ref.current?.close()}>
          <X className="size-4" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

// ------------------------------------------------------------------ the recipe book

export function RecipeBook({ onPick, onClose }: { onPick: (recipe: Recipe) => void; onClose: () => void }) {
  return (
    <TableDialog title="Buku resep" wide onClose={onClose}>
      <p className="mb-4 text-sm text-muted">Pilih satu pola: petaknya terisi, lalu ganti baloknya sesuai rumusmu.</p>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {RECIPES.map((r) => (
          <li key={r.id}>
            <button type="button" className="craft-recipe" onClick={() => onPick(r)}>
              <span className="craft-recipe-line" aria-hidden="true">
                <span className="craft-recipe-grid">
                  {r.cells.map((row, i) => (
                    <span key={i}>{row.length > 0 && <FitTex latex={toLatex(row)} />}</span>
                  ))}
                </span>
                <span className="craft-recipe-arrow">➜</span>
                <span className="craft-recipe-result">
                  <FitTex latex={toLatex(craft(r.cells.map((row) => tag(row))) ?? [])} />
                </span>
              </span>
              <span className="font-display text-[0.9375rem] font-semibold">{r.label}</span>
              <span className="text-xs text-muted">{r.hint}</span>
            </button>
          </li>
        ))}
      </ul>
    </TableDialog>
  );
}

// ------------------------------------------------------------------ paste LaTeX

export function PasteLatex({ onPaste, onClose }: { onPaste: (row: StoredRow) => void; onClose: () => void }) {
  const [value, setValue] = useState("");
  const parsed = useMemo(() => (value.trim() ? fromLatex(value) : null), [value]);
  const row = parsed && "row" in parsed ? parsed.row : null;
  return (
    <TableDialog title="Tempel LaTeX" onClose={onClose}>
      <label className="label" htmlFor="craft-latex">
        LaTeX dari makalah, Catatan, atau situs lain
      </label>
      <textarea
        id="craft-latex"
        className="input font-mono"
        rows={4}
        value={value}
        maxLength={C.LATEX_MAX}
        onChange={(e) => setValue(e.target.value)}
        placeholder={"\\frac{1}{n}\\sum_{i=1}^{n} x_i"}
        spellCheck={false}
      />
      <div className="mt-3 min-h-16 rounded-card border border-border bg-surface-2 p-4 text-center" aria-live="polite">
        {row ? <Tex latex={toLatex(row)} /> : <p className="text-sm text-muted">{parsed && "error" in parsed ? parsed.error : "Pratinjaunya muncul di sini."}</p>}
      </div>
      <div className="mt-4 flex justify-end">
        <button type="button" className="btn btn-primary" disabled={!row} onClick={() => row && onPaste(row)}>
          Jadikan balok
        </button>
      </div>
    </TableDialog>
  );
}

// ------------------------------------------------------------------ saving

/**
 * Name, field, explanation and the meaning of every symbol. The symbols come
 * from the formula; what they mean is written by the user (spec §0).
 */
export function SaveFormula({
  tree,
  formula,
  domains,
  onSaved,
  onClose,
}: {
  tree: StoredRow;
  formula?: StudyFormula;
  domains: readonly VocabDomain[];
  onSaved: (formula: StudyFormula) => void;
  onClose: () => void;
}) {
  const symbols = useMemo(() => symbolsOf(tree), [tree]);
  const known = new Map((formula?.symbols ?? []).map((s) => [s.tex, s.meaning]));
  return (
    <TableDialog title={formula ? "Simpan perubahan" : "Simpan ke buku Rumus"} onClose={onClose}>
      <div className="mb-4 rounded-card border border-border bg-surface-2 p-4">
        <FitTex latex={toLatex(tree)} className="h-20 w-full" />
      </div>
      <ActionForm
        className="grid gap-4 sm:grid-cols-2"
        action={async (fd) => {
          const input = {
            name: String(fd.get("name") ?? ""),
            tree,
            meaning: String(fd.get("meaning") ?? ""),
            symbols: symbols.map((tex, i) => ({ tex, meaning: String(fd.get(`symbol-${i}`) ?? "") })),
            domain_id: String(fd.get("domain_id") ?? "") || null,
            learned_on: String(fd.get("learned_on") ?? ""),
          };
          const result = await callAction(() => (formula ? updateFormula(formula.id, input) : createFormula(input)));
          if ("error" in result) return result;
          onSaved(result.formula);
        }}
      >
        <div className="sm:col-span-2">
          <label className="label" htmlFor="formula-name">
            Nama rumus
          </label>
          <input id="formula-name" name="name" className="input" required maxLength={C.NAME_MAX} defaultValue={formula?.name} placeholder="mis. Rata-rata sampel" autoComplete="off" />
        </div>
        <div>
          <label className="label" htmlFor="formula-domain">
            Bidang
          </label>
          <select id="formula-domain" name="domain_id" className="input" defaultValue={formula?.domain_id ?? ""}>
            <option value="">Tanpa bidang</option>
            {domains.map((d) => (
              <option key={d.id} value={d.id}>
                {d.parent_id ? `— ${d.name}` : d.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="formula-learned">
            Tanggal belajar
          </label>
          <input id="formula-learned" type="date" name="learned_on" className="input" defaultValue={formula?.learned_on ?? todayISO()} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="formula-meaning">
            Penjelasan <span className="font-normal text-muted">(dengan kata-katamu sendiri)</span>
          </label>
          <textarea id="formula-meaning" name="meaning" className="input" rows={3} maxLength={C.MEANING_MAX} defaultValue={formula?.meaning} placeholder="Apa gunanya, kapan dipakai" />
        </div>
        {symbols.length > 0 && (
          <fieldset className="sm:col-span-2">
            <legend className="label">
              Arti simbol <span className="font-normal text-muted">(boleh diisi nanti)</span>
            </legend>
            <ul className="grid gap-2 sm:grid-cols-2">
              {symbols.map((tex, i) => (
                <li key={tex} className="flex items-center gap-2.5">
                  <span className="grid h-10 w-12 shrink-0 place-items-center rounded-control bg-surface-2">
                    <FitTex latex={tex} className="h-7 w-10" />
                  </span>
                  <input name={`symbol-${i}`} className="input" maxLength={C.SYMBOL_MEANING_MAX} defaultValue={known.get(tex) ?? ""} aria-label={`Arti simbol ${tex}`} autoComplete="off" />
                </li>
              ))}
            </ul>
          </fieldset>
        )}
        <div className="flex justify-end sm:col-span-2">
          <SubmitButton>{formula ? "Simpan perubahan" : "Simpan rumus"}</SubmitButton>
        </div>
      </ActionForm>
    </TableDialog>
  );
}

