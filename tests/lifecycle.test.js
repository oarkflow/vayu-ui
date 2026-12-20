import { test } from "node:test";
import assert from "node:assert/strict";
import { setupDom, tick } from "./helpers/dom.js";
import {
  createRoot, onCleanup, onMount, computed, signal, createEffect, __namedSignals,
  mount, h, For, createRouter, Router, Show, useParams,
} from "../dist/index.js";

test("manual effect disposal is idempotent, cleanup reads stay untracked", () => {
  const input = signal(0), other = signal(0);
  let runs = 0, cleaned = 0, stop;
  const dispose = createRoot(() => {
    const memo = computed(() => input(), { name: "derived" });
    stop = createEffect(() => {
      runs++;
      memo();
      onCleanup(() => { other(); cleaned++; });
    });
  });
  input.set(1);
  other.set(1);
  stop();
  stop();
  dispose();
  assert.equal(runs, 2);
  assert.equal(cleaned, 2);
  assert.equal(input.__node.subs.size, 0);
  assert.equal(__namedSignals.has("derived"), false);
});

test("onMount sees attached DOM, skips cancelled mounts, and cleans up", async () => {
  setupDom();
  const events = [];
  const App = () => {
    const node = h("p", null, "hi");
    onMount(() => { events.push(node.isConnected); return () => events.push("cleanup"); });
    return node;
  };
  mount(App, document.body)();
  const dispose = mount(App, document.body);
  await tick();
  dispose();
  assert.deepEqual(events, [true, "cleanup"]);
});

test("keyed list handles repeated replacements, multiple fallback nodes and reserved-looking keys", async () => {
  setupDom();
  const items = signal([]);
  const dispose = mount(() => h(For, {
    each: items, key: "id", fallback: () => [h("i", null, "a"), h("i", null, "b")],
  }, row => h("b", null, row.text)), document.body);
  await tick();
  assert.equal(document.body.textContent, "ab");
  const stable = { id: "__fallback", text: "A" };
  items.set([stable, { id: 2, text: "B" }]);
  const first = document.querySelector("b");
  items.set([stable, { id: 2, text: "C" }]);
  assert.equal(document.querySelector("b"), first);
  assert.equal(document.body.textContent, "AC");
  items.set([{ id: 2, text: "D" }, stable]);
  assert.equal(document.body.textContent, "DA");
  items.set([]);
  assert.equal(document.body.textContent, "ab");
  dispose();
});

test("navigation commits params atomically and aborts superseded loaders even for static destinations", async () => {
  setupDom();
  let finish, request;
  const router = createRouter({ mode: "memory", routes: [
    { path: "/users/:id", component: () => h("p", null, useParams()().id) },
    { path: "/slow", loader: ({ signal }) => {
      request = signal;
      return new Promise(resolve => { finish = resolve; });
    } },
    { path: "/denied", guard: () => false },
  ] });
  const dispose = mount(() => h(Router, { router }), document.body);
  await router.navigate("/users/1");
  await router.navigate("/users/2?q=a?b#details");
  assert.equal(document.body.textContent, "2");
  assert.equal(router.query().q, "a?b");
  assert.equal(router.location().hash, "#details");
  const slow = router.navigate("/slow");
  assert.equal(await router.navigate("/denied"), false);
  assert.equal(request.aborted, false);
  await router.navigate("/users/3");
  assert.equal(request.aborted, true);
  assert.equal(router.loading(), false);
  finish("late");
  assert.equal(await slow, false);
  assert.equal(router.data(), undefined);
  assert.equal(document.body.textContent, "3");
  dispose();
});

test("initial guards run before mounting and dynamic route roots are disposed", async () => {
  setupDom();
  const visible = signal(true);
  const router = createRouter({ mode: "memory", routes: [
    { path: "/", guard: () => "/home", component: () => assert.fail("guarded route mounted") },
    { path: "/home", component: () => h(Show, { when: visible }, () => h("p", null, "home")) },
    { path: "/next", component: () => "next" },
  ] });
  const dispose = mount(() => h(Router, { router }), document.body);
  await router.ready;
  assert.equal(document.body.textContent, "home");
  await router.navigate("/next");
  visible.set(false);
  assert.equal(document.body.textContent, "next");
  dispose();
});

