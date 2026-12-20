// Tabs — headless, compound (Tabs/TabsList/Tab/TabsPanel) plus an `items` shortcut.
import {
  h, signal, onCleanup, untrack, createContext, useContext, useComponent, useControllable,
  forwardProps, read, useId, nextIndex, isRtl,
} from "./core.js";

interface TabEntry { value: string; el: HTMLElement | null; disabled: () => boolean }
interface TabsCtx {
  value: () => string | undefined; select: (v: string) => void; c: ReturnType<typeof useComponent>; uid: string;
  orientation: () => "horizontal" | "vertical"; manual: () => boolean;
  register: (e: TabEntry) => () => void; entries: () => TabEntry[];
}
const TabsContext = createContext<TabsCtx | null>(null);
const slug = (v: string) => v.replace(/[^a-zA-Z0-9_-]/g, "_");
const tabId = (t: TabsCtx, v: string) => `${t.uid}-tab-${slug(v)}`;
const panelId = (t: TabsCtx, v: string) => `${t.uid}-panel-${slug(v)}`;

/**
 * Compound:  <Tabs defaultValue="a"><TabsList><Tab value="a">A</Tab></TabsList><TabsPanel value="a">…</TabsPanel></Tabs>
 * Shortcut:  <Tabs items={[{ id: "a", label: "A", panel: <A/> }]} />
 * Props: value|defaultValue|onValueChange (alias onChange), orientation, activationMode "auto"|"manual", loop.
 */
export function Tabs(props: any) {
  if (props.items) return itemsTabs(props);
  return tabsRoot(props, () => props.children);
}

function tabsRoot(props: any, children: () => any) {
  const legacy = Object.create(props, {
    classes: { get: () => ({ list: props.listClass, tab: props.tabClass, panel: props.panelClass, ...(props.classes || {}) }) },
  });
  const c = useComponent("Tabs", legacy, { orientation: "horizontal", activationMode: "auto", loop: true }, ["variant", "size"]);
  const first = props.items?.find((i: any) => !i.disabled)?.id;
  const [value, setValue] = useControllable<string | undefined>({
    value: () => read(props.value), defaultValue: read(props.defaultValue) ?? first,
    onChange: v => { props.onValueChange?.(v as string); props.onChange?.(v as string); },
  });
  const list: TabEntry[] = [];
  const version = signal(0);
  const ctx: TabsCtx = {
    value, c, uid: useId("tabs"), select: v => setValue(v),
    orientation: () => c.get("orientation"), manual: () => c.get("activationMode") === "manual",
    register(e) { list.push(e); version.set(version.peek() + 1); return () => { list.splice(list.indexOf(e), 1); version.set(version.peek() + 1); }; },
    entries: () => { version(); return list; },
  };
  return TabsContext.Provider({
    value: ctx,
    get children() {
      return h("div", {
        ...forwardProps(legacy, ["value", "defaultValue", "onValueChange", "onChange", "orientation", "activationMode", "loop", "variant", "size", "items", "listClass", "tabClass", "panelClass"]),
        ...c.attrs("root", { orientation: ctx.orientation }),
      }, children());
    },
  } as any);
}

function itemsTabs(props: any) {
  return tabsRoot(props, () => {
    const items: any[] = props.items;
    return [
      h(TabsList, null, items.map(i => h(Tab, { value: i.id, disabled: i.disabled }, i.label))),
      ...items.map(i => h(TabsPanel, { value: i.id }, untrack(() => i.panel))),
    ];
  });
}

export function TabsList(props: any) {
  const t = useContext(TabsContext);
  if (!t) throw new Error("<TabsList> must be used inside <Tabs>");
  return h("div", {
    ...forwardProps(props), ...t.c.attrs("list", { orientation: t.orientation }, props),
    role: "tablist", "aria-orientation": t.orientation,
  }, props.children);
}

/** Props: value (required), disabled. */
export function Tab(props: any) {
  const t = useContext(TabsContext);
  if (!t) throw new Error("<Tab> must be used inside <Tabs>");
  const v = () => String(read(props.value));
  const disabled = () => !!read(props.disabled);
  const entry: TabEntry = { value: untrack(v), el: null, disabled };
  onCleanup(t.register(entry));
  const selected = () => t.value() === v();
  const tabbable = () => {
    if (disabled()) return false;
    const entries = t.entries();
    if (t.value() !== undefined && entries.some(e => e.value === t.value() && !e.disabled())) return selected();
    return entries.find(e => !e.disabled()) === entry;
  };
  return h("button", {
    ...forwardProps(props, ["value", "disabled", "onClick", "onKeyDown", "onKeydown", "ref"]),
    ...t.c.attrs("tab", { state: () => (selected() ? "active" : "inactive"), disabled, selected }, props),
    ref: (el: HTMLElement) => { entry.el = el; if (typeof props.ref === "function") props.ref(el); else if (props.ref) props.ref.current = el; },
    type: "button", role: "tab", id: tabId(t, untrack(v)), "data-tab": () => v(), disabled,
    "aria-selected": () => String(selected()), "aria-controls": panelId(t, untrack(v)),
    tabindex: () => (tabbable() ? "0" : "-1"),
    onClick: (e: any) => { props.onClick?.(e); if (!e.defaultPrevented && !disabled()) t.select(v()); },
    onKeydown: (e: KeyboardEvent) => {
      props.onKeyDown?.(e); props.onKeydown?.(e);
      if (e.defaultPrevented) return;
      const entries = t.entries();
      const next = nextIndex(e.key, entries.indexOf(entry), entries.length, {
        orientation: t.orientation(), loop: t.c.get("loop") !== false, rtl: isRtl(), isDisabled: i => entries[i].disabled(),
      });
      if (next < 0) return;
      e.preventDefault();
      entries[next].el?.focus();
      if (!t.manual()) t.select(entries[next].value);
    },
  }, props.children);
}

/** Props: value (required), keepMounted (default true; false unmounts inactive panels). */
export function TabsPanel(props: any) {
  const t = useContext(TabsContext);
  if (!t) throw new Error("<TabsPanel> must be used inside <Tabs>");
  const v = () => String(read(props.value));
  const active = () => t.value() === v();
  const keep = () => (props.keepMounted !== undefined ? !!read(props.keepMounted) : t.c.get("keepMounted") !== false);
  return () => (!keep() && !active() ? null : h("div", {
    ...forwardProps(props, ["value", "keepMounted"]),
    ...t.c.attrs("panel", { state: () => (active() ? "active" : "inactive") }, props),
    role: "tabpanel", id: panelId(t, untrack(v)), "aria-labelledby": tabId(t, untrack(v)),
    tabindex: "0", hidden: () => !active(),
  }, props.children));
}
