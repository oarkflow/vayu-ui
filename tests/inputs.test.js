import { test } from "node:test";
import assert from "node:assert/strict";
import { h, signal } from "../dist/index.js";
import { Slider, Combobox, MultiSelect, snapValue, valueFromRatio, setThumb, resetUI } from "../dist/components.js";
import { setup, $, $$, press, click, render, wait, typeInto, focusOut, pointer } from "./helpers/ui.js";

const gone = (el, msg) => assert.ok(el === null, msg);
const same = (a, b, msg) => assert.ok(a === b, msg);
test.beforeEach(() => { setup(); resetUI(); document.documentElement.removeAttribute("dir"); });

// --------------------------------------------------------------------- Slider
test("slider math: snapping avoids float drift, clamps, keeps thumb order and gap", () => {
  assert.equal(snapValue(0.30000000000000004, 0, 1, 0.1), 0.3);
  assert.equal(snapValue(0.35, 0, 1, 0.1), 0.4);
  assert.equal(snapValue(7, 0, 100, 5), 5);
  assert.equal(snapValue(8, 0, 100, 5), 10);
  assert.equal(snapValue(-5, 0, 100, 1), 0);
  assert.equal(snapValue(500, 0, 100, 1), 100);
  assert.equal(snapValue(3, 1, 10, 2), 3, "steps count from min");
  assert.equal(snapValue(4, 1, 10, 2), 5);
  assert.equal(valueFromRatio(0.5, 0, 200, 10), 100);
  assert.equal(valueFromRatio(2, 0, 100, 1), 100, "ratio clamped");
  assert.deepEqual(setThumb([20, 60], 0, 70, 0, 100, 5), [55, 60], "cannot pass the neighbour (minus gap)");
  assert.deepEqual(setThumb([20, 60], 1, 10, 0, 100, 5), [20, 25]);
  assert.deepEqual(setThumb([20, 60], 1, 999, 0, 100, 0), [20, 100]);
});

const slider = (props = {}) => render(() => h(Slider, { "aria-label": "Volume", ...props }));
const thumbs = host => $$("[role=slider]", host);
const stubTrack = (host, rect = { left: 0, top: 0, width: 200, height: 200 }) => {
  const track = $("[data-slot=track]", host);
  track.getBoundingClientRect = () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top });
};

test("Slider: ARIA, keyboard (arrows, Shift, Page, Home/End), controlled value, form input", () => {
  const vals = [], commits = [];
  const value = signal(30);
  const { host } = slider({ value, onValueChange: v => { vals.push(v); value.set(v); }, onValueCommit: v => commits.push(v), min: 0, max: 100, step: 5, name: "vol" });
  const [thumb] = thumbs(host);
  assert.equal(thumb.getAttribute("aria-valuenow"), "30");
  assert.equal(thumb.getAttribute("aria-valuemin"), "0");
  assert.equal(thumb.getAttribute("aria-valuemax"), "100");
  assert.equal(thumb.getAttribute("aria-orientation"), "horizontal");
  assert.equal(thumb.getAttribute("aria-label"), "Volume");
  assert.equal($("input[type=hidden][name=vol]", host).value, "30");
  press(thumb, "ArrowRight"); assert.equal(value(), 35);
  press(thumb, "ArrowUp"); assert.equal(value(), 40);
  press(thumb, "ArrowLeft"); press(thumb, "ArrowDown"); assert.equal(value(), 30);
  press(thumb, "ArrowRight", { shiftKey: true }); assert.equal(value(), 80, "Shift = 10 steps");
  press(thumb, "PageDown"); assert.equal(value(), 70, "Page = 10% of the range");
  press(thumb, "Home"); assert.equal(value(), 0);
  press(thumb, "ArrowLeft"); assert.equal(value(), 0, "clamped at min");
  press(thumb, "End"); assert.equal(value(), 100);
  assert.equal(thumb.style.left, "100%");
  assert.equal(commits.at(-1), 100, "keyboard commits");
  assert.equal($("input[type=hidden]", host).value, "100");
  assert.equal(typeof vals.at(-1), "number", "single slider emits a number");
});

