import { test } from "node:test";
import assert from "node:assert/strict";
import { h, signal } from "../dist/index.js";
import {
  Button, Toggle, Checkbox, ToggleSwitch, RadioGroup, Radio, TextField, FieldLabel, FieldInput, FieldDescription, FieldErrorMessage,
  Accordion, AccordionItem, AccordionTrigger, AccordionContent, Collapsible, CollapsibleTrigger, CollapsibleContent,
  Tabs, TabsList, Tab, TabsPanel, Progress, Separator, Avatar,
  configureUI, resetUI, UIProvider, variants,
} from "../dist/components.js";
import { setup, wait, $, $$, press, click, render } from "./helpers/ui.js";

// Never hand DOM nodes to assert.equal: on failure Node deep-inspects the whole document (huge memory).
const gone = (el, msg) => assert.ok(el === null, msg);
test.beforeEach(() => { setup(); resetUI(); });

// Regression: a reactive child inside a thunk's array must not recreate siblings.
test("nested reactive children update in place without recreating siblings", () => {
  const flag = signal(false);
  const { host } = render(() => h("div", null, () => [
    h("input", { id: "keep" }),
    () => (flag() ? h("p", null, "on") : null),
    h("span", null, "tail"),
  ]));
  const input = $("#keep", host);
  gone($("p", host));
  flag.set(true);
  assert.ok($("#keep", host) === input, "sibling input survives");
  assert.equal($("p", host).textContent, "on");
  assert.equal(host.textContent, "ontail");
  flag.set(false);
  gone($("p", host));
  assert.ok($("#keep", host) === input);
  assert.equal(host.textContent, "tail");
});

// ----------------------------------------------------------------- Button
test("Button: variants as data attrs, theme classes, config defaults, loading/disabled block clicks", async () => {
  const clicks = [];
  const loading = signal(false);
  const { host } = render(() => h(Button, { variant: "outline", size: "sm", loading, onClick: () => clicks.push(1), class: "extra" }, "Save"));
  const b = $("button", host);
  assert.equal(b.getAttribute("type"), "button");
  assert.equal(b.getAttribute("data-variant"), "outline");
  assert.equal(b.getAttribute("data-size"), "sm");
  assert.equal(b.getAttribute("data-slot"), "root");
  assert.equal(b.getAttribute("class"), "extra");
  click(b);
  assert.equal(clicks.length, 1);
  loading.set(true);
  assert.equal(b.getAttribute("data-loading"), "");
  assert.equal(b.getAttribute("aria-busy"), "true");
  assert.equal(b.disabled, false, "stays focusable while loading");
  click(b);
  assert.equal(clicks.length, 1, "click blocked while loading");
  loading.set(false);
  assert.equal(b.hasAttribute("data-loading"), false);
});

test("Button: disabled, as=a, theme variants + config defaults + provider scoping", () => {
  const btn = variants({ base: "btn", variants: { variant: { solid: "bg-1", outline: "bd-1" }, size: { sm: "s", md: "m" } }, defaultVariants: { variant: "solid", size: "md" } });
  configureUI({ defaults: { Button: { variant: "outline" } }, variants: { Button: p => btn(p) }, classes: { Button: { root: "global" } } });
  const { host } = render(() => [
    h(Button, { disabled: true }, "a"),
    h(Button, { as: "a", href: "/x", size: "sm" }, "b"),
    h(UIProvider, { config: { defaults: { Button: { size: "sm" } } } }, () => h(Button, null, "c")),
  ]);
  const [a, link, c] = $$("[data-slot=root]", host);
  assert.equal(a.disabled, true);
  assert.equal(a.getAttribute("data-disabled"), "");
  assert.equal(a.getAttribute("class"), "btn bd-1 m global");
  assert.equal(link.tagName, "A");
  assert.equal(link.getAttribute("role"), "button");
  assert.equal(link.getAttribute("href"), "/x");
  assert.equal(link.getAttribute("class"), "btn bd-1 s global");
  assert.equal(c.getAttribute("class"), "btn bd-1 s global");
});

