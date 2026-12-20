import { test } from "node:test";
import assert from "node:assert/strict";
import { h, signal } from "../dist/index.js";
import { DatePicker, DateTimePicker, DateRangePicker, toISODate, resetUI } from "../dist/components.js";
import { setup, $, $$, press, click, render, wait, typeInto, blur } from "./helpers/ui.js";

const gone = (el, msg) => assert.ok(el === null, msg);
const same = (a, b, msg) => assert.ok(a === b, msg);
const iso = d => (d ? toISODate(d) : d);
test.beforeEach(() => { setup(); resetUI(); });
const popup = () => $("[role=dialog]");
const day = (s, root = document) => $(`button[data-date="${s}"]`, root);

// ----------------------------------------------------------------- DatePicker
test("DatePicker: typed input commits on blur/Enter in the locale's order; bad text reverts", () => {
  const vals = [], invalid = [];
  const { host } = render(() => h(DatePicker, {
    locale: "en-US", defaultValue: new Date(2026, 11, 19), min: new Date(2026, 0, 1), max: new Date(2027, 11, 31),
    onValueChange: v => vals.push(iso(v)), onInvalidInput: t => invalid.push(t), name: "when",
  }));
  const input = $("input[type=text]", host);
  assert.equal(input.value, "12/19/2026");
  assert.equal($("input[type=hidden][name=when]", host).value, "2026-12-19");
  typeInto(input, "1/5/2027"); blur(input);
  assert.deepEqual(vals, ["2027-01-05"]);
  assert.equal(input.value, "01/05/2027", "normalised after commit");
  assert.equal($("input[type=hidden]", host).value, "2027-01-05");
  typeInto(input, "02/30/2027"); blur(input);
  assert.equal(input.value, "01/05/2027", "impossible date reverts");
  typeInto(input, "12/31/2030"); blur(input);
  assert.equal(input.value, "01/05/2027", "after max reverts");
  typeInto(input, "12/31/2025"); blur(input);
  assert.deepEqual(invalid, ["02/30/2027", "12/31/2030", "12/31/2025"]);
  typeInto(input, "3/4/2027"); press(input, "Enter");
  assert.equal(vals.at(-1), "2027-03-04", "Enter commits");
  typeInto(input, ""); blur(input);
  assert.equal(vals.at(-1), null, "empty clears");
  assert.equal($("input[type=hidden]", host).value, "");
});

test("DatePicker: opens from the button and ArrowDown, picks a day, closes, returns focus", async () => {
  const vals = [];
  const { host } = render(() => h(DatePicker, { locale: "en-US", defaultValue: new Date(2026, 11, 19), onValueChange: v => vals.push(iso(v)), "aria-label": "Birthday" }));
  const input = $("input[type=text]", host), trigger = $("[data-slot=trigger]", host);
  assert.equal(input.getAttribute("aria-label"), "Birthday");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  click(trigger);
  const pop = popup();
  assert.ok(pop && !host.contains(pop));
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.equal(trigger.getAttribute("aria-controls"), pop.id);
  assert.equal($("[data-slot=title]", pop).textContent, "December 2026", "calendar opens on the value's month");
  same(document.activeElement, day("2026-12-19", pop), "focus lands on the selected day");
  click(day("2026-12-24", pop));
  assert.deepEqual(vals, ["2026-12-24"]);
  gone(popup(), "closes after choosing a day");
  assert.equal(input.value, "12/24/2026");
  same(document.activeElement, trigger, "focus returns to what opened it");
  input.focus(); press(input, "ArrowDown");
  assert.ok(popup());
  press(document.activeElement, "Escape");
  gone(popup());
  same(document.activeElement, input);
});

