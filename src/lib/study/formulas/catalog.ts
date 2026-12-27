/**
 * The inventory of the crafting table: every block, its tab, and the words
 * that find it (Indonesian, English, and its LaTeX name). Also the list of
 * symbols a formula may hold: checkTree and the LaTeX reader know a symbol
 * only if it is here.
 */

import { normalizeSearch } from "../../utils";
import type { AccentName, FenceMark, MatrixEnv, StoredNode, StoredRow } from "./tree";

export type TabId = "angka" | "operasi" | "relasi" | "yunani" | "struktur" | "kalkulus" | "himpunan" | "statistika" | "matriks" | "panah" | "fungsi";

/** What a block is: its colour on the table (globals.css, .craft-block[data-kind]). */
export type BlockKind = "angka" | "huruf" | "operasi" | "relasi" | "yunani" | "struktur" | "besar" | "himpunan" | "panah" | "fungsi";

export const TABS: readonly { id: TabId; label: string }[] = [
  { id: "angka", label: "Angka & huruf" },
  { id: "operasi", label: "Operasi" },
  { id: "relasi", label: "Relasi" },
  { id: "yunani", label: "Yunani" },
  { id: "struktur", label: "Struktur" },
  { id: "kalkulus", label: "Kalkulus" },
  { id: "himpunan", label: "Himpunan & logika" },
  { id: "statistika", label: "Statistika & ML" },
  { id: "matriks", label: "Matriks & vektor" },
  { id: "panah", label: "Panah" },
  { id: "fungsi", label: "Fungsi" },
];

export type Block = {
  id: string;
  /** Its name in Indonesian: tooltip and screen readers. */
  label: string;
  /** More words that find it. */
  keys: string;
  kind: BlockKind;
  tabs: TabId[];
  make: StoredRow;
};

// ------------------------------------------------------------------ short hands

const s = (v: string): StoredNode => ({ t: "sym", v });
const row = (...vs: (string | StoredNode)[]): StoredRow => vs.map((v) => (typeof v === "string" ? s(v) : v));
const sup = (base: StoredRow, p: StoredRow): StoredNode => ({ t: "script", base, sup: p });
const sub = (base: StoredRow, i: StoredRow): StoredNode => ({ t: "script", base, sub: i });
const frac = (num: StoredRow, den: StoredRow): StoredNode => ({ t: "frac", kind: "frac", num, den });
const op = (v: string, lower?: StoredRow, upper?: StoredRow): StoredNode => ({ t: "op", v, ...(lower ? { lower } : {}), ...(upper ? { upper } : {}) });
const fence = (body: StoredRow, l: FenceMark = "(", r: FenceMark = ")"): StoredNode => ({ t: "fence", l, r, body });
const accent = (a: AccentName, body: StoredRow = []): StoredNode => ({ t: "accent", a, body });
const matrix = (env: MatrixEnv, rows: number, columns: number): StoredNode => ({
  t: "matrix",
  env,
  cells: Array.from({ length: rows }, () => Array.from({ length: columns }, () => [])),
});

// ------------------------------------------------------------------ the blocks

const blocks: Block[] = [];
const add = (tabs: TabId | TabId[], kind: BlockKind, list: [make: string | StoredRow, label: string, keys?: string][]) => {
  for (const [make, label, keys = ""] of list) {
    const made = typeof make === "string" ? [s(make)] : make;
    blocks.push({ id: "", label, keys, kind, tabs: Array.isArray(tabs) ? tabs : [tabs], make: made });
  }
};

