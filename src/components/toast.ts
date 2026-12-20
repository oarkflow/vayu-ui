// Toasts: a store-backed toaster + an accessible viewport. Headless.
//
//   const toaster = createToaster({ duration: 5000, max: 5 });
//   <Toaster toaster={toaster} />            // once, near the app root
//   toaster.success("Saved");                // or toaster.toast({ title, description, variant, action })
//   toaster.promise(save(), { loading: "Saving…", success: "Saved", error: e => e.message });
import { h, signal, createEffect, onCleanup, untrack, useComponent, forwardProps, read, isBrowser, mountPortal, useId } from "./core.js";

export interface ToastOptions {
  id?: string;
  title?: any;
  description?: any;
  /** Styling hook: data-variant (default "default"). Built-ins: success | error | warning | info | loading. */
  variant?: string;
  /** ms before auto-dismiss; 0/Infinity = sticky. */
  duration?: number;
  /** "assertive" interrupts screen readers (role=alert); default "polite" (role=status). */
  priority?: "polite" | "assertive";
  action?: { label: string; onClick: () => void };
  dismissible?: boolean;
  onDismiss?: (toast: ToastItem) => void;
}
export interface ToastItem extends ToastOptions { id: string; createdAt: number; open: boolean }

export interface ToasterOptions { duration?: number; max?: number }

export interface Toaster {
  toasts: () => ToastItem[];
  toast(opts: ToastOptions | string): string;
  dismiss(id?: string): void;
  pause(): void;
  resume(): void;
  promise<T>(p: Promise<T>, msgs: { loading: any; success: any | ((v: T) => any); error: any | ((e: any) => any) }): Promise<T>;
  success(title: any, opts?: ToastOptions): string;
  info(title: any, opts?: ToastOptions): string;
  warning(title: any, opts?: ToastOptions): string;
  error(title: any, opts?: ToastOptions): string;
}

export function createToaster(options: ToasterOptions = {}): Toaster {
  const defaultDuration = options.duration ?? 5000;
  const max = options.max ?? 5;
  const toasts = signal<ToastItem[]>([]);
  const current = (): ToastItem[] => untrack(toasts);
  const timers = new Map<string, { handle: any; remaining: number; started: number }>();
  let counter = 0;
  let paused = false;

  const arm = (t: ToastItem, ms: number): void => {
    if (!isFinite(ms) || ms <= 0) return;
    // While paused (hover/focus) only record the time left; resume() starts it.
    if (paused) { timers.set(t.id, { handle: 0, remaining: ms, started: 0 }); return; }
    const handle = setTimeout(() => api.dismiss(t.id), ms);
    timers.set(t.id, { handle, remaining: ms, started: Date.now() });
  };
  const disarm = (id: string) => { const t = timers.get(id); if (t) { clearTimeout(t.handle); timers.delete(id); } };

  const api: any = {
    toasts,
    /** Add or update (same id) a toast. Returns its id. */
    toast(opts: ToastOptions | string): string {
      const o: ToastOptions = typeof opts === "string" ? { title: opts } : opts;
      const id = o.id ?? `toast-${++counter}`;
      const existing = current().find((t: ToastItem) => t.id === id);
      const item: ToastItem = { variant: "default", dismissible: true, priority: "polite", ...existing, ...o, id, createdAt: existing?.createdAt ?? Date.now(), open: true };
      disarm(id);
      toasts.set(existing ? current().map((t: ToastItem) => (t.id === id ? item : t)) : [...current(), item].slice(-max));
      arm(item, item.variant === "loading" ? 0 : item.duration ?? defaultDuration);
      return id;
    },
    dismiss(id?: string) {
      const ids = id ? [id] : current().map((t: ToastItem) => t.id);
      for (const i of ids) {
        disarm(i);
        const t = current().find((x: ToastItem) => x.id === i);
        if (t) { toasts.set(current().filter((x: ToastItem) => x.id !== i)); t.onDismiss?.(t); }
      }
    },
    /** Hover/focus pauses auto-dismiss; resume restarts with the remaining time. */
    pause() {
      paused = true;
      for (const [id, t] of [...timers]) {
        if (!t.handle) continue;
        clearTimeout(t.handle);
        timers.set(id, { handle: 0, remaining: t.remaining - (Date.now() - t.started), started: 0 });
      }
    },
    resume() {
      paused = false;
      for (const [id, t] of [...timers]) {
        const item = current().find((x: ToastItem) => x.id === id);
        timers.delete(id);
        if (item) arm(item, Math.max(t.remaining, 1000));
      }
    },
    promise<T>(p: Promise<T>, msgs: { loading: any; success: any | ((v: T) => any); error: any | ((e: any) => any) }): Promise<T> {
      const id = api.toast({ title: msgs.loading, variant: "loading", duration: 0, dismissible: false });
      p.then(
        v => api.toast({ id, title: typeof msgs.success === "function" ? msgs.success(v) : msgs.success, variant: "success", duration: defaultDuration, dismissible: true }),
        e => api.toast({ id, title: typeof msgs.error === "function" ? msgs.error(e) : msgs.error, variant: "error", priority: "assertive", duration: defaultDuration, dismissible: true }),
      );
      return p;
    },
  };
  const shortcut = (variant: string, priority?: "assertive") => (title: any, opts: ToastOptions = {}) => api.toast({ title, variant, ...(priority ? { priority } : {}), ...opts });
  return Object.assign(api, {
    success: shortcut("success"), info: shortcut("info"), warning: shortcut("warning"), error: shortcut("error", "assertive"),
  });
}

