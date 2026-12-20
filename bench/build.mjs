// Builds benchmark bundles for every framework with esbuild (minified,
// production, browser conditions) and measures raw/gzip/brotli sizes.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { build } from "esbuild";
import { compile as compileSvelte } from "svelte/compiler";
import { compile as compileVayu } from "../dist/compiler.js";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const outDir = path.join(root, "bench", "dist");
fs.mkdirSync(outDir, { recursive: true });

function prepareSvelte(dir) {
  const src = fs.readFileSync(path.join(dir, "svelte-app.svelte"), "utf8");
  const { js } = compileSvelte(src, { filename: "svelte-app.svelte" });
  fs.writeFileSync(path.join(dir, "svelte-app.svelte.js"), js.code);
}
function prepareVayu(dir) {
  const src = fs.readFileSync(path.join(dir, "vayu.tsx"), "utf8");
  const { code } = compileVayu(src, {
    filename: "vayu.tsx",
    // Keep checked-in generated adapters portable across checkout paths.
    runtimeImport: "../../dist/index.js",
  });
  fs.writeFileSync(path.join(dir, "vayu.compiled.js"), code);
}

export async function buildAll() {
  prepareSvelte(path.join(root, "bench/apps"));
  prepareSvelte(path.join(root, "bench/counter"));
  prepareVayu(path.join(root, "bench/apps"));
  prepareVayu(path.join(root, "bench/counter"));
  const entries = {
    vayu: "bench/apps/vayu.compiled.js",
    react: "bench/apps/react.js",
    solid: "bench/apps/solid.js",
    lithe: "bench/apps/lithe.js",
    vue: "bench/apps/vue.js",
    svelte: "bench/apps/svelte-entry.js",
    "vayu-counter": "bench/counter/vayu.compiled.js",
    "react-counter": "bench/counter/react.js",
    "solid-counter": "bench/counter/solid.js",
    "lithe-counter": "bench/counter/lithe.js",
    "vue-counter": "bench/counter/vue.js",
    "svelte-counter": "bench/counter/svelte-entry.js",
  };
  const sizes = {};
  for (const [name, entry] of Object.entries(entries)) {
    const outfile = path.join(outDir, name + ".js");
    await build({
      entryPoints: [path.join(root, entry)],
      bundle: true,
      minify: true,
      format: "esm",
      platform: "browser",
      conditions: ["browser", "production"],
      define: { "process.env.NODE_ENV": '"production"' },
      // Main entry re-exports server/compiler loaders whose Node-only
      // dynamic imports must stay external in browser bundles.
      external: ["node:*", "typescript"],
      outfile,
      logLevel: "silent",
    });
    const code = fs.readFileSync(outfile);
    sizes[name] = {
      raw: code.length,
      gzip: zlib.gzipSync(code, { level: 9 }).length,
      brotli: zlib.brotliCompressSync(code, {
        params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
      }).length,
    };
  }
  return sizes;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const sizes = await buildAll();
  for (const [name, s] of Object.entries(sizes)) {
    console.log(`${name.padEnd(16)} raw ${String(s.raw).padStart(7)}  gzip ${String(s.gzip).padStart(7)}  brotli ${String(s.brotli).padStart(7)}`);
  }
}
