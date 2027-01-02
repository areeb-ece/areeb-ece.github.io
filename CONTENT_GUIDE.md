# Content guide

Everything about the site's content lives in two places:

- **`content/`**: the pages. Every folder with an `index.md` inside is a page.
- **`site.config.yaml`**: the home page's title and intro, how to reach you, the closing
  line of every write-up, the groups on the Tools page, and the fonts.

You never need to touch anything in `src/` to add or change content. If something here
doesn't work as described, that's a bug, not something you're doing wrong.

**Contents:**

- [Editing on github.com](#editing-on-githubcom-no-setup)
- [Pages and categories](#pages-and-categories)
- [Frontmatter](#frontmatter-the-settings-at-the-top-of-a-page)
- [The home page](#the-home-page)
- [Projects](#projects)
- [Tools](#tools)
- [Write-ups: the contents, and what comes next](#write-ups-the-contents-and-what-comes-next)
- [Header images](#header-images)
- [Links to other pages](#links-to-other-pages)
- [Your details, fonts and colours](#your-details-fonts-and-colours)
- [Markdown](#markdown)
- [Previewing on your computer](#previewing-on-your-computer)
- [When the build fails](#when-the-build-fails)
- [The design the tools share](#the-design-the-tools-share)

---

## Editing on github.com (no setup)

You can do everything from the browser.

**Edit a page:** open the file on GitHub (for example `content/projects/index.md`),
click the pencil icon, make your change and click **Commit changes**.

**Add a page:** in the repository, click **Add file → Create new file** and type the
whole path as the name, slashes included:

```
content/projects/my-new-thing/index.md
```

GitHub creates the folders for you. Paste in a starting point such as:

```md
---
title: My New Thing
description: One line about it, shown under its link.
---

What it is, how I built it, what I learned.
```

**Add images:** open the page's folder on GitHub (for example
`content/projects/my-new-thing/`), click **Add file → Upload files** and drop them in.
Name the header image `banner.jpg` (or `.png`, `.webp`, `.avif`) and it's picked up
automatically.

**Publish:** committing to `main` starts the deploy. Open the **Actions** tab to watch
it. A green tick means the site is live about a minute later. A red cross means
something needs fixing and the old version stays up (see
[When the build fails](#when-the-build-fails)).

To check a big change before it goes live, choose **Create a new branch and start a pull
request** when you commit. The same checks run on the pull request without publishing,
and you merge it when it's green.

---

## Pages and categories

The folder structure *is* the site: folder paths become web addresses.

```
content/
  home.md                     the home page, under its title and intro
  projects/
    index.md                  → /projects/
    minecraft-adder/
      index.md                → /projects/minecraft-adder/
      banner.webp             picked up as the header image automatically
      full-adder.svg          images sit next to the page that uses them
  tools/
    index.md                  → /tools/
    prereqflow-notes/
      index.md                → /tools/prereqflow-notes/
```

- **A page** is a folder with an `index.md` inside.
- **A category** is just a page with sub-folders. It lists the pages inside it
  (`children` in the settings below says how). Nest as deep as you like.
- **The header** links to every page at the top level of `content/`, in order, and then to
  your contact details. A new top-level folder appears there by itself.
- **Folder names** become web addresses, so they must be lowercase words with hyphens:
  `minecraft-adder`, not `Minecraft Adder` or `minecraft_adder`. The `title` in the
  frontmatter is what people see.
- **Reserved names:** `prereqflow`, `otucalendar`, `gpatools`, `satisfactorytools`,
  `prayercalendar`, `laplaceanalyser`, `cubetrace` and `homenote` can't be top-level
  folders, because those addresses already belong to those sites. They're listed under `reservedSlugs`
  in `site.config.yaml`. `fonts`, `icons`, `design` and `js` are used by the site itself.

### The quick way (on your computer)

```sh
npm run new -- projects/my-new-thing "My New Thing"
```

This creates `content/projects/my-new-thing/index.md` with every optional setting listed
and commented out. It refuses reserved names, folders that already exist, names that
aren't lowercase-with-hyphens, and pages whose parent page doesn't exist yet.

### Adding a category

Make a folder with an `index.md`, then put page folders inside it:

```sh
npm run new -- audio "Audio DSP"
npm run new -- audio/fir-filter "FIR filter on an FPGA"
```

Then set `order` on the categories so they sit where you want in the header (see below).

### Order, hidden pages and drafts

- **`order: 10`** puts a page before siblings with a higher number. Pages without an
  `order` come after those with one, and ties fall back to the title, A→Z. Leave gaps
  (10, 20, 30) so you can slot pages in later.
- **`hidden: true`** builds the page but leaves it out of the header and every automatic
  list. It's reachable by its address or by a link you write yourself.
  `content/_kitchen-sink/` is hidden this way.
- **`draft: true`** keeps the page off the live site entirely (pages inside it too). It
  still shows in `npm run dev`, with a note saying it's a draft. A `::card` or `next:` that
  points at a draft fails the live build, so you can't link to something that isn't
  published.

---

## Frontmatter: the settings at the top of a page

Everything between the two `---` lines. Only `title` is required.

```yaml
---
title: FPGA Soft CPU
description: One line, shown under links to this page and in search results.
order: 10              # sort among siblings; ties fall back to title A→Z
date: 2026-09-14       # shown under the title
children: cards        # how the pages inside this one are listed (see below)
hidden: false          # true = built, but not in the header or automatic lists
draft: false           # true = not on the live site
font: my-font          # any name under fonts.registry in site.config.yaml

# The header image
banner: ./cover.png    # overrides the automatic banner.(jpg|jpeg|png|webp|avif); false = none
bannerAlt: Block diagram of the CPU datapath
bannerCaption: The datapath, with the two forwarding paths.
bannerCredit: '"Photo title" by Someone, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)'

# A project
status: built          # built | building | planned
marked: true           # the one to look at first: its title is highlighted in Projects
next: /projects/alu/   # the page to read after this one
contents: true         # false = no contents list beside the text

# A tool
live: https://areeb-ece.github.io/my-tool/
code: https://github.com/areeb-ece/my-tool
group: browser         # one of the groups in site.config.yaml
passes: courses        # what it hands to the next tool in a linked group
---
```

`children` is one of:

- **`cards`** (what you get if you leave it out): a link to each page with its description.
- **`list`**: links only.
- **`none`**: nothing.
- **`log`**: the Projects page's list, by `status`.
- **`groups`**: the Tools page's list, by `group`.

A typo here fails the build with a message naming the file and the field, for example
`content/projects/x/index.md: frontmatter problem: unknown field "tittle" (allowed: title, …)`.
If a title contains a colon, wrap it in quotes: `title: "Lab 3: UART"`.

---

## The home page

The opening is in `site.config.yaml`:

```yaml
wordmark: areeb                             # top left of every other page
title: "Hi, I'm areeb."
intro: >-
  I'm a 2nd year electrical engineering student. My interests are in
  **digital logic and FPGA design**, **computer hardware**, and **audio DSP**.
description: One line for search engines and link previews.
```

`intro` is Markdown. Keep the `>-` and indent the lines under it. Your contact links follow
it by themselves.

Everything below is **`content/home.md`**, written like any other page. Each `## Heading`
becomes a part with its name in the margin, and a line of three dashes starts a new piece of
the same part:

```md
## Built

I built ==[an 8-bit ALU out of 961 NAND gates](/projects/alu/)== in Digital Logic Sim.

---

I built [a 16-bit adder in Minecraft](/projects/minecraft-adder/).

## Building {.building}

I'm working on a clocked redstone adder.

## Lined up {.planned}

A UART and a RISC-V CPU.
```

The setting after a heading chooses how the bar beside it is drawn: nothing for finished
work (an outline), `{.building}` (hatched) or `{.planned}` (a single line). The piece that
holds ==marked words== is filled in. Mark one thing on this page: the one you'd show first.

Delete everything in `home.md` after its settings and the page lists your projects and tools
by itself.

---

## Projects

`/projects/` builds its list from the pages inside it:

- Each page goes under **Built**, **Building** or **Lined up** by its `status` (`built` if
  you leave it out), in `order`.
- `marked: true` highlights one page's title. If two have it, only the first is highlighted
  and the build says so.
- **The roadmap** (`content/projects/roadmap/`) has `roadmap: true`, so its headings fill
  the list too. A `###` heading ending in `*(in progress)*` goes under Building; the others
  go under Lined up, grouped by their `##` heading. Adding `### A new project` there is
  enough to list it.
- To change a part's name, or open it with a sentence, write it in
  `content/projects/index.md`:

  ```md
  ## Lined up {.planned}

  Each of these opens at what I need to learn for it first.
  ```

---

## Tools

`/tools/` lists the pages inside it, in groups. The groups are in `site.config.yaml`, in the
order they appear, and a tool joins one with `group:`:

```yaml
groups:
  ontario-tech:
    title: Linked, for Ontario Tech students
    text: "==These share data in your browser==: your timetable creates the courses."
    linked: true        # draws the line that joins them
    pageText: "==Linked with== {others}: your timetable creates the courses."
  browser:
    title: In your browser
```

- `linked: true` joins the group with a line, and the word in a tool's `passes:` sits on the
  line down to the next one. `pageText` is the sentence each of their own pages gets, with
  `{others}` turned into links.
- A tool without a `group` is listed at the end.

**A tool's page** is its settings and some text:

```md
---
title: GPA Tools
description: What each course is worth so far, and what you need on the final.
live: https://areeb-ece.github.io/GPATools/
code: https://github.com/areeb-ece/GPATools
group: ontario-tech
---

What it is, in a paragraph or two.

- What it does
- What else it does
```

The buttons and the header image go in after the opening paragraphs. With `live`, the main
button reads "Open GPA Tools"; with only `code`, it reads "Get the code on GitHub". On the
Tools page, a tool without `live` links to its own page here.

To put the buttons somewhere else, or on any other page, write them yourself:

```md
::tool{live="https://areeb-ece.github.io/prereqflow/" name="PrereqFlow" repo="https://github.com/areeb-ece/prereqflow"}
```

`live` needs a `name`, `repo` works alone, and both links must start with `https://`.

---

## Write-ups: the contents, and what comes next

A page with three or more `##` headings gets a contents list beside it: a bar with one piece
for each section, which fills in where the reader is. On a phone it's along the bottom.

- A long heading can have a shorter name there: `## The critical path, gate by gate {short="Critical path"}`.
  The heading and its link stay as they are.
- `contents: false` in the settings turns it off.
- **Keep a heading's words once people may have linked to it.** The link to a section is
  made from its heading, so changing the words breaks old links.

The last lines of a project say what to read next and how to reach you. The next page is the
one after it in Projects, or the one you name with `next:`. The sentence is `closing` in
`site.config.yaml`.

---

## Header images

- **Automatic:** put `banner.jpg`, `.jpeg`, `.png`, `.webp` or `.avif` in the page's folder.
  It shows after the opening paragraphs, whole, up to 960 px wide.
- **Explicit:** `banner: ./images/cover.png`, relative to the page's folder.
- **None:** `banner: false`, even if there's a file. Projects and Tools never show one.
- `bannerAlt` describes the image for screen readers, and `bannerCaption` is the line under it.
- `bannerCredit` is for a photo that isn't yours, and goes after the caption. Write it as one
  line; `[text](https://…)` makes a link. Most open licences (CC BY, CC BY-SA) require it.
- Images are served as they are, not resized: about 1920 px wide is plenty. Keep them under
  roughly 500 KB.

---

## Links to other pages

An ordinary link works anywhere: `[the ALU](/projects/alu/)`. To add the page's description
under its title, use a card:

```md
::card{to="/projects/minecraft-adder"}
```

Several together:

```md
:::cards
::card{to="/tools/prereqflow-notes"}
::card{to="/tools/otucalendar-notes"}
:::
```

`to` can be a full site path (`/projects/minecraft-adder`) or relative to the current page:
`./child`, `../sibling` or just `child`. A card that points at a page that doesn't exist
stops the build and names the file, line and path, so a dead card can never go live.

Links that leave the portfolio, the tools included, get a small arrow by themselves.

---

## Your details, fonts and colours

In `site.config.yaml`:

```yaml
contact:
  email: you@example.com
  linkedin: https://www.linkedin.com/in/you/
  github: https://github.com/you
closing: "If you're hiring for this kind of work, {email} or find me on {linkedin}. My code is on {github}."
```

Take one out and it disappears from every sentence. If `closing` names a link you've taken
out, pages end with the plain contact sentence instead.

### Fonts

Text is set in **Atkinson Hyperlegible Next**, code in **Atkinson Hyperlegible Mono** and
maths in **Fira Math**. They're open-licence fonts kept in `public/fonts/` with their
licences, and they're built in, so `site.config.yaml` only names them.

**To use another:**

1. Put its `.woff2` files in `public/fonts/` (keep its licence file next to them).
2. Add it under `fonts.registry`, then name it:

   ```yaml
   fonts:
     text: my-font           # or code: my-font
     code: atkinson-mono
     math: fira-math
     registry:
       my-font:
         files: { 400: /fonts/MyFont-Regular.woff2, 700: /fonts/MyFont-Bold.woff2 }
         fallback: 'system-ui, sans-serif'
   ```

   The keys are font weights: 400 is regular, 700 is bold. A variable font (one file for
   many weights) takes a range such as `200-800`. Put `italic` after a key for the italic
   file (`400italic`, `200-800italic`); without one, browsers slant the regular.

`font: my-font` in a page's settings sets the text font for that page only. A maths font has
to be made for maths (it needs an OpenType MATH table).

### Colours

They're at the top of `src/styles/tokens.css`: light, then dark (twice, and the two must
match). `--paper` is the page, `--ink` and `--ink-2` are text, `--mark` is the highlighter and
`--plate` goes behind pictures. `npm test` checks that text stays readable in both and
names the pair to fix if not. Visitors get their system's choice until they use the switch.

---

## Markdown

Everything below can be copied as-is. `content/_kitchen-sink/index.md` uses every one of
these features on one page (at `/_kitchen-sink/` on the site).

Use `##` for section headings. The page title is already the top-level heading.

### Text

```md
==marked==, **bold**, *italic*, ~~struck out~~, `inline code`, [a link](https://example.com),
a link to another page: [my tools](/tools/), and a bare URL: https://example.com
Raw HTML works for small things: <kbd>Ctrl</kbd> + <kbd>C</kbd>
```

`==marked==` is the site's one highlighter, and it always means "look here". Use it for the
few words that matter most, at most once in a section, and never for decoration. It can
hold links, code and maths.

### Headings

```md
## Section
### Subsection
#### Small heading
```

The `#` after a heading copies a link to that section. `{short="…"}` at the end gives it a
shorter name in the contents: see [Write-ups](#write-ups-the-contents-and-what-comes-next).

### Lists and task lists

```md
- an item
- another
  - a nested item

1. first
2. second

- [x] done
- [ ] not yet
```

### Blockquotes and rules

```md
> A quote.

---
```

### Tables

```md
| Signal | Width | Notes          |
| :----- | ----: | -------------- |
| `clk`  |     1 | 50 MHz board   |
| `data` |     8 | shared bus     |
```

The colons set the alignment: `:---` left, `---:` right, `:---:` centred. A table too wide
for the screen scrolls inside itself.

**A table drawn to scale.** Put `:::settle` around a table whose last column is a number,
and a bar is drawn in each row: hatched until the signal settles, steady after. Every row
needs the same unit, and ==marking== a name fills in its bar.

```md
:::settle

| Path | Delay |
| :--- | ----: |
| NOT  | 11 ns |
| ==add, subtract== | 47 ns |

:::
```

### Images and captions

Put the image in the page's folder and link it relatively:

```md
![What the image shows](./diagram.svg)

![What the image shows](./photo.jpg "This text in quotes becomes the caption")
```

An image on its own line becomes a figure, and the quoted title becomes its caption.
The text in `[...]` is the alt text for screen readers, so describe the image. Images
from other websites are refused, because the site's security policy only loads its
own files. Download them and put them next to the page.

Every picture can be enlarged, zoomed and moved around. Settings go in braces straight
after the image:

```md
![The top level of the ALU](./alu.png "The caption"){wide}

![The ALU down to its gates](./alu-6000.webp "The caption"){wide full=./alu-16000.webp}
```

- `{wide}` lets it out to 960 px, past the text. Use it for pictures with small details. On
  a phone, a picture more than about twice as wide as it is tall scrolls sideways.
- `{full=…}` is a bigger copy that loads only when someone enlarges the picture on a large
  screen. Use it when the detailed file is too heavy for the page.

Pictures with a transparent background sit on a dark grey, in light and dark alike, so draw
them in **light lines**. For a chart from matplotlib, use `plt.style.use("dark_background")`
and `savefig(..., transparent=True)`.

### Footnotes

```md
A claim that needs a source.[^1]

[^1]: The source.
```

### Notes

```md
:::note
Useful context or a tip.
:::

:::warn[Heads up]
Something to be careful about. The text in brackets is an optional title.
:::
```

### Maths

Inline with single dollars, display with double dollars on their own lines:

```md
Ohm's law: $V = IR$.

$$
H(z) = \frac{\sum_{k=0}^{M} b_k z^{-k}}{1 + \sum_{k=1}^{N} a_k z^{-k}}
$$
```

An inline formula can't break across lines. Write a long one as two, `$a + b$ $= c$`, or as a
display formula, which scrolls.

A mistake in a formula shows "Broken", the message and the formula in its place, and the
build prints a warning. The rest of the page carries on.

### Code

Fence code with three backticks and the language name:

````md
```verilog
module blink(input wire clk, output reg led);
  always @(posedge clk) led <= ~led;
endmodule
```
````

Languages: `verilog`, `systemverilog` (or `sv`), `vhdl`, `c`, `cpp`, `python`,
`matlab`, `asm`, `tcl`, `bash`, `json`, `yaml`, plus `diff`, `markdown`, `javascript`,
`typescript`, `html`, `css`, `toml`, `makefile`, `ini` and `text`. Each block shows its
language and a **Copy** button. Keywords are bold and comments are italic; there are no
other colours, because colour here means "look at this".

**File name and highlighted lines:** after the language, add `title="…"` and/or line
numbers in braces:

````md
```verilog title="alu.v" {3,6-8}
...
```
````

This shows `alu.v` in the line above the code and marks lines 3, 6, 7 and 8.

To add another language, add its [Shiki language id](https://shiki.style/languages) to
`LANGS` in `src/lib/markdown/shiki.ts`. That's the one place it's listed.

### Diagrams: Mermaid

````md
```mermaid
flowchart LR
  F[Fetch] --> D[Decode] --> E[Execute]
  E -->|branch| F
```
````

Any [Mermaid diagram type](https://mermaid.js.org/intro/) works: flowcharts, sequence,
state, class, ER, Gantt, pie and so on. Diagrams are drawn when the site builds, in the
site's colours. Try them in the [Mermaid live editor](https://mermaid.live) first. A
syntax error shows "Broken" and where the mistake is.

Wide diagrams shrink to fit only until their text would get too small to read; past
that they scroll sideways. Describe each one for screen readers, either after the language
or with Mermaid's own line (the build reminds you if there's neither). `title="…"` adds a
caption:

````md
```mermaid alt="Eight full adders, each carry-out feeding the next carry-in." title="A ripple-carry adder."
flowchart LR
  ...
```
````

````md
```mermaid
flowchart LR
  accDescr: Eight full adders, each carry-out feeding the next carry-in.
  ...
```
````

### Diagrams: WaveDrom timing diagrams

````md
```wavedrom alt="A request, then two data words" title="One read."
{ signal: [
  { name: 'clk',  wave: 'p.......' },
  { name: 'req',  wave: '01..0...' },
  { name: 'data', wave: 'x.==.x..', data: ['D0', 'D1'] },
]}
```
````

The syntax is in the [WaveDrom tutorial](https://wavedrom.com/tutorial.html), and the
[WaveDrom editor](https://wavedrom.com/editor.html) previews it. Quotes can be single or
double, and trailing commas are fine.

---

## Previewing on your computer

Once:

```sh
npm install
npx playwright install chromium
```

Then:

```sh
npm run dev        # http://localhost:4321, refreshes as you save
```

Drafts show here (with a note at the top) but not on the live site. Before pushing a big change,
`npm run check` runs exactly what GitHub runs.

---

## When the build fails

On GitHub: open **Actions**, click the run with the red cross, open the failed step and
scroll to the error. On your computer, the error is printed in the terminal. Either way,
the live site keeps the last good version until a build passes.

Errors name the file, and usually the line, then say what's wrong:

| Message contains | What to do |
| --- | --- |
| `::tool …` / `a ::tool block needs …` | Fix that setting in the `::tool{…}` line: see [Tools](#tools). |
| `card points to "…", but there is no page at …` | Fix the `to` path, or create that page. Check for a draft at that address. |
| `frontmatter problem: … is required` / `unknown field` / `must be …` | Fix that field in the named file. Field names are case-sensitive (`bannerAlt`). |
| `is missing its frontmatter` | The file must start with `---`, a `title:` line, and `---`. |
| `frontmatter is not valid YAML` | Usually a colon in a value: wrap it in quotes. |
| `the folder name "…" can't be used in a web address` | Rename the folder to lowercase-with-hyphens. |
| `is reserved` / `is used by the site itself` | Pick another top-level folder name. |
| `has sub-pages but no index.md` | Add an `index.md` (with a title) to that folder. |
| `every page is a folder with an index.md inside` | Move `notes.md` to `notes/index.md`. |
| `image "…" doesn't exist` | Check the file name, including capitals. Paths are relative to the page's folder. |
| `image "…" is on another website` | Download the image and put it next to the page. |
| `banner "…" doesn't exist` | Fix `banner:` or remove it to use the automatic one. |
| `next points to "…"` | Fix the address after `next:`, or remove the line. |
| `group "…" isn't in groups` | Use one of the group names in `site.config.yaml`, or add it there. |
| `a heading doesn't know the setting` / `an image doesn't know the setting` | Fix what's in the braces. |
| `:::settle …` | Every row's last cell must be a number, all with one unit. |
| `font "…" isn't in fonts.registry` | Add the font to `site.config.yaml`, or fix the name. |
| `site.config.yaml: …` | The config file has a problem in the field named. |
| `Mermaid diagrams are drawn at build time in a headless browser` | On your computer, run `npx playwright install chromium` once. |

If the build passes but the browser check fails (`npm run test:browser`), its message
says which page and which check, for example a section link that used to work and is gone.

Lines starting with `[site]` are warnings. The page is published; they point at a diagram
without a description, a formula that couldn't be drawn and the like.

---

## The design the tools share

Tools that haven't moved to their own design yet load `public/design/` from this site
(`tokens.css`, `ui.css`, `ui.js`, `fonts.css`), so it has to stay until none of them does.
Nothing in it changes this portfolio. Changing a value in `public/design/tokens.css` and
pushing to `main` restyles those tools. `/design/components.html` shows every shared
component, and `npm test` checks that each theme's text stays readable.

The switch here and the tools' settings share one saved choice of light or dark.
