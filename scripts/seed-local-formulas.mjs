#!/usr/bin/env node
/**
 * Test data for the Ruang Studi's Rumus on the LOCAL stack only (the dev
 * account from local-stack.mjs; the real project is never touched):
 *
 *   node scripts/seed-local-formulas.mjs            add the formulas below (skips names that exist)
 *   node scripts/seed-local-formulas.mjs --reset    remove the dev account's formulas first
 *   node scripts/seed-local-formulas.mjs --banyak   and fill up to 60, for the turning wall
 *   node scripts/seed-local-formulas.mjs --ronde    and rounds of "Susun ulang": good, bad, given up
 *
 * Fields are the dev account's Istilah Teknis domains of the same name, where
 * they exist (node scripts/seed-local-vocab.mjs makes them).
 */
import { createJiti } from "jiti";
import { localStack, signInDev } from "./local-stack.mjs";

const { fromLatex, toLatex } = await createJiti(import.meta.url).import("../src/lib/study/formulas/latex.ts");

const FORMULAS = [
  ["Rata-rata sampel", "Statistika", "\\bar{x}=\\frac{1}{n}\\sum_{i=1}^{n}x_i", "Titik tengah data: jumlah semua nilai dibagi banyaknya.", { n: "banyak data", "x_{i}": "data ke-i" }],
  ["Rumus abc", "Matematika", "x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}", "Akar persamaan kuadrat ax² + bx + c = 0.", { a: "koefisien x²", b: "koefisien x", c: "konstanta" }],
  ["Teorema Bayes", "Statistika", "P(A\\mid B)=\\frac{P(B\\mid A)P(A)}{P(B)}", "Memperbarui peluang A setelah melihat B.", {}],
  ["Softmax", "Machine Learning", "\\sigma(z)_i=\\frac{e^{z_i}}{\\sum_{j}e^{z_j}}", "Mengubah skor menjadi peluang yang jumlahnya 1.", { z: "skor tiap kelas" }],
  ["Energi massa", null, "E=mc^2", "", { E: "energi", m: "massa", c: "laju cahaya" }],
  ["Distribusi normal", "Statistika", "f(x)=\\frac{1}{\\sigma\\sqrt{2\\pi}}e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}}", "Kepadatan peluang sebaran normal.", { "\\mu": "rata-rata", "\\sigma": "simpangan baku" }],
  ["Turunan", "Matematika", "f'(x)=\\lim_{h\\to 0}\\frac{f(x+h)-f(x)}{h}", "Laju perubahan sesaat.", {}],
  ["Entropi", "Machine Learning", "H(X)=-\\sum_{x}p(x)\\log p(x)", "Rata-rata kejutan sebuah peubah acak.", {}],
  ["Rotasi 2D", "Matematika", "R=\\begin{bmatrix}\\cos\\theta&-\\sin\\theta\\\\\\sin\\theta&\\cos\\theta\\end{bmatrix}", "Memutar vektor sebesar θ.", { "\\theta": "sudut putar" }],
  ["Perhatian (attention)", "Machine Learning", "A=\\operatorname{softmax}\\left(\\frac{QK^{T}}{\\sqrt{d_k}}\\right)V", "Bobot dari kemiripan query dan key.", {}],
  ["Varians", "Statistika", "s^2=\\frac{1}{n-1}\\sum_{i=1}^{n}(x_i-\\bar{x})^2", "Rata-rata kuadrat jarak ke rata-rata.", {}],
  ["Teorema Pythagoras", "Matematika", "a^2+b^2=c^2", "", {}],
];

const { url, key } = localStack();
const token = await signInDev({ url, key });
const headers = { apikey: key, authorization: `Bearer ${token}`, "content-type": "application/json", prefer: "return=representation" };
const rest = async (path, init = {}) => {
  const res = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...headers, ...init.headers } });
  const text = await res.text();
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
};

if (process.argv.includes("--reset")) {
  await rest("study_formulas?id=not.is.null", { method: "DELETE" });
  console.log("Rumus akun dev dihapus.");
}
const fields = new Map((await rest("vocab_domains?select=id,name&parent_id=is.null&deleted_at=is.null")).map((d) => [d.name, d.id]));
const known = new Set((await rest("study_formulas?select=name&deleted_at=is.null")).map((x) => x.name));

const list = [...FORMULAS];
if (process.argv.includes("--banyak")) for (let n = list.length; n < 60; n++) list.push([`Deret ke-${n}`, ["Statistika", "Matematika", "Machine Learning", null][n % 4], `S_{${n}}=\\sum_{k=1}^{${n}}k^{${(n % 5) + 1}}`, "", {}]);
let added = 0;
for (const [i, [name, field, latex, meaning, symbols]] of list.entries()) {
  if (known.has(name)) continue;
  const parsed = fromLatex(latex);
  if ("error" in parsed) throw new Error(`${name}: ${parsed.error}`);
  const learned_on = new Date(Date.UTC(2026, 11, 27 - i)).toISOString().slice(0, 10);
  const body = { name, tree: parsed.row, latex: toLatex(parsed.row), meaning, symbols: Object.entries(symbols).map(([tex, m]) => ({ tex, meaning: m })), domain_id: field ? (fields.get(field) ?? null) : null, learned_on };
  await rest("study_formulas", { method: "POST", body: JSON.stringify(body) });
  added += 1;
}
console.log(`${added} rumus baru di akun dev lokal.`);

if (process.argv.includes("--ronde")) {
  // Name, mode, solved, seconds, mistakes, hints, days ago.
  const ROUNDS = [
    ["Rumus abc", "mudah", true, 48, 4, 1, 6],
    ["Rumus abc", "sulit", false, 95, 3, 2, 2],
    ["Softmax", "mudah", true, 41, 1, 0, 4],
    ["Energi massa", "mudah", true, 9, 0, 0, 5],
    ["Energi massa", "sulit", true, 16, 0, 0, 1],
  ];
  const ids = new Map((await rest("study_formulas?select=id,name&deleted_at=is.null")).map((x) => [x.name, x.id]));
  const rounds = ROUNDS.filter(([name]) => ids.has(name)).map(([name, mode, solved, seconds, mistakes, hints, days]) => ({
    formula_id: ids.get(name),
    mode,
    solved,
    seconds,
    mistakes,
    hints,
    played_at: new Date(Date.now() - days * 86400000).toISOString(),
  }));
  await rest("study_formula_plays", { method: "POST", body: JSON.stringify(rounds) });
  console.log(`${rounds.length} ronde contoh.`);
}