/**
 * Viewport: a labelled region (F8-style hotkey is up to you) containing the toasts.
 * Props: toaster, label ("Notifications"), render(toast, api) for full control of a toast's markup.
 * Default toast markup: title, description, optional action button, close button.
 */
export function Toaster(props: any) {
  const c = useComponent("Toaster", props, { label: "Notifications" }, ["variant", "size", "position"]);
  const toaster: Toaster = props.toaster;
  const list = () => toaster.toasts();
  const renderToast = (t: ToastItem) => {
    if (props.render) return props.render(t, toaster);
    return [
      t.title != null ? h("div", c.attrs("title"), t.title) : null,
      t.description != null ? h("div", c.attrs("description"), t.description) : null,
      t.action ? h("button", { ...c.attrs("action"), type: "button", onClick: () => { t.action!.onClick(); toaster.dismiss(t.id); } }, t.action.label) : null,
      t.dismissible !== false ? h("button", { ...c.attrs("close"), type: "button", "aria-label": props.closeLabel ?? "Dismiss notification", onClick: () => toaster.dismiss(t.id) }, props.closeIcon ?? "×") : null,
    ];
  };
  const region = h("ol", {
    ...forwardProps(props, ["toaster", "label", "render", "closeLabel", "closeIcon", "variant", "size", "position"]),
    ...c.attrs("viewport", undefined, props), role: "region", "aria-label": () => c.get("label"), tabindex: "-1",
    onPointerenter: () => toaster.pause(), onPointerleave: () => toaster.resume(),
    onFocusin: () => toaster.pause(), onFocusout: () => toaster.resume(),
    onKeydown: (e: KeyboardEvent) => { if (e.key === "Escape") { const id = untrack(list).at(-1)?.id; if (id) toaster.dismiss(id); } },
  }, () => list().map((t: ToastItem) => h("li", {
    ...c.attrs("toast", { variant: () => t.variant }), "data-variant": t.variant, "data-id": t.id,
    role: t.priority === "assertive" ? "alert" : "status", "aria-live": t.priority ?? "polite", "aria-atomic": "true",
  }, renderToast(t))));
  if (!isBrowser()) return region;
  const remove = mountPortal(region, c.ui);
  onCleanup(remove);
  return null;
}
