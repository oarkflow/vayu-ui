import { test } from "node:test";
import assert from "node:assert/strict";
import { QueryClient, signal, createRoot, createQuery } from "../dist/index.js";

test("forced requests supersede slow results and cancellation stops retry", async () => {
  const client = new QueryClient();
  let finish, firstSignal;
  const first = client.fetch(["users"], ({ signal }) => {
    firstSignal = signal;
    return new Promise(resolve => { finish = resolve; });
  });
  const rejected = assert.rejects(first, { name: "AbortError" });
  await client.fetch(["users"], async () => 2, { force: true });
  assert.equal(firstSignal.aborted, true);
  finish(1);
  await rejected;
  assert.equal(client.getQueryData(["users"]), 2);
  let attempts = 0;
  const retry = client.fetch(["rows", 1], () => { attempts++; throw Error(); }, { retry: 2 });
  client.cancelQueries(["rows"]);
  await assert.rejects(retry, { name: "AbortError" });
  assert.equal(attempts, 1);
  assert.equal(client.entry(["rows", 1]).status(), "idle");
});

test("retry dedupes and a synchronous error doesn't lock the key", async () => {
  const client = new QueryClient();
  let calls = 0;
  const fetcher = () => { if (++calls === 1) throw Error("retry"); return "ok"; };
  const pending = client.fetch("k", fetcher, { retry: 1, retryDelay: 0 });
  assert.deepEqual(await Promise.all([pending, client.fetch("k", fetcher)]), ["ok", "ok"]);
  assert.equal(calls, 2);
  await assert.rejects(client.fetch("k", () => { throw Error("fail"); }));
  assert.equal(await client.fetch("k", () => "fresh"), "fresh");
});

test("reactive keys transfer observers and disabled queries skip invalidation", async () => {
  const client = new QueryClient({ cacheTime: 0 });
  const id = signal(1), enabled = signal(false);
  let calls = 0, query;
  const dispose = createRoot(() => {
    query = createQuery(() => ["item", id()], ({ key }) => { calls++; return key[1]; }, { client, enabled });
  });
  client.invalidate(["item"]);
  assert.equal(calls, 0);
  id.set(10);
  assert.equal(client.cache.size, 1);
  enabled.set(true);
  await client.entry(["item", 10]).promise;
  assert.equal(query.data(), 10);
  client.invalidate(["item", 1]);
  assert.equal(calls, 1);
  client.invalidate(["item"]);
  await client.entry(["item", 10]).promise;
  assert.equal(calls, 2);
  dispose();
  assert.equal(client.cache.size, 0);
});

test("SSR snapshot avoids duplicate loads and never overwrites fresher data", async () => {
  const server = new QueryClient();
  await server.fetch("path", () => "server");
  const client = new QueryClient({ staleTime: 60000 });
  const snapshot = JSON.parse(JSON.stringify(server.dehydrate()));
  client.hydrate(snapshot);
  assert.equal(await client.fetch("path", () => "other"), "server");
  client.setQueryData("path", "local");
  client.hydrate(snapshot);
  assert.equal(client.getQueryData("path"), "local");
});

test("clearing the cache resets live readers and preserves refetches", async () => {
  const client = new QueryClient();
  let query;
  const dispose = createRoot(() => {
    query = createQuery("k", () => "updated", { client, enabled: false });
  });
  query.mutate("old");
  assert.equal(query.data(), "old");
  client.clear();
  assert.equal(query.data(), undefined);
  assert.equal(query.status(), "idle");
  await query.refetch();
  assert.equal(query.data(), "updated");
  dispose();
});

test("disabling a resource aborts the pending load and ignores a late result", async () => {
  const { createResource } = await import("../dist/index.js");
  const key = signal(1);
  let data, request, resolve;
  const pending = new Promise(done => { resolve = done; });
  const dispose = createRoot(() => {
    [data] = createResource(key, (_, { signal }) => { request = signal; return pending; });
  });
  assert.equal(data.loading(), true);
  key.set(null);
  assert.equal(request.aborted, true);
  resolve("late");
  await pending;
  assert.equal(data.loading(), false);
  assert.equal(data(), undefined);
  dispose();
});
