import { describe, expect, it } from "vitest";
import type { VocabDomain, VocabTerm } from "../types";
import { broadSuggestion, mentionCounts, nextDomainColor } from "./broad-term";

const domain = (id: string, name: string, parent_id: string | null = null, color = "domain-1"): VocabDomain => ({
  id,
  name,
  description: "",
  color,
  parent_id,
  created_at: "",
  updated_at: "",
});

const term = (name: string, definition = "", over: Partial<VocabTerm> = {}): VocabTerm => ({
  id: name,
  term: name,
  aliases: [],
  definition,
  learned_on: "2026-12-08",
  domain_id: null,
  domain_source: "auto",
  domain_scores: null,
  subject_id: null,
  syllabus_item_id: null,
  note_id: null,
  embedded_at: "2026-12-08T00:00:00Z",
  created_at: "",
  updated_at: "",
  ...over,
});

const kinds = (s: ReturnType<typeof broadSuggestion>) => s?.reasons.map((r) => r.kind);

describe("broadSuggestion", () => {
  it("suggests a known field as a domain utama, even without a definition", () => {
    const s = broadSuggestion(term("Biologi"), []);
    expect(s).toMatchObject({ name: "Biologi", parentId: null, description: "" });
    expect(kinds(s)).toEqual(["katalog"]);
  });

  it("reads the definition and keeps it, without the lead, as the description", () => {
    const s = broadSuggestion(term("Biologi", "Biologi adalah **ilmu** yang mempelajari makhluk hidup."), [domain("ml", "Machine Learning")]);
    expect(kinds(s)).toEqual(["definisi", "katalog"]);
    expect(s?.description).toBe("Ilmu yang mempelajari makhluk hidup.");
  });

  it("says nothing when the field already is a domain, in any language the catalogue knows", () => {
    expect(broadSuggestion(term("Biologi"), [domain("b", "Biology")])).toBeNull();
    expect(broadSuggestion(term("Machine Learning"), [domain("ml", "machine learning")])).toBeNull();
    expect(broadSuggestion(term("Bio", "", { aliases: ["Biologi"] }), [domain("b", "Biologi")])).toBeNull();
  });

  it("files a branch under the field its definition names", () => {
    const domains = [domain("bio", "Biologi"), domain("kim", "Kimia")];
    const s = broadSuggestion(term("Pewarisan", "Cabang biologi yang mempelajari pewarisan sifat."), domains);
    expect(s?.parentId).toBe("bio");
    expect(kinds(s)).toEqual(["definisi"]);
    expect(broadSuggestion(term("Organic Chemistry", "A branch of chemistry that studies carbon compounds."), domains)?.parentId).toBe("kim");
  });

  it("files a known branch under its wider field when you have it, under its top-level domain", () => {
    expect(broadSuggestion(term("Genetika"), [domain("b", "Biology")])?.parentId).toBe("b");
    expect(broadSuggestion(term("Genetika"), [domain("s", "Sains"), domain("b", "Biologi", "s")])?.parentId).toBe("s");
    expect(broadSuggestion(term("Genetika"), [domain("k", "Kimia")])?.parentId).toBeNull();
  });

  it("suggests a domain utama when the field named in the definition is not a domain", () => {
    const s = broadSuggestion(term("Kimia Organik", "Cabang kimia yang mempelajari senyawa karbon."), []);
    expect(s).toMatchObject({ parentId: null });
  });

  it("leaves ordinary terms alone", () => {
    expect(broadSuggestion(term("Gradient Descent", "Algoritma optimasi yang mengikuti gradien."), [])).toBeNull();
    expect(broadSuggestion(term("Fotosintesis", "Proses tumbuhan membuat makanan dari cahaya."), [])).toBeNull();
    expect(broadSuggestion(term("Arsitektur", "Susunan lapisan sebuah model."), [])).toBeNull();
  });

  it("does not take a method that is 'a study of' something for a field", () => {
    expect(broadSuggestion(term("Studi Kasus", "Studi kasus adalah studi tentang satu kasus secara mendalam."), [])).toBeNull();
    expect(broadSuggestion(term("Case Study", "A study of one case in depth."), [])).toBeNull();
    expect(broadSuggestion(term("Column", "A field that holds one value per row."), [])).toBeNull();
    // …but a field-shaped name with that definition is one.
    expect(kinds(broadSuggestion(term("Paleontologi", "Studi tentang fosil."), []))).toEqual(["definisi", "bentuk"]);
  });

  it("counts a field-shaped name only when other terms mention it", () => {
    expect(broadSuggestion(term("Ontologi", "Representasi konsep dan hubungannya."), [], 1)).toBeNull();
    expect(kinds(broadSuggestion(term("Ontologi", "Representasi konsep dan hubungannya."), [], 3))).toEqual(["bentuk", "disebut"]);
    expect(broadSuggestion(term("Teknologi"), [], 9)).toBeNull();
    expect(broadSuggestion(term("Karakteristik"), [], 9)).toBeNull();
  });

  it("reads English and Japanese", () => {
    expect(kinds(broadSuggestion(term("Linguistics", "Linguistics is the scientific study of language."), []))).toEqual(["definisi", "katalog"]);
    expect(kinds(broadSuggestion(term("Glaciology", "The science of glaciers and ice."), []))).toEqual(["definisi", "bentuk"]);
    expect(kinds(broadSuggestion(term("生物学", "生物学とは、生物を研究する学問である。"), []))).toEqual(["definisi", "katalog"]);
    expect(broadSuggestion(term("遺伝学", "生物学の一分野。"), [domain("b", "生物学")])?.parentId).toBe("b");
    expect(broadSuggestion(term("大学"), [], 9)).toBeNull();
  });

  it("notes when no domain fits it yet", () => {
    const pending = term("Biologi", "", { domain_source: "pending", domain_scores: [{ domain_id: "x", score: 0.21 }] });
    expect(kinds(broadSuggestion(pending, []))).toEqual(["katalog", "tanpa-domain"]);
    const unscored = term("Biologi", "", { domain_source: "pending" });
    expect(kinds(broadSuggestion(unscored, []))).toEqual(["katalog", "tanpa-domain"]);
  });

  it("skips names too long for a domain", () => {
    expect(broadSuggestion(term(`Ilmu ${"x".repeat(60)}`, "Ilmu yang mempelajari x."), [])).toBeNull();
  });
});

