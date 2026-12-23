import { test } from "node:test";
import assert from "node:assert/strict";
import { h, signal } from "../dist/index.js";
import {
  Pagination, paginationRange, VirtualList, DataTable, compareValues,
  Drawer, DrawerTrigger, DrawerContent, DrawerTitle, DrawerClose,
} from "../dist/components.js";
import { renderToString } from "../dist/index.js";
import { setup, render, wait, $, $$, click, press } from "./helpers/ui.js";

// Server rendering must run before any test installs a DOM.
test("DataTable renders on the server", async () => {
  const html = await renderToString(() => h(DataTable, { columns: [{ key: "name", header: "Name", sortable: true }], rows: [{ name: "a" }, { name: "b" }] }));
  assert.match(html, /<table/);
  assert.match(html, /aria-sort="none"/);
  assert.equal((html.match(/<tr/g) || []).length, 3);
});

test("paginationRange: constant width, ellipses and edges", () => {
  assert.deepEqual(paginationRange(1, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(paginationRange(1, 20), [1, 2, 3, 4, 5, "ellipsis-end", 20]);
  assert.deepEqual(paginationRange(10, 20), [1, "ellipsis-start", 9, 10, 11, "ellipsis-end", 20]);
  assert.deepEqual(paginationRange(20, 20), [1, "ellipsis-start", 16, 17, 18, 19, 20]);
  assert.deepEqual(paginationRange(5, 20, 0, 1), [1, "ellipsis-start", 5, "ellipsis-end", 20]);
  assert.deepEqual(paginationRange(1, 0), []);
  for (let p = 1; p <= 20; p++) assert.equal(paginationRange(p, 20).length, 7, "constant slots on page " + p);
  assert.deepEqual(paginationRange(99, 5), [1, 2, 3, 4, 5], "out of range pages are clamped");
});

test("Pagination: aria, controlled/uncontrolled paging and disabled edges", async () => {
  setup();
  const seen = [];
  const { host } = render(() => h(Pagination, { pageCount: 10, defaultPage: 1, onPageChange: p => seen.push(p) }));
  const nav = $("nav", host);
  assert.equal(nav.getAttribute("aria-label"), "Pagination");
  assert.equal($('[aria-current="page"]', host).textContent, "1");
  assert.equal($('[data-slot="previous"]', host).disabled, true);
  click($('[data-slot="next"]', host));
  await wait();
  assert.deepEqual(seen, [2]);
  assert.equal($('[aria-current="page"]', host).textContent, "2");
  click($$('[data-slot="page"]', host).find(b => b.textContent === "5"));
  await wait();
  assert.equal($('[aria-current="page"]', host).textContent, "5");
  assert.equal($$('[data-slot="page"]', host).find(b => b.textContent === "5").getAttribute("aria-label"), "Page 5");
});

test("Pagination: controlled page follows the prop and does not self-update", async () => {
  setup();
  const page = signal(3);
  const { host } = render(() => h(Pagination, { page, pageCount: 6, onPageChange: () => {} }));
  click($('[data-slot="next"]', host));
  await wait();
  assert.equal($('[aria-current="page"]', host).textContent, "3", "parent owns state");
  page.set(6);
  await wait();
  assert.equal($('[aria-current="page"]', host).textContent, "6");
  assert.equal($('[data-slot="next"]', host).disabled, true);
});

test("Pagination renders nothing but the nav for zero pages", async () => {
  setup();
  const { host } = render(() => h(Pagination, { pageCount: 0 }));
  assert.equal($$("button", host).length, 0);
});

const people = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: "User " + String(25 - i).padStart(2, "0"), age: 20 + (i * 7) % 30 }));
const columns = [
  { key: "name", header: "Name", sortable: true },
  { key: "age", header: "Age", sortable: true, align: "end" },
  { key: "id", header: "Id" },
];

test("compareValues: nullish last, numeric, natural text", () => {
  const sorted = [10, null, 2, undefined, 1].sort(compareValues);
  assert.deepEqual(sorted, [1, 2, 10, null, undefined]);
  assert.ok(compareValues("item 2", "item 10") < 0, "natural order");
  assert.ok(compareValues(new Date(1), new Date(2)) < 0);
});

