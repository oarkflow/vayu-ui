import { test } from "node:test";
import assert from "node:assert/strict";
import { h } from "../dist/index.js";
import { mergeClasses, variants, slotVariants, Button, Tabs, TabsList, Tab, DialogContent, Dialog, configureUI, resetUI } from "../dist/components.js";
import { cn, generateCss } from "../dist/index.js";
import { setup, $, $$, render } from "./helpers/ui.js";

const m = mergeClasses;

test("mergeClasses: later class wins within the same property group", () => {
  assert.equal(m("px-4 px-8"), "px-8");
  assert.equal(m("bg-blue-600 text-white bg-red-500"), "text-white bg-red-500");
  assert.equal(m("text-sm text-lg"), "text-lg", "font-size");
  assert.equal(m("text-white text-slate-900"), "text-slate-900", "text color");
  assert.equal(m("text-sm text-red-500"), "text-sm text-red-500", "size and color are different groups");
  assert.equal(m("text-left text-center"), "text-center");
  assert.equal(m("font-bold font-light"), "font-light");
  assert.equal(m("font-bold font-mono"), "font-bold font-mono", "weight vs family");
  assert.equal(m("block flex"), "flex");
  assert.equal(m("hidden md:block block"), "md:block block");
  assert.equal(m("rounded-md rounded-full"), "rounded-full");
  assert.equal(m("shadow-md shadow-lg"), "shadow-lg");
  assert.equal(m("shadow-md shadow-red-500"), "shadow-md shadow-red-500");
  assert.equal(m("w-4 w-full h-4 h-8"), "w-full h-8");
  assert.equal(m("opacity-50 opacity-100"), "opacity-100");
  assert.equal(m("ring-1 ring-2 ring-blue-500 ring-red-500"), "ring-2 ring-red-500");
  assert.equal(m("transition transition-colors"), "transition-colors");
});

test("mergeClasses: shorthand vs sides follows tailwind-merge order rules", () => {
  assert.equal(m("px-2 p-4"), "p-4", "later p-* overrides earlier px-*");
  assert.equal(m("p-4 px-2"), "p-4 px-2", "later px-* only narrows");
  assert.equal(m("pl-2 px-4"), "px-4");
  assert.equal(m("mt-2 my-4"), "my-4");
  assert.equal(m("-mt-2 mt-4"), "mt-4", "negative margins share the group");
  assert.equal(m("rounded-t-lg rounded-lg"), "rounded-lg");
  assert.equal(m("rounded-lg rounded-t-none"), "rounded-lg rounded-t-none");
  assert.equal(m("size-4 w-8"), "size-4 w-8");
  assert.equal(m("w-8 size-4"), "size-4");
  assert.equal(m("gap-2 gap-x-4"), "gap-2 gap-x-4");
  assert.equal(m("inset-0 top-4"), "inset-0 top-4");
  assert.equal(m("top-4 inset-0"), "inset-0");
});

test("mergeClasses: borders (width / style / color / sides)", () => {
  assert.equal(m("border border-2"), "border-2");
  assert.equal(m("border border-slate-300 border-red-500"), "border border-red-500", "width kept, color replaced");
  assert.equal(m("border-t border-b"), "border-t border-b");
  assert.equal(m("border-t border"), "border");
  assert.equal(m("border-l border-x"), "border-x");
  assert.equal(m("border-solid border-dashed"), "border-dashed");
  assert.equal(m("border-b-2 border-b-4"), "border-b-4");
  assert.equal(m("border-t-slate-200 border-t-red-500"), "border-t-red-500");
  assert.equal(m("divide-y divide-slate-200 divide-y-2"), "divide-slate-200 divide-y-2");
});

test("mergeClasses: variants/modifiers are independent; arbitrary values, opacity, important", () => {
  assert.equal(m("bg-blue-600 hover:bg-blue-700 bg-red-500"), "hover:bg-blue-700 bg-red-500");
  assert.equal(m("bg-blue-600 hover:bg-blue-700 hover:bg-red-600"), "bg-blue-600 hover:bg-red-600");
  assert.equal(m("md:px-2 px-4 md:px-6"), "px-4 md:px-6");
  assert.equal(m("hover:focus:bg-red-500 focus:hover:bg-blue-500"), "focus:hover:bg-blue-500", "modifier order is irrelevant");
  assert.equal(m("dark:bg-slate-900 dark:bg-black"), "dark:bg-black");
  assert.equal(m("data-[state=open]:bg-blue-500 data-[state=open]:bg-red-500"), "data-[state=open]:bg-red-500");
  assert.equal(m("bg-blue-500/50 bg-red-500"), "bg-red-500", "opacity modifier");
  assert.equal(m("text-[14px] text-sm"), "text-sm", "arbitrary length is a size");
  assert.equal(m("text-[#fff] text-red-500"), "text-red-500", "arbitrary color is a color");
  assert.equal(m("text-[14px] text-[#fff]"), "text-[14px] text-[#fff]");
  assert.equal(m("bg-[url(/a.png)] bg-red-500"), "bg-[url(/a.png)] bg-red-500", "image vs color");
  assert.equal(m("!px-2 px-4"), "!px-2 px-4", "important is its own layer");
  assert.equal(m("px-2! px-4!"), "px-4!");
  assert.equal(m("[&>svg]:size-4 [&>svg]:size-6"), "[&>svg]:size-6");
  assert.equal(m("bg-primary bg-secondary"), "bg-secondary", "custom theme color tokens (shadcn style)");
  assert.equal(m("text-primary-foreground text-muted-foreground"), "text-muted-foreground");
});

