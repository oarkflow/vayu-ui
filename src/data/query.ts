// Vayu UI data layer: query cache with dedupe/stale/retry, mutations with
// optimistic updates, resources, and client stubs for server functions.
import { signal, computed, createEffect, onCleanup, untrack, batch, useContext, renderScope } from "../core/reactive.js";

export interface QueryOptions {
  client?: QueryClient;
  enabled?: boolean | (() => boolean);
  retry?: number;
  retryDelay?: number;
  staleTime?: number;
  cacheTime?: number;
  refetchInterval?: number;
  signal?: AbortSignal;
  force?: boolean;
}
type Fetcher<T> = (context: { signal: AbortSignal; key: any }) => T | Promise<T>;
export interface QuerySnapshot { key: unknown; data: unknown; updatedAt: number }

function matches(key: any, prefix: any) {
  if (prefix === undefined) return true;
  if (!Array.isArray(prefix)) return JSON.stringify(key) === JSON.stringify(prefix);
  return Array.isArray(key) && prefix.length <= key.length &&
    prefix.every((part, i) => JSON.stringify(key[i]) === JSON.stringify(part));
}

function delay(ms: number, signal: AbortSignal) {
  return new Promise<void>(resolve => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done, { once: true });
  });
}

export class QueryClient {
  cache = new Map<string, any>();
  defaultStaleTime: number;
  defaultCacheTime: number;
  constructor(options: Pick<QueryOptions, "staleTime" | "cacheTime"> = {}) {
    this.defaultStaleTime = options.staleTime ?? 0;
    this.defaultCacheTime = options.cacheTime ?? 5 * 60 * 1000;
  }
  keyOf(key: any) { return JSON.stringify(key); }
  entry(key: any) {
    const k = this.keyOf(key);
    let e = this.cache.get(k);
    if (!e) {
      e = {
        key, data: signal(undefined), error: signal(null), status: signal("idle"),
        updatedAt: 0, promise: null, controller: null, gcTimer: null,
        observers: new Set(), subscribers: 0,
      };
      this.cache.set(k, e);
    }
    return e;
  }

  async fetch<T>(key: any, fetcher: Fetcher<T>, options: QueryOptions = {}): Promise<T> {
    const e = this.entry(key);
    if (!options.force) {
      if (e.promise && !e.controller.signal.aborted) return e.promise;
      if (e.status.peek() === "success" && e.updatedAt &&
          Date.now() - e.updatedAt < (options.staleTime ?? this.defaultStaleTime)) return e.data.peek();
    }
    options.signal?.throwIfAborted();
    e.controller?.abort();
    const controller = e.controller = new AbortController();
    const abort = () => controller.abort(options.signal?.reason);
    options.signal?.addEventListener("abort", abort, { once: true });
    const request = controller.signal;
    const run = async () => {
      let attempt = 0;
      for (;;) {
        request.throwIfAborted();
        try {
          const value = await fetcher({ signal: request, key: e.key });
          request.throwIfAborted();
          return value;
        } catch (err) {
          if (request.aborted || attempt++ >= (options.retry ?? 0)) throw err;
          await delay(options.retryDelay ?? Math.min(1000 * 2 ** attempt, 8000), request);
        }
      }
    };
    // Keep one promise for the entire retry cycle. A superseded request
    // must never commit data or release a newer request's dedupe lock.
    const cancelled = new Promise<never>((_, reject) => {
      request.addEventListener("abort", () => reject(request.reason), { once: true });
    });
    e.promise = Promise.race([run(), cancelled]).then(value => {
      request.throwIfAborted();
      this.commit(e, value, Date.now());
      return value;
    }).catch(err => {
      if (e.controller === controller) batch(() => {
        if (request.aborted) e.status.set(e.data.peek() === undefined ? "idle" : "success");
        else { e.error.set(err); e.status.set("error"); }
      });
      throw err;
    }).finally(() => {
      options.signal?.removeEventListener("abort", abort);
      if (e.controller === controller) e.promise = e.controller = null;
    });
    const promise = e.promise;
    e.status.set(e.data.peek() === undefined ? "loading" : "success");
    return promise;
  }

