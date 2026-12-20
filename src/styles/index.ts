import { mergeClasses } from "../core/merge.js";
// Vayu CSS: a Tailwind-like utility CSS framework with zero dependencies.
//
//   <button class="px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 md:px-6">
//
// The CLI scans your source in dev/build and generates only the utilities
// you use (plus preflight normalization). Programmatically:
//
//   import { generateCss, extractClasses, cx } from "vayu-ui";
//   const css = generateCss(extractClasses(sourceCode));
//
// Supports: spacing/sizing/flex/grid/layout/typography/colors/borders/
// shadows/transforms/transitions/animations, variants (hover, focus,
// active, disabled, checked, first, last, odd, even, group-hover,
// peer-checked, placeholder, before, after, sm/md/lg/xl/2xl, dark,
// motion-safe/reduce, print), arbitrary values (w-[37px], bg-[#123456]),
// arbitrary properties ([mask-type:luminance]), negative values (-mt-4),
// opacity modifiers (bg-blue-500/50), important (!), and @apply expansion.

export interface CssTheme {
  colors?: Record<string, string | Record<string, string>>;
  spacing?: Record<string, string>;
  breakpoints?: Record<string, string>;
  fontFamily?: Record<string, string>;
  borderRadius?: Record<string, string>;
  boxShadow?: Record<string, string>;
}

export interface GenerateCssOptions {
  /** Include preflight normalization reset (default true). */
  preflight?: boolean;
  theme?: CssTheme;
  /** Include utilities that are built dynamically and cannot be found in source text. */
  safelist?: string[];
  /** Extra custom utilities: { "btn-primary": "padding:..." } or { card: ["px-4","py-2"] } (@apply style). */
  utilities?: Record<string, string | string[]>;
}

/**
 * Preflight: normalization shim so every browser starts from the same base.
 * It lives in the lowest cascade layer (`vayu-base`) so component styles (the kit, in `vayu-kit`) always beat it,
 * while unlayered CSS — utilities and your own styles — beats both regardless of specificity.
 */
export const preflightCss = `@layer vayu-base,vayu-kit;
@layer vayu-base{
*,*::before,*::after{box-sizing:border-box;border:0 solid}
html{line-height:1.5;-webkit-text-size-adjust:100%;tab-size:4;font-family:ui-sans-serif,system-ui,sans-serif,"Apple Color Emoji","Segoe UI Emoji";font-feature-settings:normal;font-variation-settings:normal;-webkit-tap-highlight-color:transparent}
body{margin:0;line-height:inherit}
hr{height:0;color:inherit;border-top-width:1px}
abbr:where([title]){text-decoration:underline dotted}
h1,h2,h3,h4,h5,h6{font-size:inherit;font-weight:inherit}
a{color:inherit;text-decoration:inherit}
b,strong{font-weight:bolder}
code,kbd,samp,pre{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:1em}
small{font-size:80%}
sub,sup{font-size:75%;line-height:0;position:relative;vertical-align:baseline}
sub{bottom:-.25em}sup{top:-.5em}
table{text-indent:0;border-color:inherit;border-collapse:collapse}
button,input,optgroup,select,textarea{font-family:inherit;font-feature-settings:inherit;font-variation-settings:inherit;font-size:100%;font-weight:inherit;line-height:inherit;letter-spacing:inherit;color:inherit;margin:0;padding:0}
button,select{text-transform:none}
button,input:where([type="button"]),input:where([type="reset"]),input:where([type="submit"]){-webkit-appearance:button;background-color:transparent;background-image:none}
:-moz-focusring{outline:auto}
:-moz-ui-invalid{box-shadow:none}
progress{vertical-align:baseline}
::-webkit-inner-spin-button,::-webkit-outer-spin-button{height:auto}
[type="search"]{-webkit-appearance:textfield;outline-offset:-2px}
::-webkit-search-decoration{-webkit-appearance:none}
::-webkit-file-upload-button{-webkit-appearance:button;font:inherit}
summary{display:list-item}
blockquote,dl,dd,h1,h2,h3,h4,h5,h6,hr,figure,p,pre{margin:0}
fieldset{margin:0;padding:0}
legend{padding:0}
ol,ul,menu{list-style:none;margin:0;padding:0}
dialog{padding:0}
textarea{resize:vertical}
input::placeholder,textarea::placeholder{opacity:1;color:#9ca3af}
button,[role="button"]{cursor:pointer}
:disabled{cursor:default}
img,svg,video,canvas,audio,iframe,embed,object{display:block;vertical-align:middle}
img,video{max-width:100%;height:auto}
[hidden]{display:none}
}
`;

/** Alias matching normalize.css terminology. */
export const normalizeCss = preflightCss;

const PALETTE: Record<string, Record<string, string>> = {
  slate: { 50:"#f8fafc",100:"#f1f5f9",200:"#e2e8f0",300:"#cbd5e1",400:"#94a3b8",500:"#64748b",600:"#475569",700:"#334155",800:"#1e293b",900:"#0f172a",950:"#020617" },
  gray: { 50:"#f9fafb",100:"#f3f4f6",200:"#e5e7eb",300:"#d1d5db",400:"#9ca3af",500:"#6b7280",600:"#4b5563",700:"#374151",800:"#1f2937",900:"#111827",950:"#030712" },
  zinc: { 50:"#fafafa",100:"#f4f4f5",200:"#e4e4e7",300:"#d4d4d8",400:"#a1a1aa",500:"#71717a",600:"#52525b",700:"#3f3f46",800:"#27272a",900:"#18181b",950:"#09090b" },
  neutral: { 50:"#fafafa",100:"#f5f5f5",200:"#e5e5e5",300:"#d4d4d4",400:"#a3a3a3",500:"#737373",600:"#525252",700:"#404040",800:"#262626",900:"#171717",950:"#0a0a0a" },
  stone: { 50:"#fafaf9",100:"#f5f5f4",200:"#e7e5e4",300:"#d6d3d1",400:"#a8a29e",500:"#78716c",600:"#57534e",700:"#44403c",800:"#292524",900:"#1c1917",950:"#0c0a09" },
  red: { 50:"#fef2f2",100:"#fee2e2",200:"#fecaca",300:"#fca5a5",400:"#f87171",500:"#ef4444",600:"#dc2626",700:"#b91c1c",800:"#991b1b",900:"#7f1d1d",950:"#450a0a" },
  orange: { 50:"#fff7ed",100:"#ffedd5",200:"#fed7aa",300:"#fdba74",400:"#fb923c",500:"#f97316",600:"#ea580c",700:"#c2410c",800:"#9a3412",900:"#7c2d12",950:"#431407" },
  amber: { 50:"#fffbeb",100:"#fef3c7",200:"#fde68a",300:"#fcd34d",400:"#fbbf24",500:"#f59e0b",600:"#d97706",700:"#b45309",800:"#92400e",900:"#78350f",950:"#451a03" },
  yellow: { 50:"#fefce8",100:"#fef9c3",200:"#fef08a",300:"#fde047",400:"#facc15",500:"#eab308",600:"#ca8a04",700:"#a16207",800:"#854d0e",900:"#713f12",950:"#422006" },
  lime: { 50:"#f7fee7",100:"#ecfccb",200:"#d9f99d",300:"#bef264",400:"#a3e635",500:"#84cc16",600:"#65a30d",700:"#4d7c0f",800:"#3f6212",900:"#365314",950:"#1a2e05" },
  green: { 50:"#f0fdf4",100:"#dcfce7",200:"#bbf7d0",300:"#86efac",400:"#4ade80",500:"#22c55e",600:"#16a34a",700:"#15803d",800:"#166534",900:"#14532d",950:"#052e16" },
  emerald: { 50:"#ecfdf5",100:"#d1fae5",200:"#a7f3d0",300:"#6ee7b7",400:"#34d399",500:"#10b981",600:"#059669",700:"#047857",800:"#065f46",900:"#064e3b",950:"#022c22" },
  teal: { 50:"#f0fdfa",100:"#ccfbf1",200:"#99f6e4",300:"#5eead4",400:"#2dd4bf",500:"#14b8a6",600:"#0d9488",700:"#0f766e",800:"#115e59",900:"#134e4a",950:"#042f2e" },
  cyan: { 50:"#ecfeff",100:"#cffafe",200:"#a5f3fc",300:"#67e8f9",400:"#22d3ee",500:"#06b6d4",600:"#0891b2",700:"#0e7490",800:"#155e75",900:"#164e63",950:"#083344" },
  sky: { 50:"#f0f9ff",100:"#e0f2fe",200:"#bae6fd",300:"#7dd3fc",400:"#38bdf8",500:"#0ea5e9",600:"#0284c7",700:"#0369a1",800:"#075985",900:"#0c4a6e",950:"#082f49" },
  blue: { 50:"#eff6ff",100:"#dbeafe",200:"#bfdbfe",300:"#93c5fd",400:"#60a5fa",500:"#3b82f6",600:"#2563eb",700:"#1d4ed8",800:"#1e40af",900:"#1e3a8a",950:"#172554" },
  indigo: { 50:"#eef2ff",100:"#e0e7ff",200:"#c7d2fe",300:"#a5b4fc",400:"#818cf8",500:"#6366f1",600:"#4f46e5",700:"#4338ca",800:"#3730a3",900:"#312e81",950:"#1e1b4b" },
  violet: { 50:"#f5f3ff",100:"#ede9fe",200:"#ddd6fe",300:"#c4b5fd",400:"#a78bfa",500:"#8b5cf6",600:"#7c3aed",700:"#6d28d9",800:"#5b21b6",900:"#4c1d95",950:"#2e1065" },
  purple: { 50:"#faf5ff",100:"#f3e8ff",200:"#e9d5ff",300:"#d8b4fe",400:"#c084fc",500:"#a855f7",600:"#9333ea",700:"#7e22ce",800:"#6b21a8",900:"#581c87",950:"#3b0764" },
  fuchsia: { 50:"#fdf4ff",100:"#fae8ff",200:"#f5d0fe",300:"#f0abfc",400:"#e879f9",500:"#d946ef",600:"#c026d3",700:"#a21caf",800:"#86198f",900:"#701a75",950:"#4a044e" },
  pink: { 50:"#fdf2f8",100:"#fce7f3",200:"#fbcfe8",300:"#f9a8d4",400:"#f472b6",500:"#ec4899",600:"#db2777",700:"#be185d",800:"#9d174d",900:"#831843",950:"#500724" },
  rose: { 50:"#fff1f2",100:"#ffe4e6",200:"#fecdd3",300:"#fda4af",400:"#fb7185",500:"#f43f5e",600:"#e11d48",700:"#be123c",800:"#9f1239",900:"#881337",950:"#4c0519" },
};

