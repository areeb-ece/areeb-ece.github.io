/* End-to-end check of the built site in a real browser (Playwright).
 * Run after `npm run build`:  npm run test:browser   (Chromium)
 *                             BROWSER=firefox npm run test:browser
 * Serves dist/ locally and checks every page (CSP, section ids, width, contrast, focus),
 * the light/dark switch, the contents, the figure viewer, strips, copying, paper, the
 * kitchen sink and the JS budget. Screenshots go to test-results/screenshots/ (uploaded
 * as a CI artifact). */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import assert from "node:assert/strict";
import { chromium, firefox } from "playwright";
import { serve } from "./serve.js";
import { buildTree, listed } from "../src/lib/tree.ts";
import { parseConfig } from "../src/lib/config.ts";

const ROOT = path.join(import.meta.dirname, "..");
const DIST = path.join(ROOT, "dist");
const BROWSER = process.env.BROWSER || "chromium";
const ENGINES = { chromium, firefox };
if (!ENGINES[BROWSER]) throw new Error(`BROWSER must be one of: ${Object.keys(ENGINES).join(", ")}`);
const IS_CHROMIUM = BROWSER === "chromium";
const SHOTS = path.join(ROOT, "test-results", "screenshots", IS_CHROMIUM ? "" : BROWSER);
const VIEW = { width: 1440, height: 900 };
const results = [];
const ok = (msg) => (results.push(msg), console.log(`ok [${BROWSER}] ${msg}`));

function walk(dir) {
  return fs.readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return fs.statSync(p).isDirectory() ? walk(p) : [p];
  });
}

