import { test } from "node:test";
import assert from "node:assert/strict";
import { closingSentence, contactSentence } from "../src/lib/links.ts";
import { cut, homeLog, projectLog } from "../src/lib/log.ts";
import { renderMarkdown } from "../src/lib/markdown/pipeline.ts";
import { page, tree } from "./helpers.ts";

const draw = (md: string) => renderMarkdown(md, { file: "a", dir: "content", url: "/", findPage: () => undefined, image: () => undefined });
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

test("a log page: headings start a segment, --- carries on under the same one", () => {
  const { before, segments } = cut(draw("Hello.\n\n## Built\n\nOne ==here==.\n\n---\n\nTwo.\n\n## Lined up {.planned}\n\nThree."));
  assert.equal(words(before.map((b) => b.html).join("")), "Hello.");
  assert.deepEqual(segments.map((s) => [s.label, s.id, s.state, s.marked, words(s.html)]), [
    ["Built", "built", "built", true, "One here ."],
    ["", undefined, "built", false, "Two."],
    ["Lined up", "lined-up", "planned", false, "Three."],
  ]);
});

const site = () => tree({
  "content/p/index.md": page("Projects", "children: log\norder: 1\n"),
  "content/p/a/index.md": page("A", "description: First.\norder: 1\nmarked: true\n"),
  "content/p/b/index.md": page("B", "order: 2\n"),
  "content/p/c/index.md": page("C", "order: 3\nstatus: building\n"),
  "content/p/secret/index.md": page("Secret", "hidden: true\n"),
  "content/p/plan/index.md": page("Plan", "order: 9\nroadmap: true\n", "## Now\n\n### Clocked adder *(in progress)*\n\n## Later\n\n### A CPU\n\n### A synth"),
  "content/t/index.md": page("Tools", "children: groups\norder: 2\n"),
  "content/t/x/index.md": page("X", "live: https://example.com/x/\n"),
});

test("Projects is written from the pages' `status` and the roadmap's headings", () => {
  const t = site();
  const log = projectLog(t.bySlug.get("p")!);
  assert.deepEqual(log.map((s) => [s.label, s.state, s.marked, words(s.html)]), [
    ["Built", "built", true, "A First."],
    ["", "built", false, "B"],
    ["Building", "building", false, "C Clocked adder"],
    ["Lined up", "planned", false, "Later A CPU A synth"],
  ]);
  assert.match(log[2].html, /href="\/p\/plan\/#clocked-adder-in-progress"/, "the link is the section's real id");
  const own = cut(draw("## Shipped {.built}\n\nAll of it.")).segments;
  assert.deepEqual(projectLog(t.bySlug.get("p")!, own).slice(0, 2).map((s) => [s.label, s.id, words(s.html)]), [["Shipped", "shipped", "All of it. A First."], ["", undefined, "B"]]);
});

test("an empty home.md lists the projects by state, then the tools at their own addresses", () => {
  const log = homeLog(site().roots);
  assert.deepEqual(log.map((s) => s.label), ["Built", "", "Building", "Lined up", "Tools"]);
  assert.match(log.at(-1)!.html, /<a href="https:\/\/example\.com\/x\/">/);
});

test("the contact sentence and the closing line only name what site.config.yaml gives", () => {
  const all = { email: "a@b.c", linkedin: "https://l", github: "https://g" };
  assert.equal(words(contactSentence(all)), "Email me , or find me on LinkedIn and GitHub .");
  assert.equal(words(contactSentence({ github: "https://g" })), "Find me on GitHub .");
  assert.equal(contactSentence({}), "");
  const closing = "Hiring? {email} me. Code: {github}.";
  assert.match(closingSentence(closing, all), /^Hiring\? <a href="mailto:a@b\.c">Email me<\/a> me\. Code: <a href="https:\/\/g">/);
  assert.equal(closingSentence(closing, { email: "a@b.c" }), contactSentence({ email: "a@b.c" }), "a line with a missing link is replaced, not broken");
});