test("DatePicker: outside press closes, closeOnSelect=false keeps open, clearable, disabled, controlled", async () => {
  const value = signal(new Date(2026, 5, 10));
  const { host } = render(() => h(DatePicker, { locale: "en-US", value, onValueChange: v => value.set(v), closeOnSelect: false, clearable: true }));
  click($("[data-slot=trigger]", host));
  click(day("2026-06-12", popup()));
  assert.equal(iso(value()), "2026-06-12");
  assert.ok(popup(), "stays open");
  await wait(5);
  document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  gone(popup(), "outside pointerdown closes");
  assert.equal($("input[type=text]", host).value, "06/12/2026");
  click($("[data-slot=clear]", host));
  assert.equal(value(), null);
  assert.equal($("input[type=text]", host).value, "");
  assert.equal($("[data-slot=clear]", host), null, "clear hides when empty");
  value.set(new Date(2026, 0, 2));
  assert.equal($("input[type=text]", host).value, "01/02/2026", "external update");
  const d = render(() => h(DatePicker, { disabled: true, defaultValue: new Date(2026, 0, 2) }));
  assert.equal($("input[type=text]", d.host).disabled, true);
  click($("[data-slot=trigger]", d.host));
  gone(popup(), "disabled picker never opens");
});

test("DatePicker: custom format/parse functions and isDateDisabled", () => {
  const picks = [];
  const { host } = render(() => h(DatePicker, {
    locale: "en-US", defaultValue: new Date(2026, 11, 19), format: d => `D${d.getDate()}`, parse: t => (/^D(\d+)$/.test(t) ? new Date(2026, 11, +t.slice(1)) : null),
    isDateDisabled: d => d.getDate() === 25, onValueChange: v => picks.push(iso(v)),
  }));
  const input = $("input[type=text]", host);
  assert.equal(input.value, "D19");
  typeInto(input, "D5"); blur(input);
  assert.deepEqual(picks, ["2026-12-05"]);
  typeInto(input, "D25"); blur(input);
  assert.deepEqual(picks, ["2026-12-05"], "disabled date rejected when typed");
  click($("[data-slot=trigger]", host));
  assert.equal(day("2026-12-25", popup()).getAttribute("aria-disabled"), "true");
});

// -------------------------------------------------------------- DateTimePicker
test("DateTimePicker: day keeps the chosen time, time edits update the value, typed datetime parses", async () => {
  const vals = [];
  const { host } = render(() => h(DateTimePicker, {
    locale: "en-US", hourCycle: 12, defaultValue: new Date(2026, 11, 19, 9, 5), name: "at", onValueChange: v => vals.push(v && `${iso(v)} ${String(v.getHours()).padStart(2, "0")}:${String(v.getMinutes()).padStart(2, "0")}`),
  }));
  const input = $("input[type=text]", host);
  assert.equal(input.value, "12/19/2026, 09:05 AM");
  assert.equal($("input[type=hidden][name=at]", host).value, "2026-12-19T09:05");
  click($("[data-slot=trigger]", host));
  const pop = popup();
  assert.ok($("[data-segment=hour]", pop), "time field inside the popup");
  click(day("2026-12-22", pop));
  assert.equal(vals.at(-1), "2026-12-22 09:05", "date change keeps time");
  assert.ok(popup(), "stays open for time entry");
  const hour = $("[data-segment=hour]", pop);
  hour.focus();
  press(hour, "1"); press(hour, "1");
  assert.equal(vals.at(-1), "2026-12-22 11:05", "time edit keeps date");
  press($("[data-segment=period]", pop), "p");
  assert.equal(vals.at(-1), "2026-12-22 23:05");
  assert.equal(input.value, "12/22/2026, 11:05 PM");
  click($(".done, [data-slot=done]", pop));
  gone(popup());
  typeInto(input, "01/02/2027 2:30 pm"); blur(input);
  assert.equal(vals.at(-1), "2027-01-02 14:30");
  assert.equal(input.value, "01/02/2027, 02:30 PM");
  assert.equal($("input[type=hidden]", host).value, "2027-01-02T14:30");
  typeInto(input, "01/02/2027 25:99"); blur(input);
  assert.equal(input.value, "01/02/2027, 02:30 PM", "bad time reverts");
  typeInto(input, "03/04/2027"); blur(input);
  assert.equal(vals.at(-1), "2027-03-04 14:30", "date only keeps the existing time");
});

