// Menu (dropdown) and Select (listbox) — headless, portalled, keyboard complete.
import {
  h, signal, createEffect, onCleanup, untrack, createContext, useContext, useComponent, useControllable,
  forwardProps, read, isBrowser, useId, autoPosition, mountPortal, assignRef, createTypeahead, nextIndex, type Placement,
} from "./core.js";

const labelOf = (el: HTMLElement) => (el.getAttribute("data-label") ?? el.textContent ?? "").trim();

/** Arrow/Home/End/typeahead navigation across `selector` items inside `root`. */
function listKeys(e: KeyboardEvent, root: HTMLElement, selector: string, type: ReturnType<typeof createTypeahead>): boolean {
  const items = Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(i => i.getAttribute("aria-disabled") !== "true");
  if (!items.length) return false;
  const cur = items.indexOf(document.activeElement as HTMLElement);
  let next = nextIndex(e.key, cur, items.length, { orientation: "vertical", loop: true });
  if (next < 0 && !e.ctrlKey && !e.metaKey && !e.altKey) next = type(e.key, items.map(labelOf), cur);
  if (next < 0) return false;
  e.preventDefault();
  items[next].focus({ preventScroll: false });
  return true;
}

function portalWhile(open: () => boolean, ui: any, build: () => HTMLElement, setup: (node: HTMLElement) => void | (() => void)) {
  if (!isBrowser()) return;
  createEffect(() => {
    if (!open()) return;
    const node = untrack(build);
    const unmount = mountPortal(node, ui);
    const cleanup = untrack(() => setup(node));
    onCleanup(() => { if (typeof cleanup === "function") cleanup(); unmount(); });
  });
}

function dismissLayer(node: HTMLElement, anchors: Array<() => Element | null | undefined>, close: () => void, opts: { escape?: boolean; outside?: boolean } = {}) {
  const onDown = (e: Event) => {
    if (opts.outside === false) return;
    const t = e.target as Node;
    if (!node.contains(t) && !anchors.some(a => a()?.contains(t))) close();
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && opts.escape !== false) { e.stopPropagation(); close(); } };
  const timer = setTimeout(() => document.addEventListener("pointerdown", onDown, true), 0);
  document.addEventListener("keydown", onKey, true);
  return () => { clearTimeout(timer); document.removeEventListener("pointerdown", onDown, true); document.removeEventListener("keydown", onKey, true); };
}

// ------------------------------------------------------------------- Menu
interface MenuCtx {
  open: () => boolean; setOpen: (v: boolean) => void; c: ReturnType<typeof useComponent>;
  trigger: { el: HTMLElement | null }; contentId: string; triggerId: string; focusTarget: { v: "first" | "last" };
}
const MenuContext = createContext<MenuCtx | null>(null);
const menu = (part: string) => {
  const m = useContext(MenuContext);
  if (!m) throw new Error(`<${part}> must be used inside <Menu>`);
  return m;
};
const ITEM = '[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"]';

/** Props: open|defaultOpen|onOpenChange, placement (bottom-start), offset. */
export function Menu(props: any) {
  const c = useComponent("Menu", props, { placement: "bottom-start", offset: 4 }, ["variant", "size"]);
  const [open, setOpen] = useControllable<boolean>({
    value: () => read(props.open), defaultValue: !!read(props.defaultOpen), onChange: v => props.onOpenChange?.(v),
  });
  const id = useId("menu");
  const ctx: MenuCtx = { open, setOpen: v => setOpen(v), c, trigger: { el: null }, contentId: id + "-content", triggerId: id + "-trigger", focusTarget: { v: "first" } };
  return MenuContext.Provider({ value: ctx, get children() { return props.children; } } as any);
}