test("island disposal cancels pending imports and interaction handlers", async () => {
  setupDom();
  const { hydrateIslands } = await import("../dist/index.js");
  document.body.innerHTML = '<div data-vayu-island="now"></div><div data-vayu-island="later">old</div>' +
    '<div data-vayu-island="click" data-vayu-strategy="interaction">click me</div>';
  let resolve, cleaned = 0;
  const dispose = hydrateIslands({
    now: () => { onCleanup(() => cleaned++); return h("b", null, "ready"); },
    later: () => new Promise(done => { resolve = done; }),
    click: () => assert.fail("activated after disposal"),
  });
  assert.equal(document.querySelector("b").textContent, "ready");
  dispose();
  dispose();
  resolve({ default: () => "late" });
  document.querySelector('[data-vayu-island="click"]').click();
  await tick();
  assert.equal(document.body.textContent, "oldclick me");
  assert.equal(cleaned, 1);
});

test("suspense removes fallbacks and ignores obsolete promises", async () => {
  setupDom();
  const { Suspense } = await import("../dist/index.js");
  let resolve, finish;
  const pending = signal(new Promise(done => { resolve = done; }));
  const dispose = mount(() => h(Suspense, { fallback: "wait" }, pending), document.body);
  pending.set(new Promise(done => { finish = done; }));
  resolve("stale");
  await tick();
  assert.equal(document.body.textContent, "wait");
  finish("ready");
  await tick();
  assert.equal(document.body.textContent, "ready");
  dispose();
});

test("hydration takeover keeps root control flow and ARIA state reactive", async () => {
  setupDom();
  const { hydrate } = await import("../dist/index.js");
  document.body.textContent = "old";
  const visible = signal(true);
  const expanded = signal(false);
  const dispose = hydrate(() => h(Show, { when: visible, fallback: "hidden" },
    () => h("button", { "aria-expanded": expanded }, "toggle")), document.body);
  assert.equal(document.body.textContent, "toggle");
  assert.equal(document.querySelector("button").getAttribute("aria-expanded"), "false");
  expanded.set(true);
  assert.equal(document.querySelector("button").getAttribute("aria-expanded"), "true");
  visible.set(false);
  assert.equal(document.body.textContent, "hidden");
  dispose();
});

test("route pending and error views recover after a loader retry", async () => {
  setupDom();
  let attempts = 0, retry;
  const router = createRouter({ mode: "memory", initialPath: "/?sort=name", routes: [{
    path: "/",
    loader: async ({ query }) => {
      if (++attempts === 1) throw new Error("offline");
      return query.sort;
    },
    component: props => h("p", null, props.data),
  }] });
  const dispose = mount(() => h(Router, {
    router, pending: "loading", errorFallback: (error, again) => { retry = again; return error.message; },
  }), document.body);
  assert.equal(document.body.textContent, "loading");
  await router.ready;
  assert.equal(document.body.textContent, "offline");
  await retry();
  assert.equal(document.body.textContent, "name");
  dispose();
});

test("lazy import failures reach the route error view and can be retried", async () => {
  setupDom();
  const { lazy } = await import("../dist/index.js");
  let attempts = 0;
  const page = lazy(async () => {
    if (++attempts === 1) throw Error("chunk missing");
    return { default: () => "recovered" };
  }, "loading");
  const router = createRouter({ mode: "memory", routes: [{ path: "/", component: page }] });
  const dispose = mount(() => h(Router, { router, errorFallback: error => error.message }), document.body);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(document.body.textContent, "chunk missing");
  await router.retry();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(document.body.textContent, "recovered");
  dispose();
});
