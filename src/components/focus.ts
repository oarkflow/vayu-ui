// Focus management helpers: focusable discovery, focus trap, FocusTrap wrapper.
import { h, onCleanup, isBrowser } from "./core.js";

const FOCUSABLE = [
  "a[href]", "button:not([disabled])", "input:not([disabled]):not([type=hidden])",
  "select:not([disabled])", "textarea:not([disabled])", "[tabindex]:not([tabindex='-1'])",
  "[contenteditable='true']",
].join(",");

export function focusableIn(container: Element): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE))
    .filter(el => !el.hasAttribute("disabled") && el.getAttribute("aria-hidden") !== "true" && !el.hidden);
}

/**
 * Keep Tab/Shift+Tab inside `container`, focus the first control (or the
 * container), and restore the previously focused element on release.
 */
export function trapFocus(container: HTMLElement, options: {
  restore?: boolean;
  initialFocus?: HTMLElement | null;
  /**
   * Element to focus on release. Preferred over the previously focused element, which is
   * wrong in Safari/WebKit where clicking a button does not focus it (the body was active).
   */
  returnTo?: () => HTMLElement | null | undefined;
} = {}): () => void {
  const previous = document.activeElement as HTMLElement | null;
  if (!container.hasAttribute("tabindex")) container.setAttribute("tabindex", "-1");
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Tab") return;
    const items = focusableIn(container);
    if (!items.length) { e.preventDefault(); container.focus(); return; }
    const first = items[0], last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === container || !container.contains(active))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (active === last || !container.contains(active))) { e.preventDefault(); first.focus(); }
  };
  document.addEventListener("keydown", onKey, true);
  (options.initialFocus || focusableIn(container)[0] || container).focus({ preventScroll: true });
  return () => {
    document.removeEventListener("keydown", onKey, true);
    const target = options.returnTo?.() || previous;
    if (options.restore !== false && target && target.isConnected) target.focus({ preventScroll: true });
  };
}

/** Wrapper element that traps focus while mounted. */
export function FocusTrap(props: any) {
  const el: HTMLElement = h("div", { class: () => [props.class, props.className].filter(Boolean).join(" ") || undefined }, props.children);
  if (isBrowser()) {
    queueMicrotask(() => {
      if (!el.isConnected) return;
      const release = trapFocus(el, { restore: props.restore });
      try { onCleanup(release); } catch { /* no owner */ }
    });
  }
  return el;
}
