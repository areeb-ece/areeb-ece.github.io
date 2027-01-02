import { createHighlighter, type HighlighterGeneric, type ThemeRegistration } from "shiki";
import type { Element, ElementContent } from "hast";
import { parseMeta } from "./meta.ts";

/* Shiki finds the keywords and the comments; that's all the highlighting there is. Colour
 * means "look here" on this site, so keywords are bold and comments are italic. The two
 * colours below are only markers, turned into classes in codeBlock(). */
const KEYWORD = "#00000a", COMMENT = "#00000b";
const MARKERS: ThemeRegistration = {
  name: "marks",
  type: "light",
  colors: { "editor.background": "#ffffff", "editor.foreground": "#000000" },
  settings: [
    { settings: { foreground: "#000000", background: "#ffffff" } },
    { scope: ["keyword", "storage", "storage.type", "storage.modifier", "keyword.control", "keyword.other"], settings: { foreground: KEYWORD } },
    { scope: ["keyword.operator", "keyword.other.unit"], settings: { foreground: "#000000" } },
    { scope: ["comment", "punctuation.definition.comment", "string.comment"], settings: { foreground: COMMENT } },
  ],
};

/** Languages loaded at build time. Add one here if you need it (any Shiki language id). */
export const LANGS = [
  "verilog", "system-verilog", "vhdl", "c", "cpp", "python", "matlab", "asm", "tcl", "bash", "json", "yaml",
  "diff", "markdown", "javascript", "typescript", "html", "css", "toml", "makefile", "ini",
];
/** Friendly names → Shiki ids. */
export const ALIASES: Record<string, string> = {
  systemverilog: "system-verilog", sv: "system-verilog", svh: "system-verilog", v: "verilog", vhd: "vhdl",
  sh: "bash", shell: "bash", zsh: "bash", console: "bash", py: "python", m: "matlab", s: "asm", nasm: "asm",
  yml: "yaml", h: "c", hpp: "cpp", "c++": "cpp", js: "javascript", ts: "typescript", md: "markdown", make: "makefile",
};

/** What the line above the code calls each language. */
const NAMES: Record<string, string> = {
  verilog: "Verilog", "system-verilog": "SystemVerilog", vhdl: "VHDL", c: "C", cpp: "C++", python: "Python", matlab: "MATLAB", asm: "Assembly",
  tcl: "Tcl", bash: "Shell", json: "JSON", yaml: "YAML", diff: "Diff", markdown: "Markdown", javascript: "JavaScript", typescript: "TypeScript",
  html: "HTML", css: "CSS", toml: "TOML", makefile: "Makefile", ini: "INI",
};
const PLAIN = ["", "text", "txt", "plain", "plaintext"];

let highlighter: HighlighterGeneric<any, any> | null = null;
export async function loadHighlighter() {
  highlighter ??= await createHighlighter({ themes: [MARKERS], langs: LANGS });
  return highlighter;
}

const el = (tagName: string, properties: Record<string, unknown>, children: ElementContent[] = []): Element => ({ type: "element", tagName, properties: properties as any, children });
const text = (value: string): ElementContent => ({ type: "text", value });

/**
 * A code block: a line naming the language and the file, if it has either, and Copy (shown
 * by the script). Each line is its own element, so a marked one fills the whole width.
 */
export function codeBlock(code: string, langIn: string | null, meta: string | null, warn: (msg: string) => void = () => {}): Element {
  if (!highlighter) throw new Error("loadHighlighter() must run before rendering code");
  const raw = (langIn ?? "").trim();
  const id = ALIASES[raw] ?? raw;
  const known = !!id && highlighter.getLoadedLanguages().includes(id);
  const plain = PLAIN.includes(raw);
  if (!known && !plain) warn(`no syntax highlighting for "${raw}"; showing it as plain text. Supported: ${LANGS.join(", ")}`);
  const { title, lines } = parseMeta(meta);
  const { tokens } = highlighter.codeToTokens(code.replace(/\n$/, ""), { lang: known ? id : "text", theme: "marks" });
  const rows = tokens.map((line, i) => {
    const spans = line.map((t): ElementContent => {
      const c = t.color?.toLowerCase();
      const cls = c === KEYWORD ? "k" : c === COMMENT ? "cm" : "";
      return cls && t.content.trim() ? el("span", { className: [cls] }, [text(t.content)]) : text(t.content);
    });
    // the line break keeps selected text in lines; the last line needs none
    return el("span", { className: lines.has(i + 1) ? ["l", "hit"] : ["l"] }, [...spans, ...(i < tokens.length - 1 ? [text("\n")] : [])]);
  });
  const label = known ? NAMES[id] : plain ? "" : raw;
  const name = title ?? (label || "code");
  const copy = el("button", { className: ["act", "copy"], type: "button", hidden: true, ariaLabel: `Copy: ${name}` }, [text("Copy")]);
  const head = el("figcaption", {}, [
    el("span", {}, [...(label ? [text(title ? `${label}, ` : label)] : []), ...(title ? [el("code", {}, [text(title)])] : [])]),
    copy,
  ]);
  const pre = el("pre", {}, [el("code", {}, rows)]);
  return el("figure", { className: label || title ? ["code"] : ["code", "plain"] }, [head, el("div", { className: ["roll"] }, [el("div", { className: ["strip"] }, [pre]), el("div", { className: ["track"], ariaHidden: "true" }, [el("i", {})])])]);
}