test("Toggle, Checkbox (indeterminate + form input) and ToggleSwitch", () => {
  const seen = [];
  const { host } = render(() => [
    h(Toggle, { defaultPressed: false, onPressedChange: v => seen.push(["t", v]) }, "B"),
    h(Checkbox, { defaultChecked: "indeterminate", name: "agree", value: "yes", onCheckedChange: v => seen.push(["c", v]) }, "✓"),
    h(ToggleSwitch, { checked: false, onCheckedChange: v => seen.push(["s", v]) }),
  ]);
  const toggle = $("[aria-pressed]", host);
  click(toggle);
  assert.equal(toggle.getAttribute("aria-pressed"), "true");
  assert.equal(toggle.getAttribute("data-state"), "on");
  const cb = $("[role=checkbox]", host);
  assert.equal(cb.getAttribute("aria-checked"), "mixed");
  assert.equal(cb.getAttribute("data-state"), "indeterminate");
  assert.equal(press(cb, "Enter").defaultPrevented, true, "Enter must not toggle a checkbox");
  click(cb);
  assert.equal(cb.getAttribute("aria-checked"), "true");
  const input = $("input[name=agree]", host);
  assert.equal(input.checked, true);
  assert.equal(input.value, "yes");
  click(cb);
  assert.equal(cb.getAttribute("aria-checked"), "false");
  assert.equal(input.checked, false);
  const sw = $("[role=switch]", host);
  click(sw);
  assert.equal(sw.getAttribute("aria-checked"), "false", "controlled: stays until parent updates");
  assert.deepEqual(seen.at(-1), ["s", true]);
  assert.deepEqual(seen.filter(s => s[0] === "c").map(s => s[1]), [true, false]);
});

test("RadioGroup: roving tabindex, arrow selection (skipping disabled), form value", () => {
  const changes = [];
  const { host } = render(() => h(RadioGroup, { name: "size", onValueChange: v => changes.push(v) }, () => [
    h(Radio, { value: "a" }, "A"), h(Radio, { value: "b", disabled: true }, "B"), h(Radio, { value: "c" }, "C"),
  ]));
  const [a, b, c] = $$("[role=radio]", host);
  assert.deepEqual([a, b, c].map(r => r.getAttribute("tabindex")), ["0", "-1", "-1"], "first enabled is tabbable when nothing selected");
  click(a);
  assert.equal(a.getAttribute("aria-checked"), "true");
  press(a, "ArrowDown");
  assert.equal(c.getAttribute("aria-checked"), "true", "skips disabled B");
  assert.ok(document.activeElement === c);
  assert.deepEqual([a, b, c].map(r => r.getAttribute("tabindex")), ["-1", "-1", "0"]);
  press(c, "ArrowDown");
  assert.equal(a.getAttribute("aria-checked"), "true", "wraps");
  assert.equal($("input[type=hidden][name=size]", host).value, "a");
  assert.deepEqual(changes, ["a", "c", "a"]);
  assert.equal($("[role=radiogroup]", host).getAttribute("aria-orientation"), "vertical");
});

test("TextField wires label, description and error through aria; value is controlled", () => {
  const value = signal("hi");
  const invalid = signal(false);
  const { host } = render(() => h(TextField, { value, onValueChange: v => value.set(v), invalid, required: true }, () => [
    h(FieldLabel, null, "Name"), h(FieldInput, { placeholder: "p" }), h(FieldDescription, null, "Help"), h(FieldErrorMessage, null, "Bad"),
  ]));
  const input = $("input", host), label = $("label", host);
  assert.equal(label.getAttribute("for"), input.id);
  assert.match(label.textContent, /Name/);
  assert.equal(input.value, "hi");
  assert.equal(input.required, true);
  assert.equal(input.getAttribute("aria-describedby"), $("p", host).id);
  gone($("[role=alert]", host));
  invalid.set(true);
  assert.equal(input.getAttribute("aria-invalid"), "true");
  assert.equal($("[role=alert]", host).textContent, "Bad");
  assert.match(input.getAttribute("aria-describedby"), / .*error/);
  assert.equal($("[data-slot=root]", host).getAttribute("data-invalid"), "");
  input.value = "typed";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  assert.equal(value(), "typed");
  value.set("external");
  assert.equal(input.value, "external");
});

