// Conflict-aware class merging — the tailwind-merge idea, zero dependencies,
// tuned for this framework's utility CSS (and compatible with Tailwind names).
//
//   mergeClasses("px-4 py-2 bg-blue-600 hover:bg-blue-700 px-8 bg-red-500")
//   // -> "py-2 hover:bg-blue-700 px-8 bg-red-500"
//
// Later classes win. Classes only conflict when their variants match
// (`hover:` vs plain are independent) and they target the same property group.
// Anything unrecognised never conflicts (only exact duplicates collapse), so
// the worst case is "no merge", never a dropped class you wanted.

const _NAMED = "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";

const SIZES = new Set("xs sm base lg xl 2xl 3xl 4xl 5xl 6xl 7xl 8xl 9xl".split(" "));
const ALIGN = new Set("left center right justify start end".split(" "));

/** group -> groups it overrides when it appears LATER. */
const CONFLICTS: Record<string, string[]> = {
  p: ["px", "py", "pt", "pr", "pb", "pl", "ps", "pe"], px: ["pl", "pr"], py: ["pt", "pb"],
  m: ["mx", "my", "mt", "mr", "mb", "ml", "ms", "me"], mx: ["ml", "mr"], my: ["mt", "mb"],
  inset: ["inset-x", "inset-y", "top", "right", "bottom", "left", "start", "end"],
  "inset-x": ["left", "right", "start", "end"], "inset-y": ["top", "bottom"],
  size: ["w", "h"], gap: ["gap-x", "gap-y"],
  rounded: ["rounded-t", "rounded-r", "rounded-b", "rounded-l", "rounded-s", "rounded-e", "rounded-tl", "rounded-tr", "rounded-br", "rounded-bl", "rounded-ss", "rounded-se", "rounded-ee", "rounded-es"],
  "rounded-t": ["rounded-tl", "rounded-tr"], "rounded-r": ["rounded-tr", "rounded-br"],
  "rounded-b": ["rounded-br", "rounded-bl"], "rounded-l": ["rounded-tl", "rounded-bl"],
  "rounded-s": ["rounded-ss", "rounded-es"], "rounded-e": ["rounded-se", "rounded-ee"],
  "border-w": ["border-w-x", "border-w-y", "border-w-t", "border-w-r", "border-w-b", "border-w-l", "border-w-s", "border-w-e"],
  "border-w-x": ["border-w-l", "border-w-r"], "border-w-y": ["border-w-t", "border-w-b"],
  "border-color": ["border-color-x", "border-color-y", "border-color-t", "border-color-r", "border-color-b", "border-color-l"],
  "border-color-x": ["border-color-l", "border-color-r"], "border-color-y": ["border-color-t", "border-color-b"],
  overflow: ["overflow-x", "overflow-y"], overscroll: ["overscroll-x", "overscroll-y"],
  "scroll-m": ["scroll-mx", "scroll-my"], "scroll-p": ["scroll-px", "scroll-py"],
  "flex": ["flex-grow", "flex-shrink"], "font-size": ["leading"],
  "ring-w": [], translate: ["translate-x", "translate-y"], scale: ["scale-x", "scale-y"],
};

const EXACT: Record<string, string> = {};
const exact = (group: string, names: string) => { for (const n of names.split(" ")) EXACT[n] = group; };
exact("display", "block inline inline-block flex inline-flex grid inline-grid contents hidden table inline-table table-row table-cell flow-root list-item");
exact("position", "static fixed absolute relative sticky");
exact("visibility", "visible invisible collapse");
exact("flex-dir", "flex-row flex-row-reverse flex-col flex-col-reverse");
exact("flex-wrap", "flex-wrap flex-wrap-reverse flex-nowrap");
exact("flex", "flex-1 flex-auto flex-initial flex-none");
exact("flex-grow", "grow grow-0"); exact("flex-shrink", "shrink shrink-0");
exact("font-style", "italic not-italic");
exact("text-decoration", "underline overline line-through no-underline");
exact("text-transform", "uppercase lowercase capitalize normal-case");
exact("text-overflow", "truncate text-ellipsis text-clip");
exact("border-style", "border-solid border-dashed border-dotted border-double border-hidden border-none");
exact("divide-style", "divide-solid divide-dashed divide-dotted divide-double divide-none");
exact("pointer-events", "pointer-events-none pointer-events-auto");
exact("resize", "resize resize-none resize-x resize-y");
exact("sr", "sr-only not-sr-only");
exact("text-wrap", "text-wrap text-nowrap text-balance text-pretty");
exact("isolation", "isolate isolation-auto");
exact("box-sizing", "box-border box-content");
exact("float", "float-left float-right float-none float-start float-end");
exact("overflow", "overflow-auto overflow-hidden overflow-visible overflow-scroll overflow-clip");

