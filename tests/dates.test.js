import { test } from "node:test";
import assert from "node:assert/strict";
import { h, signal } from "../dist/index.js";
import {
  Calendar, TimeField, TimePicker,
  addMonths, addYears, addDays, monthMatrix, parseDateInput, parseTimeInput, parseTime, formatTime, startOfWeek, localeWeekStart,
  weekdayNames, toISODate, parseISODate, diffDays, compareDay, isBetweenDays, formatDate, resetUI,
} from "../dist/components.js";
import { setup, $, $$, press, click, render, wait, pointer } from "./helpers/ui.js";

const gone = (el, msg) => assert.ok(el === null, msg);
const same = (a, b, msg) => assert.ok(a === b, msg);
const iso = d => toISODate(d);
test.beforeEach(() => { setup(); resetUI(); });

// ------------------------------------------------------------------ date math
test("date math: month clamping, leap years, DST-safe day arithmetic", () => {
  assert.equal(iso(addMonths(new Date(2026, 0, 31), 1)), "2026-02-28");
  assert.equal(iso(addMonths(new Date(2024, 0, 31), 1)), "2024-02-29", "leap year");
  assert.equal(iso(addMonths(new Date(2026, 11, 15), 1)), "2027-01-15");
  assert.equal(iso(addMonths(new Date(2026, 0, 15), -1)), "2025-12-15");
  assert.equal(iso(addMonths(new Date(2026, 5, 15), -25)), "2024-05-15");
  assert.equal(iso(addYears(new Date(2024, 1, 29), 1)), "2025-02-28");
  assert.equal(iso(addDays(new Date(2026, 2, 28), 2)), "2026-03-30");
  assert.equal(diffDays(new Date(2026, 2, 30), new Date(2026, 2, 27)), 3, "across the US DST change");
  assert.equal(diffDays(new Date(2026, 10, 2), new Date(2026, 10, 1)), 1);
  assert.ok(compareDay(new Date(2026, 0, 1, 23), new Date(2026, 0, 1, 1)) === 0, "time of day ignored");
  assert.ok(isBetweenDays(new Date(2026, 0, 5), new Date(2026, 0, 9), new Date(2026, 0, 1)), "order independent");
});

test("monthMatrix: week start, fixed weeks, outside days", () => {
  const dec = monthMatrix(new Date(2026, 11, 1), 0);
  assert.equal(dec.length, 5);
  assert.equal(iso(dec[0][0]), "2026-11-29");
  assert.equal(iso(dec[4][6]), "2027-01-02");
  assert.equal(monthMatrix(new Date(2026, 11, 1), 0, true).length, 6);
  const mon = monthMatrix(new Date(2026, 11, 1), 1);
  assert.equal(mon[0][0].getDay(), 1);
  assert.equal(iso(mon[0][0]), "2026-11-30");
  assert.equal(monthMatrix(new Date(2026, 1, 1), 0).length, 4, "Feb 2026 starts on Sunday: exactly 4 Sunday-start weeks");
  assert.equal(monthMatrix(new Date(2026, 1, 1), 1).length, 5, "...but 5 Monday-start weeks");
  assert.deepEqual(weekdayNames("en-US", 1, "short").slice(0, 2), ["Mon", "Tue"]);
  assert.equal(iso(startOfWeek(new Date(2026, 11, 19), 1)), "2026-12-14");
});

test("parseDateInput follows the locale's field order; rejects impossible dates", () => {
  assert.equal(iso(parseDateInput("12/19/2026", "en-US")), "2026-12-19");
  assert.equal(iso(parseDateInput("19/12/2026", "en-GB")), "2026-12-19");
  assert.equal(iso(parseDateInput("19.12.2026", "de-DE")), "2026-12-19");
  assert.equal(iso(parseDateInput("2026-12-19", "en-US")), "2026-12-19", "ISO always works");
  assert.equal(iso(parseDateInput("1/2/26", "en-US")), "2026-01-02", "two-digit year");
  assert.equal(parseDateInput("02/30/2026", "en-US"), null);
  assert.equal(parseDateInput("13/01/2026", "en-US"), null, "month 13");
  assert.equal(parseDateInput("hello", "en-US"), null);
  assert.equal(parseDateInput("12/19", "en-US"), null);
  assert.equal(parseDateInput("", "en-US"), null);
  assert.equal(parseISODate("2026-02-29"), null);
  assert.equal(iso(parseISODate("2024-02-29")), "2024-02-29");
  assert.equal(localeWeekStart("en-US"), 0);
  assert.equal(localeWeekStart("de-DE"), 1);
});

