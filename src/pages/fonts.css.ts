import type { APIRoute } from "astro";
import { loadSite } from "../lib/site.ts";
import { fontStack } from "../lib/config.ts";

// @font-face rules and --text, --mono and --math, generated from the fonts in site.config.yaml.
export const GET: APIRoute = async () => {
  const { config } = await loadSite();
  const faces = Object.entries(config.fonts.registry).flatMap(([name, f]) =>
    Object.entries(f.files).map(([key, src]) => {
      const weight = key.replace("italic", "").replace("-", " "); // "400-800" → a variable range
      const style = key.endsWith("italic") ? "italic" : "normal";
      return `@font-face { font-family: "${name}"; src: url("${src}") format("woff2"); font-weight: ${weight}; font-style: ${style}; font-display: swap; }`;
    }),
  );
  const perPage = Object.keys(config.fonts.registry).map((name) => `:root[data-font="${name}"] { --text: ${fontStack(config, name)}; }`);
  const css = [
    "/* Generated from site.config.yaml (fonts). Edit that file, not this one. */",
    ...faces,
    `:root { --text: ${fontStack(config, config.fonts.text)}; --mono: ${fontStack(config, config.fonts.code)}; --math: ${fontStack(config, config.fonts.math)}; }`,
    ...perPage,
  ].join("\n");
  return new Response(css + "\n", { headers: { "Content-Type": "text/css; charset=utf-8" } });
};
