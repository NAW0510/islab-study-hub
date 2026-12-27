/**
 * Between the block tree and LaTeX. `toLatex` writes what is copied, stored
 * and shown; with `tags` every block and slot also carries its id
 * (\htmlData, KaTeX only), which is how the crafting board finds blocks in
 * the typeset formula. `fromLatex` reads the subset the blocks can express
 * and names what it cannot, instead of dropping it.
 */

import { isOperator, isSymbol } from "./catalog";
import { FORMULA_CONFIG as C } from "./config";
import { ACCENTS, cleanText, HOLE, isLeaf, MATRIX_ENVS, slotsOf, type AccentName, type FenceMark, type FNode, type MatrixEnv, type StoredNode, type StoredRow } from "./tree";

type AnyNode = StoredNode | FNode;
type AnyRow = readonly AnyNode[];

// ------------------------------------------------------------------ writing

/** Signs that read better with space around them in the LaTeX text (KaTeX ignores it). */
const AIRY = new Set([
  "+", "-", "=", "<", ">", "\\pm", "\\mp", "\\times", "\\cdot", "\\div", "\\neq", "\\leq", "\\geq", "\\approx", "\\sim", "\\equiv", "\\propto", "\\in", "\\notin",
  "\\subset", "\\subseteq", "\\cup", "\\cap", "\\to", "\\leftarrow", "\\Rightarrow", "\\iff", "\\mapsto", "\\mid", "\\wedge", "\\vee", "\\triangleq", "\\coloneqq",
]);

function join(parts: string[]): string {
  let out = "";
  for (const part of parts) {
    if (!part) continue;
    // "\alpha" and "x" must not become "\alphax".
    if (/\\[a-zA-Z]+$/.test(out) && /^[a-zA-Z]/.test(part)) out += " ";
    out += part;
  }
  return out.replace(/ {2,}/g, " ").trim();
}

/** Nothing in it that stands taller than a line of text: plain brackets fit around it. */
function isFlat(row: AnyRow): boolean {
  return row.every((n) => {
    if (n.t === "frac" || n.t === "matrix" || n.t === "root") return false;
    if (n.t === "op") return n.lower === undefined && n.upper === undefined && !/sum|prod|int|big/.test(n.v);
    return slotsOf(n as StoredNode).every((s) => isFlat(s.row));
  });
}

const PLAIN_FENCE = new Set<FenceMark>(["(", ")", "[", "]", "\\{", "\\}", "\\langle", "\\rangle", "\\lfloor", "\\rfloor", "\\lceil", "\\rceil"]);

export function toLatex(row: AnyRow, { tags = false }: { tags?: boolean } = {}): string {
  const slot = (owner: AnyNode, name: string, r: AnyRow): string => {
    const inner = r.length === 0 ? (tags ? "\\htmlClass{fx-empty}{\\square}" : "\\square") : write(r);
    return tags && "id" in owner ? `\\htmlData{s=${owner.id}.${name}}{${inner}}` : inner;
  };

  const one = (n: AnyNode): string => {
    switch (n.t) {
      case "sym":
        return tags && n.v === HOLE ? "\\htmlClass{fx-empty}{\\square}" : n.v;
      case "text":
        return `\\text{${cleanText(n.v)}}`;
      case "script": {
        const [only] = n.base;
        // Something that already ends in a power (or a ∑ with limits) needs braces, or the power would be read twice.
        const bare = n.base.length === 1 && (only.t === "sym" ? only.v !== "'" : only.t === "fence" || only.t === "accent" || only.t === "matrix");
        const base = slot(n, "base", n.base);
        return `${bare ? base : `{${base}}`}${n.sub !== undefined ? `_{${slot(n, "sub", n.sub)}}` : ""}${n.sup !== undefined ? `^{${slot(n, "sup", n.sup)}}` : ""}`;
      }
      case "frac":
        return `\\${n.kind === "binom" ? "binom" : "frac"}{${slot(n, "num", n.num)}}{${slot(n, "den", n.den)}}`;
      case "root":
        return `\\sqrt${n.deg !== undefined ? `[${tags ? `{${slot(n, "deg", n.deg)}}` : slot(n, "deg", n.deg)}]` : ""}{${slot(n, "body", n.body)}}`;
      case "op":
        return `${n.v}${n.lower !== undefined ? `_{${slot(n, "lower", n.lower)}}` : ""}${n.upper !== undefined ? `^{${slot(n, "upper", n.upper)}}` : ""}`;
      case "fence": {
        const body = slot(n, "body", n.body);
        if (PLAIN_FENCE.has(n.l) && PLAIN_FENCE.has(n.r) && isFlat(n.body)) return join([n.l, body, n.r]);
        // \mathopen{} keeps f( as tight with tall brackets as with plain ones.
        return join([`\\mathopen{}\\left${n.l}`, body, `\\right${n.r}`]);
      }
      case "accent":
        return `\\${n.a}{${slot(n, "body", n.body)}}`;
      case "matrix": {
        const lines = n.cells.map((cells, r) => cells.map((cell, c) => slot(n, `c${r}-${c}`, cell)).join(" & "));
        return `\\begin{${n.env}} ${lines.join(" \\\\ ")} \\end{${n.env}}`;
      }
    }
  };

  const write = (r: AnyRow): string =>
    join(
      r.map((n, i) => {
        const tex = one(n);
        if (tags && "id" in n) return `\\htmlData{n=${n.id}}{${tex}}`;
        const before = r[i - 1];
        // A sign at the start, or after another sign, belongs to what follows: -b, = -1.
        const leads = i === 0 || (before.t === "sym" && AIRY.has(before.v));
        if (n.t !== "sym" || !AIRY.has(n.v)) return tex;
        return leads && (n.v === "-" || n.v === "+") ? tex : ` ${tex} `;
      }),
    );

  return write(row);
}

