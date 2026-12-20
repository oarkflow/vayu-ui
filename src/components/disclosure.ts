// Collapsible and Accordion — headless disclosure widgets.
import {
  h, signal, onCleanup, untrack, createContext, useContext, useComponent, useControllable,
  forwardProps, read, useId, nextIndex, isRtl,
} from "./core.js";

interface DisclosureCtx {
  open: () => boolean; toggle: () => void; disabled: () => boolean;
  triggerId: string; contentId: string; c: ReturnType<typeof useComponent>; keepMounted: () => boolean;
  registerTrigger?: (el: HTMLElement, disabled: () => boolean) => () => void;
  navigate?: (from: HTMLElement, key: string) => boolean;
}
const DisclosureContext = createContext<DisclosureCtx | null>(null);
const need = (part: string) => {
  const d = useContext(DisclosureContext);
  if (!d) throw new Error(`<${part}> must be used inside <Collapsible> or <AccordionItem>`);
  return d;
};

/** Props: open|defaultOpen|onOpenChange, disabled, keepMounted (default true). */
export function Collapsible(props: any) {
  const c = useComponent("Collapsible", props, { keepMounted: true }, ["variant"]);
  const [open, setOpen] = useControllable<boolean>({
    value: () => read(props.open), defaultValue: !!read(props.defaultOpen), onChange: v => props.onOpenChange?.(v),
  });
  const id = useId("collapsible");
  const ctx: DisclosureCtx = {
    open, toggle: () => { if (!c.get("disabled")) setOpen(o => !o); }, disabled: () => !!c.get("disabled"),
    triggerId: id + "-trigger", contentId: id + "-content", c, keepMounted: () => !!c.get("keepMounted"),
  };
  return DisclosureContext.Provider({
    value: ctx,
    get children() {
      return h("div", {
        ...forwardProps(props, ["open", "defaultOpen", "onOpenChange", "disabled", "keepMounted", "variant"]),
        ...c.attrs("root", { state: () => (open() ? "open" : "closed"), disabled: ctx.disabled }),
      }, props.children);
    },
  } as any);
}

/** Trigger button (inside a heading when `level` is set, as Accordion requires). */
export function CollapsibleTrigger(props: any) { return disclosureTrigger(props, undefined); }
function disclosureTrigger(props: any, defaultLevel: number | undefined) {
  const d = need("CollapsibleTrigger");
  const level = read(props.level) ?? defaultLevel;
  const button = h("button", {
    ...forwardProps(props, ["level", "onClick", "onKeyDown", "onKeydown", "ref"]),
    ...d.c.attrs("trigger", { state: () => (d.open() ? "open" : "closed"), disabled: d.disabled }, props),
    ref: (el: HTMLElement) => {
      if (d.registerTrigger) onCleanup(d.registerTrigger(el, d.disabled));
      if (typeof props.ref === "function") props.ref(el); else if (props.ref) props.ref.current = el;
    },
    type: "button", id: d.triggerId, disabled: d.disabled,
    "aria-expanded": () => d.open(), "aria-controls": d.contentId,
    onClick: (e: any) => { props.onClick?.(e); if (!e.defaultPrevented) d.toggle(); },
    onKeydown: (e: KeyboardEvent) => {
      props.onKeyDown?.(e); props.onKeydown?.(e);
      if (!e.defaultPrevented && d.navigate?.(e.currentTarget as HTMLElement, e.key)) e.preventDefault();
    },
  }, props.children);
  return level ? h(`h${level}`, { ...d.c.attrs("header"), "data-slot": "header" }, button) : button;
}

/** Content region. Stays mounted (hidden) by default so find-in-page and SSR work. */
export function CollapsibleContent(props: any) {
  const d = need("CollapsibleContent");
  const keep = () => (props.keepMounted !== undefined ? !!read(props.keepMounted) : d.keepMounted());
  return () => (!keep() && !d.open() ? null : h("div", {
    ...forwardProps(props, ["keepMounted"]),
    ...d.c.attrs("content", { state: () => (d.open() ? "open" : "closed") }, props),
    id: d.contentId, role: "region", "aria-labelledby": d.triggerId, hidden: () => !d.open(),
  }, props.children));
}

