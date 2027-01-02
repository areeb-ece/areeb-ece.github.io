/* Two small additions to Markdown: ==marked words==, and settings in braces at the end of a
   heading or an image, like {wide}. Both work on the parsed tree, so code and maths that
   happen to contain the same characters are left alone. */

type Node = { type: string; value?: string; children?: Node[]; data?: any; position?: any };

// "==" that isn't part of a longer run of equals signs
const DELIM = /(?<!=)==(?!=)/g;

/** Wraps ==…== in <mark>. The words may hold links, bold, code and maths. */
export function applyMarks(node: Node) {
  if (!node.children) return;
  for (const c of node.children) applyMarks(c);
  if (!node.children.some((c) => c.type === "text" && c.value!.includes("=="))) return;

  // Split the text at each "==", then pair an opening one with the next closing one.
  const parts: (Node | { type: "=="; open: boolean; close: boolean })[] = [];
  node.children.forEach((c, i, all) => {
    if (c.type !== "text") return void parts.push(c);
    const v = c.value!;
    let at = 0;
    for (const m of v.matchAll(DELIM)) {
      const before = m.index ? v[m.index - 1] : i > 0 ? "x" : " ";
      const end = m.index! + 2;
      const after = end < v.length ? v[end] : i < all.length - 1 ? "x" : " ";
      if (m.index! > at) parts.push({ type: "text", value: v.slice(at, m.index) });
      parts.push({ type: "==", open: /\S/.test(after), close: /\S/.test(before) });
      at = end;
    }
    if (at < v.length) parts.push({ type: "text", value: v.slice(at) });
  });

  const out: Node[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i] as any;
    if (p.type !== "==") { out.push(p); continue; }
    const j = p.open ? parts.findIndex((q: any, k) => k > i && q.type === "==" && q.close) : -1;
    if (j > i + 1) {
      const inner = parts.slice(i + 1, j).map((q: any) => (q.type === "==" ? { type: "text", value: "==" } : q)) as Node[];
      out.push({ type: "mark", children: inner, data: { hName: "mark" } });
      i = j;
    } else out.push({ type: "text", value: "==" });
  }
  node.children = out;
}

/** Takes `{short="ALU" .planned}` off the end of a heading. Braces that aren't settings stay as text. */
export function headingSettings(node: Node, fail: (msg: string) => never): { short?: string; state?: "built" | "building" | "planned" } {
  const last = node.children?.at(-1);
  const m = last?.type === "text" ? /\s*\{\s*((?:short\s*=|\.)[^{}]*)\}\s*$/.exec(last.value!) : null;
  if (!m) return {};
  const out: { short?: string; state?: any } = {};
  const rest = m[1]
    .replace(/short\s*=\s*(?:"([^"]*)"|'([^']*)')/, (_, a, b) => ((out.short = a ?? b), ""))
    .replace(/\.(built|building|planned)\b/, (_, s) => ((out.state = s), ""))
    .trim();
  if (rest) fail(`a heading doesn't know the setting "${rest}". It takes {short="A shorter name"}, and on a log page {.built}, {.building} or {.planned}.`);
  last!.value = last!.value!.slice(0, m.index);
  return out;
}

export interface ImageSettings { wide: boolean; full?: string }

/** Reads what follows an image on its own line: `{wide}`, `{wide full=./big.webp}`. */
export function imageSettings(text: string, fail: (msg: string) => never): ImageSettings {
  const out: ImageSettings = { wide: false };
  const rest = text
    .trim()
    .slice(1, -1)
    .replace(/\bfull\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/, (_, a, b, c) => ((out.full = a ?? b ?? c), ""))
    .replace(/\bwide\b/, () => ((out.wide = true), ""))
    .trim();
  if (rest) fail(`an image doesn't know the setting "${rest}". It takes {wide} and {full=./bigger-copy.webp}.`);
  return out;
}