// ------------------------------------------------------------------ reading

type Token = { k: "cmd" | "char" | "open" | "close" | "sup" | "sub" | "amp" | "newline"; v: string };

/** Pasted names that mean the same block. */
const ALIAS: Record<string, string> = {
  "\\le": "\\leq", "\\ge": "\\geq", "\\ne": "\\neq", "\\rightarrow": "\\to", "\\gets": "\\leftarrow", "\\Leftrightarrow": "\\iff", "\\implies": "\\Rightarrow",
  "\\land": "\\wedge", "\\lor": "\\vee", "\\lnot": "\\neg", "\\varnothing": "\\emptyset", "\\dots": "\\ldots", "\\vert": "|", "\\lvert": "|", "\\rvert": "|",
  "\\Vert": "\\|", "\\lVert": "\\|", "\\rVert": "\\|", "\\lbrace": "\\{", "\\rbrace": "\\}", "\\lbrack": "[", "\\rbrack": "]", "\\prime": "'", "\\ast": "*", "\\colon": ":",
  "\\argmax": "\\operatorname*{argmax}", "\\argmin": "\\operatorname*{argmin}", "\\bold": "\\mathbf", "\\bm": "\\boldsymbol", "\\R": "\\mathbb{R}", "\\N": "\\mathbb{N}", "\\Z": "\\mathbb{Z}",
  "\\dfrac": "\\frac", "\\tfrac": "\\frac", "\\cfrac": "\\frac", "\\dbinom": "\\binom", "\\tbinom": "\\binom", "\\textbf": "\\mathbf", "\\textrm": "\\text", "\\mbox": "\\text", "\\operatornamewithlimits": "\\operatorname*",
};
/** Spacing and sizing say nothing about the formula. */
const IGNORED = new Set([
  "\\,", "\\;", "\\:", "\\!", "\\ ", "\\quad", "\\qquad", "\\thinspace", "\\displaystyle", "\\textstyle", "\\limits", "\\nolimits", "\\nonumber",
  "\\big", "\\Big", "\\bigg", "\\Bigg", "\\bigl", "\\bigr", "\\Bigl", "\\Bigr", "\\biggl", "\\biggr", "\\Biggl", "\\Biggr", "\\bigm", "\\Bigm",
]);
const CLOSER: Record<string, FenceMark[]> = {
  "(": [")", "]"], "[": ["]", ")"], "\\{": ["\\}"], "\\langle": ["\\rangle"], "\\lfloor": ["\\rfloor"], "\\lceil": ["\\rceil"],
};
const CLOSERS = new Set<string>(Object.values(CLOSER).flat());