test("Slider: pointer — click on the track jumps, dragging follows and commits once, thumb grab keeps value", () => {
  const vals = [], commits = [];
  const { host } = slider({ defaultValue: 10, onValueChange: v => vals.push(v), onValueCommit: v => commits.push(v) });
  stubTrack(host);
  const root = $("[data-slot=root]", host);
  pointer(root, "pointerdown", { clientX: 100, clientY: 5 });
  assert.equal(vals.at(-1), 50, "jumps to the pointer");
  assert.equal(root.hasAttribute("data-dragging"), true);
  pointer(root, "pointermove", { clientX: 150 });
  pointer(root, "pointermove", { clientX: 1000 });
  assert.equal(vals.at(-1), 100, "clamped past the end");
  assert.deepEqual(commits, [], "no commit mid-drag");
  pointer(root, "pointerup", { clientX: 1000 });
  assert.deepEqual(commits, [100]);
  assert.equal(root.hasAttribute("data-dragging"), false);
  pointer(root, "pointermove", { clientX: 20 });
  assert.equal(vals.at(-1), 100, "moves after release are ignored");
  const before = vals.length;
  pointer(thumbs(host)[0], "pointerdown", { clientX: 190 });
  assert.equal(vals.length, before, "grabbing the thumb itself does not move it");
  pointer(root, "pointerup");
});

test("Slider range: two thumbs, nearest thumb moves, order + minStepsBetweenThumbs enforced, per-thumb ARIA", () => {
  const vals = [];
  const { host } = slider({ defaultValue: [20, 80], step: 10, minStepsBetweenThumbs: 2, onValueChange: v => vals.push(v), name: "range" });
  const [lo, hi] = thumbs(host);
  assert.equal(thumbs(host).length, 2);
  assert.equal(lo.getAttribute("aria-label"), "Volume minimum");
  assert.equal(hi.getAttribute("aria-label"), "Volume maximum");
  assert.equal(lo.getAttribute("aria-valuemax"), "60", "upper bound is neighbour minus the gap");
  assert.equal(hi.getAttribute("aria-valuemin"), "40");
  assert.deepEqual($$("input[type=hidden][name=range]", host).map(i => i.value), ["20", "80"]);
  assert.equal($("[data-slot=range]", host).style.left, "20%");
  assert.equal($("[data-slot=range]", host).style.width, "60%");
  stubTrack(host);
  const root = $("[data-slot=root]", host);
  pointer(root, "pointerdown", { clientX: 140 });
  assert.deepEqual(vals.at(-1), [20, 70], "nearer to the upper thumb (70 vs 20 -> upper)");
  pointer(root, "pointerup");
  pointer(root, "pointerdown", { clientX: 190 }); pointer(root, "pointerup");
  press(hi, "End");
  press(lo, "End");
  assert.deepEqual(vals.at(-1), [80, 100], "lower thumb stops at the gap below the upper one");
  press(hi, "Home");
  assert.deepEqual(vals.at(-1), [80, 100], "upper thumb cannot cross the lower (gap)");
  press(lo, "Home"); press(hi, "Home");
  assert.deepEqual(vals.at(-1), [0, 20]);
  assert.ok(Array.isArray(vals.at(-1)));
});

test("Slider: vertical, inverted and RTL map directions correctly; disabled blocks input; marks render", () => {
  const v = slider({ defaultValue: 50, orientation: "vertical", min: 0, max: 100 });
  stubTrack(v.host);
  const vt = thumbs(v.host)[0];
  assert.equal(vt.style.bottom, "50%");
  press(vt, "ArrowRight"); assert.equal(vt.getAttribute("aria-valuenow"), "50", "left/right ignored when vertical");
  press(vt, "ArrowUp"); assert.equal(vt.getAttribute("aria-valuenow"), "51");
  pointer($("[data-slot=root]", v.host), "pointerdown", { clientY: 40 });
  assert.equal(vt.getAttribute("aria-valuenow"), "80", "top of the track is the max");
  pointer($("[data-slot=root]", v.host), "pointerup");

  document.documentElement.setAttribute("dir", "rtl");
  const r = slider({ defaultValue: 50 });
  const rt = thumbs(r.host)[0];
  assert.equal(rt.style.left, "50%");
  press(rt, "ArrowRight"); assert.equal(rt.getAttribute("aria-valuenow"), "49", "RTL: right arrow decreases");
  stubTrack(r.host);
  pointer($("[data-slot=root]", r.host), "pointerdown", { clientX: 0 });
  assert.equal(rt.getAttribute("aria-valuenow"), "100", "RTL: left edge is the max");
  pointer($("[data-slot=root]", r.host), "pointerup");
  document.documentElement.removeAttribute("dir");

  const inv = slider({ defaultValue: 25, inverted: true });
  assert.equal(thumbs(inv.host)[0].style.left, "75%");
  const dis = slider({ defaultValue: 10, disabled: true });
  press(thumbs(dis.host)[0], "End");
  assert.equal(thumbs(dis.host)[0].getAttribute("aria-valuenow"), "10");
  assert.equal(thumbs(dis.host)[0].getAttribute("aria-disabled"), "true");
  const m = slider({ defaultValue: [20, 60], marks: [{ value: 0, label: "0" }, { value: 40, label: "40" }, 100] });
  const marks = $$("[data-slot=mark]", m.host);
  assert.equal(marks.length, 3);
  assert.equal(marks[1].style.left, "40%");
  assert.equal(marks[1].hasAttribute("data-active"), true, "inside the selected range");
  assert.equal(marks[2].hasAttribute("data-active"), false);
});