test("mergeClasses: unknown classes never conflict; duplicates collapse; empty ok", () => {
  assert.equal(m("btn btn-primary my-custom"), "btn btn-primary my-custom");
  assert.equal(m("foo bar foo"), "bar foo");
  assert.equal(m(""), "");
  assert.equal(m("  a   b  "), "a b");
  assert.equal(m("group peer a"), "group peer a");
});

test("cn() is conflict-aware (shadcn semantics); variants()/slotVariants() accept className and merge", () => {
  assert.equal(cn("px-4 py-2", false && "x", ["bg-blue-600"], { "px-8": true, hidden: false }), "py-2 bg-blue-600 px-8");
  const button = variants({
    base: "px-4 py-2 bg-blue-600 rounded-md",
    variants: { size: { sm: "px-2 text-sm", lg: "px-8 text-lg" } },
    defaultVariants: { size: "sm" },
  });
  assert.equal(button(), "py-2 bg-blue-600 rounded-md px-2 text-sm", "variant overrides base");
  assert.equal(button({ size: "lg", className: "bg-red-500 rounded-full" }), "py-2 px-8 text-lg bg-red-500 rounded-full");
  assert.equal(button({ class: "px-1" }), "py-2 bg-blue-600 rounded-md text-sm px-1");
  const card = slotVariants({ slots: { root: "p-4 bg-white", title: "text-lg" }, variants: { dense: { true: { root: "p-2" } } } });
  assert.deepEqual(card({ dense: true, classes: { root: "bg-black" } }), { root: "p-2 bg-black", title: "text-lg" });
});

test("the generator now emits bare border / divide utilities", () => {
  const css = generateCss(["border", "border-b", "border-l", "divide-y", "divide-x-2"]);
  assert.match(css, /\.border\{border-width:1px\}/);
  assert.match(css, /\.border-b\{border-bottom-width:1px\}/);
  assert.match(css, /\.border-l\{border-left-width:1px\}/);
  assert.match(css, /\.divide-y > :not\(\[hidden\]\) ~ :not\(\[hidden\]\)\{border-top-width:1px;border-bottom-width:0\}/);
  assert.match(css, /\.divide-x-2 > :not\(\[hidden\]\) ~ :not\(\[hidden\]\)\{border-left-width:2px;border-right-width:0\}/);
});

// ---- components: className beats theme classes, shadcn style -----------------------
test.beforeEach(() => { setup(); resetUI(); });

test("components: className/class override theme + config classes on roots and parts", () => {
  const button = variants({ base: "px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700", variants: { size: { sm: "px-2" } } });
  configureUI({ variants: { Button: p => button(p) }, classes: { Button: { root: "shadow-md" } } });
  const { host } = render(() => [
    h(Button, { size: "sm", className: "bg-red-500 rounded-full shadow-none" }, "a"),
    h(Button, { class: "px-10", className: "text-black" }, "b"),
  ]);
  const [a, b] = $$("button", host);
  assert.equal(a.getAttribute("class"), "py-2 text-white hover:bg-blue-700 px-2 bg-red-500 rounded-full shadow-none");
  assert.equal(b.getAttribute("class"), "py-2 bg-blue-600 rounded-md hover:bg-blue-700 shadow-md px-10 text-black", "class + className both apply");
  resetUI();

  configureUI({ variants: { Tabs: () => ({ tab: "px-3 py-2 text-slate-600", list: "flex gap-1" }) } });
  const t = render(() => h(Tabs, { defaultValue: "a" }, () => [
    h(TabsList, { className: "gap-4 border-b" }, () => [h(Tab, { value: "a", className: "px-6 text-red-500" }, "A")]),
  ]));
  assert.equal($("[role=tablist]", t.host).getAttribute("class"), "flex gap-4 border-b");
  assert.equal($("[role=tab]", t.host).getAttribute("class"), "py-2 px-6 text-red-500");
});

test("components: DialogContent className overrides theme; overlayClass merges", () => {
  configureUI({ variants: { Dialog: () => ({ content: "w-full max-w-md p-6 bg-white rounded-xl", overlay: "fixed inset-0 bg-black/50" }) } });
  render(() => h(Dialog, { defaultOpen: true }, () => h(DialogContent, { className: "max-w-2xl p-0", overlayClass: "bg-slate-900/80" }, "x")));
  assert.equal($("[role=dialog]").getAttribute("class"), "w-full bg-white rounded-xl max-w-2xl p-0");
  assert.equal($("[data-slot=overlay]").getAttribute("class"), "fixed inset-0 bg-slate-900/80");
});
