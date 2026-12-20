// Vayu UI server: SSR string/streaming, SSG prerender, islands, resumable
// actions, server functions, and a fetch-standard request handler that runs
// on Node, Bun, Deno and edge runtimes (plus a Node http adapter).
import { collectHead, renderHeadEntries } from "../head/index.js";
import { isSafeAttr } from "../core/security.js";
import { createComponent } from "../dom/runtime.js";
import { createOwner, disposeOwner, runWithOwner, renderScope, type Owner } from "../core/reactive.js";

const VOID: any = new Set("area base br col embed hr img input link meta param source track wbr".split(" "));

export function escapeHtml(s: any) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
export function escapeAttr(s: any) {
  return escapeHtml(s).replace(/"/g, "&quot;");
}
export function serializeState(state: any) {
  // Safe to inline in a <script> tag.
  return JSON.stringify(state).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

function styleString(style: any) {
  if (typeof style === "string") return style;
  return Object.entries(style)
    .map(([k, v]: any) => `${k.startsWith("--") ? k : k.replace(/[A-Z]/g, (c: any) => "-" + c.toLowerCase())}:${typeof v === "number" && !/opacity|z-index|flex|order|line-height|font-weight/.test(k) ? v + "px" : v}`)
    .join(";");
}
function classString(v: any): string {
  if (!v) return "";
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.map(classString).filter(Boolean).join(" ");
  if (typeof v === "object") return Object.keys(v).filter((k: any) => v[k]).join(" ");
  return String(v);
}

// Yield before awaiting nested children so the browser can render the shell.
// Restore the owner only for synchronous callbacks, never across an await.
async function* renderNode(node: any, out: string[], owner: Owner, signal?: AbortSignal): AsyncGenerator<string> {
  if (signal?.aborted || node == null || typeof node === "boolean") return;
  const visit = (child: any) => renderNode(child, out, owner, signal);
  const read = (value: any) => typeof value === "function" ? runWithOwner(owner, value) : value;
  if (out.length >= 128) yield out.splice(0).join("");
  if (typeof node === "function") return yield* visit(read(node));
  if (typeof node === "string" || typeof node === "number") { out.push(escapeHtml(node)); return; }
  if (Array.isArray(node)) { for (const child of node) yield* visit(child); return; }
  if (typeof node.then === "function") {
    // Observe rejection even if the consumer pauses or cancels after the shell.
    const pending = Promise.resolve(node);
    pending.catch(() => {});
    if (out.length) yield out.splice(0).join("");
    if (!signal) return yield* visit(await pending);
    if (signal.aborted) return;
    let cancel!: () => void;
    const cancelled = new Promise<null>(resolve => { cancel = () => resolve(null); });
    signal.addEventListener("abort", cancel, { once: true });
    let resolved;
    try { resolved = await Promise.race([pending, cancelled]); }
    finally { signal.removeEventListener("abort", cancel); }
    return yield* visit(resolved);
  }
  if (node.__vayuMarker) { out.push(`<!--${node.__vayuMarker}-->`); return; }
  if (node.__vayuDynamic) return yield* visit(read(node.fn));
  if (typeof node.nodeType === "number") { out.push(node.outerHTML ?? escapeHtml(node.textContent ?? "")); return; }
  if (node.__vayuContext) {
    const provider = createOwner(owner);
    provider.context = new Map([[node.__vayuContext.id, node.value]]);
    const children = runWithOwner(provider, () => node.children);
    return yield* renderNode(children, out, provider, signal);
  }
  if (node.__vayuIsland) {
    const props = escapeAttr(JSON.stringify(node.props || {}));
    out.push(`<div data-vayu-island="${escapeAttr(node.name)}" data-vayu-props="${props}" data-vayu-strategy="${escapeAttr(node.strategy || "load")}">`);
    if (node.component) yield* visit(() => createComponent(node.component, node.props || {}));
    out.push("</div>");
    return;
  }
  if (node.__vayuSsr) {
    const { tag, props, children } = node;
    let attrs = "";
    for (const key of Object.keys(props)) {
      if (key === "children" || key === "ref" || key === "innerHTML" || key === "textContent") continue;
      let value = props[key];
      if (/^on/i.test(key)) {
        if (value && value.__vayuAction) {
          attrs += ` data-vayu-on${key.slice(2).toLowerCase()}="${escapeAttr(value.__vayuAction)}"`;
          if (value.args !== undefined) attrs += ` data-vayu-args="${escapeAttr(JSON.stringify(value.args))}"`;
        }
        continue;
      }
      value = read(read(value));
      if (typeof value === "boolean" && /^(aria-|data-)/.test(key)) value = String(value);
      if (value === false || value == null) continue;
      const name = key === "className" ? "class" : key === "htmlFor" ? "for" : key;
      if (!isSafeAttr(name, value)) continue;
      if (name === "class") value = classString(value);
      if (name === "style" && typeof value === "object") value = styleString(value);
      attrs += value === true ? ` ${name}` : ` ${name}="${escapeAttr(value)}"`;
    }
    out.push(`<${tag}${attrs}>`);
    if (VOID.has(tag)) return;
    if (props.innerHTML != null) out.push(read(props.innerHTML) ?? "");
    else if (props.textContent != null) out.push(escapeHtml(read(props.textContent) ?? ""));
    else yield* visit(children);
    out.push(`</${tag}>`);
    return;
  }
  throw new Error("renderToString: unsupported node. Compile JSX with target:'server' or use h().");
}

export async function renderToString(component: any, props: any = {}) {
  let html = "";
  for await (const chunk of renderToStream(component, props)) html += chunk;
  return html;
}

/**
 * Render a page and collect <head> entries registered with useHead().
 *   const { html, head, htmlAttrs } = await renderPage(App);
 *   `<html${htmlAttrs}><head>${head}</head><body>${html}</body></html>`
 */
export async function renderPage(component: any, props: any = {}): Promise<{ html: string; head: string; htmlAttrs: string }> {
  const scope = new Map();
  let html = "";
  for await (const chunk of renderToStream(component, props, undefined, scope)) html += chunk;
  return { html, ...renderHeadEntries(collectHead(scope)) };
}

export async function* renderToStream(component: any, props: any = {}, signal?: AbortSignal, scope: Map<unknown, any> = new Map()): AsyncGenerator<string> {
  if (signal?.aborted) return;
  const owner = createOwner(null);
  owner.idScope = { next: 0 };
  owner.context = new Map([[renderScope.id, scope]]);
  const out: string[] = [];
  try {
    const node = typeof component === "function"
      ? runWithOwner(owner, () => createComponent(component, props)) : component;
    yield* renderNode(node, out, owner, signal);
    if (!signal?.aborted && out.length) yield out.join("");
  } finally {
    disposeOwner(owner);
  }
}

export function renderToReadableStream(component: any, props: any = {}): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const abort = new AbortController();
  const iterator = renderToStream(component, props, abort.signal);
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await iterator.next();
      if (abort.signal.aborted) return;
      if (done) controller.close();
      else controller.enqueue(encoder.encode(value));
    },
    async cancel() {
      abort.abort();
      await iterator.return(undefined);
    },
  });
}

