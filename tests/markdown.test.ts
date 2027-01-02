import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { headingsOf, renderInline, renderMarkdown, type RenderDeps } from "../src/lib/markdown/pipeline.ts";
import { codeBlock, loadHighlighter, LANGS } from "../src/lib/markdown/shiki.ts";
import { parseMeta } from "../src/lib/markdown/meta.ts";
import { renderWavedrom } from "../src/lib/markdown/wavedrom.ts";
import { parseRelaxedJson } from "../src/lib/markdown/relaxed-json.ts";
import { splitFrontmatter } from "../src/lib/frontmatter.ts";
import type { Page } from "../src/lib/tree.ts";

before(() => loadHighlighter());

const deps = (over: Partial<RenderDeps> = {}): RenderDeps => ({
  file: "content/t/index.md",
  dir: "content/t",
  url: "/t/",
  reserved: ["prereqflow"],
  findPage: (slug) => ({ slug, url: `/${slug}/`, fm: { title: slug } }) as unknown as Page,
  image: (p) => ({ src: `/${p}`, width: 1000, height: 1000 }),
  code: (c, l, m) => codeBlock(c, l, m),
  diagram: (kind, src) => (kind === "wavedrom" ? renderWavedrom(src) : { svg: `<svg viewBox="0 0 700 90" width="100%"></svg>` }),
  ...over,
});
const draw = (md: string, over: Partial<RenderDeps> = {}) => renderMarkdown(md, deps(over)).map((b) => b.html).join("\n");