// Angka & huruf
add("angka", "angka", [..."0123456789"].map((d) => [d, `angka ${d}`, "number digit"]));
add("angka", "angka", [
  [".", "titik desimal", "decimal point dot"],
  ["{,}", "koma desimal", "decimal comma"],
]);
add("angka", "huruf", [..."abcdefghijklmnopqrstuvwxyz"].map((l) => [l, `huruf ${l}`, "letter variabel variable"]));
add("angka", "huruf", [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((l) => [l, `huruf besar ${l}`, "letter kapital capital variabel"]));
add("angka", "huruf", [
  ["\\ell", "ell", "l kecil script"],
  ["\\hbar", "h bar", "planck reduced konstanta"],
]);

// Operasi
add("operasi", "operasi", [
  ["+", "tambah", "plus jumlah add"],
  ["-", "kurang", "minus negatif subtract"],
  ["\\pm", "plus minus", "kurang lebih"],
  ["\\mp", "minus plus"],
  ["\\times", "kali silang", "perkalian multiply cross product"],
  ["\\cdot", "kali titik", "perkalian dot product multiply"],
  ["\\div", "bagi", "pembagian divide"],
  ["/", "garis miring", "per bagi slash"],
  ["*", "bintang", "asterisk konvolusi convolution"],
  ["\\star", "bintang kecil", "star korelasi"],
  ["\\circ", "komposisi", "lingkaran bundaran composition derajat degree"],
  ["\\odot", "kali elemen", "hadamard elementwise titik dalam lingkaran"],
  ["\\oplus", "tambah lingkaran", "xor direct sum"],
  ["\\ominus", "kurang lingkaran", "minus lingkaran"],
  ["\\otimes", "kali lingkaran", "tensor kronecker"],
  ["\\bullet", "bulatan", "bullet titik tebal"],
  ["!", "faktorial", "factorial seru"],
  ["\\%", "persen", "percent"],
  ["\\dagger", "belati", "dagger adjoint"],
  [",", "koma", "comma pemisah"],
  [";", "titik koma", "semicolon"],
  [":", "titik dua", "colon"],
  ["\\ldots", "titik-titik bawah", "dots elipsis dan seterusnya"],
  ["\\cdots", "titik-titik tengah", "dots elipsis dan seterusnya"],
]);

// Relasi
add("relasi", "relasi", [
  ["=", "sama dengan", "equal"],
  ["\\neq", "tidak sama dengan", "not equal beda"],
  ["<", "kurang dari", "lebih kecil less than"],
  [">", "lebih dari", "lebih besar greater than"],
  ["\\leq", "kurang dari atau sama dengan", "lebih kecil less equal le maksimal"],
  ["\\geq", "lebih dari atau sama dengan", "lebih besar greater equal ge minimal"],
  ["\\ll", "jauh lebih kecil", "much less"],
  ["\\gg", "jauh lebih besar", "much greater"],
  ["\\approx", "kira-kira", "hampir sama approximately"],
  ["\\sim", "berdistribusi", "mirip tilde similar distributed sebanding"],
  ["\\simeq", "mirip atau sama", "similar equal"],
  ["\\cong", "kongruen", "congruent isomorfik"],
  ["\\equiv", "ekuivalen", "identik equivalent modulo"],
  ["\\propto", "sebanding dengan", "proportional proporsional"],
  ["\\triangleq", "didefinisikan sebagai", "definition segitiga sama dengan"],
  ["\\coloneqq", "didefinisikan (:=)", "define assignment titik dua sama dengan"],
  ["\\doteq", "sama dengan bertitik", "limit mendekati"],
  ["\\mid", "dengan syarat", "bersyarat given conditional garis tegak membagi"],
  ["|", "garis tegak", "bar pipe vertical"],
  ["\\nmid", "tidak membagi", "not divides"],
  ["\\parallel", "sejajar", "parallel divergensi kl"],
  ["\\perp", "tegak lurus", "perpendicular ortogonal bebas independent"],
  ["\\prec", "mendahului", "precedes"],
  ["\\succ", "setelah", "succeeds"],
  ["\\preceq", "mendahului atau sama", "precedes semidefinit negatif"],
  ["\\succeq", "setelah atau sama", "succeeds semidefinit positif"],
]);

// Yunani
const GREEK: [string, string, string?][] = [
  ["\\alpha", "alfa", "alpha laju belajar learning rate"],
  ["\\beta", "beta"],
  ["\\gamma", "gama", "gamma"],
  ["\\delta", "delta"],
  ["\\epsilon", "epsilon"],
  ["\\varepsilon", "epsilon (varian)", "galat error"],
  ["\\zeta", "zeta"],
  ["\\eta", "eta", "laju belajar learning rate"],
  ["\\theta", "teta", "theta parameter sudut"],
  ["\\vartheta", "teta (varian)", "theta"],
  ["\\iota", "iota"],
  ["\\kappa", "kapa", "kappa"],
  ["\\lambda", "lamda", "lambda eigen nilai"],
  ["\\mu", "mu", "mean rata-rata"],
  ["\\nu", "nu"],
  ["\\xi", "xi"],
  ["\\pi", "pi", "3.14 lingkaran"],
  ["\\rho", "rho", "ro korelasi massa jenis"],
  ["\\sigma", "sigma kecil", "simpangan baku standar deviasi standard deviation"],
  ["\\varsigma", "sigma akhir"],
  ["\\tau", "tau"],
  ["\\upsilon", "upsilon"],
  ["\\phi", "fi", "phi"],
  ["\\varphi", "fi (varian)", "phi"],
  ["\\chi", "ki", "chi kuadrat"],
  ["\\psi", "psi"],
  ["\\omega", "omega kecil", "frekuensi sudut"],
  ["\\Gamma", "gama besar", "gamma fungsi"],
  ["\\Delta", "delta besar", "selisih perubahan difference diskriminan"],
  ["\\Theta", "teta besar", "theta"],
  ["\\Lambda", "lamda besar", "lambda"],
  ["\\Xi", "xi besar"],
  ["\\Pi", "pi besar"],
  ["\\Sigma", "sigma besar", "kovarians covariance"],
  ["\\Upsilon", "upsilon besar"],
  ["\\Phi", "fi besar", "phi cdf normal"],
  ["\\Psi", "psi besar"],
  ["\\Omega", "omega besar", "ruang sampel ohm"],
];
add("yunani", "yunani", GREEK);

// Struktur
add("struktur", "struktur", [
  [[sup([], [])], "pangkat", "power eksponen superscript atas ^"],
  [[sub([], [])], "indeks", "subscript bawah _ index"],
  [[{ t: "script", base: [], sup: [], sub: [] }], "pangkat dan indeks", "superscript subscript"],
  [[sup([], row("2"))], "kuadrat", "pangkat dua square"],
  [[sup([], row("3"))], "kubik", "pangkat tiga cube"],
  [[frac([], [])], "pecahan", "bagi per fraction garis pecahan"],
  [[{ t: "root", body: [] }], "akar kuadrat", "akar sqrt square root"],
  [[{ t: "root", body: [], deg: [] }], "akar pangkat n", "akar root nth"],
  [[{ t: "root", body: [], deg: row("3") }], "akar pangkat tiga", "akar kubik cube root"],
  [[fence([])], "kurung", "kurung biasa parentheses bracket"],
  [[fence([], "[", "]")], "kurung siku", "square bracket interval"],
  [[fence([], "\\{", "\\}")], "kurung kurawal", "brace himpunan set"],
  [[fence([], "|", "|")], "nilai mutlak", "absolute value kardinalitas determinan"],
  [[fence([], "\\|", "\\|")], "norma", "norm panjang vektor"],
  [[fence([], "\\langle", "\\rangle")], "kurung sudut", "inner product hasil kali dalam angle"],
  [[fence([], "\\lfloor", "\\rfloor")], "pembulatan ke bawah", "floor lantai"],
  [[fence([], "\\lceil", "\\rceil")], "pembulatan ke atas", "ceil ceiling atap"],
  [[fence([], "(", "]")], "interval (a, b]", "setengah terbuka half open"],
  [[fence([], "[", ")")], "interval [a, b)", "setengah terbuka half open"],
  [[{ t: "script", base: [fence([], ".", "|")], sup: [], sub: [] }], "dievaluasi di", "evaluasi batas evaluated at garis tegak"],
  [[{ t: "frac", kind: "binom", num: [], den: [] }], "kombinasi", "binomial koefisien n pilih k choose"],
  [[accent("hat")], "topi", "hat taksiran estimasi prediksi"],
  [[accent("bar")], "garis atas pendek", "bar rata-rata mean"],
  [[accent("overline")], "garis atas panjang", "overline konjugat komplemen"],
  [[accent("vec")], "panah vektor", "vec vector"],
  [[accent("tilde")], "tilde di atas", "gelombang"],
  [[accent("dot")], "titik di atas", "dot turunan waktu"],
  [[accent("ddot")], "dua titik di atas", "ddot turunan kedua waktu"],
  [[accent("check")], "centang di atas", "check caron"],
  [[accent("widehat")], "topi lebar", "widehat"],
  [[accent("widetilde")], "tilde lebar", "widetilde"],
  [[accent("underline")], "garis bawah", "underline"],
  [[accent("mathrm")], "huruf tegak", "mathrm roman nama"],
  [[accent("mathsf")], "huruf sans", "mathsf sans serif"],
  [[{ t: "text", v: "teks" }], "teks", "text kata tulisan jika if otherwise"],
]);
add(["struktur", "matriks"], "struktur", [
  [[accent("mathbf")], "huruf tebal", "bold mathbf vektor matriks"],
  [[accent("boldsymbol")], "simbol tebal", "bold boldsymbol yunani"],
  [[sup([], row("-", "1"))], "invers", "inverse pangkat minus satu balikan"],
  [[sup([], row("\\top"))], "transpos", "transpose putar matriks"],
]);

// Kalkulus
add("kalkulus", "besar", [
  [[op("\\sum")], "jumlah (sigma)", "sum total penjumlahan notasi sigma"],
  [[op("\\sum", row("i", "=", "1"), row("n"))], "jumlah i = 1 sampai n", "sum sigma total penjumlahan"],
  [[op("\\prod")], "hasil kali", "product perkalian pi"],
  [[op("\\int")], "integral", "integral tak tentu"],
  [[op("\\int", [], [])], "integral tentu", "definite batas"],
  [[op("\\iint")], "integral lipat dua", "double"],
  [[op("\\iiint")], "integral lipat tiga", "triple"],
  [[op("\\oint")], "integral tertutup", "contour lintasan"],
  [[op("\\lim", [])], "limit", "lim mendekati"],
  [[op("\\limsup", [])], "limit superior", "limsup"],
  [[op("\\liminf", [])], "limit inferior", "liminf"],
]);
add("kalkulus", "operasi", [
  ["\\partial", "turunan parsial", "partial derivative round d"],
  ["\\nabla", "nabla (gradien)", "gradient del divergensi curl"],
  ["'", "aksen turunan", "prime turunan pertama petik"],
  ["\\infty", "tak hingga", "infinity"],
]);
add("kalkulus", "struktur", [
  [[frac(row("d"), row("d", "x"))], "turunan d/dx", "derivative diferensial"],
  [[frac(row("d", "y"), row("d", "x"))], "dy/dx", "turunan derivative"],
  [[frac(row("d"), row("d", "t"))], "turunan terhadap waktu d/dt", "derivative time"],
  [[frac([sup(row("d"), row("2")), s("y")], [s("d"), sup(row("x"), row("2"))])], "turunan kedua", "second derivative"],
  [[frac(row("\\partial"), row("\\partial", "x"))], "turunan parsial ∂/∂x", "partial derivative"],
  [[frac(row("\\partial", "f"), row("\\partial", "x"))], "∂f/∂x", "partial derivative turunan parsial gradien"],
  [[frac(row("\\partial", "L"), row("\\partial", "w"))], "gradien loss ∂L/∂w", "partial derivative backpropagation bobot"],
]);
add("kalkulus", "huruf", [
  [row("d", "x"), "diferensial dx", "integral"],
  [row("d", "t"), "diferensial dt", "integral waktu"],
]);

// Himpunan & logika
add("himpunan", "himpunan", [
  ["\\in", "anggota dari", "element elemen in"],
  ["\\notin", "bukan anggota", "not element"],
  ["\\ni", "memuat", "contains"],
  ["\\subset", "himpunan bagian", "subset"],
  ["\\subseteq", "himpunan bagian atau sama", "subset"],
  ["\\supset", "memuat himpunan", "superset"],
  ["\\supseteq", "memuat himpunan atau sama", "superset"],
  ["\\cup", "gabungan", "union"],
  ["\\cap", "irisan", "intersection"],
  ["\\setminus", "selisih himpunan", "difference minus"],
  ["\\complement", "komplemen", "complement"],
  ["\\emptyset", "himpunan kosong", "empty set"],
  [[op("\\bigcup")], "gabungan besar", "union"],
  [[op("\\bigcap")], "irisan besar", "intersection"],
  ["\\forall", "untuk semua", "for all setiap"],
  ["\\exists", "ada", "exists terdapat"],
  ["\\nexists", "tidak ada", "not exists"],
  ["\\neg", "negasi", "not bukan tidak"],
  ["\\wedge", "dan", "and konjungsi"],
  ["\\vee", "atau", "or disjungsi"],
  ["\\vdash", "dapat dibuktikan", "proves turnstile"],
  ["\\models", "memenuhi", "models entails"],
  ["\\therefore", "jadi", "therefore maka"],
  ["\\because", "karena", "because"],
  ["\\bot", "kontradiksi", "false salah bottom"],
  ["\\top", "tautologi / transpos", "true benar top transpose"],
  ["\\aleph", "alef", "kardinalitas"],
  ["\\mathbb{N}", "bilangan asli", "natural numbers"],
  ["\\mathbb{Z}", "bilangan bulat", "integers"],
  ["\\mathbb{Q}", "bilangan rasional", "rational"],
  ["\\mathbb{R}", "bilangan real", "real numbers"],
  ["\\mathbb{C}", "bilangan kompleks", "complex numbers"],
]);
add("himpunan", "struktur", [
  [[fence([s("x"), s("\\mid")], "\\{", "\\}")], "himpunan dengan syarat", "set builder x sedemikian sehingga"],
]);

// Statistika & ML
add("statistika", "huruf", [
  [[accent("bar", row("x"))], "rata-rata sampel", "x bar mean"],
  [[accent("hat", row("y"))], "prediksi y", "y hat topi estimasi"],
  [[accent("hat", row("\\theta"))], "taksiran parameter", "theta hat estimator"],
  [[sup(row("s"), row("2"))], "variansi sampel", "s kuadrat variance ragam"],
  [[sup(row("\\sigma"), row("2"))], "variansi", "sigma kuadrat variance ragam"],
  [[sup(row("\\chi"), row("2"))], "khi kuadrat", "chi square"],
  [[sub(row("H"), row("0"))], "hipotesis nol", "null hypothesis"],
  [[sub(row("H"), row("1"))], "hipotesis alternatif", "alternative hypothesis"],
  ["\\mathcal{N}", "distribusi normal", "gaussian normal distribution"],
  ["\\mathcal{U}", "distribusi seragam", "uniform distribution"],
  ["\\mathcal{L}", "loss / likelihood", "fungsi rugi lagrangian"],
  ["\\mathcal{D}", "himpunan data", "dataset data"],
  ["\\mathcal{O}", "kompleksitas", "big o notasi"],
  ["\\mathcal{X}", "ruang masukan", "input space"],
  ["\\mathcal{Y}", "ruang keluaran", "output space"],
  ["\\mathcal{F}", "transformasi fourier", "fourier keluarga fungsi"],
]);
add("statistika", "fungsi", [
  [["P"].map(s).concat(fence([])), "peluang P( )", "probability probabilitas"],
  [[s("P"), fence([s("A"), s("\\mid"), s("B")])], "peluang bersyarat P(A|B)", "conditional probability bayes"],
  [[s("\\mathbb{E}"), fence([], "[", "]")], "nilai harapan E[ ]", "expectation ekspektasi mean"],
  [[s("\\operatorname{Var}"), fence([])], "variansi Var( )", "variance ragam"],
  [[s("\\operatorname{Cov}"), fence([])], "kovarians Cov( )", "covariance"],
  [[s("\\operatorname{softmax}"), fence([])], "softmax", "aktivasi activation"],
  [[s("\\operatorname{ReLU}"), fence([])], "ReLU", "aktivasi activation rectified"],
  [[s("\\operatorname{MSE}")], "galat kuadrat rata-rata", "mse mean squared error"],
  [[s("\\operatorname{KL}")], "divergensi KL", "kullback leibler"],
]);
add(["statistika", "fungsi"], "besar", [
  [[op("\\operatorname*{argmax}", [])], "argmax", "argumen maksimum"],
  [[op("\\operatorname*{argmin}", [])], "argmin", "argumen minimum optimasi"],
  [[op("\\max", [])], "maksimum", "max terbesar"],
  [[op("\\min", [])], "minimum", "min terkecil"],
  [[op("\\sup", [])], "supremum", "sup batas atas terkecil"],
  [[op("\\inf", [])], "infimum", "inf batas bawah terbesar"],
]);

// Matriks & vektor
add("matriks", "struktur", [
  [[matrix("bmatrix", 2, 2)], "matriks 2×2", "matrix kurung siku"],
  [[matrix("bmatrix", 3, 3)], "matriks 3×3", "matrix kurung siku"],
  [[matrix("pmatrix", 2, 2)], "matriks 2×2 kurung biasa", "matrix parentheses"],
  [[matrix("vmatrix", 2, 2)], "determinan 2×2", "determinant"],
  [[matrix("bmatrix", 2, 1)], "vektor kolom 2", "column vector"],
  [[matrix("bmatrix", 3, 1)], "vektor kolom 3", "column vector"],
  [[matrix("bmatrix", 1, 3)], "vektor baris", "row vector"],
  [[matrix("cases", 2, 2)], "fungsi bersyarat", "cases sepotong piecewise kurawal"],
  [[sub([fence([], "\\|", "\\|")], row("2"))], "norma L2", "norm euclidean panjang vektor"],
]);
add("matriks", "huruf", [
  [[accent("mathbf", row("x"))], "vektor x", "bold tebal"],
  [[accent("mathbf", row("w"))], "vektor bobot w", "bold tebal weight"],
  [[accent("mathbf", row("A"))], "matriks A", "bold tebal"],
  [[accent("mathbf", row("I"))], "matriks identitas", "identity bold"],
  [[sup([accent("mathbf", row("A"))], row("\\top"))], "A transpos", "transpose"],
  [[sup([accent("mathbf", row("A"))], row("-", "1"))], "A invers", "inverse"],
]);
add("matriks", "operasi", [
  ["\\vdots", "titik-titik tegak", "dots vertikal"],
  ["\\ddots", "titik-titik miring", "dots diagonal"],
]);

// Panah
add("panah", "panah", [
  ["\\to", "panah kanan", "arrow right menuju rightarrow"],
  ["\\leftarrow", "panah kiri", "arrow left gets diperbarui"],
  ["\\leftrightarrow", "panah dua arah", "arrow both"],
  ["\\Rightarrow", "maka (implikasi)", "implies arrow panah kanan ganda"],
  ["\\Leftarrow", "implikasi balik", "arrow panah kiri ganda"],
  ["\\iff", "jika dan hanya jika", "biimplikasi if and only if panah"],
  ["\\mapsto", "dipetakan ke", "maps to arrow panah"],
  ["\\longrightarrow", "panah kanan panjang", "arrow reaksi"],
  ["\\uparrow", "panah atas", "arrow up naik"],
  ["\\downarrow", "panah bawah", "arrow down turun"],
  ["\\nearrow", "panah kanan atas", "arrow naik"],
  ["\\searrow", "panah kanan bawah", "arrow turun"],
  ["\\rightleftharpoons", "kesetimbangan", "reaksi bolak-balik equilibrium"],
  ["\\hookrightarrow", "panah kait", "arrow inklusi injektif"],
]);

// Fungsi
add("fungsi", "fungsi", [
  ["\\sin", "sinus", "sin trigonometri"],
  ["\\cos", "kosinus", "cos trigonometri"],
  ["\\tan", "tangen", "tan trigonometri"],
  ["\\cot", "kotangen", "cot trigonometri"],
  ["\\sec", "sekan", "sec trigonometri"],
  ["\\csc", "kosekan", "csc trigonometri"],
  ["\\arcsin", "arcus sinus", "invers sin"],
  ["\\arccos", "arcus kosinus", "invers cos"],
  ["\\arctan", "arcus tangen", "invers tan"],
  ["\\sinh", "sinus hiperbolik", "sinh"],
  ["\\cosh", "kosinus hiperbolik", "cosh"],
  ["\\tanh", "tangen hiperbolik", "tanh aktivasi"],
  ["\\log", "logaritma", "log"],
  ["\\ln", "logaritma natural", "ln alami"],
  ["\\exp", "eksponensial", "exp e pangkat"],
  ["\\det", "determinan", "det matriks"],
  ["\\dim", "dimensi", "dim"],
  ["\\ker", "kernel", "ker inti"],
  ["\\gcd", "FPB", "gcd faktor persekutuan terbesar"],
  ["\\deg", "derajat", "degree polinom"],
  ["\\operatorname{tr}", "trace", "tr teras jejak matriks"],
  ["\\operatorname{rank}", "rank", "peringkat matriks"],
  ["\\operatorname{diag}", "diagonal", "diag matriks"],
  ["\\operatorname{sign}", "tanda", "sign signum"],
  ["\\operatorname{erf}", "fungsi galat", "erf error function"],
  ["\\bmod", "sisa bagi", "mod modulo"],
]);
add("fungsi", "fungsi", [
  [[sub(row("\\log"), row("2"))], "logaritma basis 2", "log bit entropi"],
  [[sub(row("\\log"), [])], "logaritma basis …", "log basis"],
  [[sup(row("e"), [])], "e pangkat", "eksponensial exp"],
  [[s("f"), fence(row("x"))], "f(x)", "fungsi function"],
]);

// ------------------------------------------------------------------ ids and lookups

/** A block's id says what it makes, so the hotbar still finds it after the catalogue changes. */
const idOf = (make: StoredRow): string => {
  const one = (n: StoredNode): string => {
    switch (n.t) {
      case "sym":
        return n.v;
      case "text":
        return `"${n.v}"`;
      case "script":
        return `script(${rowId(n.base)}${n.sup ? `^${rowId(n.sup)}` : ""}${n.sub ? `_${rowId(n.sub)}` : ""})`;
      case "frac":
        return `${n.kind}(${rowId(n.num)}/${rowId(n.den)})`;
      case "root":
        return `root(${rowId(n.body)}${n.deg ? `,${rowId(n.deg)}` : ""})`;
      case "op":
        return `${n.v}${n.lower ? `_${rowId(n.lower)}` : ""}${n.upper ? `^${rowId(n.upper)}` : ""}`;
      case "fence":
        return `${n.l}${rowId(n.body)}${n.r}`;
      case "accent":
        return `${n.a}(${rowId(n.body)})`;
      case "matrix":
        return `${n.env}(${n.cells.length}x${n.cells[0].length})`;
    }
  };
  const rowId = (r: StoredRow) => `[${r.map(one).join(" ")}]`;
  return make.length === 1 ? one(make[0]) : rowId(make);
};

for (const b of blocks) b.id = idOf(b.make);

export const BLOCKS: readonly Block[] = blocks;
const BY_ID = new Map(blocks.map((b) => [b.id, b]));
export const blockById = (id: string): Block | undefined => BY_ID.get(id);
export const blocksIn = (tab: TabId): Block[] => blocks.filter((b) => b.tabs.includes(tab));

/** Symbols and big operators: every one a block is made of. */
const symbols = new Set<string>(["'"]);
const operators = new Set<string>();
const KIND_OF = new Map<string, BlockKind>();
const LABEL_OF = new Map<string, string>();
{
  const walk = (r: StoredRow) => {
    for (const n of r) {
      if (n.t === "sym") symbols.add(n.v);
      else if (n.t === "op") operators.add(n.v);
      if (n.t === "script") [n.base, n.sup, n.sub].forEach((x) => x && walk(x));
      else if (n.t === "frac") [n.num, n.den].forEach(walk);
      else if (n.t === "root") [n.body, n.deg].forEach((x) => x && walk(x));
      else if (n.t === "op") [n.lower, n.upper].forEach((x) => x && walk(x));
      else if (n.t === "fence" || n.t === "accent") walk(n.body);
      else if (n.t === "matrix") n.cells.flat().forEach(walk);
    }
  };
  for (const b of blocks) {
    walk(b.make);
    const only = b.make.length === 1 ? b.make[0] : null;
    if (only && (only.t === "sym" || only.t === "op")) {
      if (!KIND_OF.has(only.v)) KIND_OF.set(only.v, b.kind);
      if (!LABEL_OF.has(only.v)) LABEL_OF.set(only.v, b.label);
    }
  }
}

/** Blackboard, script and fraktur capitals are all allowed, not only the ones with a block of their own. */
const LETTER_FACE = /^\\math(bb|cal|frak|scr)\{[A-Z]\}$/;

export const isSymbol = (v: string): boolean => symbols.has(v) || LETTER_FACE.test(v);
export const isOperator = (v: string): boolean => operators.has(v);

export const symbolLabel = (v: string): string => LABEL_OF.get(v) ?? (LETTER_FACE.test(v) ? `huruf ${v.at(-2)}` : v);

/** The colour family of a node: its block's, or what its shape says. */
export function kindOf(node: { t: string; v?: string }): BlockKind {
  if (node.t === "sym" || node.t === "op") {
    const known = KIND_OF.get(node.v ?? "");
    if (known) return known;
    return node.t === "op" ? "besar" : "huruf";
  }
  return "struktur";
}

// ------------------------------------------------------------------ search

const HAY = new Map(blocks.map((b) => [b, normalizeSearch(`${b.label} ${b.keys} ${b.tabs.join(" ")}`)]));

/** LaTeX names inside a block: "\\frac", "sqrt", "alpha". */
const TEX_NAMES: Partial<Record<StoredNode["t"], string>> = { frac: "frac dfrac", root: "sqrt", matrix: "matrix begin", text: "text" };
const TEX = new Map(
  blocks.map((b) => [b, b.make.map((n) => (n.t === "sym" || n.t === "op" ? n.v : n.t === "accent" ? n.a : n.t === "frac" && n.kind === "binom" ? "binom" : (TEX_NAMES[n.t] ?? ""))).join(" ")]),
);

/**
 * Blocks for a search, best first: an exact symbol or LaTeX name, then a name
 * that starts with the words, then any block where every word occurs.
 */
export function searchBlocks(query: string, max: number): Block[] {
  const raw = query.trim();
  if (!raw) return [];
  const tex = raw.replace(/^\\/, "");
  const words = normalizeSearch(raw).split(/\s+/).filter(Boolean);
  const scored: { b: Block; score: number; i: number }[] = [];
  blocks.forEach((b, i) => {
    const hay = HAY.get(b) as string;
    const names = (TEX.get(b) as string).split(" ").map((x) => x.replace(/^\\/, ""));
    let score = 0;
    // One letter means that letter, in its own case.
    if (names.length === 1 && names[0] === tex) score = 100;
    else if (raw.startsWith("\\")) score = names.some((n) => n.startsWith(tex)) ? 80 - Math.min(20, names[0].length) : 0;
    else if (words.length > 0 && words.every((w) => hay.includes(w))) {
      const label = normalizeSearch(b.label);
      score = label === words.join(" ") ? 95 : label.startsWith(words[0]) ? 70 : hay.split(" ").some((h) => h.startsWith(words[0])) ? 50 : 20;
    } else if (tex.length > 1 && names.some((n) => n.startsWith(tex))) score = 60;
    if (score > 0) scored.push({ b, score, i });
  });
  return scored.sort((a, b) => b.score - a.score || a.i - b.i).slice(0, max).map((x) => x.b);
}
