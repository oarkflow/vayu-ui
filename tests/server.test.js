import { test } from "node:test";
import assert from "node:assert/strict";
import {
  h, renderToString, renderToStream, renderToReadableStream, createContext, useContext,
  onCleanup, onMount, defineStore, useId, createQuery, createRouter, Router, lazy,
  createRequestHandler, defineServerFn,
} from "../dist/index.js";
import { serverFn, ServerFunctionError } from "../dist/data.js";

test("nested async SSR flushes the shell and disposes on success, error and cancellation", { timeout: 2000 }, async () => {
  let release;
  const data = new Promise(resolve => { release = resolve; });
  let cleanups = 0;
  function Page({ child }) {
    onMount(() => assert.fail("onMount ran on the server"));
    onCleanup(() => cleanups++);
    return h("main", null, "shell", h("p", null, child));
  }
  const stream = renderToStream(Page, { child: data });
  assert.equal((await stream.next()).value, "<main>shell<p>");
  assert.equal(cleanups, 0);
  release("a&b");
  assert.equal((await stream.next()).value, "a&amp;b</p></main>");
  await stream.next();
  assert.equal(cleanups, 1);
  await assert.rejects(renderToString(Page, { child: () => Promise.reject(new Error("failed")) }), /failed/);
  assert.equal(cleanups, 2);
  const reader = renderToReadableStream(Page, { child: new Promise(() => {}) }).getReader();
  assert.equal(new TextDecoder().decode((await reader.read()).value), "<main>shell<p>");
  await reader.cancel();
  assert.equal(cleanups, 3);
});

test("concurrent renders isolate stores, query cache, context and IDs", async () => {
  const useCart = defineStore("cart", { state: () => ({ name: "" }) });
  const Theme = createContext("default");
  const Page = ({ name }) => {
    useCart().name = name;
    const query = createQuery(["name"], () => name, { enabled: false });
    query.mutate(name);
    return h(Theme.Provider, { value: name }, () => [
      Promise.resolve(""),
      () => h("p", { id: useId(), "aria-hidden": false, "data-ready": true },
        useCart().name, useContext(Theme), query.data()),
    ]);
  };
  const results = await Promise.all(["a", "b"].map(name => renderToString(Page, { name })));
  assert.deepEqual(results, ["aaa", "bbb"].map(text =>
    `<p id="vayu-1" aria-hidden="false" data-ready="true">${text}</p>`));
});

test("SSR resolves lazy routes and initial loader data", async () => {
  const User = lazy(async () => ({ default: p => h("p", null, p.data) }));
  const html = await renderToString(() => h(Router, { router: createRouter({
    mode: "memory", initialPath: "/users/42",
    routes: [{ path: "/users/:id", loader: async ({ params }) => params.id, component: User }],
  }) }));
  assert.equal(html, "<p>42</p>");
});

test("server functions follow request middleware and validate JSON arguments", async () => {
  let calls = 0;
  defineServerFn("example", () => ++calls);
  const handler = createRequestHandler({
    onRequest: request => request.headers.has("x-stop") ? new Response(null, { status: 403 }) : null,
  });
  const request = (body, extra = {}) => handler(new Request("http://localhost/__vayu/fn/example", {
    method: "POST", body, headers: { "content-type": "application/json", ...extra },
  }));
  assert.equal((await request('{"args":[]}', { "x-stop": "yes" })).status, 403);
  assert.equal((await request('{"args":1}')).status, 400);
  assert.equal((await request("invalid")).status, 400);
  assert.equal((await request("{}", { "content-type": "text/plain" })).status, 415);
  assert.equal(calls, 0);
  assert.equal((await request('{"args":[]}')).status, 200);
  assert.equal(calls, 1);
});

test("server function bodies are bounded by actual streamed bytes", async () => {
  defineServerFn("bounded", value => value);
  const handler = createRequestHandler({ maxBodyBytes: 12, render: () => "" });
  const request = body => handler(new Request("http://localhost/__vayu/fn/bounded", {
    method: "POST", body, headers: { "content-type": "application/json" },
  }));
  assert.equal((await request('{"args":[]}')).status, 200);
  assert.equal((await request('{"args":["ééé"]}')).status, 413);

  const streamed = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"args":['));
      controller.enqueue(new Uint8Array(24).fill(32));
      controller.enqueue(new TextEncoder().encode(']}'));
      controller.close();
    },
  });
  const response = await handler(new Request("http://localhost/__vayu/fn/bounded", {
    method: "POST", body: streamed, duplex: "half",
    headers: { "content-type": "application/json" },
  }));
  assert.equal(response.status, 413);
});

test("typed server function client forwards request options and preserves errors", async () => {
  let sent;
  const call = serverFn("lookup", {
    endpoint: "/api/fn/", credentials: "include", headers: { "x-request": "yes" },
    signal: new AbortController().signal,
    fetch: async (url, init) => {
      sent = { url, init };
      return Response.json({ result: 42 });
    },
  });
  assert.equal(await call("a"), 42);
  assert.equal(sent.url, "/api/fn/lookup");
  assert.equal(sent.init.credentials, "include");
  assert.equal(new Headers(sent.init.headers).get("x-request"), "yes");
  assert.deepEqual(JSON.parse(sent.init.body), { args: ["a"] });

  await assert.rejects(serverFn("lookup", {
    fetch: async () => Response.json({ error: "Denied" }, { status: 403 }),
  })(), error => error instanceof ServerFunctionError && error.status === 403 && error.functionId === "lookup");
});

test("Node adapter forwards disconnects to a pending SSR render", { timeout: 5000 }, async () => {
  const { createServer } = await import("node:http");
  const { once } = await import("node:events");
  const { createNodeHandler } = await import("../dist/index.js");
  let disposed;
  const cleanup = new Promise(resolve => { disposed = resolve; });
  const server = createServer(createNodeHandler(() => new Response(renderToReadableStream(() => {
    onCleanup(disposed);
    return h("main", null, "shell", new Promise(() => {}));
  }))));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const res = await fetch("http://127.0.0.1:" + server.address().port);
    const reader = res.body.getReader();
    assert.equal(new TextDecoder().decode((await reader.read()).value), "<main>shell");
    await reader.cancel();
    await cleanup;
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