export function MenuTrigger(props: any) {
  const m = menu("MenuTrigger");
  return h("button", {
    ...forwardProps(props, ["onClick", "onKeyDown", "onKeydown", "ref", "disabled"]),
    ...m.c.attrs("trigger", { state: () => (m.open() ? "open" : "closed"), disabled: () => !!read(props.disabled) }),
    ref: (el: HTMLElement) => { m.trigger.el = el; assignRef(props.ref, el); },
    type: "button", id: m.triggerId, disabled: () => !!read(props.disabled),
    "aria-haspopup": "menu", "aria-expanded": () => m.open(), "aria-controls": () => (m.open() ? m.contentId : undefined),
    onClick: (e: any) => { props.onClick?.(e); if (!e.defaultPrevented) { m.focusTarget.v = "first"; m.setOpen(!m.open()); } },
    onKeydown: (e: KeyboardEvent) => {
      props.onKeyDown?.(e); props.onKeydown?.(e);
      if (e.defaultPrevented) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); m.focusTarget.v = e.key === "ArrowUp" ? "last" : "first"; m.setOpen(true); }
    },
  }, props.children);
}

/** Props: placement, offset, label, closeOnEscape/closeOnOutside. Renders only while open. */
export function MenuContent(props: any) {
  const m = menu("MenuContent");
  const type = createTypeahead();
  portalWhile(m.open, m.c.ui, () => h("div", {
    ...forwardProps(props, ["placement", "offset", "closeOnEscape", "closeOnOutside", "label", "ref"]),
    ...m.c.attrs("content", { state: () => "open" }, props),
    ref: (el: HTMLElement) => assignRef(props.ref, el),
    id: m.contentId, role: "menu", tabindex: "-1", "aria-orientation": "vertical",
    "aria-labelledby": m.triggerId, "aria-label": () => read(props.label),
    onKeydown: (e: KeyboardEvent) => {
      const node = e.currentTarget as HTMLElement;
      if (e.key === "Tab") { m.setOpen(false); return; }
      listKeys(e, node, ITEM, type);
    },
  }, props.children), node => {
    const stop = m.trigger.el ? autoPosition(m.trigger.el, node, {
      placement: (read(props.placement) ?? m.c.get("placement")) as Placement, offset: Number(read(props.offset) ?? m.c.get("offset")),
    }) : () => {};
    const items = Array.from(node.querySelectorAll<HTMLElement>(ITEM)).filter(i => i.getAttribute("aria-disabled") !== "true");
    (m.focusTarget.v === "last" ? items[items.length - 1] : items[0] || node)?.focus({ preventScroll: true });
    if (!items.length) node.focus({ preventScroll: true });
    const off = dismissLayer(node, [() => m.trigger.el], () => m.setOpen(false), { escape: props.closeOnEscape !== false, outside: props.closeOnOutside !== false });
    return () => { stop(); off(); m.trigger.el?.isConnected && m.trigger.el.focus({ preventScroll: true }); };
  });
  return null;
}

function itemElement(role: string, props: any, extra: {
  m: MenuCtx; state?: () => string; checked?: () => boolean; onActivate: (e: Event) => void; closeOnSelect: boolean;
}) {
  const { m } = extra;
  const highlighted = signal(false);
  const disabled = () => !!read(props.disabled);
  const activate = (e: Event) => {
    if (disabled()) { e.preventDefault(); return; }
    extra.onActivate(e);
    if (!e.defaultPrevented && read(props.closeOnSelect) !== false && extra.closeOnSelect) m.setOpen(false);
  };
  return h("div", {
    ...forwardProps(props, ["onSelect", "closeOnSelect", "disabled", "onClick", "onKeyDown", "onKeydown", "value", "checked", "defaultChecked", "onCheckedChange"]),
    ...m.c.attrs("item", { disabled, highlighted: () => highlighted(), ...(extra.state ? { state: extra.state } : {}) }, props),
    role, tabindex: "-1", "aria-disabled": () => (disabled() ? "true" : undefined),
    ...(extra.checked ? { "aria-checked": () => String(extra.checked!()) } : {}),
    onClick: (e: any) => { props.onClick?.(e); if (!e.defaultPrevented) activate(e); },
    onKeydown: (e: KeyboardEvent) => {
      props.onKeyDown?.(e); props.onKeydown?.(e);
      if (!e.defaultPrevented && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); (e.currentTarget as HTMLElement).click(); }
    },
    onPointermove: (e: any) => { if (!disabled() && document.activeElement !== e.currentTarget) e.currentTarget.focus({ preventScroll: true }); },
    onPointerleave: (e: any) => { if (document.activeElement === e.currentTarget) (e.currentTarget.parentElement as HTMLElement)?.focus({ preventScroll: true }); },
    onFocus: () => highlighted.set(true), onBlur: () => highlighted.set(false),
  }, props.children);
}

