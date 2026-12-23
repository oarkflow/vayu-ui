import { test } from "node:test";
import assert from "node:assert/strict";
import { h, signal } from "../dist/index.js";
import {
  Dialog, AlertDialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription, DialogClose,
  Popover, PopoverTrigger, PopoverContent, PopoverAnchor,
  Tooltip, TooltipTrigger, TooltipContent,
  Menu, MenuTrigger, MenuContent, MenuItem, MenuCheckboxItem, MenuRadioGroup, MenuRadioItem, MenuSeparator,
  Select, SelectTrigger, SelectValue, SelectContent, SelectOption,
  createToaster, Toaster, resetUI,
} from "../dist/components.js";
import { setup, wait, $, $$, press, click, pointerdown, render } from "./helpers/ui.js";

// Never hand DOM nodes to assert.equal: on failure Node deep-inspects the whole document (huge memory).
const gone = (el, msg) => assert.ok(el === null, msg);
test.beforeEach(() => { setup(); resetUI(); });
const same = (a, b, msg) => assert.ok(a === b, msg);

// ------------------------------------------------------------------ Dialog
const dialogView = (props = {}, contentProps = {}) => h(Dialog, props, () => [
  h(DialogTrigger, null, "Open"),
  h(DialogContent, contentProps, () => [
    h(DialogTitle, null, "Settings"), h(DialogDescription, null, "Adjust things"),
    h("input", { id: "first" }), h(DialogClose, null, "Close"),
  ]),
]);

test("Dialog: aria wiring, focus trap + restore, Escape, scroll lock, aria-hidden cleanup", async () => {
  const changes = [];
  const { host } = render(() => dialogView({ onOpenChange: v => changes.push(v) }));
  const trigger = $("button", host);
  gone($("[role=dialog]"));
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  trigger.focus();
  click(trigger);
  const dlg = $("[role=dialog]");
  assert.ok(dlg, "dialog portalled into body");
  assert.ok(!host.contains(dlg));
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.equal(dlg.getAttribute("aria-modal"), "true");
  assert.equal(dlg.getAttribute("aria-labelledby"), $("h2", dlg).id);
  assert.equal(dlg.getAttribute("aria-describedby"), $("p", dlg).id);
  assert.equal(dlg.hasAttribute("aria-label"), false);
  same(document.activeElement, $("#first"), "focus moves inside");
  assert.equal(document.body.style.overflow, "hidden");
  assert.equal(host.getAttribute("aria-hidden"), "true");
  // Tab wraps inside
  const close = $$("button", dlg).at(-1);
  close.focus();
  assert.equal(press(close, "Tab").defaultPrevented, true);
  same(document.activeElement, $("#first"));
  press(document.activeElement, "Escape");
  gone($("[role=dialog]"));
  assert.deepEqual(changes, [true, false]);
  same(document.activeElement, trigger, "focus restored");
  assert.equal(document.body.style.overflow, "");
  assert.equal(host.hasAttribute("aria-hidden"), false);
});

test("Dialog: overlay click + DialogClose; AlertDialog is not overlay-dismissable; non-modal skips lock", () => {
  const { host } = render(() => [
    dialogView({ defaultOpen: true }, { overlayClass: "ov" }),
  ]);
  assert.ok($("[role=dialog]"));
  assert.equal($("[data-slot=overlay]").getAttribute("class"), "ov");
  $("[data-slot=overlay]").dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  gone($("[role=dialog]"), "overlay mousedown closes");
  click($("button", host));
  click($$("button", $("[role=dialog]")).at(-1));
  gone($("[role=dialog]"), "DialogClose closes");
  document.body.innerHTML = "";

  const alert = render(() => h(AlertDialog, { defaultOpen: true }, () => h(DialogContent, { label: "Confirm" }, () => h(DialogClose, null, "No"))));
  const ad = $("[role=alertdialog]");
  assert.equal(ad.getAttribute("aria-label"), "Confirm");
  $("[data-slot=overlay]").dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  assert.ok($("[role=alertdialog]"), "overlay click ignored");
  click($("button", ad));
  gone($("[role=alertdialog]"));
  alert.dispose();

  const nm = render(() => h(Dialog, { defaultOpen: true, modal: false }, () => h(DialogContent, null, "x")));
  assert.equal(document.body.style.overflow, "");
  assert.equal($("[role=dialog]").getAttribute("aria-modal"), "false");
  nm.dispose();
});