// ------------------------------------------------------------------- Combobox
const FRUIT = [
  { value: "apple", label: "Apple", group: "Fruit" }, { value: "apricot", label: "Apricot", group: "Fruit" },
  { value: "banana", label: "Banana", group: "Fruit" }, { value: "carrot", label: "Carrot", group: "Veg" },
  { value: "leek", label: "Leek", group: "Veg", disabled: true }, { value: "cafe", label: "Café au lait", keywords: "coffee" },
];
const combo = (props = {}) => render(() => h(Combobox, { items: FRUIT, "aria-label": "Food", ...props }));
const inputOf = host => $("input[role=combobox]", host);
const options = () => $$("[role=option]");
const labels = () => options().map(o => o.textContent.replace(/\s+/g, ""));

test("Combobox: ARIA wiring, opens on focus, filters as you type (accent + keyword insensitive), groups, empty state", () => {
  const { host } = combo({ openOnFocus: true });
  const input = inputOf(host);
  assert.equal(input.getAttribute("aria-expanded"), "false");
  assert.equal(input.getAttribute("aria-autocomplete"), "list");
  input.focus(); input.dispatchEvent(new Event("focus"));
  const list = $("[role=listbox]");
  assert.ok(list && !host.contains(list));
  assert.equal(input.getAttribute("aria-expanded"), "true");
  assert.equal(input.getAttribute("aria-controls"), list.id);
  assert.equal(options().length, 6);
  assert.deepEqual($$("[role=group]", list).map(g => g.getAttribute("aria-labelledby") && $(`#${g.getAttribute("aria-labelledby")}`).textContent), ["Fruit", "Veg"]);
  typeInto(input, "ap");
  assert.deepEqual(labels(), ["Apple", "Apricot"]);
  typeInto(input, "CAFE");
  assert.deepEqual(labels(), ["Caféaulait"], "case + accent insensitive");
  typeInto(input, "coffee");
  assert.deepEqual(labels(), ["Caféaulait"], "keywords match");
  typeInto(input, "zzz");
  assert.equal(options().length, 0);
  assert.equal($("[data-slot=empty]").textContent, "No results");
  assert.equal($("[data-slot=empty]").getAttribute("role"), "status");
});

test("Combobox single: keyboard highlight (aria-activedescendant), Enter selects + closes + shows the label, disabled skipped", () => {
  const vals = [];
  const { host } = combo({ onValueChange: v => vals.push(v), name: "food", openOnFocus: false });
  const input = inputOf(host);
  input.focus(); assert.equal($("[role=listbox]"), null, "openOnFocus=false");
  press(input, "ArrowDown");
  assert.ok($("[role=listbox]"));
  const active = () => document.getElementById(input.getAttribute("aria-activedescendant"))?.textContent.trim();
  assert.equal(active(), "Apple", "auto-highlights the first option");
  press(input, "ArrowDown"); assert.equal(active(), "Apricot");
  press(input, "ArrowUp"); press(input, "ArrowUp");
  assert.equal(active(), "Café au lait", "wraps upward, skipping the disabled Leek at the end of the veg group");
  press(input, "ArrowUp");
  assert.equal(active(), "Carrot", "going up from the last item skips the disabled Leek");
  press(input, "Enter");
  assert.deepEqual(vals, ["carrot"]);
  gone($("[role=listbox]"), "closes after selecting");
  assert.equal(input.value, "Carrot");
  assert.equal($("input[type=hidden][name=food]", host).value, "carrot");
  typeInto(input, "ban");
  assert.equal(options().length, 1);
  press(input, "Escape");
  gone($("[role=listbox]"));
  assert.equal(input.value, "Carrot", "Escape restores the selected label");
  press(input, "ArrowDown");
  assert.equal(options().find(o => o.getAttribute("aria-selected") === "true").textContent.trim(), "Carrot");
  typeInto(input, "x"); press(input, "Escape");
});

