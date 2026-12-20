// Build Vayu modules from the JSON trees in the pinned distribution. No
// React component is executed, and consumers do not need either dependency.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const source = path.dirname(require.resolve("react-icons"));
const out = path.join(root, "dist/icons");
fs.mkdirSync(out, { recursive: true });
const { IconsManifest } = await import(pathToFileURL(path.join(source, "lib/iconsManifest.mjs")));
const upstream = JSON.parse(fs.readFileSync(path.join(source, "package.json")));
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json")));
const packs = Object.keys(upstream.exports).filter(k => k !== "." && k !== "./lib").map(k => k.slice(2));
assert.deepEqual(packs.sort(), IconsManifest.map(p => p.id).sort(), "Upstream icon pack mismatch");
const header = `// Generated from react-icons ${upstream.version}. See LICENSE.react-icons for pack credits.\n`;
// Some upstream trees lost their fills during conversion and inherit both
// fill="none" and a zero-width stroke. Repair only wholly unpainted glyphs.
// Preserve intentional transparent paths in otherwise visible artwork.
function restorePaint(tree, name) {
  const shapes = [];
  const gradients = [];
  function walk(node, inherited) {
    const attrs = { ...inherited, ...node.attr };
    if (node.tag === "defs") {
      gradients.push(...node.child.filter(child => child.tag.endsWith("Gradient")));
      return;
    }
    if (node.tag !== "svg" && node.tag !== "g") shapes.push({ node, attrs });
    for (const child of node.child) walk(child, attrs);
  }
  walk(tree, { fill: "currentColor", stroke: "currentColor", strokeWidth: 0 });
  if (shapes.some(({ attrs }) => attrs.fill !== "none" ||
    (attrs.stroke !== "none" && Number(attrs.strokeWidth) > 0))) return;
  const layered = ["GrNpm", "GrZoom", "AiFillX"].includes(name);
  shapes.forEach(({ node }, i) => {
    const gradient = gradients[i]?.attr.id;
    node.attr.fill = gradient ? `url(#${gradient})` : layered && i > 0 ? "#fff" : "currentColor";
  });
}

const manifest = [];
const names = {};
for (const pack of IconsManifest) {
  const { id } = pack;
  assert.equal(pkg.exports["./icons/" + id]?.default, "./dist/icons/" + id + ".js");
  const read = ext => fs.readFileSync(path.join(source, id, "index." + ext), "utf8");
  const expected = Array.from(read("d.ts").matchAll(/export declare const (\w+): IconType;/g), m => m[1]);
  const js = [header, 'import { renderIcon } from "../icons.js";\n'];
  const types = [header, 'import type { IconType } from "../icons.js";\n'];
  const exported = [];
  for (const [, name, raw] of read("mjs").matchAll(/export function (\w+) \(props\) \{\s*return GenIcon\((.+)\)\(props\);/g)) {
    const tree = JSON.parse(raw);
    assert.ok(tree.tag === "svg" && tree.attr.viewBox && Array.isArray(tree.child), id + "/" + name);
    restorePaint(tree, name);
    exported.push(name);
    js.push(`export function ${name}(props) { return renderIcon(${JSON.stringify(tree)}, props); }\n`);
    types.push(`export declare const ${name}: IconType;\n`);
  }
  assert.ok(exported.length > 0 && new Set(exported).size === exported.length);
  assert.deepEqual(exported, expected, "Missing SVG data in " + id);
  names[id] = exported.sort();
  manifest.push({ ...pack, count: exported.length });
  fs.writeFileSync(path.join(out, id + ".js"), js.join(""));
  fs.writeFileSync(path.join(out, id + ".d.ts"), types.join(""));
}
const count = manifest.reduce((sum, pack) => sum + pack.count, 0);
const imports = packs.map(id => `  ${id}: () => import("./${id}.js")`).join(",\n");
fs.writeFileSync(path.join(out, "catalog.js"), header + `
export const IconsManifest = ${JSON.stringify(manifest, null, 2)};
export const iconCount = ${count};
export const iconNames = ${JSON.stringify(names)};
const loaders = {
${imports}
};
export async function loadIconPack(id) {
  if (!Object.hasOwn(loaders, id)) throw new RangeError("Unknown icon pack " + id);
  return loaders[id]();
}
export async function loadIcon(id, name) {
  const pack = await loadIconPack(id);
  if (!Object.hasOwn(pack, name)) throw new RangeError("Unknown icon " + id + "/" + name);
  return pack[name];
}
`);
fs.writeFileSync(path.join(out, "catalog.d.ts"), header + `
import type { IconType } from "../icons.js";
export type IconPack = ${packs.map(id => JSON.stringify(id)).join(" | ")};
export interface IconPackInfo {
  id: IconPack;
  name: string;
  projectUrl: string;
  license: string;
  licenseUrl: string;
  count: number;
}
export declare const IconsManifest: readonly IconPackInfo[];
export declare const iconCount: number;
export declare const iconNames: Readonly<Record<IconPack, readonly string[]>>;
export declare function loadIconPack(id: IconPack): Promise<Readonly<Record<string, IconType>>>;
export declare function loadIcon(id: IconPack, name: string): Promise<IconType>;
`);
fs.copyFileSync(path.join(source, "LICENSE"), path.join(out, "LICENSE.react-icons"));
console.error(`Generated ${count} SVG icons in ${manifest.length} packs from react-icons ${upstream.version}`);