test("time parsing/formatting", () => {
  assert.deepEqual(parseTimeInput("2:30 pm"), { hour: 14, minute: 30, second: 0 });
  assert.deepEqual(parseTimeInput("2pm"), { hour: 14, minute: 0, second: 0 });
  assert.deepEqual(parseTimeInput("12:05 AM"), { hour: 0, minute: 5, second: 0 });
  assert.deepEqual(parseTimeInput("12:05 PM"), { hour: 12, minute: 5, second: 0 });
  assert.deepEqual(parseTimeInput("23:59:58"), { hour: 23, minute: 59, second: 58 });
  assert.equal(parseTimeInput("13pm"), null);
  assert.equal(parseTimeInput("25:00"), null);
  assert.equal(parseTime("9:05").hour, 9);
  assert.equal(parseTime("24:00"), null);
  assert.equal(formatTime({ hour: 9, minute: 5, second: 3 }), "09:05");
  assert.equal(formatTime({ hour: 9, minute: 5, second: 3 }, true), "09:05:03");
});

// ------------------------------------------------------------------- Calendar
const cal = (props = {}) => render(() => h(Calendar, { locale: "en-US", weekStartsOn: 0, defaultMonth: new Date(2026, 11, 1), ...props }));
const day = (iso, host = document) => $(`button[data-date="${iso}"]`, host);

test("Calendar: structure, ARIA, single selection, controlled month, outside days", () => {
  const picks = [];
  const { host } = cal({ onValueChange: v => picks.push(iso(v)) });
  assert.equal($("[data-slot=title]", host).textContent, "December 2026");
  assert.equal($("table", host).getAttribute("role"), "grid");
  assert.equal($("table", host).getAttribute("aria-labelledby"), $("[data-slot=title]", host).id);
  assert.equal($$("th[scope=col]", host).length, 7);
  assert.equal($$("button[data-date]", host).length, 35, "5 weeks incl. outside days");
  assert.equal(day("2026-11-29", host).hasAttribute("data-outside"), true);
  assert.equal(day("2026-12-19", host).getAttribute("aria-label"), "Saturday, December 19, 2026");
  const today = iso(new Date());
  if (day(today, host)) assert.equal(day(today, host).getAttribute("aria-current"), "date", "today is marked");
  assert.equal(day("2026-12-19", host).hasAttribute("data-weekend"), true);
  click(day("2026-12-10", host));
  assert.deepEqual(picks, ["2026-12-10"]);
  assert.equal(day("2026-12-10", host).closest("td").getAttribute("aria-selected"), "true");
  assert.equal(day("2026-12-10", host).hasAttribute("data-selected"), true);
  click(day("2026-12-11", host));
  assert.equal(day("2026-12-10", host).hasAttribute("data-selected"), false, "uncontrolled selection moves");
});

test("Calendar: prev/next navigation, min/max bounds, disabled days, dropdown caption", () => {
  const months = [];
  const { host } = cal({ min: new Date(2026, 10, 15), max: new Date(2027, 0, 20), onMonthChange: m => months.push(iso(m)), isDateDisabled: d => d.getDay() === 0 });
  const prev = $("[data-slot=prev]", host), next = $("[data-slot=next]", host);
  next.focus();
  assert.equal(prev.getAttribute("aria-label"), "Previous month");
  click(next);
  assert.equal($("[data-slot=title]", host).textContent, "January 2027");
  assert.ok($("[data-slot=next]", host) === next && next.isConnected, "nav buttons persist across month changes (focus is not lost)");
  assert.ok(document.activeElement === next, "focus stays on Next");
  assert.equal(next.disabled, true, "cannot go past max month");
  click(prev); click(prev);
  assert.equal($("[data-slot=title]", host).textContent, "November 2026");
  assert.equal(prev.disabled, true, "cannot go before min month");
  assert.deepEqual(months, ["2027-01-01", "2026-12-01", "2026-11-01"]);
  assert.equal(day("2026-11-10", host).getAttribute("aria-disabled"), "true", "before min");
  assert.equal(day("2026-11-22", host).getAttribute("aria-disabled"), "true", "disabled by predicate (Sunday)");
  const picks = [];
  const c2 = cal({ min: new Date(2026, 11, 5), onValueChange: v => picks.push(iso(v)) });
  click(day("2026-12-04", c2.host)); click(day("2026-12-05", c2.host));
  assert.deepEqual(picks, ["2026-12-05"], "disabled day cannot be selected");

  const dd = cal({ captionLayout: "dropdown", max: new Date(2028, 5, 1) });
  const [monthSel, yearSel] = $$("select", dd.host);
  assert.equal(monthSel.value, "11");
  assert.equal(yearSel.value, "2026");
  monthSel.value = "2"; monthSel.dispatchEvent(new Event("change", { bubbles: true }));
  assert.equal($("[data-slot=title] select[data-part=month]", dd.host).value, "2");
  assert.equal($$("button[data-date]", dd.host)[10].getAttribute("data-date").startsWith("2026-03"), true);
});

