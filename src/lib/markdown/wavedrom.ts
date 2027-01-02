import wavedrom from "wavedrom";
import { parseRelaxedJson } from "./relaxed-json.ts";
import type { Drawing } from "./pipeline.ts";

let count = 0;
const SCALE = 1.5;

/* WaveDrom draws each wave segment once in <defs> and reuses it with <use>. Firefox
 * (rightly) doesn't match page selectors like `.wavedrom .s1` inside those copies, so
 * they fell back to black. Inline styles travel with the copies, and the CSS variables
 * they use inherit into them, so one drawing serves both schemes. Values 3 to 9, which
 * WaveDrom tells apart by colour, take the page's two greys in turn. */
const area = (v: string) => `fill:var(--${v});stroke:none`;
const SKIN: Record<string, string> = {
  s1: "fill:none;stroke:var(--ink);stroke-width:1;stroke-linecap:round;stroke-linejoin:round",
  s2: "fill:none;stroke:var(--rule);stroke-width:.7;stroke-linecap:round",
  s3: "fill:none;stroke:var(--edge);stroke-width:1;stroke-dasharray:1,3",
  s4: "fill:none;stroke:var(--ink);stroke-width:1",
  s5: area("paper"),
  s6: area("ink"),
  s7: area("paper"),
  s8: area("code"), s9: area("rule"), s10: area("code"), s11: area("rule"), s12: area("code"), s13: area("rule"), s14: area("code"),
  s15: area("ink"),
  s16: "fill:none;stroke:var(--ink);stroke-width:1",
};

/**
 * Renders a WaveDrom timing diagram to inline SVG at build time. The skin's own
 * <style> (black lines, Helvetica) is dropped and its classes get the site palette
 * through SKIN above. Ids are prefixed so two diagrams on one page
 * (or a heading called "socket") can't collide.
 */
export function renderWavedrom(source: string): Drawing {
  let json: unknown;
  try {
    json = parseRelaxedJson(source);
  } catch (e) {
    return { error: (e as Error).message.replace(/^wavedrom: /, "") };
  }
  const n = count++;
  try {
    const tree = (wavedrom as any).renderAny(n, json, (wavedrom as any).waveSkin);
    let svg: string = (wavedrom as any).onml.stringify(tree);
    const prefix = `wd${n}-`;
    svg = svg
      .replace(/<style[\s\S]*?<\/style>/g, "")
      .replace(/\sclass="(s\d+)"/g, (m, c) => (SKIN[c] ? `${m} style="${SKIN[c]}"` : m))
      .replace(/\sid="([^"]+)"/g, ` id="${prefix}$1"`)
      .replace(/(xlink:href|href)="#([^"]+)"/g, `$1="#${prefix}$2"`)
      // the few colours written inline: white background, grey grid marks, blue arrows
      .replace(/fill:\s*white/g, "fill:transparent")
      .replace(/#888\b/g, "var(--rule)")
      .replace(/#0041c4/gi, "var(--ink)");
    // WaveDrom draws at 20 px per clock tick, which looks cramped on the page: draw it
    // larger (it has a viewBox, so it stays sharp), and let CSS shrink it to fit.
    svg = svg.replace(/^<svg\b[^>]*>/, (open) =>
      open.replace(/\s(width|height)="([\d.]+)"/g, (_, k, v) => ` ${k}="${Math.round(parseFloat(v) * SCALE)}"`),
    );
    return { svg };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
