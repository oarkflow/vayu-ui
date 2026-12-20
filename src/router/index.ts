// Vayu UI router: history/hash/memory modes, nested layouts, typed params,
// loaders with abort, guards, prefetch, lazy routes, scroll restoration.
import { signal, computed, batch, createContext, useContext, setContextValue, untrack, onCleanup, renderScope, type ReadonlySignal } from "../core/reactive.js";
import { h, createComponent } from "../dom/runtime.js";
import type { Component } from "../core/hooks.js";

export interface RouteLocation {
  path: string;
  query: Record<string, string>;
  search: string;
  hash: string;
}
export interface RouteContext {
  to: RouteLocation;
  from: RouteLocation;
  params: Record<string, string>;
  query: Record<string, string>;
}
export type RouteGuard = (context: RouteContext) => boolean | string | void | Promise<boolean | string | void>;
export interface RouteDefinition {
  path: string;
  component?: Component<any> | (() => unknown);
  layout?: Component<any> | (() => unknown);
  children?: RouteDefinition[];
  guard?: RouteGuard;
  loader?: (context: RouteContext & { signal: AbortSignal }) => unknown | Promise<unknown>;
  errorElement?: Component<any> | (() => unknown);
  pending?: Component<any> | (() => unknown);
  lazy?: () => Promise<unknown>;
  preload?: () => Promise<unknown>;
}
export interface RouterOptions {
  routes?: RouteDefinition[];
  mode?: "history" | "hash" | "memory";
  base?: string;
  initialPath?: string;
  guards?: RouteGuard[];
  scrollRestoration?: boolean;
  a11y?: boolean;
  manageFocus?: boolean;
  start?: boolean;
}

const RouterContext = createContext<any>(null);
let activeRouter: any = null;

function compilePattern(path: any) {
  const segments = path.split("/").filter(Boolean);
  return segments.map((seg: any) => {
    if (seg.startsWith("*")) return { type: "splat", name: seg.slice(1) || "rest" };
    if (seg.startsWith(":")) {
      const optional = seg.endsWith("?");
      return { type: "param", name: seg.slice(1, optional ? -1 : undefined), optional };
    }
    return { type: "static", value: seg };
  });
}

function matchSegments(pattern: any, segments: any) {
  const params: Record<string, string> = {};
  let i = 0;
  for (let p = 0; p < pattern.length; p++) {
    const part = pattern[p];
    if (part.type === "splat") {
      params[part.name] = segments.slice(i).join("/");
      return params;
    }
    if (i >= segments.length) {
      if (part.optional) continue;
      return null;
    }
    if (part.type === "static") {
      if (part.value !== segments[i]) return null;
    } else {
      try { params[part.name] = decodeURIComponent(segments[i]); } catch { return null; }
    }
    i++;
  }
  return i === segments.length ? params : null;
}

function flattenRoutes(routes: any, parentPath = "", chain: any = [], out: any = []) {
  for (const route of routes) {
    const full = route.path === "*"
      ? "/*rest"
      : (parentPath + "/" + (route.path || "")).replace(/\/+/g, "/").replace(/\/$/, "") || "/";
    const entry = { ...route, fullPath: full, pattern: compilePattern(full), chain: [...chain, route] };
    out.push(entry);
    if (route.children) flattenRoutes(route.children, full === "/" ? "" : full, entry.chain, out);
  }
  return out;
}

function score(entry: any) {
  // static > param > splat; longer (more nested) wins ties
  let s = entry.chain.length;
  for (const part of entry.pattern) {
    s += part.type === "static" ? 10 : part.type === "param" ? 3 : -5;
  }
  return s;
}

let announcer: any = null;
/**
 * Screen-reader support for client-side navigation: announce the new page
 * through an aria-live region and move focus to the page's main landmark
 * (data-vayu-focus, <main>, or <h1>). Initial load and retry are
 * silent. Disable with createRouter({ a11y: false }).
 */
