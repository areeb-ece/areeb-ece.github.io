import { unified } from "unified";
import rehypeKatex from "rehype-katex";
import type { Root, Element, ElementContent } from "hast";

/* KaTeX parses the TeX and writes MathML; the browser draws it in Fira Math. So equations
 * match the text, can be selected, and can be read by a screen reader, and KaTeX's own
 * stylesheet and fonts aren't needed. */

/** How many children MathML allows these elements (the rest of the script goes in an <mrow>). */
const ARITY: Record<string, number> = { msub: 2, msup: 2, mover: 2, munder: 2, msubsup: 3, munderover: 3, mfrac: 2, mroot: 2 };

const el = (tagName: string, properties: Record<string, any>, children: ElementContent[]): Element => ({ type: "element", tagName, properties, children });
const elements = (n: Element) => n.children.filter((c): c is Element => c.type === "element");
const textOf = (n: any): string => (n.type === "text" ? n.value : (n.children ?? []).map(textOf).join(""));

/**
 * KaTeX sometimes puts more children in a script element than MathML allows: `f_{\max}`
 * becomes <msub><mi>f</mi><mi>max</mi><mo>⁡</mo></msub>. Firefox rejects that (and its
 * screen-reader maths with it), so the extra children are wrapped into the last slot.
 */
export function fixMathml(node: Root | Element) {
  for (const c of node.children) {
    if (c.type !== "element") continue;
    fixMathml(c);
    const arity = ARITY[c.tagName];
    if (!arity) continue;
    const kids = elements(c);
    if (kids.length > arity) c.children = [...kids.slice(0, arity - 1), el("mrow", {}, kids.slice(arity - 1))];
  }
}

/** Fira Math's bar and brace don't stretch over more than one letter, so CSS draws them
 * (.ol, .ul, .ub and .ob in parts.css). The bar stays in the markup, at no size, for its meaning. */
const DRAWN: Record<string, Record<string, string>> = { mover: { "‾": "ol", "⏞": "ob" }, munder: { "‾": "ul", "⏟": "ub" } };
function drawBars(node: Root | Element) {
  for (const c of node.children) {
    if (c.type !== "element") continue;
    drawBars(c);
    const kids = elements(c);
    const cls = kids.length === 2 && kids[1].tagName === "mo" ? DRAWN[c.tagName]?.[textOf(kids[1]).trim()] : undefined;
    if (!cls) continue;
    const base = el("mrow", { className: [cls] }, [kids[0]]);
    if (cls === "ub" || cls === "ob") Object.assign(c, base); // the label, if any, sits on the element around this one
    else c.children = [base, el("mo", { ...kids[1].properties, className: ["olm"] }, kids[1].children)];
  }
}

/** TeX leaves no space before a sign that starts a formula ("sum $= 13$") or after one that ends it. */
function closeUp(kids: Element[]) {
  if (kids[0]?.tagName === "mo") kids[0].properties.lspace = "0";
  if (kids.at(-1)?.tagName === "mo") kids.at(-1)!.properties.rspace = "0";
}

export interface MathError { message: string; source: string }

const isMath = (c: any, kind: string) => c.tagName === "code" && Array.isArray(c.properties?.className) && c.properties.className.includes(kind);

/**
 * Draws every formula in the tree. `display` wraps a formula that stands on its own lines;
 * `broken` says what to put in place of one KaTeX can't read.
 */
export function renderMath(tree: Root, display: (math: Element) => ElementContent, broken: (e: MathError, display: boolean) => ElementContent) {
  const onOwnLine = new Set<string>();
  const note = (n: any) => (isMath(n, "math-display") ? onOwnLine.add(textOf(n).trim()) : (n.children ?? []).forEach(note));
  note(tree);
  unified().use(rehypeKatex, { throwOnError: false, errorColor: "currentColor", strict: "ignore", output: "mathml" } as any).runSync(tree);
  const visit = (node: Root | Element) => {
    node.children = node.children.map((c: any): any => {
      if (c.type !== "element") return c;
      const cls: string[] = Array.isArray(c.properties?.className) ? c.properties.className : [];
      if (cls.includes("katex-error")) {
        const source = textOf(c).trim();
        return broken({ message: String(c.properties.title ?? "").replace(/^(ParseError: |KaTeX parse error: )+/, ""), source }, onOwnLine.has(source));
      }
      // <span class="katex"><math><semantics><mrow>…</mrow><annotation>TeX</annotation></semantics></math></span> → <math>
      if (cls.includes("katex")) {
        const math = elements(c).find((m) => m.tagName === "math")!;
        const sem = elements(math)[0];
        if (sem?.tagName === "semantics") math.children = elements(sem).slice(0, 1);
        fixMathml(math);
        drawBars(math);
        const row = elements(math)[0];
        if (row) closeUp(elements(row));
        return math.properties.display === "block" ? display(math) : math;
      }
      visit(c);
      return c;
    }) as any;
  };
  visit(tree);
}

export const hasMath = (n: any): boolean => n.type === "math" || n.type === "inlineMath" || (n.children ?? []).some(hasMath);
