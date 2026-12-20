// Foundations shared by every headless component:
//   variants()/slotVariants()  cva-style class variant engines
//   configureUI()/UIProvider   global + scoped defaults, class slots, themes
//   useComponent()             resolves props -> config -> built-in defaults
//   useControllable()          controlled / uncontrolled state
//   roving focus, typeahead, positioning, dismissable layers
//
// Conventions:
//  * Every component renders NO styles. State is exposed as data-* attributes
//    (data-state, data-disabled, data-variant, ...) and as class slots.
//  * Any value prop may be a plain value or an accessor, so compiled JSX props
//    like disabled={isBusy()} stay reactive.
import {
  signal, createContext, useContext, createEffect, onCleanup, untrack, createUniqueId, getOwner,
} from "../core/reactive.js";
import { h } from "../dom/runtime.js";
import { mergeClasses } from "../core/merge.js";
export { mergeClasses };

// ------------------------------------------------------------------ utils
export type ClassValue = string | number | false | null | undefined | ClassValue[] | { [k: string]: any };

export function cx(...parts: ClassValue[]): string {
  const out: string[] = [];
  for (const part of parts) {
    if (!part && part !== 0) continue;
    if (typeof part === "string" || typeof part === "number") out.push(String(part));
    else if (Array.isArray(part)) { const s = cx(...part); if (s) out.push(s); }
    else if (typeof part === "object") for (const [k, v] of Object.entries(part)) if (v) out.push(k);
  }
  return out.join(" ");
}

/** Value or accessor -> value. */
export function read<T>(v: T | (() => T)): T {
  return typeof v === "function" ? (v as () => T)() : v;
}
const isHandlerKey = (k: string) => /^on[A-Z]/.test(k);
const kebab = (s: string) => s.replace(/[A-Z]/g, c => "-" + c.toLowerCase());
const dataVal = (v: any) => (v === true ? "" : v === false || v == null ? undefined : String(v));

/** Call a user handler, then ours unless the user called preventDefault(). */
export function callAll<E extends Event>(user: ((e: E) => void) | undefined, ours: (e: E) => void) {
  return (e: E) => { user?.(e); if (!e.defaultPrevented) ours(e); };
}

/**
 * Forward unknown props (aria-*, data-*, id, handlers, ...) onto an element
 * while keeping them reactive: value props become thunks, handlers pass through.
 */
export function forwardProps(props: any, omit: string[] = []): Record<string, any> {
  const skip = new Set(["children", "class", "className", "classes", "as", ...omit]);
  const out: Record<string, any> = {};
  for (const key of Object.keys(props)) {
    if (skip.has(key)) continue;
    out[key] = key === "ref" || isHandlerKey(key) ? props[key] : () => props[key];
  }
  return out;
}

/** Merge element props; handlers on the same event are composed. */
export function mergeProps(...sets: Array<Record<string, any> | undefined>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const set of sets) {
    if (!set) continue;
    for (const [k, v] of Object.entries(set)) {
      if (isHandlerKey(k) && typeof out[k] === "function" && typeof v === "function") {
        const a = out[k], b = v;
        out[k] = (e: Event) => { a(e); if (!(e as any).defaultPrevented) b(e); };
      } else if (k === "ref" && out.ref && v) {
        const a = out.ref, b = v;
        out.ref = (el: any) => { assignRef(a, el); assignRef(b, el); };
      } else out[k] = v;
    }
  }
  return out;
}
export function assignRef(ref: any, el: any) {
  if (typeof ref === "function") ref(el); else if (ref && typeof ref === "object") ref.current = el;
}

export const isBrowser = () => typeof document !== "undefined";

// -------------------------------------------------------------- variants
type Opt<V> = V extends { true: any } | { false: any } ? boolean : never;
type VariantSelection<V> = { [K in keyof V]?: keyof V[K] | Opt<V[K]> | null };

