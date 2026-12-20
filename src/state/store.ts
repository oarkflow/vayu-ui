// Vayu UI store: deep fine-grained reactive store + defined stores with
// actions, getters, subscriptions, reset and persistence.
import { signal, computed, batch, untrack, useContext, renderScope, runWithOwner } from "../core/reactive.js";

const proxyCache: any = new WeakMap();
const signalMaps: any = new WeakMap();

function signalsFor(target: any) {
  let map = signalMaps.get(target);
  if (!map) { map = new Map(); signalMaps.set(target, map); }
  return map;
}
function keySignal(target: any, key: any) {
  const map = signalsFor(target);
  let s = map.get(key);
  if (!s) { s = signal(target[key]); map.set(key, s); }
  return s;
}
function isWrappable(v: any) {
  return v !== null && typeof v === "object" && (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
}

export function createStore(initial: any) {
  if (!isWrappable(initial)) throw new Error("createStore initial state must be an object or array");
  const wrap = (target: any) => {
    let proxy = proxyCache.get(target);
    if (proxy) return proxy;
    proxy = new Proxy(target, {
      get(t: any, key: any, receiver: any) {
        if (key === "__vayuRaw") return t;
        const value = Reflect.get(t, key, receiver);
        if (typeof key === "symbol") return value;
        keySignal(t, key)(); // track this key
        if (Array.isArray(t) && key === "length") return value;
        return isWrappable(value) ? wrap(value) : value;
      },
      set(t: any, key: any, value: any) {
        const raw = value && value.__vayuRaw ? value.__vayuRaw : value;
        const prev = t[key];
        const ok = Reflect.set(t, key, raw);
        if (!Object.is(prev, raw)) {
          keySignal(t, key).set(raw);
          if (Array.isArray(t) && key !== "length") keySignal(t, "length").set(t.length);
        }
        return ok;
      },
      deleteProperty(t: any, key: any) {
        const ok = Reflect.deleteProperty(t, key);
        keySignal(t, key).set(undefined);
        return ok;
      },
      has(t: any, key: any) {
        keySignal(t, key)();
        return Reflect.has(t, key);
      },
      ownKeys(t: any) {
        keySignal(t, "__keys")();
        return Reflect.ownKeys(t);
      },
    });
    proxyCache.set(target, proxy);
    return proxy;
  };
  const store = wrap(initial);

  function setStore(...args: any) {
    // setStore("user", "name", "Sujit") | setStore({count: 1}) | setStore("count", n => n+1)
    batch(() => {
      if (args.length === 1 && typeof args[0] === "object") {
        for (const k in args[0]) store[k] = args[0][k];
        return;
      }
      const value = args[args.length - 1];
      const path = args.slice(0, -1);
      let target = store;
      for (let i = 0; i < path.length - 1; i++) target = target[path[i]];
      const last = path[path.length - 1];
      target[last] = typeof value === "function" ? value(untrack(() => target[last])) : value;
    });
  }

  return [store, setStore];
}

export function unwrap(value: any) {
  return value && value.__vayuRaw ? value.__vayuRaw : value;
}

/** Reconcile store state with new data, touching only changed keys. */
export function reconcile(store: any, next: any) {
  batch(() => {
    for (const key of Object.keys(next)) {
      const current = untrack(() => store[key]);
      const value = next[key];
      if (isWrappable(current) && isWrappable(value) && !Array.isArray(value)) reconcile(current, value);
      else if (!Object.is(current, value)) store[key] = value;
    }
    for (const key of Object.keys(untrack(() => ({ ...store })))) {
      if (!(key in next)) delete store[key];
    }
  });
}

// ------------------------------------------------------------- defined stores

const registry: any = new Map();

export function defineStore(id: any, definition: any) {
  if (registry.has(id)) return registry.get(id);
  const singleton = new Map();
  function useStore(): any {
    const scope = useContext(renderScope);
    const instances = scope ?? singleton;
    if (instances.has(useStore)) return instances.get(useStore);
    // Client singletons must outlive the first component that uses them.
    const instance = scope ? initialize() : runWithOwner(null, initialize);
    instances.set(useStore, instance);
    return instance;

    function initialize() {
      if (typeof definition === "function") return definition();
      const { state, actions = {}, getters = {}, persist = null } = definition;
      const initial = typeof state === "function" ? state() : structuredClone(state);
      if (persist && typeof localStorage !== "undefined") {
        try {
          const saved = localStorage.getItem(`vayu-store:${id}`);
          if (saved) Object.assign(initial, JSON.parse(saved));
        } catch {}
      }
      const [store, setStore] = createStore(initial);
      const subscribers: any = new Set();
      const instance: any = {
        $id: id,
        $state: store,
        $patch(partial: any) {
          setStore(typeof partial === "function" ? (() => { const d = { ...unwrap(store) }; partial(d); return d; })() : partial);
          notify();
        },
        $reset() {
          const fresh = typeof state === "function" ? state() : structuredClone(state);
          reconcile(store, fresh);
          notify();
        },
        $subscribe(fn: any) { subscribers.add(fn); return () => subscribers.delete(fn); },
        $dispose() {
          subscribers.clear();
          instances.delete(useStore);
          if (!scope) registry.delete(id);
        },
      };
      // state keys proxied onto instance
      for (const key of Object.keys(initial)) {
        Object.defineProperty(instance, key, {
          get: () => store[key],
          set: (v: any) => { store[key] = v; notify(); },
          enumerable: true,
        });
      }
      for (const key of Object.keys(getters)) {
        const getter = computed(() => getters[key].call(instance, store));
        Object.defineProperty(instance, key, { get: () => getter(), enumerable: true });
      }
      for (const key of Object.keys(actions)) {
        instance[key] = (...args: any) => {
          const result = actions[key].apply(instance, args);
          notify();
          if (result && typeof result.then === "function") result.then(notify, notify);
          return result;
        };
      }
      function notify() {
        for (const fn of subscribers) fn(store);
        if (persist && typeof localStorage !== "undefined") {
          try { localStorage.setItem(`vayu-store:${id}`, JSON.stringify(unwrap(store))); } catch {}
        }
      }
      instance.$notify = notify;
      return instance;
    }
  }
  registry.set(id, useStore);
  return useStore;
}

export function getStore(id: any) {
  const use = registry.get(id);
  return use ? use() : null;
}
export function listStores() { return [...registry.keys()]; }