describe("mentionCounts", () => {
  it("counts other terms that mention a term as a whole word", () => {
    const terms = [
      term("Biologi"),
      term("Sel", "Unit dasar kehidupan dalam biologi."),
      term("Fotosintesis", "Proses (lihat Biologi) pada tumbuhan."),
      term("Seleksi Alam", "Mekanisme evolusi."),
      term("Bioinformatika", "Biologi dengan komputer."),
    ];
    const counts = mentionCounts(terms);
    expect(counts.get("Biologi")).toBe(3);
    // "Sel" is not in "Seleksi".
    expect(counts.get("Sel")).toBe(0);
  });

  it("matches Japanese names without word boundaries and ignores very short names", () => {
    const counts = mentionCounts([term("生物学"), term("細胞", "生物学の基本単位"), term("AI"), term("Model", "Sebuah AI.")]);
    expect(counts.get("生物学")).toBe(1);
    expect(counts.get("AI")).toBe(0);
  });
});

describe("nextDomainColor", () => {
  it("takes the first colour no domain has, else the least used", () => {
    expect(nextDomainColor([])).toBe("domain-1");
    expect(nextDomainColor([domain("a", "A", null, "domain-1"), domain("b", "B", null, "domain-2")])).toBe("domain-3");
    const all = Array.from({ length: 10 }, (_, i) => domain(`${i}`, `${i}`, null, `domain-${i + 1}`));
    expect(nextDomainColor([...all, domain("x", "X", null, "domain-1")])).toBe("domain-2");
  });
});