test("Calendar: range mode — two clicks, reversed order swaps, hover preview, restart on third click", () => {
  const log = [];
  const { host } = cal({ mode: "range", onValueChange: r => log.push([r.start && iso(r.start), r.end && iso(r.end)]) });
  click(day("2026-12-10", host));
  pointer(day("2026-12-14", host), "pointerenter");
  assert.equal(day("2026-12-12", host).hasAttribute("data-range-preview"), true, "hover preview between start and pointer");
  assert.equal(day("2026-12-16", host).hasAttribute("data-range-preview"), false);
  click(day("2026-12-14", host));
  assert.deepEqual(log.at(-1), ["2026-12-10", "2026-12-14"]);
  assert.equal(day("2026-12-10", host).hasAttribute("data-range-start"), true);
  assert.equal(day("2026-12-14", host).hasAttribute("data-range-end"), true);
  assert.equal(day("2026-12-12", host).hasAttribute("data-range-middle"), true);
  assert.equal(day("2026-12-12", host).closest("td").getAttribute("aria-selected"), "true");
  click(day("2026-12-20", host));
  assert.deepEqual(log.at(-1), ["2026-12-20", null], "third click starts a new range");
  click(day("2026-12-18", host));
  assert.deepEqual(log.at(-1), ["2026-12-18", "2026-12-20"], "earlier second click swaps");
  assert.equal($("table", host).getAttribute("aria-multiselectable"), "true");
});

test("Calendar: multiple mode toggles and honors maxSelections", () => {
  const vals = [];
  const { host } = cal({ mode: "multiple", maxSelections: 2, onValueChange: v => vals.push(v.map(iso)) });
  click(day("2026-12-03", host)); click(day("2026-12-01", host)); click(day("2026-12-09", host));
  assert.deepEqual(vals.at(-1), ["2026-12-01", "2026-12-03"], "sorted, third ignored");
  click(day("2026-12-03", host));
  assert.deepEqual(vals.at(-1), ["2026-12-01"], "toggle off");
});

test("Calendar: multi-month layout, week numbers, renderDay, readOnly", () => {
  const { host } = cal({ numberOfMonths: 2, showWeekNumbers: true, renderDay: (d, st) => `${d.getDate()}${st.today ? "*" : ""}` });
  assert.deepEqual($$("[data-slot=title]", host).map(t => t.textContent), ["December 2026", "January 2027"]);
  assert.equal($$("[data-slot=prev]", host).length, 1);
  assert.equal($$("[data-slot=next]", host).length, 1);
  const today = new Date();
  const todayKey = iso(today);
  if (day(todayKey, host)) assert.equal(day(todayKey, host).textContent, `${today.getDate()}*`);
  assert.ok($$("th[scope=row]", host).length >= 8);
  assert.equal($$("button[data-date]:not([data-outside])", host).length, 31 + 31, "outside days hidden when showing several months");
  const ro = cal({ readOnly: true, onValueChange: () => assert.fail("readOnly") });
  click(day("2026-12-10", ro.host));
});

