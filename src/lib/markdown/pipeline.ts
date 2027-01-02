import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkDirective from "remark-directive";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";
import type { Root as MdRoot } from "mdast";
import type { Root as HRoot, Element, ElementContent } from "hast";
import { ContentError } from "../errors.ts";
import { esc, slugger } from "../html.ts";
import { normalize, type Page } from "../tree.ts";
import { brokenBox, diagramFigure, imageFigure, strip, type ImageInfo } from "../figure.ts";
import { ARROW, leaves, linkLine } from "../links.ts";
import { toolButtons, toolProblem } from "../tool-links.ts";
import { applyMarks, headingSettings, imageSettings } from "./marks.ts";
import { hasMath, renderMath } from "./math.ts";
import { settleTable } from "./settle.ts";
import { parseMeta } from "./meta.ts";

export interface Block {
  /** The element this block became: "p", "h2", "figure", "ul"… */
  tag: string;
  html: string;
  /** Does it hold ==marked words==? */
  marked: boolean;
  /** Headings only. */
  heading?: { depth: number; id: string; html: string; text: string; short?: string; state?: "built" | "building" | "planned" };
}

/** A diagram drawn to SVG, or what went wrong. */
export type Drawing = { svg: string } | { error: string };

export interface RenderDeps {
  /** Repo-relative path of the file, for error messages. */
  file: string;
  /** Repo-relative folder of the file, for relative image paths. */
  dir: string;
  /** URL of the page being rendered ("/" for home.md), for relative card paths. */
  url: string;
  /** Top-level addresses that belong to other sites. */
  reserved?: string[];
  findPage(slug: string): Page | undefined;
  image(path: string): ImageInfo | undefined;
  /** Highlighted figure for a fenced code block. */
  code?(code: string, lang: string | null, meta: string | null): Element;
  /** Draws mermaid / wavedrom fences. */
  diagram?(kind: "mermaid" | "wavedrom", code: string): Drawing;
  /** Something the build should mention without stopping. */
  warn?(message: string): void;
}

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(remarkDirective);

export const parseMarkdown = (body: string): MdRoot => parser.parse(body);

type Placed = { position?: { start: { line: number } } };
const raw = (value: string) => ({ type: "raw", value }) as unknown as ElementContent;
const el = (tagName: string, properties: Record<string, any>, children: ElementContent[] = []): Element => ({ type: "element", tagName, properties, children });
const text = (value: string): ElementContent => ({ type: "text", value });
const blank = (n: any) => n.type === "text" && !n.value.trim();

/** Resolves a card's `to` (absolute "/projects/x" or relative "../x") to a page slug. */
export function resolveTo(to: string, fromUrl: string): string {
  const path = to.startsWith("/") ? to : `${fromUrl}${to}`;
  return normalize(path.split("#")[0]);
}

/** Headings read "Clocked adder *(in progress)*" while a project is being built. */
export const IN_PROGRESS = /\s*\(in progress\)\s*$/i;

export interface Heading { depth: number; id: string; text: string }

/** A page's headings with their ids, without drawing the page: how Projects reads the roadmap. */
export function headingsOf(body: string): Heading[] {
  const slug = slugger();
  const out: Heading[] = [];
  const visit = (n: any) => {
    if (n.type === "heading") {
      applyMarks(n);
      headingSettings(n, () => undefined as never);
      const t = toText(n);
      out.push({ depth: n.depth, id: slug(t), text: t });
    } else (n.children ?? []).forEach(visit);
  };
  visit(parseMarkdown(body));
  return out;
}

