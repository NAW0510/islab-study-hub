import { VOCAB_CONFIG, type VocabConfig } from "../../../supabase/functions/_shared/vocab-config.ts";
import { stripMarkdown, truncate } from "../../../supabase/functions/_shared/vocab-text.ts";
import type { VocabDomain, VocabTerm } from "../types";
import { DOMAIN_COLORS, type DomainColor } from "./seed-domains";

/**
 * A term too broad to be a term. "Biologi" is the field other terms belong
 * to, so the app suggests making it a domain instead ("Jadikan domain").
 * Pure functions over what the app already has (names, definitions, the
 * domains, the other terms): no network and no embedding, so it is cheap
 * and testable, and every suggestion says why.
 *
 * Evidence, one of which is needed:
 *   - the definition calls it a science or a field of study ("ilmu yang
 *     mempelajari …", "cabang biologi yang …", "the study of …", "…を研究する学問");
 *   - its name is a known field (Biologi, Biology, 生物学, …);
 *   - its name is shaped like one (…logi, …ika, …学) and at least
 *     BROAD_MIN_MENTIONS other terms mention it in their definitions.
 * No suggestion when a domain of that name (or a translation) already exists.
 *
 * A field that is a branch of a field you already have ("Genetika" when
 * "Biologi" is a domain) is suggested as that field's branch; everything
 * else as a domain utama (a field of its own).
 */

export type BroadReasonKind = "definisi" | "katalog" | "bentuk" | "disebut" | "tanpa-domain";
export type BroadReason = { kind: BroadReasonKind; text: string };

export type BroadSuggestion = {
  /** The new domain's name: the term as written. */
  name: string;
  /** The new domain's description: the term's own definition as plain text (yours, never generated). */
  description: string;
  /** The field it would be a branch of; null: a domain utama. */
  parentId: string | null;
  reasons: BroadReason[];
};

type TermLike = Pick<VocabTerm, "term" | "aliases" | "definition" | "domain_source" | "domain_scores">;
type DomainLike = Pick<VocabDomain, "id" | "name" | "parent_id">;
type MentionTerm = Pick<VocabTerm, "id" | "term" | "aliases" | "definition">;

/** Domain names are at most this long (vocab_domains.name). */
const DOMAIN_NAME_MAX = 60;
/** Domain descriptions are at most this long (vocab_domains.description). */
const DOMAIN_DESCRIPTION_MAX = 1000;

// ── Known fields ─────────────────────────────────────────────────────────

type Field = { names: readonly string[]; parents?: readonly string[] };

/**
 * Fields of study by key: their names in Indonesian, English and Japanese,
 * and the wider fields they are usually a branch of (first one you have as
 * a domain wins). Ambiguous names are left out on purpose ("arsitektur" is
 * also a model's architecture, "topologi" a network's layout, "hukum" a law
 * of physics), so a name alone never suggests them.
 */