// ------------------------------------------------------------- Accordion
interface AccordionCtx {
  isOpen: (v: string) => boolean; toggle: (v: string) => void; disabled: () => boolean;
  c: ReturnType<typeof useComponent>; triggers: Array<{ el: HTMLElement; disabled: () => boolean }>;
  orientation: () => "vertical" | "horizontal";
}
const AccordionContext = createContext<AccordionCtx | null>(null);

/**
 * Props: type "single"|"multiple", value|defaultValue|onValueChange (string | string[]),
 * collapsible (single only), disabled, orientation. Arrow/Home/End move between triggers.
 */
export function Accordion(props: any) {
  const c = useComponent("Accordion", props, { type: "single", collapsible: false, orientation: "vertical" }, ["variant", "size"]);
  const multiple = () => c.get("type") === "multiple";
  const norm = (v: any): string[] => (v == null ? [] : Array.isArray(v) ? v.map(String) : [String(v)]);
  const [value, setValue] = useControllable<string[]>({
    value: () => { const v = read(props.value); return v === undefined ? undefined : norm(v); },
    defaultValue: norm(read(props.defaultValue)),
    onChange: v => props.onValueChange?.(untrack(multiple) ? v : (v[0] ?? "")),
  });
  const triggers: AccordionCtx["triggers"] = [];
  const ctx: AccordionCtx = {
    c, triggers, orientation: () => c.get("orientation"), disabled: () => !!c.get("disabled"),
    isOpen: v => value().includes(v),
    toggle: v => {
      const cur = untrack(value);
      if (multiple()) setValue(cur.includes(v) ? cur.filter((x: string) => x !== v) : [...cur, v]);
      else if (cur.includes(v)) { if (c.get("collapsible")) setValue([]); }
      else setValue([v]);
    },
  };
  return AccordionContext.Provider({
    value: ctx,
    get children() {
      return h("div", {
        ...forwardProps(props, ["type", "value", "defaultValue", "onValueChange", "collapsible", "disabled", "orientation", "variant", "size"]),
        ...c.attrs("root", { orientation: ctx.orientation, disabled: ctx.disabled }),
      }, props.children);
    },
  } as any);
}

/** Props: value (required), disabled. Provides the disclosure context for its trigger/content. */
export function AccordionItem(props: any) {
  const a = useContext(AccordionContext);
  if (!a) throw new Error("<AccordionItem> must be used inside <Accordion>");
  const v = () => String(read(props.value));
  const id = useId("acc");
  const disabled = () => a.disabled() || !!read(props.disabled);
  const ctx: DisclosureCtx = {
    open: () => a.isOpen(v()), toggle: () => { if (!disabled()) a.toggle(v()); }, disabled,
    triggerId: id + "-trigger", contentId: id + "-content", c: a.c, keepMounted: () => a.c.get("keepMounted") !== false,
    registerTrigger(el, dis) {
      const entry = { el, disabled: dis };
      a.triggers.push(entry);
      return () => { a.triggers.splice(a.triggers.indexOf(entry), 1); };
    },
    navigate(from, key) {
      const list = a.triggers;
      const cur = list.findIndex(t => t.el === from);
      const next = nextIndex(key, cur, list.length, { orientation: a.orientation(), rtl: isRtl(), isDisabled: i => list[i].disabled() });
      if (next < 0) return false;
      list[next].el.focus();
      return true;
    },
  };
  return DisclosureContext.Provider({
    value: ctx,
    get children() {
      return h("div", {
        ...forwardProps(props, ["value", "disabled"]),
        ...a.c.attrs("item", { state: () => (ctx.open() ? "open" : "closed"), disabled }, props),
      }, props.children);
    },
  } as any);
}
/** Accordion trigger: wrapped in an <h3> by default (set `level` to change). */
export const AccordionTrigger = (props: any) => disclosureTrigger(props, 3);
export const AccordionContent = CollapsibleContent;
