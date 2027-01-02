import { parse } from "yaml";
import { z } from "astro/zod";
import { ContentError, formatIssues } from "./errors.ts";

const FILE = "site.config.yaml";

const Font = z.strictObject({
  // Keys are weights (400 regular, 700 bold), or a range such as 400-800 for a variable
  // font; add "italic" for the slanted style, e.g. 400italic or 400-800italic. Checked below.
  files: z.record(z.string(), z.string().startsWith("/", "font paths start with / (they live in public/)")),
  fallback: z.string().default("sans-serif"),
});

const Group = z.strictObject({
  title: z.string().min(1),
  text: z.string().default(""),
  linked: z.boolean({ error: "linked must be true or false" }).default(false),
  pageText: z.string().optional(),
});

/** The site's own fonts, used for whatever `fonts` leaves out. */
const FONTS = {
  text: "atkinson",
  code: "atkinson-mono",
  math: "fira-math",
  registry: {
    atkinson: { files: { "200-800": "/fonts/AtkinsonHyperlegibleNext-Var.woff2", "200-800italic": "/fonts/AtkinsonHyperlegibleNext-Italic-Var.woff2" }, fallback: "system-ui, sans-serif" },
    "atkinson-mono": { files: { "200-800": "/fonts/AtkinsonHyperlegibleMono-Var.woff2" }, fallback: "ui-monospace, monospace" },
    "fira-math": { files: { "400": "/fonts/FiraMath-Regular.woff2" }, fallback: "math, sans-serif" },
  },
};

const Schema = z.strictObject({
  wordmark: z.string({ error: 'wordmark must be one piece of text, like "areeb"' }).min(1).default("areeb"),
  title: z.string().min(1).optional(),
  intro: z.string().default(""),
  description: z.string().default(""),
  contact: z
    .strictObject({
      email: z.string().regex(/^[^\s@:]+@[^\s@]+$/, "must be an email address, without mailto:").optional(),
      linkedin: z.string().startsWith("https://", "must start with https://").optional(),
      github: z.string().startsWith("https://", "must start with https://").optional(),
    })
    .default({}),
  closing: z.string().default(""),
  groups: z.record(z.string().regex(/^[a-z0-9-]+$/, "group names are lowercase-kebab-case"), Group).default({}),
  fonts: z
    .strictObject({
      text: z.string().default(FONTS.text),
      code: z.string().default(FONTS.code),
      math: z.string().default(FONTS.math),
      registry: z.record(z.string().regex(/^[a-z0-9-]+$/, "font names are lowercase-kebab-case"), Font).default({}),
    })
    .default({ text: FONTS.text, code: FONTS.code, math: FONTS.math, registry: {} }),
  reservedSlugs: z.array(z.string()).default([]),
});

export type SiteConfig = Omit<z.infer<typeof Schema>, "title"> & { title: string };
export type Contact = SiteConfig["contact"];
export type GroupEntry = z.infer<typeof Group>;

export function parseConfig(raw: string, file = FILE): SiteConfig {
  let data: unknown;
  try {
    data = parse(raw);
  } catch (e) {
    throw new ContentError(file, `is not valid YAML: ${(e as Error).message}`);
  }
  const r = Schema.safeParse(data ?? {}, { reportInput: true });
  if (!r.success) throw new ContentError(file, "\n  " + formatIssues(r.error.issues as never, Object.keys(Schema.shape)));
  const c = { ...r.data, title: r.data.title ?? r.data.wordmark };
  for (const [name, f] of Object.entries(c.fonts.registry)) {
    for (const key of Object.keys(f.files)) {
      if (!/^[1-9]00(-[1-9]00)?(italic)?$/.test(key)) {
        throw new ContentError(file, `fonts.registry.${name}.files: "${key}" isn't a weight. Use 100–900 (400 is regular, 700 bold), a range such as 400-800 for a variable font, and add "italic" for italics (400italic)`);
      }
    }
  }
  c.fonts.registry = { ...FONTS.registry, ...c.fonts.registry };
  for (const key of ["text", "code", "math"] as const) {
    if (!c.fonts.registry[c.fonts[key]]) {
      throw new ContentError(file, `fonts.${key} is "${c.fonts[key]}", but there is no fonts.registry entry with that name (have: ${Object.keys(c.fonts.registry).join(", ")})`);
    }
  }
  const unknown = /\{(?!email\}|linkedin\}|github\})[^}]*\}/.exec(c.closing);
  if (unknown) throw new ContentError(file, `closing: "${unknown[0]}" isn't one of {email}, {linkedin} and {github}`);
  return c;
}

/** The CSS font-family stack for a registry font. */
export const fontStack = (c: SiteConfig, name: string) => `"${name}", ${c.fonts.registry[name].fallback}`;