const FIELDS: Record<string, Field> = {
  // Ilmu alam
  biologi: { names: ["biologi", "ilmu hayat", "biology", "生物学"] },
  genetika: { names: ["genetika", "genetics", "遺伝学"], parents: ["biologi"] },
  ekologi: { names: ["ekologi", "ecology", "生態学"], parents: ["biologi"] },
  botani: { names: ["botani", "botany", "植物学"], parents: ["biologi"] },
  zoologi: { names: ["zoologi", "zoology", "動物学"], parents: ["biologi"] },
  mikrobiologi: { names: ["mikrobiologi", "microbiology", "微生物学"], parents: ["biologi"] },
  biologimolekuler: { names: ["biologi molekuler", "molecular biology", "分子生物学"], parents: ["biologi"] },
  anatomi: { names: ["anatomi", "anatomy", "解剖学"], parents: ["kedokteran", "biologi"] },
  fisiologi: { names: ["fisiologi", "physiology", "生理学"], parents: ["biologi", "kedokteran"] },
  imunologi: { names: ["imunologi", "immunology", "免疫学"], parents: ["kedokteran", "biologi"] },
  neurosains: { names: ["neurosains", "ilmu saraf", "neuroscience", "神経科学"], parents: ["biologi", "psikologi"] },
  biokimia: { names: ["biokimia", "biochemistry", "生化学"], parents: ["kimia", "biologi"] },
  bioteknologi: { names: ["bioteknologi", "biotechnology"], parents: ["biologi"] },
  bioinformatika: { names: ["bioinformatika", "bioinformatics"], parents: ["biologi", "ilmukomputer"] },
  kimia: { names: ["kimia", "chemistry", "化学"] },
  kimiaorganik: { names: ["kimia organik", "organic chemistry", "有機化学"], parents: ["kimia"] },
  kimiaanorganik: { names: ["kimia anorganik", "inorganic chemistry", "無機化学"], parents: ["kimia"] },
  fisika: { names: ["fisika", "physics", "物理学"] },
  kuantum: { names: ["mekanika kuantum", "fisika kuantum", "quantum mechanics", "quantum physics", "量子力学"], parents: ["fisika"] },
  termodinamika: { names: ["termodinamika", "thermodynamics", "熱力学"], parents: ["fisika"] },
  mekanika: { names: ["mekanika", "mechanics", "力学"], parents: ["fisika"] },
  optika: { names: ["optika", "optics", "光学"], parents: ["fisika"] },
  elektromagnetisme: { names: ["elektromagnetisme", "electromagnetism", "電磁気学"], parents: ["fisika"] },
  astronomi: { names: ["astronomi", "astronomy", "天文学"] },
  astrofisika: { names: ["astrofisika", "astrophysics", "天体物理学"], parents: ["astronomi", "fisika"] },
  kosmologi: { names: ["kosmologi", "cosmology", "宇宙論"], parents: ["astronomi", "fisika"] },
  geologi: { names: ["geologi", "geology", "地質学"] },
  geografi: { names: ["geografi", "geography", "地理学"] },
  meteorologi: { names: ["meteorologi", "meteorology", "気象学"] },
  klimatologi: { names: ["klimatologi", "climatology", "気候学"], parents: ["meteorologi", "geografi"] },
  oseanografi: { names: ["oseanografi", "oceanography", "海洋学"] },
  lingkungan: { names: ["ilmu lingkungan", "environmental science", "環境科学"] },

  // Matematika, statistika, komputer
  matematika: { names: ["matematika", "mathematics", "maths", "数学"] },
  aljabar: { names: ["aljabar", "algebra", "代数学"], parents: ["matematika"] },
  aljabarlinear: { names: ["aljabar linear", "aljabar linier", "linear algebra", "線形代数"], parents: ["matematika"] },
  kalkulus: { names: ["kalkulus", "calculus", "微積分"], parents: ["matematika"] },
  geometri: { names: ["geometri", "geometry", "幾何学"], parents: ["matematika"] },
  teoribilangan: { names: ["teori bilangan", "number theory", "数論"], parents: ["matematika"] },
  matdiskret: { names: ["matematika diskret", "matematika diskrit", "discrete mathematics", "離散数学"], parents: ["matematika"] },
  logika: { names: ["logika", "logic", "論理学"], parents: ["filsafat", "matematika"] },
  statistika: { names: ["statistika", "statistics", "統計学"], parents: ["matematika"] },
  peluang: { names: ["teori peluang", "teori probabilitas", "probability theory", "確率論"], parents: ["statistika", "matematika"] },
  ilmukomputer: {
    names: ["ilmu komputer", "informatika", "teknik informatika", "computer science", "informatics", "計算機科学", "情報科学"],
  },
  sisteminformasi: { names: ["sistem informasi", "information systems", "情報システム"], parents: ["ilmukomputer"] },
  ai: { names: ["kecerdasan buatan", "artificial intelligence", "人工知能"], parents: ["ilmukomputer"] },
  ml: { names: ["machine learning", "pembelajaran mesin", "機械学習"], parents: ["ai", "ilmukomputer"] },
  dl: { names: ["deep learning", "pembelajaran mendalam", "深層学習"], parents: ["ml", "ai"] },
  nlp: { names: ["natural language processing", "nlp", "pemrosesan bahasa alami", "自然言語処理"], parents: ["ml", "ai", "linguistik"] },
  cv: { names: ["computer vision", "visi komputer"], parents: ["ml", "ai"] },
  sainsdata: { names: ["sains data", "ilmu data", "data science"], parents: ["ilmukomputer", "statistika"] },
  kriptografi: { names: ["kriptografi", "cryptography", "暗号学"], parents: ["ilmukomputer", "matematika"] },
  robotika: { names: ["robotika", "robotics", "ロボット工学"], parents: ["ilmukomputer"] },
  jaringan: { names: ["jaringan komputer", "computer networking", "computer networks"], parents: ["ilmukomputer"] },
  rpl: { names: ["rekayasa perangkat lunak", "software engineering", "ソフトウェア工学"], parents: ["ilmukomputer"] },
  elektro: { names: ["teknik elektro", "electrical engineering", "電気工学"] },
  elektronika: { names: ["elektronika", "electronics", "電子工学"], parents: ["elektro", "fisika"] },
  sipil: { names: ["teknik sipil", "civil engineering", "土木工学"] },
  mesin: { names: ["teknik mesin", "mechanical engineering", "機械工学"] },

  // Kesehatan
  kedokteran: { names: ["kedokteran", "ilmu kedokteran", "medicine", "医学"] },
  farmasi: { names: ["farmasi", "pharmacy", "薬学"] },
  farmakologi: { names: ["farmakologi", "pharmacology", "薬理学"], parents: ["farmasi", "kedokteran"] },
  epidemiologi: { names: ["epidemiologi", "epidemiology", "疫学"], parents: ["kedokteran"] },
  patologi: { names: ["patologi", "pathology", "病理学"], parents: ["kedokteran"] },
  keperawatan: { names: ["keperawatan", "ilmu keperawatan", "nursing", "看護学"] },
  gizi: { names: ["ilmu gizi", "nutrition science", "nutritional science", "栄養学"] },

  // Sosial dan humaniora
  ekonomi: { names: ["ekonomi", "ilmu ekonomi", "economics", "経済学"] },
  akuntansi: { names: ["akuntansi", "accounting", "会計学"], parents: ["ekonomi"] },
  manajemen: { names: ["ilmu manajemen", "management science", "経営学"], parents: ["ekonomi"] },
  psikologi: { names: ["psikologi", "psychology", "心理学"] },
  sosiologi: { names: ["sosiologi", "sociology", "社会学"] },
  antropologi: { names: ["antropologi", "anthropology", "人類学"] },
  politik: { names: ["ilmu politik", "political science", "政治学"] },
  hi: { names: ["hubungan internasional", "international relations", "国際関係論"], parents: ["politik"] },
  komunikasi: { names: ["ilmu komunikasi", "communication studies"] },
  hukum: { names: ["ilmu hukum", "jurisprudence", "法学"] },
  kriminologi: { names: ["kriminologi", "criminology", "犯罪学"], parents: ["hukum", "sosiologi"] },
  demografi: { names: ["demografi", "demography", "人口学"], parents: ["sosiologi", "geografi"] },
  sejarah: { names: ["sejarah", "ilmu sejarah", "history", "歴史学"] },
  arkeologi: { names: ["arkeologi", "archaeology", "archeology", "考古学"], parents: ["sejarah", "antropologi"] },
  filsafat: { names: ["filsafat", "philosophy", "哲学"] },
  etika: { names: ["etika", "ethics", "倫理学"], parents: ["filsafat"] },
  epistemologi: { names: ["epistemologi", "epistemology", "認識論"], parents: ["filsafat"] },
  metafisika: { names: ["metafisika", "metaphysics", "形而上学"], parents: ["filsafat"] },
  estetika: { names: ["estetika", "aesthetics", "美学"], parents: ["filsafat"] },
  teologi: { names: ["teologi", "theology", "神学"] },
  linguistik: { names: ["linguistik", "ilmu bahasa", "linguistics", "言語学"] },
  fonologi: { names: ["fonologi", "phonology", "音韻論"], parents: ["linguistik"] },
  fonetik: { names: ["fonetik", "fonetika", "phonetics", "音声学"], parents: ["linguistik"] },
  morfologi: { names: ["morfologi", "morphology", "形態論"], parents: ["linguistik", "biologi"] },
  sintaksis: { names: ["sintaksis", "syntax", "統語論"], parents: ["linguistik"] },
  semantik: { names: ["semantik", "semantics", "意味論"], parents: ["linguistik"] },
  pragmatik: { names: ["pragmatik", "pragmatics", "語用論"], parents: ["linguistik"] },
  sastra: { names: ["sastra", "kesusastraan", "literature", "文学"] },
  pendidikan: { names: ["ilmu pendidikan", "pedagogi", "pedagogy", "教育学"] },
  musikologi: { names: ["musikologi", "musicology", "音楽学"] },
  pertanian: { names: ["pertanian", "ilmu pertanian", "agriculture", "agricultural science", "農学"] },
  agronomi: { names: ["agronomi", "agronomy"], parents: ["pertanian"] },
  kehutanan: { names: ["kehutanan", "forestry", "林学"], parents: ["pertanian"] },
};