// --------------------------------------------------------------- disclosure
test("Accordion single+collapsible, multiple, keyboard nav, ARIA wiring", () => {
  const vals = [];
  const { host } = render(() => h(Accordion, { type: "single", collapsible: true, onValueChange: v => vals.push(v) }, () => [
    h(AccordionItem, { value: "a" }, () => [h(AccordionTrigger, null, "A"), h(AccordionContent, null, "ca")]),
    h(AccordionItem, { value: "b", disabled: true }, () => [h(AccordionTrigger, null, "B"), h(AccordionContent, null, "cb")]),
    h(AccordionItem, { value: "c" }, () => [h(AccordionTrigger, null, "C"), h(AccordionContent, null, "cc")]),
  ]));
  const triggers = $$("button", host), regions = $$("[role=region]", host);
  assert.equal(triggers[0].parentElement.tagName, "H3");
  assert.equal(regions.every(r => r.hidden), true);
  assert.equal(triggers[0].getAttribute("aria-controls"), regions[0].id);
  assert.equal(regions[0].getAttribute("aria-labelledby"), triggers[0].id);
  click(triggers[0]);
  assert.equal(triggers[0].getAttribute("aria-expanded"), "true");
  assert.equal(regions[0].hidden, false);
  click(triggers[2]);
  assert.equal(regions[0].hidden, true, "single mode closes the other");
  assert.equal(regions[2].hidden, false);
  click(triggers[2]);
  assert.equal(regions[2].hidden, true, "collapsible");
  triggers[0].focus();
  press(triggers[0], "ArrowDown");
  assert.ok(document.activeElement === triggers[2], "skips disabled trigger");
  click(triggers[1]);
  assert.equal(regions[1].hidden, true);
  assert.deepEqual(vals, ["a", "c", ""]);
});

test("Accordion multiple + controlled; Collapsible open state and unmounting content", () => {
  const value = signal(["a"]);
  const open = signal(false);
  const { host } = render(() => [
    h(Accordion, { type: "multiple", value, onValueChange: v => value.set(v) }, () => [
      h(AccordionItem, { value: "a" }, () => [h(AccordionTrigger, null, "A"), h(AccordionContent, null, "ca")]),
      h(AccordionItem, { value: "b" }, () => [h(AccordionTrigger, null, "B"), h(AccordionContent, null, "cb")]),
    ]),
    h(Collapsible, { open, onOpenChange: v => open.set(v) }, () => [
      h(CollapsibleTrigger, null, "T"), h(CollapsibleContent, { keepMounted: false }, "body"),
    ]),
  ]);
  const acc = $$("[data-slot=item]", host);
  click($$("button", acc[1])[0]);
  assert.deepEqual(value(), ["a", "b"]);
  assert.equal(acc[0].getAttribute("data-state"), "open");
  gone($("[data-slot=content]:not([role=region]) , x", host));
  const t = $$("button", host).at(-1);
  assert.equal($$("[role=region]", host).length, 2, "collapsible content unmounted while closed");
  click(t);
  assert.equal(open(), true);
  assert.equal($$("[role=region]", host).at(-1).textContent, "body");
  click(t);
  assert.equal($$("[role=region]", host).length, 2);
});

// -------------------------------------------------------------------- Tabs
const tabsView = (props = {}) => h(Tabs, { defaultValue: "a", ...props }, () => [
  h(TabsList, null, () => [h(Tab, { value: "a" }, "A"), h(Tab, { value: "b", disabled: true }, "B"), h(Tab, { value: "c" }, "C")]),
  h(TabsPanel, { value: "a" }, "pa"), h(TabsPanel, { value: "b" }, "pb"), h(TabsPanel, { value: "c" }, "pc"),
]);

test("Tabs: roles, roving tabindex, auto activation skips disabled and wraps", () => {
  const { host } = render(() => tabsView());
  const tabs = $$("[role=tab]", host), panels = $$("[role=tabpanel]", host);
  assert.equal($("[role=tablist]", host).getAttribute("aria-orientation"), "horizontal");
  assert.deepEqual(tabs.map(t => t.getAttribute("aria-selected")), ["true", "false", "false"]);
  assert.deepEqual(tabs.map(t => t.getAttribute("tabindex")), ["0", "-1", "-1"]);
  assert.deepEqual(panels.map(p => p.hidden), [false, true, true]);
  assert.equal(tabs[0].getAttribute("aria-controls"), panels[0].id);
  assert.equal(panels[0].getAttribute("aria-labelledby"), tabs[0].id);
  press(tabs[0], "ArrowRight");
  assert.equal(tabs[2].getAttribute("aria-selected"), "true");
  assert.ok(document.activeElement === tabs[2]);
  press(tabs[2], "ArrowRight");
  assert.equal(tabs[0].getAttribute("aria-selected"), "true");
  press(tabs[0], "End");
  assert.equal(tabs[2].getAttribute("aria-selected"), "true");
});