test("Calendar: keyboard — Home/End, PageUp/Down months, Shift+Page years, clamped to min/max; Enter selects", async () => {
  const picks = [];
  const { host } = cal({ defaultValue: new Date(2026, 11, 16), min: new Date(2026, 5, 1), max: new Date(2027, 5, 30), onValueChange: v => picks.push(iso(v)) });
  const focusedDate = () => document.activeElement.getAttribute("data-date");
  day("2026-12-16", host).focus();
  press(document.activeElement, "Home"); assert.equal(focusedDate(), "2026-12-13");
  press(document.activeElement, "End"); assert.equal(focusedDate(), "2026-12-19");
  press(document.activeElement, "PageDown"); await wait(5);
  assert.equal(focusedDate(), "2027-01-19");
  assert.equal($("[data-slot=title]", host).textContent, "January 2027");
  press(document.activeElement, "PageDown", { shiftKey: true }); await wait(5);
  assert.equal(focusedDate(), "2027-06-30", "clamped to max");
  press(document.activeElement, "PageUp", { shiftKey: true }); await wait(5);
  assert.equal(focusedDate(), "2026-06-30");
  press(document.activeElement, "ArrowUp"); press(document.activeElement, "ArrowUp"); press(document.activeElement, "ArrowUp"); press(document.activeElement, "ArrowUp"); press(document.activeElement, "ArrowUp"); await wait(5);
  assert.equal(focusedDate(), "2026-06-01", "clamped to min");
  assert.equal($$("button[tabindex='0']", host).length, 1, "single roving tab stop");
  click(document.activeElement);
  assert.deepEqual(picks, ["2026-06-01"]);
});

// ------------------------------------------------------------------ TimeField
const tf = (props = {}) => render(() => h(TimeField, { locale: "en-US", ...props }));
const seg = (name, host = document) => $(`[data-segment=${name}]`, host);
const keys = (el, ...ks) => ks.forEach(k => press(el, k));

test("TimeField 24h: typing digits advances segments and emits HH:mm; arrows wrap; Backspace clears", () => {
  const vals = [];
  const { host } = tf({ hourCycle: 24, onValueChange: v => vals.push(v), name: "t", "aria-label": "Start" });
  assert.equal($("[role=group]", host).getAttribute("aria-label"), "Start");
  assert.equal(seg("hour", host).getAttribute("role"), "spinbutton");
  assert.equal(seg("hour", host).textContent, "––");
  seg("hour", host).focus();
  keys(document.activeElement, "1", "4");
  assert.equal(seg("hour", host).textContent, "14");
  assert.ok(document.activeElement === seg("minute", host), "auto-advance after two digits");
  keys(document.activeElement, "3", "0");
  assert.equal(vals.at(-1), "14:30");
  assert.equal($("input[name=t]", host).value, "14:30");
  assert.equal(seg("hour", host).getAttribute("aria-valuenow"), "14");
  seg("hour", host).focus();
  keys(seg("hour", host), "9");
  assert.equal(seg("hour", host).textContent, "09", "digit > 2 completes immediately");
  assert.ok(document.activeElement === seg("minute", host));
  press(seg("minute", host), "ArrowDown", {});
  assert.equal(seg("minute", host).textContent, "29");
  press(seg("hour", host), "ArrowUp"); press(seg("hour", host), "End"); press(seg("hour", host), "ArrowUp");
  assert.equal(seg("hour", host).textContent, "00", "wraps 23 -> 0");
  press(seg("minute", host), "Backspace");
  assert.equal(vals.at(-1), null, "clearing a segment empties the value");
  assert.equal(seg("minute", host).getAttribute("aria-valuetext"), "Empty");
  assert.equal(seg("minute", host).hasAttribute("data-placeholder"), true);
});

