/* Mermaid diagrams, drawn to SVG at build time.
 *
 * Mermaid measures text with a real browser layout engine, so the build drives the
 * same headless Chromium the browser tests use (Playwright). Every diagram is cached
 * by a hash of its source, the Mermaid version and the theme, so only new or changed
 * diagrams need the browser. Each SVG's <style> block is moved out into /diagrams.css,
 * because the page's CSP doesn't allow inline <style>. Mermaid is given the light
 * scheme's literal colours (src/styles/tokens.css, part of the cache key), and they're
 * then rewritten as CSS variables, so one drawing serves both schemes. */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { colorsToVars } from "../design.ts";
import { schemes } from "../palette.ts";
import type { Drawing } from "./pipeline.ts";

export type MermaidResult = Drawing & { css?: string };

const require = createRequire(join(process.cwd(), "package.json"));
const VERSION: string = require("mermaid/package.json").version;

/** Mermaid needs literal colours. */
const T = schemes().light;
// In the SVG only style attributes can take var(); fill="…" attributes keep their colour.
const themed = (r: MermaidResult): MermaidResult =>
  "error" in r ? r : { svg: r.svg.replace(/\sstyle="([^"]*)"/g, (_, s) => ` style="${colorsToVars(s, T)}"`), css: plain(colorsToVars(r.css ?? "", T)) };
// Mermaid's own look adds shadows, black arrowheads, and labels the lines show through.
const plain = (css: string) =>
  css
    .replace(/(filter:\s*drop-shadow|box-shadow:)[^;}]*;?/g, "")
    .replace(/#000(000)?\b/g, "var(--ink)")
    .replace(/(\.edgeLabel rect\{)opacity:[\d.]+;/g, "$1");

/** The text font. Always in the registry (src/lib/config.ts), whatever the site's own text font is. */
const FONT = { name: "atkinson", file: "public/fonts/AtkinsonHyperlegibleNext-Var.woff2" };
// Ink on paper. Areas that need telling apart use the two greys: colour would say "look here".
const areas = (key: string, n: number, from = 0) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${key}${i + from}`, [T.paper, T.rule, T.code][i % 3]]));
const THEME = {
  darkMode: false,
  background: T.paper,
  fontFamily: `${FONT.name}, system-ui, sans-serif`,
  fontSize: "15px",
  primaryColor: T.paper, primaryTextColor: T.ink, primaryBorderColor: T.ink,
  secondaryColor: T.code, secondaryTextColor: T.ink, secondaryBorderColor: T.ink,
  tertiaryColor: T.paper, tertiaryTextColor: T.ink, tertiaryBorderColor: T.edge,
  lineColor: T.ink, textColor: T.ink,
  mainBkg: T.paper, nodeBorder: T.ink, nodeTextColor: T.ink,
  clusterBkg: T.paper, clusterBorder: T.edge, titleColor: T.ink, edgeLabelBackground: T.paper,
  noteBkgColor: T.code, noteTextColor: T.ink, noteBorderColor: T.edge,
  actorBkg: T.paper, actorBorder: T.ink, actorTextColor: T.ink, actorLineColor: T.edge,
  signalColor: T.ink, signalTextColor: T.ink,
  labelBoxBkgColor: T.paper, labelBoxBorderColor: T.ink, labelTextColor: T.ink, loopTextColor: T.ink,
  activationBkgColor: T.rule, activationBorderColor: T.ink, sequenceNumberColor: T.paper,
  errorBkgColor: T.paper, errorTextColor: T.error,
  ...areas("pie", 12, 1),
  pieStrokeColor: T.ink, pieOuterStrokeColor: T.ink, pieTitleTextColor: T.ink, pieSectionTextColor: T.ink, pieLegendTextColor: T.ink,
  git0: T.ink, git1: T.edge, git2: T["ink-2"], git3: T.ink, git4: T.edge, git5: T["ink-2"], git6: T.ink, git7: T.edge,
  ...areas("cScale", 12),
};
const CONFIG = { startOnLoad: false, securityLevel: "strict", theme: "base", themeVariables: THEME, htmlLabels: false, flowchart: { htmlLabels: false, curve: "basis" }, fontFamily: THEME.fontFamily };

export const mermaidKey = (src: string) => createHash("sha1").update(`${VERSION}\n${JSON.stringify(CONFIG)}\n${src}`).digest("hex").slice(0, 16);

const CACHE = join(process.cwd(), "node_modules", ".cache", "site-diagrams");

/** Renders every source not already cached. Returns each drawing and its CSS, or what went wrong, by key. */
export async function renderMermaidAll(sources: string[]): Promise<Map<string, MermaidResult>> {
  const out = new Map<string, MermaidResult>();
  const todo: { key: string; src: string }[] = [];
  mkdirSync(CACHE, { recursive: true });
  for (const src of new Set(sources)) {
    const key = mermaidKey(src);
    const file = join(CACHE, `${key}.json`);
    if (existsSync(file)) out.set(key, themed(JSON.parse(readFileSync(file, "utf8"))));
    else todo.push({ key, src });
  }
  if (!todo.length) return out;

  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    throw new Error("Mermaid diagrams are drawn at build time with Playwright, which isn't installed. Run `npm install`.");
  }
  let browser;
  try {
    browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  } catch (e) {
    throw new Error(
      "Mermaid diagrams are drawn at build time in a headless browser, and it isn't installed here.\n" +
        "Run this once:  npx playwright install chromium\n" +
        `(${(e as Error).message.split("\n")[0]})`,
    );
  }
  try {
    const page = await browser.newPage();
    const font = readFileSync(join(process.cwd(), FONT.file)).toString("base64");
    await page.setContent(
      `<!doctype html><html><head><style>@font-face{font-family:${FONT.name};font-weight:200 800;src:url(data:font/woff2;base64,${font}) format("woff2")}body{font-family:${FONT.name}}</style></head><body>x</body></html>`,
    );
    await page.evaluate((name) => document.fonts.load(`15px ${name}`), FONT.name);
    await page.addScriptTag({ content: readFileSync(require.resolve("mermaid/dist/mermaid.min.js"), "utf8") });
    const results: { key: string; svg?: string; error?: string }[] = await page.evaluate(
      async ({ items, config }) => {
        const m = (window as any).mermaid;
        m.initialize(config);
        const res = [];
        for (const { key, src } of items) {
          const id = `m${key.slice(0, 10)}`;
          try {
            const { svg } = await m.render(id, src);
            res.push({ key, svg });
          } catch (e) {
            res.push({ key, error: String((e as Error)?.message ?? e) });
          }
          document.querySelectorAll(`#d${id}, #${id}`).forEach((el) => el.remove());
        }
        return res;
      },
      { items: todo, config: CONFIG },
    );
    for (const r of results) {
      let result: MermaidResult;
      if (r.error !== undefined) {
        result = { error: r.error };
      } else {
        // The browser serialises the <style> text with HTML escapes ("text.actor&gt;tspan").
        const css = [...r.svg!.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)]
          .map((m) => m[1].replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&"))
          .join("\n");
        const svg = r.svg!.replace(/<style[^>]*>[\s\S]*?<\/style>/g, "");
        result = { svg, css };
      }
      writeFileSync(join(CACHE, `${r.key}.json`), JSON.stringify(result));
      out.set(r.key, themed(result));
    }
  } finally {
    await browser.close();
  }
  return out;
}