export interface VariantsConfig<V extends Record<string, Record<string, ClassValue>>> {
  base?: ClassValue;
  variants?: V;
  defaultVariants?: VariantSelection<V>;
  compoundVariants?: Array<{ [K in keyof V]?: keyof V[K] | Array<keyof V[K]> | Opt<V[K]> } & { class?: ClassValue }>;
}

function pick(selection: any, key: string, defaults: any) {
  const v = selection[key] === undefined ? defaults?.[key] : selection[key];
  return v == null ? undefined : String(v);
}
function compoundMatches(cv: any, selection: any, defaults: any, reserved = "class") {
  for (const key of Object.keys(cv)) {
    if (key === reserved) continue;
    const want = cv[key];
    const have = pick(selection, key, defaults);
    if (Array.isArray(want) ? !want.map(String).includes(have as string) : String(want) !== have) return false;
  }
  return true;
}

/**
 * cva-style variants:
 *   const button = variants({
 *     base: "btn",
 *     variants: { size: { sm: "text-sm", md: "text-base" }, loading: { true: "opacity-50" } },
 *     compoundVariants: [{ size: "sm", loading: true, class: "px-1" }],
 *     defaultVariants: { size: "md" },
 *   });
 *   button({ size: "sm", class: "extra" })
 */
export function variants<V extends Record<string, Record<string, ClassValue>>>(config: VariantsConfig<V>) {
  return (props: VariantSelection<V> & { class?: ClassValue; className?: ClassValue } = {}): string => {
    const sel: any = props;
    const parts: ClassValue[] = [config.base];
    for (const key of Object.keys(config.variants || {})) {
      const chosen = pick(sel, key, config.defaultVariants);
      if (chosen !== undefined) parts.push((config.variants as any)[key][chosen]);
    }
    for (const cv of config.compoundVariants || []) {
      if (compoundMatches(cv, sel, config.defaultVariants)) parts.push((cv as any).class);
    }
    parts.push(sel.class, sel.className);
    return mergeClasses(cx(...parts));
  };
}
export type VariantProps<F> = F extends (props?: infer P) => any ? Omit<NonNullable<P>, "class"> : never;

/** Multi-part variants: returns a class string per slot. */
export function slotVariants<
  S extends string,
  V extends Record<string, Record<string, Partial<Record<S, ClassValue>>>>,
>(config: {
  slots: Record<S, ClassValue>;
  variants?: V;
  defaultVariants?: VariantSelection<V>;
  compoundVariants?: Array<{ [K in keyof V]?: keyof V[K] | Array<keyof V[K]> | Opt<V[K]> } & { class?: Partial<Record<S, ClassValue>> }>;
}) {
  return (props: VariantSelection<V> & { classes?: Partial<Record<S, ClassValue>> } = {}): Record<S, string> => {
    const sel: any = props;
    const out = {} as Record<S, string>;
    for (const slot of Object.keys(config.slots) as S[]) {
      const parts: ClassValue[] = [config.slots[slot]];
      for (const key of Object.keys(config.variants || {})) {
        const chosen = pick(sel, key, config.defaultVariants);
        if (chosen !== undefined) parts.push((config.variants as any)[key][chosen]?.[slot]);
      }
      for (const cv of config.compoundVariants || []) {
        if (compoundMatches(cv, sel, config.defaultVariants)) parts.push((cv as any).class?.[slot]);
      }
      parts.push(sel.classes?.[slot]);
      out[slot] = mergeClasses(cx(...parts));
    }
    return out;
  };
}