function tokenize(tex: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < tex.length) {
    const ch = tex[i];
    if (ch === "\\") {
      const name = /^\\(?:[a-zA-Z]+\*?|[\s\S])/.exec(tex.slice(i))?.[0] ?? "\\";
      i += name.length;
      out.push(name === "\\\\" ? { k: "newline", v: name } : { k: "cmd", v: name });
      continue;
    }
    i += 1;
    if (/\s|~/.test(ch)) continue;
    out.push({ k: ch === "{" ? "open" : ch === "}" ? "close" : ch === "^" ? "sup" : ch === "_" ? "sub" : ch === "&" ? "amp" : "char", v: ch });
  }
  return out;
}

export type Parsed = { row: StoredRow } | { error: string };

class Unreadable extends Error {}

export function fromLatex(input: string): Parsed {
  if (input.length > C.LATEX_MAX) return { error: `LaTeX terlalu panjang (maksimal ${C.LATEX_MAX} karakter).` };
  const source = input
    .trim()
    .replace(/^\$\$?|\$\$?$/g, "")
    .replace(/^\\\[|\\\]$|^\\\(|\\\)$/g, "")
    .replace(/\\math(?:open|close|bin|rel|ord)\{\}/g, "")
    .replace(/(?<!\\)%.*$/gm, "")
    .trim();
  if (!source) return { error: "Tempel dulu LaTeX-nya." };
  const tokens = tokenize(source);
  const unknown = new Set<string>();
  let at = 0;
  const fail = (message: string): never => {
    throw new Unreadable(message);
  };
  const peek = () => tokens[at] as Token | undefined;
  const alias = (v: string) => ALIAS[v] ?? v;

  /** `{…}` as it was written, for names (\operatorname{softmax}, \mathbb{R}, \begin{cases}). */
  const rawGroup = (): string => {
    if (peek()?.k !== "open") {
      const single = tokens[at++];
      return single?.v ?? "";
    }
    let depth = 0;
    let text = "";
    do {
      const token = tokens[at++];
      if (!token) fail("Ada kurung { } yang tidak ditutup.");
      if (token.k === "open" && depth++ === 0) continue;
      if (token.k === "close" && --depth === 0) break;
      if (token.v !== "\\,") text += token.v;
    } while (depth > 0);
    return text;
  };

  /** One argument: a `{…}` group, or the single thing that follows. */
  const argument = (): StoredRow => {
    const token = peek();
    if (!token) return fail("LaTeX-nya terpotong.");
    if (token.k === "open") {
      at += 1;
      const inner = parseRow((t) => t.k === "close");
      if (peek()?.k !== "close") fail("Ada kurung { } yang tidak ditutup.");
      at += 1;
      return inner;
    }
    return atom();
  };

  const text = (): StoredRow => {
    // Text keeps its spaces, which the tokens have lost: read it from the source again.
    const nth = tokens.slice(0, at).filter((t) => t.k === "cmd" && alias(t.v) === "\\text").length;
    const all = [...source.matchAll(/\\(?:text|textrm|mbox)\s*\{([^{}]*)\}/g)];
    rawGroup();
    const v = cleanText(all[nth - 1]?.[1] ?? "");
    return v.trim() ? [{ t: "text", v }] : [];
  };

  const mark = (): FenceMark => {
    const token = tokens[at++];
    const v = token ? alias(token.v) : "";
    if (token && ["(", ")", "[", "]", "|", ".", "\\{", "\\}", "\\|", "\\langle", "\\rangle", "\\lfloor", "\\rfloor", "\\lceil", "\\rceil"].includes(v)) return v as FenceMark;
    if (v === "<") return "\\langle";
    if (v === ">") return "\\rangle";
    return fail("Kurung setelah \\left atau \\right tidak dikenal.");
  };

  const environment = (): StoredRow => {
    let name = rawGroup();
    if (name === "array") {
      rawGroup();
      name = "matrix";
    }
    if (name === "aligned" || name === "align" || name === "align*") return fail("Rumus beberapa baris (align) belum didukung. Tempel satu baris saja.");
    if (!MATRIX_ENVS.includes(name as MatrixEnv)) return fail(`\\begin{${name}} belum didukung.`);
    const cells: StoredRow[][] = [[]];
    for (;;) {
      const cell = parseRow((t) => t.k === "amp" || t.k === "newline" || (t.k === "cmd" && t.v === "\\end"));
      (cells.at(-1) as StoredRow[]).push(cell);
      const token = tokens[at++];
      if (!token) return fail(`\\begin{${name}} tidak ditutup.`);
      if (token.k === "newline") cells.push([]);
      else if (token.k === "cmd") {
        rawGroup();
        break;
      }
    }
    // A trailing \\ leaves one empty line behind.
    const last = cells.at(-1) as StoredRow[];
    if (cells.length > 1 && last.length === 1 && last[0].length === 0) cells.pop();
    const width = Math.max(...cells.map((r) => r.length));
    if (width > C.MATRIX_MAX || cells.length > C.MATRIX_MAX) return fail(`Matriks maksimal ${C.MATRIX_MAX}×${C.MATRIX_MAX}.`);
    return [{ t: "matrix", env: name as MatrixEnv, cells: cells.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? [])) }];
  };

  const command = (written: string): StoredRow => {
    const v = alias(written);
    if (v === "\\frac" || v === "\\binom") return [{ t: "frac", kind: v === "\\frac" ? "frac" : "binom", num: argument(), den: argument() }];
    if (v === "\\sqrt") {
      let deg: StoredRow | undefined;
      if (peek()?.v === "[") {
        at += 1;
        deg = parseRow((t) => t.v === "]");
        if (peek()?.v !== "]") fail("Derajat akar tidak ditutup dengan ].");
        at += 1;
      }
      return [{ t: "root", body: argument(), ...(deg ? { deg } : {}) }];
    }
    if (v === "\\left") {
      const l = mark();
      const body = parseRow((t) => t.k === "cmd" && t.v === "\\right");
      if (!peek()) fail("\\left tidak punya pasangan \\right.");
      at += 1;
      return [{ t: "fence", l, r: mark(), body }];
    }
    if (v === "\\begin") return environment();
    if (v === "\\text") return text();
    if (v === "\\operatorname" || v === "\\operatorname*") {
      const name = rawGroup();
      const full = `${v}{${name}}`;
      if (isOperator(full)) return [{ t: "op", v: full }];
      if (isSymbol(full)) return [{ t: "sym", v: full }];
      if (isOperator(`\\operatorname*{${name}}`)) return [{ t: "op", v: `\\operatorname*{${name}}` }];
      return /^[A-Za-z]+$/.test(name) ? [{ t: "accent", a: "mathrm", body: [...name].map((c) => ({ t: "sym", v: c })) }] : fail(`${full} belum didukung.`);
    }
    if (/^\\math(bb|cal|frak|scr)$/.test(v)) {
      const name = rawGroup();
      if (isSymbol(`${v}{${name}}`)) return [{ t: "sym", v: `${v}{${name}}` }];
      unknown.add(`${v}{${name}}`);
      return [];
    }
    if (ACCENTS.includes(v.slice(1) as AccentName)) return [{ t: "accent", a: v.slice(1) as AccentName, body: argument() }];
    if (CLOSER[v]) return bracket(v as FenceMark);
    if (isOperator(v)) return [{ t: "op", v }];
    if (isSymbol(v)) return [{ t: "sym", v }];
    unknown.add(written);
    return [];
  };

  /** A plain bracket up to its partner. */
  const bracket = (l: FenceMark): StoredRow => {
    const partners = CLOSER[l];
    const body = parseRow((t) => partners.includes(alias(t.v) as FenceMark));
    const end = tokens[at++];
    if (!end) return fail(`Kurung ${l.replace("\\", "")} tidak ditutup.`);
    return [{ t: "fence", l, r: alias(end.v) as FenceMark, body }];
  };

  const atom = (): StoredRow => {
    const token = tokens[at++];
    if (!token) return fail("LaTeX-nya terpotong.");
    if (token.k === "cmd") return command(token.v);
    if (token.k === "open") {
      at -= 1;
      // {,} is the decimal comma.
      if (tokens[at + 1]?.v === "," && tokens[at + 2]?.k === "close") {
        at += 3;
        return [{ t: "sym", v: "{,}" }];
      }
      return argument();
    }
    if (token.k === "char") {
      if (CLOSER[token.v]) return bracket(token.v as FenceMark);
      if (isSymbol(token.v)) return [{ t: "sym", v: token.v }];
      unknown.add(token.v);
      return [];
    }
    if (token.k === "sup" || token.k === "sub") {
      at -= 1; // a power with nothing under it: an empty base
      return [];
    }
    return fail(token.k === "close" ? "Ada } tanpa pasangan." : `Tanda ${token.v} hanya dipakai di dalam matriks.`);
  };

  const parseRow = (stop: (t: Token) => boolean): StoredRow => {
    const out: StoredRow = [];
    for (;;) {
      const token = peek();
      if (!token || stop(token)) return out;
      if (token.k === "cmd" && IGNORED.has(token.v)) {
        at += 1;
        continue;
      }
      if (token.k === "cmd" && (token.v === "\\right" || token.v === "\\end")) fail(`${token.v} tanpa pasangan.`);
      if (CLOSERS.has(alias(token.v))) fail(`Kurung ${alias(token.v).replace("\\", "")} tanpa pasangan.`);
      let base = atom();
      while (peek()?.k === "cmd" && ["\\limits", "\\nolimits"].includes((peek() as Token).v)) at += 1;
      let sup: StoredRow | undefined;
      let sub: StoredRow | undefined;
      for (;;) {
        const next = peek();
        if (next?.k === "sup") {
          at += 1;
          sup = [...(sup ?? []), ...argument()];
        } else if (next?.k === "sub") {
          at += 1;
          sub = [...(sub ?? []), ...argument()];
        } else break;
      }
      if (sup || sub) {
        const only = base.length === 1 ? base[0] : null;
        if (only?.t === "op" && !only.lower && !only.upper) base = [{ ...only, ...(sub ? { lower: sub } : {}), ...(sup ? { upper: sup } : {}) }];
        else base = [{ t: "script", base, ...(sup ? { sup } : {}), ...(sub ? { sub } : {}) }];
      }
      out.push(...base);
    }
  };

  try {
    const row = parseRow(() => false);
    if (unknown.size > 0) return { error: `Belum dikenal: ${[...unknown].join(", ")}. Hapus atau ganti dulu, lalu tempel lagi.` };
    return row.length > 0 ? { row } : { error: "Tidak ada rumus di dalamnya." };
  } catch (e) {
    if (e instanceof Unreadable) return { error: e.message };
    throw e;
  }
}