// ------------------------------------------------------------- islands & resume

/** Mark a component as an island: static HTML now, JS only when strategy fires. */
export function Island(props: any) {
  return {
    __vayuIsland: true,
    name: props.name,
    props: props.props || {},
    strategy: props.strategy || "load",
    component: props.component || null,
  };
}

/** Resumable action reference usable as an event handler in SSR markup. */
export function action(id: any, args: any) {
  return { __vayuAction: id, args };
}

/**
 * Tiny inline loader (~0.5 kB): one delegated listener resumes actions by
 * dynamically importing only the handler chunk, on first interaction.
 * actionMap: { actionId: "/chunks/counter.js#increment" }
 */
export function resumeLoaderScript(actionMap: any, nonce: any) {
  const map = serializeState(actionMap);
  return `<script${nonce ? ` nonce="${escapeAttr(nonce)}"` : ""}>window.__VAYU_ACTIONS__=${map};` +
    `["click","submit","input","change"].forEach(function(ev){document.addEventListener(ev,function(e){` +
    `var el=e.target.closest("[data-vayu-on"+ev+"]");if(!el)return;var id=el.getAttribute("data-vayu-on"+ev);` +
    `var ref=window.__VAYU_ACTIONS__[id];if(!ref)return;var parts=ref.split("#");` +
    `import(parts[0]).then(function(m){var fn=m[parts[1]||"default"];var args=[];` +
    `try{args=JSON.parse(el.getAttribute("data-vayu-args")||"[]")}catch(_){}` +
    `if(!Array.isArray(args))args=[args];fn.apply(null,[e,el].concat(args));});},true)});</script>`;
}