export function renderMarkdown(body: string, deps: RenderDeps): Block[] {
  const mdast = parseMarkdown(body);
  applyMarks(mdast as any);
  const warn = deps.warn ?? (() => {});
  const slug = slugger();
  const where = (n: Placed) => `${deps.file}:${n.position?.start.line ?? 0}`;
  const fail = (n: Placed) => (msg: string): never => { throw new ContentError(where(n), msg); };
  const headings = new Map<string, NonNullable<Block["heading"]>>();

  const lineFor = (node: { attributes?: Record<string, string | null | undefined> | null } & Placed) => {
    const to = node.attributes?.to;
    if (!to) return fail(node)('a card needs a target, like ::card{to="/projects/my-thing"}');
    const target = resolveTo(to, deps.url);
    const page = deps.findPage(target);
    if (!page) return fail(node)(`card points to "${to}", but there is no page at /${target}/. Check the folder name, or create the page first.`);
    return raw(linkLine(page));
  };

  const imageAt = (url: string, n: Placed): ImageInfo => {
    if (/^[a-z]+:/i.test(url) || url.startsWith("//")) {
      return fail(n)(`image "${url}" is on another website. Save it next to this page and link it as ./name.png (the site's security policy only loads its own images).`);
    }
    const path = url.startsWith("/") ? normalize(url) : normalize(`${deps.dir}/${decodeURI(url)}`);
    return deps.image(path) ?? fail(n)(`image "${url}" doesn't exist (looked for ${path}).`);
  };

  const caption = (md: string | null | undefined) => (md ? renderInline(md, deps) : "");

  const hast = unified()
    .use(remarkRehype, {
      allowDangerousHtml: true,
      footnoteLabel: "Footnotes",
      footnoteLabelProperties: { className: ["vh"] },
      footnoteBackContent: "Back",
      footnoteBackLabel: (i: number) => `Back to the text, from footnote ${i + 1}`,
      handlers: {
        code(state, node) {
          const lang = node.lang?.toLowerCase() ?? null;
          let out: any;
          if ((lang === "mermaid" || lang === "wavedrom") && deps.diagram) {
            const drawn = deps.diagram(lang, node.value);
            const meta = parseMeta(node.meta ?? null);
            if ("error" in drawn) {
              warn(`${where(node)}: this ${lang === "mermaid" ? "Mermaid" : "WaveDrom"} diagram couldn't be drawn, so the page shows an error box: ${drawn.error.trim().split("\n")[0]}`);
              // Mermaid goes on to list every symbol it would have taken; the first line says where
              const why = drawn.error.trim().split("\n")[0].replace(/:$/, ".");
              out = raw(brokenBox("diagram", why, node.value));
            } else {
              const described = /^\s*accDescr\s*:\s*(.+)$/m.exec(node.value)?.[1] ?? /^\s*accTitle\s*:\s*(.+)$/m.exec(node.value)?.[1];
              const alt = meta.alt ?? (lang === "mermaid" ? described : undefined);
              if (!alt) warn(`${where(node)}: this diagram has no description for screen readers, so they get its source. Add alt="What it shows" after \`\`\`${lang}${lang === "mermaid" ? ", or an accDescr line inside it" : ""}.`);
              const name = alt ?? node.value.replace(/\s+/g, " ").trim();
              const svg = drawn.svg.replace(/^<svg\b[^>]*>/, (open) => `${open.replace(/\s(role|aria-label|aria-labelledby|aria-describedby|aria-roledescription)="[^"]*"/g, "").slice(0, -1)} role="img" aria-label="${esc(name)}">`);
              out = raw(diagramFigure(svg, lang, name, caption(meta.title)));
            }
          } else if (deps.code) {
            out = deps.code(node.value, lang, node.meta ?? null);
          } else {
            out = el("pre", {}, [el("code", {}, [text(node.value)])]);
          }
          state.patch(node, out);
          return out;
        },
        image(state, node) {
          const img = imageAt(node.url, node);
          const out: any = raw(`<img src="${esc(img.src)}" width="${img.width}" height="${img.height}" alt="${esc(node.alt ?? "")}" loading="lazy" decoding="async">`);
          state.patch(node, out);
          return out;
        },
        paragraph(state, node) {
          // An image on its own line becomes a figure; its title becomes the caption.
          const [img, set, ...more] = node.children.filter((c) => !blank(c));
          if (img?.type === "image" && !more.length && (!set || (set.type === "text" && /^\s*\{[^{}]*\}\s*$/.test(set.value)))) {
            const s = set ? imageSettings((set as any).value, fail(node)) : { wide: false, full: undefined };
            const out: any = raw(imageFigure(imageAt(img.url, img), { alt: img.alt ?? "", caption: caption(img.title), wide: s.wide, full: s.full ? imageAt(s.full, node) : undefined }));
            state.patch(node, out);
            return out;
          }
          const out = el("p", {}, state.all(node));
          state.patch(node, out);
          return out;
        },
        heading(state, node) {
          const set = headingSettings(node as any, fail(node));
          const said = toText(node);
          const id = slug(said);
          const inner = state.all(node);
          headings.set(id, { depth: node.depth, id, text: said, html: html(inner), ...set });
          const out = el(`h${node.depth}`, { id, className: ["h"] }, [
            el("span", {}, inner),
            text(" "),
            el("a", { className: ["self"], href: `#${id}`, ariaLabel: `Link to this section: ${said}` }, [text("#")]),
          ]);
          state.patch(node, out);
          return out;
        },
        leafDirective(state, node) {
          let out: any;
          if (node.name === "tool") {
            const problem = toolProblem(node.attributes ?? {});
            if (problem) fail(node)(problem);
            out = raw(toolButtons(node.attributes as Record<string, string>));
          } else if (node.name === "card") out = lineFor(node);
          else fail(node)(`unknown block "::${node.name}". Supported: ::card{to="..."}, ::tool{live="..." name="..." repo="..."}`);
          state.patch(node, out);
          return out;
        },
        containerDirective(state, node) {
          let out: any;
          if (node.name === "cards") {
            out = node.children.map((c) => (c.type === "leafDirective" && c.name === "card" ? lineFor(c) : fail(c)('inside :::cards, put only ::card{to="..."} lines.')));
          } else if (node.name === "settle") {
            const [table, ...rest] = node.children;
            if (table?.type !== "table" || rest.length) fail(node)(":::settle goes around one table and nothing else.");
            out = settleTable(state.one(table, node) as Element, fail(table));
          } else if (node.name === "note" || node.name === "warn") {
            const kids = [...node.children];
            const label = (kids[0]?.data as any)?.directiveLabel ? kids.shift() : null;
            const inside = state.wrap(state.all({ ...node, children: kids } as any), false).filter((c: any) => !blank(c)) as ElementContent[];
            if (label) {
              // the title is the first bold words of the text
              const said = toText(label).trim();
              const title = el("b", {}, [...state.all(label as any), ...(/[.!?:]$/.test(said) ? [] : [text(".")])]);
              const first = inside[0] as Element | undefined;
              if (first?.tagName === "p") first.children.unshift(title, text(" "));
              else inside.unshift(el("p", {}, [title]));
            }
            const isWarn = node.name === "warn";
            out = el("div", { className: isWarn ? ["note", "warn"] : ["note"], role: "note" }, [el("b", {}, [text(isWarn ? "Warning" : "Note")]), el("div", {}, inside)]);
          } else fail(node)(`unknown block ":::${node.name}". Supported: :::note, :::warn, :::settle, :::cards`);
          if (!Array.isArray(out)) state.patch(node, out);
          return out;
        },
        textDirective(state, node) {
          // "10:30" or "key:value" in ordinary text parse as directives; put the text back.
          const full = body.slice(node.position!.start.offset!, node.position!.end.offset!);
          if (!node.children.length) return { type: "text", value: full };
          // Keep the bracketed part as Markdown so footnotes and emphasis inside it still work.
          const close = full.lastIndexOf("]");
          return [{ type: "text", value: `:${node.name}[` }, ...state.all(node), { type: "text", value: full.slice(close) }] as any;
        },
      },
    })
    .runSync(mdast) as HRoot;

  if (hasMath(mdast)) {
    renderMath(
      hast,
      (math) => raw(strip(html([math]), "eq")),
      ({ message, source }, display) => {
        warn(`${deps.file}: a formula couldn't be drawn, so the page shows an error in its place: ${message} (${source.replace(/\s+/g, " ")})`);
        return raw(display ? brokenBox("equation", message, source) : `<code class="broken" title="${esc(message)}"><b>Broken:</b> ${esc(source)}</code>`);
      },
    );
  }
  dress(hast, deps.reserved ?? []);

  return hast.children
    .filter((c) => !blank(c))
    .map((c: any) => {
      const out = html([c]);
      const tag = c.type === "raw" ? (/^<(\w+)/.exec(c.value)?.[1] ?? "") : (c.tagName ?? "");
      const id = c.properties?.id;
      const heading = /^h[1-6]$/.test(tag) && headings.has(id) ? headings.get(id) : undefined;
      return { tag, html: out, marked: /<mark\b/.test(out), ...(heading && { heading }) };
    });
}