const SPACING: Record<string, string> = {
  "0": "0px", "px": "1px", "0.5": "0.125rem", "1": "0.25rem", "1.5": "0.375rem",
  "2": "0.5rem", "2.5": "0.625rem", "3": "0.75rem", "3.5": "0.875rem", "4": "1rem",
  "5": "1.25rem", "6": "1.5rem", "7": "1.75rem", "8": "2rem", "9": "2.25rem",
  "10": "2.5rem", "11": "2.75rem", "12": "3rem", "14": "3.5rem", "16": "4rem",
  "20": "5rem", "24": "6rem", "28": "7rem", "32": "8rem", "36": "9rem",
  "40": "10rem", "44": "11rem", "48": "12rem", "52": "13rem", "56": "14rem",
  "60": "15rem", "64": "16rem", "72": "18rem", "80": "20rem", "88": "22rem", "96": "24rem",
};

const FONT_SIZES: Record<string, [string, string]> = {
  xs: ["0.75rem", "1rem"], sm: ["0.875rem", "1.25rem"], base: ["1rem", "1.5rem"],
  lg: ["1.125rem", "1.75rem"], xl: ["1.25rem", "1.75rem"], "2xl": ["1.5rem", "2rem"],
  "3xl": ["1.875rem", "2.25rem"], "4xl": ["2.25rem", "2.5rem"], "5xl": ["3rem", "1"],
  "6xl": ["3.75rem", "1"], "7xl": ["4.5rem", "1"], "8xl": ["6rem", "1"], "9xl": ["8rem", "1"],
};

const RADII: Record<string, string> = {
  none: "0", sm: "0.125rem", "": "0.25rem", md: "0.375rem", lg: "0.5rem",
  xl: "0.75rem", "2xl": "1rem", "3xl": "1.5rem", full: "9999px",
};

const SHADOWS: Record<string, string> = {
  sm: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
  "": "0 1px 3px 0 rgb(0 0 0 / 0.1),0 1px 2px -1px rgb(0 0 0 / 0.1)",
  md: "0 4px 6px -1px rgb(0 0 0 / 0.1),0 2px 4px -2px rgb(0 0 0 / 0.1)",
  lg: "0 10px 15px -3px rgb(0 0 0 / 0.1),0 4px 6px -4px rgb(0 0 0 / 0.1)",
  xl: "0 20px 25px -5px rgb(0 0 0 / 0.1),0 8px 10px -6px rgb(0 0 0 / 0.1)",
  "2xl": "0 25px 50px -12px rgb(0 0 0 / 0.25)",
  inner: "inset 0 2px 4px 0 rgb(0 0 0 / 0.05)",
  none: "0 0 #0000",
};

const BREAKPOINTS: Record<string, string> = {
  sm: "640px", md: "768px", lg: "1024px", xl: "1280px", "2xl": "1536px",
};

