// Reliability tests: leaks, partial hydration mismatches and compiler fuzzing.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";
import { compile } from "../dist/compiler.js";
import { renderToString } from "../dist/server.js";
import { setupDom } from "./helpers/dom.js";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const wait = (ms = 5) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- leaks ----
test("mount/dispose cycles release every subscription and DOM node", async () => {
  setupDom();
  const { mount, signal, computed, createEffect, Show, For, onCleanup, h } = await import("../dist/index.js");
  const shared = signal(0);
  const derived = computed(() => shared() * 2);
  const container = document.createElement("div");
  document.body.appendChild(container);
  let cleanups = 0;
  const App = () => {
    const local = signal([1, 2, 3]);
    createEffect(() => { derived(); onCleanup(() => { cleanups++; }); });
    return h("section", null,
      h(Show, { when: () => shared() % 2 === 0, fallback: h("i", null, "odd") }, h("b", null, derived)),
      h(For, { each: local, key: (n) => n }, (n) => h("span", null, n)));
  };
  for (let i = 0; i < 300; i++) {
    const dispose = mount(App, container);
    shared.set(i);
    dispose();
  }
  assert.equal(container.childNodes.length, 0, "container emptied");
  assert.equal(cleanups >= 300, true, "effect cleanups ran");
  // Only the long-lived computed may observe the shared signal; nothing from
  // the 300 disposed apps may still observe either of them.
  assert.equal(shared.__node.subs.size, 1, "only the module-level computed subscribes to shared");
  assert.equal(derived.__node.subs.size, 0, "no leaked subscribers on the computed");
});

test("heap stays flat across many mount cycles", { skip: typeof globalThis.gc !== "function" && "run node with --expose-gc" }, async () => {
  setupDom();
  const { mount, signal, For, h } = await import("../dist/index.js");
  const container = document.createElement("div");
  document.body.appendChild(container);
  const rows = Array.from({ length: 200 }, (_, i) => i);
  const App = () => h("ul", null, h(For, { each: signal(rows), key: (n) => n }, (n) => h("li", null, String(n))));
  const cycle = (count) => { for (let i = 0; i < count; i++) mount(App, container)(); };
  cycle(200); // warm up JIT and caches
  globalThis.gc();
  const before = process.memoryUsage().heapUsed;
  cycle(1500);
  globalThis.gc();
  const growth = process.memoryUsage().heapUsed - before;
  assert.ok(growth < 15 * 1024 * 1024, `heap grew by ${(growth / 1048576).toFixed(1)} MB over 1500 mounts`);
});