// ---------------------------------------------------------------- config
type Slotted = Record<string, ClassValue | ((state: any) => ClassValue)>;
export interface UIConfig {
  /** Default prop values per component: { Button: { size: "lg" } }. */
  defaults?: Record<string, Record<string, any>>;
  /** Extra classes per component slot: { Button: { root: "my-btn" } }. */
  classes?: Record<string, Slotted>;
  /**
   * Theme functions per component. Receive the resolved variant props + state
   * and return a class string (root) or a { slot: class } map.
   *   variants: { Button: variants({...}), Dialog: slotVariants({...}) }
   */
  variants?: Record<string, (props: any) => string | Record<string, string>>;
  dir?: "ltr" | "rtl";
  /** Default BCP-47 locale for date/time/number formatting in components. */
  locale?: string;
  /** Skip enter/exit delays that assume animation. */
  reducedMotion?: boolean;
  /** Where overlays render (default document.body). */
  portalContainer?: () => HTMLElement | null | undefined;
}

function mergeConfig(a: UIConfig, b: UIConfig | undefined): UIConfig {
  if (!b) return a;
  const merge2 = (x: any = {}, y: any = {}) => {
    const out: any = { ...x };
    for (const k of Object.keys(y)) out[k] = { ...(x[k] || {}), ...y[k] };
    return out;
  };
  return {
    ...a, ...b,
    defaults: merge2(a.defaults, b.defaults),
    classes: merge2(a.classes, b.classes),
    variants: { ...(a.variants || {}), ...(b.variants || {}) },
  };
}

let globalConfig: UIConfig = {};
const UIContext = createContext<UIConfig | null>(null);

/** App-wide configuration. Returns a function that restores the previous config. */
export function configureUI(config: UIConfig): () => void {
  const prev = globalConfig;
  globalConfig = mergeConfig(globalConfig, config);
  return () => { globalConfig = prev; };
}
export function resetUI() { globalConfig = {}; }

/** Scoped configuration (merged over the global and any parent provider). */
export function UIProvider(props: { config: UIConfig; children?: any }) {
  const merged = mergeConfig(useUIConfig(), props.config);
  return UIContext.Provider({ value: merged, get children() { return props.children; } } as any);
}
export function useUIConfig(): UIConfig {
  return useContext(UIContext) ?? globalConfig;
}
export function isRtl(): boolean {
  const dir = useUIConfig().dir;
  if (dir) return dir === "rtl";
  return isBrowser() && document.documentElement.getAttribute("dir") === "rtl";
}

// ------------------------------------------------------------ useComponent
export interface ComponentApi {
  name: string;
  ui: UIConfig;
  /** Resolve a value prop: props -> config.defaults -> built-in default. Accessor props are called. */
  get<T = any>(key: string): T;
  /** Like get() but never calls the value: for props that ARE functions (format, parse, filter, renderX). */
  raw<T = any>(key: string): T;
  /** Class string for a slot (theme variants + config + props.classes [+ props.class on root]). */
  cls(slot: string, state?: Record<string, any>): string | undefined;
  /**
   * Dynamic attributes for a part: reactive class, data-slot, data-<variant>
   * and data-<state> (true -> "", false -> removed).
   */
  attrs(slot: string, state?: Record<string, () => any>, own?: any): Record<string, any>;
  /** Class resolution has no theme/config/classes input at all. */
  headless: boolean;
}