test("Dialog: controlled open + disposal removes portal and restores page", () => {
  const open = signal(false);
  const { dispose } = render(() => h(Dialog, { open, onOpenChange: v => open.set(v) }, () => h(DialogContent, null, "body")));
  gone($("[role=dialog]"));
  open.set(true);
  assert.equal($("[role=dialog]").textContent, "body");
  assert.equal(document.body.style.overflow, "hidden");
  dispose();
  gone($("[role=dialog]"));
  assert.equal(document.body.style.overflow, "");
});

// ----------------------------------------------------------------- Popover
test("Popover: toggle, positioned portal, outside click, Escape, focus return, anchor", async () => {
  const { host } = render(() => h(Popover, null, () => [
    h(PopoverAnchor, { id: "anchor" }, h(PopoverTrigger, null, "Go")),
    h(PopoverContent, { label: "Pop" }, () => h("button", { id: "inner" }, "in")),
  ]));
  const trigger = $("[aria-haspopup=dialog]", host);
  trigger.focus();
  click(trigger);
  const pop = $("[role=dialog]");
  assert.ok(pop && !host.contains(pop));
  assert.equal(pop.getAttribute("aria-label"), "Pop");
  assert.equal(trigger.getAttribute("aria-controls"), pop.id);
  assert.match(pop.style.transform, /translate\(/);
  assert.equal(pop.getAttribute("data-placement"), "bottom");
  same(document.activeElement, $("#inner"));
  await wait(5);
  pointerdown($("#inner"));
  assert.ok($("[role=dialog]"), "inside pointerdown keeps it open");
  pointerdown(document.body);
  gone($("[role=dialog]"), "outside closes");
  same(document.activeElement, trigger);
  click(trigger);
  press(document.activeElement, "Escape");
  gone($("[role=dialog]"));
});

// ----------------------------------------------------------------- Tooltip
test("Tooltip: focus shows, aria-describedby, Escape hides, delays respected, disabled", async () => {
  const { host } = render(() => h(Tooltip, { openDelay: 15, closeDelay: 0 }, () => [
    h(TooltipTrigger, null, h("button", { id: "t" }, "Hover")),
    h(TooltipContent, null, "Helpful"),
  ]));
  const t = $("#t", host);
  assert.equal(t.getAttribute("data-slot"), "trigger", "attaches to the child, no wrapper");
  t.dispatchEvent(new Event("pointerenter"));
  gone($("[role=tooltip]"), "not before the delay");
  await wait(40);
  const tip = $("[role=tooltip]");
  assert.equal(tip.textContent, "Helpful");
  assert.equal(t.getAttribute("aria-describedby"), tip.id);
  t.dispatchEvent(new Event("pointerleave"));
  await wait(5);
  gone($("[role=tooltip]"));
  t.dispatchEvent(new Event("focusin"));
  assert.ok($("[role=tooltip]"), "keyboard focus opens immediately");
  press(t, "Escape");
  gone($("[role=tooltip]"));
  assert.equal(t.hasAttribute("aria-describedby"), false);
});

test("Tooltip: disabled never opens", async () => {
  const { host } = render(() => h(Tooltip, { disabled: true, openDelay: 0 }, () => [
    h(TooltipTrigger, null, h("button", { id: "t" }, "x")), h(TooltipContent, null, "no"),
  ]));
  $("#t", host).dispatchEvent(new Event("focusin"));
  await wait(5);
  gone($("[role=tooltip]"));
});

// -------------------------------------------------------------------- Menu
test("Menu: keyboard open, arrows, typeahead, select closes + restores focus, disabled skipped", () => {
  const picked = [];
  const { host } = render(() => h(Menu, null, () => [
    h(MenuTrigger, null, "Actions"),
    h(MenuContent, null, () => [
      h(MenuItem, { onSelect: () => picked.push("copy") }, "Copy"),
      h(MenuItem, { disabled: true, onSelect: () => picked.push("never") }, "Cut"),
      h(MenuSeparator, {}),
      h(MenuItem, { onSelect: () => picked.push("paste") }, "Paste"),
      h(MenuItem, { onSelect: e => { picked.push("keep"); e.preventDefault(); } }, "Keep open"),
    ]),
  ]));
  const trigger = $("button", host);
  trigger.focus();
  press(trigger, "ArrowDown");
  const menu = $("[role=menu]");
  assert.ok(menu);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  const items = $$("[role=menuitem]", menu);
  same(document.activeElement, items[0], "first item focused");
  press(items[0], "ArrowDown");
  same(document.activeElement, items[2], "disabled Cut skipped");
  press(items[2], "ArrowUp");
  same(document.activeElement, items[0]);
  press(items[0], "ArrowUp");
  same(document.activeElement, items[3], "wraps");
  press(items[3], "p");
  same(document.activeElement, items[2], "typeahead");
  press(items[2], "Enter");
  gone($("[role=menu]"), "closes after select");
  assert.deepEqual(picked, ["paste"]);
  same(document.activeElement, trigger);
  click(trigger);
  const again = $$("[role=menuitem]", $("[role=menu]"));
  click(again[3]);
  assert.ok($("[role=menu]"), "preventDefault keeps it open");
  press(document.activeElement, "Escape");
  gone($("[role=menu]"));
  press(trigger, "ArrowUp");
  const last = $$("[role=menuitem]", $("[role=menu]")).at(-1);
  same(document.activeElement, last, "ArrowUp opens on last item");
  press(last, "Tab");
  gone($("[role=menu]"), "Tab closes");
});

test("Menu: checkbox and radio items keep the menu open and manage state", () => {
  const checks = [], radios = [];
  render(() => h(Menu, { defaultOpen: true }, () => [
    h(MenuTrigger, null, "View"),
    h(MenuContent, null, () => [
      h(MenuCheckboxItem, { defaultChecked: true, onCheckedChange: v => checks.push(v) }, "Grid"),
      h(MenuRadioGroup, { defaultValue: "a", onValueChange: v => radios.push(v) }, () => [
        h(MenuRadioItem, { value: "a" }, "A"), h(MenuRadioItem, { value: "b" }, "B"),
      ]),
    ]),
  ]));
  const cb = $("[role=menuitemcheckbox]");
  assert.equal(cb.getAttribute("aria-checked"), "true");
  click(cb);
  assert.equal(cb.getAttribute("aria-checked"), "false");
  assert.deepEqual(checks, [false]);
  assert.ok($("[role=menu]"), "stays open");
  const [ra, rb] = $$("[role=menuitemradio]");
  assert.equal(ra.getAttribute("aria-checked"), "true");
  click(rb);
  assert.equal(ra.getAttribute("aria-checked"), "false");
  assert.equal(rb.getAttribute("aria-checked"), "true");
  assert.deepEqual(radios, ["b"]);
  assert.equal($("[role=group]").getAttribute("role"), "group");
});

// ------------------------------------------------------------------ Select
const selectView = (props = {}) => h(Select, { name: "fruit", placeholder: "Pick…", ...props }, () => [
  h(SelectTrigger, null, () => h(SelectValue, {})),
  h(SelectContent, null, () => [
    h(SelectOption, { value: "apple" }, "Apple"), h(SelectOption, { value: "pear", disabled: true }, "Pear"),
    h(SelectOption, { value: "banana" }, "Banana"),
  ]),
]);

test("Select: placeholder, open/choose, value label, form input, aria", async () => {
  const changes = [];
  const { host } = render(() => selectView({ onValueChange: v => changes.push(v) }));
  const trigger = $("[role=combobox]", host);
  assert.equal(trigger.textContent, "Pick…");
  assert.equal(trigger.getAttribute("data-placeholder"), "");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  const list = $("[role=listbox]");
  assert.equal(list.hidden, true);
  click(trigger);
  assert.equal(list.hidden, false);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.equal(trigger.getAttribute("aria-controls"), list.id);
  const options = $$("[role=option]", list);
  same(document.activeElement, options[0], "first option focused when nothing selected");
  press(options[0], "ArrowDown");
  same(document.activeElement, options[2], "disabled Pear skipped");
  press(options[2], "Enter");
  assert.deepEqual(changes, ["banana"]);
  assert.equal(list.hidden, true);
  await wait(2);
  assert.equal(trigger.textContent, "Banana");
  assert.equal(trigger.hasAttribute("data-placeholder"), false);
  assert.equal(options[2].getAttribute("aria-selected"), "true");
  assert.equal($("input[type=hidden][name=fruit]", host).value, "banana");
  same(document.activeElement, trigger, "focus returns to trigger");
  click(options[1]);
  assert.deepEqual(changes, ["banana"], "disabled option ignored");
});

test("Select: opens on keyboard focusing the selected option, closed typeahead, items prop labels", async () => {
  const { host } = render(() => selectView({ defaultValue: "banana", items: [{ value: "banana", label: "Banana" }] }));
  const trigger = $("[role=combobox]", host);
  assert.equal(trigger.textContent, "Banana");
  await wait(2);
  press(trigger, "a");
  await wait(2);
  assert.equal(trigger.textContent, "Apple", "typeahead changes value while closed");
  press(trigger, "ArrowDown");
  const sel = $$("[role=option]").find(o => o.getAttribute("aria-selected") === "true");
  assert.equal(sel.textContent, "Apple");
  same(document.activeElement, sel);
  press(document.activeElement, "Escape");
  assert.equal($("[role=listbox]").hidden, true);
});

test("Select: disabled trigger cannot open; controlled value", () => {
  const value = signal("apple");
  const { host } = render(() => selectView({ value, onValueChange: v => value.set(v), disabled: true }));
  const trigger = $("[role=combobox]", host);
  assert.equal(trigger.disabled, true);
  click(trigger);
  assert.equal($("[role=listbox]").hidden, true);
  value.set("banana");
  assert.equal($$("[role=option]").find(o => o.textContent === "Banana").getAttribute("aria-selected"), "true");
});

// ------------------------------------------------------------------- Toast
test("Toaster: roles, auto-dismiss, action, variants, max, promise, escape", async () => {
  const toaster = createToaster({ duration: 25, max: 2 });
  render(() => h(Toaster, { toaster, label: "Alerts" }));
  const region = $("[role=region]");
  assert.equal(region.getAttribute("aria-label"), "Alerts");
  toaster.success("Saved", { duration: 1000 });
  assert.equal($("li").getAttribute("role"), "status");
  assert.equal($("li").getAttribute("data-variant"), "success");
  toaster.error("Failed");
  assert.equal($$("li")[1].getAttribute("role"), "alert");
  assert.equal($$("li")[1].getAttribute("aria-live"), "assertive");
  toaster.info("Third", { duration: 1000 });
  assert.equal($$("li").length, 2, "max enforced (oldest dropped)");
  assert.equal($$("li")[0].textContent.includes("Saved"), false);
  await wait(60);
  assert.equal($$("li").length, 1, "auto-dismiss ran; sticky-duration toast remains");
  const acted = [];
  toaster.toast({ title: "Undo?", duration: 0, action: { label: "Undo", onClick: () => acted.push(1) } });
  click($("[data-slot=action]"));
  assert.deepEqual(acted, [1]);
  assert.equal($$("li").some(l => l.textContent.includes("Undo?")), false, "action dismisses");
  toaster.dismiss();
  assert.equal($$("li").length, 0);
  const done = toaster.promise(Promise.resolve(1), { loading: "Working", success: v => `Done ${v}`, error: "Nope" });
  assert.equal($("li").getAttribute("data-variant"), "loading");
  await done; await wait(2);
  assert.equal($$("li").length, 1);
  assert.equal($("li").getAttribute("data-variant"), "success");
  assert.match($("li").textContent, /Done 1/);
  press(region, "Escape");
  assert.equal($$("li").length, 0);
});

test("Toaster: hovering pauses auto-dismiss, including toasts added while paused", async () => {
  const toaster = createToaster({ duration: 1000 });
  render(() => h(Toaster, { toaster }));
  toaster.pause();
  toaster.toast({ title: "A", duration: 20 });
  await wait(50);
  assert.equal($$("li").length, 1, "paused: still here");
  toaster.resume();
  await wait(1100);
  assert.equal($$("li").length, 0, "resumed: dismissed after remaining time (min 1s)");
});

test("Dialog returns focus to its trigger even when the trigger was never focused (Safari click behaviour)", async () => {
  setup();
  render(() => h(Dialog, null, () => [
    h(DialogTrigger, null, "Open"),
    h(DialogContent, null, () => [h(DialogTitle, null, "T"), h(DialogClose, null, "Close")]),
  ]));
  const trigger = $('[data-slot="trigger"]');
  // Safari/WebKit: a mouse click activates the button without focusing it.
  document.body.focus?.();
  click(trigger);
  await wait();
  assert.ok($('[role="dialog"]'));
  assert.notEqual(document.activeElement, trigger);
  click($('[data-slot="close"]'));
  await wait(20);
  assert.equal($('[role="dialog"]'), null);
  assert.equal(document.activeElement, trigger, "focus restored to the trigger, not the body");
});