const STATIC: Record<string, string> = {
  block: "display:block", "inline-block": "display:inline-block", inline: "display:inline",
  flex: "display:flex", "inline-flex": "display:inline-flex", grid: "display:grid",
  "inline-grid": "display:inline-grid", hidden: "display:none", contents: "display:contents",
  table: "display:table", "flow-root": "display:flow-root",
  static: "position:static", fixed: "position:fixed", absolute: "position:absolute",
  relative: "position:relative", sticky: "position:sticky",
  visible: "visibility:visible", invisible: "visibility:hidden", collapse: "visibility:collapse",
  "flex-row": "flex-direction:row", "flex-row-reverse": "flex-direction:row-reverse",
  "flex-col": "flex-direction:column", "flex-col-reverse": "flex-direction:column-reverse",
  "flex-wrap": "flex-wrap:wrap", "flex-wrap-reverse": "flex-wrap:wrap-reverse",
  "flex-nowrap": "flex-wrap:nowrap",
  "flex-1": "flex:1 1 0%", "flex-auto": "flex:1 1 auto", "flex-initial": "flex:0 1 auto",
  "flex-none": "flex:none", grow: "flex-grow:1", "grow-0": "flex-grow:0",
  shrink: "flex-shrink:1", "shrink-0": "flex-shrink:0",
  "items-start": "align-items:flex-start", "items-end": "align-items:flex-end",
  "items-center": "align-items:center", "items-baseline": "align-items:baseline",
  "items-stretch": "align-items:stretch",
  "justify-start": "justify-content:flex-start", "justify-end": "justify-content:flex-end",
  "justify-center": "justify-content:center", "justify-between": "justify-content:space-between",
  "justify-around": "justify-content:space-around", "justify-evenly": "justify-content:space-evenly",
  "justify-normal": "justify-content:normal", "justify-stretch": "justify-content:stretch",
  "content-center": "align-content:center", "content-start": "align-content:flex-start",
  "content-end": "align-content:flex-end", "content-between": "align-content:space-between",
  "content-around": "align-content:space-around", "content-evenly": "align-content:space-evenly",
  "content-normal": "align-content:normal", "content-stretch": "align-content:stretch",
  "self-auto": "align-self:auto", "self-start": "align-self:flex-start",
  "self-end": "align-self:flex-end", "self-center": "align-self:center",
  "self-stretch": "align-self:stretch", "self-baseline": "align-self:baseline",
  "text-left": "text-align:left", "text-center": "text-align:center",
  "text-right": "text-align:right", "text-justify": "text-align:justify",
  "text-start": "text-align:start", "text-end": "text-align:end",
  uppercase: "text-transform:uppercase", lowercase: "text-transform:lowercase",
  capitalize: "text-transform:capitalize", "normal-case": "text-transform:none",
  italic: "font-style:italic", "not-italic": "font-style:normal",
  underline: "text-decoration-line:underline", overline: "text-decoration-line:overline",
  "line-through": "text-decoration-line:line-through", "no-underline": "text-decoration-line:none",
  truncate: "overflow:hidden;text-overflow:ellipsis;white-space:nowrap",
  "text-ellipsis": "text-overflow:ellipsis", "text-clip": "text-overflow:clip",
  "whitespace-normal": "white-space:normal", "whitespace-nowrap": "white-space:nowrap",
  "whitespace-pre": "white-space:pre", "whitespace-pre-line": "white-space:pre-line",
  "whitespace-pre-wrap": "white-space:pre-wrap", "whitespace-break-spaces": "white-space:break-spaces",
  "break-normal": "overflow-wrap:normal;word-break:normal",
  "break-words": "overflow-wrap:break-word", "break-all": "word-break:break-all",
  "break-keep": "word-break:keep-all",
  "overflow-auto": "overflow:auto", "overflow-hidden": "overflow:hidden",
  "overflow-clip": "overflow:clip", "overflow-visible": "overflow:visible",
  "overflow-scroll": "overflow:scroll",
  "overflow-x-auto": "overflow-x:auto", "overflow-x-hidden": "overflow-x:hidden",
  "overflow-x-scroll": "overflow-x:scroll", "overflow-y-auto": "overflow-y:auto",
  "overflow-y-hidden": "overflow-y:hidden", "overflow-y-scroll": "overflow-y:scroll",
  "object-contain": "object-fit:contain", "object-cover": "object-fit:cover",
  "object-fill": "object-fit:fill", "object-none": "object-fit:none",
  "object-scale-down": "object-fit:scale-down",
  "object-center": "object-position:center", "object-top": "object-position:top",
  "object-bottom": "object-position:bottom", "object-left": "object-position:left",
  "object-right": "object-position:right",
  "pointer-events-none": "pointer-events:none", "pointer-events-auto": "pointer-events:auto",
  "select-none": "user-select:none", "select-text": "user-select:text",
  "select-all": "user-select:all", "select-auto": "user-select:auto",
  "cursor-pointer": "cursor:pointer", "cursor-default": "cursor:default",
  "cursor-wait": "cursor:wait", "cursor-text": "cursor:text", "cursor-move": "cursor:move",
  "cursor-help": "cursor:help", "cursor-not-allowed": "cursor:not-allowed",
  "cursor-grab": "cursor:grab", "cursor-grabbing": "cursor:grabbing",
  "list-none": "list-style-type:none", "list-disc": "list-style-type:disc",
  "list-decimal": "list-style-type:decimal",
  "list-inside": "list-style-position:inside", "list-outside": "list-style-position:outside",
  "align-baseline": "vertical-align:baseline", "align-top": "vertical-align:top",
  "align-middle": "vertical-align:middle", "align-bottom": "vertical-align:bottom",
  "align-text-top": "vertical-align:text-top", "align-text-bottom": "vertical-align:text-bottom",
  "bg-fixed": "background-attachment:fixed", "bg-local": "background-attachment:local",
  "bg-scroll": "background-attachment:scroll",
  "bg-repeat": "background-repeat:repeat", "bg-no-repeat": "background-repeat:no-repeat",
  "bg-repeat-x": "background-repeat:repeat-x", "bg-repeat-y": "background-repeat:repeat-y",
  "bg-cover": "background-size:cover", "bg-contain": "background-size:contain",
  "bg-auto": "background-size:auto",
  "bg-center": "background-position:center", "bg-top": "background-position:top",
  "bg-bottom": "background-position:bottom", "bg-left": "background-position:left",
  "bg-right": "background-position:right",
  "bg-clip-text": "-webkit-background-clip:text;background-clip:text",
  "border-solid": "border-style:solid", "border-dashed": "border-style:dashed",
  "border-dotted": "border-style:dotted", "border-double": "border-style:double",
  "border-hidden": "border-style:hidden", "border-none": "border-style:none",
  "divide-solid": "border-style:solid", "divide-dashed": "border-style:dashed",
  "outline-none": "outline:2px solid transparent;outline-offset:2px",
  "sr-only": "position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border-width:0",
  "not-sr-only": "position:static;width:auto;height:auto;padding:0;margin:0;overflow:visible;clip:auto;white-space:normal",
  "box-border": "box-sizing:border-box", "box-content": "box-sizing:content-box",
  "float-left": "float:left", "float-right": "float:right", "float-none": "float:none",
  "clear-left": "clear:left", "clear-right": "clear:right", "clear-both": "clear:both",
  "clear-none": "clear:none",
  "table-auto": "table-layout:auto", "table-fixed": "table-layout:fixed",
  "border-collapse": "border-collapse:collapse", "border-separate": "border-collapse:separate",
  "resize-none": "resize:none", "resize-y": "resize:vertical",
  "resize-x": "resize:horizontal", resize: "resize:both",
  "scroll-auto": "scroll-behavior:auto", "scroll-smooth": "scroll-behavior:smooth",
  antialiased: "-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale",
  "subpixel-antialiased": "-webkit-font-smoothing:auto;-moz-osx-font-smoothing:auto",
  "mix-blend-normal": "mix-blend-mode:normal", "mix-blend-multiply": "mix-blend-mode:multiply",
  "mix-blend-screen": "mix-blend-mode:screen", "mix-blend-overlay": "mix-blend-mode:overlay",
  "mix-blend-darken": "mix-blend-mode:darken", "mix-blend-lighten": "mix-blend-mode:lighten",
  "bg-blend-normal": "background-blend-mode:normal", "bg-blend-multiply": "background-blend-mode:multiply",
  "bg-blend-screen": "background-blend-mode:screen", "bg-blend-overlay": "background-blend-mode:overlay",
  "appearance-none": "appearance:none", "appearance-auto": "appearance:auto",
  "accent-auto": "accent-color:auto",
  "will-change-auto": "will-change:auto", "will-change-scroll": "will-change:scroll-position",
  "will-change-contents": "will-change:contents", "will-change-transform": "will-change:transform",
  "touch-auto": "touch-action:auto", "touch-none": "touch-action:none",
  "touch-pan-x": "touch-action:pan-x", "touch-pan-y": "touch-action:pan-y",
  "touch-manipulation": "touch-action:manipulation",
  "snap-none": "scroll-snap-type:none", "snap-x": "scroll-snap-type:x var(--vayu-snap-strictness,proximity)",
  "snap-y": "scroll-snap-type:y var(--vayu-snap-strictness,proximity)",
  "snap-both": "scroll-snap-type:both var(--vayu-snap-strictness,proximity)",
  "snap-mandatory": "--vayu-snap-strictness:mandatory", "snap-proximity": "--vayu-snap-strictness:proximity",
  "snap-start": "scroll-snap-align:start", "snap-end": "scroll-snap-align:end",
  "snap-center": "scroll-snap-align:center", "snap-align-none": "scroll-snap-align:none",
  "grid-flow-row": "grid-auto-flow:row", "grid-flow-col": "grid-auto-flow:column",
  "grid-flow-dense": "grid-auto-flow:dense", "grid-flow-row-dense": "grid-auto-flow:row dense",
  "grid-flow-col-dense": "grid-auto-flow:column dense",
  "auto-cols-auto": "grid-auto-columns:auto", "auto-cols-min": "grid-auto-columns:min-content",
  "auto-cols-max": "grid-auto-columns:max-content", "auto-cols-fr": "grid-auto-columns:minmax(0,1fr)",
  "auto-rows-auto": "grid-auto-rows:auto", "auto-rows-min": "grid-auto-rows:min-content",
  "auto-rows-max": "grid-auto-rows:max-content", "auto-rows-fr": "grid-auto-rows:minmax(0,1fr)",
  "place-content-center": "place-content:center", "place-content-start": "place-content:start",
  "place-content-end": "place-content:end", "place-content-between": "place-content:space-between",
  "place-content-around": "place-content:space-around", "place-content-evenly": "place-content:space-evenly",
  "place-content-stretch": "place-content:stretch",
  "place-items-start": "place-items:start", "place-items-end": "place-items:end",
  "place-items-center": "place-items:center", "place-items-stretch": "place-items:stretch",
  "place-self-auto": "place-self:auto", "place-self-start": "place-self:start",
  "place-self-end": "place-self:end", "place-self-center": "place-self:center",
  "place-self-stretch": "place-self:stretch",
  "justify-items-start": "justify-items:start", "justify-items-end": "justify-items:end",
  "justify-items-center": "justify-items:center", "justify-items-stretch": "justify-items:stretch",
  "justify-self-auto": "justify-self:auto", "justify-self-start": "justify-self:start",
  "justify-self-end": "justify-self:end", "justify-self-center": "justify-self:center",
  "justify-self-stretch": "justify-self:stretch",
  "order-first": "order:-9999", "order-last": "order:9999", "order-none": "order:0",
  "col-auto": "grid-column:auto", "row-auto": "grid-row:auto",
  "col-span-full": "grid-column:1 / -1", "row-span-full": "grid-row:1 / -1",
  "aspect-auto": "aspect-ratio:auto", "aspect-square": "aspect-ratio:1 / 1",
  "aspect-video": "aspect-ratio:16 / 9",
  "columns-auto": "columns:auto",
  "break-after-auto": "break-after:auto", "break-after-page": "break-after:page",
  "break-before-auto": "break-before:auto", "break-before-page": "break-before:page",
  "break-inside-auto": "break-inside:auto", "break-inside-avoid": "break-inside:avoid",
  "forced-color-adjust-auto": "forced-color-adjust:auto",
  "forced-color-adjust-none": "forced-color-adjust:none",
  "origin-center": "transform-origin:center", "origin-top": "transform-origin:top",
  "origin-bottom": "transform-origin:bottom", "origin-left": "transform-origin:left",
  "origin-right": "transform-origin:right", "origin-top-left": "transform-origin:top left",
  "origin-top-right": "transform-origin:top right", "origin-bottom-left": "transform-origin:bottom left",
  "origin-bottom-right": "transform-origin:bottom right",
  transform: "transform:translate(var(--vayu-tx,0),var(--vayu-ty,0)) rotate(var(--vayu-rotate,0)) skewX(var(--vayu-skew-x,0)) skewY(var(--vayu-skew-y,0)) scaleX(var(--vayu-scale-x,1)) scaleY(var(--vayu-scale-y,1))",
  "transform-none": "transform:none",
  "transform-gpu": "transform:translate3d(var(--vayu-tx,0),var(--vayu-ty,0),0) rotate(var(--vayu-rotate,0)) scaleX(var(--vayu-scale-x,1)) scaleY(var(--vayu-scale-y,1))",
  transition: "transition-property:color,background-color,border-color,text-decoration-color,fill,stroke,opacity,box-shadow,transform,filter,backdrop-filter;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:150ms",
  "transition-none": "transition-property:none",
  "transition-all": "transition-property:all;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:150ms",
  "transition-colors": "transition-property:color,background-color,border-color,text-decoration-color,fill,stroke;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:150ms",
  "transition-opacity": "transition-property:opacity;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:150ms",
  "transition-shadow": "transition-property:box-shadow;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:150ms",
  "transition-transform": "transition-property:transform;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:150ms",
  "ease-linear": "transition-timing-function:linear", "ease-in": "transition-timing-function:cubic-bezier(.4,0,1,1)",
  "ease-out": "transition-timing-function:cubic-bezier(0,0,.2,1)",
  "ease-in-out": "transition-timing-function:cubic-bezier(.4,0,.2,1)",
  "animate-none": "animation:none",
  "animate-spin": "animation:vayu-spin 1s linear infinite",
  "animate-ping": "animation:vayu-ping 1s cubic-bezier(0,0,.2,1) infinite",
  "animate-pulse": "animation:vayu-pulse 2s cubic-bezier(.4,0,.6,1) infinite",
  "animate-bounce": "animation:vayu-bounce 1s infinite",
  "backdrop-blur": "backdrop-filter:blur(8px)", "backdrop-blur-sm": "backdrop-filter:blur(4px)",
  "backdrop-blur-md": "backdrop-filter:blur(12px)", "backdrop-blur-lg": "backdrop-filter:blur(16px)",
  "backdrop-blur-xl": "backdrop-filter:blur(24px)", "backdrop-blur-none": "backdrop-filter:none",
  blur: "filter:blur(8px)", "blur-sm": "filter:blur(4px)", "blur-md": "filter:blur(12px)",
  "blur-lg": "filter:blur(16px)", "blur-xl": "filter:blur(24px)", "blur-none": "filter:none",
  grayscale: "filter:grayscale(100%)", "grayscale-0": "filter:grayscale(0)",
  invert: "filter:invert(100%)", "invert-0": "filter:invert(0)",
  sepia: "filter:sepia(100%)", "sepia-0": "filter:sepia(0)",
  "drop-shadow": "filter:drop-shadow(0 1px 2px rgb(0 0 0 / .1)) drop-shadow(0 1px 1px rgb(0 0 0 / .06))",
  "drop-shadow-md": "filter:drop-shadow(0 4px 3px rgb(0 0 0 / .07)) drop-shadow(0 2px 2px rgb(0 0 0 / .06))",
  "drop-shadow-lg": "filter:drop-shadow(0 10px 8px rgb(0 0 0 / .04)) drop-shadow(0 4px 3px rgb(0 0 0 / .1))",
  "drop-shadow-none": "filter:drop-shadow(0 0 #0000)",
  "font-sans": "font-family:ui-sans-serif,system-ui,sans-serif",
  "font-serif": "font-family:ui-serif,Georgia,Cambria,serif",
  "font-mono": "font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace",
  "font-thin": "font-weight:100", "font-extralight": "font-weight:200",
  "font-light": "font-weight:300", "font-normal": "font-weight:400",
  "font-medium": "font-weight:500", "font-semibold": "font-weight:600",
  "font-bold": "font-weight:700", "font-extrabold": "font-weight:800",
  "font-black": "font-weight:900",
  "tracking-tighter": "letter-spacing:-0.05em", "tracking-tight": "letter-spacing:-0.025em",
  "tracking-normal": "letter-spacing:0em", "tracking-wide": "letter-spacing:0.025em",
  "tracking-wider": "letter-spacing:0.05em", "tracking-widest": "letter-spacing:0.1em",
  "leading-none": "line-height:1", "leading-tight": "line-height:1.25",
  "leading-snug": "line-height:1.375", "leading-normal": "line-height:1.5",
  "leading-relaxed": "line-height:1.625", "leading-loose": "line-height:2",
  "bg-gradient-to-t": "background-image:linear-gradient(to top,var(--vayu-from,transparent),var(--vayu-via,var(--vayu-from,transparent)),var(--vayu-to,transparent))",
  "bg-gradient-to-tr": "background-image:linear-gradient(to top right,var(--vayu-from,transparent),var(--vayu-via,var(--vayu-from,transparent)),var(--vayu-to,transparent))",
  "bg-gradient-to-r": "background-image:linear-gradient(to right,var(--vayu-from,transparent),var(--vayu-via,var(--vayu-from,transparent)),var(--vayu-to,transparent))",
  "bg-gradient-to-br": "background-image:linear-gradient(to bottom right,var(--vayu-from,transparent),var(--vayu-via,var(--vayu-from,transparent)),var(--vayu-to,transparent))",
  "bg-gradient-to-b": "background-image:linear-gradient(to bottom,var(--vayu-from,transparent),var(--vayu-via,var(--vayu-from,transparent)),var(--vayu-to,transparent))",
  "bg-gradient-to-bl": "background-image:linear-gradient(to bottom left,var(--vayu-from,transparent),var(--vayu-via,var(--vayu-from,transparent)),var(--vayu-to,transparent))",
  "bg-gradient-to-l": "background-image:linear-gradient(to left,var(--vayu-from,transparent),var(--vayu-via,var(--vayu-from,transparent)),var(--vayu-to,transparent))",
  "bg-gradient-to-tl": "background-image:linear-gradient(to top left,var(--vayu-from,transparent),var(--vayu-via,var(--vayu-from,transparent)),var(--vayu-to,transparent))",
  "fill-none": "fill:none", "stroke-none": "stroke:none",
  "text-transparent": "color:transparent", "bg-transparent": "background-color:transparent",
  "border-transparent": "border-color:transparent", "text-white": "color:#fff",
  "text-black": "color:#000", "bg-white": "background-color:#fff", "bg-black": "background-color:#000",
  "border-white": "border-color:#fff", "border-black": "border-color:#000",
  "text-current": "color:currentColor", "bg-current": "background-color:currentColor",
  "border-current": "border-color:currentColor",
  "ring-inset": "--vayu-ring-inset:inset",
  container: "width:100%",
};