// ── Text helpers ─────────────────────────────────────────────────────────

const norm = (text: string) => text.normalize("NFKC").toLocaleLowerCase("id").replace(/\s+/g, " ").trim();

/** Field key by every name it goes by (normalized). */
const FIELD_BY_NAME = new Map<string, string>(Object.entries(FIELDS).flatMap(([key, field]) => field.names.map((n) => [norm(n), key])));

const hasCjk = (text: string) => /[぀-ヿ㐀-鿿]/u.test(text);
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Shaped like a field's name: one word ending like …logi, …ika, …ics, or Japanese …学. */
const FIELD_SHAPE = /^(?=[\p{L}-]{6,}$)[\p{L}-]+(?:logi|logy|nomi|nomy|grafi|graphy|metri|metry|ika|ics|istik|istics|sofi|sophy)$/u;
const FIELD_SHAPE_JA = /^[぀-ヿ㐀-鿿]{1,8}学$/u;
/** Shaped like a field, but words, not fields. */
const NOT_FIELDS = new Set(
  [
    "teknologi", "ideologi", "kronologi", "metodologi", "terminologi", "analogi", "karakteristik", "logistik", "otonomi",
    "biografi", "fotografi", "statistik", "technology", "ideology", "chronology", "methodology", "terminology", "analogy",
    "characteristics", "logistics", "biography", "photography", "graphics", "metrics", "basics", "topics", "heuristics",
    "analytics", "dynamics", "tactics", "大学", "留学", "入学", "見学", "進学", "独学", "通学", "奨学",
  ].map(norm),
);