/** One line of Markdown, without its paragraph: captions, a group's sentence. */
export function renderInline(md: string, deps: RenderDeps): string {
  return renderMarkdown(md, deps).map((b) => b.html.replace(/^<p>([\s\S]*)<\/p>$/, "$1")).join(" ");
}

const cls = (n: Element) => (Array.isArray(n.properties?.className) ? (n.properties.className as string[]) : []);

/** The last touches on ordinary elements: arrows, tables, task lists, footnotes. */
function dress(node: HRoot | Element, reserved: string[]) {
  node.children = (node.children as any[]).map((c: any) => {
    if (c.type !== "element" || c.tagName === "math") return c;
    dress(c, reserved);
    const p = (c.properties ??= {});
    if (c.tagName === "a" && leaves(String(p.href ?? ""), reserved)) arrow(c);
    if (c.tagName === "th" || c.tagName === "td") {
      if (p.align) c.properties = { ...p, align: undefined, className: p.align === "right" ? ["r"] : p.align === "center" ? ["c"] : undefined };
      if (c.tagName === "th" && !c.properties.scope) c.properties.scope = "col";
    }
    if (c.tagName === "ul" && cls(c).includes("contains-task-list")) p.className = ["tasks"];
    if (c.tagName === "li" && cls(c).includes("task-list-item")) delete p.className;
    if (c.tagName === "input" && p.type === "checkbox") {
      return raw(`<span class="box${p.checked ? " done" : ""}" aria-hidden="true"></span><span class="vh">${p.checked ? "Done: " : "To do: "}</span>`);
    }
    if (c.tagName === "section" && "dataFootnotes" in p) p.className = ["fns"];
    if (c.tagName === "a" && "dataFootnoteRef" in p) p.ariaLabel = `Footnote ${toText(c)}`;
    // a settling table always fits its column
    if (c.tagName === "table" && !cls(c).includes("settle")) return raw(strip(html([c])));
    return c;
  });
}

/** Adds the arrow, held on the same line as the link's last word (unless that's too long to hold). */
function arrow(a: Element) {
  const last = a.children.at(-1) as any;
  const icon = raw(ARROW);
  if (last?.type === "text") {
    const word = /\S*\s*$/.exec(last.value)![0];
    if (word.trim().length > 24) return void a.children.push(icon);
    const before = last.value.slice(0, last.value.length - word.length);
    a.children.splice(-1, 1, ...(before ? [text(before)] : []), el("span", { className: ["nw"] }, [text(word.trimEnd()), icon]));
  } else if (last) a.children.splice(-1, 1, el("span", { className: ["nw"] }, [last, icon]));
}

function toText(node: any): string {
  if (node.type === "text" || node.type === "inlineCode" || node.type === "inlineMath") return node.value;
  return (node.children ?? []).map(toText).join("");
}

const stringifier = unified().use(rehypeStringify, { allowDangerousHtml: true });
const html = (nodes: any[]) => stringifier.stringify({ type: "root", children: nodes } as HRoot);