/** Props: onSelect(event), disabled, closeOnSelect (default true). Call event.preventDefault() in onSelect to keep the menu open. */
export function MenuItem(props: any) {
  const m = menu("MenuItem");
  return itemElement("menuitem", props, { m, closeOnSelect: true, onActivate: e => props.onSelect?.(e) });
}
/** Props: checked|defaultChecked|onCheckedChange, disabled, closeOnSelect (default false). */
export function MenuCheckboxItem(props: any) {
  const m = menu("MenuCheckboxItem");
  const [checked, setChecked] = useControllable<boolean>({
    value: () => read(props.checked), defaultValue: !!read(props.defaultChecked), onChange: v => props.onCheckedChange?.(v),
  });
  return itemElement("menuitemcheckbox", props, {
    m, closeOnSelect: read(props.closeOnSelect) === true, checked, state: () => (checked() ? "checked" : "unchecked"),
    onActivate: e => { props.onSelect?.(e); if (!e.defaultPrevented) setChecked(c => !c); },
  });
}

const MenuRadioContext = createContext<{ value: () => string | undefined; set: (v: string) => void } | null>(null);
export function MenuRadioGroup(props: any) {
  const [value, setValue] = useControllable<string | undefined>({
    value: () => read(props.value), defaultValue: read(props.defaultValue), onChange: v => props.onValueChange?.(v as string),
  });
  const m = menu("MenuRadioGroup");
  return MenuRadioContext.Provider({
    value: { value, set: (v: string) => setValue(v) },
    get children() { return h("div", { ...forwardProps(props, ["value", "defaultValue", "onValueChange"]), ...m.c.attrs("group", undefined, props), role: "group" }, props.children); },
  } as any);
}
export function MenuRadioItem(props: any) {
  const m = menu("MenuRadioItem");
  const g = useContext(MenuRadioContext);
  if (!g) throw new Error("<MenuRadioItem> must be used inside <MenuRadioGroup>");
  const v = () => String(read(props.value));
  const checked = () => g.value() === v();
  return itemElement("menuitemradio", props, {
    m, closeOnSelect: read(props.closeOnSelect) === true, checked, state: () => (checked() ? "checked" : "unchecked"),
    onActivate: e => { props.onSelect?.(e); if (!e.defaultPrevented) g.set(v()); },
  });
}
export function MenuLabel(props: any) {
  const m = menu("MenuLabel");
  return h("div", { ...forwardProps(props), ...m.c.attrs("label", undefined, props) }, props.children);
}
export function MenuSeparator(props: any) {
  const m = menu("MenuSeparator");
  return h("div", { ...forwardProps(props), ...m.c.attrs("separator", undefined, props), role: "separator", "aria-orientation": "horizontal" });
}

// ----------------------------------------------------------------- Select
interface SelectCtx {
  value: () => string | undefined; setValue: (v: string) => void; open: () => boolean; setOpen: (v: boolean) => void;
  c: ReturnType<typeof useComponent>; trigger: { el: HTMLElement | null }; contentId: string;
  labels: () => Map<string, string>; register: (v: string, label: () => string, disabled: () => boolean) => () => void;
  order: () => Array<{ value: string; label: string; disabled: () => boolean }>; disabled: () => boolean;
  placeholder: () => string | undefined;
}
const SelectContext = createContext<SelectCtx | null>(null);
const sel = (part: string) => {
  const s = useContext(SelectContext);
  if (!s) throw new Error(`<${part}> must be used inside <Select>`);
  return s;
};

