// Vayu UI reactive core: fine-grained signals with push-pull propagation.
// No virtual DOM, no component re-renders. A signal write marks only its
// direct subscribers dirty and transitive subscribers "maybe"; computeds
// recompute lazily on read and only when a source version actually changed,
// which makes diamond graphs glitch-free.


export interface ReadonlySignal<T> {
  (): T;
  peek(): T;
}
export interface Signal<T> extends ReadonlySignal<T> {
  set(next: T | ((prev: T) => T)): T;
  update(fn: (prev: T) => T): T;
}
export interface SignalOptions<T> {
  equals?: (a: T, b: T) => boolean;
  name?: string;
}
export interface Owner {
  parent: Owner | null;
  children: Set<Owner> | null;
  cleanups: Array<() => void>;
  context: Map<any, any> | null;
  errorHandler: ((err: any) => void) | null;
  disposed: boolean;
  idScope?: { next: number };
}
export interface Context<T> {
  id: symbol;
  defaultValue: T;
  Provider: (props: { value: T; children?: any }) => any;
}

let currentObserver: any = null;
let currentOwner: Owner | null = null;
let batchDepth = 0;
let notifyDepth = 0;
let flushing = false;
let transitionDepth = 0;
const effectQueue: any = new Set();
const deferredQueue: any = new Set();
let deferredScheduled = false;

// Named signals register here only when a name is given (devtools, zero cost otherwise).
export const __namedSignals: any = new Map();

const CLEAN = 0, MAYBE = 1, DIRTY = 2;

function track(source: any) {
  if (currentObserver) {
    source.subs.add(currentObserver);
    currentObserver.sources.set(source, source.ver);
  }
}

function markStale(obs: any, state: any) {
  if (obs.state >= state || obs.disposed) return;
  const wasClean = obs.state === CLEAN;
  obs.state = state;
  if (obs.isEffect) {
    schedule(obs);
  } else if (wasClean) {
    // computed: downstream observers only *maybe* need to run
    for (const sub of obs.subs) markStale(sub, MAYBE);
  }
}

function schedule(obs: any) {
  if (transitionDepth > 0 && !obs.sync) {
    deferredQueue.add(obs);
    if (!deferredScheduled) {
      deferredScheduled = true;
      queueMicrotask(() => {
        deferredScheduled = false;
        const q = [...deferredQueue];
        deferredQueue.clear();
        for (const o of q) if (!o.disposed && o.state !== CLEAN) runObserver(o);
      });
    }
    return;
  }
  effectQueue.add(obs);
  if (batchDepth === 0 && notifyDepth === 0) flushEffects();
}

export function flushEffects() {
  if (flushing) return;
  flushing = true;
  try {
    while (effectQueue.size) {
      const q = [...effectQueue].filter((obs: any) => !obs.running);
      if (!q.length) break; // running observers re-flush when they finish
      for (const obs of q) effectQueue.delete(obs);
      for (const obs of q) {
        if (!obs.disposed && obs.state !== CLEAN) runObserver(obs);
      }
    }
  } finally {
    flushing = false;
  }
}

function sourcesChanged(obs: any) {
  let changed = false;
  for (const [source, ver] of obs.sources) {
    if (source.isComputed) refreshComputed(source);
    if (source.ver !== ver) changed = true;
  }
  return changed;
}

function runObserver(obs: any) {
  if (obs.state === MAYBE && !sourcesChanged(obs)) {
    obs.state = CLEAN;
    return;
  }
  // unsubscribe from previous sources; re-track during run
  for (const source of obs.sources.keys()) source.subs.delete(obs);
  obs.sources.clear();
  obs.state = CLEAN;
  const prevObserver = currentObserver;
  const prevOwner = currentOwner;
  currentOwner = obs.owner;
  obs.running = true;
  try {
    cleanupObserver(obs);
    currentObserver = obs;
    const result = obs.fn(obs.value);
    if (obs.isComputed) {
      if (!obs.eq(result, obs.value)) {
        obs.value = result;
        obs.ver++;
      }
    } else {
      obs.value = result;
    }
  } catch (err: any) {
    handleError(err, obs.owner || prevOwner);
  } finally {
    obs.running = false;
    currentObserver = prevObserver;
    currentOwner = prevOwner;
  }
  if (effectQueue.size && batchDepth === 0 && notifyDepth === 0) flushEffects();
}

