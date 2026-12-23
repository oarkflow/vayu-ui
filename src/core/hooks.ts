// React-like composable components.
//
// A component is just a function that returns JSX. Compose them with props
// and children exactly like React:
//
//   function Card(props: { title: string; children?: ReactNode }) {
//     return <section><h2>{props.title}</h2>{props.children}</section>;
//   }
//   function App() {
//     const [count, setCount] = useState(0);
//     return <Card title="Hi"><button onClick={() => setCount(count() + 1)}>{count}</button></Card>;
//   }
//
// One difference from React, by design: components run ONCE (no re-render),
// so state is an accessor. Read it with count() in logic, or drop {count}
// straight into JSX and only that text node updates. setCount accepts a
// value or an updater function, like React.
import {
  signal, computed, createEffect, onCleanup, createUniqueId, startTransition,
  type Signal, type ReadonlySignal, type SignalOptions,
} from "./reactive.js";
import type { JSXChild } from "./jsx-types.js";

export type ReactNode = JSXChild;
export type VayuNode = ReactNode;
export type Component<P = {}> = (props: P & { children?: ReactNode }) => ReactNode;
export type FC<P = {}> = Component<P>;
export type ComponentType<P = {}> = Component<P>;
export type PropsWithChildren<P = {}> = P & { children?: ReactNode };

export type SetState<T> = (next: T | ((prev: T) => T)) => T;

/** React-style state: const [count, setCount] = useState(0). */
export function useState<T>(
  initial: T | (() => T),
  options?: SignalOptions<T>,
): [Signal<T>, SetState<T>] {
  const value = typeof initial === "function" ? (initial as () => T)() : initial;
  const state = signal(value, options);
  return [state, state.set];
}

/** Runs when its tracked reads change; return a cleanup like React. */
export function useEffect(fn: () => void | (() => void)): void {
  createEffect(() => {
    const cleanup = fn();
    if (typeof cleanup === "function") onCleanup(cleanup);
  });
}

/** Derived value, recomputed only when its sources actually change. */
export function useMemo<T>(fn: () => T): ReadonlySignal<T> {
  return computed(fn);
}

/** Stable mutable box; writing .current does not trigger updates. */
export function useRef<T>(initial: T): { current: T } {
  return { current: initial };
}

export function useReducer<S, A>(
  reducer: (state: S, action: A) => S,
  initial: S,
): [Signal<S>, (action: A) => S] {
  const [state, setState] = useState(initial);
  const dispatch = (action: A) => setState((prev) => reducer(prev, action));
  return [state, dispatch];
}

/** Components run once, so the function identity is already stable. */
export function useCallback<T extends (...args: any[]) => any>(fn: T): T {
  return fn;
}

export function useId(prefix = "vayu"): string {
  return createUniqueId(prefix);
}

/** const [pending, start] = useTransition(); start(() => setQuery(q)) */
export function useTransition(): [Signal<boolean>, (fn: () => void) => void] {
  const pending = signal(false);
  const start = (fn: () => void) => {
    pending.set(true);
    startTransition(fn);
    queueMicrotask(() => pending.set(false));
  };
  return [pending, start];
}

// ---- React-compat aliases (so React code ports with minimal edits) ---------

/** Components run once and effects run after creation; same as useEffect. */
export const useLayoutEffect = useEffect;

/** Accessor that trails `source`; updates are scheduled as a transition. */
export function useDeferredValue<T>(source: () => T): ReadonlySignal<T> {
  const deferred = signal(source());
  createEffect(() => { const v = source(); startTransition(() => deferred.set(v)); });
  return deferred;
}

/** Subscribe to an external store: returns an accessor kept in sync. */
export function useSyncExternalStore<T>(
  subscribe: (notify: () => void) => () => void,
  getSnapshot: () => T,
): ReadonlySignal<T> {
  const state = signal(getSnapshot());
  const unsubscribe = subscribe(() => state.set(getSnapshot()));
  onCleanup(unsubscribe);
  return state;
}

/** Expose an imperative API through a ref. */
export function useImperativeHandle<T>(ref: { current: T | null } | ((v: T) => void) | undefined, create: () => T): void {
  const api = create();
  if (typeof ref === "function") ref(api); else if (ref) ref.current = api;
}

/** Components never re-render, so memo is the identity (kept for portability). */
export function memo<C extends (...args: any[]) => any>(component: C): C {
  return component;
}

/** Pass `ref` as a normal prop; forwardRef adapts the (props, ref) signature. */
export function forwardRef<P, _T>(render: (props: P, ref: any) => ReactNode): (props: P & { ref?: any }) => ReactNode {
  return (props: any) => render(props, props.ref);
}
