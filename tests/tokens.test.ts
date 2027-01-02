import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { schemes } from "../src/lib/palette.ts";
import { themes } from "../src/lib/design.ts";

const { light, dark, system } = schemes();
const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (hex: string) => [0.2126, 0.7152, 0.0722].reduce((n, w, i) => n + w * lin(parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)), 0);
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

test("both schemes define the same colours, and the system copy of dark matches it", () => {
  assert.deepEqual(Object.keys(dark).sort(), Object.keys(light).sort());
  assert.deepEqual(system, dark, "src/styles/tokens.css: the two dark blocks must hold the same values");
  assert.equal(light["color-scheme"], "light");
  assert.equal(dark["color-scheme"], "dark");
});

test("text keeps 4.5:1 and lines that mean something keep 3:1, in both schemes", () => {
  const pairs: [string, string, number][] = [
    ["ink", "paper", 4.5], ["ink-2", "paper", 4.5], ["on-mark", "mark", 4.5], ["ink", "mark", 3],
    ["ink", "code", 4.5], ["ink-2", "code", 4.5], ["error", "paper", 4.5], ["ink", "rule", 4.5],
    ["edge", "paper", 3], ["hatch", "paper", 3], ["on-plate", "plate", 4.5],
  ];
  for (const [name, c] of [["light", light], ["dark", dark]] as const) {
    for (const [fg, bg, need] of pairs) {
      const r = ratio(c[fg], c[bg]);
      assert.ok(r >= need, `src/styles/tokens.css: in the ${name} scheme, --${fg} on --${bg} is ${r.toFixed(2)}:1; it needs ${need}:1`);
    }
  }
});

// ── public/js/scheme.js, run against a pretend browser ────────────────────
const source = readFileSync(join(import.meta.dirname, "..", "public/js/scheme.js"), "utf8");
function run(store: Record<string, string>, systemDark = false) {
  const attrs: Record<string, string> = {};
  const window: any = { matchMedia: () => ({ matches: systemDark }) };
  const localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) };
  const documentElement = {
    setAttribute: (k: string, v: string) => void (attrs[k] = v),
    getAttribute: (k: string) => attrs[k] ?? null,
    removeAttribute: (k: string) => void delete attrs[k],
    classList: { add() {} },
  };
  vm.runInNewContext(source, { window, document: { documentElement }, localStorage, matchMedia: window.matchMedia });
  return { attrs, store, scheme: window.Scheme };
}
const settings = (o: object) => ({ "design.settings": JSON.stringify(o) });

test("a theme saved on any site becomes light or dark, by its color-scheme", () => {
  for (const t of themes()) {
    assert.equal(run(settings({ theme: t.name })).attrs["data-theme"], t.tokens["color-scheme"], `"${t.name}" in public/js/scheme.js`);
  }
});

test("nothing saved, auto, an unknown theme or a broken entry follows the system", () => {
  for (const store of [{}, settings({ theme: "auto" }), settings({ theme: "neon" }), settings({}), { "design.settings": "{oops" }, { "design.settings": "[1]" }]) {
    const a = run({ ...store }, true);
    assert.equal(a.attrs["data-theme"], undefined);
    assert.equal(a.scheme.dark(), true);
    assert.equal(run({ ...store }, false).scheme.dark(), false);
  }
});

test("the choices two older sites kept for themselves still count", () => {
  assert.equal(run({ "prereqflow.theme": "light" }, true).attrs["data-theme"], "light");
  assert.equal(run({ "otucalendar.theme": "dark" }).attrs["data-theme"], "dark");
  assert.equal(run({ "prereqflow.theme": "light", ...settings({ theme: "dark" }) }).attrs["data-theme"], "dark", "the shared entry wins");
});

test("the switch writes only the theme field and keeps everything else", () => {
  const before = { theme: "synthwave", accent: "#ff0000", corners: "round", motion: false, typing: true, sky: { stars: false, density: 2 } };
  const r = run(settings(before));
  r.scheme.save("light");
  assert.deepEqual(JSON.parse(r.store["design.settings"]), { ...before, theme: "light" });
  assert.equal(r.attrs["data-theme"], "light");
});

test("the first save keeps the older motion choice, which the other sites would stop reading", () => {
  const r = run({ "prereqflow.motion": "off" });
  r.scheme.save("dark");
  assert.deepEqual(JSON.parse(r.store["design.settings"]), { motion: false, theme: "dark" });
  const plain = run({});
  plain.scheme.save("dark");
  assert.deepEqual(JSON.parse(plain.store["design.settings"]), { theme: "dark" });
});