test("Combobox: mouse (hover highlight, click selects, mousedown keeps focus), clearable, controlled value & input text", async () => {
  const value = signal(null);
  const text = [];
  const { host } = combo({ value, onValueChange: v => value.set(v), clearable: true, onInputValueChange: t => text.push(t) });
  const input = inputOf(host);
  input.focus(); input.dispatchEvent(new Event("click"));
  const banana = options().find(o => o.textContent.trim() === "Banana");
  assert.equal(banana.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true })), false, "mousedown default prevented (keeps input focus)");
  pointer(banana, "pointermove");
  assert.equal(banana.hasAttribute("data-highlighted"), true);
  click(banana);
  assert.equal(value(), "banana");
  assert.equal(input.value, "Banana");
  same(document.activeElement, input, "focus stays in the input");
  assert.ok($("[data-slot=clear]", host));
  click($("[data-slot=clear]", host));
  assert.equal(value(), null);
  assert.equal(input.value, "");
  value.set("apple"); await wait(2);
  assert.equal(input.value, "Apple", "external value updates the text");
  assert.ok(text.length >= 1);
  const picked = combo({ defaultValue: "carrot" });
  assert.equal(inputOf(picked.host).value, "Carrot", "defaultValue shows its label");
});

test("Combobox: custom filter, server-side (filter=false) with loading, allowCustomValue, blur restores", () => {
  const f = combo({ filter: (item, q) => item.value.startsWith(q.toLowerCase()) });
  inputOf(f.host).focus(); typeInto(inputOf(f.host), "ca");
  assert.deepEqual(labels(), ["Carrot", "Caféaulait"], "custom predicate decides (values starting with 'ca')");
  document.body.innerHTML = "";
  const calls = [];
  const srv = combo({ filter: false, loading: true, items: [], onInputValueChange: t => calls.push(t) });
  inputOf(srv.host).focus(); typeInto(inputOf(srv.host), "q");
  assert.deepEqual(calls.at(-1), "q");
  assert.equal($("[data-slot=loading]").textContent, "Loading…");
  assert.equal(inputOf(srv.host).getAttribute("aria-busy"), "true");
  document.body.innerHTML = "";
  const vals = [];
  const cust = combo({ allowCustomValue: true, onValueChange: v => vals.push(v) });
  const ci = inputOf(cust.host); ci.focus(); typeInto(ci, "dragonfruit"); press(ci, "Enter");
  assert.deepEqual(vals, ["dragonfruit"], "custom text becomes the value");
  document.body.innerHTML = "";
  const plain = combo({ defaultValue: "apple" });
  const pi = inputOf(plain.host); pi.focus(); typeInto(pi, "bana");
  focusOut(pi);
  gone($("[role=listbox]"), "blur closes");
  assert.equal(pi.value, "Apple", "blur without selecting restores the label");
});

test("Combobox multiple: chips, toggling keeps the list open, Backspace removes, remove buttons, max, name inputs", () => {
  const vals = [];
  const { host } = combo({ multiple: true, defaultValue: ["apple"], onValueChange: v => vals.push(v), name: "foods", max: 3 });
  const input = inputOf(host);
  const chips = () => $$("[data-slot=chip]", host).map(c => c.querySelector("[data-slot=chip-label]").textContent);
  assert.deepEqual(chips(), ["Apple"]);
  assert.equal($("[role=listbox]")?.getAttribute("aria-multiselectable") ?? "closed", "closed");
  input.focus(); press(input, "ArrowDown");
  assert.equal($("[role=listbox]").getAttribute("aria-multiselectable"), "true");
  click(options().find(o => o.textContent.includes("Banana")));
  assert.deepEqual(vals.at(-1), ["apple", "banana"]);
  assert.ok($("[role=listbox]"), "stays open in multiple mode");
  assert.equal(options().find(o => o.textContent.includes("Banana")).getAttribute("aria-selected"), "true");
  assert.deepEqual(chips(), ["Apple", "Banana"]);
  typeInto(input, "carr"); press(input, "Enter");
  assert.deepEqual(vals.at(-1), ["apple", "banana", "carrot"]);
  assert.equal(input.value, "", "input clears after picking");
  click(options().find(o => o.textContent.includes("Apricot")));
  assert.deepEqual(vals.at(-1), ["apple", "banana", "carrot"], "max reached");
  assert.deepEqual($$("input[type=hidden][name=foods]", host).map(i => i.value), ["apple", "banana", "carrot"]);
  press(input, "Backspace");
  assert.deepEqual(vals.at(-1), ["apple", "banana"], "Backspace on empty input drops the last chip");
  click($("[data-slot=chip-remove]", host));
  assert.deepEqual(vals.at(-1), ["banana"]);
  assert.equal($("[data-slot=chip-remove]", host).getAttribute("aria-label"), "Remove Banana");
});

