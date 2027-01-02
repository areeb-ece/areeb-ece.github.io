/** Parses the text after the language in a fence: `title="alu.v" alt="…" {1,4-6}`. */
export function parseMeta(meta: string | null): { title: string | null; alt: string | null; lines: Set<number> } {
  const lines = new Set<number>();
  const get = (key: string) => {
    const m = meta ? new RegExp(`(?:^|\\s)${key}=(?:"([^"]*)"|'([^']*)'|(\\S+))`).exec(meta) : null;
    return m ? (m[1] ?? m[2] ?? m[3]) : null;
  };
  const ranges = meta ? /\{([\d,\s-]+)\}/.exec(meta) : null;
  if (ranges) {
    for (const part of ranges[1].split(",")) {
      const [a, b] = part.trim().split("-").map((n) => parseInt(n, 10));
      if (Number.isNaN(a)) continue;
      for (let i = a; i <= (Number.isNaN(b) || b === undefined ? a : b); i++) lines.add(i);
    }
  }
  return { title: get("title"), alt: get("alt"), lines };
}