  private commit(e: any, value: any, updatedAt: number) {
    batch(() => {
      e.updatedAt = updatedAt;
      e.data.set(() => value);
      e.error.set(null);
      e.status.set("success");
    });
  }
  cancelQueries(prefix?: unknown) {
    for (const e of this.cache.values()) if (matches(e.key, prefix)) e.controller?.abort();
  }
  invalidate(prefix?: unknown) {
    for (const e of this.cache.values()) {
      if (!matches(e.key, prefix)) continue;
      e.updatedAt = 0;
      const observer = e.observers.values().next().value;
      if (observer) observer.refetch().catch(() => {});
    }
  }
  setQueryData(key: any, updater: any) {
    const e = this.entry(key);
    const value = typeof updater === "function" ? updater(e.data.peek()) : updater;
    e.controller?.abort();
    this.commit(e, value, Date.now());
  }
  getQueryData(key: any) { return this.cache.get(this.keyOf(key))?.data.peek(); }
  dehydrate(): QuerySnapshot[] {
    return [...this.cache.values()].filter(e => e.status.peek() === "success")
      .map(e => ({ key: e.key, data: e.data.peek(), updatedAt: e.updatedAt }));
  }
  hydrate(snapshot: QuerySnapshot[]) {
    for (const { key, data, updatedAt } of snapshot) {
      const e = this.entry(key);
      if (Number.isFinite(updatedAt) && !e.promise && updatedAt > e.updatedAt) this.commit(e, data, updatedAt);
    }
  }
  clear() {
    this.cancelQueries();
    batch(() => {
      for (const [key, e] of this.cache) {
        clearTimeout(e.gcTimer);
        if (!e.subscribers) {
          this.cache.delete(key);
          continue;
        }
        // Mounted queries keep their signal identity for subsequent refetches.
        e.updatedAt = 0;
        e.data.set(undefined);
        e.error.set(null);
        e.status.set("idle");
      }
    });
  }
}

export const defaultQueryClient = new QueryClient();

function resolveClient(client?: QueryClient): QueryClient {
  if (client) return client;
  const scope = useContext(renderScope);
  if (!scope) return defaultQueryClient;
  if (!scope.has(QueryClient)) scope.set(QueryClient, new QueryClient({ cacheTime: 0 }));
  return scope.get(QueryClient);
}

export function createQuery<T>(keyOrFn: any, fetcher: Fetcher<T>, options: QueryOptions = {}) {
  const client = resolveClient(options.client);
  const entry = computed(() => client.entry(typeof keyOrFn === "function" ? keyOrFn() : keyOrFn));
  const refetch = () => client.fetch(entry().key, fetcher, { ...options, force: true });
  createEffect(() => {
    const e = entry();
    clearTimeout(e.gcTimer);
    e.subscribers++;
    onCleanup(() => {
      if (--e.subscribers) return;
      const ms = options.cacheTime ?? client.defaultCacheTime;
      if (!Number.isFinite(ms)) return;
      const collect = () => {
        const key = client.keyOf(e.key);
        if (!e.subscribers && client.cache.get(key) === e) {
          e.controller?.abort();
          client.cache.delete(key);
        }
      };
      if (ms <= 0) collect();
      else {
        e.gcTimer = setTimeout(collect, ms);
        e.gcTimer.unref?.();
      }
    });
  });
  createEffect(() => {
    const e = entry();
    const enabled = typeof options.enabled === "function" ? options.enabled() : options.enabled !== false;
    if (!enabled) return;
    const observer = { refetch };
    e.observers.add(observer);
    untrack(() => client.fetch(e.key, fetcher, options).catch(() => {}));
    const timer = options.refetchInterval
      ? setInterval(() => refetch().catch(() => {}), options.refetchInterval) : undefined;
    onCleanup(() => {
      clearInterval(timer);
      e.observers.delete(observer);
    });
  });
  return {
    data: computed<T | undefined>(() => entry().data()),
    error: computed(() => entry().error()),
    status: computed<"idle" | "loading" | "success" | "error">(() => entry().status()),
    isLoading: computed(() => entry().status() === "loading"),
    isError: computed(() => entry().status() === "error"),
    isSuccess: computed(() => entry().status() === "success"),
    refetch,
    mutate: (updater: any) => client.setQueryData(entry().key, updater),
  };
}

