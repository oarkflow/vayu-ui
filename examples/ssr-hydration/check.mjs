// SSR with hydrate markers, then claim the same DOM nodes on the client.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { compile } from "../../dist/compiler.js";
import { renderToString } from "../../dist/server.js";

const root = path.resolve(import.meta.dirname, "../..");
const src = fs.readFileSync(path.join(import.meta.dirname, "src/App.tsx"), "utf8");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vayu-ex-hyd-"));
const opts = { hydrate: true, runtimeImport: `${root}/dist/index.js`, domImport: `${root}/dist/dom.js` };
fs.writeFileSync(path.join(dir, "server.mjs"),
  compile(src, { ...opts, target: "server" }).code.replaceAll('"vayu-ui"', `"${root}/dist/index.js"`));
fs.writeFileSync(path.join(dir, "client.mjs"),
  compile(src, opts).code.replaceAll('"vayu-ui"', `"${root}/dist/index.js"`));

const ServerApp = (await import(path.join(dir, "server.mjs"))).default;
const html = await renderToString(ServerApp);
console.log("SSR:", html);

const { Window } = await import("happy-dom");
const win = new Window();
globalThis.window = win; globalThis.document = win.document;
globalThis.Node = win.Node; globalThis.Element = win.Element;
globalThis.HTMLElement = win.HTMLElement; globalThis.Event = win.Event;
globalThis.CustomEvent = win.CustomEvent;

const container = document.createElement("div");
container.innerHTML = html;
document.body.appendChild(container);
const ssrButton = container.querySelector("button");

const ClientApp = (await import(path.join(dir, "client.mjs"))).default;
const { hydrate } = await import("../../dist/dom.js");
const dispose = hydrate(ClientApp, container);
if (dispose.mismatches !== 0) throw new Error(`mismatches: ${dispose.mismatches}`);
if (container.querySelector("button") !== ssrButton) throw new Error("button node not claimed");
ssrButton.click();
if (!container.querySelector("h1").textContent.includes("Count: 1")) {
  throw new Error("claimed tree not reactive: " + container.innerHTML);
}
console.log("ssr-hydration OK: nodes claimed, mismatches 0, click updates claimed text");
dispose();