/** The first sentence of a definition, as plain text. */
function firstSentence(definition: string): string {
  const flat = stripMarkdown(definition);
  const end = flat.search(/[.!?。](\s|$)|。/u);
  return (end > 0 ? flat.slice(0, end + 1) : flat).slice(0, 300);
}

/** The definition with "{name} adalah" (or "{name} is", "{name}とは") taken off the front. */
function withoutLead(sentence: string, names: readonly string[]): string {
  let text = norm(sentence);
  for (const name of [...names].map(norm).sort((a, b) => b.length - a.length)) {
    if (name && text.startsWith(name)) {
      text = text.slice(name.length);
      break;
    }
  }
  const steps = [
    /^\s*\([^)]*\)/u, // "(alias)"
    /^[\s:,、，–—-]+/u,
    /^(?:(?:adalah|merupakan|ialah|yaitu|yakni|is|are|refers to)\s+|とは|は)/u,
    /^[\s:,、，–—-]+/u,
    /^(?:sebuah|suatu|salah satu|the|a|an)\s+/u,
  ];
  for (const step of steps) text = text.replace(step, "");
  return text.trim();
}

/**
 * "strong": it calls itself a science, a branch, a field of study.
 * "weak": "studi tentang …", "the study of …", which a method ("Studi
 * Kasus") can say too; it counts only for a name shaped like a field.
 */
type DefinitionRead = { field: "strong" | "weak" | null; parentName: string | null };

const ACTS_ID = /\b(?:mempelajari|mengkaji|membahas|meneliti|menyelidiki|tentang|mengenai)\b/u;