test("DataTable: semantic markup, sorting cycle, aria-sort and stable order", async () => {
  setup();
  const changes = [];
  const rows = [{ id: 1, name: "b", age: 3 }, { id: 2, name: "a", age: 3 }, { id: 3, name: "c", age: 1 }];
  const { host } = render(() => h(DataTable, { columns, rows, getRowKey: r => r.id, caption: "People", onSortChange: s => changes.push(s) }));
  await wait();
  const names = () => $$("tbody tr", host).map(tr => tr.children[0].textContent);
  assert.equal($("caption", host).textContent, "People");
  assert.equal($$("th", host).every(th => th.getAttribute("scope") === "col"), true);
  assert.deepEqual(names(), ["b", "a", "c"]);
  const ageHeader = $$("th", host)[1];
  assert.equal(ageHeader.getAttribute("aria-sort"), "none");
  assert.equal($$("th", host)[2].getAttribute("aria-sort"), null, "non-sortable column has no aria-sort");
  click($("button", ageHeader));
  await wait();
  assert.deepEqual(names(), ["c", "b", "a"], "ascending, ties keep original order");
  assert.equal(ageHeader.getAttribute("aria-sort"), "ascending");
  click($("button", ageHeader));
  await wait();
  assert.deepEqual(names(), ["b", "a", "c"], "descending, ties keep original order");
  assert.equal(ageHeader.getAttribute("aria-sort"), "descending");
  click($("button", ageHeader));
  await wait();
  assert.deepEqual(names(), ["b", "a", "c"], "third click clears sorting");
  assert.deepEqual(changes, [{ key: "age", direction: "asc" }, { key: "age", direction: "desc" }, null]);
  assert.deepEqual(rows.map(r => r.name), ["b", "a", "c"], "input array never mutated");
});

test("DataTable: sorting reuses row DOM when getRowKey is given", async () => {
  setup();
  const { host } = render(() => h(DataTable, { columns, rows: people.slice(0, 5), getRowKey: r => r.id }));
  await wait();
  const before = $$("tbody tr", host);
  click($("th button", host));
  await wait();
  const after = $$("tbody tr", host);
  assert.equal(after.length, before.length);
  assert.ok(after.every(tr => before.includes(tr)), "same <tr> elements, reordered");
});

test("DataTable: pagination, page reset on sort, empty state and custom cells", async () => {
  setup();
  const { host } = render(() => h(DataTable, {
    columns: [{ key: "name", header: "Name", sortable: true, cell: v => h("b", null, v) }, columns[1]],
    rows: people, getRowKey: r => r.id, pageSize: 10, empty: "Nothing",
  }));
  await wait();
  assert.equal($$("tbody tr", host).length, 10);
  assert.equal($("tbody td b", host).textContent, "User 25");
  click($('[data-slot="next"]', host));
  await wait();
  assert.equal($$("tbody tr", host).length, 10);
  click($('[data-slot="next"]', host));
  await wait();
  assert.equal($$("tbody tr", host).length, 5, "last page holds the remainder");
  click($("th button", host));
  await wait();
  assert.equal($('[aria-current="page"]', host).textContent, "1", "sorting returns to page 1");
  assert.equal($("tbody td b", host).textContent, "User 01");

  setup();
  const empty = render(() => h(DataTable, { columns, rows: [], empty: "Nothing here" }));
  await wait();
  assert.equal($("tbody td", empty.host).textContent, "Nothing here");
  assert.equal($("tbody td", empty.host).getAttribute("colspan"), "3");
});

test("VirtualList: renders only the window, reuses rows on scroll, exposes ARIA positions", async () => {
  setup();
  const items = Array.from({ length: 10000 }, (_, i) => ({ id: i, label: "Row " + i }));
  const { host } = render(() => h(VirtualList, { items, itemHeight: 20, height: 200, overscan: 2, label: "Rows" }, row => h("span", null, row.label)));
  await wait();
  const list = $('[role="list"]', host);
  assert.equal(list.getAttribute("aria-label"), "Rows");
  assert.match($('[data-slot="spacer"]', host).getAttribute("style"), /height:\s*200000px/, "full scroll height");
  const rendered = () => $$('[role="listitem"]', host);
  assert.equal(rendered().length, 12, "10 visible + 2 overscan below");
  assert.equal(rendered()[0].textContent, "Row 0");
  assert.equal(rendered()[0].getAttribute("aria-posinset"), "1");
  assert.equal(rendered()[0].getAttribute("aria-setsize"), "10000");
  const firstNode = rendered()[5];
  list.scrollTop = 20 * 5000;
  list.dispatchEvent(new Event("scroll"));
  await wait();
  const now = rendered();
  assert.ok(now.length <= 14 && now.length >= 10, "window size stays bounded: " + now.length);
  assert.equal(now.some(n => n.textContent === "Row 5000"), true);
  assert.equal(now.includes(firstNode), false, "rows far outside the window are removed");
  const rowAt = now.find(n => n.textContent === "Row 5000");
  assert.match(rowAt.getAttribute("style"), /top:\s*100000px/);
  // small scroll: rows still inside the window keep their DOM nodes
  list.scrollTop = 20 * 5001;
  list.dispatchEvent(new Event("scroll"));
  await wait();
  assert.equal(rendered().includes(rowAt), true, "row DOM reused");
});

