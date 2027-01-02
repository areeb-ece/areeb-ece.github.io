import type { Element, ElementContent } from "hast";

const el = (tagName: string, properties: Record<string, any>, children: ElementContent[] = []): Element => ({ type: "element", tagName, properties, children });
const kids = (n: Element, tag: string) => n.children.filter((c): c is Element => c.type === "element" && c.tagName === tag);
const textOf = (n: any): string => (n.type === "text" ? n.value : (n.children ?? []).map(textOf).join(""));
const has = (n: any, tag: string): boolean => n.tagName === tag || (n.children ?? []).some((c: any) => has(c, tag));

/**
 * `:::settle` around a table: one drawn column goes in before the last one. Each row is a
 * signal, hatched until it settles and steady after, all on one scale; the longest takes
 * 94% of the width. The drawing is hidden from screen readers, because the number is in
 * the next cell.
 */
export function settleTable(table: Element, fail: (msg: string) => never): Element {
  const [head] = kids(table, "thead"), [body] = kids(table, "tbody");
  const rows = body ? kids(body, "tr") : [];
  if (!head || !rows.length) fail(":::settle needs a table with at least one row.");
  const values = rows.map((r) => {
    const cells = kids(r, "td");
    const said = textOf(cells.at(-1) ?? r).trim();
    const m = /^(\d[\d,]*(?:\.\d+)?)\s*(.*)$/.exec(said);
    if (!m || cells.length < 2) fail(`:::settle draws the last column, so every row needs a number there (got "${said}").`);
    return { n: parseFloat(m![1].replace(/,/g, "")), unit: m![2] };
  });
  if (new Set(values.map((v) => v.unit)).size > 1) fail(`:::settle draws every row on one scale, so the last column needs one unit (got ${[...new Set(values.map((v) => `"${v.unit}"`))].join(" and ")}).`);
  const max = Math.max(...values.map((v) => v.n));
  if (!max) fail(":::settle has nothing to draw: every number in the last column is 0.");

  rows.forEach((row, i) => {
    const cells = kids(row, "td");
    const first = { ...cells[0], tagName: "th", properties: { ...cells[0].properties, scope: "row" } };
    const lane = el("td", { className: ["lane"], ariaHidden: "true" }, [
      el("div", { style: `--w:${+((values[i].n / max) * 94).toFixed(2)}%` }, [el("b", {}), el("b", {})]),
    ]);
    row.children = [first, ...cells.slice(1, -1), lane, cells.at(-1)!];
    if (has(cells[0], "mark")) row.properties = { ...row.properties, className: ["hit"] };
  });
  const headRow = kids(head, "tr")[0], heads = kids(headRow, "th");
  headRow.children = [...heads.slice(0, -1), el("th", { className: ["lane"] }, [el("span", { className: ["vh"] }, [{ type: "text", value: "Drawn to scale: hatched until it settles" }])]), heads.at(-1)!];
  table.properties = { ...table.properties, className: ["settle"] };
  return table;
}