function cleanupObserver(obs: any) {
  if (!obs.cleanups.length) return;
  const cleanups = obs.cleanups;
  obs.cleanups = [];
  untrack(() => { for (const fn of cleanups) fn(); });
}

function disposeObserver(obs: any) {
  if (obs.disposed) return;
  obs.disposed = true;
  effectQueue.delete(obs);
  deferredQueue.delete(obs);
  for (const source of obs.sources.keys()) source.subs.delete(obs);
  obs.sources.clear();
  obs.subs?.clear();
  cleanupObserver(obs);
}

function refreshComputed(node: any) {
  if (!node.disposed && node.state !== CLEAN) runObserver(node);
}

const errorReporters = new Set<(err: unknown) => void>();
/**
 * Report every error that reaches the reactive system (effects, resources,
 * Suspense, boundaries) — whether or not an ErrorBoundary handles it. Use it
 * to forward to Sentry/logging. Returns an unsubscribe function.
 */
export function onGlobalError(fn: (err: unknown) => void): () => void {
  errorReporters.add(fn);
  return () => { errorReporters.delete(fn); };
}
export function handleError(err: any, owner: any) {
  for (const report of errorReporters) { try { report(err); } catch {} }
  let o = owner;
  while (o) {
    if (o.errorHandler) { o.errorHandler(err); return; }
    o = o.parent;
  }
  throw err;
}

// ---------------------------------------------------------------- owners

export function createOwner(parent: Owner | null = currentOwner): Owner {
  const owner: Owner = {
    parent,
    idScope: parent?.idScope,
    cleanups: [],
    // Most owners never own another owner; allocate child tracking lazily.
    children: null,
    context: null,
    errorHandler: null,
    disposed: false,
  };
  if (parent) {
    if (!parent.children) parent.children = new Set();
    parent.children.add(owner);
  }
  return owner;
}

export function disposeOwner(owner: any) {
  if (!owner || owner.disposed) return;
  owner.disposed = true;
  const children = owner.children;
  owner.children = null;
  if (children) for (const child of children) disposeOwner(child);
  const cleanups = owner.cleanups;
  owner.cleanups = [];
  for (let i = cleanups.length - 1; i >= 0; i--) cleanups[i]();
  if (owner.parent?.children) {
    owner.parent.children.delete(owner);
    if (owner.parent.children.size === 0) owner.parent.children = null;
  }
}

export function getOwner() { return currentOwner; }

export function runWithOwner(owner: any, fn: any) {
  const prev = currentOwner;
  currentOwner = owner;
  try { return fn(); } finally { currentOwner = prev; }
}

/** Create a disposal root. Returns the dispose function. */
export function createRoot(fn: any) {
  const owner = createOwner(null);
  const dispose = () => disposeOwner(owner);
  try { runWithOwner(owner, () => untrack(() => fn(dispose))); }
  catch (err) { dispose(); throw err; }
  return dispose;
}

export function onCleanup(fn: any) {
  if (currentObserver && currentObserver.owner === currentOwner) currentObserver.cleanups.push(fn);
  else if (currentOwner) currentOwner.cleanups.push(fn);
  return fn;
}

export function onMount(fn: any) {
  if (typeof document === "undefined") return;
  const owner = currentOwner;
  queueMicrotask(() => {
    if (owner?.disposed) return;
    try {
      const cleanup = runWithOwner(owner, fn);
      if (owner && typeof cleanup === "function") owner.cleanups.push(cleanup);
    } catch (err) { handleError(err, owner); }
  });
}

// ---------------------------------------------------------------- signals

function registerSignal(name: string, read: ReadonlySignal<unknown>) {
  if (useContext(renderScope)) return;
  __namedSignals.set(name, read);
  currentOwner?.cleanups.push(() => {
    if (__namedSignals.get(name) === read) __namedSignals.delete(name);
  });
}