/** Does the definition call it a science or a field of study, and of which wider field? */
function readDefinition(name: string, aliases: readonly string[], definition: string): DefinitionRead {
  const sentence = firstSentence(definition);
  if (!sentence) return { field: null, parentName: null };
  const text = withoutLead(sentence, [name, ...aliases]);
  const head = text.slice(0, 90);

  // Japanese: "…を研究する学問", "生物学の一分野".
  const jaParent = /^(.+?)の一分野/u.exec(text);
  if (jaParent || /学問|を研究する(?:学|科学)|を研究対象とする/u.test(text)) {
    return { field: "strong", parentName: jaParent ? jaParent[1] : null };
  }

  // Indonesian: "ilmu yang mempelajari …", "cabang biologi yang …", "bidang kajian tentang …".
  const branchId = /^cabang (?:ilmu )?(?:dari )?(.+?)(?= yang\b| untuk\b| tentang\b| mengenai\b| dengan\b| di mana\b|[,;:]|$)/u.exec(text);
  if (branchId) return { field: "strong", parentName: branchId[1] === "ilmu" ? null : branchId[1] };
  if (/^(?:ilmu(?: pengetahuan)?|bidang(?: ilmu| studi| kajian)?|disiplin(?: ilmu)?)\b/u.test(text) && ACTS_ID.test(head)) {
    return { field: "strong", parentName: null };
  }
  if (/^(?:studi|kajian)\b/u.test(text) && ACTS_ID.test(head)) return { field: "weak", parentName: null };

  // English: "a branch of biology that …", "the science of …", "the scientific study of …", "the study of …".
  const branchEn = /^branch of (?:the )?(.+?)(?= that\b| which\b| concerned\b| dealing\b| in which\b| devoted\b|[,;:]|$)/u.exec(text);
  if (branchEn) return { field: "strong", parentName: /^(?:science|knowledge|study)$/u.test(branchEn[1]) ? null : branchEn[1] };
  if (
    /^(?:natural |social |applied )?(?:science|discipline)\b.{0,40}?\b(?:of|that|which|concerned|dealing)\b/u.test(head) ||
    /^(?:scientific|systematic|academic) study of\b/u.test(head) ||
    /^(?:academic )?field of (?:study|science|knowledge|research|inquiry)\b/u.test(head) ||
    /^(?:academic )?field (?:that|which) (?:studies|investigates|examines)\b/u.test(head)
  ) {
    return { field: "strong", parentName: null };
  }
  if (/^study of\b/u.test(head)) return { field: "weak", parentName: null };

  return { field: null, parentName: null };
}

// ── Domains ──────────────────────────────────────────────────────────────

/** Every name a domain or term goes by, with the translations the catalogue knows. */
function namesOf(text: string): Set<string> {
  const own = norm(text);
  const key = FIELD_BY_NAME.get(own);
  return new Set(key ? [own, ...FIELDS[key].names.map(norm)] : [own]);
}

/** The top-level domain a domain sits under (itself when it is one). */
function topOf(domain: DomainLike, byId: Map<string, DomainLike>): DomainLike {
  return domain.parent_id ? (byId.get(domain.parent_id) ?? domain) : domain;
}

/** The domain called by one of these names, as a field you can file a branch under (its top-level domain). */
function fieldDomain(names: Set<string>, domains: readonly DomainLike[], byId: Map<string, DomainLike>): DomainLike | null {
  const hit = domains.find((d) => names.has(norm(d.name)));
  return hit ? topOf(hit, byId) : null;
}

// ── The suggestion ───────────────────────────────────────────────────────

/**
 * How many OTHER terms mention each term (its name or an alias, as a whole
 * word) in their own name or definition. A field is mentioned by the terms
 * inside it ("Sel: unit dasar kehidupan dalam biologi").
 */