// ------------------------------------------------------------------ the symbols of a formula

const LETTER = /^(?:[A-Za-z]|\\ell|\\hbar|\\math(?:bb|cal|frak|scr)\{[A-Z]\})$/;
const GREEK = /^\\(?:var)?(?:alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|rho|sigma|tau|upsilon|phi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega)$/;

/**
 * What needs a meaning: every letter of the formula once, in reading order. A
 * letter with an index or a hat is a quantity of its own (\sigma_x, \hat{y}),
 * and the letters of the index are listed too. Returned as LaTeX.
 */
export function symbolsOf(row: AnyRow): string[] {
  const out: string[] = [];
  const add = (tex: string) => {
    if (!out.includes(tex)) out.push(tex);
  };
  const isLetter = (n: AnyNode | undefined) => n?.t === "sym" && (LETTER.test(n.v) || GREEK.test(n.v));
  const isNamed = (r: AnyRow): boolean => r.length === 1 && (isLetter(r[0]) || (r[0].t === "accent" && isNamed(r[0].body)));
  const walk = (r: AnyRow) => {
    for (const n of r) {
      if (isLetter(n)) add((n as { v: string }).v);
      else if (n.t === "accent" && isNamed(n.body)) add(toLatex([n]));
      else if (n.t === "script" && n.sub !== undefined && n.sub.length > 0 && isNamed(n.base)) {
        add(toLatex([{ t: "script", base: n.base, sub: n.sub } as StoredNode]));
        walk(n.sub);
        if (n.sup) walk(n.sup);
      } else if (!isLeaf(n as StoredNode)) for (const s of slotsOf(n as StoredNode)) walk(s.row);
    }
  };
  walk(row);
  return out;
}