export function signal<T>(initial: T, options: SignalOptions<T> = {}): Signal<T> {
  const node = {
    value: initial,
    subs: new Set(),
    ver: 0,
    eq: options.equals || Object.is,
    isComputed: false,
  };
  function read() {
    track(node);
    return node.value;
  }
  read.set = (next: any) => {
    const value = typeof next === "function" ? next(node.value) : next;
    if (node.eq(value, node.value)) return node.value;
    node.value = value;
    node.ver++;
    // Notify every subscriber before flushing effects, otherwise a diamond
    // graph can observe one branch updated and the other stale.
    notifyDepth++;
    try {
      // Subscribers cannot be removed until the queued effects flush, so this
      // iteration needs no per-write snapshot allocation.
      for (const sub of node.subs) markStale(sub, DIRTY);
    } finally {
      notifyDepth--;
    }
    if (batchDepth === 0 && notifyDepth === 0) flushEffects();
    return value;
  };
  read.update = (fn: any) => read.set(fn(node.value));
  read.peek = () => node.value;
  read.__node = node;
  if (options.name) registerSignal(options.name, read);
  return read;
}

/** Solid-style tuple form: const [count, setCount] = createSignal(0) */
export function createSignal<T>(initial: T, options: SignalOptions<T> = {}): [Signal<T>, Signal<T>["set"]] {
  const s = signal(initial, options);
  return [s, s.set];
}

export function computed<T>(fn: () => T, options: SignalOptions<T> = {}): ReadonlySignal<T> {
  const node = {
    fn,
    value: undefined as T,
    subs: new Set(),
    sources: new Map(),
    ver: 0,
    state: DIRTY,
    isComputed: true,
    isEffect: false,
    eq: options.equals || Object.is,
    owner: currentOwner,
    cleanups: [],
    disposed: false,
  };
  function read() {
    refreshComputed(node);
    track(node);
    return node.value;
  }
  read.peek = () => { refreshComputed(node); return node.value; };
  read.__node = node;
  if (options.name) registerSignal(options.name, read);
  currentOwner?.cleanups.push(() => disposeObserver(node));
  return read;
}
export const createMemo = computed;

export function createEffect(fn: any, options: any = {}) {
  const obs: any = {
    fn,
    value: options.initialValue,
    sources: new Map(),
    state: DIRTY,
    isEffect: true,
    isComputed: false,
    owner: currentOwner,
    cleanups: [],
    disposed: false,
    sync: !!options.sync,
  };
  const stop = () => disposeObserver(obs);
  currentOwner?.cleanups.push(stop);
  try { runObserver(obs); } catch (err) { stop(); throw err; }
  return stop;
}
// Render effects are the same synchronous primitive; DOM bindings use them.
export const createRenderEffect = createEffect;
export const effect = createEffect;

export function batch(fn: any) {
  batchDepth++;
  try { return fn(); } finally {
    batchDepth--;
    if (batchDepth === 0) flushEffects();
  }
}

/** Defer non-urgent updates (search filtering, tab content) off the input path. */
export function startTransition(fn: any) {
  transitionDepth++;
  try { return fn(); } finally { transitionDepth--; }
}

export function untrack(fn: any) {
  const prev = currentObserver;
  currentObserver = null;
  try { return fn(); } finally { currentObserver = prev; }
}

export function createContext<T>(defaultValue?: T): Context<T> {
  const ctx: Context<T> = { id: Symbol("vayu-context"), defaultValue: defaultValue as T, Provider: null as any };
  ctx.Provider = (props: any) => {
    // Provider is handled specially by createComponent via __context marker.
    return { __vayuContext: ctx, value: props.value, get children() { return props.children; } };
  };
  return ctx;
}

export function useContext<T>(ctx: Context<T>): T {
  let owner = currentOwner;
  while (owner) {
    if (owner.context && owner.context.has(ctx.id)) return owner.context.get(ctx.id);
    owner = owner.parent;
  }
  return ctx.defaultValue;
}

export function setContextValue(ctx: any, value: any) {
  if (!currentOwner) throw new Error("setContextValue must be called inside a component or root");
  if (!currentOwner.context) currentOwner.context = new Map();
  currentOwner.context.set(ctx.id, value);
}

// Synchronous render callbacks inherit this cache through their owner chain.
export const renderScope = createContext<Map<unknown, any> | null>(null);

let uid = 0;
export function createUniqueId(prefix = "vayu") {
  return `${prefix}-${currentOwner?.idScope ? ++currentOwner.idScope.next : ++uid}`;
}

export const isServer = typeof document === "undefined";
