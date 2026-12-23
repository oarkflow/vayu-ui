// Vayu UI CLI: create / dev / build / preview / prerender.
// Dev server compiles TSX on request with HMR: component modules are
// hot-swapped in place via SSE + dynamic import; CSS swaps without reload;
// anything else falls back to a full reload.
// Build emits plain ESM + import map (no bundler required); --bundle uses
// esbuild when available in the project.
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import zlib from "node:zlib";
import crypto from "node:crypto";
import os from "node:os";
import { generateCss, extractClasses, expandApply, type GenerateCssOptions } from "../styles/index.js";

const PKG_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const pkg = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, "package.json"), "utf8"));
// Expand "./icons/*" style subpath patterns into one entry per generated file.
function expandExport(key: string, target: any): [string, string][] {
  if (!key.includes("*")) return [["vayu" + key.slice(1), target.default.slice(2)]];
  const file: string = target.default.slice(2);
  const [prefix, suffix] = file.split("*");
  const dir = path.dirname(path.join(PKG_ROOT, prefix + "x"));
  if (!fs.existsSync(dir)) return [];
  const stem = prefix.slice(prefix.lastIndexOf("/") + 1);
  return fs.readdirSync(dir)
    .filter(name => name.startsWith(stem) && name.endsWith(suffix) && !name.endsWith(".d.ts"))
    .map(name => {
      const id = name.slice(stem.length, name.length - suffix.length);
      return ["vayu" + key.slice(1).replace("*", id), file.replace("*", id)] as [string, string];
    });
}
const clientModules = Object.fromEntries(Object.entries(pkg.exports)
  .filter(([key, target]) => typeof target === "object" && !["./compiler", "./eslint-plugin"].includes(key))
  .flatMap(([key, target]: [string, any]) => expandExport(key, target)));

const MIME: Record<string, string> = {
  ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon",
  ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif",
  ".woff2": "font/woff2", ".map": "application/json", ".txt": "text/plain", ".xml": "application/xml",
  ".webmanifest": "application/manifest+json", ".wasm": "application/wasm",
};

export interface VayuConfig {
  base?: string;
  paths?: { src?: string; public?: string; out?: string; entry?: string };
  srcDir?: string;
  publicDir?: string;
  outDir?: string;
  entry?: string;
  server?: { host?: string; port?: number; previewPort?: number };
  build?: {
    bundle?: boolean; chunking?: "split" | "single" | "none"; hydrate?: boolean;
    sourcemap?: boolean; compress?: boolean; mode?: string; target?: string | string[];
    minify?: boolean; entryNames?: string; chunkNames?: string; assetNames?: string;
    external?: string[]; define?: Record<string, string>;
  };
  css?: GenerateCssOptions;
}

const CONFIG_FILES = [".vayurc", ".vayurc.json", "vayu.config", "vayu.config.json"];
const DEFAULT_CONFIG: VayuConfig = {
  paths: { src: "src", public: "public", out: "dist", entry: "src/main.tsx" },
  server: { host: "127.0.0.1", port: 5173, previewPort: 4173 },
  build: { bundle: true, chunking: "split", hydrate: false, sourcemap: false, compress: false, mode: "production", target: "es2022", minify: true },
};

/** Load JSON from vayu.config.json, .vayurc.json, vayu.config, or .vayurc. */
export function loadVayuConfig(root = process.cwd()): VayuConfig {
  for (const name of CONFIG_FILES) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) continue;
    let config: unknown;
    try { config = JSON.parse(fs.readFileSync(file, "utf8")); }
    catch (error) { throw new Error(`Unable to parse ${file}: ${String(error)}`); }
    if (!config || typeof config !== "object" || Array.isArray(config)) throw new Error(`${file} must contain a JSON object`);
    const value = config as Record<string, unknown>;
    for (const key of ["paths", "server", "build", "css"]) {
      if (value[key] !== undefined && (!value[key] || typeof value[key] !== "object" || Array.isArray(value[key]))) {
        throw new Error(`${file}: ${key} must be an object`);
      }
    }
    return config as VayuConfig;
  }
  return {};
}

function configPaths(root: string, config: VayuConfig) {
  const dirs = { ...DEFAULT_CONFIG.paths, ...config.paths };
  const resolveInside = (value: string | undefined, fallback: string) => {
    const full = path.resolve(root, value || fallback);
    const relative = path.relative(root, full);
    if (relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative)) {
      throw new Error(`Vayu config path must stay inside the project root: ${value}`);
    }
    return full;
  };
  const srcDir = resolveInside(config.srcDir ?? dirs.src, "src");
  const entry = resolveInside(config.entry ?? config.paths?.entry, path.join(path.relative(root, srcDir), "main.tsx"));
  const entryFromSrc = path.relative(srcDir, entry);
  if (entryFromSrc === ".." || entryFromSrc.startsWith(".." + path.sep) || path.isAbsolute(entryFromSrc)) {
    throw new Error(`Vayu entry must be inside the configured source directory: ${entry}`);
  }
  return {
    srcDir,
    publicDir: resolveInside(config.publicDir ?? dirs.public, "public"),
    outDir: resolveInside(config.outDir ?? dirs.out, "dist"),
    entry,
  };
}

/** Resolve a URL pathname inside `base`; null on malformed or escaping paths. */
export function safeJoin(base: string, urlPath: string): string | null {
  let decoded: string;
  try { decoded = decodeURIComponent(urlPath); } catch { return null; }
  return safeJoinDecoded(base, decoded);
}

function safeJoinDecoded(base: string, decoded: string): string | null {
  if (decoded.includes("\0")) return null;
  const root = path.resolve(base);
  const full = path.resolve(root, "." + path.sep + decoded.replace(/^\/+/, ""));
  const inside = (candidate: string, dir: string) => candidate === dir || candidate.startsWith(dir + path.sep);
  if (!inside(full, root)) return null;
  let realRoot: string;
  try { realRoot = fs.realpathSync(root); }
  catch (error: any) { return error?.code === "ENOENT" ? full : null; }
  try {
    const real = fs.realpathSync(full);
    return inside(real, realRoot) ? full : null;
  } catch (error: any) {
    if (error?.code !== "ENOENT" && error?.code !== "ENOTDIR") return null;
    // A missing leaf can still pass through an existing symlink. Check the
    // nearest existing ancestor so extensionless resolution cannot escape.
    let ancestor = path.dirname(full);
    while (ancestor !== root && !fs.existsSync(ancestor)) ancestor = path.dirname(ancestor);
    try { return inside(fs.realpathSync(ancestor), realRoot) ? full : null; }
    catch { return null; }
  }
}

