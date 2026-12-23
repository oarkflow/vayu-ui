// Dialog, AlertDialog, Popover, Tooltip — headless, portalled overlays.
import {
  h, signal, createEffect, onCleanup, untrack, createContext, useContext, useComponent, useControllable,
  forwardProps, read, isBrowser, useId, autoPosition, mountPortal, lockScroll, hideOthers,
  assignRef, mergeClasses, type Placement,
} from "./core.js";
import { trapFocus, focusableIn } from "./focus.js";

/** Render `build()` into a portal while `open()`; disposes with the effect. */
function usePortal(open: () => boolean, ui: any, build: () => HTMLElement, setup?: (node: HTMLElement) => void | (() => void)) {
  if (!isBrowser()) return;
  createEffect(() => {
    if (!open()) return;
    const node = untrack(build);
    const unmount = mountPortal(node, ui);
    const cleanup = untrack(() => setup?.(node));
    onCleanup(() => { if (typeof cleanup === "function") cleanup(); unmount(); });
  });
}

// ----------------------------------------------------------------- Dialog
interface DialogCtx {
  open: () => boolean; setOpen: (v: boolean) => void; modal: () => boolean; alert: boolean;
  c: ReturnType<typeof useComponent>; titleId: string; descId: string; contentId: string;
  hasTitle: ReturnType<typeof signal<boolean>>; hasDesc: ReturnType<typeof signal<boolean>>;
  trigger: { el: HTMLElement | null };
}
const DialogContext = createContext<DialogCtx | null>(null);
const dlg = (part: string) => {
  const d = useContext(DialogContext);
  if (!d) throw new Error(`<${part}> must be used inside <Dialog>`);
  return d;
};

function dialogRoot(name: "Dialog" | "AlertDialog", props: any) {
  const c = useComponent(name, props, { modal: true }, ["variant", "size"]);
  const [open, setOpen] = useControllable<boolean>({
    value: () => read(props.open), defaultValue: !!read(props.defaultOpen),
    onChange: v => { props.onOpenChange?.(v); if (!v) props.onClose?.(); },
  });
  const id = useId("dialog");
  const ctx: DialogCtx = {
    open, setOpen: v => setOpen(v), modal: () => c.get("modal") !== false, alert: name === "AlertDialog", c,
    titleId: id + "-title", descId: id + "-desc", contentId: id + "-content",
    hasTitle: signal(false), hasDesc: signal(false), trigger: { el: null },
  };
  return DialogContext.Provider({ value: ctx, get children() { return props.children; } } as any);
}
/**
 * Modal dialog.
 *   <Dialog open={o()} onOpenChange={setO}>   // or defaultOpen
 *     <DialogTrigger>Open</DialogTrigger>
 *     <DialogContent><DialogTitle>Title</DialogTitle><DialogDescription>…</DialogDescription><DialogClose>OK</DialogClose></DialogContent>
 *   </Dialog>
 * Props: open|defaultOpen|onOpenChange (onClose), modal (default true).
 */
export const Dialog = (props: any) => dialogRoot("Dialog", props);
/** Like Dialog but role=alertdialog; outside click does not dismiss; focus starts on [data-autofocus] or the first control. */
export const AlertDialog = (props: any) => dialogRoot("AlertDialog", props);

export function DialogTrigger(props: any) {
  const d = dlg("DialogTrigger");
  return h("button", {
    ...forwardProps(props, ["onClick", "ref"]), ...d.c.attrs("trigger", { state: () => (d.open() ? "open" : "closed") }, props),
    ref: (el: HTMLElement) => { d.trigger.el = el; assignRef(props.ref, el); },
    type: "button", "aria-haspopup": "dialog", "aria-expanded": () => d.open(), "aria-controls": () => (d.open() ? d.contentId : undefined),
    onClick: (e: any) => { props.onClick?.(e); if (!e.defaultPrevented) d.setOpen(!d.open()); },
  }, props.children);
}

/**
 * Props: closeOnEscape, closeOnOverlay (both default true; overlay dismiss is off for AlertDialog),
 * label (aria-label when no DialogTitle), initialFocus (selector or element), overlayClass/class + classes.{overlay,content}.
 */
