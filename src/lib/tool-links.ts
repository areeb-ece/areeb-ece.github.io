import { outLink } from "./links.ts";

export interface Tool {
  /** Address of the live tool. */
  live?: string;
  /** What to call it. */
  name?: string;
  /** Address of the repository. */
  repo?: string;
}

const ALLOWED = ["live", "name", "repo"];

/** Checks a ::tool block's settings. Returns a message for Areeb, or null when they're fine. */
export function toolProblem(attrs: Record<string, string | null | undefined>): string | null {
  const unknown = Object.keys(attrs).filter((k) => !ALLOWED.includes(k));
  if (unknown.length) return `::tool doesn't know "${unknown[0]}". It takes live="…", name="…" and repo="…".`;
  const { live, name, repo } = attrs;
  if (!live && !repo) return 'a ::tool block needs a live="https://…" link, a repo="https://github.com/…" link, or both.';
  if (live && !name) return `::tool has a live link but no name. Add name="Tool Name": the button reads "Open Tool Name".`;
  if (name && !live) return '::tool has a name but no live="https://…" link. The name is only shown on the live button.';
  for (const [k, v] of [["live", live], ["repo", repo]] as const) {
    if (v && !/^https:\/\/\S+$/.test(v)) return `::tool's ${k}="${v}" isn't a web address. Use a full link starting with https://.`;
  }
  return null;
}

const onGitHub = (url: string) => (/^https:\/\/github\.com\//i.test(url) ? " on GitHub" : "");

/** One solid button for the main action, and a plain link for the other. */
export function toolButtons({ live, name, repo }: Tool): string {
  const main = live ? outLink(`Open ${name}`, live, ' class="btn"') : outLink(`Get the code${onGitHub(repo!)}`, repo!, ' class="btn"');
  return `<p class="acts">${main}${live && repo ? outLink(`Code${onGitHub(repo)}`, repo) : ""}</p>`;
}