/** prefix (before first value segment) -> group, for plain `prefix-<anything>` utilities. */
const PREFIX: Record<string, string> = {
  w: "w", h: "h", size: "size", "min-w": "min-w", "max-w": "max-w", "min-h": "min-h", "max-h": "max-h",
  gap: "gap", "gap-x": "gap-x", "gap-y": "gap-y", "space-x": "space-x", "space-y": "space-y",
  p: "p", px: "px", py: "py", pt: "pt", pr: "pr", pb: "pb", pl: "pl", ps: "ps", pe: "pe",
  m: "m", mx: "mx", my: "my", mt: "mt", mr: "mr", mb: "mb", ml: "ml", ms: "ms", me: "me",
  inset: "inset", "inset-x": "inset-x", "inset-y": "inset-y", top: "top", right: "right", bottom: "bottom", left: "left", start: "start", end: "end",
  z: "z", opacity: "opacity", order: "order", basis: "basis", leading: "leading", tracking: "tracking",
  "line-clamp": "line-clamp", cursor: "cursor", select: "select", whitespace: "whitespace", break: "break",
  "grid-cols": "grid-cols", "grid-rows": "grid-rows", "col-span": "col-span", "row-span": "row-span", "col-start": "col-start", "col-end": "col-end", "row-start": "row-start", "row-end": "row-end",
  "justify-items": "justify-items", "justify-self": "justify-self", justify: "justify", items: "items", self: "self", content: "content", "place-items": "place-items", "place-content": "place-content", "place-self": "place-self",
  duration: "duration", delay: "delay", ease: "ease", animate: "animate", aspect: "aspect", object: "object",
  "overflow-x": "overflow-x", "overflow-y": "overflow-y", "overscroll-x": "overscroll-x", "overscroll-y": "overscroll-y", overscroll: "overscroll",
  "translate-x": "translate-x", "translate-y": "translate-y", rotate: "rotate", "scale-x": "scale-x", "scale-y": "scale-y", scale: "scale",
  "skew-x": "skew-x", "skew-y": "skew-y", origin: "origin", blur: "blur", "backdrop-blur": "backdrop-blur", brightness: "brightness",
  list: "list", columns: "columns", "text-shadow": "text-shadow", "underline-offset": "underline-offset", decoration: "decoration-color",
  accent: "accent", caret: "caret", fill: "fill", "stroke-w": "stroke-w", transition: "transition",
};