export function DialogContent(props: any) {
  const d = dlg("DialogContent");
  usePortal(d.open, d.c.ui, () => {
    const panel: HTMLElement = h("div", {
      ...forwardProps(props, ["closeOnEscape", "closeOnOverlay", "label", "initialFocus", "overlayClass", "ref"]),
      ...d.c.attrs("content", { state: () => "open" }, props),
      ref: (el: HTMLElement) => assignRef(props.ref, el),
      id: d.contentId, role: d.alert ? "alertdialog" : "dialog", "aria-modal": () => String(d.modal()),
      "aria-label": () => (d.hasTitle() ? undefined : read(props.label)),
      "aria-labelledby": () => (d.hasTitle() ? d.titleId : undefined),
      "aria-describedby": () => (d.hasDesc() ? d.descId : undefined),
    }, props.children);
    const overlay: HTMLElement = h("div", {
      ...d.c.attrs("overlay", { state: () => "open" }),
      class: () => mergeClasses([d.c.cls("overlay"), read(props.overlayClass)].filter(Boolean).join(" ")) || undefined,
      onMousedown: (e: MouseEvent) => {
        if (e.target === overlay && !d.alert && props.closeOnOverlay !== false) d.setOpen(false);
      },
    }, panel);
    return overlay;
  }, overlay => {
    const panel = overlay.firstElementChild as HTMLElement;
    const modal = untrack(d.modal);
    const restoreAria = modal ? hideOthers(overlay) : () => {};
    const unlock = modal ? lockScroll() : () => {};
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && props.closeOnEscape !== false && !e.defaultPrevented) { e.stopPropagation(); d.setOpen(false); }
    };
    document.addEventListener("keydown", onKey);
    const init = typeof props.initialFocus === "string" ? panel.querySelector<HTMLElement>(props.initialFocus)
      : props.initialFocus || panel.querySelector<HTMLElement>("[data-autofocus]");
    const release = modal ? trapFocus(panel, { initialFocus: init, restore: true, returnTo: () => d.trigger.el }) : (() => { (init || focusableIn(panel)[0] || panel).focus?.(); return () => d.trigger.el?.focus(); })();
    return () => { document.removeEventListener("keydown", onKey); release(); unlock(); restoreAria(); };
  });
  return null;
}

/**
 * Drawer: a Dialog that slides in from an edge. Same parts, focus trap, scroll
 * lock and Escape handling; the content gets `data-side="left|right|top|bottom"`
 * (default "right") for positioning. Use `<DrawerContent side="left">`.
 */
export const Drawer = Dialog;
export const DrawerTrigger = DialogTrigger;
export const DrawerTitle = DialogTitle;
export const DrawerDescription = DialogDescription;
export const DrawerClose = DialogClose;
export function DrawerContent(props: any) {
  return DialogContent({ ...props, side: undefined, "data-side": read(props.side) ?? "right" });
}

export function DialogTitle(props: any) {
  const d = dlg("DialogTitle");
  d.hasTitle.set(true); onCleanup(() => d.hasTitle.set(false));
  return h(props.as || "h2", { ...forwardProps(props, ["as"]), ...d.c.attrs("title", undefined, props), id: d.titleId }, props.children);
}
export function DialogDescription(props: any) {
  const d = dlg("DialogDescription");
  d.hasDesc.set(true); onCleanup(() => d.hasDesc.set(false));
  return h("p", { ...forwardProps(props), ...d.c.attrs("description", undefined, props), id: d.descId }, props.children);
}
export function DialogClose(props: any) {
  const d = dlg("DialogClose");
  return h("button", {
    ...forwardProps(props, ["onClick"]), ...d.c.attrs("close", undefined, props), type: "button",
    onClick: (e: any) => { props.onClick?.(e); if (!e.defaultPrevented) d.setOpen(false); },
  }, props.children);
}

// ---------------------------------------------------------------- Popover
interface PopoverCtx {
  open: () => boolean; setOpen: (v: boolean) => void; c: ReturnType<typeof useComponent>;
  anchor: { el: Element | null }; contentId: string; trigger: { el: HTMLElement | null };
}
const PopoverContext = createContext<PopoverCtx | null>(null);
const pop = (part: string) => {
  const p = useContext(PopoverContext);
  if (!p) throw new Error(`<${part}> must be used inside <Popover>`);
  return p;
};