// ------------------------------------------------------------- server functions

export interface ServerFnContext { request: Request }
export type ServerFnHandler<Args extends unknown[] = unknown[], Result = unknown> =
  (...args: [...Args, context: ServerFnContext]) => Result | Promise<Result>;
export interface ServerFnClientOptions {
  endpoint?: string;
  headers?: HeadersInit;
  credentials?: RequestCredentials;
  signal?: AbortSignal;
  fetch?: typeof fetch;
}
export class ServerFnError extends Error {
  constructor(message: string, readonly status: number, readonly functionId: string) {
    super(message);
    this.name = "ServerFnError";
  }
}

const serverFns = new Map<string, (...args: any[]) => unknown>();
export function defineServerFn<Args extends unknown[], Result>(id: string, handler: ServerFnHandler<Args, Result>): ServerFnHandler<Args, Result> {
  if (!id || id.startsWith("/") || id.includes("..") || /[?#\0]/.test(id)) throw new Error("Server function ID must be a non-empty relative identifier");
  serverFns.set(id, handler);
  return handler;
}
/** Cross-site request guard for server functions (CSRF defense in depth). */
function crossSiteBlocked(request: any, allowed: string[] = []) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    const origin = request.headers.get("origin");
    if (!origin || !allowed.includes(origin)) return true;
  }
  const origin = request.headers.get("origin");
  if (origin && origin !== "null") {
    try { if (origin !== new URL(request.url).origin && !allowed.includes(origin)) return true; } catch { return true; }
  } else if (origin === "null") return true;
  return false;
}
export async function handleServerFn(request: any, pathname: any, options: { allowedOrigins?: string[]; maxBodyBytes?: number } = {}) {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  if (crossSiteBlocked(request, options.allowedOrigins)) return json({ error: "Cross-site request blocked" }, 403);
  const limit = options.maxBodyBytes ?? 1_000_000;
  const lengthHeader = request.headers.get("content-length");
  if (lengthHeader !== null) {
    const declared = Number(lengthHeader);
    if (!Number.isSafeInteger(declared) || declared < 0) return json({ error: "Invalid content length" }, 400);
    if (declared > limit) return json({ error: "Payload too large" }, 413);
  }
  let id;
  try { id = decodeURIComponent(pathname.slice("/__vayu/fn/".length)); }
  catch { return json({ error: "Invalid function ID" }, 400); }
  const handler = serverFns.get(id);
  if (!handler) return json({ error: `Unknown server function: ${id}` }, 404);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return json({ error: "Expected application/json" }, 415);
  }
  let text: string | null;
  try { text = await readLimitedBody(request, limit); }
  catch { return json({ error: "Invalid request body encoding" }, 400); }
  if (text === null) return json({ error: "Payload too large" }, 413);
  let body: any;
  try { body = JSON.parse(text); }
  catch { return json({ error: "Invalid JSON body" }, 400); }
  const args = body?.args;
  if (!Array.isArray(args)) return json({ error: "Expected an args array" }, 400);
  try {
    const result = await handler(...args, { request });
    return json({ result: result ?? null });
  } catch (err: any) {
    return json({ error: "Server function failed" }, 500);
  }
}
async function readLimitedBody(request: Request, limit: number): Promise<string | null> {
  if (!Number.isSafeInteger(limit) || limit < 0) throw new RangeError("maxBodyBytes must be a non-negative safe integer");
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const body = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  try { return new TextDecoder("utf-8", { fatal: true }).decode(body); }
  catch { throw new Error("Invalid UTF-8 request body"); }
}
function json(body: any, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

// ------------------------------------------------------------- request handler

/**
 * Fetch-standard handler. Works on Node 18+ (via adapter), Bun, Deno, edge.
 * options: { render(url, request) -> html string | Response, template, nonce, actions }
 */
const SECURITY_HEADERS: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "SAMEORIGIN",
};
export interface RequestHandlerOptions {
  render?: (url: URL, request: Request, context: { nonce?: string }) => string | Response | Promise<string | Response>;
  template?: (html: string, url: URL, context: { nonce?: string }) => string;
  onRequest?: (request: Request, url: URL) => Response | null | undefined | Promise<Response | null | undefined>;
  onError?: (error: unknown, request: Request) => Response | Promise<Response>;
  actions?: Record<string, string>;
  headers?: HeadersInit;
  nonce?: string;
  csp?: string | ((nonce?: string) => string);
  allowedOrigins?: string[];
  maxBodyBytes?: number;
}
function makeNonce() {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/[+/=]/g, c => (c === "+" ? "-" : c === "/" ? "_" : ""));
}

