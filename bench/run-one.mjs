// Runs one framework's rows benchmark in happy-dom. Spawned per framework
// by bench/run.mjs so globals/imports never leak between frameworks.
// NOTE: happy-dom numbers are directional only. Real verdicts need Chrome
// (see bench/browser.html) on dedicated hardware.
import { Window } from "happy-dom";
import path from "node:path";

const name = process.argv[2];
const win = new Window({ url: "http://localhost/" });
globalThis.window = win;
globalThis.document = win.document;
globalThis.Node = win.Node;
globalThis.Element = win.Element;
globalThis.HTMLElement = win.HTMLElement;
globalThis.SVGElement = win.SVGElement;
globalThis.CustomEvent = win.CustomEvent;
globalThis.Event = win.Event;
globalThis.MouseEvent = win.MouseEvent;
globalThis.KeyboardEvent = win.KeyboardEvent;
globalThis.MutationObserver = win.MutationObserver;
for (const key of ["Text","Comment","DocumentFragment","NodeFilter","Range","Selection","CSS","ResizeObserver","IntersectionObserver","customElements","ShadowRoot","HTMLTemplateElement","Document","XMLSerializer","DOMParser","File","Blob","URL","MessageChannel","queueMicrotask"]) {
  try { if (win[key] !== undefined) globalThis[key] = win[key]; } catch {}
}
globalThis.getComputedStyle = win.getComputedStyle.bind(win);
globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0);
globalThis.cancelAnimationFrame = clearTimeout;
try { globalThis.navigator = win.navigator; } catch {}
globalThis.location = win.location;
globalThis.history = win.history;

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const mod = await import(path.join(root, "bench/dist", name + ".js"));
const container = document.createElement("div");
document.body.appendChild(container);
mod.mountApp(container);

const tick = () => new Promise((r) => setTimeout(r, 0));
for (let i = 0; i < 200 && !container.querySelector("#run"); i++) await tick();
if (!container.querySelector("#run")) throw new Error(`${name}: app did not mount`);
const rows = () => container.querySelectorAll("tbody tr").length;
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
async function click(selector) {
  const el = container.querySelector(selector);
  if (!el) throw new Error(`${name}: missing ${selector}`);
  el.click();
  await tick(); await tick();
}

/** setup runs untimed; action is timed including two macrotask settles. */
async function measure(setup, action, rounds = 5) {
  const times = [];
  for (let i = 0; i < rounds; i++) {
    if (setup) await setup();
    const t0 = performance.now();
    await action();
    times.push(performance.now() - t0);
  }
  return Math.round(median(times) * 10) / 10;
}

const results = {};
results.create1000 = await measure(
  () => click("#clear"),
  async () => {
    container.querySelector("#run").click();
    await tick(); await tick();
    if (rows() !== 1000) throw new Error(`${name}: create1000 rows=${rows()}`);
  });
results.update = await measure(null, () => click("#update"));
results.swap = await measure(null, () => click("#swap"));
results.select = await measure(null, async () => {
  container.querySelectorAll("tbody tr td a")[5].click();
  await tick(); await tick();
});
results.clear = await measure(
  () => click("#run"),
  async () => {
    container.querySelector("#clear").click();
    await tick(); await tick();
    if (rows() !== 0) throw new Error(`${name}: clear rows=${rows()}`);
  });
results.create10000 = await measure(
  () => click("#clear"),
  async () => {
    container.querySelector("#runlots").click();
    await tick(); await tick();
    if (rows() !== 10000) throw new Error(`${name}: create10000 rows=${rows()}`);
  }, 3);
await click("#clear");

console.log(JSON.stringify({ name, results }));