const KEYFRAMES = `@keyframes vayu-spin{to{transform:rotate(360deg)}}
@keyframes vayu-ping{75%,100%{transform:scale(2);opacity:0}}
@keyframes vayu-pulse{50%{opacity:.5}}
@keyframes vayu-bounce{0%,100%{transform:translateY(-25%);animation-timing-function:cubic-bezier(.8,0,1,1)}50%{transform:none;animation-timing-function:cubic-bezier(0,0,.2,1)}}
`;

function escapeClass(cls: string): string {
  return cls.replace(/[^a-zA-Z0-9_-]/g, (c) => "\\" + c);
}

function resolveColor(name: string, theme?: CssTheme): string | null {
  if (name === "white") return "#fff";
  if (name === "black") return "#000";
  if (name === "transparent") return "transparent";
  if (name === "current") return "currentColor";
  if (name === "inherit") return "inherit";
  const custom = theme?.colors?.[name];
  if (typeof custom === "string") return custom;
  const m = name.match(/^(.+)-(\d+)$/);
  if (m) {
    const customShade = (theme?.colors?.[m[1]] as any)?.[m[2]];
    if (customShade) return customShade;
    return PALETTE[m[1]]?.[m[2]] || null;
  }
  return null;
}

function withOpacity(color: string, opacity: string | undefined): string {
  if (!opacity) return color;
  const pct = opacity.startsWith("[") ? opacity.slice(1, -1) : `${opacity}%`;
  return `color-mix(in srgb, ${color} ${pct}, transparent)`;
}

