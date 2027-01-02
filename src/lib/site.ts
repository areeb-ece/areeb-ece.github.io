/* Loads everything the pages need, once per build: the config, the page tree and every
 * page rendered to blocks. Astro-only (it uses import.meta.glob); the logic it calls is
 * plain TypeScript in the neighbouring modules, which the unit tests use directly. */
import configRaw from "../../site.config.yaml?raw";
import { parseConfig, type SiteConfig } from "./config.ts";
import { buildTree, checkFields, type Page, type Tree } from "./tree.ts";
import { parseMarkdown, renderInline, renderMarkdown, type Block, type RenderDeps } from "./markdown/pipeline.ts";
import { codeBlock, loadHighlighter } from "./markdown/shiki.ts";
import { mermaidKey, renderMermaidAll } from "./markdown/mermaid.ts";
import { renderWavedrom } from "./markdown/wavedrom.ts";
import { ContentError } from "./errors.ts";
import { imageFigure, type ImageInfo } from "./figure.ts";
import { svgSize } from "./svg.ts";

const markdown = import.meta.glob("/content/**/*.md", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const raster = import.meta.glob("/content/**/*.{png,jpg,jpeg,webp,avif,gif,PNG,JPG,JPEG}", { import: "default", eager: true }) as Record<string, ImageMetadata>;
const svgUrl = import.meta.glob("/content/**/*.svg", { query: "?url", import: "default", eager: true }) as Record<string, string>;
const svgRaw = import.meta.glob("/content/**/*.svg", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

const strip = <T,>(rec: Record<string, T>) => Object.fromEntries(Object.entries(rec).map(([k, v]) => [k.replace(/^\//, ""), v]));

export interface Site {
  config: SiteConfig;
  tree: Tree;
  pages: Page[];
  rendered: Map<string, Block[]>;
  home: Block[];
  intro: Block[];
  /** A page's header image as a figure, or "". */
  header(page: Page): string;
  /** One line of Markdown from the config, such as a group's sentence. */
  inline(md: string): string;
  /** CSS lifted out of the Mermaid SVGs, served as /diagrams.css. */
  diagramCss: string;
}

let cached: Promise<Site> | null = null;
export const loadSite = () => (cached ??= build());

async function build(): Promise<Site> {
  const config = parseConfig(configRaw);
  const images = new Map<string, ImageInfo>();
  for (const [path, meta] of Object.entries(strip(raster))) images.set(path, { src: meta.src, width: meta.width, height: meta.height });
  const raws = strip(svgRaw);
  for (const [path, url] of Object.entries(strip(svgUrl))) {
    const size = svgSize(raws[path]);
    if (!size) throw new ContentError(path, "an SVG used as an image needs a viewBox or width and height attributes.");
    images.set(path, { src: url, ...size });
  }

  const warn = (message: string) => console.warn(`[site] ${message}`);
  const tree = buildTree({
    markdown: strip(markdown),
    assets: [...images.keys()],
    reservedSlugs: config.reservedSlugs,
    includeDrafts: import.meta.env.DEV,
    fonts: Object.keys(config.fonts.registry),
  });
  checkFields(tree, Object.keys(config.groups), warn);
  const pages = [...tree.bySlug.values()];

  // Code and diagrams: load the highlighter and draw every Mermaid diagram in one go.
  await loadHighlighter();
  const bodies = [...pages.map((p) => p.body), tree.home?.body ?? ""];
  const mermaid = await renderMermaidAll(bodies.flatMap((b) => fences(parseMarkdown(b), "mermaid")));
  const diagramCss = [...mermaid.values()].map((m) => m.css).filter(Boolean).join("\n");

  const deps = (file: string, dir: string, url: string): RenderDeps => ({
    file,
    dir,
    url,
    reserved: config.reservedSlugs,
    findPage: (slug) => tree.bySlug.get(slug),
    image: (path) => images.get(path),
    code: (code, lang, meta) => codeBlock(code, lang, meta, (msg) => warn(`${file}: ${msg}`)),
    diagram: (kind, code) => (kind === "mermaid" ? mermaid.get(mermaidKey(code))! : renderWavedrom(code)),
    warn,
  });

  const rendered = new Map<string, Block[]>();
  for (const p of pages) rendered.set(p.slug, renderMarkdown(p.body, deps(p.file, p.dir, p.url)));
  const home = tree.home ? renderMarkdown(tree.home.body, deps(tree.home.file, "content", "/")) : [];
  const fromConfig = deps("site.config.yaml", "content", "/");

  return {
    config,
    tree,
    pages,
    rendered,
    home,
    intro: renderMarkdown(config.intro, fromConfig),
    header(page) {
      const img = page.banner && images.get(page.banner);
      if (!img) return "";
      const { bannerCaption, bannerCredit, bannerAlt } = page.fm;
      const caption = renderInline([bannerCaption, bannerCredit].filter(Boolean).join(" "), deps(page.file, page.dir, page.url));
      return imageFigure(img, { alt: bannerAlt ?? "", caption, header: true });
    },
    inline: (md) => renderInline(md, fromConfig),
    diagramCss,
  };
}

function fences(node: any, lang: string): string[] {
  if (node.type === "code" && node.lang?.toLowerCase() === lang) return [node.value];
  return (node.children ?? []).flatMap((c: any) => fences(c, lang));
}