function hasDotPathSegment(pathname: string) {
  return pathname.split(/[\\/]+/).some(segment => segment.startsWith("."));
}

function hasAssetExtension(pathname: string) { return Object.hasOwn(MIME, path.extname(pathname).toLowerCase()); }

function isLoopbackHost(host: string) {
  return host === "localhost" || host === "::1" || host.startsWith("127.") || host.startsWith("::ffff:127.");
}

function displayHost(host: string) { return host.includes(":") ? `[${host}]` : host; }

/** Parse KEY=VALUE lines (quotes, # comments, blank lines). */
function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || line.trimStart().startsWith("#")) continue;
    let v = m[2];
    if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1); else v = v.replace(/\s+#.*$/, "");
    out[m[1]] = v;
  }
  return out;
}

/**
 * Client env: only VAYU_-prefixed variables are exposed (so secrets are never
 * bundled by accident). Sources, lowest to highest priority: .env,
 * .env.local, .env.[mode], .env.[mode].local, then process.env.
 */
export function loadEnv(root: string, mode: string, base = "/"): Record<string, any> {
  const raw: Record<string, string> = {};
  for (const name of [".env", ".env.local", `.env.${mode}`, `.env.${mode}.local`]) {
    const file = path.join(root, name);
    if (fs.existsSync(file)) Object.assign(raw, parseEnv(fs.readFileSync(file, "utf8")));
  }
  for (const [k, v] of Object.entries(process.env)) if (k.startsWith("VAYU_") && v !== undefined) raw[k] = v;
  const env: Record<string, any> = {};
  for (const [k, v] of Object.entries(raw)) if (k.startsWith("VAYU_")) env[k] = v;
  return { ...env, MODE: mode, DEV: mode === "development", PROD: mode === "production", BASE_URL: base, SSR: false };
}

/** Inline import.meta.env.KEY / import.meta.env at build time. */
export function applyEnv(code: string, env: Record<string, any>): string {
  if (!code.includes("import.meta.env")) return code;
  return code.replace(/import\.meta\.env(?:\.([A-Za-z_$][\w$]*))?/g, (_m, key) => {
    if (!key) return JSON.stringify(env);
    return key in env ? JSON.stringify(env[key]) : "undefined";
  });
}