/**
 * Props: value|defaultValue|onValueChange, open|defaultOpen|onOpenChange, name, disabled, required,
 * placeholder, items ([{value,label}] — lets SelectValue show a label before the list ever renders).
 */
export function Select(props: any) {
  const c = useComponent("Select", props, { placement: "bottom-start", offset: 4 }, ["variant", "size"]);
  const [value, setValue] = useControllable<string | undefined>({
    value: () => read(props.value), defaultValue: read(props.defaultValue), onChange: v => props.onValueChange?.(v as string),
  });
  const [open, setOpen] = useControllable<boolean>({
    value: () => read(props.open), defaultValue: !!read(props.defaultOpen), onChange: v => props.onOpenChange?.(v),
  });
  const registry: Array<{ value: string; label: string; disabled: () => boolean }> = [];
  const version = signal(0);
  const ctx: SelectCtx = {
    value, setValue: v => setValue(v), open, setOpen: v => { if (!c.get("disabled")) setOpen(v); }, c,
    trigger: { el: null }, contentId: useId("select"), disabled: () => !!c.get("disabled"), placeholder: () => read(props.placeholder),
    labels: () => {
      version();
      const m = new Map<string, string>();
      for (const i of read(props.items) || []) m.set(String(i.value), String(i.label ?? i.value));
      for (const o of registry) if (o.label) m.set(o.value, o.label); // empty until children mount
      return m;
    },
    order: () => { version(); return registry; },
    register(v, label, disabled) {
      // Label is lazy: refs run before children are inserted, so text content
      // is only readable a tick later. Re-notify readers once it is.
      const e = { value: v, get label() { return label(); }, disabled };
      registry.push(e); version.set(version.peek() + 1);
      queueMicrotask(() => version.set(version.peek() + 1));
      return () => { registry.splice(registry.indexOf(e), 1); version.set(version.peek() + 1); };
    },
  };
  return SelectContext.Provider({
    value: ctx,
    // A function, so the provider evaluates the children inside its own scope.
    // NOTE: read `props.children` exactly once. In compiled JSX it is a getter that
    // builds the subtree on every access, so a second read creates duplicates.
    get children() {
      return () => {
        const kids = props.children;
        return [
          typeof kids === "function" ? kids() : kids,
          // Static element with reactive attributes (not a reactive child), so a value
          // change updates it in place instead of re-rendering the Select's siblings.
          read(props.name) !== undefined
            ? h("input", { type: "hidden", name: () => read(props.name), value: () => value() ?? "", disabled: ctx.disabled })
            : null,
        ];
      };
    },
  } as any);
}

export function SelectTrigger(props: any) {
  const s = sel("SelectTrigger");
  const type = createTypeahead();
  return h("button", {
    ...forwardProps(props, ["onClick", "onKeyDown", "onKeydown", "ref"]),
    ...s.c.attrs("trigger", { state: () => (s.open() ? "open" : "closed"), disabled: s.disabled, placeholder: () => s.value() === undefined || s.value() === "" }, props),
    ref: (el: HTMLElement) => { s.trigger.el = el; assignRef(props.ref, el); },
    type: "button", role: "combobox", disabled: s.disabled,
    "aria-haspopup": "listbox", "aria-expanded": () => s.open(), "aria-controls": s.contentId,
    "aria-required": () => (s.c.get("required") ? "true" : undefined),
    onClick: (e: any) => { props.onClick?.(e); if (!e.defaultPrevented) s.setOpen(!s.open()); },
    onKeydown: (e: KeyboardEvent) => {
      props.onKeyDown?.(e); props.onKeydown?.(e);
      if (e.defaultPrevented) return;
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); s.setOpen(true); return; }
      if (!s.open()) {
        // Closed-state typeahead changes the value directly.
        const order = s.order();
        const idx = type(e.key, order.map(o => o.label || o.value), order.findIndex(o => o.value === s.value()), i => order[i].disabled());
        if (idx >= 0) { e.preventDefault(); s.setValue(order[idx].value); }
      }
    },
  }, props.children);
}

