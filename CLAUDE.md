# CLAUDE.md

Areeb's portfolio, a static Astro site deployed to https://areeb-ece.github.io by GitHub
Actions. Areeb maintains the content himself (Markdown in `content/` plus
`site.config.yaml`) by following `CONTENT_GUIDE.md`. **Any change must keep that true:**
if a feature can only be changed by editing code, it isn't finished. Update
`CONTENT_GUIDE.md` whenever content-facing behaviour changes.

## Stack

- **Astro 7** with static output and `trailingSlash: "always"`. No UI framework, no
  Tailwind: hand-written CSS in `src/styles/` and vanilla ES-module client scripts in
  `src/client/`.
- **Type:** Atkinson Hyperlegible Next for text, Atkinson Hyperlegible Mono for code, Fira
  Math for maths. Self-hosted; they come from `fonts` in `site.config.yaml`.
- **Markdown:** our own unified pipeline (`src/lib/markdown/pipeline.ts`), not Astro's
  Markdown processor (Astro 7 defaults to Sätteri). It uses remark-parse, remark-gfm,
  remark-math, remark-directive, remark-rehype with custom handlers, rehype-katex (in `math.ts`) and
  rehype-stringify.
- **Maths:** KaTeX parses it at build time and the browser draws it as MathML
  (`src/lib/markdown/math.ts`). No KaTeX stylesheet or fonts.
- **Code:** Shiki finds the keywords and comments; they become classes (bold, italic), not
  colours (`src/lib/markdown/shiki.ts`).
- **Diagrams:**
  - Mermaid is rendered at **build time** in headless Chromium via Playwright
    (`src/lib/markdown/mermaid.ts`), cached in `node_modules/.cache/site-diagrams/` by a
    hash of source + Mermaid version + theme. Its literal light-scheme colours are then
    rewritten as CSS variables (`colorsToVars` in `src/lib/design.ts`), so one drawing
    serves both schemes.
  - WaveDrom renders in Node (`src/lib/markdown/wavedrom.ts`).
- **TypeScript** for build code. It runs under Node's type stripping in tests and
  scripts, so use **erasable syntax only** (no enums, namespaces or parameter
  properties) and import with explicit `.ts` extensions.
- **Node ≥ 22.18.**

## Commands

```sh
npm run dev            # dev server (http://localhost:4321); drafts visible
npm test               # node --test "tests/*.test.ts" (unit tests, no browser)
npm run build          # astro build → dist/ (needs Chromium for Mermaid: npx playwright install chromium)
npm run test:browser   # tests/browser-check.js against dist/ (Playwright, Chromium)
BROWSER=firefox npm run test:browser   # same check in Firefox (CI runs both; Firefox can't be downloaded in cloud containers)
npm run check          # all three, as CI runs them
npm run new -- section/page-name "Title"
```

Playwright is pinned to **1.56.1** in package.json, as in otucalendar's CI. That version
matches the Chromium preinstalled in Claude Code cloud containers
(`/opt/pw-browsers/chromium-1194`). Don't bump it casually: newer versions want a browser
download.

## Design rules

The idea: a page is a column of plain text with a **bus** beside it, the long hexagon a
waveform viewer draws for a signal that holds a value, turned upright. The approved spec
and mockup are in `areeb-ece/design-overhaul`, `design-briefs/proposals/portfolio/`.

- **One colour, a highlighter** (`--mark`). It always means "look here": the words that
  matter, the section you're in, the part of a wide picture in view. Never use it for
  links, buttons, hover or decoration. At most one marked phrase per section.
- **The bus says something:** outlined = done (or just a section), hatched = being worked
  on, a single line = planned, filled = look here, or you are here. 14 px wide, drawn in
  CSS. On the log pages it is hidden from screen readers, and Built, Building and Lined up
  are real headings. In a write-up it is the contents list.
- **Nothing waits.** Everything is there at first paint. The only motion is the switch's
  square (120 ms) and the contents sheet (200 ms), and neither moves with reduced motion.
- **Two schemes,** white and graphite. Nothing saved: follow the system.
- **Type:** four sizes (`--t-s` to `--t-xl`), weights 400 and 650.
- **Space:** `--s4` is one line of text. Every figure, table, equation, code block and note
  has one line above and below, so any run of blocks keeps an even beat.
- **Width:** text 656 px. Figures marked `{wide}`, header images and diagrams break out to
  960 px, to the right only: the left edge never moves. Margin 208 px from 1120 px up.
- **No cards, boxes, shadows, icons or decoration.** A link list is a linked title, then its
  line. Links that leave the site end in a small drawn arrow.
- **Square corners** (`--r` is 2 px), and no borders around pictures.
- Anything that can be too wide scrolls inside itself with a track under it that shows
  which part is in view. The page never scrolls sideways.
- Component CSS uses only the tokens in `src/styles/tokens.css`: no raw colours, type
  sizes or durations. Breakpoints are 600 px and 1120 px.
- Targets are 44 px tall; focus is a 2 px ink outline, always visible from the keyboard.

## Folder map