/** Props: open|defaultOpen|onOpenChange, placement, offset, modal(false). */
export function Popover(props: any) {
  const c = useComponent("Popover", props, { placement: "bottom", offset: 8 }, ["variant", "size"]);
  const [open, setOpen] = useControllable<boolean>({
    value: () => read(props.open), defaultValue: !!read(props.defaultOpen), onChange: v => props.onOpenChange?.(v),
  });
  const ctx: PopoverCtx = { open, setOpen: v => setOpen(v), c, anchor: { el: null }, trigger: { el: null }, contentId: useId("popover") };
  return PopoverContext.Provider({ value: ctx, get children() { return props.children; } } as any);
}
export function PopoverTrigger(props: any) {
  const p = pop("PopoverTrigger");
  return h("button", {
    ...forwardProps(props, ["onClick", "ref"]), ...p.c.attrs("trigger", { state: () => (p.open() ? "open" : "closed") }, props),
    ref: (el: HTMLElement) => { p.trigger.el = el; if (!p.anchor.el) p.anchor.el = el; assignRef(props.ref, el); },
    type: "button", "aria-haspopup": "dialog", "aria-expanded": () => p.open(), "aria-controls": () => (p.open() ? p.contentId : undefined),
    onClick: (e: any) => { props.onClick?.(e); if (!e.defaultPrevented) p.setOpen(!p.open()); },
  }, props.children);
}
/** Anchor the popover to something other than the trigger. */
export function PopoverAnchor(props: any) {
  const p = pop("PopoverAnchor");
  return h("div", { ...forwardProps(props), ...p.c.attrs("anchor", undefined, props), ref: (el: HTMLElement) => { p.anchor.el = el; assignRef(props.ref, el); } }, props.children);
}
/** Props: placement, offset, sameWidth, closeOnEscape, closeOnOutside, label. */
export function PopoverContent(props: any) {
  const p = pop("PopoverContent");
  usePortal(p.open, p.c.ui, () => h("div", {
    ...forwardProps(props, ["placement", "offset", "sameWidth", "closeOnEscape", "closeOnOutside", "label", "ref"]),
    ...p.c.attrs("content", { state: () => "open" }, props),
    ref: (el: HTMLElement) => assignRef(props.ref, el),
    id: p.contentId, role: "dialog", "aria-label": () => read(props.label), tabindex: "-1",
  }, props.children), node => {
    const anchor = p.anchor.el;
    const stop = anchor ? autoPosition(anchor, node, {
      placement: (read(props.placement) ?? p.c.get("placement")) as Placement,
      offset: Number(read(props.offset) ?? p.c.get("offset")), sameWidth: !!read(props.sameWidth),
    }) : () => {};
    (focusableIn(node)[0] || node).focus({ preventScroll: true });
    const off = useDismissOnce(node, p, props);
    return () => { stop(); off(); if (p.trigger.el?.isConnected) p.trigger.el.focus({ preventScroll: true }); };
  });
  return null;
}
function useDismissOnce(node: HTMLElement, p: PopoverCtx, props: any) {
  const onDown = (e: Event) => {
    if (props.closeOnOutside === false) return;
    const t = e.target as Node;
    if (!node.contains(t) && !p.trigger.el?.contains(t) && !p.anchor.el?.contains(t)) p.setOpen(false);
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && props.closeOnEscape !== false) p.setOpen(false); };
  const t = setTimeout(() => document.addEventListener("pointerdown", onDown, true), 0);
  document.addEventListener("keydown", onKey);
  return () => { clearTimeout(t); document.removeEventListener("pointerdown", onDown, true); document.removeEventListener("keydown", onKey); };
}
export function PopoverClose(props: any) {
  const p = pop("PopoverClose");
  return h("button", { ...forwardProps(props, ["onClick"]), ...p.c.attrs("close", undefined, props), type: "button",
    onClick: (e: any) => { props.onClick?.(e); if (!e.defaultPrevented) p.setOpen(false); } }, props.children);
}

// ---------------------------------------------------------------- Tooltip
interface TooltipCtx {
  open: () => boolean; show: (immediate?: boolean) => void; hide: (immediate?: boolean) => void;
  c: ReturnType<typeof useComponent>; id: string; trigger: { el: Element | null }; keep: () => void;
}
const TooltipContext = createContext<TooltipCtx | null>(null);
let lastTooltipClose = 0;