/** Shows the selected option's label, or the placeholder. */
export function SelectValue(props: any) {
  const s = sel("SelectValue");
  return h("span", { ...forwardProps(props, ["placeholder"]), ...s.c.attrs("value", undefined, props) }, () => {
    const v = s.value();
    if (v === undefined || v === "") return read(props.placeholder) ?? s.placeholder() ?? "";
    return s.labels().get(v) ?? v;
  });
}

/** Rendered once (hidden while closed) so options can register their labels. */
export function SelectContent(props: any) {
  const s = sel("SelectContent");
  if (!isBrowser()) return null;
  const type = createTypeahead();
  const node: HTMLElement = h("div", {
    ...forwardProps(props, ["placement", "offset", "ref", "label"]),
    ...s.c.attrs("content", { state: () => (s.open() ? "open" : "closed") }, props),
    ref: (el: HTMLElement) => assignRef(props.ref, el),
    id: s.contentId, role: "listbox", tabindex: "-1", hidden: () => !s.open(), "aria-label": () => read(props.label),
    onKeydown: (e: KeyboardEvent) => {
      if (e.key === "Tab") { s.setOpen(false); return; }
      if (e.key === "Enter" || e.key === " ") {
        const active = document.activeElement as HTMLElement;
        if (active && node.contains(active) && active.getAttribute("role") === "option") { e.preventDefault(); active.click(); }
        return;
      }
      listKeys(e, node, '[role="option"]', type);
    },
  }, props.children);
  const remove = mountPortal(node, s.c.ui);
  onCleanup(remove);
  createEffect(() => {
    if (!s.open()) return;
    const stop = s.trigger.el ? autoPosition(s.trigger.el, node, {
      placement: (read(props.placement) ?? s.c.get("placement")) as Placement, offset: Number(read(props.offset) ?? s.c.get("offset")), sameWidth: true,
    }) : () => {};
    const options = Array.from(node.querySelectorAll<HTMLElement>('[role="option"]')).filter(o => o.getAttribute("aria-disabled") !== "true");
    (options.find(o => o.getAttribute("aria-selected") === "true") || options[0] || node).focus({ preventScroll: true });
    const off = dismissLayer(node, [() => s.trigger.el], () => s.setOpen(false));
    onCleanup(() => { stop(); off(); s.trigger.el?.isConnected && s.trigger.el.focus({ preventScroll: true }); });
  });
  return null;
}

/** Props: value (required), disabled, label (text used for typeahead/SelectValue; defaults to text content). */
export function SelectOption(props: any) {
  const s = sel("SelectOption");
  const v = () => String(read(props.value));
  const disabled = () => !!read(props.disabled);
  const selected = () => s.value() === v();
  const highlighted = signal(false);
  return h("div", {
    ...forwardProps(props, ["value", "disabled", "label", "onClick", "ref"]),
    ...s.c.attrs("option", { state: () => (selected() ? "checked" : "unchecked"), disabled, highlighted: () => highlighted() }, props),
    ref: (el: HTMLElement) => {
      onCleanup(s.register(untrack(v), () => String(read(props.label) ?? (el.textContent || "").trim()), disabled));
      assignRef(props.ref, el);
    },
    role: "option", tabindex: "-1", "aria-selected": () => String(selected()), "aria-disabled": () => (disabled() ? "true" : undefined),
    onClick: (e: any) => {
      props.onClick?.(e);
      if (e.defaultPrevented || disabled()) return;
      s.setValue(v()); s.setOpen(false);
    },
    onPointermove: (e: any) => { if (!disabled() && document.activeElement !== e.currentTarget) e.currentTarget.focus({ preventScroll: true }); },
    onFocus: () => highlighted.set(true), onBlur: () => highlighted.set(false),
  }, props.children);
}
export function SelectGroup(props: any) {
  const s = sel("SelectGroup");
  return h("div", { ...forwardProps(props), ...s.c.attrs("group", undefined, props), role: "group" }, props.children);
}
export function SelectLabel(props: any) {
  const s = sel("SelectLabel");
  return h("div", { ...forwardProps(props), ...s.c.attrs("label", undefined, props) }, props.children);
}
