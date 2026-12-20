import { test } from "node:test";
import assert from "node:assert/strict";
import { h, renderToString } from "../dist/index.js";
import {
  variants, slotVariants, computePosition, nextIndex, createTypeahead, mergeProps, configureUI, resetUI,
  Button, Tabs, TabsList, Tab, TabsPanel, Accordion, AccordionItem, AccordionTrigger, AccordionContent, Checkbox, Progress,
  TextField, FieldLabel, FieldInput,
} from "../dist/components.js";

test("variants: defaults, overrides, boolean + compound variants, class merge", () => {
  const btn = variants({
    base: "b",
    variants: { size: { sm: "s", md: "m" }, tone: { a: "ta", b: "tb" }, loading: { true: "ld", false: "" } },
    compoundVariants: [{ size: "sm", tone: ["a", "b"], class: "sm-any" }, { size: "md", loading: true, class: "md-ld" }],
    defaultVariants: { size: "md", tone: "a" },
  });
  assert.equal(btn(), "b m ta");
  assert.equal(btn({ size: "sm" }), "b s ta sm-any");
  assert.equal(btn({ size: "sm", tone: "b", class: "x" }), "b s tb sm-any x");
  assert.equal(btn({ loading: true }), "b m ta ld md-ld");
  assert.equal(btn({ tone: null }), "b m", "null removes the default");
});

test("slotVariants returns per-slot classes with compound + overrides", () => {
  const card = slotVariants({
    slots: { root: "r", title: "t" },
    variants: { size: { sm: { root: "r-sm", title: "t-sm" }, lg: { root: "r-lg" } } },
    compoundVariants: [{ size: "lg", class: { title: "t-lg-x" } }],
    defaultVariants: { size: "sm" },
  });
  assert.deepEqual(card(), { root: "r r-sm", title: "t t-sm" });
  assert.deepEqual(card({ size: "lg", classes: { root: "mine" } }), { root: "r r-lg mine", title: "t t-lg-x" });
});

test("computePosition: placements, flip and shift", () => {
  const anchor = { x: 100, y: 100, width: 50, height: 20 };
  const float = { width: 80, height: 40 };
  const vp = { width: 400, height: 300 };
  assert.deepEqual(computePosition(anchor, float, { placement: "bottom", offset: 10, viewport: vp }), { x: 85, y: 130, placement: "bottom" });
  assert.deepEqual(computePosition(anchor, float, { placement: "top-start", offset: 10, viewport: vp }), { x: 100, y: 50, placement: "top-start" });
  assert.deepEqual(computePosition(anchor, float, { placement: "right", offset: 10, viewport: vp }), { x: 160, y: 90, placement: "right" });
  // flips when there's no room below
  const low = { x: 100, y: 270, width: 50, height: 20 };
  assert.equal(computePosition(low, float, { placement: "bottom", viewport: vp }).placement, "top");
  assert.equal(computePosition(low, float, { placement: "bottom", flip: false, viewport: vp }).placement, "bottom");
  // shifts to stay inside the viewport horizontally
  const edge = { x: 380, y: 100, width: 20, height: 20 };
  const r = computePosition(edge, float, { placement: "bottom", padding: 8, viewport: vp });
  assert.equal(r.x, 400 - 80 - 8);
});

test("nextIndex: orientation, rtl, loop, disabled and Home/End", () => {
  assert.equal(nextIndex("ArrowDown", 0, 3), 1);
  assert.equal(nextIndex("ArrowDown", 2, 3), 0);
  assert.equal(nextIndex("ArrowDown", 2, 3, { loop: false }), -1);
  assert.equal(nextIndex("ArrowRight", 0, 3, { orientation: "vertical" }), -1);
  assert.equal(nextIndex("ArrowRight", 0, 3, { orientation: "horizontal" }), 1);
  assert.equal(nextIndex("ArrowRight", 1, 3, { orientation: "horizontal", rtl: true }), 0);
  assert.equal(nextIndex("ArrowDown", 0, 4, { isDisabled: i => i === 1 || i === 2 }), 3);
  assert.equal(nextIndex("Home", 2, 4, { isDisabled: i => i === 0 }), 1);
  assert.equal(nextIndex("End", 0, 4, { isDisabled: i => i === 3 }), 2);
  assert.equal(nextIndex("a", 0, 3), -1);
  assert.equal(nextIndex("ArrowDown", 0, 2, { isDisabled: () => true }), -1);
});

test("createTypeahead: prefix buffer, cycling, skips disabled", () => {
  const type = createTypeahead(10_000);
  const labels = ["Apple", "Avocado", "Banana", "Blueberry"];
  assert.equal(type("b", labels, 0), 2);
  assert.equal(type("l", labels, 2), 3, "multi-char prefix 'bl'");
  const t2 = createTypeahead(10_000);
  assert.equal(t2("a", labels, 0), 1, "single letter moves past the current item");
  assert.equal(t2("a", labels, 1), 0, "repeat cycles/wraps");
  assert.equal(createTypeahead()("z", labels, 0), -1);
  assert.equal(createTypeahead()("b", labels, 0, i => i === 2), 3);
});

test("mergeProps composes handlers and refs", () => {
  const calls = [];
  const merged = mergeProps({ onClick: () => calls.push("a"), ref: () => calls.push("ra"), id: "x" }, { onClick: () => calls.push("b"), ref: () => calls.push("rb"), id: "y" });
  merged.onClick({ defaultPrevented: false });
  merged.ref({});
  assert.deepEqual(calls, ["a", "b", "ra", "rb"]);
  assert.equal(merged.id, "y");
  const stopped = [];
  mergeProps({ onClick: e => { stopped.push(1); e.defaultPrevented = true; } }, { onClick: () => stopped.push(2) }).onClick({ defaultPrevented: false });
  assert.deepEqual(stopped, [1], "second handler skipped after preventDefault");
});

test("SSR: components render to markup with state attributes (no DOM needed)", async () => {
  resetUI();
  configureUI({ defaults: { Button: { variant: "solid" } } });
  const html = await renderToString(() => [
    h(Button, { size: "sm", disabled: true }, "Go"),
    h(Checkbox, { defaultChecked: true, name: "x" }, "✓"),
    h(Progress, { value: 40 }),
    h(Tabs, { defaultValue: "a" }, () => [h(TabsList, null, () => [h(Tab, { value: "a" }, "A"), h(Tab, { value: "b" }, "B")]), h(TabsPanel, { value: "a" }, "pa"), h(TabsPanel, { value: "b" }, "pb")]),
    h(Accordion, { type: "single", defaultValue: "a" }, () => h(AccordionItem, { value: "a" }, () => [h(AccordionTrigger, null, "T"), h(AccordionContent, null, "body")])),
    h(TextField, { defaultValue: "v", invalid: true }, () => [h(FieldLabel, null, "L"), h(FieldInput, {})]),
  ]);
  assert.match(html, /<button[^>]*data-variant="solid"[^>]*data-size="sm"[^>]*disabled/);
  assert.match(html, /role="checkbox"[^>]*aria-checked="true"/);
  assert.match(html, /<input[^>]*type="checkbox"[^>]*name="x"/);
  assert.match(html, /role="progressbar"[^>]*aria-valuenow="40"/);
  assert.match(html, /role="tab"[^>]*aria-selected="true"/);
  assert.match(html, /role="tabpanel"[^>]*>pa</);
  assert.match(html, /aria-expanded="true"/);
  assert.match(html, /<h3[^>]*><button/);
  assert.match(html, /aria-invalid="true"/);
  resetUI();
});
