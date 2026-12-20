import { setupDom } from "../../tests/helpers/dom.js";
console.assert = (c, m) => { if (!c) throw new Error(m || "assertion failed"); };
setupDom();
document.body.innerHTML = '<div id="app"></div>';
await import("./src/main.js");
const btn = document.querySelector("button");
console.assert(btn.textContent.includes("Count: 0"), "initial");
btn.click(); btn.click();
console.assert(btn.textContent.includes("Count: 2 / Double: 4"), btn.textContent);
// compiler path: App.tsx compiles to template cloning
import fs from "node:fs";
import { compile } from "../../dist/compiler.js";
const out = compile(fs.readFileSync(new URL("./src/App.tsx", import.meta.url), "utf8"),
  { filename: "App.tsx", runtimeImport: "../../dist/index.js", domImport: "../../dist/dom.js" });
console.assert(out.code.includes("__vayu_template"), "template cloning emitted");
console.log("counter OK:", btn.textContent.trim());