function announceRoute(options: any, loc: any) {
  if (options.a11y === false || typeof document === "undefined" || !document.body) return;
  if (!announcer) announcer = { el: null };
  if (!announcer.el || !announcer.el.isConnected) {
    const el = document.createElement("div");
    el.setAttribute("aria-live", "assertive");
    el.setAttribute("aria-atomic", "true");
    el.setAttribute("role", "status");
    el.setAttribute("data-vayu-announcer", "");
    el.setAttribute("style", "position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0");
    document.body.appendChild(el);
    announcer.el = el;
  }
  const run = () => {
    const h1 = document.querySelector("h1");
    announcer.el.textContent = (document.title || h1?.textContent || loc.path).trim();
    if (options.manageFocus === false) return;
    const target: any = document.querySelector("[data-vayu-focus]") || document.querySelector("main") || h1;
    if (target && typeof target.focus === "function") {
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    }
  };
  // Let the new route render before reading the DOM.
  (typeof requestAnimationFrame === "function" ? requestAnimationFrame : (f: any) => setTimeout(f, 0))(run);
}

export function createRouter(options: RouterOptions = {}) {
  const mode = options.mode || (typeof window === "undefined" ? "memory" : "history");
  const base = (options.base || "").replace(/\/$/, "");
  const flat = flattenRoutes(options.routes || []);
  const guards = [...(options.guards || [])];

  const initial = options.initialPath ||
    (mode === "hash" ? (location.hash.slice(1) || "/") :
     mode === "history" ? location.pathname + location.search + location.hash : "/");

  const locationSig = signal(parseUrl(initial));
  const paramsSig = signal({});
  const dataSig = signal(undefined);
  const loadingSig = signal(false);
  const errorSig = signal(null);
  const matchedSig = signal(null);
  let abortController: AbortController | undefined;
  let navToken = 0;
  const scrollPositions: any = new Map();

  function parseUrl(url: any) {
    const [pathPart, queryPart = "", hash = ""] = String(url).match(/^([^?#]*)(?:\?([^#]*))?(#.*)?$/)!.slice(1);
    let path = pathPart || "/";
    if (base && (path === base || path.startsWith(base + "/"))) path = path.slice(base.length) || "/";
    if (!path.startsWith("/")) path = "/" + path;
    return { path, query: Object.fromEntries(new URLSearchParams(queryPart)), search: queryPart ? "?" + queryPart : "", hash };
  }

  function match(path: any) {
    const segments = path.split("/").filter(Boolean);
    let best: any = null;
    for (const entry of flat) {
      const params = matchSegments(entry.pattern, segments);
      if (params && (!best || score(entry) > score(best.entry))) best = { entry, params };
    }
    return best;
  }

  async function resolve(url: any, { replace = false, push = true, state = null, redirects = 0, silent = false }: any = {}) {
    const token = ++navToken;
    const loc = parseUrl(url);
    const found = match(loc.path);
    const chain = found?.entry.chain ?? [];
    const checks = [...guards, ...chain.map((route: any) => route.guard).filter(Boolean)];
    try {
      for (const guard of checks) {
        const verdict = await guard({ to: loc, from: locationSig.peek(), params: found?.params || {}, query: loc.query });
        if (token !== navToken || verdict === false) return false;
        if (typeof verdict === "string") {
          if (redirects >= 16) throw new Error("Too many route redirects");
          return resolve(verdict, { replace: true, push: true, redirects: redirects + 1 });
        }
      }
    } catch (err: any) {
      if (token === navToken) errorSig.set(err);
      return false;
    }
    if (options.scrollRestoration !== false && typeof window !== "undefined") {
      scrollPositions.set(locationSig.peek().path, window.scrollY || 0);
    }
    // Update the URL before notifying subscribers, so components rendered
    // by this navigation (e.g. a nested router) read the new location.
    if (push && mode !== "memory" && typeof window !== "undefined") {
      const href = (mode === "hash" ? "#" : "") + base + loc.path + loc.search + loc.hash;
      if (replace) history.replaceState(state, "", href);
      else history.pushState(state, "", href);
    }
    // Only accepted navigations supersede an active loader. Publish all
    // route fields together so subscribers never see mixed params/data.
    abortController?.abort();
    const loaders = chain.filter((r: any) => r.loader);
    const controller = abortController = loaders.length ? new AbortController() : undefined;
    batch(() => {
      locationSig.set(loc);
      paramsSig.set(found?.params ?? {});
      matchedSig.set(found?.entry ?? null);
      errorSig.set(null);
      dataSig.set(undefined);
      loadingSig.set(!!controller);
    });
    if (controller) {
      try {
        const results = await Promise.all(loaders.map((r: any) =>
          r.loader({ to: loc, from: locationSig.peek(), params: found.params, query: loc.query, signal: controller.signal })));
        if (controller.signal.aborted) return false;
        dataSig.set(results[results.length - 1]);
      } catch (err: any) {
        if (controller.signal.aborted) return false;
        errorSig.set(err);
      } finally {
        if (abortController === controller) {
          abortController = undefined;
          loadingSig.set(false);
        }
      }
    }
    if (options.scrollRestoration !== false && typeof window !== "undefined" && push) {
      window.scrollTo(0, scrollPositions.get(loc.path) || 0);
    }
    if (token === navToken && !scope && !silent) announceRoute(options, loc);
    return true;
  }

  const scope = useContext(renderScope);
  const router: any = {
    mode,
    location: locationSig,
    params: paramsSig,
    query: computed(() => locationSig().query),
    data: dataSig,
    loading: loadingSig,
    error: errorSig,
    matched: matchedSig,
    routes: flat,
    match,
    navigate: (to: any, opts?: any) => resolve(to, opts),
    replace: (to: any) => resolve(to, { replace: true }),
    retry: () => {
      const loc = locationSig.peek();
      return resolve(loc.path + loc.search + loc.hash, { push: false, silent: true });
    },
    back: () => typeof history !== "undefined" && history.back(),
    forward: () => typeof history !== "undefined" && history.forward(),
    beforeEach: (guard: any) => {
      guards.push(guard);
      return () => { const index = guards.indexOf(guard); if (index >= 0) guards.splice(index, 1); };
    },
    prefetch: async (to: any) => {
      const loc = parseUrl(to);
      const found = match(loc.path);
      if (!found) return;
      for (const route of found.entry.chain) {
        if (route.component?.preload) await route.component.preload().catch(() => {});
        if (route.loader) {
          try { await route.loader({ params: found.params, query: loc.query, signal: new AbortController().signal }); } catch {}
        }
      }
    },
    href: (to: any) => (mode === "hash" ? "#" : "") + base + to,
    start: () => {
      if (router.__started) return router.ready;
      router.__started = true;
      if (!scope) activeRouter = router;
      if (typeof window !== "undefined" && mode !== "memory") {
        const onPop = () => {
          const url = mode === "hash" ? (location.hash.slice(1) || "/") : location.pathname + location.search + location.hash;
          resolve(url, { push: false });
        };
        window.addEventListener("popstate", onPop);
        if (mode === "hash") window.addEventListener("hashchange", onPop);
        router.__stop = () => {
          window.removeEventListener("popstate", onPop);
          window.removeEventListener("hashchange", onPop);
        };
      }
      return router.ready = resolve(initial, { push: false, silent: true });
    },
    stop: () => {
      router.__started = false;
      router.__stop?.();
      navToken++;
      abortController?.abort();
      abortController = undefined;
      loadingSig.set(false);
      if (activeRouter === router) activeRouter = null;
    },
  };
  if (!scope) activeRouter = router;
  if (options.start !== false) router.start();
  else {
    const found = match(locationSig.peek().path);
    if (found) { paramsSig.set(found.params); matchedSig.set(found.entry); }
  }
  return router;
}

export function useRouter() {
  return useContext(RouterContext) || activeRouter;
}
export function useLocation() { return useRouter().location; }
export function useParams<P = Record<string, string>>(): ReadonlySignal<P> { return useRouter().params; }
export function useNavigate() { const r = useRouter(); return (to: any, opts?: any) => r.navigate(to, opts); }
export function useLoaderData<T = unknown>(): ReadonlySignal<T | undefined> { return useRouter().data; }
export function useSearchParams() {
  const router = useRouter();
  const get = computed(() => router.location().query);
  const set = (next: any, opts?: any) => {
    const query = typeof next === "function" ? next({ ...get.peek() }) : next;
    const search = new URLSearchParams(query).toString();
    return router.navigate(router.location.peek().path + (search ? "?" + search : "") + router.location.peek().hash, opts);
  };
  return [get, set] as const;
}

/** Lazy route component with preload(). */
export function lazy(loader: any, fallback: any = null) {
  let cached: any = null;
  let promise: any = null;
  function load() {
    return promise ??= Promise.resolve().then(loader).then((mod: any) => {
      cached = mod.default ?? mod;
      return cached;
    }).catch((error: unknown) => {
      promise = null;
      throw error;
    });
  }
  function Lazy(props: any) {
    if (cached) return createComponent(cached, props);
    if (typeof document === "undefined") return load().then(() => () => createComponent(cached, props));
    const router = useContext(RouterContext);
    const state = signal<{ error?: unknown } | null>(null);
    let active = true;
    onCleanup(() => { active = false; });
    load().then(() => { if (active) state.set({}); }, (error: unknown) => {
      if (!active) return;
      if (router) router.error.set(error);
      if (active) state.set({ error });
    });
    return { __vayuDynamic: true, fn: () => {
      const result = state();
      if (!result) return typeof fallback === "function" ? fallback() : fallback;
      if ("error" in result) {
        if (router) return h("p", { role: "alert" }, "Unable to load this page.");
        throw result.error;
      }
      return createComponent(cached, props);
    } };
  }
  Lazy.preload = load;
  return Lazy;
}

/** The normal dynamic insertion path owns the complete route subtree. */
export function Router(props: any) {
  const router = props.router || activeRouter;
  if (!router) throw new Error("<Router> needs a router from createRouter()");
  onCleanup(() => router.stop());
  const key = computed(() => {
    const entry = router.matched();
    return entry ? entry.fullPath + "|" + JSON.stringify(router.params()) : "404|" + router.location().path;
  });
  function renderChain() {
    setContextValue(RouterContext, router);
    const error = router.error.peek();
    if (error != null && "errorFallback" in props) {
      const fallback = props.errorFallback;
      return typeof fallback === "function" ? fallback(error, router.retry) : fallback;
    }
    if (router.loading.peek()) {
      const pending = props.pending;
      if (pending !== undefined) return typeof pending === "function" ? pending() : pending;
    }
    const entry = router.matched.peek();
    if (!entry) {
      const fb = props.fallback;
      return typeof fb === "function" ? fb() : fb ?? h("h1", null, "404 Not Found");
    }
    let node: any = null;
    for (const route of [...entry.chain].reverse()) {
      const comp = route.component || route.layout;
      if (comp) node = createComponent(comp, {
        params: router.params, query: router.query, data: router.data, children: node,
      });
    }
    return node;
  }
  if (typeof document === "undefined") return Promise.resolve(router.ready).then(() => renderChain);
  return { __vayuDynamic: true, fn: () => {
    key();
    if ("pending" in props) router.loading();
    if ("errorFallback" in props) router.error();
    return untrack(renderChain);
  } };
}
export const Outlet = Router;

export function Link(props: any) {
  const router = props.router || useRouter();
  const to = () => (typeof props.to === "function" ? props.to() : props.to);
  const internal = () => !!router && !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(to());
  const isActive = computed(() => {
    if (!internal()) return false;
    const path = router.location().path;
    const target = to().split(/[?#]/)[0];
    return path === target || (!props.exact && path.startsWith(target + "/"));
  });
  return h("a", {
    href: () => (internal() ? router.href(to()) : to()),
    target: props.target, rel: props.rel, download: props.download,
    class: () => [props.class, isActive()
      ? (props.activeClass || "active")
      : (props.inactiveClass || "")].filter(Boolean).join(" "),
    "aria-current": () => (isActive() ? "page" : undefined),
    onClick: (e: any) => {
      if (props.onClick) props.onClick(e);
      if (!internal() || (props.target && props.target !== "_self") || e.currentTarget.hasAttribute("download")) return;
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      router?.navigate(to(), { replace: props.replace });
    },
    onMouseenter: () => internal() && router.prefetch(to()),
    onFocus: () => internal() && router.prefetch(to()),
  }, props.children);
}