// ---------------------------------------------------------------- MultiSelect
const multi = (props = {}) => render(() => h(MultiSelect, { items: FRUIT, "aria-label": "Foods", ...props }));
test("MultiSelect: trigger summary (placeholder, chips, +N), popup with search, toggling via click/Enter/Space", () => {
  const vals = [];
  const { host } = multi({ onValueChange: v => vals.push(v), placeholder: "Pick foods", maxChips: 2, name: "m" });
  const trigger = $("[data-slot=trigger]", host);
  assert.equal(trigger.getAttribute("role"), "combobox");
  assert.equal(trigger.textContent.includes("Pick foods"), true);
  assert.equal(trigger.hasAttribute("data-placeholder"), true);
  click(trigger);
  const pop = $("[data-slot=content]");
  assert.ok(pop && !host.contains(pop));
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  same(document.activeElement, $("[data-slot=search]", pop), "focus goes to the search box");
  assert.equal($("[role=listbox]", pop).getAttribute("aria-multiselectable"), "true");
  click(options()[0]); click(options()[2]);
  assert.deepEqual(vals.at(-1), ["apple", "banana"]);
  assert.equal(options()[0].getAttribute("aria-selected"), "true");
  assert.equal(options()[0].querySelector("[data-slot=option-check] svg") !== null, true, "check icon for selected");
  assert.ok($("[data-slot=content]"), "multi stays open");
  const search = $("[data-slot=search]");
  typeInto(search, "car");
  assert.deepEqual(labels(), ["Carrot"]);
  press(search, "Enter");
  assert.deepEqual(vals.at(-1), ["apple", "banana", "carrot"]);
  assert.deepEqual($$("[data-slot=chip]", trigger).map(c => c.textContent.replace(/\s+/g, "")), ["Apple", "Banana", "+1"].slice(0, 2).concat(["+1"]), "maxChips=2 collapses the rest");
  press(search, "Enter");
  assert.deepEqual(vals.at(-1), ["apple", "banana"], "Enter toggles the highlighted option off again");
  press(search, "Escape");
  gone($("[data-slot=content]"));
  same(document.activeElement, trigger, "focus returns to the trigger");
  assert.deepEqual($$("input[type=hidden][name=m]", host).map(i => i.value), ["apple", "banana"]);
});

test("MultiSelect: Select all / Clear, chip removal, clearable, max, disabled options skipped, keyboard from the trigger", () => {
  const vals = [];
  const { host } = multi({ selectAll: true, clearable: true, max: 4, onValueChange: v => vals.push(v), maxChips: 0 });
  const trigger = $("[data-slot=trigger]", host);
  trigger.focus(); press(trigger, "ArrowDown");
  assert.ok($("[data-slot=content]"));
  const actions = $$("[data-slot=action]");
  click(actions[0]);
  assert.deepEqual(vals.at(-1), ["apple", "apricot", "banana", "carrot"], "select all respects max and skips disabled");
  assert.deepEqual($$("[data-slot=chip]", trigger).length, 4, "maxChips=0 shows every chip");
  click(options().find(o => o.textContent.includes("Café")));
  assert.deepEqual(vals.at(-1), ["apple", "apricot", "banana", "carrot"], "max blocks further picks");
  click($("[data-slot=chip-remove]", trigger));
  assert.deepEqual(vals.at(-1), ["apricot", "banana", "carrot"]);
  assert.ok($("[data-slot=content]"), "removing a chip does not toggle the popup");
  click(actions[1]);
  assert.deepEqual(vals.at(-1), []);
  press($("[data-slot=search]"), "Escape");
  const sel = multi({ defaultValue: ["apple"], clearable: true, searchable: false });
  assert.ok($("[data-slot=clear]", sel.host));
  click($("[data-slot=clear]", sel.host));
  assert.equal($$("[data-slot=chip]", sel.host).length, 0);
  click($("[data-slot=trigger]", sel.host));
  assert.equal($("[data-slot=search]"), null, "searchable=false has no search box");
  const list = $("[role=listbox]");
  list.focus();
  const wrap = $("[data-slot=content]");
  press(list, "ArrowDown");
  assert.ok(wrap);
});