test("TimeField 12h with AM/PM, seconds granularity, arrow navigation between segments", () => {
  const vals = [];
  const { host } = tf({ hourCycle: 12, granularity: "second", onValueChange: v => vals.push(v) });
  assert.deepEqual($$("[role=spinbutton]", host).map(s => s.getAttribute("data-segment")), ["hour", "minute", "second", "period"]);
  seg("hour", host).focus();
  keys(document.activeElement, "1", "2");
  keys(seg("minute", host), "0", "5");
  keys(seg("second", host), "5", "9");
  assert.ok(vals.at(-1), "typing the hour fills AM/PM from the clock, so the value is already complete");
  press(seg("period", host), "p");
  assert.equal(vals.at(-1), "12:05:59", "12 PM is 12:xx");
  press(seg("period", host), "a");
  assert.equal(vals.at(-1), "00:05:59", "12 AM is 00:xx");
  keys(seg("hour", host), "1");
  assert.equal(seg("hour", host).textContent, "01", "'1' waits for a possible second digit (10-12)");
  keys(seg("hour", host), "1");
  assert.equal(seg("hour", host).textContent, "11");
  assert.equal(vals.at(-1), "11:05:59");
  press(seg("hour", host), "ArrowUp"); press(seg("hour", host), "ArrowUp");
  assert.equal(seg("hour", host).textContent, "01", "12h hour wraps 12 -> 1");
  press(seg("period", host), "ArrowDown");
  assert.equal(seg("period", host).textContent, "PM");
  seg("minute", host).focus(); press(seg("minute", host), "ArrowLeft");
  assert.ok(document.activeElement === seg("hour", host));
  press(seg("hour", host), "ArrowRight"); press(seg("minute", host), "ArrowRight"); press(seg("second", host), "ArrowRight");
  assert.ok(document.activeElement === seg("period", host));
});

test("TimeField: controlled value sync, minuteStep, disabled/readOnly, min/max invalid flag", () => {
  const value = signal("08:15");
  const { host } = tf({ value, hourCycle: 24, minuteStep: 15, min: "09:00", max: "17:00", onValueChange: v => value.set(v) });
  assert.equal(seg("hour", host).textContent, "08");
  assert.equal(seg("minute", host).textContent, "15");
  assert.equal($("[role=group]", host).hasAttribute("data-invalid"), true, "before min");
  press(seg("minute", host), "ArrowUp");
  assert.equal(value(), "08:30", "step snaps to 15");
  press(seg("hour", host), "ArrowUp");
  assert.equal(value(), "09:30");
  assert.equal($("[role=group]", host).hasAttribute("data-invalid"), false);
  value.set("23:00");
  assert.equal(seg("hour", host).textContent, "23", "external update reflected");
  assert.equal($("[role=group]", host).hasAttribute("data-invalid"), true, "after max");
  value.set(null);
  assert.equal(seg("hour", host).textContent, "––");
  const ro = tf({ defaultValue: "10:00", readOnly: true, hourCycle: 24 });
  press(seg("hour", ro.host), "ArrowUp");
  assert.equal(seg("hour", ro.host).textContent, "10", "readOnly blocks edits");
  const dis = tf({ defaultValue: "10:00", disabled: true, hourCycle: 24 });
  assert.equal(seg("hour", dis.host).getAttribute("aria-disabled"), "true");
  assert.equal(seg("hour", dis.host).getAttribute("tabindex"), "-1");
});

test("TimePicker: field + popup columns set the value; keyboard closes", async () => {
  const vals = [];
  const { host } = render(() => h(TimePicker, { locale: "en-US", hourCycle: 12, minuteStep: 15, defaultValue: "09:30", onValueChange: v => vals.push(v), "aria-label": "Alarm" }));
  assert.equal(seg("hour", host).textContent, "09");
  const trigger = $("[data-slot=trigger]", host);
  click(trigger);
  const pop = $("[role=dialog]");
  assert.ok(pop && !host.contains(pop));
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.deepEqual($$("[role=listbox]", pop).map(l => l.getAttribute("aria-label")), ["Hours", "Minutes", "AM/PM"]);
  assert.equal($$("[role=listbox]", pop)[1].querySelectorAll("[role=option]").length, 4, "minuteStep 15 -> 00/15/30/45");
  const opt = (col, label) => $$("[role=option]", $$("[role=listbox]", pop)[col]).find(o => o.textContent === label);
  assert.equal(opt(0, "09").getAttribute("aria-selected"), "true");
  click(opt(0, "03")); click(opt(1, "45")); click(opt(2, "PM"));
  assert.equal(vals.at(-1), "15:45");
  assert.equal(seg("hour", host).textContent, "03");
  assert.equal(seg("period", host).textContent, "PM");
  assert.equal(opt(1, "45").getAttribute("aria-selected"), "true", "options reflect the new value");
  press(opt(1, "45"), "Enter");
  gone($("[role=dialog]"), "Enter closes");
  same(document.activeElement, trigger, "focus returns to the trigger");
});
