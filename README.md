# areeb-ece.github.io

A personal portfolio site: a static Astro site built from Markdown pages and one YAML config.

**Live:** [areeb-ece.github.io](https://areeb-ece.github.io/)

## Table of Contents

- [About](#about)
- [Screenshots](#screenshots)
- [Features](#features)
- [Technologies](#technologies)
- [Setup](#setup)
- [Usage](#usage)
- [Project Status](#project-status)
- [Credits](#credits)
- [Author](#author)
- [License](#license)

## About

My portfolio: projects in digital logic, FPGA design, computer hardware and audio DSP, plus the small tools I've built. It reads like an engineer's log: plain text in one column, with a bus from a waveform viewer drawn beside it that shows what's built, what's being built and what's planned.

I made it to show my work (projects and smaller tools, with maths, code, timing diagrams and block diagrams where they help) and to stay easy to maintain: adding a page, a category, a link or a new intro is an edit to Markdown or to `site.config.yaml`, with no code changes.

## Screenshots

![The home page in the light scheme: the intro with the contact links, then the log, where a highlighted line links to the 8-bit ALU above a picture of its adder chain](docs/images/screenshot.webp)

## Features

- Pages are folders of Markdown with maths, code, and Mermaid and WaveDrom diagrams, all drawn when the site builds.
- In a write-up, the bus is the contents list: one segment for each section, filled in where you are.
- Every picture and diagram opens in a viewer that zooms and pans by mouse, touch or keyboard.
- Light and dark, following the system until you choose.
- The result is plain HTML, CSS and under 6 KB of compressed JavaScript, and every page reads in full without any.
- Build checks: mistakes fail the build with the file and the problem, and CI runs unit tests and a browser check before anything is published.

### Privacy

- **Strict Content Security Policy** on every page: scripts, styles, fonts and images only from this site, and `connect-src 'none'`. The one loosening is `style-src-attr 'unsafe-inline'`, because the maths and diagrams carry `style` attributes. Attributes can't run code, and `<style>` and `<script>` stay locked down.
- **No inline scripts.** `public/js/scheme.js` picks light or dark before the first paint, as a file. The other scripts are one bundled module.
- **Nothing external.** The fonts are self-hosted, and there are no CDNs, no analytics and no third-party requests. The browser check asserts there are no CSP violations.

## Technologies

- TypeScript (build code, tests, scripts), JavaScript (browser scripts), Astro components, Markdown, CSS, YAML
- [Astro](https://astro.build) 7.3.8
- unified 11.0.5 with remark-parse 11.0.0, remark-gfm 4.0.1, remark-math 6.0.0, remark-directive 4.0.0, remark-rehype 11.1.2, rehype-katex 7.0.1, rehype-stringify 10.0.1
- KaTeX 0.19.0
- Shiki 4.5.0
- Mermaid 12.1.0
- WaveDrom 3.7.0
- yaml 2.9.1
- Dev and test: Playwright 1.56.1, @types/hast 3.0.5, @types/mdast 4.0.4, Node's built-in test runner (`node --test`)
- Node.js >=22.18.0 (CI uses Node 22 on ubuntu-24.04)

### How it's put together

```text
site.config.yaml          title and intro, contact, closing line, tool groups, fonts, reserved slugs
content/                  the pages: every folder with an index.md is one; home.md is the home page's log
public/                   copied as-is: fonts (OFL), favicon, scheme.js
public/design/            not this site's design: shared styles and scripts that the tool sites
                          still load from here
src/lib/                  build code: config + frontmatter schemas, page tree, logs, figures
src/lib/markdown/         unified pipeline, maths, code, Mermaid and WaveDrom renderers
src/client/               the browser scripts: switch, contents, scrolling strips, copy, figure viewer
src/styles/               tokens.css (every colour, size and duration), text, layout, parts, print
src/pages/                routes: home, every content page, 404, generated fonts.css and
                          diagrams.css
scripts/new-page.ts       npm run new
tests/                    unit tests, fixtures and the Playwright browser check
```

#### Markdown

Each page goes through one [unified](https://unifiedjs.com) pipeline at build time: GFM (tables, task lists, footnotes), maths, `::card` / `:::note` / `:::settle` directives, and two small additions, `==marked words==` and settings in braces like `{wide}`. KaTeX parses the maths and the browser draws it as MathML. Shiki finds the keywords and comments in code, which become bold and italic rather than coloured. Mermaid and WaveDrom diagrams become inline SVG whose colours are CSS variables, so one drawing serves light and dark.

Mistakes fail the build with the file and the problem: a card pointing at a page that doesn't exist, a misspelled frontmatter field, an image that isn't there, a folder name that can't be a web address. Maths and diagram syntax errors show up as a "Broken" note on the page instead, so one typo doesn't block a deploy.

#### Light, dark and the other sites

The switch saves one field, `theme`, in the `localStorage` entry `design.settings`, which the tool sites at this address read too. `public/design/` holds the design they shared before each started moving to its own; it's served until none of them loads it.

## Setup

### Prerequisites

- Node.js >=22.18.0
- Chromium from Playwright (needed to render Mermaid diagrams at build time)
- Firefox from Playwright, only if you run the browser check with `BROWSER=firefox`

### Install and run

```bash
git clone https://github.com/areeb-ece/areeb-ece.github.io.git
cd areeb-ece.github.io
npm install
npx playwright install chromium   # once: Mermaid diagrams are drawn in a headless browser at build time
npm run dev                       # http://localhost:4321, reloads as you edit
```

Live site: [areeb-ece.github.io](https://areeb-ece.github.io/)

### Tests and build

```bash
npm run new -- projects/my-new-thing "My New Thing"   # new page with commented frontmatter
npm test                                              # unit tests (node --test)
npm run build                                         # static site in dist/
npm run test:browser                                  # end-to-end check of dist/ in Chromium
BROWSER=firefox npm run test:browser                  # the same check in Firefox (npx playwright install firefox)
npm run check                                         # all three, the way CI runs them
```

### Deploying

Pushing to `main` runs the tests and the browser check (in Chromium and Firefox), builds the site and publishes it to GitHub Pages (`.github/workflows/deploy.yml`). Pull requests run the same checks without deploying. If a test fails, nothing is published.

## Usage

Each page is a folder under `content/` with an `index.md`. Its YAML frontmatter needs only a `title`; the rest (`description`, `order`, `status`, `live`, `code`, `group` and so on) is optional. Images sit beside the page. The home page's title and intro, the contact details, the closing line, the tool groups and the fonts are in `site.config.yaml`, and the rest of the home page is `content/home.md`.

How to add a page, a category, a link or a new intro, with examples you can copy, is in [CONTENT_GUIDE.md](CONTENT_GUIDE.md). See also [ONBOARDING.md](ONBOARDING.md).

## Project Status

**Complete**, and still updated when something should be added or changed.

Next up: new projects and tools are added as they're made.

## Credits

- Atkinson Hyperlegible [Next](https://github.com/googlefonts/atkinson-hyperlegible-next) and [Mono](https://github.com/googlefonts/atkinson-hyperlegible-next-mono) by their Project Authors, SIL Open Font License
- [Fira Math](https://github.com/firamath/firamath) by Xiangdong Zeng, SIL Open Font License
- Kept for the tool sites: [Libre Franklin](https://github.com/googlefonts/Libre-Franklin) by the Libre Franklin Project Authors (Impallari Type) and [mononoki](https://github.com/madmalik/mononoki) by Matthias Tellen, both SIL Open Font License

Every font's licence is next to it in `public/fonts/`.

- [Astro](https://astro.build), [unified](https://unifiedjs.com), [KaTeX](https://katex.org), [Shiki](https://shiki.style), [Mermaid](https://mermaid.js.org), [WaveDrom](https://wavedrom.com)
- The shared themes and settings panel in `public/design/` began in [PrereqFlow](https://areeb-ece.github.io/prereqflow/) and [OTU Calendar](https://areeb-ece.github.io/otucalendar/)

## Author

Made by areeb ([areeb-ece.github.io](https://areeb-ece.github.io), [GitHub](https://github.com/areeb-ece)).

## License

MIT. See [LICENSE](LICENSE).