test("VirtualList: replacing items rebuilds rows; scrollToIndex moves the window", async () => {
  setup();
  const items = signal(Array.from({ length: 100 }, (_, i) => "a" + i));
  const { host } = render(() => h(VirtualList, { items, itemHeight: 10, height: 100, overscan: 0 }, row => h("i", null, row)));
  const list = $('[role="list"]', host);
  await wait();
  assert.equal($$("i", host)[0].textContent, "a0");
  items.set(Array.from({ length: 100 }, (_, i) => "b" + i));
  await wait();
  assert.equal($$("i", host)[0].textContent, "b0");
  Object.defineProperty(list, "clientHeight", { value: 100, configurable: true });
  list.scrollToIndex(50);
  await wait();
  assert.equal($$("i", host)[0].textContent, "b50");
  items.set([]);
  await wait();
  assert.equal($$("i", host).length, 0);
});

test("Drawer: dialog semantics with a side", async () => {
  setup();
  const { host } = render(() => h(Drawer, null, () => [
    h(DrawerTrigger, null, "Open"),
    h(DrawerContent, { side: "left" }, () => [h(DrawerTitle, null, "Menu"), h(DrawerClose, null, "Close")])]));
  assert.equal($('[role="dialog"]'), null);
  click($('[data-slot="trigger"]', host));
  await wait();
  const dialog = $('[role="dialog"]');
  assert.ok(dialog);
  assert.equal(dialog.getAttribute("data-side"), "left");
  assert.equal(dialog.getAttribute("aria-labelledby") !== null, true);
  press(document.activeElement || dialog, "Escape");
  await wait(20);
  assert.equal($('[role="dialog"]'), null, "Escape closes the drawer");
});

test("VirtualList: per-row height function positions rows by prefix sums", async () => {
  setup();
  const items = Array.from({ length: 1000 }, (_, i) => i);
  const height = i => (i % 2 ? 30 : 10); // 10,30,10,30 ...
  const { host } = render(() => h(VirtualList, { items, itemHeight: height, height: 100, overscan: 0 }, n => h("i", null, n)));
  await wait();
  const rows = () => $$('[role="listitem"]', host);
  assert.match($('[data-slot="spacer"]', host).getAttribute("style"), /height:\s*20000px/, "sum of all heights");
  const tops = rows().map(r => Number(/top:\s*(\d+)px/.exec(r.getAttribute("style"))[1]));
  assert.deepEqual(tops.slice(0, 4), [0, 10, 40, 50], "tops are cumulative");
  assert.match(rows()[1].getAttribute("style"), /height:\s*30px/);
  assert.ok(rows().length <= 8, "window is bounded: " + rows().length);
  const list = $('[role="list"]', host);
  list.scrollTop = 10000; // exactly row 500 (offset = 250 pairs * 40)
  list.dispatchEvent(new Event("scroll"));
  await wait();
  assert.equal(rows()[0].textContent, "500", "binary search lands on the right row");
  Object.defineProperty(list, "clientHeight", { value: 100, configurable: true });
  list.scrollToIndex(999, "end");
  assert.equal(list.scrollTop, 20000 - 100, "end alignment clamps to the scroll height");
});

// A controllable ResizeObserver standing in for the browser's.
function installResizeObserver() {
  const observers = new Set();
  class FakeRO {
    constructor(cb) { this.cb = cb; this.targets = new Set(); observers.add(this); }
    observe(t) { this.targets.add(t); }
    unobserve(t) { this.targets.delete(t); }
    disconnect() { this.targets.clear(); observers.delete(this); }
  }
  const previous = globalThis.ResizeObserver;
  globalThis.ResizeObserver = FakeRO;
  return {
    /** Report heights (by listitem text) to every observer watching that row. */
    report(host, heights) {
      for (const ro of observers) {
        const entries = [...ro.targets].filter(t => t.getAttribute?.("role") === "listitem" && t.textContent in heights)
          .map(target => ({ target, contentRect: { height: heights[target.textContent] } }));
        if (entries.length) ro.cb(entries);
      }
    },
    restore() { globalThis.ResizeObserver = previous; },
  };
}

