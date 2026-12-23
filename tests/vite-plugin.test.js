import { test } from "node:test";
import assert from "node:assert/strict";
import { vitePlugin } from "../dist/compiler.js";

test("vitePlugin compiles .tsx/.jsx before other plugins and ignores everything else", () => {
  const plugin = vitePlugin();
  assert.equal(plugin.name, "vayu");
  assert.equal(plugin.enforce, "pre");
  const out = plugin.transform("export const A = () => <p class=\"x\">hi</p>;", "/src/A.tsx");
  assert.match(out.code, /__vayu_template/);
  assert.equal(plugin.transform("export const A = 1;", "/src/a.ts"), null);
  assert.equal(plugin.transform("body{}", "/src/a.css"), null);
});

test("vitePlugin forwards compiler options (server target, hydrate)", () => {
  const server = vitePlugin({ target: "server" }).transform("export const A = () => <p>hi</p>;", "/A.tsx");
  assert.match(server.code, /__vayu_h\("p"/);
  const hydrate = vitePlugin({ hydrate: true }).transform("export const A = () => <p>{1}</p>;", "/A.tsx");
  assert.match(hydrate.code, /data-vb/);
});