export function createMutation(fn: any, options: any = {}) {
  const client = resolveClient(options.client);
  const status = signal("idle");
  const data = signal(undefined);
  const error = signal(null);
  async function mutateAsync(variables: any) {
    status.set("loading");
    error.set(null);
    let rollback: any = null;
    if (options.optimistic && options.queryKey) {
      const previous = client.getQueryData(options.queryKey);
      client.setQueryData(options.queryKey, options.optimistic(previous, variables));
      rollback = () => client.setQueryData(options.queryKey, previous);
    }
    try {
      const result = await fn(variables);
      data.set(result);
      status.set("success");
      await options.onSuccess?.(result, variables);
      if (options.invalidate) for (const key of options.invalidate) client.invalidate(key);
      return result;
    } catch (err: any) {
      rollback?.();
      error.set(err);
      status.set("error");
      await options.onError?.(err, variables);
      throw err;
    }
  }
  return {
    mutate: (variables: any) => mutateAsync(variables).catch(() => {}),
    mutateAsync,
    data, error, status,
    isLoading: computed(() => status() === "loading"),
    reset: () => { status.set("idle"); data.set(undefined); error.set(null); },
  };
}

/** Solid-style resource: const [data, { mutate, refetch }] = createResource(source, fetcher) */
export function createResource(source: any, fetcher: any, options: any = {}) {
  const hasSource = typeof fetcher === "function";
  const fetchFn = hasSource ? fetcher : source;
  const sourceFn = hasSource ? (typeof source === "function" ? source : () => source) : () => true;
  const data = signal(options.initialValue);
  const loading = signal(false);
  const error = signal(null);
  let token = 0;
  let controller: AbortController | undefined;
  const cancel = () => {
    token++;
    controller?.abort();
    loading.set(false);
  };
  const load = async (value: any) => {
    const my = ++token;
    controller?.abort();
    controller = new AbortController();
    loading.set(true);
    try {
      const result = await fetchFn(value, { value: data.peek(), refetching: my > 1, signal: controller.signal });
      if (my === token) { data.set(result); error.set(null); }
      return result;
    } catch (err: any) {
      if (my === token) error.set(err);
      throw err;
    } finally {
      if (my === token) loading.set(false);
    }
  };
  createEffect(() => {
    const value = sourceFn();
    onCleanup(cancel);
    if (value === false || value === null || value === undefined) return;
    untrack(() => load(value).catch(() => {}));
  });
  const read = () => data();
  read.loading = loading;
  read.error = error;
  read.latest = data.peek;
  return [read, { mutate: (v: any) => data.set(typeof v === "function" ? v(data.peek()) : v), refetch: () => load(untrack(sourceFn)) }] as const;
}

export interface ServerFnOptions {
  endpoint?: string;
  headers?: HeadersInit;
  credentials?: RequestCredentials;
  signal?: AbortSignal;
  fetch?: typeof fetch;
}
export class ServerFunctionError extends Error {
  constructor(message: string, readonly status: number, readonly functionId: string) {
    super(message);
    this.name = "ServerFunctionError";
  }
}

/** Typed client stub for a server function defined with defineServerFn. */
export function serverFn<Args extends unknown[] = unknown[], Result = unknown>(id: string, options: ServerFnOptions = {}): (...args: Args) => Promise<Result> {
  if (!id || id.startsWith("/") || id.includes("..") || /[?#\0]/.test(id)) throw new Error("Server function ID must be a non-empty relative identifier");
  const endpoint = options.endpoint ?? "/__vayu/fn/";
  const request = options.fetch ?? fetch;
  return async (...args: Args): Promise<Result> => {
    const headers = new Headers(options.headers);
    if (!headers.has("content-type")) headers.set("content-type", "application/json");
    const res = await request(endpoint + encodeURIComponent(id), {
      method: "POST",
      headers,
      credentials: options.credentials,
      signal: options.signal,
      body: JSON.stringify({ args }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) throw new ServerFunctionError(payload.error || `Server function ${id} failed (${res.status})`, res.status, id);
    return payload.result as Result;
  };
}