export function createRequestHandler(options: RequestHandlerOptions = {}) {
  return async function handler(request: Request): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (options.onRequest) {
        const early = await options.onRequest(request, url);
        if (early) return early;
      }
      if (url.pathname.startsWith("/__vayu/fn/")) {
        const res = await handleServerFn(request, url.pathname, options);
        for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!res.headers.has(k)) res.headers.set(k, v);
        return res;
      }
      // Per-request CSP nonce: pass `csp: (nonce) => "script-src 'nonce-" + nonce + "'"`
      // (or a string with {nonce}); render(url, request, { nonce }) receives it.
      const nonce = options.csp ? makeNonce() : options.nonce;
      if (!options.render) return new Response("No render handler configured", { status: 500, headers: SECURITY_HEADERS });
      const result = await options.render(url, request, { nonce });
      if (result instanceof Response) return result;
      let html = String(result);
      if (options.actions) html += resumeLoaderScript(options.actions, nonce);
      if (options.template) html = options.template(html, url, { nonce });
      const csp = typeof options.csp === "function" ? options.csp(nonce)
        : typeof options.csp === "string" ? options.csp.replace(/\{nonce\}/g, nonce ?? "") : undefined;
      return new Response(html, {
        headers: {
          "content-type": "text/html; charset=utf-8",
          ...SECURITY_HEADERS,
          ...(csp ? { "content-security-policy": csp } : {}),
          ...(options.headers || {}),
        },
      });
    } catch (err: any) {
      if (options.onError) return options.onError(err, request);
      return new Response("Internal Server Error", { status: 500 });
    }
  };
}

/** Adapt a fetch handler to Node's http server. */
export function createNodeHandler(handler: any) {
  return async (req: any, res: any) => {
    const controller = new AbortController();
    const disconnect = () => controller.abort();
    res.once("close", disconnect);
    try {
      const url = `http://${req.headers.host || "localhost"}${req.url}`;
      const init: RequestInit & { duplex?: "half" } = {
        method: req.method, headers: req.headers, signal: controller.signal,
      };
      if (!["GET", "HEAD"].includes(req.method)) {
        init.body = req;
        init.duplex = "half";
      }
      const response: Response = await handler(new Request(url, init));
      if (controller.signal.aborted) {
        await response.body?.cancel();
        return;
      }
      const headers: Record<string, string | string[]> = Object.fromEntries(response.headers);
      const cookies = response.headers.getSetCookie?.();
      if (cookies?.length) headers["set-cookie"] = cookies;
      res.writeHead(response.status, headers);
      if (!response.body || req.method === "HEAD") {
        await response.body?.cancel();
        res.end();
        return;
      }
      // pipeline propagates both backpressure and a client disconnect.
      const { Readable } = await import("node:stream");
      const { pipeline } = await import("node:stream/promises");
      await pipeline(Readable.fromWeb(response.body as any), res, { signal: controller.signal });
    } catch {
      if (res.destroyed) return;
      if (res.headersSent) res.destroy();
      else res.writeHead(500).end("Internal Server Error");
    } finally {
      res.off("close", disconnect);
    }
  };
}

/** SSG: prerender routes to static HTML files. */
export async function prerender({ routes, outDir, template }: any) {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const written: any = [];
  for (const route of routes) {
    const html = typeof route.render === "function" ? await route.render() : route.html;
    const full = template ? template(html, route.path) : html;
    const file = route.path === "/"
      ? path.join(outDir, "index.html")
      : path.join(outDir, route.path.replace(/^\//, ""), "index.html");
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, full);
    written.push(file);
  }
  return written;
}
