// Allowlist HTML sanitizer for untrusted markup passed to innerHTML.
//
// Works without a DOM (SSR + client) by tokenizing: only tags and attributes
// on the allowlist are re-emitted — rebuilt from parsed pieces and re-escaped
// — and every other byte is escaped as text. Comments, scripts, styles and
// malformed tags can therefore never reach the output as markup.
import { isSafeUrl } from "./security.js";

export interface SanitizeOptions {
  /** tag -> allowed attribute names. Defaults to a conservative rich-text set. */
  allow?: Record<string, string[]>;
}

const DEFAULT_ALLOW: Record<string, string[]> = {
  a: ["href", "title", "rel", "target"], img: ["src", "alt", "title", "width", "height"],
  b: [], i: [], em: [], strong: [], u: [], s: [], code: [], pre: [], p: [], br: [], hr: [],
  ul: [], ol: [], li: [], blockquote: [], h1: [], h2: [], h3: [], h4: [], h5: [], h6: [],
  span: [], div: [], table: [], thead: [], tbody: [], tr: [], th: ["colspan", "rowspan"], td: ["colspan", "rowspan"],
};
const VOID = new Set(["br", "hr", "img"]);
const URL_ATTRS = new Set(["href", "src"]);
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^\s"'<>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>=`]+))?)*)\s*\/?>/y;
const ATTR = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>=`]+)))?/g;

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
/** Decode entities the way a browser would; null if any is unrecognized. */
function decode(value: string): string | null {
  let bad = false;
  const out = value.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]*);?/gi, (m, e: string) => {
    if (e[0] === "#") {
      const cp = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      if (!Number.isFinite(cp) || cp > 0x10ffff) { bad = true; return ""; }
      return String.fromCodePoint(cp);
    }
    const hit = NAMED[e.toLowerCase()];
    if (hit === undefined) { bad = true; return ""; }
    return hit;
  });
  return bad ? null : out;
}

export function sanitizeHtml(input: unknown, options: SanitizeOptions = {}): string {
  const allow = options.allow || DEFAULT_ALLOW;
  const src = String(input ?? "");
  let out = "";
  let i = 0;
  while (i < src.length) {
    const lt = src.indexOf("<", i);
    if (lt < 0) { out += esc(src.slice(i)); break; }
    out += esc(src.slice(i, lt));
    TAG.lastIndex = lt;
    const m = TAG.exec(src);
    if (!m) { out += "&lt;"; i = lt + 1; continue; }
    i = lt + m[0].length;
    const [, closing, rawName, rawAttrs] = m;
    const name = rawName.toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(allow, name)) continue; // drop tag, keep inner text
    if (closing) { if (!VOID.has(name)) out += `</${name}>`; continue; }
    let attrs = "";
    let blank = false;
    const allowed = allow[name];
    ATTR.lastIndex = 0;
    for (let a; (a = ATTR.exec(rawAttrs)); ) {
      const attr = a[1].toLowerCase();
      if (!allowed.includes(attr)) continue;
      const decoded = decode(a[2] ?? a[3] ?? a[4] ?? "");
      if (decoded === null) continue;
      if (URL_ATTRS.has(attr) && !isSafeUrl(decoded, attr)) continue;
      if (attr === "target" && decoded === "_blank") blank = true;
      attrs += ` ${attr}="${esc(decoded)}"`;
    }
    if (blank) attrs = attrs.replace(/ rel="[^"]*"/, "") + ' rel="noopener noreferrer"';
    out += `<${name}${attrs}>`;
  }
  return out;
}