export function mentionCounts(terms: readonly MentionTerm[]): Map<string, number> {
  const texts = terms.map((t) => ({ id: t.id, text: norm(`${t.term} ${stripMarkdown(t.definition ?? "")}`) }));
  const counts = new Map<string, number>();
  for (const term of terms) {
    const names = [term.term, ...(term.aliases ?? [])].map(norm).filter((n) => n.length >= 3);
    const tests = names.map((name) =>
      hasCjk(name) ? (text: string) => text.includes(name) : ((re) => (text: string) => text.includes(name) && re.test(text))(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(name)}(?![\\p{L}\\p{N}])`, "u")),
    );
    let count = 0;
    for (const other of texts) {
      if (other.id !== term.id && tests.some((test) => test(other.text))) count++;
    }
    counts.set(term.id, count);
  }
  return counts;
}

/** The definition, as the new domain's description: "Biologi adalah ilmu …" → "Ilmu …". */
function descriptionFrom(name: string, definition: string): string {
  const plain = stripMarkdown(definition);
  const lead = new RegExp(`^${escapeRegExp(name.trim())}\\s*(?:\\([^)]*\\)\\s*)?(?:adalah|merupakan|ialah|yaitu|is|are|とは|は)\\s*`, "iu");
  const text = plain.replace(lead, "");
  const capital = text ? text[0].toLocaleUpperCase("id") + text.slice(1) : "";
  return truncate(capital, DOMAIN_DESCRIPTION_MAX);
}

/**
 * Should this term rather be a domain? Null when not (or when a domain of
 * that name already exists). `mentions`: how many other terms mention it
 * (mentionCounts).
 */
export function broadSuggestion(
  term: TermLike,
  domains: readonly DomainLike[],
  mentions = 0,
  config: Pick<VocabConfig, "BROAD_MIN_MENTIONS" | "AUTO_MIN_SCORE"> = VOCAB_CONFIG,
): BroadSuggestion | null {
  const name = term.term.trim();
  if (!name || name.length > DOMAIN_NAME_MAX) return null;
  const aliases = term.aliases ?? [];

  // Already a domain (by this name, an alias, or a translation the catalogue knows).
  const ownNames = new Set([name, ...aliases].flatMap((n) => [...namesOf(n)]));
  if (domains.some((d) => ownNames.has(norm(d.name)))) return null;

  const definition = readDefinition(name, aliases, term.definition ?? "");
  const fieldKey = [name, ...aliases].map((n) => FIELD_BY_NAME.get(norm(n))).find(Boolean) ?? null;
  const shaped = [name, ...aliases].some((n) => {
    const key = norm(n);
    return !NOT_FIELDS.has(key) && (FIELD_SHAPE.test(key) || FIELD_SHAPE_JA.test(key));
  });
  const mentioned = mentions >= config.BROAD_MIN_MENTIONS;
  const byDefinition = definition.field === "strong" || (definition.field === "weak" && shaped);
  if (!byDefinition && !fieldKey && !(shaped && mentioned)) return null;

  const reasons: BroadReason[] = [];
  if (definition.field) reasons.push({ kind: "definisi", text: "Definisinya menyebut ini ilmu atau bidang kajian." });
  if (fieldKey) reasons.push({ kind: "katalog", text: "Namanya nama bidang ilmu." });
  else if (shaped) reasons.push({ kind: "bentuk", text: "Namanya berbentuk nama bidang ilmu." });
  if (mentions > 0) reasons.push({ kind: "disebut", text: `Disebut di ${mentions} istilah lain.` });
  const best = Math.max(-Infinity, ...(term.domain_scores ?? []).map((s) => s.score));
  if (term.domain_source === "pending" && best < config.AUTO_MIN_SCORE) {
    reasons.push({ kind: "tanpa-domain", text: "Belum ada domain yang cocok untuknya." });
  }

  // Its wider field, when you have it as a domain: named in the definition, else the catalogue's.
  const byId = new Map(domains.map((d) => [d.id, d]));
  let parent: DomainLike | null = definition.parentName ? fieldDomain(namesOf(definition.parentName), domains, byId) : null;
  for (const key of fieldKey && !parent ? (FIELDS[fieldKey].parents ?? []) : []) {
    parent = fieldDomain(new Set(FIELDS[key].names.map(norm)), domains, byId);
    if (parent) break;
  }

  return { name, description: descriptionFrom(name, term.definition ?? ""), parentId: parent?.id ?? null, reasons };
}

/** A colour for a new domain: the first one no domain has yet, else the least used. */
export function nextDomainColor(domains: readonly Pick<VocabDomain, "color">[]): DomainColor {
  const palette = DOMAIN_COLORS.filter((c) => c !== "domain-none");
  const used = new Map<string, number>();
  for (const d of domains) used.set(d.color, (used.get(d.color) ?? 0) + 1);
  return [...palette].sort((a, b) => (used.get(a) ?? 0) - (used.get(b) ?? 0))[0];
}
