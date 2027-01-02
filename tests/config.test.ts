import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseConfig } from "../src/lib/config.ts";

const real = readFileSync(join(import.meta.dirname, "..", "site.config.yaml"), "utf8");

test("the real site.config.yaml is valid", () => {
  const c = parseConfig(real);
  assert.equal(c.wordmark, "areeb");
  assert.deepEqual(c.reservedSlugs, ["prereqflow", "otucalendar", "gpatools", "satisfactorytools", "prayercalendar", "laplaceanalyser", "cubetrace", "homenote"]);
  assert.deepEqual([c.fonts.text, c.fonts.code, c.fonts.math], ["atkinson", "atkinson-mono", "fira-math"]);
  assert.deepEqual(Object.keys(c.contact).sort(), ["email", "github", "linkedin"]);
  assert.match(c.contact.linkedin!, /^https:\/\//);
  assert.match(c.contact.github!, /^https:\/\//);
  assert.match(c.contact.email!, /^[^@:\s]+@[^@\s]+$/, "the address alone, without mailto:");
  assert.ok(!JSON.stringify(c.contact).includes("TODO"), "contact links are real");
});

test("config mistakes name site.config.yaml and the field", () => {
  assert.throws(() => parseConfig(real.replace("text: atkinson", "text: comic")), /site\.config\.yaml: fonts\.text is "comic", but there is no fonts\.registry entry/);
  const font = real.replace("  # registry:", '  registry: { mine: { files: { "400-800slanted": /fonts/x.woff2 } } }');
  assert.throws(() => parseConfig(font), /site\.config\.yaml: fonts\.registry\.mine\.files: "400-800slanted" isn't a weight/);
  assert.throws(() => parseConfig(real.replace(/^title: .*$/m, "title: 4")), /site\.config\.yaml: \n {2}title/);
  assert.throws(() => parseConfig(real.replace(/^wordmark: .*$/m, "wordmark: { left: A, right: B }")), /wordmark must be one piece of text, like "areeb"/);
  assert.throws(() => parseConfig(real.replace("email: ", "email: mailto:")), /contact\.email: must be an email address, without mailto:/);
  assert.throws(() => parseConfig(real.replace("linkedin: https:", "linkedin: http:")), /contact\.linkedin: must start with https/);
  assert.throws(() => parseConfig(real.replace("{email} or", "{phone} or")), /closing: "\{phone\}" isn't one of/);
  assert.throws(() => parseConfig(real.replace("linked: true", "linked: always")), /linked must be true or false/);
  assert.throws(() => parseConfig(real + "\ncolour: blue\n"), /unknown field "colour"/);
  assert.throws(() => parseConfig("title: [oops"), /site\.config\.yaml: is not valid YAML/);
  assert.throws(() => parseConfig(real.replace("  github: https", "  gitlab: https")), /gitlab/);
});

test("what's left out of site.config.yaml falls back: the site's own fonts, and the wordmark as the title", () => {
  const c = parseConfig("wordmark: areeb\n");
  assert.equal(c.title, "areeb");
  assert.deepEqual(c.contact, {});
  assert.ok(c.fonts.registry[c.fonts.text].files["200-800"]);
  const own = parseConfig("fonts: { text: mine, registry: { mine: { files: { 400: /fonts/Mine.woff2 } } } }");
  assert.equal(own.fonts.text, "mine");
  assert.ok(own.fonts.registry["atkinson-mono"], "the built-in fonts stay available");
});