/** Props: open|defaultOpen|onOpenChange, openDelay (700), closeDelay (100), disabled, placement, offset. */
export function Tooltip(props: any) {
  const c = useComponent("Tooltip", props, { openDelay: 700, closeDelay: 100, placement: "top", offset: 8 }, ["variant", "size"]);
  const [open, setOpen] = useControllable<boolean>({
    value: () => read(props.open), defaultValue: !!read(props.defaultOpen), onChange: v => props.onOpenChange?.(v),
  });
  let timer: any;
  const clear = () => clearTimeout(timer);
  onCleanup(clear);
  const ctx: TooltipCtx = {
    open, c, id: useId("tooltip"), trigger: { el: null },
    show(immediate) {
      clear();
      if (c.get("disabled")) return;
      // Moving between tooltips shouldn't re-incur the open delay.
      const delay = immediate || Date.now() - lastTooltipClose < 300 || c.ui.reducedMotion ? 0 : Number(c.get("openDelay"));
      if (delay <= 0) setOpen(true); else timer = setTimeout(() => setOpen(true), delay);
    },
    hide(immediate) {
      clear();
      const done = () => { if (untrack(open)) lastTooltipClose = Date.now(); setOpen(false); };
      const delay = immediate ? 0 : Number(c.get("closeDelay"));
      if (delay <= 0) done(); else timer = setTimeout(done, delay);
    },
    keep: clear,
  };
  return TooltipContext.Provider({ value: ctx, get children() { return props.children; } } as any);
}

/**
 * Attaches to its single element child (no wrapper) — or wraps text/multiple
 * nodes in a <span>. Shows on hover + keyboard focus, hides on Escape/blur.
 */
export function TooltipTrigger(props: any) {
  const t = useContext(TooltipContext);
  if (!t) throw new Error("<TooltipTrigger> must be used inside <Tooltip>");
  const raw = props.children;
  const child = typeof raw === "function" ? raw() : raw;
  const handlers = {
    onPointerenter: (e: PointerEvent) => { if (e.pointerType !== "touch") t.show(); },
    onPointerleave: () => t.hide(),
    onFocusin: () => t.show(true), onFocusout: () => t.hide(true),
    onKeydown: (e: KeyboardEvent) => { if (e.key === "Escape") t.hide(true); },
  };
  const describe = (el: Element) => {
    t.trigger.el = el;
    createEffect(() => { if (t.open()) el.setAttribute("aria-describedby", t.id); else el.removeAttribute("aria-describedby"); });
  };
  if (isBrowser() && child instanceof Element) {
    const el = child as HTMLElement;
    el.addEventListener("pointerenter", handlers.onPointerenter as any);
    el.addEventListener("pointerleave", handlers.onPointerleave);
    el.addEventListener("focusin", handlers.onFocusin);
    el.addEventListener("focusout", handlers.onFocusout);
    el.addEventListener("keydown", handlers.onKeydown as any);
    el.setAttribute("data-slot", "trigger");
    describe(el);
    createEffect(() => { if (t.open()) el.setAttribute("data-state", "open"); else el.setAttribute("data-state", "closed"); });
    return el;
  }
  return h("span", {
    ...handlers, ...t.c.attrs("trigger", { state: () => (t.open() ? "open" : "closed") }, props),
    ref: (el: Element) => describe(el), "aria-describedby": () => (t.open() ? t.id : undefined),
  }, child);
}

/** Props: placement, offset, label. Rendered only while open; stays open while hovered. */
export function TooltipContent(props: any) {
  const t = useContext(TooltipContext);
  if (!t) throw new Error("<TooltipContent> must be used inside <Tooltip>");
  usePortal(t.open, t.c.ui, () => h("div", {
    ...forwardProps(props, ["placement", "offset", "ref"]), ...t.c.attrs("content", { state: () => "open" }, props),
    ref: (el: HTMLElement) => assignRef(props.ref, el),
    id: t.id, role: "tooltip", style: "pointer-events:auto",
    onPointerenter: () => t.keep(), onPointerleave: () => t.hide(),
  }, props.children), node => {
    const anchor = t.trigger.el;
    return anchor ? autoPosition(anchor, node, {
      placement: (read(props.placement) ?? t.c.get("placement")) as Placement, offset: Number(read(props.offset) ?? t.c.get("offset")),
    }) : undefined;
  });
  return null;
}
