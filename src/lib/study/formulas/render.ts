import katex from "katex";

/**
 * Typeset HTML for formulas. Two doors on purpose: `formulaHtml` takes any
 * LaTeX and lets KaTeX do nothing but maths (no links, no attributes), and
 * `boardHtml` takes what toLatex(tree, { tags: true }) writes, whose ids need
 * KaTeX's `trust`. A tree holds only catalogue symbols (checkTree), so nothing
 * a user typed reaches the second one as markup.
 */
export function formulaHtml(latex: string, display = true): string {
  return katex.renderToString(display ? `\\displaystyle ${latex}` : latex, { throwOnError: false, strict: false, trust: false, output: "htmlAndMathml" });
}

export function boardHtml(taggedLatex: string): string {
  return katex.renderToString(`\\displaystyle ${taggedLatex}`, { throwOnError: false, strict: false, trust: ({ command }) => command === "\\htmlData" || command === "\\htmlClass", output: "html" });
}
