// Shared floating-layer helper for pickers/comboboxes: portal + positioning +
// dismiss (outside press / Escape) + focus handoff and return.
import {
  createEffect, onCleanup, untrack, autoPosition, mountPortal, isBrowser, type Placement, type UIConfig,
} from "./core.js";

export interface LayerOptions {
  open: () => boolean;
  close: () => void;
  /** Element the layer is positioned against. */
  anchor: () => Element | null | undefined;
  ui: UIConfig;
  build: () => HTMLElement;
  placement?: () => Placement;
  offset?: number;
  sameWidth?: boolean;
  /** Extra elements that count as "inside" for outside-press (trigger, field...). */
  inside?: () => Array<Element | null | undefined>;
  /** Where focus goes when it opens (return false/undefined to leave focus alone). */
  initialFocus?: (node: HTMLElement) => HTMLElement | null | undefined | void;
  /** Where focus returns on close. */
  returnFocus?: () => HTMLElement | null | undefined;
  closeOnEscape?: boolean;
  closeOnOutside?: boolean;
  /** Close when keyboard focus moves outside the layer, its anchor and `inside` elements (default true). */
  closeOnFocusOut?: boolean;
}

export function useLayer(o: LayerOptions) {
  if (!isBrowser()) return;
  createEffect(() => {
    if (!o.open()) return;
    const node = untrack(o.build);
    const unmount = mountPortal(node, o.ui);
    const stop = untrack(() => {
      const a = o.anchor();
      return a ? autoPosition(a, node, { placement: o.placement?.() ?? "bottom-start", offset: o.offset ?? 6, sameWidth: o.sameWidth }) : () => {};
    });
    const target = untrack(() => o.initialFocus?.(node));
    if (target && typeof (target as HTMLElement).focus === "function") (target as HTMLElement).focus({ preventScroll: true });
    const within = (t: EventTarget | null) =>
      t instanceof Node && (node.contains(t) || o.inside?.().some(e => e?.contains(t)) || o.anchor()?.contains(t));
    const onDown = (e: Event) => { if (o.closeOnOutside !== false && !within(e.target)) o.close(); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && o.closeOnEscape !== false && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); o.close(); }
    };
    const onFocusIn = (e: FocusEvent) => {
      const t = e.target;
      if (o.closeOnFocusOut !== false && t instanceof Node && t !== document.body && !within(t)) o.close();
    };
    const timer = setTimeout(() => { document.addEventListener("pointerdown", onDown, true); document.addEventListener("focusin", onFocusIn, true); }, 0);
    document.addEventListener("keydown", onKey, true);
    onCleanup(() => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("keydown", onKey, true);
      stop();
      unmount();
      const back = o.returnFocus?.();
      if (back?.isConnected) back.focus({ preventScroll: true });
    });
  });
}