// ---------------------------------------------------- hydration recovery ----
const src = `
import { signal, For } from "vayu";
export default function App() {
  const count = signal(0);
  return (
    <main class="app">
      <h1>Count: {count}</h1>
      <button onClick={() => count.update(n => n + 1)}>+1</button>
      <ul><For each={[{id:1,t:"a"},{id:2,t:"b"}]} key="id">{(i) => <li>{i.t}</li>}</For></ul>
    </main>
  );
}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vayu-robust-"));
const opts = { hydrate: true, runtimeImport: `${root}/dist/index.js`, domImport: `${root}/dist/dom.js` };
const patch = (code) => code.replaceAll('"vayu"', `"${root}/dist/index.js"`);
fs.writeFileSync(path.join(dir, "server.mjs"), patch(compile(src, { ...opts, target: "server" }).code));
fs.writeFileSync(path.join(dir, "client.mjs"), patch(compile(src, opts).code));
const ssrHtml = await renderToString((await import(path.join(dir, "server.mjs"))).default);
setupDom();
const ClientApp = (await import(path.join(dir, "client.mjs"))).default;
const { hydrate } = await import("../dist/dom.js");

const variants = {
  "extra list item": (html) => html.replace("</ul>", "<li>extra</li></ul>"),
  "missing list item": (html) => html.replace(/<li\b[^>]*>b<\/li>/, ""),
  "changed text": (html) => html.replace("a</li>", "STALE</li>"),
  "wrong tag": (html) => html.replace(/<h1/, "<h2").replace("</h1>", "</h2>"),
  "empty container": () => "",
  "whitespace only": () => "   \n  ",
  "truncated html": (html) => html.slice(0, Math.floor(html.length / 2)),
  "unexpected sibling": (html) => "<div>banner</div>" + html,
};
for (const [name, mutate] of Object.entries(variants)) {
  test(`hydration recovers from ${name}`, async () => {
    const container = document.createElement("div");
    container.innerHTML = mutate(ssrHtml);
    document.body.appendChild(container);
    const dispose = hydrate(ClientApp, container);
    await wait();
    const items = [...container.querySelectorAll("main li")].map((li) => li.textContent);
    assert.deepEqual(items, ["a", "b"], "list rebuilt from client state");
    assert.match(container.querySelector("h1").textContent, /Count: 0/);
    container.querySelector("button").click();
    await wait();
    assert.match(container.querySelector("h1").textContent, /Count: 1/, "interactive after recovery");
    assert.equal(container.querySelectorAll("main").length, 1, "no duplicate trees");
    dispose();
  });
}

// ------------------------------------------------------- compiler fuzzing ----
function rng(seed) { // mulberry32: deterministic, so failures are reproducible
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const TAGS = ["div", "span", "p", "ul", "li", "button", "input", "svg", "a", "section", "br"];
const VOID = new Set(["input", "br"]);
function genNode(r, depth) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  const kind = r();
  if (depth > 4 || kind < 0.25) return pick(["text", "a &amp; b", "{count()}", "{props.x ?? 'y'}", "{count}", "{cond() ? <b>t</b> : null}", "{list().map(n => <i>{n}</i>)}", "&nbsp;"]);
  const tag = pick(TAGS);
  const attrs = [];
  for (const a of [`class="c${Math.floor(r() * 9)}"`, "class={cls()}", "onClick={() => go()}", "disabled", "style={{color: 'red'}}", "data-x={count}", `{...props}`, "ref={el}", "aria-label=\"l\""]) if (r() < 0.25) attrs.push(a);
  if (VOID.has(tag)) return `<${tag} ${attrs.join(" ")} />`;
  const kids = Array.from({ length: Math.floor(r() * 4) }, () => genNode(r, depth + 1)).join(r() < 0.5 ? "" : " ");
  return `<${tag} ${attrs.join(" ")}>${kids}</${tag}>`;
}
const wrap = (jsx) => `import { signal } from "vayu";\nexport default function App(props) { const count = signal(0); const cond = () => true; const list = () => [1]; const cls = () => "k"; const go = () => {}; let el; return <div>${jsx}</div>; }`;

test("compiler fuzz: random valid JSX compiles to syntactically valid JS in every target/mode", () => {
  const r = rng(0xc0ffee);
  for (let i = 0; i < 400; i++) {
    const source = wrap(genNode(r, 0));
    for (const o of [{}, { hydrate: true }, { target: "server" }, { target: "server", hydrate: true }]) {
      let out;
      try { out = compile(source, { filename: `fuzz${i}.tsx`, ...o }); }
      catch (error) { assert.fail(`compile threw for seed case ${i} ${JSON.stringify(o)}:\n${source}\n${error.stack}`); }
      assert.deepEqual(out.diagnostics, [], source);
      try { transformSync(out.code, { loader: "js", format: "esm" }); }
      catch (error) { assert.fail(`invalid JS for case ${i} ${JSON.stringify(o)}:\n${source}\n---\n${out.code}\n${error.message}`); }
    }
  }
});

test("compiler fuzz: garbage and truncated input never hangs or throws a non-Error", () => {
  const r = rng(1234);
  const fragments = ["<", ">", "</", "/>", "{", "}", "<div", "=", '"', "'", "`", "${", "<>", "</>", "{...", "&", "<a b={", "function", "return", "(", ")", "\n"];
  const started = Date.now();
  for (let i = 0; i < 600; i++) {
    let s = "export const x = ";
    for (let n = Math.floor(r() * 14) + 1; n--;) s += fragments[Math.floor(r() * fragments.length)] + (r() < 0.3 ? "tag" : "");
    try { compile(s, { filename: "junk.tsx" }); }
    catch (error) { assert.ok(error instanceof Error, "throws real Error objects: " + s); }
  }
  assert.ok(Date.now() - started < 20000, "no pathological slowdown");
  // Truncating a valid program at every offset must be safe too.
  const valid = wrap('<ul class="a"><li onClick={() => go()}>{count}</li>{list().map(n => <i>{n}</i>)}</ul>');
  for (let i = 0; i < valid.length; i += 3) {
    try { compile(valid.slice(0, i), { filename: "cut.tsx" }); }
    catch (error) { assert.ok(error instanceof Error); }
  }
});