test("Tabs: manual activation, vertical orientation, keepMounted=false, controlled", () => {
  const value = signal("a");
  const { host } = render(() => h(Tabs, { value, onValueChange: v => value.set(v), activationMode: "manual", orientation: "vertical", keepMounted: false }, () => [
    h(TabsList, null, () => [h(Tab, { value: "a" }, "A"), h(Tab, { value: "c" }, "C")]),
    h(TabsPanel, { value: "a" }, "pa"), h(TabsPanel, { value: "c" }, "pc"),
  ]));
  const tabs = $$("[role=tab]", host);
  assert.equal($$("[role=tabpanel]", host).length, 1, "inactive panel unmounted");
  tabs[0].focus();
  press(tabs[0], "ArrowRight");
  assert.ok(document.activeElement === tabs[0], "horizontal arrows ignored when vertical");
  press(tabs[0], "ArrowDown");
  assert.ok(document.activeElement === tabs[1]);
  assert.equal(value(), "a", "manual: focus does not select");
  click(tabs[1]);
  assert.equal(value(), "c");
  assert.equal($("[role=tabpanel]", host).textContent, "pc");
});

// -------------------------------------------------------------- display bits
test("Progress, Separator, Avatar", async () => {
  const OriginalImage = globalThis.Image;
  const images = [];
  globalThis.Image = class { constructor() { images.push(this); } set src(v) { this._src = v; } get src() { return this._src; } };
  try {
    const value = signal(25);
    const { host } = render(() => [
      h(Progress, { value, max: 50, getValueLabel: (v, m) => `${v} of ${m}` }),
      h(Progress, {}),
      h(Separator, { orientation: "vertical" }), h(Separator, { decorative: true }),
      h(Avatar, { src: "/a.png", alt: "Ada" }, "AB"),
    ]);
    const [p1, p2] = $$("[role=progressbar]", host);
    assert.equal(p1.getAttribute("aria-valuenow"), "25");
    assert.equal(p1.getAttribute("aria-valuemax"), "50");
    assert.equal(p1.getAttribute("aria-valuetext"), "25 of 50");
    assert.equal(p1.getAttribute("data-state"), "loading");
    assert.match($("[data-slot=indicator]", p1).getAttribute("style"), /^width:\s*50%/);
    value.set(50);
    assert.equal(p1.getAttribute("data-state"), "complete");
    assert.equal(p2.hasAttribute("aria-valuenow"), false);
    assert.equal(p2.getAttribute("data-state"), "indeterminate");
    const seps = $$("[data-slot=root]", host).filter(e => e.getAttribute("role") === "separator" || e.getAttribute("role") === "none");
    assert.equal(seps[0].getAttribute("aria-orientation"), "vertical");
    assert.equal(seps[1].getAttribute("role"), "none");
    const av = $("span[data-status]", host);
    assert.equal(av.getAttribute("data-status"), "loading");
    assert.equal(av.textContent, "AB", "fallback shown while loading");
    images[0].onload();
    assert.equal(av.getAttribute("data-status"), "loaded");
    assert.equal($("img", av).getAttribute("src"), "/a.png");
    assert.equal($("img", av).hidden, false);
    assert.equal(av.textContent, "");
  } finally { globalThis.Image = OriginalImage; }
});

test("class / classes[slot] (incl. state functions) apply to part components, not just roots", () => {
  const { host } = render(() => h(Tabs, { defaultValue: "a", class: "root-c" }, () => [
    h(TabsList, { class: "list-c" }, () => [
      h(Tab, { value: "a", class: "tab-c", classes: { tab: st => (st.selected ? "is-sel" : "not-sel") } }, "A"),
      h(Tab, { value: "b", className: "tab-c", classes: { tab: st => (st.selected ? "is-sel" : "not-sel") } }, "B"),
    ]),
    h(TabsPanel, { value: "a", class: "panel-c" }, "pa"),
  ]));
  assert.equal($("[data-slot=root]", host).getAttribute("class"), "root-c");
  assert.equal($("[role=tablist]", host).getAttribute("class"), "list-c");
  const [a, b] = $$("[role=tab]", host);
  assert.equal(a.getAttribute("class"), "is-sel tab-c");
  assert.equal(b.getAttribute("class"), "not-sel tab-c");
  click(b);
  assert.equal(a.getAttribute("class"), "not-sel tab-c");
  assert.equal(b.getAttribute("class"), "is-sel tab-c");
  assert.equal($("[role=tabpanel]", host).getAttribute("class"), "panel-c");
});
