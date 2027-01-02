import { readFileSync } from "node:fs";
import { join } from "node:path";

/** This site's tokens. (public/design/tokens.css belongs to the tools that still load it.) */
export const TOKENS = join(process.cwd(), "src", "styles", "tokens.css");

const declarations = (block: string): Record<string, string> =>
  Object.fromEntries([...block.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(?:--)?([\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));

/** The colours of the light scheme, the dark one, and the dark one's copy for visitors who follow the system. */
export function schemes(css = readFileSync(TOKENS, "utf8")) {
  const block = (re: RegExp, what: string) => {
    const m = re.exec(css);
    if (!m) throw new Error(`${TOKENS}: couldn't find ${what}`);
    return declarations(m[1]);
  };
  return {
    light: block(/:root\s*,\s*\[data-theme="light"\]\s*\{([^}]*)\}/, 'the light scheme (:root, [data-theme="light"] { … })'),
    dark: block(/^\[data-theme="dark"\]\s*\{([^}]*)\}/m, 'the dark scheme ([data-theme="dark"] { … })'),
    system: block(/:root:not\(\[data-theme\]\)\s*\{([^}]*)\}/, "the dark scheme for the system setting (:root:not([data-theme]) { … })"),
  };
}