export function useComponent(name: string, props: any, builtin: Record<string, any> = {}, variantKeys: string[] = []): ComponentApi {
  const ui = useUIConfig();
  const get = (key: string) => {
    const v = read(props[key]);
    if (v !== undefined) return v;
    const d = ui.defaults?.[name]?.[key];
    return d !== undefined ? d : builtin[key];
  };
  const raw = (key: string) => {
    const v = props[key];
    if (v !== undefined) return v;
    const d = ui.defaults?.[name]?.[key];
    return d !== undefined ? d : builtin[key];
  };
  const evalState = (state?: Record<string, () => any>) => {
    const out: Record<string, any> = {};
    for (const k of variantKeys) out[k] = get(k);
    if (state) for (const k of Object.keys(state)) out[k] = state[k]();
    return out;
  };
  const resolve = (v: any, st: any) => (typeof v === "function" ? v(st) : v);
  const theme = ui.variants?.[name];
  const cfgClasses = ui.classes?.[name];
  const cls = (slot: string, st: Record<string, any> = {}) => {
    let themed: any;
    if (theme) {
      const out = theme({ ...st, classes: props.classes });
      themed = typeof out === "string" ? (slot === "root" ? out : undefined) : (out as any)?.[slot];
    }
    // Later wins: theme < config classes < props.classes < class/className.
    const result = mergeClasses(cx(
      themed, resolve(cfgClasses?.[slot], st), resolve(props.classes?.[slot], st),
      slot === "root" ? cx(read(props.class), read(props.className)) : undefined,
    ));
    return result || undefined;
  };
  return {
    name, ui, get, raw, cls,
    headless: !theme && !cfgClasses,
    attrs(slot, state, own) {
      const out: Record<string, any> = { "data-component": name, "data-slot": slot };
      // `own` = the props of a part component: its class/className/classes[slot] apply to this part.
      const ownClass = () => own ? cx(resolve(own.classes?.[slot], evalState(state)), read(own.class), read(own.className)) : undefined;
      // Fully headless + no user classes => don't emit an empty class attribute.
      const mayHaveClass = !!(theme || cfgClasses) || "class" in props || "className" in props || "classes" in props
        || (own && ("class" in own || "className" in own || "classes" in own));
      if (mayHaveClass) out.class = () => mergeClasses(cx(cls(slot, evalState(state)), ownClass())) || undefined;
      for (const k of variantKeys) out[`data-${kebab(k)}`] = () => dataVal(get(k));
      if (state) for (const k of Object.keys(state)) out[`data-${kebab(k)}`] = () => dataVal(state[k]());
      return out;
    },
  };
}

// --------------------------------------------------------- controllable
/** Controlled when value() !== undefined, otherwise internal state. */
export function useControllable<T>(opts: {
  value: () => T | undefined;
  defaultValue: T;
  onChange?: (value: T) => void;
}): [() => T, (next: T | ((prev: T) => T)) => void] {
  const inner = signal<T>(opts.defaultValue);
  const get = (): T => {
    const v = opts.value();
    return v !== undefined ? v : inner();
  };
  const set = (next: T | ((prev: T) => T)) => {
    const prev = untrack(get);
    const value = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
    if (Object.is(value, prev)) return;
    if (opts.value() === undefined) inner.set(value);
    opts.onChange?.(value);
  };
  return [get, set];
}

export const useId = (prefix = "vayu") => createUniqueId(prefix);

// ------------------------------------------------------- keyboard / focus
export type Orientation = "horizontal" | "vertical";

/**
 * Compute the next index for arrow-key navigation over `count` items,
 * skipping disabled ones. Returns -1 when the key is not a navigation key.
 */
export function nextIndex(
  key: string, current: number, count: number,
  opts: { orientation?: Orientation | "both"; loop?: boolean; rtl?: boolean; isDisabled?: (i: number) => boolean } = {},
): number {
  const { orientation = "vertical", loop = true, rtl = false, isDisabled } = opts;
  const horizontal = orientation === "horizontal" || orientation === "both";
  const vertical = orientation === "vertical" || orientation === "both";
  let step = 0, edge: "first" | "last" | null = null;
  if (key === "Home") edge = "first";
  else if (key === "End") edge = "last";
  else if (vertical && key === "ArrowDown") step = 1;
  else if (vertical && key === "ArrowUp") step = -1;
  else if (horizontal && key === "ArrowRight") step = rtl ? -1 : 1;
  else if (horizontal && key === "ArrowLeft") step = rtl ? 1 : -1;
  else return -1;
  if (!count) return -1;
  const ok = (i: number) => !isDisabled?.(i);
  if (edge) {
    const order = edge === "first" ? [...Array(count).keys()] : [...Array(count).keys()].reverse();
    return order.find(ok) ?? -1;
  }
  let i = current;
  for (let n = 0; n < count; n++) {
    i += step;
    if (i < 0 || i >= count) {
      if (!loop) return -1;
      i = (i + count) % count;
    }
    if (ok(i)) return i;
  }
  return -1;
}

