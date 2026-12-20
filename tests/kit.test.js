import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { h, signal } from "../dist/index.js";
import { Button, KitProvider, Dialog, DialogContent, DialogTitle, Toaster, createToaster, resetUI } from "../dist/components.js";
import { inlinePackageCss, createApp, buildApp } from "../dist/cli.js";
import { setup, $, $$, click, render } from "./helpers/ui.js";

const KIT = fs.readFileSync(new URL("../src/kit/kit.css", import.meta.url), "utf8");
test.beforeEach(() => { setup(); resetUI(); });

test("kit.css: every component rule is zero-specificity and structurally valid", () => {
  const rules = KIT.split("\n").filter(l => l.startsWith(":where("));
  assert.ok(rules.length > 200, "has a rule for each component part: " + rules.length);
  for (const rule of rules) {
    const selector = rule.slice(0, rule.indexOf(" {"));
    const m = /^:where\((.*)\)(::(?:after|before))?$/.exec(selector);
    assert.ok(m, "single :where() wrapper: " + selector);
    assert.ok(!/::/.test(m[1]), "pseudo-elements must live outside :where(): " + selector);
    assert.ok(/^\[data-vayu-kit\]/.test(m[1]) || /^\[data-vayu-kit\]/.test(m[1].split(",")[0]), "scoped to the kit: " + selector);
    assert.equal((rule.match(/\{/g) || []).length, 1, "one declaration block: " + rule.slice(0, 80));
  }
  // Only the token blocks and keyframes sit outside :where.
  assert.ok(!/^[.#\[][^\n{]*\{/m.test(KIT.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@keyframes[^\n]*\n/g, "").replace(/^@layer[^\n]*$/gm, "").replace(/^\}\s*$/gm, "")), "no unscoped, specific selectors");
  const components = ["Button", "Toggle", "Checkbox", "ToggleSwitch", "RadioGroup", "TextField", "Progress", "Avatar", "Separator", "Accordion", "Collapsible", "Tabs",
    "Dialog", "AlertDialog", "Popover", "Tooltip", "Menu", "Select", "Toaster", "Calendar", "TimeField", "TimePicker", "DatePicker", "DateTimePicker", "DateRangePicker",
    "Slider", "Combobox", "MultiSelect"];
  for (const c of components) assert.ok(KIT.includes(`data-component="${c}"`), `kit styles ${c}`);
  for (const token of ["--vk-primary", "--vk-radius", "--vk-border", "--vk-ring", "--vk-popover"]) assert.ok(KIT.includes(token + ":"), token);
  assert.match(KIT, /^@layer vayu-base, vayu-kit;\n@layer vayu-kit \{/m, "kit lives in its own cascade layer, above the preflight layer");
  assert.match(KIT, /data-theme="dark"/);
  assert.match(KIT, /\.dark \[data-vayu-kit\]/);
});

test("every component part carries data-component so the kit can target it", () => {
  const { host } = render(() => h(Button, { variant: "outline" }, "x"));
  const b = $("button", host);
  assert.equal(b.getAttribute("data-component"), "Button");
  assert.equal(b.getAttribute("data-slot"), "root");
});

test("KitProvider: scoped wrapper, theme/system, accent + radius tokens, portals land in a themed root", async () => {
  const theme = signal("dark");
  const toaster = createToaster({ duration: 0 });
  const { host, dispose } = render(() => h(KitProvider, { theme, accent: "#7c3aed", radius: "1rem", class: "app" }, () => [
    h(Button, null, "ok"),
    h(Dialog, { defaultOpen: true }, () => h(DialogContent, null, () => h(DialogTitle, null, "T"))),
    h(Toaster, { toaster }),
  ]));
  const wrap = $("[data-vayu-kit].app", host);
  assert.ok(wrap && host.contains(wrap));
  assert.equal(wrap.getAttribute("data-theme"), "dark");
  assert.match(wrap.getAttribute("style"), /--vk-primary:\s*#7c3aed/);
  assert.match(wrap.getAttribute("style"), /--vk-radius:\s*1rem/);
  assert.match(wrap.getAttribute("style"), /--vk-primary-fg:\s*#ffffff/, "white text on a dark accent");
  const portalRoot = $("[data-slot=portal-root]");
  assert.ok(portalRoot && portalRoot.parentElement === document.body, "body-level portal root");
  assert.ok(portalRoot.contains($("[role=dialog]")), "dialog renders inside the themed portal root");
  assert.ok(portalRoot.contains($("[role=region]")), "toast viewport too");
  assert.equal(portalRoot.getAttribute("data-theme"), "dark");
  theme.set("light");
  assert.equal(wrap.getAttribute("data-theme"), "light");
  assert.equal(portalRoot.getAttribute("data-theme"), "light", "portal follows the theme");
  theme.set(undefined);
  assert.equal(wrap.hasAttribute("data-theme"), false, "no theme: follows a .dark ancestor");
  dispose();
  assert.equal($("[data-slot=portal-root]"), null, "portal root removed on unmount");
  const light = render(() => h(KitProvider, { accent: "#fde047" }, () => h("i", null, "x")));
  assert.match($("[data-vayu-kit]", light.host).getAttribute("style"), /--vk-primary-fg:\s*#0f172a/, "dark text on a light accent");
});

test("cli: @import \"vayu-ui/kit.css\" is inlined; unknown imports are left alone", () => {
  const out = inlinePackageCss('@import "vayu-ui/kit.css";\n.mine{color:red}\n@import "other.css";\n@import url("vayu-ui/nope.css");');
  assert.ok(out.includes("--vk-primary"), "kit inlined");
  assert.ok(out.includes(".mine{color:red}"));
  assert.ok(out.includes('@import "other.css";'));
  assert.ok(out.includes('@import url("vayu-ui/nope.css");'), "unknown package file untouched");
  assert.ok(!out.replace(/\/\*[\s\S]*?\*\//g, "").includes('@import "vayu-ui/kit.css"'), "the import statement is replaced (comments aside)");
  assert.equal(inlinePackageCss("a{b:c}"), "a{b:c}");
});

test("cli: a built app that imports the kit ships it in the single stylesheet", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vayu-kit-"));
  await createApp(dir, "demo");
  fs.writeFileSync(path.join(dir, "src/app.css"), '@import "vayu-ui/kit.css";\n.mine{color:red}\n');
  fs.writeFileSync(path.join(dir, "index.html"), fs.readFileSync(path.join(dir, "index.html"), "utf8").replace("</head>", '<link rel="stylesheet" href="/src/app.css"></head>'));
  await buildApp({ root: dir });
  const css = fs.readdirSync(path.join(dir, "dist/assets")).filter(f => f.endsWith(".css"));
  assert.equal(css.length, 1);
  const text = fs.readFileSync(path.join(dir, "dist/assets", css[0]), "utf8");
  assert.ok(text.includes("data-vayu-kit"), "kit selectors present");
  assert.ok(text.includes("--vk-primary"));
  assert.ok(/\.mine\{color:red\}/.test(text));
  assert.ok(!/@import/.test(text), "no leftover imports (comments are stripped by the minifier)");
});

test("cascade layers: preflight < kit < unlayered; utilities and app CSS are unlayered so they always win", async () => {
  const { preflightCss, generateCss } = await import("../dist/index.js");
  assert.match(preflightCss, /^@layer vayu-base,vayu-kit;\n@layer vayu-base\{/);
  assert.ok(preflightCss.trimEnd().endsWith("}"));
  const css = generateCss(["px-4"]);
  assert.ok(css.startsWith("@layer vayu-base,vayu-kit;"), "layer order is declared first so it holds regardless of file order");
  assert.match(css, /\.px-4\{[^}]*\}\s*$/, "utilities are NOT inside a layer");
  assert.ok(KIT.startsWith("/*") && /@layer vayu-base, vayu-kit;/.test(KIT));
  assert.match(KIT.trimEnd(), /\}$/);
});

test("kit popups never animate `transform` (it would override the inline positioning transform)", () => {
  const frames = [...KIT.matchAll(/@keyframes\s+([\w-]+)\s*\{([^\n]*)\}/g)];
  assert.ok(frames.length >= 5);
  const pop = frames.find(m => m[1] === "vk-pop");
  assert.ok(pop && !/transform/.test(pop[2]) && /scale/.test(pop[2]), "vk-pop animates opacity + scale only");
  const surface = KIT.match(/:where\(\[data-vayu-kit\] \[data-component="Popover"\]\[data-slot="content"\]\) \{([^}]*)\}/)[1];
  assert.match(surface, /animation:\s*vk-pop/);
});