function spacingValue(key: string, theme?: CssTheme): string | null {
  if (key.startsWith("[")) return key.slice(1, -1).replace(/_/g, " ");
  return theme?.spacing?.[key] || SPACING[key] || null;
}

function fraction(key: string): string | null {
  const m = key.match(/^(\d+)\/(\d+)$/);
  if (!m) return null;
  return `${(Number(m[1]) / Number(m[2])) * 100}%`;
}

const SPACING_PROPS: Record<string, string[]> = {
  p: ["padding"], px: ["padding-left", "padding-right"], py: ["padding-top", "padding-bottom"],
  pt: ["padding-top"], pr: ["padding-right"], pb: ["padding-bottom"], pl: ["padding-left"],
  ps: ["padding-inline-start"], pe: ["padding-inline-end"],
  m: ["margin"], mx: ["margin-left", "margin-right"], my: ["margin-top", "margin-bottom"],
  mt: ["margin-top"], mr: ["margin-right"], mb: ["margin-bottom"], ml: ["margin-left"],
  ms: ["margin-inline-start"], me: ["margin-inline-end"],
  gap: ["gap"], "gap-x": ["column-gap"], "gap-y": ["row-gap"],
  inset: ["inset"], "inset-x": ["left", "right"], "inset-y": ["top", "bottom"],
  top: ["top"], right: ["right"], bottom: ["bottom"], left: ["left"],
  indent: ["text-indent"],
  "scroll-m": ["scroll-margin"], "scroll-mx": ["scroll-margin-left", "scroll-margin-right"],
  "scroll-my": ["scroll-margin-top", "scroll-margin-bottom"],
  "scroll-mt": ["scroll-margin-top"], "scroll-mr": ["scroll-margin-right"],
  "scroll-mb": ["scroll-margin-bottom"], "scroll-ml": ["scroll-margin-left"],
  "scroll-p": ["scroll-padding"], "scroll-px": ["scroll-padding-left", "scroll-padding-right"],
  "scroll-py": ["scroll-padding-top", "scroll-padding-bottom"],
  "scroll-pt": ["scroll-padding-top"], "scroll-pr": ["scroll-padding-right"],
  "scroll-pb": ["scroll-padding-bottom"], "scroll-pl": ["scroll-padding-left"],
};

const COLOR_PROPS: Record<string, string> = {
  bg: "background-color", text: "color", border: "border-color",
  "border-t": "border-top-color", "border-r": "border-right-color",
  "border-b": "border-bottom-color", "border-l": "border-left-color",
  "border-x": "border-left-color;border-right-color",
  "border-y": "border-top-color;border-bottom-color",
  outline: "outline-color", decoration: "text-decoration-color",
  accent: "accent-color", caret: "caret-color", fill: "fill", stroke: "stroke",
  divide: "border-color", placeholder: "color",
};

