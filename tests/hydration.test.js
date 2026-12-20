import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "../dist/compiler.js";
import { renderToString } from "../dist/server.js";
import { setupDom } from "./helpers/dom.js";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const src = `
import { signal, Show, For } from "vayu-ui";
function Row(props) { return <li class="row">{props.label}</li>; }
export default function App() {
  const count = signal(0);
  const items = signal([{id:1,label:"a"},{id:2,label:"b"}]);
  return (
    <main class="app">
      <h1>Count: {count}</h1>
      <button onClick={() => count.update(n => n + 1)}>+1</button>
      <Show when={count() > 0} fallback={<p>zero</p>}><p>positive</p></Show>
      <ul><For each={items} key="id">{(item) => <Row label={item.label} />}</For></ul>
    </main>
  );
}`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vayu-hyd-"));
const opts = {
  hydrate: true,
  runtimeImport: `${root}/dist/index.js`,
  domImport: `${root}/dist/dom.js`,
};
fs.writeFileSync(path.join(dir, "server.mjs"),
  compile(src, { ...opts, target: "server" }).code.replaceAll('"vayu-ui"', `"${root}/dist/index.js"`));
fs.writeFileSync(path.join(dir, "client.mjs"),
  compile(src, opts).code.replaceAll('"vayu-ui"', `"${root}/dist/index.js"`));

// SSR must run with no DOM present, like a real server.
const ServerApp = (await import(path.join(dir, "server.mjs"))).default;
const ssrHtml = await renderToString(ServerApp);
setupDom();
const ClientApp = (await import(path.join(dir, "client.mjs"))).default;
const { hydrate, mount } = await import("../dist/dom.js");
const tick = () => new Promise((r) => setTimeout(r, 5));

test("hydration claims SSR nodes by identity, zero mismatches", async () => {
  assert.match(ssrHtml, /data-vb="0"/);
  assert.match(ssrHtml, /<!--vb:2-->0<!--\/vb:2-->/);
  const container = document.createElement("div");
  container.innerHTML = ssrHtml;
  document.body.appendChild(container);
  const ssrMain = container.querySelector("main");
  const ssrH1 = container.querySelector("h1");
  const ssrButton = container.querySelector("button");
  const ssrP = container.querySelector("p");
  const ssrRows = [...container.querySelectorAll("li")];
  const ssrText = [...ssrH1.childNodes].find((n) => n.nodeType === 3 && n.data === "0");

  const dispose = hydrate(ClientApp, container);
  await tick();

  assert.equal(dispose.mismatches, 0);
  assert.equal(container.querySelector("main"), ssrMain);
  assert.equal(container.querySelector("h1"), ssrH1);
  assert.equal(container.querySelector("button"), ssrButton);
  assert.equal(container.querySelector("p"), ssrP);
  assert.deepEqual([...container.querySelectorAll("li")], ssrRows);
  assert.ok([...ssrH1.childNodes].includes(ssrText));
  assert.equal(container.querySelector("[data-vb]"), null, "markers stripped");

  ssrButton.click();
  await tick();
  assert.equal(ssrText.data, "1", "claimed text node updated in place");
  assert.equal(container.querySelector("p").textContent, "positive", "Show stays reactive");
  dispose();
});

test("hydration mismatch falls back to fresh nodes and counts it", async () => {
  const container = document.createElement("div");
  container.innerHTML = `<section><p>stale server html</p></section>`;
  document.body.appendChild(container);
  const dispose = hydrate(ClientApp, container);
  await tick();
  assert.ok(dispose.mismatches >= 1);
  assert.ok(container.querySelector("main"), "client tree rendered");
  assert.equal(container.querySelector("section"), null);
  container.querySelector("button").click();
  await tick();
  assert.match(container.querySelector("h1").textContent, /Count: 1/);
  dispose();
});

test("hydrate-compiled bundle also mounts fresh (no SSR HTML)", async () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const dispose = mount(ClientApp, container);
  await tick();
  assert.match(container.querySelector("h1").textContent, /Count: 0/);
  assert.equal(container.querySelectorAll("li").length, 2);
  container.querySelector("button").click();
  await tick();
  assert.match(container.querySelector("h1").textContent, /Count: 1/);
  dispose();
});