/** Typeahead: feed key presses, get the matching index (wraps from `from`). */
export function createTypeahead(timeout = 500) {
  let buffer = "";
  let timer: any;
  return (key: string, labels: string[], from: number, isDisabled?: (i: number) => boolean): number => {
    if (key.length !== 1 || (key === " " && !buffer)) return -1;
    buffer += key.toLowerCase();
    clearTimeout(timer);
    timer = setTimeout(() => { buffer = ""; }, timeout);
    // "aaa" cycles through items starting with "a"; "ab" matches the prefix.
    const cycling = buffer.split("").every(c => c === buffer[0]);
    const search = cycling ? buffer[0] : buffer;
    const start = search.length === 1 ? from + 1 : from;
    for (let n = 0; n < labels.length; n++) {
      const i = (start + n) % labels.length;
      if (!isDisabled?.(i) && labels[i].toLowerCase().startsWith(search)) return i;
    }
    return -1;
  };
}

/** Run `fn` on outside pointer-down / Escape / focus-out while `active()`. */
export function useDismiss(opts: {
  active: () => boolean;
  nodes: () => Array<Element | null | undefined>;
  onDismiss: (reason: "escape" | "outside") => void;
  closeOnEscape?: boolean;
  closeOnOutside?: boolean;
}) {
  if (!isBrowser()) return;
  createEffect(() => {
    if (!opts.active()) return;
    const inside = (t: EventTarget | null) => opts.nodes().some(n => n && t instanceof Node && n.contains(t));
    const onDown = (e: Event) => { if (opts.closeOnOutside !== false && !inside(e.target)) opts.onDismiss("outside"); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && opts.closeOnEscape !== false) { opts.onDismiss("escape"); } };
    // Defer so the click that opened the layer does not immediately close it.
    const t = setTimeout(() => document.addEventListener("pointerdown", onDown, true), 0);
    document.addEventListener("keydown", onKey);
    onCleanup(() => {
      clearTimeout(t);
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
    });
  });
}

// ------------------------------------------------------------ positioning
export type Side = "top" | "bottom" | "left" | "right";
export type Align = "start" | "center" | "end";
export type Placement = Side | `${Side}-${"start" | "end"}`;

export interface PositionResult { x: number; y: number; placement: Placement }

const OPPOSITE: Record<Side, Side> = { top: "bottom", bottom: "top", left: "right", right: "left" };

/** Pure positioning math with flip + shift (viewport-aware). */
export function computePosition(
  anchor: { x: number; y: number; width: number; height: number },
  floating: { width: number; height: number },
  opts: { placement?: Placement; offset?: number; padding?: number; flip?: boolean; shift?: boolean; viewport?: { width: number; height: number } } = {},
): PositionResult {
  const { placement = "bottom", offset = 8, padding = 8, flip = true, shift = true } = opts;
  const vp = opts.viewport || { width: 1024, height: 768 };
  const [side0, align = "center"] = placement.split("-") as [Side, string?];
  const place = (side: Side) => {
    let x = 0, y = 0;
    if (side === "top" || side === "bottom") {
      y = side === "top" ? anchor.y - floating.height - offset : anchor.y + anchor.height + offset;
      x = align === "start" ? anchor.x : align === "end" ? anchor.x + anchor.width - floating.width
        : anchor.x + (anchor.width - floating.width) / 2;
    } else {
      x = side === "left" ? anchor.x - floating.width - offset : anchor.x + anchor.width + offset;
      y = align === "start" ? anchor.y : align === "end" ? anchor.y + anchor.height - floating.height
        : anchor.y + (anchor.height - floating.height) / 2;
    }
    return { x, y };
  };
  const overflow = (side: Side, p: { x: number; y: number }) => {
    if (side === "top") return padding - p.y;
    if (side === "bottom") return p.y + floating.height - (vp.height - padding);
    if (side === "left") return padding - p.x;
    return p.x + floating.width - (vp.width - padding);
  };
  let side = side0;
  let pos = place(side);
  if (flip && overflow(side, pos) > 0) {
    const alt = OPPOSITE[side];
    const altPos = place(alt);
    if (overflow(alt, altPos) < overflow(side, pos)) { side = alt; pos = altPos; }
  }
  if (shift) {
    pos = {
      x: Math.min(Math.max(pos.x, padding), Math.max(padding, vp.width - floating.width - padding)),
      y: Math.min(Math.max(pos.y, padding), Math.max(padding, vp.height - floating.height - padding)),
    };
  }
  return { ...pos, placement: (align === "center" ? side : `${side}-${align}`) as Placement };
}

