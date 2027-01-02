import { esc } from "./html.ts";

export interface ImageInfo {
  src: string;
  width: number;
  height: number;
}

/** What goes around anything that may be wider than its column. It scrolls inside itself,
 *  and src/client/page.js shows the track (which part is in view) when it has to. */
export const strip = (inner: string, cls = "") => `<div class="roll"><div class="strip${cls && " " + cls}">${inner}</div><div class="track" aria-hidden="true"><i></i></div></div>`;

const plain = (html: string) => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

function figure(cls: string[], inner: string, caption: string, named: string, zoom: string, style = ""): string {
  // The caption's text is already escaped HTML; the picture's own words need escaping.
  const name = plain(caption) ? plain(caption).replace(/"/g, "&quot;") : esc(named);
  return (
    `<figure class="${["fig", ...cls].join(" ")}"${style && ` style="${style}"`}>${strip(inner)}` +
    `<figcaption><span>${caption}</span>${zoom.replace("$NAME", () => `aria-label="Enlarge: ${name}"`)}</figcaption></figure>`
  );
}

export interface FigureOptions {
  alt: string;
  /** Inline HTML. */
  caption?: string;
  /** Breaks out to 960 px. */
  wide?: boolean;
  /** A bigger copy, loaded only when the viewer opens on a large screen. */
  full?: ImageInfo;
  /** A page's header image: always shown whole. */
  header?: boolean;
}

/** More than this many times as wide as it is tall, and a picture pans on a phone rather than shrinks. */
const PANS = 2.2;
/** Anything narrower stays at its own size rather than being blown up to fill the column. */
const SMALL = 600;

/**
 * A picture, its caption and Enlarge. Without a script Enlarge is a link to the picture
 * file; src/client/page.js makes it a button that opens the viewer.
 */
export function imageFigure(img: ImageInfo, o: FigureOptions): string {
  const pan = !o.header && img.width >= SMALL && img.width / img.height > PANS;
  const cls = [o.wide || o.header ? "wide" : "", pan ? "pan" : "", !o.header && (pan || o.wide) ? "bleed" : "", img.width < SMALL ? "small" : ""].filter(Boolean);
  const full = o.full ? ` data-full="${esc(o.full.src)}" data-w="${o.full.width}" data-h="${o.full.height}"` : "";
  const tag = `<div class="plate"><img src="${esc(img.src)}" width="${img.width}" height="${img.height}" alt="${esc(o.alt)}" loading="lazy" decoding="async"${full}></div>`;
  return figure(cls, tag, o.caption ?? "", o.alt, `<a class="act" data-zoom href="${esc(img.src)}" $NAME>Enlarge</a>`);
}

/** A drawn diagram: no plate, and nothing to link to, so Enlarge waits for the script. */
export function diagramFigure(svg: string, kind: string, name: string, caption = ""): string {
  // Its own width goes on the figure as --w: CSS shrinks it a little to fit, and past that it scrolls.
  const tag = /^<svg\b[^>]*>/.exec(svg)?.[0] ?? "";
  const box = /\bviewBox="[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)"/.exec(tag);
  const size = (k: string, i: number) => Math.round(parseFloat(new RegExp(`\\s${k}="([\\d.]+)"`).exec(tag)?.[1] ?? box?.[i] ?? "0"));
  const w = size("width", 1), h = size("height", 2);
  const open = tag.replace(/\s(width|height|style)="[^"]*"/g, "").replace(/^<svg/, `<svg width="${w}" height="${h}"`);
  return figure(["wide", "bare", "bleed", kind], open + svg.slice(tag.length), caption, name, `<button class="act" type="button" data-zoom hidden $NAME>Enlarge</button>`, `--w:${w}px`);
}

/** "Broken", what couldn't be drawn, and its source. */
export function brokenBox(what: string, message: string, source: string): string {
  const why = message.trim().split("\n").slice(0, 6).join("\n");
  return `<div class="note err" role="note"><b>Broken</b><div><p>This ${what} couldn't be drawn${why ? `: ${esc(why)}` : "."}</p><pre><code>${esc(source)}</code></pre></div></div>`;
}