function normalizeBase(base = "/") {
  let b = base.trim() || "/";
  if (/[?#\\\0"'<>]/.test(b)) throw new Error(`Invalid base path: ${base}`);
  if (!b.startsWith("/")) b = "/" + b;
  return b.endsWith("/") ? b : b + "/";
}
/** Prefix root-absolute src/href in HTML with the deploy base path. */
function applyBase(html: string, base: string) {
  if (base === "/") return html;
  return html.replace(/(\s(?:src|href))=(["'])\/(?!\/)/g, `$1=$2${base}`);
}

/**
 * Inline `@import "vayu/<file>.css";` (also url(...) form) from the package's string exports, e.g. the styled kit:
 * `@import "vayu/kit.css";`. Other imports are left for the browser/bundler.
 */
export function inlinePackageCss(css: string): string {
  return css.replace(/@import\s+(?:url\(\s*)?["']vayu\/([^"']+\.css)["']\s*\)?\s*;/g, (all, rel: string) => {
    const target = (pkg.exports as any)["./" + rel];
    if (typeof target !== "string") return all;
    const file = path.join(PKG_ROOT, target);
    return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : all;
  });
}

/** Prefix root-absolute url(/x) references in CSS with the deploy base. */
export function rewriteCssUrls(css: string, base: string): string {
  if (base === "/") return css;
  return css.replace(/url\(\s*(["']?)\/(?!\/)/g, `url($1${base}`);
}

async function loadCompiler() {
  try {
    return await import("../compiler/index.js");
  } catch {
    console.error("vayu: compiling TSX requires the `typescript` package. Run: pnpm add -D typescript");
    process.exit(1);
  }
}

type ProjectAliases = { baseUrl: string; paths: Record<string, string[]> };

async function projectAliases(root: string): Promise<ProjectAliases> {
  const ts = (await import("typescript")).default;
  const configPath = path.join(root, "tsconfig.json");
  let paths: Record<string, string[]> = {};
  let baseUrl = root;
  if (fs.existsSync(configPath)) {
    const config = ts.readConfigFile(configPath, ts.sys.readFile);
    if (!config.error) {
      const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root, undefined, configPath);
      paths = Object.fromEntries(Object.entries(parsed.options.paths || {}).map(([key, values]) => [key, values.map((v) => path.resolve(parsed.options.baseUrl || root, v))]));
      baseUrl = parsed.options.baseUrl || root;
    }
  }
  paths["~/*"] ||= [path.join(root, "src", "*")];
  paths["@/*"] ||= [path.join(root, "src", "*")];
  return { baseUrl, paths };
}

function applyAlias(specifier: string, aliases: ProjectAliases): string | null {
  const patterns = Object.keys(aliases.paths).sort((a, b) => b.length - a.length);
  for (const pattern of patterns) {
    const star = pattern.indexOf("*");
    if (star < 0) {
      if (specifier === pattern) return aliases.paths[pattern][0] || null;
      continue;
    }
    const before = pattern.slice(0, star);
    const after = pattern.slice(star + 1);
    if (!specifier.startsWith(before) || !specifier.endsWith(after)) continue;
    const matched = specifier.slice(before.length, specifier.length - after.length);
    const target = aliases.paths[pattern]?.[0];
    if (target) return target.replace("*", matched);
  }
  return null;
}

function resolveSourceFile(candidate: string): string | null {
  const extensions = ["", ".tsx", ".ts", ".jsx", ".js", ".mjs", ".css", ".json"];
  for (const suffix of extensions) {
    const file = candidate + suffix;
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  }
  for (const suffix of ["index.tsx", "index.ts", "index.jsx", "index.js", "index.mjs"] ) {
    const file = path.join(candidate, suffix);
    if (fs.existsSync(file)) return file;
  }
  // NodeNext projects commonly write `.js` specifiers in TypeScript source;
  // TypeScript resolves those to the matching `.ts` implementation.
  if (/\.(m?js|jsx)$/.test(candidate)) {
    const withoutExtension = candidate.replace(/\.(m?js|jsx)$/, "");
    for (const suffix of [".tsx", ".ts", ".jsx", ".js", ".mjs"]) {
      const file = withoutExtension + suffix;
      if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
    }
  }
  return null;
}

function mappedSource(specifier: string, sourceFile: string, root: string, aliases: ProjectAliases): string | null {
  const aliasPath = applyAlias(specifier, aliases);
  if (aliasPath) return resolveSourceFile(path.resolve(aliasPath));
  if (specifier.startsWith("./") || specifier.startsWith("../")) {
    return resolveSourceFile(path.resolve(path.dirname(sourceFile), specifier));
  }
  // TypeScript resolves bare paths through baseUrl when configured.
  if (aliases.baseUrl !== root) return resolveSourceFile(path.resolve(aliases.baseUrl, specifier));
  return null;
}

function rewriteModuleSpecifiers(code: string, sourceFile: string, root: string, aliases: ProjectAliases, mode: "dev" | "build", outDir?: string, base = "/"): string {
  const expression = /(\bfrom\s*|\bimport\s*(?:\(\s*)?)(["'])([^"']+)\2/g;
  return code.replace(expression, (all, lead: string, quote: string, specifier: string) => {
    const isAlias = applyAlias(specifier, aliases) !== null;
    const resolved = mappedSource(specifier, sourceFile, root, aliases);
    if (!resolved || (!isAlias && !specifier.startsWith("./") && !specifier.startsWith("../"))) return all;
    if (mode === "dev") {
      const prefix = base === "/" ? "" : base.slice(0, -1);
      const webPath = prefix + "/" + path.relative(root, resolved).replace(/\\/g, "/").replace(/\.(tsx?|jsx?|mjs)$/, "");
      return `${lead}${quote}${webPath}${quote}`;
    }
    const sourceRel = path.relative(root, sourceFile).replace(/\\/g, "/");
    const targetRel = path.relative(root, resolved).replace(/\\/g, "/").replace(/\.(tsx?|jsx?)$/, ".js");
    const fromOutput = path.join(outDir || path.join(root, "dist"), sourceRel.replace(/\.(tsx?|jsx?)$/, ".js"));
    const targetOutput = path.join(outDir || path.join(root, "dist"), targetRel);
    let relative = path.relative(path.dirname(fromOutput), targetOutput).replace(/\\/g, "/");
    if (!relative.startsWith(".")) relative = "./" + relative;
    return `${lead}${quote}${relative}${quote}`;
  });
}

export async function createApp(dir: any, name = path.basename(dir), { force = false, pwa = false }: { force?: boolean; pwa?: boolean } = {}) {
  const files: Record<string, string | Buffer> = {
    "vayu.config.json": JSON.stringify({
      paths: { src: "src", public: "public", out: "dist", entry: "src/main.tsx" },
      base: "/",
      server: { host: "127.0.0.1", port: 5173, previewPort: 4173 },
      build: { bundle: true, chunking: "split", hydrate: false, sourcemap: false, compress: false, target: "es2022" },
    }, null, 2) + "\n",
    "package.json": JSON.stringify({
      name, version: "0.1.0", private: true, type: "module",
      scripts: { dev: "vayu dev", build: "vayu build", "build:hydrate": "vayu build --hydrate", preview: "vayu preview" },
      dependencies: { "vayu": "^" + pkg.version },
      devDependencies: { typescript: "^5.9.0", esbuild: "^0.28.0" },
    }, null, 2) + "\n",
    "index.html": `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
${pwa ? '<meta name="theme-color" content="#101828"><link rel="icon" href="/vayu-icon.svg" type="image/svg+xml">\n<link rel="manifest" href="/manifest.webmanifest">\n<link rel="apple-touch-icon" sizes="180x180" href="/vayu-icon-180.png">' : ""}
<title>${name}</title></head>
<body><div id="app"></div><script type="module" src="/src/main.tsx"></script></body>
</html>
`,
    "src/main.tsx": `import { createApp } from "vayu";
import App from "./App";

createApp(App).mount(document.getElementById("app")!);
${pwa ? '\nif ("serviceWorker" in navigator && import.meta.env.PROD) {\n  window.addEventListener("load", () => {\n    const base = import.meta.env.BASE_URL;\n    void navigator.serviceWorker.register(new URL("sw.js", new URL(base, location.origin)), { scope: base })\n      .catch((error) => console.error("Vayu offline support could not start:", error));\n  });\n}\n' : ""}
`,
    "src/App.tsx": `import { signal, computed } from "vayu";

export default function App() {
  const count = signal(0, { name: "count" });
  const double = computed(() => count() * 2);
  return (
    <main>
      <h1>Hello from Vayu UI</h1>
      <button onClick={() => count.update((n) => n + 1)}>
        Count: {count} / Double: {double}
      </button>
    </main>
  );
}
`,
    "tsconfig.json": JSON.stringify({
      compilerOptions: {
        target: "ES2022", module: "ESNext", moduleResolution: "bundler",
        jsx: "react-jsx", jsxImportSource: "vayu", strict: true, skipLibCheck: true,
        baseUrl: ".", paths: { "@/*": ["src/*"], "~/*": ["src/*"] },
      },
      include: ["src"],
    }, null, 2) + "\n",
    "README.md": `# ${name}\n\nBuilt with Vayu UI.\n\n\`\`\`bash\npnpm install\npnpm dev\npnpm build\npnpm preview\n\`\`\`\n`,
  };
  if (pwa) {
    files["public/manifest.webmanifest"] = JSON.stringify({
      id: "./", name, short_name: name.slice(0, 12), start_url: "./", scope: "./", display: "standalone",
      background_color: "#ffffff", theme_color: "#101828",
      icons: [
        { src: "./vayu-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "./vayu-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
        { src: "./vayu-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      ],
    }, null, 2) + "\n";
    files["public/vayu-icon.svg"] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#101828"/><path d="M85 112h92l79 203 79-203h92L294 414h-76z" fill="#fff"/><path d="m252 282 35 89-31 43-51-132z" fill="#22d3ee"/></svg>\n`;
    files["public/vayu-icon-180.png"] = fs.readFileSync(path.join(PKG_ROOT, "src/cli/assets/vayu-icon-180.png"));
    files["public/vayu-icon-192.png"] = fs.readFileSync(path.join(PKG_ROOT, "src/cli/assets/vayu-icon-192.png"));
    files["public/vayu-icon-512.png"] = fs.readFileSync(path.join(PKG_ROOT, "src/cli/assets/vayu-icon-512.png"));
    files["public/sw.js"] = `const PREFIX = "${name.replace(/[^a-z0-9-]/gi, "-")}-";
const CACHE = PREFIX + "shell-v1";
const ROOT = new URL("./", self.registration.scope).pathname;
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(ROOT)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/__vayu/") || url.pathname === "/api" || url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(async (response) => {
      if (response.ok) await caches.open(CACHE).then((cache) => cache.put(ROOT, response.clone()));
      return response;
    }).catch(async () => (await caches.match(ROOT)) || Response.error()));
    return;
  }
  event.respondWith(caches.match(request).then((cached) => {
    const update = fetch(request).then(async (response) => {
      if (response.ok && response.type === "basic") await caches.open(CACHE).then((cache) => cache.put(request, response.clone()));
      return response;
    }).catch(() => cached || Response.error());
    event.waitUntil(update.then(() => undefined).catch(() => {}));
    return cached || update;
  }));
});
`;
    files["README.md"] += "\nPWA mode is enabled: the app registers a service worker in production, serves `manifest.webmanifest`, and caches the app shell and same-origin static assets for offline use. Update the manifest icon and cache name when rebranding or changing deployment scope.\n";
  }
  const existing = Object.keys(files).filter(file => {
    const full = path.join(dir, file);
    try { fs.lstatSync(full); return true; } catch (error: any) { if (error?.code === "ENOENT") return false; throw error; }
  });
  if (existing.length && !force) {
    throw new Error(`Refusing to overwrite existing scaffold file${existing.length === 1 ? "" : "s"}: ${existing.join(", ")}. Pass --force to replace them.`);
  }
  for (const [file, content] of Object.entries(files)) {
    const full = path.join(dir, file);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    const root = fs.realpathSync(dir);
    const parent = fs.realpathSync(path.dirname(full));
    if (parent !== root && !parent.startsWith(root + path.sep)) throw new Error(`Refusing to write scaffold file outside target directory: ${file}`);
    try {
      if (fs.lstatSync(full).isSymbolicLink()) throw new Error(`Refusing to follow scaffold symlink: ${file}`);
    } catch (error: any) { if (error?.code !== "ENOENT") throw error; }
    fs.writeFileSync(full, content, { flag: force ? "w" : "wx" });
  }
  console.log(`Created ${name} in ${dir}\n\nNext:\n  cd ${path.basename(dir)}\n  pnpm install\n  pnpm dev`);
}

const UTILITIES_LINK = '<link rel="stylesheet" href="/__vayu/utilities.css">';
const utilitiesLink = (base = "/") => `<link rel="stylesheet" href="${base}__vayu/utilities.css">`;

function appCssConfig(root: string) {
  return loadVayuConfig(root).css || {};
}

/** Scan the app's reachable source modules and generate only used utilities. */
export async function collectUtilitiesCss(root: string): Promise<string> {
  const chunks: string[] = [];
  const srcDir = configPaths(root, loadVayuConfig(root)).srcDir;
  const aliases = await projectAliases(root);
  const visited = new Set<string>();
  const visit = (file: string) => {
    const full = path.resolve(file);
    if (visited.has(full) || !fs.existsSync(full) || !fs.statSync(full).isFile()) return;
    visited.add(full);
    const source = fs.readFileSync(full, "utf8");
    chunks.push(source);
    if (!/\.(tsx?|jsx?|mjs)$/.test(full)) return;
    const imports = /(?:\b(?:import|export)\s+(?:[^'";]*?\s+from\s*)?|\bimport\s*\(\s*)["']([^"']+)["']/g;
    for (const match of source.matchAll(imports)) {
      const imported = mappedSource(match[1], full, root, aliases);
      if (imported) visit(imported);
    }
  };
  const main = ["main.tsx", "main.ts", "main.jsx", "main.js", "main.mjs"]
    .map((file) => path.join(srcDir, file)).find((file) => fs.existsSync(file));
  if (main) visit(main);
  else {
    const walk = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name === "dist") continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(tsx?|jsx?|mjs|html)$/.test(entry.name)) visit(full);
      }
    };
    walk(srcDir);
  }
  const indexHtml = path.join(root, "index.html");
  if (fs.existsSync(indexHtml)) chunks.push(fs.readFileSync(indexHtml, "utf8"));
  const config = appCssConfig(root);
  const safelist = Array.isArray(config.safelist) ? config.safelist : [];
  const classes = [...extractClasses(chunks.join("\n")), ...safelist];
  return generateCss(classes, { ...config, preflight: config.preflight });
}

function importMapScript(base = "/") {
  return `<script type="importmap">${JSON.stringify({
    imports: Object.fromEntries(Object.entries(clientModules).map(([name, file]) => [name, base + "__vayu/" + file])),
  })}</script>`;
}


function hmrClientScript(base = "/") {
  const prefix = base === "/" ? "" : base.slice(0, -1);
  return `<script>
(() => {
  const entry = document.querySelector('script[type="module"][src]');
  const entryPath = entry ? new URL(entry.src).pathname : null;
  const es = new EventSource("${prefix}/__vayu/hmr");
  es.onmessage = async (e) => {
    let msg;
    try { msg = JSON.parse(e.data); } catch { location.reload(); return; }
    if (msg.type === "css") {
      let swapped = false;
      document.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
        const url = new URL(link.href);
        if (url.pathname === msg.path) { url.searchParams.set("t", msg.t); link.href = url; swapped = true; }
      });
      if (!swapped) location.reload();
      return;
    }
    if (msg.type !== "update" || msg.path === entryPath) { location.reload(); return; }
    const before = window.__VAYU_HOT_COUNT__ || 0;
    try {
      await import(msg.path + "?t=" + msg.t);
      if ((window.__VAYU_HOT_COUNT__ || 0) === before) location.reload();
      else console.debug("[vayu hmr] updated", msg.path);
    } catch (err) {
      console.error("[vayu hmr] update failed, reloading", err);
      location.reload();
    }
  };
})();
</script>`;
}

export async function devServer(options: any = {}) {
  let { root = process.cwd() } = options;
  root = fs.realpathSync(root);
  const config = loadVayuConfig(root);
  const paths = configPaths(root, config);
  const base = normalizeBase(config.base ?? "/");
  const port = options.port ?? config.server?.port ?? 5173;
  const host = options.host ?? config.server?.host ?? "127.0.0.1";
  const { compile } = await loadCompiler();
  const aliases = await projectAliases(root);
  const clients: any = new Set();
  const devEnv = loadEnv(root, "development", base);
  const prefix = base === "/" ? "" : base.slice(0, -1);
  const runtimeRoot = fs.realpathSync(path.resolve(PKG_ROOT, "dist"));
  const blockedRuntimeFiles = new Set(["cli.js", "compiler.js", "eslint-plugin.js"]);
  const watcher = fs.watch(root, { recursive: true }, (event: any, file: any) => {
    if (!file || file.includes("node_modules") || file.includes("dist/")) return;
    const rel = prefix + "/" + file.split(path.sep).join("/");
    const ext = path.extname(file);
    const type = [".tsx", ".ts", ".jsx", ".js", ".mjs"].includes(ext) ? "update"
      : ext === ".css" ? "css" : "reload";
    const payload = JSON.stringify({ type, path: rel, t: Date.now() });
    for (const res of clients) res.write(`data: ${payload}\n\n`);
    if (type === "update") {
      const cssPayload = JSON.stringify({ type: "css", path: `${prefix}/__vayu/utilities.css`, t: Date.now() });
      for (const res of clients) res.write(`data: ${cssPayload}\n\n`);
    }
  });
  const server = http.createServer(async (req: any, res: any) => {
    let url: URL;
    try { url = new URL(req.url, "http://localhost"); }
    catch { res.writeHead(400, { "content-type": "text/plain" }); return res.end("Bad request"); }
    let pathname: string;
    try { pathname = decodeURIComponent(url.pathname); }
    catch { res.writeHead(400, { "content-type": "text/plain" }); return res.end("Bad request"); }
    if (hasDotPathSegment(pathname)) {
      res.writeHead(403, { "content-type": "text/plain" }); return res.end("Forbidden");
    }
    if (base !== "/" && pathname === base.slice(0, -1)) { res.writeHead(308, { location: base }); return res.end(); }
    if (base !== "/" && pathname !== "/") {
      if (!pathname.startsWith(base)) { res.writeHead(404, { "content-type": "text/plain" }); return res.end("Not found"); }
      pathname = "/" + pathname.slice(base.length);
    }
    if (pathname === "/__vayu/hmr" || pathname === "/__vayu/reload") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      res.write(": connected\n\n");
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }
    if (pathname === "/__vayu/utilities.css") {
      res.writeHead(200, { "content-type": "text/css", "cache-control": "no-store" });
      return res.end(rewriteCssUrls(await collectUtilitiesCss(root), base));
    }
    if (pathname.startsWith("/__vayu/dist/")) {
      const file = safeJoin(runtimeRoot, pathname.slice("/__vayu/dist/".length));
      const relative = file ? path.relative(runtimeRoot, file).split(path.sep).join("/") : "";
      const privateModule = relative.startsWith("compiler/") || relative.startsWith("eslint/");
      if (file && !privateModule && !blockedRuntimeFiles.has(relative) && path.extname(file) === ".js" && fs.existsSync(file) && fs.statSync(file).isFile()) {
        res.writeHead(200, { "content-type": "text/javascript" });
        return res.end(fs.readFileSync(file));
      }
      res.writeHead(404, { "content-type": "text/plain" });
      return res.end("Runtime module not found");
    }
    const publicRel = path.relative(root, paths.publicDir).split(path.sep).join("/");
    const publicFile = pathname === "/" ? null : safeJoin(root, `/${publicRel}${pathname}`);
    let filePath = publicFile && fs.existsSync(publicFile) && fs.statSync(publicFile).isFile()
      ? publicFile
      : safeJoin(root, pathname === "/" ? "index.html" : url.pathname);
    if (!filePath) {
      res.writeHead(403, { "content-type": "text/plain" }); return res.end("Forbidden");
    }
    // extensionless imports: ./App -> App.tsx / App.ts / App.js. A same-named
    // directory (examples/ui/ next to examples/ui.tsx) must not shadow the file.
    let escapedCandidate = false;
    const resolveFile = (f: string) => {
      const safe = safeJoin(root, path.relative(root, f));
      if (!safe) escapedCandidate = true;
      return safe && fs.existsSync(safe) && fs.statSync(safe).isFile() ? safe : null;
    };
    let resolved = resolveFile(filePath);
    if (!resolved) {
      for (const ext of [".tsx", ".ts", ".jsx", ".js", ".mjs", "/index.tsx", "/index.ts", "/index.jsx", "/index.js"]) {
        resolved = resolveFile(filePath + ext);
        if (resolved) break;
      }
    }
    if (!resolved) {
      if (escapedCandidate) { res.writeHead(403, { "content-type": "text/plain" }); return res.end("Forbidden"); }
      // A missing asset must 404; only extensionless routes get the SPA fallback.
      // (Serving index.html for a missing .js yields a confusing MIME-type error.)
      const navigation = req.method === "GET" && String(req.headers.accept || "").includes("text/html");
      if (hasAssetExtension(pathname) || !navigation) {
        res.writeHead(404, { "content-type": "text/plain" });
        return res.end("Not found: " + pathname);
      }
      resolved = resolveFile(path.join(root, "index.html"));
      if (!resolved) { res.writeHead(404, { "content-type": "text/plain" }); return res.end("Not found"); }
    }
    filePath = resolved;
    const ext = path.extname(filePath);
    try {
      if ([".tsx", ".jsx", ".ts", ".js", ".mjs"].includes(ext)) {
        const source = fs.readFileSync(filePath, "utf8");
        const { code: compiled } = compile(source, { filename: path.relative(root, filePath), hmr: true });
        const code = applyEnv(rewriteModuleSpecifiers(compiled, filePath, root, aliases, "dev", undefined, base), devEnv);
        res.writeHead(200, { "content-type": "text/javascript", "cache-control": "no-store" });
        return res.end(code);
      }
      let content = fs.readFileSync(filePath);
      if (ext === ".css") content = Buffer.from(expandApply(inlinePackageCss(content.toString())));
      if (ext === ".html") {
        let html = content.toString();
        const entryRel = path.relative(root, configPaths(root, config).entry).split(path.sep).join("/");
        html = html.replace(/<script\b(?=[^>]*\btype=["']module["'])[^>]*\bsrc\s*=\s*(["'])[^"']+\1[^>]*>/i,
          `<script type="module" src="/${entryRel}"></script>`);
        if (!html.includes("importmap")) html = html.replace("</head>", importMapScript(base) + "</head>");
        if (!html.includes("utilities.css")) html = html.replace("</head>", utilitiesLink(base) + "</head>");
        html = applyBase(html, base).replace("</body>", hmrClientScript(base) + "</body>");
        content = Buffer.from(html);
      }
      res.writeHead(200, { "content-type": MIME[ext] || "application/octet-stream", "cache-control": "no-store" });
      res.end(content);
    } catch (err: any) {
      res.writeHead(500, { "content-type": "text/plain" });
      res.end(String(err.stack || err));
    }
  });
  try {
    await new Promise<void>((resolve, reject) => server.once("error", reject).listen(port, host, resolve));
  } catch (error) {
    watcher.close();
    throw error;
  }
  const address = server.address() as { port: number };
  if (!isLoopbackHost(host)) console.warn(`WARNING: Vayu UI dev server is exposed on ${host}; only use this on a trusted network.`);
  console.log(`Vayu UI dev server: http://${displayHost(host)}:${address.port}/`);
  return { server, close: () => { watcher.close(); for (const res of clients) res.end(); clients.clear(); if (server.closeAllConnections) server.closeAllConnections(); server.close(); } };
}

export async function buildApp(options: any = {}) {
  const root = path.resolve(options.root || process.cwd());
  const config = loadVayuConfig(root);
  const paths = configPaths(root, {
    ...config,
    srcDir: options.srcDir ?? config.srcDir,
    publicDir: options.publicDir ?? config.publicDir,
    outDir: options.outDir ?? config.outDir,
    entry: options.entry ?? config.entry,
  });
  const buildConfig = { ...DEFAULT_CONFIG.build, ...config.build };
  const chunking = options.chunking ?? buildConfig.chunking ?? "split";
  if (!(chunking === "split" || chunking === "single" || chunking === "none")) {
    throw new Error(`Invalid build.chunking value: ${String(chunking)} (expected split, single, or none)`);
  }
  const outDir = options.outDir ? path.resolve(root, options.outDir) : paths.outDir;
  const bundle = options.bundle ?? (chunking !== "none" && buildConfig.bundle !== false);
  const singleFile = options.singleFile ?? chunking === "single";
  const hydrate = options.hydrate ?? buildConfig.hydrate ?? false;
  const baseOption = options.base ?? config.base ?? "/";
  const mode = options.mode ?? buildConfig.mode ?? "production";
  const sourcemap = options.sourcemap ?? buildConfig.sourcemap ?? false;
  const compress = options.compress ?? buildConfig.compress ?? false;
  const { compile } = await loadCompiler();
  const base = normalizeBase(baseOption);
  const env = loadEnv(root, mode, base);
  const aliases = await projectAliases(root);
  const relative = path.relative(outDir, root);
  const fromSrc = path.relative(paths.srcDir, outDir);
  const outside = (rel: string) => rel === ".." || rel.startsWith(".." + path.sep) || path.isAbsolute(rel);
  if (!outside(relative) || !outside(fromSrc)) throw new Error("Output directory overlaps the project root or source");
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  // Bundled builds compile into a scratch directory; only the optimized
  // result (hashed chunks + one stylesheet + static assets) lands in outDir.
  const stage = bundle ? fs.mkdtempSync(path.join(os.tmpdir(), "vayu-stage-")) : outDir;
  const cssParts: string[] = [];
  const iconFiles = new Set<string>();
  let allPacks = false;
  const srcDir = paths.srcDir;
  const walk = (dir: any) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((x, y) => x.name.localeCompare(y.name))) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { walk(full); continue; }
      const rel = path.relative(root, full);
      const ext = path.extname(entry.name);
      if ([".tsx", ".jsx", ".ts", ".js", ".mjs"].includes(ext)) {
        const source = fs.readFileSync(full, "utf8");
        const result = compile(source, { filename: entry.name, hydrate });
        if (result.diagnostics.length) throw new Error(rel + "\n" + result.diagnostics.join("\n"));
        const code = applyEnv(rewriteModuleSpecifiers(result.code, full, root, aliases, "build", stage), env);
        // Native ESM needs each referenced pack. The dynamic catalog can load any of them.
        if (code.includes("vayu/icons/")) {
          const imports = code.matchAll(/["'`]vayu\/icons\/([a-z0-9]+)["'`]/g);
          for (const [, id] of imports) iconFiles.add(id + ".js");
          if (iconFiles.has("catalog.js") || code.includes("vayu/icons/$")) allPacks = true;
        }
        const out = path.join(stage, rel.replace(/\.(tsx|jsx|ts)$/, ".js"));
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, code);
      } else if (ext === ".css") {
        const css = rewriteCssUrls(expandApply(inlinePackageCss(fs.readFileSync(full, "utf8"))), base);
        if (bundle) { cssParts.push(css); continue; }
        const out = path.join(outDir, rel);
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, css);
      } else {
        const out = path.join(outDir, rel);
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.copyFileSync(full, out);
      }
    }
  };
  if (fs.existsSync(srcDir)) walk(srcDir);
  if (bundle && singleFile && allPacks) {
    throw new Error("--single-file cannot include vayu/icons/catalog because that would bundle every icon family. Use named icon imports or the default code-split build.");
  }
  // public/ is copied verbatim to the output root (favicon, robots.txt, ...).
  const publicDir = paths.publicDir;
  if (fs.existsSync(publicDir)) fs.cpSync(publicDir, outDir, { recursive: true });

  let html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const entry = /<script\b(?=[^>]*\btype=["']module["'])[^>]*\bsrc\s*=\s*(["'])([^"']+)\1[^>]*>/i;
  if (!entry.test(html)) throw new Error("index.html must contain a module script entry");
  const entryRel = path.relative(root, paths.entry).split(path.sep).join("/");
  const compiledEntry = entryRel.replace(/\.(tsx?|jsx?)$/, ".js");
  const main = path.join(stage, compiledEntry);
  const utilities = rewriteCssUrls(await collectUtilitiesCss(root), base);

  if (bundle) {
    let esbuild: typeof import("esbuild");
    try {
      const require = createRequire(path.resolve(root, "package.json"));
      esbuild = require("esbuild");
    } catch {
      esbuild = await import("esbuild").catch(() => {
        throw new Error("Production builds bundle with esbuild. Run `pnpm add -D esbuild` (or pass --no-bundle for unbundled output).");
      });
    }
    const assets = path.join(outDir, "assets");
    try {
      const result = await esbuild.build({
        entryPoints: [main], bundle: true, minify: buildConfig.minify !== false, treeShaking: true, format: "esm", splitting: !singleFile && chunking === "split",
        target: buildConfig.target || "es2022", legalComments: "none", metafile: true, sourcemap: !!sourcemap,
        entryNames: buildConfig.entryNames || "[name]-[hash]", chunkNames: buildConfig.chunkNames || "[name]-[hash]", assetNames: buildConfig.assetNames || "[name]-[hash]",
        define: { "process.env.NODE_ENV": '"production"', ...(buildConfig.define || {}) },
        external: ["node:*", "typescript", ...(buildConfig.external || [])], outdir: assets,
        plugins: [{
          // loadCompiler() is Node-only. Its dynamic import must never become a
          // browser chunk (it would drag in the TypeScript compiler).
          name: "vayu-no-browser-compiler",
          setup(build) {
            build.onResolve({ filter: /(^|\/)compiler(\/index)?\.js$/ }, (args) =>
              args.importer.startsWith(path.join(PKG_ROOT, "dist")) ? { path: args.path, external: true } : null);
          },
        }],
        alias: Object.fromEntries(Object.entries(clientModules).map(([name, file]) => [name, path.join(PKG_ROOT, file)])),
      });
      const real = (f: string) => fs.realpathSync(f);
      const url = (file: string) => "/" + path.relative(real(outDir), real(file)).split(path.sep).join("/");
      const outputs = Object.entries(result.metafile.outputs);
      const js = outputs.find(([, info]) => info.entryPoint && real(info.entryPoint) === real(main));
      if (!js) throw new Error("Missing bundled entry point");
      // One stylesheet: preflight + generated utilities + every app .css file.
      const merged = [utilities, ...cssParts].join("\n");
      const minified = (await esbuild.transform(merged, { loader: "css", minify: true })).code;
      const cssName = `styles-${crypto.createHash("sha256").update(minified).digest("hex").slice(0, 8).toUpperCase()}.css`;
      fs.mkdirSync(assets, { recursive: true });
      fs.writeFileSync(path.join(assets, cssName), minified);
      // Drop links to local stylesheets (now merged) and the dev utilities link.
      html = html.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi, (tag: string) => {
        const href = tag.match(/href=["']([^"']+)["']/)?.[1] || "";
        return /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(href) ? tag : "";
      });
      // Static imports of the entry chunk are preloaded to avoid a waterfall.
      const preload = js[1].imports.filter((i: any) => i.kind === "import-statement" && !i.external)
        .map((i: any) => `<link rel="modulepreload" href="${url(path.resolve(i.path))}">`);
      const head = `<link rel="stylesheet" href="/assets/${cssName}">${preload.join("")}`;
      html = html.replace(entry, (_tag: string) => `<script type="module" src="${url(js[0])}"></script>`).replace("</head>", head + "</head>");
    } finally {
      fs.rmSync(stage, { recursive: true, force: true });
    }
  } else {
    // Unbundled: plain ESM + import map; ship a copy of the runtime.
    const runtimeOut = path.join(outDir, "__vayu", "dist");
    fs.mkdirSync(runtimeOut, { recursive: true });
    const copyRuntime = (from: string, to: string) => {
      for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
        if (["cli", "compiler", "eslint"].includes(entry.name)) continue;
        if (path.basename(from) === "icons" && !allPacks && !iconFiles.has(entry.name)) continue;
        const source = path.join(from, entry.name);
        const target = path.join(to, entry.name);
        if (entry.isDirectory()) copyRuntime(source, target);
        else if (entry.name.endsWith(".js") && !["cli.js", "compiler.js", "eslint-plugin.js"].includes(entry.name)) {
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.copyFileSync(source, target);
        }
      }
    };
    copyRuntime(path.join(PKG_ROOT, "dist"), runtimeOut);
    fs.writeFileSync(path.join(outDir, "__vayu", "utilities.css"), utilities);
    if (!html.includes("utilities.css")) html = html.replace("</head>", UTILITIES_LINK + "</head>");
    html = html.replace(entry, `<script type="module" src="/${compiledEntry}"></script>`);
    if (!html.includes("importmap")) html = html.replace("</head>", importMapScript(base) + "</head>");
  }
  if (allPacks || iconFiles.size) {
    fs.copyFileSync(path.join(PKG_ROOT, "dist/icons/LICENSE.react-icons"), path.join(outDir, "LICENSE.react-icons"));
  }
  html = applyBase(html, base);
  fs.writeFileSync(path.join(outDir, "index.html"), html);
  // Asset manifest: path, size and whether the filename is content-hashed.
  const manifest: Record<string, { size: number; hashed: boolean }> = {};
  const listFiles = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) listFiles(full);
      else manifest[path.relative(outDir, full).split(path.sep).join("/")] = { size: fs.statSync(full).size, hashed: HASHED.test(e.name) };
    }
  };
  listFiles(outDir);
  fs.writeFileSync(path.join(outDir, "asset-manifest.json"), JSON.stringify({ base, mode, bundle, singleFile: bundle && singleFile, files: manifest }, null, 2));
  if (compress) {
    for (const file of Object.keys(manifest)) {
      if (!/\.(html|js|mjs|css|json|svg|map|txt)$/.test(file)) continue;
      const full = path.join(outDir, file);
      const data = fs.readFileSync(full);
      if (data.length < 256) continue;
      fs.writeFileSync(full + ".br", zlib.brotliCompressSync(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }));
      fs.writeFileSync(full + ".gz", zlib.gzipSync(data, { level: 9 }));
    }
  }
  const files = Object.entries(manifest).filter(([f]) => /^assets\/.*\.(js|css)$/.test(f));
  const total = files.reduce((n, [, i]) => n + i.size, 0);
  console.log(`Built -> ${outDir}${bundle ? ` (${files.length} bundled files, ${(total / 1024).toFixed(1)} kB JS+CSS)` : " (unbundled)"}`);
  return outDir;
}

const HASHED = /-[A-Za-z0-9]{8,}\.[a-z0-9]+$/;

export async function previewServer(options: any = {}) {
  const root = fs.realpathSync(options.root || process.cwd());
  const config = loadVayuConfig(root);
  const paths = configPaths(root, config);
  const outDir = options.outDir ? path.resolve(root, options.outDir) : paths.outDir;
  const port = options.port ?? config.server?.previewPort ?? 4173;
  const host = options.host ?? config.server?.host ?? "127.0.0.1";
  const base = normalizeBase(options.base ?? config.base ?? "/");
  const server = http.createServer((req: any, res: any) => {
    let url: URL;
    try { url = new URL(req.url, "http://localhost"); }
    catch { res.writeHead(400, { "content-type": "text/plain" }); return res.end("Bad request"); }
    let urlPath: string;
    try { urlPath = decodeURIComponent(url.pathname); }
    catch { res.writeHead(400, { "content-type": "text/plain" }); return res.end("Bad request"); }
    if (hasDotPathSegment(urlPath)) { res.writeHead(403, { "content-type": "text/plain" }); return res.end("Forbidden"); }
    if (base !== "/") {
      if (!(urlPath + "/").startsWith(base)) { res.writeHead(404); return res.end("Not found"); }
      urlPath = "/" + urlPath.slice(base.length);
    }
    const dist = safeJoin(root, "/" + path.relative(root, outDir).split(path.sep).join("/"));
    if (!dist) { res.writeHead(503, { "content-type": "text/plain", "cache-control": "no-store" }); return res.end("No production build found. Run `pnpm build` first."); }
    const index = safeJoin(dist, "/index.html");
    if (!index || !fs.existsSync(index) || !fs.statSync(index).isFile()) {
      res.writeHead(503, { "content-type": "text/plain", "cache-control": "no-store" });
      return res.end("No production build found. Run `pnpm build` first.");
    }
    let filePath = urlPath === "/" ? index : safeJoinDecoded(dist, urlPath);
    if (!filePath) { res.writeHead(403, { "content-type": "text/plain" }); return res.end("Forbidden"); }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      // Missing assets 404 (a JS URL answered with index.html breaks module loading
      // with a MIME error, e.g. a stale cached entry pointing at an old hashed chunk).
      const navigation = req.method === "GET" && String(req.headers.accept || "").includes("text/html");
      if (hasAssetExtension(urlPath) || !navigation) { res.writeHead(404, { "content-type": "text/plain", "cache-control": "no-store" }); return res.end("Not found: " + urlPath); }
      filePath = index;
    }
    const ext = path.extname(filePath);
    const headers: Record<string, string> = {
      "content-type": MIME[ext] || "application/octet-stream",
      "x-content-type-options": "nosniff",
      "cache-control": HASHED.test(filePath) ? "public, max-age=31536000, immutable" : "no-cache",
      vary: "accept-encoding",
    };
    const accept = String(req.headers["accept-encoding"] || "");
    for (const [enc, suffix] of [["br", ".br"], ["gzip", ".gz"]] as const) {
      const compressed = safeJoin(dist, path.relative(dist, filePath) + suffix);
      if (accept.includes(enc) && compressed && fs.existsSync(compressed) && fs.statSync(compressed).isFile()) {
        headers["content-encoding"] = enc;
        filePath = compressed;
        break;
      }
    }
    const body = fs.readFileSync(filePath);
    // Non-hashed files revalidate cheaply: ETag + 304 instead of re-downloading.
    const etag = `"${crypto.createHash("sha1").update(body).digest("base64url")}"`;
    headers.etag = etag;
    if (req.headers["if-none-match"] === etag) { res.writeHead(304, headers); return res.end(); }
    res.writeHead(200, headers);
    res.end(body);
  });
  await new Promise<void>((resolve, reject) => server.once("error", reject).listen(port, host, resolve));
  const address = server.address() as { port: number };
  if (!isLoopbackHost(host)) console.warn(`WARNING: Vayu UI preview is exposed on ${host}; only use this on a trusted network.`);
  console.log(`Vayu UI preview: http://${displayHost(host)}:${address.port}${base}`);
  return { server, close: () => server.close() };
}

function flagValue(argv: string[], flag: string) {
  const i = argv.indexOf(flag);
  return i >= 0 ? argv[i + 1] : undefined;
}

export async function main(argv = process.argv.slice(2)) {
  const [command, arg] = argv;
  const portFlag = argv.indexOf("--port");
  const port = portFlag >= 0 ? Number(argv[portFlag + 1]) : undefined;
  const rootFlag = argv.indexOf("--root");
  const root = rootFlag >= 0 ? path.resolve(argv[rootFlag + 1]) : process.cwd();
  switch (command) {
    case "create":
      if (!arg) { console.error("Usage: vayu create <directory> [--force]"); process.exit(1); }
      await createApp(path.resolve(arg), undefined, { force: argv.includes("--force"), pwa: argv.includes("--pwa") });
      break;
    case "dev":
      await devServer({ root, ...(port !== undefined ? { port } : {}), ...(flagValue(argv, "--host") ? { host: flagValue(argv, "--host") } : {}) });
      break;
    case "build":
      await buildApp({
        root,
        ...(argv.includes("--no-bundle") ? { bundle: false } : {}),
        ...(argv.includes("--single-file") ? { singleFile: true } : {}),
        ...(argv.includes("--hydrate") ? { hydrate: true } : argv.includes("--no-hydrate") ? { hydrate: false } : {}),
        ...(argv.includes("--sourcemap") ? { sourcemap: true } : {}),
        ...(argv.includes("--compress") ? { compress: true } : {}),
        ...(flagValue(argv, "--chunking") ? { chunking: flagValue(argv, "--chunking") } : {}),
        ...(flagValue(argv, "--out-dir") ? { outDir: flagValue(argv, "--out-dir") } : {}),
        ...(flagValue(argv, "--public-dir") ? { publicDir: flagValue(argv, "--public-dir") } : {}),
        ...(flagValue(argv, "--src-dir") ? { srcDir: flagValue(argv, "--src-dir") } : {}),
        ...(flagValue(argv, "--entry") ? { entry: flagValue(argv, "--entry") } : {}),
        ...(flagValue(argv, "--base") ? { base: flagValue(argv, "--base") } : {}),
        ...(flagValue(argv, "--mode") ? { mode: flagValue(argv, "--mode") } : {}),
      });
      break;
    case "preview":
      await previewServer({ root, ...(port !== undefined ? { port } : {}), ...(flagValue(argv, "--host") ? { host: flagValue(argv, "--host") } : {}), ...(flagValue(argv, "--base") ? { base: flagValue(argv, "--base") } : {}), ...(flagValue(argv, "--out-dir") ? { outDir: flagValue(argv, "--out-dir") } : {}) });
      break;
    case "--version": case "-v":
      console.log("vayu " + pkg.version);
      break;
    default:
      console.log(`Vayu UI ${pkg.version}

Usage:
  vayu create <directory> [--force] [--pwa]   Scaffold a new app (refuses to overwrite existing files)
  vayu dev [--port 5173] [--host 127.0.0.1] [--root dir]  Dev server with component HMR
  vayu build [--single-file | --no-bundle] [--chunking split|single|none] [--hydrate] [--base /sub/] [--out-dir dir] [--public-dir dir] [--src-dir dir] [--entry file] [--sourcemap] [--compress] [--mode m] [--root dir]
  vayu preview [--port 4173] [--host 127.0.0.1] [--base /sub/] [--out-dir dir] [--root dir]  Serve the configured output (immutable caching for hashed files, br/gzip)`);
  }
}
