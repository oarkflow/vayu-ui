import { test } from "node:test";
import assert from "node:assert";
import { signal, computed, createEffect, batch, untrack, createRoot, onCleanup, createContext, useContext } from "../dist/reactive.js";
import { h, mount, Show, For, ErrorBoundary } from "../dist/index.js";
import { setupDom, tick } from "./helpers/dom.js";

test("signal + computed + effect", () => {
  const count = signal(1);
  const double = computed(() => count() * 2);
  const seen = [];
  createEffect(() => seen.push(double()));
  count.set(2); count.update((n) => n + 1);
  assert.deepEqual(seen, [2, 4, 6]);
  count.set(3); // equal: no notify
  assert.deepEqual(seen, [2, 4, 6]);
});

test("diamond is glitch-free", () => {
  const a = signal(1);
  const b = computed(() => a() + 1);
  const c = computed(() => a() * 10);
  const seen = [];
  createEffect(() => seen.push([b(), c()]));
  a.set(2);
  assert.deepEqual(seen, [[2, 10], [3, 20]]);
});

test("batch coalesces, untrack does not subscribe", () => {
  const x = signal(0), y = signal(0);
  let runs = 0;
  createEffect(() => { x(); untrack(() => y()); runs++; });
  batch(() => { x.set(1); x.set(2); y.set(9); });
  assert.equal(runs, 2);
  y.set(10);
  assert.equal(runs, 2);
});

test("computed is lazy and caches", () => {
  const a = signal(1);
  let calls = 0;
  const c = computed(() => { calls++; return a() * 2; });
  assert.equal(calls, 0);
  assert.equal(c(), 2); assert.equal(c(), 2); assert.equal(calls, 1);
  a.set(5);
  assert.equal(calls, 1);
  assert.equal(c(), 10); assert.equal(calls, 2);
});

test("root disposal stops effects and cleanups", () => {
  const a = signal(0);
  let runs = 0, cleaned = 0;
  const dispose = createRoot(() => {
    createEffect(() => { a(); runs++; onCleanup(() => cleaned++); });
  });
  a.set(1);
  dispose();
  a.set(2);
  assert.equal(runs, 2);
  assert.ok(cleaned >= 1);
});

test("DOM: reactive text/attr/event, Show, keyed For identity", async () => {
  setupDom();
  const count = signal(0);
  const items = signal([{ id: 1, t: "a" }, { id: 2, t: "b" }]);
  function App() {
    return h("div", null,
      h("button", { onClick: () => count.update((n) => n + 1), disabled: () => count() > 1 }, "n=", count),
      h(Show, { when: () => count() > 0, fallback: h("p", null, "zero") }, () => h("p", null, "pos")),
      h("ul", null, h(For, { each: items, key: "id" }, (it, i) => h("li", null, () => i() + ":" + it.t))));
  }
  const c = document.createElement("div"); document.body.appendChild(c);
  mount(App, c);
  await tick();
  assert.match(c.innerHTML, /zero/);
  const firstLi = c.querySelectorAll("li")[0];
  c.querySelector("button").click();
  assert.match(c.innerHTML, /pos/);
  const orig = items.peek();
  items.set([orig[1], orig[0]]);
  assert.equal(c.querySelectorAll("li")[1], firstLi);
  assert.match(c.querySelectorAll("li")[1].textContent, /1:a/);
  // same key, new object: content updates
  items.set([{ id: 2, t: "B2" }, orig[0]]);
  assert.match(c.querySelectorAll("li")[0].textContent, /B2/);
});

test("ErrorBoundary catches render errors", async () => {
  setupDom();
  function Boom() { throw new Error("boom"); }
  function App() {
    return h(ErrorBoundary, { fallback: (err) => h("p", null, "caught: " + err.message) },
      () => h(Boom));
  }
  const c = document.createElement("div"); document.body.appendChild(c);
  mount(App, c);
  await tick();
  assert.match(c.innerHTML, /caught: boom/);
});
