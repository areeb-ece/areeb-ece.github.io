import type { Contact } from "./config.ts";
import { esc } from "./html.ts";
import type { Page } from "./tree.ts";

/** Ends every link that leaves the portfolio. Hidden from screen readers. */
export const ARROW = '<svg class="icon" viewBox="0 0 10 10" aria-hidden="true" focusable="false"><path d="M1.5 8.5 8.5 1.5M3 1.5h5.5V7" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';

const SITE = "https://areeb-ece.github.io";

/** Does this address leave the portfolio? The tools at the same address do: they're sites of their own. */
export function leaves(href: string, reserved: string[]): boolean {
  let path = href;
  if (/^https?:\/\//i.test(href)) {
    if (href !== SITE && !href.startsWith(SITE + "/")) return true;
    path = href.slice(SITE.length) || "/";
  } else if (!href.startsWith("/")) return false;
  return reserved.includes(path.split(/[/?#]/)[1]?.toLowerCase() ?? "");
}

/** Plain text with the arrow held on the same line as its last word. */
export function withArrow(label: string): string {
  const cut = label.lastIndexOf(" ") + 1;
  return `${esc(label.slice(0, cut))}<span class="nw">${esc(label.slice(cut))}${ARROW}</span>`;
}

export const outLink = (label: string, href: string, attrs = "") => `<a${attrs} href="${esc(href)}">${withArrow(label)}</a>`;

/** A linked title, then its description: what a card used to be. */
export function linkLine(page: Page, marked = false, live?: string): string {
  const a = live ? outLink(page.fm.title, live) : `<a href="${page.url}">${esc(page.fm.title)}</a>`;
  const desc = page.fm.description ? `<br>${esc(page.fm.description)}` : "";
  return `<p class="line">${marked ? `<mark>${a}</mark>` : a}${desc}</p>`;
}

const LINKS = { email: "email me", linkedin: "LinkedIn", github: "GitHub" } as const;
type Key = keyof typeof LINKS;

const link = (key: Key, c: Contact, capital: boolean) =>
  key === "email" ? `<a href="mailto:${esc(c.email!)}">${capital ? "Email me" : "email me"}</a>` : outLink(LINKS[key], c[key]!);

function fill(template: string, c: Contact): string {
  // "email me" takes a capital where it starts a sentence
  return template
    .split(/(\{(?:email|linkedin|github)\})/)
    .map((part, i, all) => {
      const key = /^\{(\w+)\}$/.exec(part)?.[1] as Key | undefined;
      return key ? link(key, c, /(^|[.!?]\s+)$/.test(all.slice(0, i).join(""))) : esc(part);
    })
    .join("");
}

/** "Email me, or find me on LinkedIn and GitHub.", from whichever of the three there are. */
export function contactSentence(c: Contact): string {
  const on = (["linkedin", "github"] as const).filter((k) => c[k]).map((k) => `{${k}}`).join(" and ");
  if (!c.email && !on) return "";
  return fill(c.email ? (on ? `{email}, or find me on ${on}.` : "{email}.") : `Find me on ${on}.`, c);
}

/** The last line of a write-up: `closing`, or the sentence above if it names a link that isn't there. */
export function closingSentence(closing: string, c: Contact): string {
  const used = [...closing.matchAll(/\{(\w+)\}/g)].map((m) => m[1] as Key);
  return closing.trim() && used.every((k) => c[k]) ? fill(closing.trim(), c) : contactSentence(c);
}

/** The same links, one to a row, for the contents sheet. */
export const contactItems = (c: Contact) => (["email", "linkedin", "github"] as const).filter((k) => c[k]).map((k) => link(k, c, true));