function utilityDeclarations(base: string, theme?: CssTheme, custom?: Record<string, string | string[]>): string | null {
  if (custom?.[base]) {
    const v = custom[base];
    return Array.isArray(v) ? v.map((c) => utilityDeclarations(c, theme, custom)).filter(Boolean).join(";") : v;
  }
  if (STATIC[base]) return STATIC[base];
  // arbitrary property [prop:value]
  if (base.startsWith("[") && base.endsWith("]") && base.includes(":")) {
    return base.slice(1, -1).replace(/_/g, " ");
  }
  let negative = false;
  let name = base;
  if (name.startsWith("-")) { negative = true; name = name.slice(1); }
  const neg = (v: string) => (negative && v !== "0px" && !v.startsWith("-") ? `-${v}` : v);

  // spacing utilities
  for (const prefix of Object.keys(SPACING_PROPS).sort((a, b) => b.length - a.length)) {
    if (name.startsWith(prefix + "-")) {
      const key = name.slice(prefix.length + 1);
      let value = spacingValue(key, theme) || fraction(key);
      if (key === "auto" && prefix.startsWith("m")) value = "auto";
      if (key === "full" && (prefix.startsWith("inset") || ["top", "right", "bottom", "left"].includes(prefix))) value = "100%";
      if (!value) return null;
      return SPACING_PROPS[prefix].map((p) => `${p}:${neg(value!)}`).join(";");
    }
  }
  // space-x / space-y / divide-x / divide-y (child combinators handled by caller suffix)
  let m = name.match(/^divide-([xy])(?:-(\d+|\[.+\]))?$/);
  if (m) {
    const w = m[2] ? (m[2].startsWith("[") ? m[2].slice(1, -1) : `${m[2]}px`) : "1px";
    return m[1] === "x" ? `border-left-width:${w};border-right-width:0` : `border-top-width:${w};border-bottom-width:0`;
  }
  m = name.match(/^(space|divide)-([xy])-(.+)$/);
  if (m) {
    const value = m[3] === "reverse" ? null : spacingValue(m[3], theme);
    if (m[3] === "reverse") return `--vayu-${m[1]}-${m[2]}-reverse:1`;
    if (!value) return null;
    if (m[1] === "space") {
      return m[2] === "x"
        ? `margin-right:calc(${value} * var(--vayu-space-x-reverse,0));margin-left:calc(${value} * calc(1 - var(--vayu-space-x-reverse,0)))`
        : `margin-bottom:calc(${value} * var(--vayu-space-y-reverse,0));margin-top:calc(${value} * calc(1 - var(--vayu-space-y-reverse,0)))`;
    }
    return m[2] === "x" ? `border-left-width:${value};border-right-width:0` : `border-top-width:${value};border-bottom-width:0`;
  }
  // sizing
  m = name.match(/^(w|h|min-w|max-w|min-h|max-h|size|basis)-(.+)$/);
  if (m) {
    const prop: Record<string, string> = {
      w: "width", h: "height", "min-w": "min-width", "max-w": "max-width",
      "min-h": "min-height", "max-h": "max-height", basis: "flex-basis",
    };
    const key = m[2];
    const keywords: Record<string, string> = {
      full: "100%", screen: m[1].includes("h") ? "100vh" : "100vw", auto: "auto",
      min: "min-content", max: "max-content", fit: "fit-content", none: "none",
      svw: "100svw", svh: "100svh", dvw: "100dvw", dvh: "100dvh", lvw: "100lvw", lvh: "100lvh",
      xs: "20rem", sm: "24rem", md: "28rem", lg: "32rem", xl: "36rem", "2xl": "42rem",
      "3xl": "48rem", "4xl": "56rem", "5xl": "64rem", "6xl": "72rem", "7xl": "80rem",
      prose: "65ch",
    };
    const value = spacingValue(key, theme) || fraction(key) || keywords[key];
    if (!value) return null;
    if (m[1] === "size") return `width:${value};height:${value}`;
    return `${prop[m[1]]}:${value}`;
  }
  // typography size
  m = name.match(/^text-(.+)$/);
  if (m && FONT_SIZES[m[1]]) return `font-size:${FONT_SIZES[m[1]][0]};line-height:${FONT_SIZES[m[1]][1]}`;
  if (m && m[1].startsWith("[")) {
    const value = m[1].slice(1, -1).replace(/_/g, " ");
    if (value.startsWith("color:")) return `color:${value.slice(6)}`;
    if (value.startsWith("length:")) return `font-size:${value.slice(7)}`;
    if (/^(#|rgb\(|hsl\(|oklch\(|var\(--)/.test(value)) return `color:${value}`;
    return `font-size:${value}`;
  }
  m = name.match(/^leading-(.+)$/);
  if (m) {
    const v = spacingValue(m[1], theme) || (/^\d+$/.test(m[1]) ? String(Number(m[1]) * 0.25) + "rem" : null);
    if (v) return `line-height:${v}`;
  }
  m = name.match(/^font-(.+)$/);
  if (m && theme?.fontFamily?.[m[1]]) return `font-family:${theme.fontFamily[m[1]]}`;
  if (m && /^\d+$/.test(m[1])) return `font-weight:${m[1]}`;
  // border width
  m = name.match(/^border(?:-([xytrbl]))?-\[(.+)\]$/);
  if (m && /^(#|rgb\(|hsl\(|oklch\(|var\(--|color:)/.test(m[2])) {
    const value = m[2].replace(/^color:/, "").replace(/_/g, " ");
    const properties: Record<string, string[]> = {
      x: ["border-left-color", "border-right-color"], y: ["border-top-color", "border-bottom-color"],
      t: ["border-top-color"], r: ["border-right-color"], b: ["border-bottom-color"], l: ["border-left-color"],
    };
    return (m[1] ? properties[m[1]] : ["border-color"]).map((property) => `${property}:${value}`).join(";");
  }
  m = name.match(/^border(?:-([xytrbl]))?(?:-(\d+|\[.+\]))?$/);
  if (m) {
    const width = m[2] ? (m[2].startsWith("[") ? m[2].slice(1, -1) : `${m[2]}px`) : "1px";
    const sides: Record<string, string[]> = {
      x: ["border-left-width", "border-right-width"], y: ["border-top-width", "border-bottom-width"],
      t: ["border-top-width"], r: ["border-right-width"], b: ["border-bottom-width"], l: ["border-left-width"],
    };
    const props = m[1] ? sides[m[1]] : ["border-width"];
    return props.map((p) => `${p}:${width}`).join(";");
  }
  // radius
  m = name.match(/^rounded(?:-([a-z]{1,2}))?(?:-(.+))?$/);
  if (m) {
    const key = m[2] ?? (m[1] && RADII[m[1]] !== undefined && !["t", "r", "b", "l", "tl", "tr", "br", "bl", "s", "e", "ss", "se", "es", "ee"].includes(m[1]) ? m[1] : "");
    const side = m[2] ? m[1] : (["t", "r", "b", "l", "tl", "tr", "br", "bl"].includes(m[1] || "") ? m[1] : undefined);
    const value = key.startsWith("[") ? key.slice(1, -1) : (theme?.borderRadius?.[key] ?? RADII[key]);
    if (value === undefined) return null;
    const corners: Record<string, string[]> = {
      t: ["border-top-left-radius", "border-top-right-radius"],
      r: ["border-top-right-radius", "border-bottom-right-radius"],
      b: ["border-bottom-right-radius", "border-bottom-left-radius"],
      l: ["border-top-left-radius", "border-bottom-left-radius"],
      tl: ["border-top-left-radius"], tr: ["border-top-right-radius"],
      br: ["border-bottom-right-radius"], bl: ["border-bottom-left-radius"],
    };
    const props = side ? corners[side] : ["border-radius"];
    return props.map((p) => `${p}:${value}`).join(";");
  }
  // shadow
  m = name.match(/^shadow(?:-(.+))?$/);
  if (m) {
    const key = m[1] ?? "";
    const value = key.startsWith("[") ? key.slice(1, -1).replace(/_/g, " ") : (theme?.boxShadow?.[key] ?? SHADOWS[key]);
    if (value !== undefined) return `box-shadow:${value}`;
  }
  // ring
  m = name.match(/^ring(?:-(\d+|\[.+\]))?$/);
  if (m) {
    const width = m[1] ? (m[1].startsWith("[") ? m[1].slice(1, -1) : `${m[1]}px`) : "3px";
    return `box-shadow:var(--vayu-ring-inset,) 0 0 0 ${width} var(--vayu-ring-color,rgb(59 130 246 / 0.5))`;
  }
  // grid
  m = name.match(/^grid-cols-(.+)$/);
  if (m) {
    if (m[1] === "none") return "grid-template-columns:none";
    if (m[1] === "subgrid") return "grid-template-columns:subgrid";
    if (m[1].startsWith("[")) return `grid-template-columns:${m[1].slice(1, -1).replace(/_/g, " ")}`;
    if (/^\d+$/.test(m[1])) return `grid-template-columns:repeat(${m[1]},minmax(0,1fr))`;
  }
  m = name.match(/^grid-rows-(.+)$/);
  if (m) {
    if (m[1] === "none") return "grid-template-rows:none";
    if (m[1].startsWith("[")) return `grid-template-rows:${m[1].slice(1, -1).replace(/_/g, " ")}`;
    if (/^\d+$/.test(m[1])) return `grid-template-rows:repeat(${m[1]},minmax(0,1fr))`;
  }
  m = name.match(/^(col|row)-span-(.+)$/);
  if (m && /^\d+$/.test(m[2])) return `${m[1] === "col" ? "grid-column" : "grid-row"}:span ${m[2]} / span ${m[2]}`;
  m = name.match(/^(col|row)-(start|end)-(.+)$/);
  if (m) {
    const v = m[3] === "auto" ? "auto" : m[3];
    return `${m[1] === "col" ? "grid-column" : "grid-row"}-${m[2]}:${v}`;
  }
  m = name.match(/^order-(\d+)$/);
  if (m) return `order:${negative ? "-" : ""}${m[1]}`;
  m = name.match(/^z-(.+)$/);
  if (m) return `z-index:${m[1].startsWith("[") ? m[1].slice(1, -1) : (negative ? "-" : "") + m[1]}`;
  m = name.match(/^opacity-(\d+)$/);
  if (m) return `opacity:${Number(m[1]) / 100}`;
  m = name.match(/^columns-(\d+)$/);
  if (m) return `columns:${m[1]}`;
  // transforms
  m = name.match(/^translate-([xy])-(.+)$/);
  if (m) {
    const v = spacingValue(m[2], theme) || fraction(m[2]);
    if (v) return `--vayu-t${m[1]}:${neg(v)};transform:translate(var(--vayu-tx,0),var(--vayu-ty,0)) rotate(var(--vayu-rotate,0)) scaleX(var(--vayu-scale-x,1)) scaleY(var(--vayu-scale-y,1))`;
  }
  m = name.match(/^rotate-(.+)$/);
  if (m) return `--vayu-rotate:${neg(m[1].startsWith("[") ? m[1].slice(1, -1) : m[1] + "deg")};transform:translate(var(--vayu-tx,0),var(--vayu-ty,0)) rotate(var(--vayu-rotate,0)) scaleX(var(--vayu-scale-x,1)) scaleY(var(--vayu-scale-y,1))`;
  m = name.match(/^scale(?:-([xy]))?-(\d+)$/);
  if (m) {
    const v = Number(m[2]) / 100;
    const vars = m[1] ? `--vayu-scale-${m[1]}:${v}` : `--vayu-scale-x:${v};--vayu-scale-y:${v}`;
    return `${vars};transform:translate(var(--vayu-tx,0),var(--vayu-ty,0)) rotate(var(--vayu-rotate,0)) scaleX(var(--vayu-scale-x,1)) scaleY(var(--vayu-scale-y,1))`;
  }
  m = name.match(/^skew-([xy])-(.+)$/);
  if (m) return `--vayu-skew-${m[1]}:${neg(m[2] + "deg")};transform:translate(var(--vayu-tx,0),var(--vayu-ty,0)) rotate(var(--vayu-rotate,0)) skewX(var(--vayu-skew-x,0)) skewY(var(--vayu-skew-y,0)) scaleX(var(--vayu-scale-x,1)) scaleY(var(--vayu-scale-y,1))`;
  // transition duration/delay
  m = name.match(/^duration-(.+)$/);
  if (m) return `transition-duration:${m[1].startsWith("[") ? m[1].slice(1, -1) : m[1] + "ms"}`;
  m = name.match(/^delay-(.+)$/);
  if (m) return `transition-delay:${m[1].startsWith("[") ? m[1].slice(1, -1) : m[1] + "ms"}`;
  // outline width/offset
  m = name.match(/^outline-(\d+)$/);
  if (m) return `outline-width:${m[1]}px`;
  m = name.match(/^outline-offset-(\d+)$/);
  if (m) return `outline-offset:${negative ? "-" : ""}${m[1]}px`;
  // line clamp
  m = name.match(/^line-clamp-(\d+|none)$/);
  if (m) return m[1] === "none"
    ? "overflow:visible;display:block;-webkit-box-orient:horizontal;-webkit-line-clamp:none"
    : `overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:${m[1]}`;
  // aspect arbitrary
  m = name.match(/^aspect-\[(.+)\]$/);
  if (m) return `aspect-ratio:${m[1].replace(/_/g, " ")}`;
  // content
  m = name.match(/^content-(.+)$/);
  if (m) {
    if (m[1] === "none") return "content:none";
    if (m[1].startsWith("[")) return `content:${m[1].slice(1, -1).replace(/_/g, " ")}`;
  }
  // gradient stops
  m = name.match(/^(from|via|to)-(.+)$/);
  if (m) {
    const [colorName, opacity] = splitOpacity(m[2]);
    const color = colorName.startsWith("[") ? colorName.slice(1, -1) : resolveColor(colorName, theme);
    if (color) return `--vayu-${m[1]}:${withOpacity(color, opacity)}`;
    if (/^\d+%$/.test(m[2])) return `--vayu-${m[1]}-position:${m[2]}`;
  }
  // colors (longest prefix first)
  for (const prefix of Object.keys(COLOR_PROPS).sort((a, b) => b.length - a.length)) {
    if (name.startsWith(prefix + "-")) {
      const rest = name.slice(prefix.length + 1);
      const [colorName, opacity] = splitOpacity(rest);
      const color = colorName.startsWith("[") ? colorName.slice(1, -1).replace(/_/g, " ") : resolveColor(colorName, theme);
      if (!color) return null;
      const value = withOpacity(color, opacity);
      if (prefix === "ring") return `--vayu-ring-color:${value}`;
      return COLOR_PROPS[prefix].split(";").map((p) => `${p}:${value}`).join(";");
    }
  }
  m = name.match(/^ring-(.+)$/);
  if (m) {
    const [colorName, opacity] = splitOpacity(m[1]);
    const color = resolveColor(colorName, theme);
    if (color) return `--vayu-ring-color:${withOpacity(color, opacity)}`;
  }
  return null;
}

function splitOpacity(rest: string): [string, string | undefined] {
  // color/50 or color/[0.5]; fractions for sizing are handled before colors
  const idx = rest.lastIndexOf("/");
  if (idx > 0 && /^(\d+|\[.+\])$/.test(rest.slice(idx + 1))) {
    return [rest.slice(0, idx), rest.slice(idx + 1)];
  }
  return [rest, undefined];
}

const PSEUDO: Record<string, string> = {
  hover: ":hover", focus: ":focus", active: ":active", visited: ":visited",
  disabled: ":disabled", enabled: ":enabled", checked: ":checked",
  required: ":required", invalid: ":invalid", valid: ":valid",
  "focus-within": ":focus-within", "focus-visible": ":focus-visible",
  first: ":first-child", last: ":last-child", only: ":only-child",
  odd: ":nth-child(odd)", even: ":nth-child(even)",
  "first-of-type": ":first-of-type", "last-of-type": ":last-of-type",
  "only-of-type": ":only-of-type", "placeholder-shown": ":placeholder-shown",
  "read-only": ":read-only", "read-write": ":read-write", optional: ":optional",
  autofill: ":autofill", default: ":default", indeterminate: ":indeterminate",
  empty: ":empty", target: ":target", open: "[open]",
  placeholder: "::placeholder", before: "::before", after: "::after",
  "first-letter": "::first-letter", "first-line": "::first-line",
  marker: "::marker", selection: "::selection", file: "::file-selector-button",
  backdrop: "::backdrop",
};

function splitVariants(cls: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of cls) {
    if (ch === "[") depth++;
    if (ch === "]") depth--;
    if (ch === ":" && depth === 0) { parts.push(current); current = ""; }
    else current += ch;
  }
  parts.push(current);
  return parts;
}

function ruleFor(cls: string, options?: GenerateCssOptions): string | null {
  const parts = splitVariants(cls);
  let base = parts.pop()!;
  const variants = parts;
  let important = false;
  if (base.startsWith("!")) { important = true; base = base.slice(1); }
  if (base.endsWith("!")) { important = true; base = base.slice(0, -1); }
  const declarations = utilityDeclarations(base, options?.theme, options?.utilities);
  if (!declarations) return null;
  const body = important
    ? declarations.split(";").map((d) => d + " !important").join(";")
    : declarations;
  let selector = "." + escapeClass(cls);
  // space/divide child combinator
  if (/^(space|divide)-[xy](-|$)/.test(base.replace(/^-/, ""))) {
    selector += " > :not([hidden]) ~ :not([hidden])";
  }
  if (base.startsWith("placeholder-")) selector += "::placeholder";
  const media: string[] = [];
  for (const variant of variants) {
    if (PSEUDO[variant]) selector += PSEUDO[variant];
    else if (variant === "dark") selector = `.dark ${selector}`;
    else if (variant === "light") selector = `:not(.dark) ${selector}`;
    else if (variant === "portrait" || variant === "landscape") media.push(`@media (orientation:${variant})`);
    else if (variant === "contrast-more") media.push("@media (prefers-contrast:more)");
    else if (variant === "contrast-less") media.push("@media (prefers-contrast:less)");
    else if (variant.startsWith("aria-")) {
      const [attribute, value = "true"] = variant.slice(5).split("-");
      selector += `[aria-${attribute}="${value}"]`;
    } else if (variant.startsWith("data-[") && variant.endsWith("]")) {
      const [attribute, value] = variant.slice(6, -1).split("=");
      selector += value === undefined ? `[data-${attribute}]` : `[data-${attribute}="${value.replace(/^['"]|['"]$/g, "")}"]`;
    } else if (variant.startsWith("supports-[") && variant.endsWith("]")) {
      media.push(`@supports (${variant.slice(10, -1).replace(/_/g, " ")})`);
    } else if (variant.startsWith("min-[") && variant.endsWith("]")) {
      media.push(`@media (min-width:${variant.slice(5, -1)})`);
    } else if (variant.startsWith("max-[") && variant.endsWith("]")) {
      media.push(`@media (max-width:${variant.slice(5, -1)})`);
    }
    else if (variant.startsWith("group-") && PSEUDO[variant.slice(6)]) {
      selector = `.group${PSEUDO[variant.slice(6)]} ${selector}`;
    } else if (variant.startsWith("peer-") && PSEUDO[variant.slice(5)]) {
      selector = `.peer${PSEUDO[variant.slice(5)]} ~ ${selector}`;
    } else if (/^(group|peer)-\[.+\]$/.test(variant)) {
      const [kind, arbitrary] = variant.split("-[");
      const state = arbitrary.slice(0, -1).replace(/_/g, " ");
      selector = kind === "group" ? `.group${state} ${selector}` : `.peer${state} ~ ${selector}`;
    } else if ((options?.theme?.breakpoints?.[variant] || BREAKPOINTS[variant])) {
      media.push(`@media (min-width:${options?.theme?.breakpoints?.[variant] || BREAKPOINTS[variant]})`);
    } else if (variant.startsWith("max-") && (options?.theme?.breakpoints?.[variant.slice(4)] || BREAKPOINTS[variant.slice(4)])) {
      const breakpoint = options?.theme?.breakpoints?.[variant.slice(4)] || BREAKPOINTS[variant.slice(4)];
      const numeric = breakpoint.match(/^([\d.]+)(px|rem|em)$/);
      const maximum = numeric
        ? `${Math.max(0, Number(numeric[1]) - (numeric[2] === "px" ? 1 : 0.01))}${numeric[2]}`
        : breakpoint;
      media.push(`@media (max-width:${maximum})`);
    } else if (variant === "motion-safe") media.push("@media (prefers-reduced-motion:no-preference)");
    else if (variant === "motion-reduce") media.push("@media (prefers-reduced-motion:reduce)");
    else if (variant === "print") media.push("@media print");
    else if (variant.startsWith("[") && variant.endsWith("]")) {
      // arbitrary variant [&>*]:...
      const template = variant.slice(1, -1).replace(/_/g, " ");
      selector = template.includes("&") ? template.replace(/&/g, selector) : `${template} ${selector}`;
    } else return null;
  }
  let rule = `${selector}{${body}}`;
  for (let i = media.length - 1; i >= 0; i--) rule = `${media[i]}{${rule}}`;
  return rule;
}

/** Extract candidate utility class names from source code (TSX/HTML/strings). */
export function extractClasses(source: string): string[] {
  const found = new Set<string>();
  // Keep CSS selector syntax, equals signs, and nested arbitrary values intact
  // (`data-[state=open]:block`, `[&>*]:flex`, `min-[900px]:grid`).
  const token = /[A-Za-z0-9_\-:\/\.\[\]#%(),!@&><=*+~|]+/g;
  for (const match of source.matchAll(token)) {
    const candidate = match[0];
    if (candidate.length > 1 && /[a-z]/.test(candidate)) found.add(candidate);
  }
  return [...found];
}

/**
 * Generate CSS for the given class names (or source code string).
 * Only utilities that resolve are emitted; unknown classes are ignored,
 * exactly like Tailwind's content scanning.
 */
export function generateCss(input: string | string[], options: GenerateCssOptions = {}): string {
  const classes = typeof input === "string" ? extractClasses(input) : input;
  const rules: string[] = [];
  let needsKeyframes = false;
  for (const cls of [...new Set([...classes, ...(options.safelist || [])])].sort()) {
    const rule = ruleFor(cls, options);
    if (rule) {
      rules.push(rule);
      if (cls.includes("animate-")) needsKeyframes = true;
    }
  }
  const parts: string[] = [];
  if (options.preflight !== false) parts.push(preflightCss);
  if (needsKeyframes) parts.push(KEYFRAMES);
  parts.push(...rules);
  return parts.join("\n");
}

/** Expand `@apply px-4 py-2;` inside a CSS string into declarations. */
export function expandApply(css: string, options: GenerateCssOptions = {}): string {
  return css.replace(/@apply\s+([^;]+);/g, (_all, list: string) => {
    return list.trim().split(/\s+/)
      .map((cls) => {
        const parts = splitVariants(cls);
        const base = parts.pop()!;
        return utilityDeclarations(base, options.theme, options.utilities) || "";
      })
      .filter(Boolean)
      .join(";") + ";";
  });
}

/** Join class names conditionally: cx("px-4", active && "bg-blue-600", { hidden: !open }) */
export function cx(...parts: any[]): string {
  const out: string[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (typeof part === "string") out.push(part);
    else if (Array.isArray(part)) out.push(cx(...part));
    else if (typeof part === "object") {
      for (const [key, value] of Object.entries(part)) if (value) out.push(key);
    }
  }
  return out.join(" ");
}
/** shadcn-style: join class values, then resolve conflicts so later classes win. */
export const cn = (...parts: any[]): string => mergeClasses(cx(...parts));
export const classNames = cx;

/** Inject generated CSS into the document (browser runtime helper). */
export function injectCss(css: string, id = "vayu-utilities"): HTMLStyleElement | null {
  if (typeof document === "undefined") return null;
  let el = document.getElementById(id) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement("style");
    el.id = id;
    document.head.appendChild(el);
  }
  el.textContent = css;
  return el;
}

/** Runtime: scan the live DOM for classes and inject their CSS. Handy for prototypes. */
export function useUtilities(options: GenerateCssOptions = {}): string {
  if (typeof document === "undefined") return "";
  const classes = new Set<string>();
  document.querySelectorAll("[class]").forEach((el) => {
    el.classList.forEach((c) => classes.add(c));
  });
  const css = generateCss([...classes], options);
  injectCss(css);
  return css;
}

/** Keep runtime utility CSS in sync as elements and class attributes change. */
export function observeUtilities(
  root: ParentNode = typeof document === "undefined" ? ({} as ParentNode) : document,
  options: GenerateCssOptions = {},
): () => void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return () => {};
  const scan = () => {
    const classes = new Set<string>();
    if (root instanceof Element && root.hasAttribute("class")) {
      root.classList.forEach((name) => classes.add(name));
    }
    root.querySelectorAll("[class]").forEach((el) => el.classList.forEach((name) => classes.add(name)));
    injectCss(generateCss([...classes], options));
  };
  let pending = false;
  const observer = new MutationObserver(() => {
    if (pending) return;
    pending = true;
    Promise.resolve().then(() => { pending = false; scan(); });
  });
  observer.observe(root as Node, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  scan();
  return () => observer.disconnect();
}