test("VirtualList: unknown heights are measured, offsets follow, and scroll position is anchored", async () => {
  setup();
  const ro = installResizeObserver();
  try {
    const items = Array.from({ length: 500 }, (_, i) => String(i));
    const { host } = render(() => h(VirtualList, { items, estimatedItemHeight: 20, height: 100, overscan: 2 }, s => h("i", null, s)));
    await wait();
    const list = $('[role="list"]', host);
    const rows = () => $$('[role="listitem"]', host);
    const rowByText = text => rows().find(r => r.textContent === text);
    const top = row => Number(/top:\s*([\d.]+)px/.exec(row.getAttribute("style"))[1]);
    const spacer = () => $('[data-slot="spacer"]', host).getAttribute("style");
    assert.doesNotMatch(rows()[0].getAttribute("style"), /height/, "measured rows keep their natural height");
    assert.deepEqual(rows().slice(0, 3).map(top), [0, 20, 40], "estimates before measurement");
    assert.match(spacer(), /height:\s*10000px/);

    ro.report(host, { 0: 50, 1: 30 });
    await wait();
    assert.deepEqual(rows().slice(0, 3).map(top), [0, 50, 80], "rows below a measured row shift down");
    assert.match(spacer(), /height:\s*10040px/, "total = 500 * 20 + 30 + 10");

    // Scroll to row 100 (top 2040). Rows 98-99 are rendered as overscan, wholly above the viewport.
    list.scrollTop = 2040;
    list.dispatchEvent(new Event("scroll"));
    await wait();
    assert.ok(rowByText("98") && rowByText("99") && rowByText("100"));
    assert.equal(top(rowByText("100")), 2040);

    // Row 98 turns out 40px taller than estimated while it is above the viewport:
    // everything below moves down 40px, and scrollTop follows so nothing visibly jumps.
    ro.report(host, { 98: 60 });
    await wait();
    assert.equal(top(rowByText("100")), 2080, "row 100 moved down by the growth");
    assert.equal(list.scrollTop, 2080, "scroll position compensated by the same amount");

    // A row at or below the viewport top grows: no compensation.
    ro.report(host, { 100: 50 });
    await wait();
    assert.equal(list.scrollTop, 2080);
    assert.equal(top(rowByText("101")), 2130);

    // Sub-pixel noise and zero-height reports are ignored.
    ro.report(host, { 100: 50.2 });
    ro.report(host, { 101: 0 });
    await wait();
    assert.equal(top(rowByText("101")), 2130);
    assert.match(spacer(), /height:\s*10110px/, "10000 + 30 + 10 + 40 + 30");
  } finally { ro.restore(); }
});

test("VirtualList: replacing items forgets measured heights; invalidate() recomputes known heights", async () => {
  setup();
  const ro = installResizeObserver();
  try {
    const items = signal(["a", "b", "c"]);
    const { host } = render(() => h(VirtualList, { items, estimatedItemHeight: 10, height: 100 }, s => h("i", null, s)));
    await wait();
    const top = n => Number(/top:\s*([\d.]+)px/.exec($$('[role="listitem"]', host)[n].getAttribute("style"))[1]);
    ro.report(host, { a: 40 });
    await wait();
    assert.equal(top(1), 40);
    items.set(["a", "b", "c"]);
    await wait();
    assert.equal(top(1), 10, "new array, measurements dropped");
  } finally { ro.restore(); }

  setup();
  let tall = false;
  const rows = [0, 1, 2];
  const { host } = render(() => h(VirtualList, { items: rows, itemHeight: i => (tall && i === 0 ? 50 : 10), height: 100 }, n => h("i", null, n)));
  await wait();
  const list = $('[role="list"]', host);
  assert.match($('[data-slot="spacer"]', host).getAttribute("style"), /height:\s*30px/);
  tall = true;
  list.invalidate();
  await wait();
  assert.match($('[data-slot="spacer"]', host).getAttribute("style"), /height:\s*70px/);
});