test("kitchen sink: every feature is drawn, and no words are dropped", () => {
  const raw = readFileSync(join(import.meta.dirname, "..", "content/_kitchen-sink/index.md"), "utf8");
  const { body } = splitFrontmatter(raw);
  const html = draw(body);
  const seen = new Set(html.replace(/<[^>]+>/g, " ").concat([...html.matchAll(/ alt="([^"]*)"/g)].map((m) => ` ${m[1]}`).join("")).match(/[\p{L}\p{N}]+/gu));
  const plain = body
    .replace(/```(mermaid|wavedrom)[\s\S]*?```|\$\$[\s\S]*?\$\$|\$[^$\n]+\$/g, "") // drawn, not written
    .replace(/^```.*$|^:::.*$|^::.*$|^\s*\d+\. |\[\^\w+\]|\]\([^)]*\)(\{[^}]*\})?|\{[^}\n]*\}$|<[^>]+>/gm, " ");
  assert.deepEqual([...new Set(plain.match(/[\p{L}\p{N}]+/gu))].filter((w) => !seen.has(w)), []);
  for (const needle of ["<math", "Broken", 'figure class="code"', "bleed mermaid", "bleed wavedrom", 'class="note"', 'class="note warn"', 'class="line"', 'class="acts"', "<figcaption>", 'class="fns"', 'class="tasks"', "<table>", 'class="settle"', "<blockquote>", 'class="self"', "<mark>"]) {
    assert.ok(html.includes(needle), `kitchen sink renders ${needle}`);
  }
});

test("code blocks: language label, filename, highlighted lines, copy button", () => {
  const html = draw('```verilog title="alu.v" {2,4-5}\na\nb\nc\nd\ne\n```');
  assert.match(html, /^<figure class="code">/);
  assert.match(html, /<figcaption><span>Verilog, <code>alu\.v<\/code><\/span>/);
  assert.match(html, /<button class="act copy" type="button" hidden aria-label="Copy: alu\.v">Copy/);
  assert.equal((html.match(/class="l hit"/g) || []).length, 3);
  assert.doesNotMatch(html, /style=/, "looks come from CSS, not from style attributes");
  assert.match(draw("```\nplain\n```"), /^<figure class="code plain">/, "no label to show without a language or a name");
});

test("code: keywords and comments are marked, and nothing else is", () => {
  const html = draw("```verilog\nassign y = a & b; // and\n```");
  assert.match(html, /<span class="k">assign<\/span>/);
  assert.match(html, /<span class="cm">\/\/ and<\/span>/);
  assert.deepEqual([...new Set([...html.matchAll(/<span class="([^"]+)"/g)].map((m) => m[1]))].sort(), ["cm", "k", "l"]);
});

test("every language Areeb uses is highlighted", () => {
  const warns: string[] = [];
  const comment: Record<string, string> = { vhdl: "--", python: "#", matlab: "%", asm: ";", tcl: "#", bash: "#", yaml: "#" };
  for (const lang of ["verilog", "systemverilog", "vhdl", "c", "cpp", "python", "matlab", "asm", "tcl", "bash", "json", "yaml"]) {
    const el = codeBlock(`${comment[lang] ?? "//"} a note`, lang, null, (m) => warns.push(m));
    assert.ok(JSON.stringify(el).includes('"cm"'), `${lang} is tokenised`);
  }
  assert.deepEqual(warns, []);
  const w: string[] = [];
  codeBlock("x", "brainfuck", null, (m) => w.push(m));
  assert.match(w[0], /no syntax highlighting for "brainfuck"/);
  assert.ok(LANGS.includes("system-verilog"));
});

test("code meta: title in any quotes and line ranges", () => {
  assert.deepEqual(parseMeta('title="a b.v" {1,3-4}'), { title: "a b.v", alt: null, lines: new Set([1, 3, 4]) });
  assert.deepEqual(parseMeta("{7} title=top.sv"), { title: "top.sv", alt: null, lines: new Set([7]) });
  assert.deepEqual(parseMeta(null), { title: null, alt: null, lines: new Set() });
  assert.deepEqual(parseMeta('alt="What it shows" title="Cap"'), { title: "Cap", alt: "What it shows", lines: new Set() });
});

test("math errors become a visible box, not a broken page", () => {
  const warned: string[] = [];
  const html = draw("$$\n\\frac{1}{2\n$$\n\nIn text: $\\frac{1}{$", { warn: (m) => warned.push(m) });
  assert.match(html, /<div class="note err" role="note"><b>Broken<\/b><div><p>This equation couldn't be drawn: Unexpected end of input/);
  assert.match(html, /<pre><code>\\frac\{1\}\{2/, "with its source, to fix it from");
  assert.match(html, /<code class="broken" title="[^"]+"><b>Broken:<\/b>/);
  assert.equal(warned.length, 2);
  assert.match(warned[0], /^content\/t\/index\.md: a formula couldn't be drawn/);
});

test("wavedrom: relaxed syntax, ids prefixed, skin styles removed, errors boxed", () => {
  assert.deepEqual(parseRelaxedJson("{a: 'x', 'b': \"y\", c: [1, 2,], /* c */ d: true, // e\n}"), { a: "x", b: "y", c: [1, 2], d: true });
  const drawn = renderWavedrom("{signal: [{name: 'clk', wave: 'p..'}]}");
  assert.ok("svg" in drawn);
  const svg = drawn.svg;
  assert.doesNotMatch(svg, /<style/);
  assert.doesNotMatch(svg, /\sid="(?!wd\d+-)/);
  assert.doesNotMatch(svg, /href="#(?!wd\d+-)/);
  assert.ok("error" in renderWavedrom("{signal: ["));
  assert.match(draw("```wavedrom\n{signal: [\n```"), /class="note err"[\s\S]*This diagram couldn't be drawn/);
});

test("images: relative paths resolve, captions become figures, outside images are refused", () => {
  const r = renderMarkdown('![alt](./a.png "Cap")\n\nText ![i](b/c.png) here.', deps());
  assert.match(r[0].html, /^<figure class="fig">[\s\S]*<img src="\/content\/t\/a\.png" width="1000" height="1000" alt="alt"[^>]*>[\s\S]*<figcaption><span>Cap<\/span><a class="act" data-zoom href="\/content\/t\/a\.png" aria-label="Enlarge: Cap">Enlarge<\/a><\/figcaption><\/figure>$/);
  assert.match(r[1].html, /<p>Text <img src="\/content\/t\/b\/c\.png"/);
  assert.throws(() => renderMarkdown("![x](https://example.com/a.png)", deps()), /content\/t\/index\.md:1: image "https:\/\/example\.com\/a\.png" is on another website/);
  assert.throws(() => renderMarkdown("![x](./missing.png)", deps({ image: () => undefined })), /image "\.\/missing\.png" doesn't exist/);
});

test("headings get ids and anchor links; repeated headings stay unique", () => {
  const r = renderMarkdown("## Timing & Power\n\n## Timing & Power", deps());
  assert.match(r[0].html, /<h2 id="timing-power" class="h"><span>Timing &#x26; Power<\/span> <a class="self" href="#timing-power" aria-label="Link to this section: Timing &#x26; Power">/);
  assert.match(r[1].html, /id="timing-power-1"/);
});

test("MathML scripts keep the number of children Firefox requires (f_{\\max})", () => {
  const html = renderMarkdown("$f_{\\max} \\approx 1/t$ and $x^{\\log n}$", deps())[0].html;
  const bad = [...html.matchAll(/<(msub|msup)>([\s\S]*?)<\/\1>/g)].filter(([, , inner]) => {
    // count top-level child elements
    let depth = 0, n = 0;
    for (const t of inner.matchAll(/<(\/?)([a-z]+)[^>]*?(\/?)>/g)) {
      if (t[1]) depth--;
      else { if (depth === 0) n++; if (!t[3]) depth++; }
    }
    return n !== 2;
  });
  assert.deepEqual(bad.map((m) => m[0]), []);
  assert.match(html, /<msub><mi>f<\/mi><m(row|i|o)\b[\s\S]*?max/);
});

test("::tool draws one solid button, and the repository as a plain link", () => {
  const html = draw('::tool{live="https://areeb-ece.github.io/prereqflow/" name="PrereqFlow" repo="https://github.com/areeb-ece/prereqflow"}');
  assert.match(html, /^<p class="acts"><a class="btn" href="https:\/\/areeb-ece\.github\.io\/prereqflow\/">Open <span class="nw">PrereqFlow<svg class="icon"/);
  assert.match(html, /<a href="https:\/\/github\.com\/areeb-ece\/prereqflow">Code on <span class="nw">GitHub<svg/);
  const repoOnly = draw('::tool{repo="https://github.com/areeb-ece/cx68-linux"}');
  assert.match(repoOnly, /^<p class="acts"><a class="btn" href="https:\/\/github\.com\/areeb-ece\/cx68-linux">Get the code on/);
  assert.equal((repoOnly.match(/<a\b/g) || []).length, 1, "a repository on its own gets only the repository button");
});

test("a ::tool block with missing or unknown settings is reported", () => {
  const bad = (attrs: string) => () => renderMarkdown(`::tool{${attrs}}`, deps());
  assert.throws(bad(""), /content\/t\/index\.md:1: a ::tool block needs a live/);
  assert.throws(bad('live="https://x.dev/"'), /no name/);
  assert.throws(bad('name="A/B" repo="https://github.com/a/b"'), /has a name but no live/);
  assert.throws(bad('repo="github.com/a/b"'), /isn't a web address/);
  assert.throws(bad('repo="https://github.com/a/b" href="x"'), /doesn't know "href"/);
});

test("==marked words== hold other formatting, and stay out of code, maths and ordinary equals signs", () => {
  assert.equal(draw("a ==b **c** `d`== e"), "<p>a <mark>b <strong>c</strong> <code>d</code></mark> e</p>");
  for (const same of ["a == b and c == d", "if x==1 it stops", "====", "a === b"]) assert.doesNotMatch(draw(same), /<mark/, same);
  assert.equal(draw("`a ==b== c`"), "<p><code>a ==b== c</code></p>");
  assert.doesNotMatch(draw("$a ==b== c$"), /<mark/);
  assert.match(draw("==one== and ==two=="), /<mark>one<\/mark> and <mark>two<\/mark>/);
  assert.equal(renderMarkdown("==x==\n\ny", deps()).map((b) => b.marked).join(), "true,false");
});

test("a heading's settings never change its id, and are taken off its text", () => {
  const [h] = renderMarkdown('## Arithmetic logic unit {short="ALU" .planned}', deps());
  assert.deepEqual([h.heading!.id, h.heading!.short, h.heading!.state], ["arithmetic-logic-unit", "ALU", "planned"]);
  assert.doesNotMatch(h.html, /short=|planned/);
  assert.match(draw("## Sets {a, b}"), /Sets \{a, b\}/, "other braces are just text");
  assert.throws(() => draw("## X {short=ALU}"), /content\/t\/index\.md:1: a heading doesn't know the setting "short=ALU"/);
});

test("headings read without drawing the page have the ids the page has", () => {
  const md = '## One & two\n\n### ==A== `b` *(in progress)*\n\n## One & two {short="2"}';
  assert.deepEqual(headingsOf(md).map((h) => h.id), renderMarkdown(md, deps()).map((b) => b.heading!.id));
});

test("image settings: {wide} breaks out, {full=} keeps the bigger copy for the viewer", () => {
  const html = draw("![x](a.png){wide full=./big.png}");
  assert.match(html, /^<figure class="fig wide bleed">/);
  assert.match(html, /data-full="\/content\/t\/big\.png" data-w="1000" data-h="1000"/);
  assert.throws(() => draw("![x](a.png){big}"), /content\/t\/index\.md:1: an image doesn't know the setting "big"/);
  const size = (w: number, h: number) => draw("![x](a.png)", { image: () => ({ src: "/a.png", width: w, height: h }) });
  assert.match(size(1600, 400), /class="fig pan bleed"/, "a long one scrolls on a phone");
  assert.match(size(480, 160), /class="fig small"/, "a small one isn't blown up");
});

test(":::settle draws the last column to scale", () => {
  const table = (rows: string) => `:::settle\n\n| Path | Delay |\n| --- | --- |\n${rows}\n\n:::`;
  const html = draw(table("| ==long== | 1,500 ns |\n| short | 750 ns |"));
  assert.deepEqual([...html.matchAll(/--w:([\d.]+)%/g)].map((m) => +m[1]), [94, 47]);
  assert.match(html, /<tr class="hit">/);
  assert.match(html, /<td class="lane" aria-hidden="true">/);
  assert.throws(() => draw(table("| a | soon |")), /content\/t\/index\.md:3: :::settle draws the last column, so every row needs a number there \(got "soon"\)/);
  assert.throws(() => draw(table("| a | 1 ns |\n| b | 1 ms |")), /one unit \(got "ns" and "ms"\)/);
  assert.throws(() => draw(table("| a | 0 |")), /every number in the last column is 0/);
  assert.throws(() => draw(":::settle\nwords\n:::"), /goes around one table/);
});

test("links that leave the portfolio end in an arrow; links inside it don't", () => {
  const arrow = (href: string) => draw(`[x](${href})`).includes("<svg");
  for (const out of ["https://example.com", "https://areeb-ece.github.io/prereqflow/", "/prereqflow/"]) assert.ok(arrow(out), out);
  for (const own of ["/projects/", "#here", "https://areeb-ece.github.io/projects/alu/", "mailto:a@b.c"]) assert.ok(!arrow(own), own);
});

test("diagrams: a description for screen readers, a caption, and the first line of an error", () => {
  const warned: string[] = [];
  const over = { warn: (m: string) => void warned.push(m) };
  assert.match(draw('```mermaid alt="A to B" title="Cap"\nflowchart LR\n  A --> B\n```', over), /<figure class="fig wide bare bleed mermaid" style="--w:700px">[\s\S]*<svg width="700" height="90"[^>]* role="img" aria-label="A to B">[\s\S]*<span>Cap<\/span>/);
  assert.match(draw("```mermaid\nflowchart LR\n  accDescr: Goes on\n  A --> B\n```", over), /aria-label="Goes on"/);
  assert.deepEqual(warned, []);
  draw("```mermaid\nflowchart LR\n  A --> B\n```", over);
  assert.match(warned[0], /content\/t\/index\.md:1: this diagram has no description/);
  assert.match(draw("```mermaid\nflowchart LR\n  A -->\n```", { ...over, diagram: () => ({ error: "Parse error on line 3:\nexpecting A, B" }) }), /couldn't be drawn: Parse error on line 3\.<\/p>/);
});

test("notes: the title is the first bold words; task lists say what's done", () => {
  assert.match(draw(":::warn[Hot]\nDon't touch.\n:::"), /<div class="note warn" role="note"><b>Warning<\/b><div><p><b>Hot\.<\/b> Don't touch\.<\/p>/);
  assert.match(draw("- [x] a\n- [ ] b"), /<span class="vh">Done: <\/span>[\s\S]*<span class="vh">To do: <\/span>/);
  assert.equal(renderInline("a **b**", deps()), "a <strong>b</strong>");
});

test("maths: no space before a sign that starts a formula, or after one that ends it", () => {
  assert.match(draw("sum $= 13$"), /<mo[^>]* lspace="0"[^>]*>=<\/mo>/);
  assert.doesNotMatch(draw("$a = 13$"), /lspace="0"/);
});