/**
 * Position `floating` (fixed) relative to `anchor`, keeping it updated on
 * scroll/resize. Returns a cleanup function.
 */
export function autoPosition(
  anchor: Element, floating: HTMLElement,
  opts: { placement?: Placement; offset?: number; padding?: number; flip?: boolean; shift?: boolean; sameWidth?: boolean; onPlacement?: (p: Placement) => void } = {},
): () => void {
  floating.style.position = "fixed";
  floating.style.left = "0px";
  floating.style.top = "0px";
  const update = () => {
    if (!anchor.isConnected || !floating.isConnected) return;
    const a = anchor.getBoundingClientRect();
    if (opts.sameWidth) floating.style.minWidth = a.width + "px";
    const f = floating.getBoundingClientRect();
    const r = computePosition(
      { x: a.left, y: a.top, width: a.width, height: a.height }, { width: f.width, height: f.height },
      { ...opts, viewport: { width: window.innerWidth, height: window.innerHeight } },
    );
    floating.style.transform = `translate(${Math.round(r.x)}px, ${Math.round(r.y)}px)`;
    floating.setAttribute("data-placement", r.placement);
    opts.onPlacement?.(r.placement);
  };
  update();
  // Re-measure once layout has settled (fonts, late-rendered content) so the final position is exact.
  const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame(update) : 0;
  window.addEventListener("resize", update);
  window.addEventListener("scroll", update, true);
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
  ro?.observe(floating);
  ro?.observe(anchor);
  return () => {
    if (raf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf);
    window.removeEventListener("resize", update);
    window.removeEventListener("scroll", update, true);
    ro?.disconnect();
  };
}

/** Mount `node` into the portal container (body by default); returns remover. */
export function mountPortal(node: Node, ui?: UIConfig): () => void {
  const container = ui?.portalContainer?.() || document.body;
  container.appendChild(node);
  return () => { (node as any).remove?.(); };
}

// ------------------------------------------------------- scroll lock / aria
let lockCount = 0;
let lockPrev = "";
export function lockScroll(): () => void {
  if (lockCount++ === 0) { lockPrev = document.body.style.overflow; document.body.style.overflow = "hidden"; }
  let done = false;
  return () => { if (done) return; done = true; if (--lockCount === 0) document.body.style.overflow = lockPrev; };
}
/** Hide everything except `keep` from assistive tech; returns restore fn. */
export function hideOthers(keep: Element): () => void {
  const hidden: Array<[Element, string | null]> = [];
  for (const el of Array.from(document.body.children)) {
    if (el === keep || el.tagName === "SCRIPT" || el.hasAttribute("data-vayu-announcer") || el.contains(keep)) continue;
    hidden.push([el, el.getAttribute("aria-hidden")]);
    el.setAttribute("aria-hidden", "true");
  }
  return () => { for (const [el, prev] of hidden) prev === null ? el.removeAttribute("aria-hidden") : el.setAttribute("aria-hidden", prev); };
}

export { h, createEffect, onCleanup, untrack, signal, createContext, useContext, getOwner };