```
site.config.yaml        home title/intro (Markdown), wordmark, contact, closing line, tool groups, fonts, reservedSlugs
content/                pages: <path>/index.md = /<path>/; home.md = the log on the home page; images live beside pages
public/                 fonts (with OFL texts), favicon, js/scheme.js (pre-paint light/dark, not bundled)
public/design/          NOT THIS SITE'S DESIGN. Served at /design/ for the tools that haven't moved to their own yet
src/lib/config.ts       site.config.yaml schema (astro/zod) → readable errors
src/lib/frontmatter.ts  frontmatter schema; errors name the file and field
src/lib/tree.ts         content/ → page tree: order, hidden, draft, banners, slug rules, reserved slugs
src/lib/site.ts         Astro-only loader (import.meta.glob): renders every page once per build
src/lib/links.ts        link lines, the arrow, the contact sentences
src/lib/log.ts          the log pages: home.md's parts, and Projects from `status` and the roadmap's headings
src/lib/figure.ts       figures, strips and their tracks, header images
src/lib/palette.ts      reads src/styles/tokens.css (tests, Mermaid)
src/lib/markdown/       pipeline, marks (==…== and {…} settings), settle, math, shiki, mermaid, wavedrom, relaxed-json
src/pages/              index, [...slug], 404, fonts.css.ts, diagrams.css.ts
src/components/         Log, ToolList, Contents (the bus, the bar, the sheet), Out (the last lines)
src/client/             page.js: switch, contents, strips, copy, viewer
src/styles/             tokens, text, layout, parts, print
src/lib/design.ts       reads public/design/tokens.css (its tests) and colorsToVars (Mermaid)
tests/                  *.test.ts (node --test), fixtures/, serve.js, browser-check.js (also checks
                          /design/components.html in every theme: contrast, focus rings, Tab order)
scripts/new-page.ts     the `new` command
```

## How the pieces fit

- `renderMarkdown` returns the page's top-level blocks. `[...slug].astro` puts the buttons
  and header image after the opening paragraphs and the linked-set sentence after the
  features, so neither has to be written in the page.
- `public/js/scheme.js` runs before the first paint. It reads
  `localStorage["design.settings"]`, shared by every site at this address, and the switch
  writes **only its `theme` field**, as `"light"` or `"dark"`. Sites that haven't moved
  still read the other fields. An old theme counts as light or dark by its `color-scheme`.
- Without JavaScript every page reads in full. What goes: the switch, the cursor line, the
  viewer (Enlarge is a link to the picture) and copying. The contents bar is then a link to
  a list at the end of the page.
- Build errors are `ContentError("file:line", message)` written for Areeb, saying how to
  fix the problem. Keep new errors in that style. Broken maths and diagrams show a box on
  the page and print a warning instead.

## Hard rules

- **Section ids never change.** People link to them. `tests/fixtures/live-ids.json` holds
  the ids the live site had before the redesign, and the tests check that each still exists.
- **Keep serving `public/design/` and `public/fonts/LibreFranklin*`** until no tool loads
  them: any tool that hasn't moved breaks without them. This site loads nothing from there.
  Until then only add: never rename or remove a token, class, id, attribute or
  `SiteDesign` method, and keep its tests. mononoki and `public/icons/` go at the same time.
- **Sibling repos: only with Areeb's say-so.** Don't edit, branch or open PRs on the tools'
  repos unless he asks.
- **Their paths are reserved.** `/prereqflow/`, `/otucalendar/`, `/GPATools/`,
  `/satisfactorytools/`, `/PrayerCalendar/`, `/LaplaceAnalyser/`, `/CubeTrace/` and
  `/HomeNote/` are served by those repos' Pages sites. `reservedSlugs` in
  `site.config.yaml` blocks them (lowercase, as folder names are); keep it that way.
- **CSP stays strict.** The CSP is hand-written in `src/layouts/Base.astro`, production
  only.
  - No inline `<script>` or `<style>`: `build.inlineStylesheets: "never"` and Vite
    `assetsInlineLimit: 0`. No `blob:` or `data:` images either.
  - The only loosening is `style-src-attr 'unsafe-inline'`, for KaTeX's MathML, the
    diagrams and the settling table.
  - CSS that would otherwise be inline goes in a file or an endpoint (`fonts.css`,
    `diagrams.css`).
  - The browser check fails on any CSP violation.
- **No external requests:** no CDNs, analytics, trackers or font services. Fonts are
  self-hosted.
- **Don't add dependencies without asking Areeb.** Unified utilities (walkers, slugger,
  meta parsing) are hand-written on purpose.
- **No personal contact details** beyond the ones Areeb gave in `site.config.yaml`
  (email, LinkedIn, GitHub).
- **Don't invent project facts.** Tool pages use only what their READMEs say. Example
  content is labelled as such. Nobody has written why GPA Tools was made, so its page
  doesn't say.
- **Performance budget:** client JS ≤ 15 KB gzipped in all, this site's own ≤ 6 KB (both checked).

## Display rules

These hold for the portfolio, for anything in `public/design/`, and for the eight tools
(each repeats them in its own CLAUDE.md). No inferable bloat in the UI or in exports
(image, SVG, PDF, print, text). Displayed text is bloat if any of these apply:

1. **Inferable from the view:** it restates what the viewer can already see or count on
   the same screen or export (totals of visible cards, per-column counts, "7 to go" next
   to a list of those 7).
2. **Not about this view:** it describes data that isn't shown (whole-sheet totals on an
   export of the goal path). Any number that stays is computed from exactly what that
   view displays.
3. **Trivia:** it doesn't help the user decide or do anything (link, card or machine
   counts, layout mode, generation dates and timestamps).
4. **Raw internal format:** an internal code where a human label exists ("1-1" →
   "Year 1 Sem 1", "202701" → "Winter 2027").
5. **Duplicate:** the same fact twice on one view. Keep the one in the most useful place.

Test for every candidate: given what's still visible, would the user lose anything they
need if it were gone? If not, leave it out.

Keep: legends and keys, a status label that is the only non-colour cue for that status,
titles, and any fact the user needs that appears nowhere else on the view. Useful text
in the wrong place gets moved, not deleted.

## Conventions

- Match the existing voice: short comments that say *why*, plain-English error messages.
- Commit messages describe the change. PRs go to `main`. Pushes to `main` deploy
  (`.github/workflows/deploy.yml`), and PRs run the same tests without deploying.