test("DateTimePicker: no value yet — defaultTime applies when the first day is chosen", () => {
  const vals = [];
  const { host } = render(() => h(DateTimePicker, { locale: "en-US", hourCycle: 24, defaultTime: "13:45", onValueChange: v => vals.push(v) }));
  click($("[data-slot=trigger]", host));
  click(day("2026-12-10", popup()));
  assert.equal(vals.at(-1).getHours(), 13);
  assert.equal(vals.at(-1).getMinutes(), 45);
  assert.equal($("input[type=text]", host).value, "12/10/2026, 13:45");
});

// -------------------------------------------------------------- DateRangePicker
test("DateRangePicker: pick a range in the popup (two months), closes when complete; typed inputs; hidden fields", async () => {
  const vals = [];
  const { host } = render(() => h(DateRangePicker, { locale: "en-US", name: "stay", onValueChange: v => vals.push([iso(v.start), iso(v.end)]), clearable: true }));
  const [start, end] = $$("input[type=text]", host);
  assert.equal(start.getAttribute("aria-label"), "Start date");
  assert.equal(end.getAttribute("aria-label"), "End date");
  click($("[data-slot=trigger]", host));
  const pop = popup();
  assert.equal($$("[data-slot=title]", pop).length, 2, "two months by default");
  const [t0, t1] = $$("[data-slot=title]", pop).map(t => t.textContent);
  click(day("2026-12-10", pop));
  assert.ok(popup(), "still open after the first click");
  click(day("2026-12-14", pop));
  gone(popup(), "closes when the range is complete");
  assert.deepEqual(vals.at(-1), ["2026-12-10", "2026-12-14"]);
  assert.equal(start.value, "12/10/2026");
  assert.equal(end.value, "12/14/2026");
  assert.equal($("input[type=hidden][name=stay_start]", host).value, "2026-12-10");
  assert.equal($("input[type=hidden][name=stay_end]", host).value, "2026-12-14");
  assert.ok(t0 && t1);
  typeInto(end, "12/31/2026"); blur(end);
  assert.deepEqual(vals.at(-1), ["2026-12-10", "2026-12-31"]);
  typeInto(start, "01/01/2027"); blur(start);
  assert.deepEqual(vals.at(-1), ["2027-01-01", null], "a start after the end drops the end");
  assert.equal(end.value, "");
  click($("[data-slot=clear]", host));
  assert.deepEqual(vals.at(-1), [null, null]);
});

test("DateRangePicker: presets set the range and respect closeOnSelect", () => {
  const vals = [];
  const presets = [
    { label: "Last 7 days", value: () => ({ start: new Date(2026, 11, 12), end: new Date(2026, 11, 19) }) },
    { label: "Dec", value: { start: new Date(2026, 11, 1), end: new Date(2026, 11, 31) } },
  ];
  const { host } = render(() => h(DateRangePicker, { locale: "en-US", presets, onValueChange: v => vals.push([iso(v.start), iso(v.end)]), numberOfMonths: 1 }));
  click($("[data-slot=trigger]", host));
  const buttons = $$("[data-slot=preset]", popup());
  assert.deepEqual(buttons.map(b => b.textContent), ["Last 7 days", "Dec"]);
  click(buttons[0]);
  assert.deepEqual(vals.at(-1), ["2026-12-12", "2026-12-19"]);
  gone(popup());
  assert.equal($$("input[type=text]", host)[0].value, "12/12/2026");
});

test("layers close when focus moves elsewhere (Tab away / focusing another control) but not while focus stays inside", async () => {
  const { host } = render(() => [
    h(DatePicker, { locale: "en-US", defaultValue: new Date(2026, 5, 10) }),
    h("button", { id: "other" }, "other"),
  ]);
  click($("[data-slot=trigger]", host));
  await wait(5);
  assert.ok(popup());
  day("2026-06-12", popup()).focus();
  $("[data-slot=input]", host).focus();
  assert.ok(popup(), "focus moving between the popup, the input and the trigger keeps it open");
  $("[data-slot=trigger]", host).focus();
  assert.ok(popup());
  $("#other", host).focus();
  gone(popup(), "focus leaving closes the popup");
  assert.equal($("[data-slot=trigger]", host).getAttribute("aria-expanded"), "false");
});
