import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setupDom } from "./helpers/dom.js";
import { compile } from "../dist/compiler.js";

setupDom();
const { signal, mount, hot, hotInstanceCount, h } = await import("../dist/index.js");
const tick = () => new Promise((r) => setTimeout(r, 5));

test("hot swap re-renders instances in place, preserving props and named signals", async () => {
  function CounterV1(props) {
    const count = signal(0, { name: "hmr-count" });
    return h("button", { onClick: () => count.update((n) => n + 1) },
      () => `${props.label}: ${count()}`);
  }
  const Hot = hot("test/Counter.tsx:Counter", CounterV1);
  const container = document.createElement("div");
  document.body.appendChild(container);
  const dispose = mount(() => h(Hot, { label: "clicks" }), container);
  await tick();
  container.querySelector("button").click();
  container.querySelector("button").click();
  await tick();
  assert.equal(container.querySelector("button").textContent, "clicks: 2");
  const oldButton = container.querySelector("button");

  // Simulate the edited module being re-imported: hot() called again.
  function CounterV2(props) {
    const count = signal(0, { name: "hmr-count" });
    return h("button", { class: "v2", onClick: () => count.update((n) => n + 10) },
      () => `${props.label} (v2): ${count()}`);
  }
  const HotAgain = hot("test/Counter.tsx:Counter", CounterV2);
  assert.equal(HotAgain, Hot, "same proxy returned");
  await tick();
  const newButton = container.querySelector("button");
  assert.notEqual(newButton, oldButton, "DOM replaced by new implementation");
  assert.equal(newButton.className, "v2");
  assert.equal(newButton.textContent, "clicks (v2): 2", "props + named signal state preserved");
  newButton.click();
  await tick();
  assert.equal(newButton.textContent, "clicks (v2): 12", "new handler live");
  assert.equal(hotInstanceCount("test/Counter.tsx:Counter"), 1);
  dispose();
  assert.equal(hotInstanceCount("test/Counter.tsx:Counter"), 0, "instance cleaned up on dispose");
});

test("compiler hmr transform wraps exported components only", () => {
  const { code } = compile(`
    import { signal } from "vayu-ui";
    export default function App() { return <main>hi</main>; }
    export const Badge = (props) => <span>{props.label}</span>;
    const helper = () => 1;
    export const notComponent = () => 2;
  `, { hmr: true, filename: "src/App.tsx" });
  assert.match(code, /App = __vayu_hot\("src\/App\.tsx:App", App\)/);
  assert.match(code, /Badge = __vayu_hot\("src\/App\.tsx:Badge"/);
  assert.doesNotMatch(code, /__vayu_hot\([^)]*helper/);
  assert.doesNotMatch(code, /__vayu_hot\([^)]*notComponent/);

  const prod = compile(`export default function App() { return <main>hi</main>; }`,
    { filename: "src/App.tsx" });
  assert.doesNotMatch(prod.code, /hot/, "no HMR code in production compile");
});

test("dev server serves HMR client, hot-wrapped modules, and update events", async () => {
  const { createApp, devServer } = await import("../dist/cli.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vayu-hmr-"));
  await createApp(dir, "demo");
  const dev = await devServer({ root: dir, port: 0 });
  const origin = "http://127.0.0.1:" + dev.server.address().port;
  try {
    const html = await (await fetch(origin + "/")).text();
    assert.match(html, /__vayu\/hmr/, "HMR client injected");
    assert.match(html, /__VAYU_HOT_COUNT__/, "hot-swap detection in client");

    const appJs = await (await fetch(origin + "/src/App.tsx")).text();
    assert.match(appJs, /__vayu_hot\("src\/App\.tsx:App", App\)/, "component hot-wrapped in dev");

    const ac = new AbortController();
    const sse = await fetch(origin + "/__vayu/hmr", { signal: ac.signal });
    const reader = sse.body.getReader();
    fs.writeFileSync(path.join(dir, "src", "App.tsx"),
      fs.readFileSync(path.join(dir, "src", "App.tsx"), "utf8").replace("Hello", "Hello HMR"));
    let received = "";
    const deadline = Date.now() + 8000;
    while (!received.includes('"update"') && Date.now() < deadline) {
      const result = await Promise.race([
        reader.read(),
        new Promise((r) => setTimeout(() => r(null), 1000)),
      ]);
      if (result === null) {
        fs.utimesSync(path.join(dir, "src", "App.tsx"), new Date(), new Date());
        continue;
      }
      if (result.done) break;
      received += new TextDecoder().decode(result.value);
    }
    ac.abort();
    await reader.cancel().catch(() => {});
    assert.match(received, /"type":"update"/);
    assert.match(received, /"path":"\/src\/App\.tsx"/);

    const updated = await (await fetch(`${origin}/src/App.tsx?t=${Date.now()}`)).text();
    assert.match(updated, /Hello HMR/, "edited module served fresh for dynamic import");
  } finally {
    dev.close();
  }
});
