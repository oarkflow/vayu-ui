import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { setupDom } from "./helpers/dom.js";
import { h, hydrate, mount } from "vayu-ui/dom";
import { signal } from "vayu-ui/reactive";
import { renderToString } from "vayu-ui/server";
import { Icon, IconContext, createIcon } from "vayu-ui/icons";
import { iconCount, iconNames, IconsManifest, loadIcon, loadIconPack } from "vayu-ui/icons/catalog";
import { FiSearch } from "vayu-ui/icons/fi";
import { GrEdge } from "vayu-ui/icons/gr";
import { MdHome } from "vayu-ui/icons/md";

test("all generated exports render on the server and match pack metadata", async () => {
  let count = 0;
  assert.equal(IconsManifest.length, 31);
  for (const { id, count: expected, license, licenseUrl } of IconsManifest) {
    const pack = await loadIconPack(id);
    assert.ok(license && licenseUrl);
    assert.deepEqual(Object.keys(pack), iconNames[id]);
    assert.equal(Object.keys(pack).length, expected);
    for (const [name, component] of Object.entries(pack)) {
      const html = await renderToString(component);
      assert.match(html, /^<svg [^>]*viewBox="[^"]+"[^>]*>.*<\/svg>$/s, name);
      if (name !== "VscBlank") assert.match(html, /<(path|rect|circle|line|ellipse|polyline|polygon)\b/, name);
      assert.doesNotMatch(html, / (?:strokeWidth|fillRule|clipRule|strokeLinecap|strokeLinejoin)=/, name);
      count++;
    }
  }
  assert.equal(count, iconCount);
  assert.equal(count, 50939);
  assert.notEqual(await loadIcon("fa", "FaGithub"), await loadIcon("fa6", "FaGithub"));
  await assert.rejects(loadIcon("fi", "NoSuchIcon"), RangeError);
  await assert.rejects(loadIconPack("unknown"), RangeError);
});

test("icons escape titles, hide decorative SVGs, preserve transparent paths and scope definition IDs", async () => {
  const html = await renderToString(() => [
    h(FiSearch, { title: 'Find <a> & "b"' }), h(GrEdge), h(GrEdge), h(MdHome),
  ]);
  assert.match(html, /<title>Find &lt;a&gt; &amp; "b"<\/title>/);
  assert.match(html, /aria-label="Find &lt;a&gt; &amp; &quot;b&quot;"/);
  assert.match(html, /stroke-linecap="round"/);
  assert.match(html, /aria-hidden="true"/);
  assert.match(html, /<path fill="none"/);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, 8);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, id] of html.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(id));
  assert.match(html, /fill="url\(#/);
});

test("hydration claims the SVG and updates size, label, color, ref and listeners", async () => {
  const html = await renderToString(FiSearch);
  setupDom();
  document.body.innerHTML = html;
  const original = document.body.firstElementChild;
  const size = signal(20), title = signal("Search"), color = signal("purple");
  const ref = { current: null };
  let clicks = 0;
  const dispose = hydrate(() => h(FiSearch, { size, color, title, ref,
    className: "magnifier", onClick: () => clicks++ }), document.body);
  assert.equal(dispose.mismatches, 0);
  assert.equal(original, ref.current);
  for (const node of document.querySelectorAll("svg, svg *")) {
    assert.equal(node.namespaceURI, "http://www.w3.org/2000/svg");
  }
  assert.equal(original.getAttribute("class"), "magnifier");
  assert.equal(original.getAttribute("role"), "img");
  assert.equal(original.querySelector("title").textContent, "Search");
  size.set(32); color.set("blue"); title.set("");
  assert.equal(original.getAttribute("height"), "32");
  assert.equal(original.getAttribute("width"), "32");
  assert.equal(original.getAttribute("color"), "blue");
  assert.equal(original.querySelector("title"), null);
  assert.equal(original.getAttribute("aria-hidden"), "true");
  original.dispatchEvent(new window.MouseEvent("click"));
  dispose();
  original.dispatchEvent(new window.MouseEvent("click"));
  assert.equal(clicks, 1);
});

test("context defaults compose with caller props and custom trees", () => {
  setupDom();
  const Dot = createIcon({ tag: "svg", attr: { viewBox: "0 0 8 8" },
    child: [{ tag: "circle", attr: { cx: 4, cy: 4, r: 3 }, child: [] }] });
  const dispose = mount(() => h(IconContext.Provider, { value: { size: 16, color: "blue", className: "base" } },
    () => h(Icon, { icon: Dot, class: "dot", "aria-label": "Online", color: "green" })), document.body);
  const svg = document.querySelector("svg");
  assert.equal(svg.getAttribute("width"), "16");
  assert.equal(svg.getAttribute("class"), "base dot");
  assert.equal(svg.getAttribute("color"), "green");
  assert.equal(svg.getAttribute("aria-label"), "Online");
  assert.equal(svg.querySelector("circle").getAttribute("r"), "3");
  dispose();
});

test("named imports tree-shake unrelated icons and have no React runtime", async () => {
  const result = await build({
    stdin: { contents: 'export { FiSearch } from "vayu-ui/icons/fi"', resolveDir: process.cwd() },
    bundle: true, format: "esm", write: false, metafile: true,
  });
  assert.match(result.outputFiles[0].text, /FiSearch/);
  assert.doesNotMatch(result.outputFiles[0].text, /FiZoomOut/);
  assert.ok(!Object.keys(result.metafile.inputs).some(file => /node_modules|icons\/catalog/.test(file)));
});

test("native ESM deploys referenced packs under the chosen base with their credits", async () => {
  const { buildApp, createApp } = await import("../dist/cli.js");
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const os = await import("node:os");
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "icon-app-"));
  try {
    await createApp(root, "icons");
    await fs.writeFile(path.join(root, "src/App.tsx"),
      'import { FiSearch } from "vayu-ui/icons/fi"; export default function App() { return <FiSearch />; }');
    const dir = await buildApp({ root, bundle: false, base: "/demo" });
    const html = await fs.readFile(path.join(dir, "index.html"), "utf8");
    const map = JSON.parse(html.match(/<script type="importmap">(.+?)<\/script>/)[1]);
    assert.equal(map.imports["vayu-ui/icons/fi"], "/demo/__vayu/dist/icons/fi.js");
    assert.deepEqual(await fs.readdir(path.join(dir, "__vayu/dist/icons")), ["fi.js"]);
    assert.match(await fs.readFile(path.join(dir, "LICENSE.react-icons"), "utf8"), /Feather/);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
