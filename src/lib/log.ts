import { esc } from "./html.ts";
import { linkLine } from "./links.ts";
import { headingsOf, IN_PROGRESS, type Block } from "./markdown/pipeline.ts";
import { listed, type Page } from "./tree.ts";

export type State = "built" | "building" | "planned";

/** One segment of the bus and the text beside it. */
export interface Segment {
  /** The word in the margin, a heading. Empty when the segment carries on the one above. */
  label: string;
  id?: string;
  state: State;
  /** Filled: it holds the marked words. */
  marked: boolean;
  html: string;
}

/** The words a log uses when its page doesn't say otherwise. */
const LABELS: Record<State, string> = { built: "Built", building: "Building", planned: "Lined up" };

const segment = (label: string, state: State, blocks: Block[], id?: string): Segment => ({ label, id, state, marked: blocks.some((b) => b.marked), html: blocks.map((b) => b.html).join("\n") });

/**
 * Cuts a page into segments: each `## Heading` starts one, and `---` starts another under
 * the same heading. `before` is whatever comes ahead of the first heading.
 */
export function cut(blocks: Block[]): { before: Block[]; segments: Segment[] } {
  const first = blocks.findIndex((b) => b.heading?.depth === 2);
  const before = first < 0 ? blocks : blocks.slice(0, first);
  const segments: Segment[] = [];
  let head: Block["heading"], open: Block[] | null = null, label = "";
  const close = () => {
    if (open) segments.push(segment(label, head?.state ?? "built", open, label ? head?.id : undefined));
  };
  for (const b of first < 0 ? [] : blocks.slice(first)) {
    if (b.heading?.depth === 2) {
      close();
      head = b.heading;
      label = head.html;
      open = [];
    } else if (b.tag === "hr") {
      close();
      label = "";
      open = [];
    } else open!.push(b);
  }
  close();
  return { before, segments };
}

const line = (html: string, marked = false): Block => ({ tag: "p", html, marked });

/** What's on the roadmap: `### headings`, split by whether they end in "(in progress)". */
function roadmap(page: Page) {
  const link = (h: { id: string; text: string }) => `<a href="${page.url}#${h.id}">${esc(h.text.replace(IN_PROGRESS, ""))}</a>`;
  const building: string[] = [];
  const planned: { title: string; links: string[] }[] = [];
  for (const h of headingsOf(page.body)) {
    if (h.depth === 2) planned.push({ title: h.text, links: [] });
    else if (h.depth === 3) {
      if (IN_PROGRESS.test(h.text)) building.push(link(h));
      else {
        if (!planned.length) planned.push({ title: "", links: [] });
        planned.at(-1)!.links.push(link(h));
      }
    }
  }
  return { building, planned: planned.filter((g) => g.links.length) };
}

/** The first child page marked as the one to look at. */
export const markedChild = (page: Page) => listed(page.children).find((c) => c.fm.marked);

/**
 * The Projects log: the page's children by `status`, then the roadmap's headings. Headings
 * in the page itself, `## Lined up {.planned}`, change a label and open its part with text.
 */
export function projectLog(page: Page, written: Segment[] = []): Segment[] {
  const pages = listed(page.children).filter((c) => !c.fm.roadmap);
  const plans = listed(page.children).filter((c) => c.fm.roadmap).map(roadmap);
  const marked = markedChild(page);
  const out: Segment[] = [];
  for (const state of ["built", "building", "planned"] as const) {
    const own = written.find((s) => s.state === state && s.label);
    const label = own?.label ?? LABELS[state];
    const id = own?.id ?? state;
    const opening = own?.html ? [line(own.html, own.marked)] : [];
    const entries = pages.filter((p) => p.fm.status === state).map((p) => line(linkLine(p, p === marked), p === marked));
    if (state === "built") {
      // one segment for each thing that exists
      entries.forEach((e, i) => out.push(segment(i ? "" : label, state, i ? [e] : [...opening, e], i ? undefined : id)));
      continue;
    }
    if (state === "building") entries.push(...plans.flatMap((r) => r.building).map((a) => line(`<p class="line">${a}</p>`)));
    else for (const g of plans.flatMap((r) => r.planned)) entries.push(line(`${g.title ? `<h3>${esc(g.title)}</h3>` : ""}<ul>${g.links.map((a) => `<li>${a}</li>`).join("")}</ul>`));
    if (entries.length) out.push(segment(label, state, [...opening, ...entries], id));
  }
  return out;
}

/** The home log when home.md is empty: every project by state, then the tools. */
export function homeLog(roots: Page[]): Segment[] {
  return listed(roots).flatMap((p) => {
    if (p.fm.children === "log") return projectLog(p);
    const kids = listed(p.children);
    if (!kids.length) return [];
    // a tool's own address, as on the tool list
    return [segment(esc(p.fm.title), "built", kids.map((k) => line(linkLine(k, false, k.fm.live))), p.slug)];
  });
}