// ── static checks on dist/ ────────────────────────────────────────────────
const htmlFiles = walk(DIST).filter((f) => f.endsWith(".html"));
for (const f of htmlFiles) {
  const html = fs.readFileSync(f, "utf8");
  const rel = path.relative(DIST, f);
  const head = html.slice(0, html.indexOf("</head>"));
  assert.match(head, /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline';/, `${rel}: strict CSP meta`);
  assert.ok(head.indexOf("Content-Security-Policy") < head.search(/<(link|script)\b/), `${rel}: CSP comes before any resource`);
  for (const tag of html.match(/<script\b[^>]*>/g) ?? []) assert.match(tag, /\ssrc=|type="application\/json"/, `${rel}: no inline scripts (${tag})`);
  assert.doesNotMatch(html, /<style\b/, `${rel}: no <style> elements`);
  assert.doesNotMatch(html, /<(script|img)\b[^>]*\ssrc="(https?:)?\/\/|<link\b(?![^>]*rel="canonical")[^>]*href="(https?:)?\/\//, `${rel}: nothing loaded from other sites`);
}
// People link to sections: every id the site had before the redesign still exists.
const liveIds = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/live-ids.json"), "utf8"));
let idCount = 0;
for (const [url, ids] of Object.entries(liveIds)) {
  const html = fs.readFileSync(path.join(DIST, url, url.endsWith("/") ? "index.html" : ""), "utf8");
  for (const id of ids) assert.ok(html.includes(`id="${id}"`), `${url} still has #${id}`), idCount++;
}
ok(`section ids: all ${idCount} from before the redesign still exist`);

ok(`static: ${htmlFiles.length} pages have the CSP, no inline scripts or <style>, nothing external`);

const jsFiles = walk(DIST).filter((f) => f.endsWith(".js"));
const jsGzip = jsFiles.reduce((n, f) => n + zlib.gzipSync(fs.readFileSync(f), { level: 9 }).length, 0);
assert.ok(jsGzip <= 15 * 1024, `client JS is ${jsGzip} bytes gzipped (budget 15 KB)`);
const own = jsFiles.filter((f) => !path.relative(DIST, f).startsWith("design"));
const ownGzip = own.reduce((n, f) => n + zlib.gzipSync(fs.readFileSync(f), { level: 9 }).length, 0);
assert.ok(ownGzip <= 6 * 1024, `this site's own JS is ${ownGzip} bytes gzipped (budget 6 KB)`);
ok(`client JS budget: ${(ownGzip / 1024).toFixed(1)} KB of this site's own (≤ 6 KB); ${(jsGzip / 1024).toFixed(1)} KB gzipped across ${jsFiles.length} files (≤ 15 KB)`);

// Pages: every built page except 404 and the shared design system's reference sheet
// (/design/components.html, which has checks of its own below).
const pages = htmlFiles
  .map((f) => "/" + path.relative(DIST, f).split(path.sep).join("/").replace(/index\.html$/, ""))
  .filter((u) => u !== "/404.html" && !u.startsWith("/design/"));

const { server, base } = await serve(DIST);
const browser = await ENGINES[BROWSER].launch(IS_CHROMIUM && process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const problems = [];

/** A fresh context that records console errors, page errors and CSP violations. */
async function context(opts = {}) {
  const ctx = await browser.newContext({ viewport: VIEW, ...opts });
  await ctx.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`));
    window.__longTasks = [];
    try {
      new PerformanceObserver((l) => window.__longTasks.push(...l.getEntries().map((e) => ({ start: e.startTime, duration: e.duration })))).observe({ type: "longtask", buffered: true });
    } catch {}
  });
  ctx.on("page", (page) => {
    page.on("console", (m) => m.type() === "error" && !/status of 404/.test(m.text()) && problems.push(`${page.url()}: ${m.text()}`));
    page.on("pageerror", (e) => problems.push(`${page.url()}: ${e.message}`));
    // Never leave a page while its lazy banners are still downloading: Firefox logs an image
    // cut off mid-transfer as "Image corrupt or truncated", which says nothing about the site.
    for (const nav of ["goto", "reload"]) {
      const go = page[nav].bind(page);
      page[nav] = async (...args) => (await settle(page), go(...args));
    }
  });
  const close = ctx.close.bind(ctx);
  ctx.close = async (...args) => {
    for (const page of ctx.pages()) await settle(page);
    return close(...args);
  };
  return ctx;
}
/** Waits until the page has had no network traffic for 500 ms (or 5 s pass). */
const settle = (page) => page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, ...(IS_CHROMIUM && { isMobile: true }) };
const choose = (page, settings) => page.addInitScript((v) => localStorage.setItem("design.settings", v), JSON.stringify(settings));
const scheme = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const WHITE = "rgb(255, 255, 255)";

try {
  fs.mkdirSync(SHOTS, { recursive: true });

  const checks = [];

  // ── nothing waits: the whole page is there at first paint ─────────────
  for (const [label, opts] of [["scripts on", {}], ["reduced motion", { reducedMotion: "reduce" }], ["JavaScript off", { javaScriptEnabled: false }]]) checks.push(async () => {
    const ctx = await context(opts);
    const page = await ctx.newPage();
    for (const url of pages) {
      await page.goto(base + url, { waitUntil: "domcontentloaded" });
      const s = await page.evaluate(() => ({
        hidden: [...document.querySelectorAll("main h1, main h2, main h3, main p, main li, main figure, main table")]
          .filter((e) => !e.closest("dialog, .sheet, .bar, .vh, .lane, .rail") && (e.getBoundingClientRect().height < 1 || getComputedStyle(e).opacity !== "1" || getComputedStyle(e).visibility !== "visible"))
          .map((e) => e.outerHTML.slice(0, 80)),
        moving: document.getAnimations().length,
      }));
      assert.deepEqual(s, { hidden: [], moving: 0 }, `${label} ${url}`);
    }
    if (opts.javaScriptEnabled === false) {
      assert.ok(!(await page.isVisible(".switch")), "no switch that wouldn't work");
      await page.goto(base + "/projects/minecraft-adder/");
      assert.match(await page.getAttribute("figure a.act", "href"), /^\/_astro\/.+\.webp$/, "Enlarge is a link to the picture");
      assert.ok(!(await page.isVisible(".copy, button.act")), "nor buttons that wouldn't");
      await page.setViewportSize(PHONE.viewport);
      await page.click(".bar a");
      assert.ok(await page.$eval("#contents-list", (e) => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.height > 100; }), "the contents bar goes to a list at the end");
      assert.ok(await page.isVisible('header a[href="/projects/"]'), "and the pages can still be reached");
    }
    ok(`${label}: every page is complete at once, with nothing moving`);
    await ctx.close();
  });

  // ── every page that isn't hidden can be reached by its links ─────────
  checks.push(async () => {
    const md = {};
    const assets = [];
    for (const f of walk(path.join(ROOT, "content"))) {
      const rel = path.relative(ROOT, f).split(path.sep).join("/");
      if (rel.endsWith(".md")) md[rel] = fs.readFileSync(f, "utf8");
      else assets.push(rel);
    }
    const config = parseConfig(fs.readFileSync(path.join(ROOT, "site.config.yaml"), "utf8"));
    const tree = buildTree({ markdown: md, assets, reservedSlugs: config.reservedSlugs, includeDrafts: false });
    const expected = [];
    const visit = (ps) => listed(ps).forEach((p) => (expected.push(p.url), visit(p.children)));
    visit(tree.roots);

    const ctx = await context();
    const page = await ctx.newPage();
    const seen = new Set(["/"]);
    for (const url of seen) {
      await page.goto(base + url);
      const links = await page.$$eval("a[href^='/']", (as) => as.map((a) => new URL(a.href).pathname));
      for (const l of links) if (pages.includes(l)) seen.add(l);
      const here = await page.$$eval('header nav a[aria-current]', (as) => as.map((a) => new URL(a.href).pathname));
      const top = tree.roots.find((r) => url.startsWith(r.url) && !r.fm.hidden);
      assert.deepEqual(here, top ? [top.url] : [], `${url}: the header says which part you're in`);
      assert.deepEqual(await page.$$eval("header nav a:not([href='#contact'])", (as) => as.map((a) => new URL(a.href).pathname)), listed(tree.roots).map((r) => r.url), `${url}: the header lists the top-level pages`);
      const broken = await page.$$eval("a[href^='#']", (as) => as.map((a) => a.getAttribute("href")).filter((h) => !document.getElementById(decodeURIComponent(h.slice(1)))));
      assert.deepEqual(broken, [], `${url}: links inside the page go somewhere`);
    }
    assert.deepEqual([...seen].filter((u) => u !== "/").sort(), expected.sort(), "links reach every page in content/, and no hidden or draft one");
    ok(`links: all ${expected.length} pages can be reached from the home page; hidden and drafts stay out`);
    await ctx.close();
  });

  // ── section links and reloads keep their place ────────────────────────
  const timed = async () => {
    const ctx = await context();
    const page = await ctx.newPage();
    await page.goto(base + "/projects/alu/#the-critical-path");
    await settle(page);
    const top = () => page.$eval("#the-critical-path", (h) => Math.round(h.getBoundingClientRect().top));
    assert.ok(Math.abs(await top()) < 120, `the section is at the top of the window (${await top()} px)`);
    await page.goto(base + "/projects/alu/");
    await settle(page);
    await page.evaluate(() => window.scrollTo(0, 2500));
    await page.waitForTimeout(300);
    await Promise.all([page.waitForEvent("load"), page.evaluate(() => location.reload())]);
    await settle(page);
    assert.ok((await page.evaluate(() => scrollY)) > 2000, "a reload keeps the place");
    ok("section links and reloads keep their place");

    if (IS_CHROMIUM) {
      await page.goto(base + "/_kitchen-sink/");
      await settle(page);
      const from = await page.evaluate(() => performance.now());
      for (let y = 0; y < 8000; y += 400) await page.evaluate((y) => new Promise((done) => (scrollTo(0, y), requestAnimationFrame(done))), y);
      const long = (await page.evaluate(() => window.__longTasks)).filter((t) => t.start >= from);
      assert.deepEqual(long, [], "no long tasks while scrolling");
      ok("performance: no long tasks (> 50 ms) while the kitchen sink scrolls");
    }
    await ctx.close();
  };

  // ── light and dark ────────────────────────────────────────────────────
  checks.push(async () => {
    for (const [system, white] of [["light", true], ["dark", false]]) {
      const ctx = await context({ colorScheme: system });
      const page = await ctx.newPage();
      await page.goto(base + "/");
      assert.equal((await scheme(page)) === WHITE, white, `with nothing saved, the page follows a ${system} system`);
      assert.equal(await page.getAttribute(".switch", "aria-checked"), String(!white));
      assert.equal(await page.evaluate(() => localStorage.length), 0, "and saves nothing by itself");
      await page.emulateMedia({ colorScheme: white ? "dark" : "light" });
      assert.equal((await scheme(page)) === WHITE, !white, "and keeps following it");
      await ctx.close();
    }
    const ctx = await context({ colorScheme: "light" });
    const page = await ctx.newPage();
    const shared = { theme: "sepia", typing: false, motion: false, sky: { density: 2 } };
    await page.goto(base + "/projects/");
    await page.evaluate((s) => localStorage.setItem("design.settings", JSON.stringify(s)), shared);
    await page.reload();
    const other = await ctx.newPage();
    await other.goto(base + "/projects/alu/");
    await page.bringToFront();
    await page.click(".switch");
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("design.settings"))), { ...shared, theme: "dark" }, "the switch writes only `theme`");
    assert.notEqual(await scheme(page), WHITE);
    await other.waitForFunction(() => document.documentElement.dataset.theme === "dark");
    assert.equal(await other.getAttribute(".switch", "aria-checked"), "true", "another open page follows");
    await page.goto(base + "/projects/minecraft-adder/", { waitUntil: "commit" });
    await page.waitForSelector("body");
    assert.equal(await page.getAttribute("html", "data-theme"), "dark", "applied before the page renders");
    await page.focus(".switch");
    await page.keyboard.press("Space");
    assert.equal(await scheme(page), WHITE, "the keyboard works it too");
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("design.settings")).theme), "light");

    // every theme of the shared design counts as the scheme it was drawn in
    const css = fs.readFileSync(path.join(ROOT, "public/design/tokens.css"), "utf8");
    const themes = [...css.matchAll(/^:root(?:, |\[)data-theme="([\w-]+)"|^:root, \[data-theme="([\w-]+)"/gm)].map((m) => m[1] ?? m[2]);
    for (const t of themes) {
      await page.evaluate((t) => localStorage.setItem("design.settings", JSON.stringify({ theme: t })), t);
      await page.goto(base + "/design/components.html");
      const drawn = await page.evaluate((t) => ((document.documentElement.dataset.theme = t), getComputedStyle(document.documentElement).colorScheme), t);
      await page.goto(base + "/404.html");
      assert.equal(await page.getAttribute("html", "data-theme"), drawn, `the old theme "${t}"`);
    }
    for (const bad of ["{oops", "[]", '{"theme":"nope"}']) {
      await page.evaluate((v) => localStorage.setItem("design.settings", v), bad);
      await page.reload();
      assert.equal(await scheme(page), WHITE, `${bad} falls back to the system`);
    }
    ok(`switch: follows the system, writes only its own field, no flash, other tabs follow, all ${themes.length} old themes still mean light or dark`);
    await ctx.close();
  });

  // ── a write-up's contents ─────────────────────────────────────────────
  checks.push(async () => {
    const ctx = await context({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(base + "/projects/alu/");
    await settle(page);
    const heads = await page.$$eval("article > h2.h", (hs) => hs.map((h) => h.id));
    assert.deepEqual(await page.$$eval(".rail .toc a", (as) => as.map((a) => a.hash.slice(1))), heads, "the bus lists every section");
    const on = () => page.$$eval(".rail .toc li", (ls) => ls.flatMap((l, i) => (l.querySelector(".seg.on") && l.querySelector("a[aria-current]") ? [i] : [])));
    assert.deepEqual(await on(), [], "nothing is marked above the first section");
    for (const i of [1, heads.length - 2]) {
      await page.click(`.rail .toc li:nth-child(${i + 1}) a`);
      await page.waitForFunction((i) => document.querySelectorAll(".rail .toc li")[i].querySelector(".seg.on"), i);
      assert.deepEqual(await on(), [i], "the section you're in is the filled one");
      const at = await page.evaluate((i) => { const c = document.querySelector(".rail .cursor").getBoundingClientRect(), li = document.querySelectorAll(".rail .toc li")[i].getBoundingClientRect(); return c.top >= li.top - 2 && c.bottom <= li.bottom + 2; }, i);
      assert.ok(at, "and the cursor line is on it");
    }
    const short = heads.length - 2;
    await page.goto(base + "/projects/");
    await page.goto(base + `/projects/alu/#${heads[short]}`);
    await page.waitForFunction((i) => document.querySelectorAll(".rail .toc li")[i].querySelector(".seg.on"), short);
    await page.waitForTimeout(300);
    for (const height of [560, 768, 860, 1400]) {
      await page.setViewportSize({ width: 1440, height });
      for (let i = 0; i < heads.length; i++) {
        await page.click(`.rail .toc li:nth-child(${i + 1}) a`);
        await page.waitForTimeout(80);
        assert.deepEqual(await on(), [i], `at ${height} px tall, the section you choose is the one marked`);
      }
    }
    await page.setViewportSize(VIEW);
    await page.keyboard.press("Home");
    await page.waitForFunction(() => !document.querySelector(".rail .seg.on"));
    for (const odd of ["#100%", "#%E0%A4%A"]) {
      await page.goto(base + "/projects/");
      await page.goto(base + "/projects/alu/" + odd);
      assert.ok(await page.$("button[data-zoom]"), `${odd} in the address doesn't stop the script`);
    }
    await page.setViewportSize(VIEW);
    await page.goto(base + "/projects/");
    await page.goto(base + `/projects/alu/#${heads[short]}`);
    await page.waitForTimeout(500);
    assert.deepEqual(await on(), [short], "a link straight to a short section near the end marks that one");
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForFunction(() => !document.querySelector(".rail .seg.on"));
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForFunction((n) => document.querySelectorAll(".rail .toc li")[n - 1].querySelector(".seg.on"), heads.length);
    await ctx.close();

    const phone = await context({ ...PHONE, reducedMotion: "reduce" });
    const p = await phone.newPage();
    await p.goto(base + "/projects/alu/");
    await settle(p);
    await p.tap(".bar button");
    assert.ok(await p.isVisible("dialog.sheet"), "the bar opens the contents");
    assert.ok(await p.evaluate(() => document.querySelector("dialog.sheet").contains(document.activeElement)), "and takes the focus there");
    await p.screenshot({ path: path.join(SHOTS, "contents.png") });
    await p.tap("dialog.sheet .toc li:nth-child(3) a");
    await p.waitForFunction(() => !document.querySelector("dialog.sheet").open);
    assert.equal(await p.evaluate(() => document.activeElement.id), heads[2], "a section closes it and gets the focus");
    await p.waitForFunction((h) => document.querySelector(".bar .where").textContent.trim() === h, await p.$eval(`.sheet .toc li:nth-child(3)`, (l) => l.textContent.trim()));
    await p.tap(".bar button");
    await p.keyboard.press("Escape");
    assert.ok(!(await p.isVisible("dialog.sheet")), "Escape closes it");
    assert.ok(await p.evaluate(() => !!document.activeElement.closest(".bar")), "and gives the focus back");
    await p.tap(".bar button");
    await p.touchscreen.tap(195, 40);
    assert.ok(!(await p.isVisible("dialog.sheet")), "so does tapping above it");
    ok("contents: the bus and the bar follow your place; the sheet opens, closes and moves the focus");
    await phone.close();
  });

  // ── the figure viewer ─────────────────────────────────────────────────
  const viewer = async () => {
    const ctx = await context({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(base + "/projects/alu/");
    await settle(page);
    assert.equal(await page.evaluate(() => performance.getEntriesByType("resource").filter((r) => /alu-expanded\./.test(r.name)).length), 0, "the 16,000 px picture isn't loaded with the page");
    const scale = () => page.$eval("dialog.viewer .stage > *", (e) => new DOMMatrix(getComputedStyle(e).transform).a);
    const where = () => page.$eval("dialog.viewer .stage > *", (e) => { const m = new DOMMatrix(getComputedStyle(e).transform); return [m.e, m.f].map(Math.round); });
    const figures = await page.$$("figure.fig");
    for (const f of figures) {
      const b = await f.$("button[data-zoom]");
      await b.scrollIntoViewIfNeeded();
      await b.click();
      assert.ok(await page.isVisible("dialog.viewer"));
      const onPage = await f.$eval("img, svg", (e) => e.getBoundingClientRect().width);
      assert.ok((await page.$eval("dialog.viewer .stage > *", (e) => e.getBoundingClientRect().width)) > onPage - 1, "no smaller than it is on the page");
      const fits = await page.$eval("dialog.viewer .stage", (s) => { const a = s.getBoundingClientRect(), b = s.firstElementChild.getBoundingClientRect(); return b.width <= a.width + 1 && b.height <= a.height + 1; });
      assert.ok(fits, "it opens with the whole picture in view");
      assert.ok((await page.textContent("dialog.viewer .cap")).length > 3, "and says what it is");
      await page.keyboard.press("Escape");
      assert.ok(await b.evaluate((e) => e === document.activeElement), "Escape closes it and gives the focus back");
    }
    // as a browser short of memory does
    await page.evaluate(() => { const decode = Image.prototype.decode; Image.prototype.decode = function () { return decode.call(this).then(() => Promise.reject(new DOMException("too big", "EncodingError"))); }; });
    const big = await page.$("figure:has(img[data-full])");
    await (await big.$("button[data-zoom]")).click();
    await page.waitForFunction(() => { const i = document.querySelector("dialog.viewer img"); return /alu-expanded\./.test(i.src) && i.naturalWidth === 16000; }, null, { timeout: 30000 });
    const began = Date.now();
    const whole = await scale();
    await page.click('[data-z="in"]');
    assert.ok((await scale()) > whole, "+ zooms in");
    const drew = Date.now() - began;
    assert.ok(drew < 15000, `the viewer answers a click ${drew} ms after the 16,000 px picture arrives`);
    await page.focus("dialog.viewer .stage");
    const before = await where();
    await page.keyboard.press("ArrowRight");
    assert.ok((await where())[0] < before[0], "arrow keys move the picture");
    await page.mouse.move(700, 500);
    const zoomed = await scale();
    await page.mouse.wheel(0, -300);
    await page.waitForFunction((z) => new DOMMatrix(getComputedStyle(document.querySelector("dialog.viewer .stage > *")).transform).a > z, zoomed);
    const held = await where();
    await page.mouse.down();
    await page.mouse.move(640, 470, { steps: 4 });
    await page.mouse.up();
    assert.notDeepEqual(await where(), held, "dragging moves it");
    await page.click('[data-z="full"]');
    assert.ok(Math.abs((await scale()) - 1) < 1e-6, "1:1 is the picture's own size");
    await page.screenshot({ path: path.join(SHOTS, "viewer.png") });
    await page.keyboard.press("0");
    assert.ok(Math.abs((await scale()) - whole) < 1e-6, "0 fits it again");
    assert.ok(await page.isDisabled('[data-z="out"]'), "and there's nothing further out");
    await page.click('[data-z="close"]');
    assert.ok(!(await page.isVisible("dialog.viewer")));
    await page.goto(base + "/_kitchen-sink/");
    await settle(page);
    for (const kind of ["mermaid", "wavedrom"]) {
      const look = (root) => root.$$eval("rect", (rs) => rs.map((r) => { const c = getComputedStyle(r); return [c.rx, c.filter, c.fill, c.stroke].join(); }));
      for (const f of await page.$$(`figure.${kind}:has(button[data-zoom])`)) {
        await (await f.$("button[data-zoom]")).click();
        assert.ok(await page.$eval("dialog.viewer .stage svg", (s) => s.getBoundingClientRect().width > 300), `${kind}: diagrams enlarge too`);
        assert.deepEqual(await look(await page.$("dialog.viewer .stage")), await look(f), `${kind}: looking as it does on the page`);
        await page.keyboard.press("Escape");
      }
    }
    ok(`viewer: all ${figures.length} ALU pictures and the diagrams open whole, zoom by button, wheel and key, drag, and give the focus back (the 16,000 px one answers in ${drew} ms)`);
    await ctx.close();
  };

  // ── anything too wide scrolls inside itself, with a track ─────────────
  checks.push(async () => {
    const ctx = await context({ ...PHONE, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    let scrolling = 0;
    for (const url of pages) {
      await page.goto(base + url);
      await settle(page);
      const bad = await page.$$eval(".strip", (all) => all.filter((s) => (s.scrollWidth > s.clientWidth + 2) !== (s.tabIndex === 0 && !!s.getAttribute("aria-label") && s.nextElementSibling.getBoundingClientRect().height > 0)).map((s) => s.outerHTML.slice(0, 100)));
      assert.deepEqual(bad, [], `${url}: exactly the strips that overflow can be focused, are named and show their track`);
      scrolling += await page.$$eval(".strip.over", (s) => s.length);
    }
    assert.ok(scrolling > 5, `some do overflow (${scrolling})`);
    await page.goto(base + "/projects/minecraft-adder/");
    await settle(page);
    const s = page.locator("figure.pan .strip.over").first();
    await s.focus();
    const left = () => s.evaluate((e) => parseFloat(e.nextElementSibling.firstElementChild.style.left));
    assert.equal(await left(), 0);
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
    await page.waitForFunction(() => document.activeElement.scrollLeft > 20);
    await page.waitForTimeout(200);
    assert.ok((await left()) > 1, "arrow keys scroll it, and the track follows");
    ok(`strips: ${scrolling} on a phone scroll by themselves, by keyboard too, each with a track`);
    await ctx.close();
  });

  // ── kitchen sink renders everything ───────────────────────────────────
  checks.push(async () => {
    const ctx = await context(IS_CHROMIUM ? { reducedMotion: "reduce", permissions: ["clipboard-read", "clipboard-write"] } : { reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(base + "/_kitchen-sink/");
    await page.waitForLoadState("networkidle");
    for (const sel of [".eq math[display=block]", "p math", ".note.err", "figure.code pre .l", "figure.code .l.hit", "figure.code .k", "figure.code .cm", "figure.mermaid svg", "figure.wavedrom svg", ".note:not(.warn, .err)", ".note.warn", "p.line a", "figure.fig figcaption", "table", "table.settle .lane", ".fns", ".tasks", "mark", ".btn"]) {
      assert.ok(await page.$(sel), `kitchen sink has ${sel}`);
    }
    const langs = await page.$$eval("figure.code figcaption > span", (fs) => fs.map((f) => f.firstChild?.data?.replace(/, $/, "")));
    for (const l of ["Verilog", "SystemVerilog", "VHDL", "C", "C++", "Python", "MATLAB", "Assembly", "Tcl", "Shell", "JSON", "YAML"]) assert.ok(langs.includes(l), `code block for ${l}`);
    const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, "")));
    for (const f of ["atkinson", "atkinson-mono", "fira-math"]) assert.ok(fonts.includes(f), `${f} loads from the site`);
    assert.ok(await page.isVisible("figure.code .copy"), "copy buttons are shown");
    await page.click("figure.code .copy");
    await page.waitForFunction(() => document.querySelector("[role=status]").textContent === "Code copied");
    if (IS_CHROMIUM) {
      assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^module counter[^\n]*\n {2}\S/, "with its line breaks");
      await page.click("#text .self");
      await page.waitForFunction(() => document.querySelector("[role=status]").textContent === "Link copied");
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), base + "/_kitchen-sink/#text", "# copies the section's address");
    }
    assert.ok((await page.textContent("#text")).startsWith("Text"), "the heading stays as it was");
    ok("kitchen sink: math, code (12 languages), Mermaid, WaveDrom, notes, links, figures, tables, footnotes, marks, copying");

    // WaveDrom's wave segments are <use> copies; if their styling doesn't reach them they
    // render as solid black (that happened in Firefox). Count near-black pixels.
    const wd = (await page.locator("figure.wavedrom").first().screenshot()).toString("base64");
    const probe = await browser.newPage();
    const dark = await probe.evaluate(async (b64) => {
      const img = new Image();
      img.src = "data:image/png;base64," + b64;
      await img.decode();
      const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) < 8) n++;
      return n / (d.length / 4);
    }, wd);
    await probe.close();
    assert.ok(dark < 0.002, `WaveDrom diagram is ${(dark * 100).toFixed(1)}% near-black pixels (its shapes lost their styling)`);
    ok(`WaveDrom: wave shapes are styled, no black fills (${(dark * 100).toFixed(2)}% near-black)`);
    await page.screenshot({ path: path.join(SHOTS, "kitchen-sink.png"), fullPage: true });
    for (const [url, name] of [["/", "home"], ["/projects/", "category"], ["/tools/", "tools"], ["/projects/minecraft-adder/", "project"], ["/nope/", "404"]]) {
      await page.goto(base + url);
      await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: name === "project" });
    }
    assert.equal(await page.textContent("h1"), "Nothing here.");
    assert.ok(await page.isVisible('header a[href="/projects/"]'), "the 404 page keeps the header");
    assert.ok(await page.$("#contact"), "and a way to get in touch");
    ok("screenshots saved; 404 page keeps the header");
    await ctx.close();
  });

  // ── reading: contrast, diagrams, targets and focus, in both schemes ───
  for (const theme of ["light", "dark"]) checks.push(async () => {
    const ctx = await context({ reducedMotion: "reduce", colorScheme: theme });
    const page = await ctx.newPage();
    let least = Infinity;
    for (const url of [...pages, "/404.html"]) {
      await page.goto(base + url);
      const r = await page.evaluate(() => {
        const parse = (c) => { let m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(c); if (m) return [+m[1] / 255, +m[2] / 255, +m[3] / 255, m[4] === undefined ? 1 : +m[4]]; m = /color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?\)/.exec(c); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null; };
        const over = (t, u) => t.slice(0, 3).map((v, i) => v * t[3] + u[i] * (1 - t[3])).concat(1);
        const behind = (el) => { const st = []; for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c[3] > 0) { st.push(c); if (c[3] >= 1) break; } } return st.reverse().reduce((a, c) => over(c, a), [1, 1, 1, 1]); };
        const lum = (c) => c.slice(0, 3).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
        const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
        let min = Infinity, what = "", mark = null;
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n; (n = walk.nextNode()); ) {
          const el = n.parentElement;
          if (!n.data.trim() || el.closest("script, dialog, .vh, .skip") || !el.getClientRects().length) continue;
          const svg = el.closest("svg"), fg = parse(svg && !(el instanceof HTMLElement) ? getComputedStyle(el).fill : getComputedStyle(el).color);
          if (!fg || (!fg[3] && el.closest("math"))) continue; // an overbar: its character gives way to a drawn line
          const bg = behind(el), c = ratio(over(fg, bg), bg);
          if (c < min) { min = c; what = n.data.trim().slice(0, 24); }
        }
        return { min, what };
      });
      assert.ok(r.min >= 4.5, `${theme} ${url}: "${r.what}" is ${r.min.toFixed(2)}:1`);
      least = Math.min(least, r.min);
    }
    ok(`contrast, ${theme}: all text on every page is at least ${least.toFixed(2)}:1, code and marked words included`);

    // Tab reaches every control, and each one shows a ring
    for (const url of ["/", "/projects/", "/tools/", "/projects/minecraft-adder/", "/tools/prereqflow-notes/"]) {
      await page.goto(base + url);
      await settle(page);
      const reachable = await page.$$eval("a[href], button:not([disabled]), [tabindex='0']", (es) => es.filter((e) => e.getClientRects().length && getComputedStyle(e).visibility === "visible").length);
      const seen = new Set();
      for (let i = 0; i < reachable + 2; i++) {
        await page.keyboard.press("Tab");
        const f = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return null;
          const cs = getComputedStyle(el);
          return { key: [...document.querySelectorAll("*")].indexOf(el), what: el.outerHTML.slice(0, 80), ring: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2 };
        });
        if (!f) continue;
        assert.ok(f.ring, `${theme} ${url}: focus ring on ${f.what}`);
        seen.add(f.key);
      }
      assert.ok(seen.size >= reachable, `${url}: Tab reaches every control (${seen.size} of ${reachable})`);
    }
    ok(`focus, ${theme}: Tab reaches every control, each with a ring`);
    await ctx.close();
  });

  checks.push(async () => {
    const ctx = await context({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    for (const [width, url] of [[1440, "/projects/minecraft-adder/"], [1440, "/_kitchen-sink/"], [390, "/projects/minecraft-adder/"], [390, "/_kitchen-sink/"]]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(base + url);
      const smallest = await page.evaluate(() => {
        let min = Infinity, where = "";
        for (const svg of document.querySelectorAll("figure.mermaid svg, figure.wavedrom svg")) {
          for (const el of svg.querySelectorAll("text, foreignObject span, foreignObject p, foreignObject div")) {
            if (!el.textContent.trim() || el.querySelector("span, p, div")) continue;
            const h = el.getBoundingClientRect().height;
            if (h > 0 && h < min) { min = h; where = el.textContent.trim().slice(0, 20); }
          }
        }
        return { min, where };
      });
      assert.ok(smallest.min >= 9.5, `${url} at ${width} px: diagram text "${smallest.where}" renders ${smallest.min.toFixed(1)}px tall; diagrams should scroll before their text gets this small`);
    }
    ok("diagrams: no label renders smaller than 9.5 px on a desktop or a phone (wide ones scroll in their figure)");
    await ctx.close();
  });

  // ── every width, from a small phone up: the page never scrolls sideways ──
  checks.push(async () => {
    const ctx = await context();
    const page = await ctx.newPage();
    for (const url of [...pages, "/404.html"]) {
      await page.goto(base + url);
      await settle(page);
      for (const width of [320, 390, 400, 599, 600, 768, 1119, 1120, 1440, 2000]) {
        await page.setViewportSize({ width, height: 800 });
        const s = await page.evaluate(() => {
          const shown = (e) => e.getClientRects().length && getComputedStyle(e).visibility === "visible";
          const nav = [...document.querySelectorAll("header a, header button")].filter(shown).map((e) => e.getBoundingClientRect());
          return {
            w: document.documentElement.scrollWidth,
            clipped: [...document.querySelectorAll("main p, main li, main h1, main h2, main h3, figcaption")].filter((e) => shown(e) && !e.closest(".strip, .vh, dialog") && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.outerHTML.slice(0, 80)),
            navOverlaps: nav.some((a, i) => nav.slice(i + 1).some((b) => a.right > b.left + 1 && b.right > a.left + 1 && a.bottom > b.top + 1 && b.bottom > a.top + 1)),
            short: innerWidth < 600 ? [...document.querySelectorAll("header a, header button, .bar a, .bar button, .btn")].filter((e) => shown(e) && e.getBoundingClientRect().height < 43.5).map((e) => e.outerHTML.slice(0, 80)) : [],
          };
        });
        assert.deepEqual(s, { w: width, clipped: [], navOverlaps: false, short: [] }, `${url} at ${width} px`);
      }
    }
    for (const width of [320, 600, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(base + "/_kitchen-sink/");
      await settle(page);
      const gap = await page.$eval("figure.code.plain", (f) => {
        const l = f.querySelector(".l"), s = f.querySelector(".strip");
        l.textContent = "a long line ".repeat(20).trim();
        s.scrollLeft = s.scrollWidth;
        const r = document.createRange();
        r.selectNodeContents(l);
        return f.querySelector(".copy").getBoundingClientRect().left - r.getBoundingClientRect().right;
      });
      assert.ok(gap >= 0, `${width} px: a long line of plain code scrolls clear of Copy (${gap})`);
    }
    // text set to twice the size in the browser, which isn't the same as zooming
    await page.setViewportSize({ width: 390, height: 800 });
    for (const url of pages) {
      await page.goto(base + url);
      await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, `${url} with text at 200%`);
    }
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(base + "/_kitchen-sink/");
      const bad = await page.$$eval("figure.code", (fs) => fs.filter((f) => { const c = f.querySelector("figcaption").getBoundingClientRect(), p = f.querySelector("pre").getBoundingClientRect(), b = f.getBoundingClientRect(); const plain = f.matches(".plain"); return (!plain && c.bottom > p.top + 1) || c.height > (plain ? 48 : 64) || c.bottom > b.bottom + 1 || p.bottom > b.bottom + 1; }).map((f) => f.textContent.slice(0, 30)));
      assert.deepEqual(bad, [], `${width} px: Copy is one line tall, above the code, or inside a block with nothing to name`);
    }
    await ctx.close();
    ok("widths: 320 to 2,000 px, no page scrolls sideways, nothing is cut off, targets stay 44 px tall");
  });

  // ── the keyboard never goes under the contents bar ───────────────────
  checks.push(async () => {
    for (const width of [390, 800]) {
      const ctx = await context({ viewport: { width, height: 800 }, reducedMotion: "reduce" });
      const page = await ctx.newPage();
      for (const url of ["/projects/roadmap/", "/_kitchen-sink/", "/projects/alu/"]) {
        await page.goto(base + url);
        await settle(page);
        const n = await page.$$eval("main a[href], main button, main [tabindex='0']", (es) => es.length);
        for (let i = 0; i < n + 8; i++) {
          await page.keyboard.press("Tab");
          const hidden = await page.evaluate(async () => {
            for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
            const el = document.activeElement, bar = document.querySelector(".bar");
            if (!el.closest("main") || el.closest(".bar")) return null;
            const r = el.getBoundingClientRect(), b = bar.getBoundingClientRect();
            return r.bottom > b.top + 1 && r.top < b.bottom && r.height < 400 ? el.outerHTML.slice(0, 90) : null;
          });
          assert.equal(hidden, null, `${url} at ${width} px: covered by the bar`);
        }
      }
      await ctx.close();
    }
    ok("keyboard: nothing that takes the focus ends up behind the contents bar");
  });

  // ── pictures keep their place before they load ───────────────────────
  checks.push(async () => {
    const ctx = await context();
    const page = await ctx.newPage();
    await page.route(/\.(webp|png|svg)$/, () => {}); // never answered
    for (const url of pages) {
      await page.goto(base + url, { waitUntil: "domcontentloaded" });
      const flat = await page.$$eval("main img", (is) => is.filter((i) => { const r = i.getBoundingClientRect(); return !(Math.abs(r.width / r.height - i.getAttribute("width") / i.getAttribute("height")) < 0.05); }).map((i) => i.outerHTML.slice(0, 90)));
      assert.deepEqual(flat, [], `${url}: nothing jumps when they arrive`);
    }
    await page.unrouteAll({ behavior: "ignoreErrors" });
    ok("pictures: each keeps its place before it loads");
    await ctx.close();
  });

  // ── paper ─────────────────────────────────────────────────────────────
  checks.push(async () => {
    const ctx = await context({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await choose(page, { theme: "dark" });
    await page.goto(base + "/projects/alu/");
    await settle(page);
    await page.emulateMedia({ media: "print" });
    await page.setViewportSize({ width: 720, height: 1000 });
    assert.equal(await scheme(page), WHITE, "a dark page still prints on white");
    const shown = await page.$$eval("header nav, .switch, .rail, .bar, .act, .self, .track, dialog, .skip", (es) => es.filter((e) => e.getClientRects().length).map((e) => e.className));
    assert.deepEqual(shown, [], "and without its controls");
    const wide = await page.$$eval("article img, article svg:not(.icon), article table", (es) => es.filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.outerHTML.slice(0, 90)));
    assert.deepEqual(wide, [], "every picture fits the paper");
    await page.goto(base + "/tools/cx68/");
    assert.deepEqual(await page.$eval(".btn", (b) => [getComputedStyle(b).color, getComputedStyle(b).backgroundColor]), ["rgb(0, 0, 0)", "rgba(0, 0, 0, 0)"], "a button doesn't need its fill, which printers leave out");
    if (IS_CHROMIUM) await page.pdf({ path: path.join(SHOTS, "alu.pdf"), format: "Letter" });
    ok("paper: black on white, no controls, whole pictures");
    await ctx.close();
  });

  // ── the shared components (/design/components.html), in every theme ──
  checks.push(async () => {
    const themeNames = [...fs.readFileSync(path.join(ROOT, "public/design/tokens.css"), "utf8").matchAll(/^:root(?:, |\[)data-theme="([\w-]+)"|^:root, \[data-theme="([\w-]+)"/gm)].map((m) => m[1] ?? m[2]);
    const ctx = await context({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    for (const theme of themeNames) {
      await page.addInitScript((t) => localStorage.setItem("design.settings", JSON.stringify({ theme: t })), theme);
      await page.goto(base + "/design/components.html");
      await page.waitForSelector("#designSettings");
      // Colours as the browser computed them (rgb() or color(srgb …)), composited over
      // whatever is behind, so mixed and translucent tokens are measured as seen.
      const bad = await page.evaluate(() => {
        const parse = (c) => {
          let m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(c);
          if (m) return [+m[1] / 255, +m[2] / 255, +m[3] / 255, m[4] === undefined ? 1 : +m[4]];
          m = /color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?\)/.exec(c);
          if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
          return null;
        };
        const over = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3])).concat(1);
        const behind = (el) => {
          const stack = [];
          for (let e = el; e; e = e.parentElement) {
            const c = parse(getComputedStyle(e).backgroundColor);
            if (c && c[3] > 0) { stack.push(c); if (c[3] >= 1) break; }
          }
          return stack.reverse().reduce((acc, c) => over(c, acc), [1, 1, 1, 1]);
        };
        const lum = (c) => c.slice(0, 3).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
        const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
        const out = [];
        const text = ".sd-label, .sd-hint, .sd-error, .sd-btn:not(:disabled), .sd-tag, .sd-callout, .sd-callout-title, .sd-nav a, .sd-tab, .sd-table td, .sd-table th, .sd-table caption, .sd-card-title, .sd-card-meta, .sd-check, .sd-drop, .sd-seg button:not(:disabled), .sd-input:not(:disabled), .sd-kbd, .sd-toast, .ref-cls";
        for (const el of document.querySelectorAll(text)) {
          const fg = parse(getComputedStyle(el).color);
          if (!fg) continue;
          const bg = behind(el);
          const r = ratio(over(fg, bg), bg);
          if (r < 4.5) out.push(`text ${el.className || el.tagName} "${el.textContent.trim().slice(0, 24)}" ${r.toFixed(2)}:1`);
        }
        for (const el of document.querySelectorAll(".sd-input:not(:disabled), .sd-textarea, .sd-select > select")) {
          const line = parse(getComputedStyle(el).borderTopColor);
          const bg = behind(el.parentElement);
          const r = ratio(over(line, bg), bg);
          if (r < 3) out.push(`field border ${el.className || el.tagName} ${r.toFixed(2)}:1`);
        }
        return out;
      });
      assert.deepEqual(bad, [], `components in theme "${theme}": text 4.5:1, field borders 3:1`);
    }

    // Keyboard: every control can be reached with Tab and shows a ring at least 3:1.
    await page.addInitScript(() => localStorage.removeItem("design.settings"));
    await page.goto(base + "/design/components.html");
    await page.waitForSelector("#designSettings");
    const reachable = await page.$$eval("a[href], button:not(:disabled), input:not(:disabled), select, textarea", (els) => els.filter((e) => e.getClientRects().length && !e.closest("[hidden]")).length);
    const seen = new Set();
    for (let i = 0; i < reachable + 5; i++) {
      await page.keyboard.press("Tab");
      const f = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const cs = getComputedStyle(el.matches(".sd-drop input") ? el.closest(".sd-drop") : el);
        return { key: el.outerHTML.slice(0, 80) + [...document.querySelectorAll("*")].indexOf(el), ring: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2 };
      });
      if (!f) continue;
      assert.ok(f.ring, `focus ring visible on ${f.key}`);
      seen.add(f.key);
    }
    assert.ok(seen.size >= reachable - 2, `Tab reaches the controls (${seen.size} of ${reachable})`);
    await page.screenshot({ path: path.join(SHOTS, "components.png"), fullPage: true });
    await ctx.close();

    const phone = await context({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    const p2 = await phone.newPage();
    await p2.goto(base + "/design/components.html");
    assert.equal(await p2.evaluate(() => document.documentElement.scrollWidth), 390, "components at 390 px: no sideways scroll");
    await phone.close();
    ok(`components: text and field borders readable in all ${themeNames.length} themes, every control reachable by Tab with a ring, fits a phone`);
  });

  // The checks share nothing but the browser, so they run side by side, and one that fails
  // doesn't hide the others. Two go first, alone: one times the page, and the other has the
  // browser draw a picture of 109 million pixels, which would hold the rest up.
  const failed = [];
  const run = (check) => check().catch((e) => { failed.push(e); console.error(`FAILED [${BROWSER}]`, e); });
  await run(timed);
  await run(viewer);
  await Promise.all(Array.from({ length: 4 }, async () => { while (checks.length) await run(checks.shift()); }));
  assert.equal(failed.length, 0, `${failed.length} checks failed (above)`);

  assert.deepEqual(problems, [], "no console errors and no CSP violations");
  ok("no console errors and no CSP violations on any page");
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${results.length} checks passed`);
