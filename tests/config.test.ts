import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseConfig } from "../src/lib/config.ts";

const real = readFileSync(join(import.meta.dirname, "..", "site.config.yaml"), "utf8");

test("the real site.config.yaml is valid", () => {
  const c = parseConfig(real);
  assert.deepEqual(c.wordmark, { left: "AREEB", right: "ECE" });
  assert.deepEqual(c.reservedSlugs, ["prereqflow", "otucalendar", "satisfactorytools", "prayercalendar", "laplaceanalyser", "cubetrace", "homenote"]);
  assert.equal(c.fonts.default, "libre-franklin");
  assert.equal(c.fonts.code, "mononoki");
  assert.deepEqual(c.links.map((l) => l.label), ["LinkedIn", "GitHub", "Email"]);
  assert.ok(c.links.every((l) => /^(https:\/\/|mailto:)/.test(l.href) && !l.href.includes("TODO")), "contact links are real https or mailto links");
});

test("config mistakes name site.config.yaml and the field", () => {
  assert.throws(() => parseConfig(real.replace("default: libre-franklin", "default: comic")), /site\.config\.yaml: fonts\.default is "comic", but there is no fonts\.registry entry/);
  assert.throws(() => parseConfig(real.replace("400-800italic:", "400-800slanted:")), /site\.config\.yaml: fonts\.registry\.libre-franklin\.files: "400-800slanted" isn't a weight/);
  assert.throws(() => parseConfig(real.replace(/^title: .*$/m, "")), /site\.config\.yaml: \n {2}"title" is required/);
  assert.throws(() => parseConfig(real + "\ncolour: blue\n"), /unknown field "colour"/);
  assert.throws(() => parseConfig("title: [oops"), /site\.config\.yaml: is not valid YAML/);
  assert.throws(() => parseConfig(real.replace("{ label: GitHub,", "{ name: GitHub,")), /links\.1/);
});