const isColorish = (v: string) => /^\[(#|rgb|hsl|oklch|oklab|color:|var\(--[^)]*color)/.test(v) || !/^\[/.test(v);
const isLength = (v: string) => /^\[(length:|\d|\.|calc|clamp|min|max)/.test(v) || /^\[var\(--[^)]*(size|width|length)/.test(v);

function classify(util: string): string | null {
  if (EXACT[util]) return EXACT[util];
  let m: RegExpMatchArray | null;

  // text-*
  if ((m = util.match(/^text-(.+)$/))) {
    const v = m[1];
    if (SIZES.has(v)) return "font-size";
    if (ALIGN.has(v)) return "text-align";
    if (v.startsWith("[")) return isLength(v) ? "font-size" : "text-color";
    return "text-color";
  }
  // font-*
  if ((m = util.match(/^font-(.+)$/))) {
    const v = m[1];
    if (/^(thin|extralight|light|normal|medium|semibold|bold|extrabold|black|\d+|\[\d+\])$/.test(v)) return "font-weight";
    if (/^(sans|serif|mono)$/.test(v) || v.startsWith("[")) return "font-family";
    return "font-family";
  }
  // bg-*
  if ((m = util.match(/^bg-(.+)$/))) {
    const v = m[1];
    if (/^(fixed|local|scroll)$/.test(v)) return "bg-attach";
    if (/^clip-/.test(v)) return "bg-clip";
    if (/^origin-/.test(v)) return "bg-origin";
    if (/^(bottom|center|left|right|top|left-bottom|left-top|right-bottom|right-top)$/.test(v)) return "bg-position";
    if (/^(repeat|no-repeat|repeat-x|repeat-y|repeat-round|repeat-space)$/.test(v)) return "bg-repeat";
    if (/^(auto|cover|contain)$/.test(v)) return "bg-size";
    if (/^(none|gradient-to-.+|linear-.+|radial.*|conic.*)$/.test(v) || /^\[url\(/.test(v)) return "bg-image";
    if (/^blend-/.test(v)) return "bg-blend";
    return "bg-color";
  }
  // border-*
  if ((m = util.match(/^border(?:-([xytrblse]))?(?:-(.+))?$/)) && !/^border-(collapse|separate|spacing)/.test(util)) {
    const sideKey = m[1];
    const value = m[2];
    const base = sideKey ? "-" + sideKey : "";
    if (value === undefined) return "border-w" + base;
    if (/^(\d+|\[\d.*\]|\[length:.*\])$/.test(value)) return "border-w" + base;
    if (!sideKey && /^(solid|dashed|dotted|double|hidden|none)$/.test(value)) return "border-style";
    return "border-color" + base;
  }
  // divide-*
  if ((m = util.match(/^divide-(x|y)(?:-(.+))?$/))) return m[2] === "reverse" ? "divide-reverse-" + m[1] : "divide-" + m[1];
  if ((m = util.match(/^divide-(.+)$/))) return "divide-color";
  // rounded
  if ((m = util.match(/^rounded(?:-(tl|tr|br|bl|ss|se|ee|es|t|r|b|l|s|e))?(?:-(.+))?$/))) {
    if (m[1]) return "rounded-" + m[1];
    // `rounded-lg`/`rounded-full`/`rounded-[..]` and bare `rounded`
    return "rounded";
  }
  // shadow
  if ((m = util.match(/^shadow(?:-(.+))?$/))) {
    const v = m[1];
    if (v === undefined || /^(none|inner|(2?xs|sm|md|lg|xl|2xl|3xl))$/.test(v) || (v.startsWith("[") && !isColorish(v))) return "shadow-size";
    return "shadow-color";
  }
  // ring / outline
  if ((m = util.match(/^ring(?:-(.+))?$/))) {
    const v = m[1];
    if (v === undefined || /^(\d+|\[\d.*\])$/.test(v)) return "ring-w";
    if (v === "inset") return "ring-inset";
    if (/^offset-(\d+|\[.*\])$/.test(v)) return "ring-offset-w";
    if (/^offset-/.test(v)) return "ring-offset-color";
    return "ring-color";
  }
  if ((m = util.match(/^outline(?:-(.+))?$/))) {
    const v = m[1];
    if (v === undefined || /^(none|dashed|dotted|double)$/.test(v)) return "outline-style";
    if (/^(\d+|\[\d.*\])$/.test(v)) return "outline-w";
    if (/^offset-/.test(v)) return "outline-offset";
    return "outline-color";
  }
  // stroke
  if ((m = util.match(/^stroke-(.+)$/))) return /^(\d+|\[\d.*\])$/.test(m[1]) ? "stroke-w" : "stroke";
  // grid/flex-ish keyed prefixes: try longest prefix first
  const parts = util.split("-");
  for (let n = Math.min(parts.length - 1, 3); n >= 1; n--) {
    const prefix = parts.slice(0, n).join("-");
    if (PREFIX[prefix] !== undefined) return PREFIX[prefix];
  }
  if (util === "transition" || util.startsWith("transition-")) return "transition";
  if (util === "shrink" || util === "grow") return util;
  return null;
}

// ---- tokenising ----------------------------------------------------------
function splitTop(token: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0, start = 0;
  for (let i = 0; i < token.length; i++) {
    const c = token[i];
    if (c === "[" || c === "(") depth++;
    else if (c === "]" || c === ")") depth--;
    else if (c === sep && depth === 0) { out.push(token.slice(start, i)); start = i + 1; }
  }
  out.push(token.slice(start));
  return out;
}

function parse(token: string): { mods: string; group: string | null } {
  const pieces = splitTop(token, ":");
  let util = pieces.pop()!;
  let important = "";
  if (util.startsWith("!")) { important = "!"; util = util.slice(1); }
  if (util.endsWith("!")) { important = "!"; util = util.slice(0, -1); }
  if (util.startsWith("-")) util = util.slice(1);
  const slash = splitTop(util, "/");
  if (slash.length > 1) util = slash.slice(0, -1).join("/"); // bg-blue-500/50 -> bg-blue-500
  return { mods: pieces.slice().sort().join(":") + important, group: classify(util) };
}

const cache = new Map<string, string>();

/** Merge a class string: later conflicting utilities replace earlier ones. */
export function mergeClasses(input: string): string {
  if (!input) return "";
  const hit = cache.get(input);
  if (hit !== undefined) return hit;
  const tokens = input.split(/\s+/).filter(Boolean);
  const claimed = new Set<string>();
  const seen = new Set<string>();
  const out: string[] = [];
  for (let i = tokens.length - 1; i >= 0; i--) {
    const token = tokens[i];
    if (seen.has(token)) continue;
    seen.add(token);
    const { mods, group } = parse(token);
    if (group) {
      const key = mods + "|" + group;
      if (claimed.has(key)) continue;
      claimed.add(key);
      for (const g of CONFLICTS[group] || []) claimed.add(mods + "|" + g);
    }
    out.push(token);
  }
  const result = out.reverse().join(" ");
  if (cache.size > 1000) cache.clear();
  cache.set(input, result);
  return result;
}
