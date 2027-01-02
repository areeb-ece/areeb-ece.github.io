# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary: co-op and internship hiring.** Recruiters and hiring engineers deciding whether
  Areeb, a 2nd-year electrical engineering student at Ontario Tech University, can do
  digital logic, FPGA, computer hardware or audio DSP work. They arrive from a link, give
  the home page seconds, and judge depth from one project write-up.
- **Secondary: Ontario Tech students** arriving for the tools (PrereqFlow, OTU Calendar,
  GPA Tools, Satisfactory Tools, Prayer Calendar, Laplace Analyser, Cube Trace, Home Note),
  which run as their own sites under the same address.
- **Areeb** is the only editor and maintains every page in Markdown and
  `site.config.yaml`, following `CONTENT_GUIDE.md`, without touching code.

## Product Purpose

A static portfolio that shows Areeb's projects and the small tools he has built, each with
the maths, code, timing and block diagrams the work needs. Success: a hiring visitor opens
the ALU write-up in one click, reads far enough to judge the engineering, and finds the
contact links without going back; a student opens a tool in one click from the home page or
the tool list.

## Positioning

- An engineer's log: plain sentences in one column, with a bus from a waveform viewer in
  the margin. It gives order without dates (built, being built, planned) and, in a
  write-up, it is the contents list with your place in it.
- One colour, a highlighter, that always means "look here".
- Everything is there at first paint. Nothing types, slides in or waits.
- Diagrams (Mermaid, WaveDrom), maths and code are produced at build time, in the page's
  own ink. Every picture and diagram can be enlarged.
- Nothing is fetched at runtime: no trackers, CDNs or font services.

## Operating Context

- Built with Astro and deployed by GitHub Actions to GitHub Pages; pushes to `main` deploy
  after unit tests and a browser check in Chromium and Firefox.
- The eight tools live in sibling repos and are served at `/prereqflow/`, `/otucalendar/`,
  `/GPATools/`, `/satisfactorytools/`, `/PrayerCalendar/`, `/LaplaceAnalyser/`,
  `/CubeTrace/` and `/HomeNote/`; those paths are reserved here. Each tool has, or is
  getting, a design of its own. The old shared one stays at `/design/` until the last has
  moved.
- Visitors arrive on desktop or phone, and both get the whole site.

## Capabilities and Constraints

- Pages are folders of Markdown under `content/`; the home page and site chrome come from
  `content/home.md` and `site.config.yaml`. Any feature Areeb can't change through those
  isn't finished.
- Markdown features: GFM tables, task lists and footnotes, `==marks==`, figures with
  captions, link lines, notes and warnings, tables that settle, KaTeX maths, code with
  titles, marked lines and a copy button, Mermaid and WaveDrom.
- Strict Content Security Policy (no inline scripts or styles; `style-src-attr` is the one
  loosening).
- The light/dark choice is shared with the tools through one `localStorage` entry. This
  site writes only its `theme` field.
- This site's own JavaScript stays at or under 6 KB gzipped, and every page reads without it.
- No new dependencies without Areeb's approval. Fonts are self-hosted.

## Brand Commitments

- Name and wordmark: areeb, lowercase ("Hi, I'm areeb.").
- Atkinson Hyperlegible for text and code: `0` and `O`, and `1`, `l` and `I`, can't be
  confused, which matters in text full of `S0`, `101` and `Cin`.
- Voice: plain, short, first person; says what a thing does and how it was checked.

## Evidence on Hand

- Projects: `content/projects/alu/` (an 8-bit ALU from 961 NAND gates, with its circuits
  and critical path) and `content/projects/minecraft-adder/` (a 16-bit ripple-carry adder,
  with Areeb's screenshot and video link).
- Tools: one page each, written only from their READMEs.
- `content/_kitchen-sink/` is a hidden fixture labelled as example content.
- Contact links in `site.config.yaml` (email, LinkedIn, GitHub) are the ones Areeb gave
  on 2026-11-02. There are no testimonials, employers, grades, awards or metrics; never invent
  any.
- Header images are Areeb's own: his circuits, his Minecraft screenshot, and pictures of
  his tools.

## Product Principles

1. Get a hiring visitor to real engineering fast: the first marked link is the ALU, and
   proof comes from the work itself, never from claims.
2. Areeb keeps control: everything visible is editable through Markdown or the config.
3. The writing carries the page. If everything is marked, nothing is.
4. Fast, private and quiet: nothing external, nothing that waits.
5. Readable for everyone: AA contrast in both schemes, keyboard access, reduced motion.

## Accessibility & Inclusion

WCAG 2.2 AA: text contrast in both schemes (tested), visible focus, every action reachable
from the keyboard, 44 px targets, maths readable by a screen reader, status never by colour
alone, and no sideways page scroll from 320 px or at 200% zoom.
