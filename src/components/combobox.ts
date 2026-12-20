// Combobox (inline input, single or multiple with chips) and MultiSelect (dropdown trigger with a
// searchable checklist). Both share one options engine: filtering, groups, highlight, ARIA ids.
import {
  h, signal, createEffect, untrack, useComponent, useControllable, forwardProps, read, useId, assignRef, isBrowser, nextIndex,
} from "./core.js";
import { icons } from "./icons.js";
import { useLayer } from "./layer.js";

export interface ComboOption { value: string; label: string; disabled?: boolean; group?: string; keywords?: string; data?: any }
export interface OptionState { selected: boolean; highlighted: boolean; disabled: boolean }

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const defaultFilter = (o: ComboOption, q: string) => fold(`${o.label} ${o.keywords ?? ""}`).includes(fold(q));

interface EngineOpts {
  c: ReturnType<typeof useComponent>; props: any; multiple: boolean; uid: string;
  values: () => string[]; setValues: (v: string[]) => void; query: () => string;
}
function createEngine(o: EngineOpts) {
  const { c, props } = o;
  const labelCache = new Map<string, string>();
  const items = (): ComboOption[] => {
    const list: ComboOption[] = (read(props.items) || []).map((i: any) => (typeof i === "string" ? { value: i, label: i } : i));
    for (const i of list) labelCache.set(i.value, i.label);
    return list;
  };
  const labelOf = (v: string) => { items(); return labelCache.get(v) ?? v; };
  const filterFn = () => c.raw("filter");
  const visible = (): ComboOption[] => {
    const q = o.query().trim();
    const all = items();
    const f = filterFn();
    if (f === false || !q) return all;
    return all.filter(i => (typeof f === "function" ? f(i, q) : defaultFilter(i, q)));
  };
  const groups = () => {
    const out: Array<{ label?: string; items: ComboOption[] }> = [];
    for (const i of visible()) {
      const last = out[out.length - 1];
      if (last && last.label === i.group) last.items.push(i); else out.push({ label: i.group, items: [i] });
    }
    return out;
  };
  const highlight = signal<string | null>(null);
  const optionId = (v: string) => `${o.uid}-opt-${items().findIndex(i => i.value === v)}`;
  const enabled = () => visible().filter(i => !i.disabled);
  const move = (dir: 1 | -1 | "first" | "last", step = 1) => {
    const list = visible();
    if (!list.length) { highlight.set(null); return; }
    const cur = list.findIndex(i => i.value === untrack(highlight));
    const key = dir === "first" ? "Home" : dir === "last" ? "End" : dir > 0 ? "ArrowDown" : "ArrowUp";
    let next = nextIndex(key, cur, list.length, { orientation: "vertical", loop: true, isDisabled: i => !!list[i].disabled });
    for (let k = 1; k < step && next >= 0; k++) { const n2 = nextIndex(key, next, list.length, { orientation: "vertical", loop: false, isDisabled: i => !!list[i].disabled }); if (n2 < 0) break; next = n2; }
    if (next >= 0) highlight.set(list[next].value);
  };
  const isSelected = (v: string) => o.values().includes(v);
  const toggle = (item: ComboOption) => {
    if (item.disabled) return;
    const cur = untrack(o.values);
    if (o.multiple) {
      const limit = c.get("max");
      if (cur.includes(item.value)) o.setValues(cur.filter((x: string) => x !== item.value));
      else if (!limit || cur.length < limit) o.setValues([...cur, item.value]);
    } else o.setValues([item.value]);
  };
  // Keep the highlight valid as the list filters.
  createEffect(() => {
    const list = visible(); const hv = highlight();
    if (hv != null && list.some(i => i.value === hv && !i.disabled)) return;
    const auto = c.get("autoHighlight");
    const first = list.find(i => !i.disabled);
    untrack(() => highlight.set(auto !== false && first ? first.value : null));
  });
  return { items, labelOf, visible, groups, highlight, optionId, move, toggle, isSelected, enabled, listboxId: `${o.uid}-listbox` };
}
type Engine = ReturnType<typeof createEngine>;

function buildListbox(engine: Engine, c: ReturnType<typeof useComponent>, props: any, o: { multiple: boolean; loading: () => boolean; empty: () => any; onPick: (i: ComboOption) => void; label?: () => string | undefined }) {
  const optionNode = (item: ComboOption) => {
    const selected = () => engine.isSelected(item.value);
    const highlighted = () => engine.highlight() === item.value;
    const state = (): OptionState => ({ selected: selected(), highlighted: highlighted(), disabled: !!item.disabled });
    return h("div", {
      ...c.attrs("option", { selected, highlighted, disabled: () => !!item.disabled }),
      id: engine.optionId(item.value), role: "option", "aria-selected": () => String(selected()), "aria-disabled": item.disabled ? "true" : undefined,
      "data-value": item.value,
      onMousedown: (e: Event) => e.preventDefault(),
      onPointermove: () => { if (!item.disabled && engine.highlight() !== item.value) engine.highlight.set(item.value); },
      onClick: () => o.onPick(item),
    }, () => (props.renderOption ? props.renderOption(item, state())
      : [h("span", { "data-slot": "option-label" }, item.label), o.multiple ? h("span", { "data-slot": "option-check", "aria-hidden": "true" }, () => (selected() ? (props.icons?.check ?? icons.check)() : null)) : null]));
  };
  const list: HTMLElement = h("div", {
    ...c.attrs("listbox", { multiple: () => o.multiple }), id: engine.listboxId, role: "listbox", "aria-multiselectable": o.multiple ? "true" : undefined,
    "aria-label": () => o.label?.() ?? props["aria-label"], tabindex: "-1",
    onMousedown: (e: Event) => e.preventDefault(),
  }, () => {
    const groups = engine.groups();
    if (!groups.length) return o.loading() ? h("div", { ...c.attrs("loading"), role: "status" }, props.loadingMessage ?? "Loading…") : h("div", { ...c.attrs("empty"), role: "status" }, o.empty());
    return groups.map((g, gi) => g.label
      ? h("div", { ...c.attrs("group"), role: "group", "aria-labelledby": `${engine.listboxId}-g${gi}` }, [h("div", { ...c.attrs("group-label"), id: `${engine.listboxId}-g${gi}`, role: "presentation" }, g.label), ...g.items.map(optionNode)])
      : g.items.map(optionNode));
  });
  if (isBrowser()) createEffect(() => {
    const hv = engine.highlight();
    if (hv == null) return;
    queueMicrotask(() => {
      const el = Array.from(list.querySelectorAll<HTMLElement>('[role="option"]')).find(o => o.getAttribute("data-value") === hv);
      el?.scrollIntoView?.({ block: "nearest" });
    });
  });
  return list;
}

const toArray = (v: any): string[] => (v == null || v === "" ? [] : Array.isArray(v) ? v.map(String) : [String(v)]);

// ------------------------------------------------------------------- Combobox
/**
 * Props: items ([{value,label,disabled,group,keywords}] | string[]), value|defaultValue|onValueChange (string|null, or string[] when
 * multiple), multiple, inputValue|defaultInputValue|onInputValueChange(text, reason), open|defaultOpen|onOpenChange, filter (false = you
 * filter, e.g. server-side | fn(item, query)), allowCustomValue, loading, emptyMessage, clearable, placeholder, name, disabled, readOnly,
 * required, invalid, openOnFocus (true), autoHighlight (true), max (multiple), renderOption(item, state).
 * Slots: root control chip chip-remove input clear trigger content listbox option group group-label empty loading.
 */
export function Combobox(props: any) {
  const c = useComponent("Combobox", props, { openOnFocus: true, autoHighlight: true, placement: "bottom-start", emptyMessage: "No results" }, ["variant", "size"]);
  const multiple = !!untrack(() => read(props.multiple));
  const uid = useId("combobox");
  const [vals, setValsRaw] = useControllable<string[]>({
    value: () => { const v = read(props.value); return v === undefined ? undefined : toArray(v); },
    defaultValue: toArray(read(props.defaultValue)),
    onChange: v => props.onValueChange?.(multiple ? v : (v[0] ?? null)),
  });
  const setVals = (v: string[]) => setValsRaw(v);
  const typed = signal(false);
  const [text, setTextRaw] = useControllable<string>({
    value: () => read(props.inputValue), defaultValue: read(props.defaultInputValue) ?? "", onChange: (t) => props.onInputValueChange?.(t, "input"),
  });
  const [open, setOpen] = useControllable<boolean>({
    value: () => read(props.open), defaultValue: !!read(props.defaultOpen), onChange: v => props.onOpenChange?.(v),
  });
  const engine = createEngine({ c, props, multiple, uid, values: vals, setValues: setVals, query: () => (typed() ? text() : "") });
  const disabled = () => !!c.get("disabled"), readOnly = () => !!c.get("readOnly");
  let rootEl: HTMLElement | null = null, inputEl: HTMLInputElement | null = null, contentEl: HTMLElement | null = null;

  const selectedLabel = () => (!multiple && vals()[0] != null ? engine.labelOf(vals()[0]) : "");
  // Show the selected label when not typing (single mode).
  createEffect(() => { if (!multiple && !typed()) { const l = selectedLabel(); if (untrack(text) !== l) setTextRaw(l); } });

  const openList = () => { if (!disabled() && !readOnly()) setOpen(true); };
  const closeList = (restore = true) => {
    setOpen(false); typed.set(false);
    if (restore && !multiple) setTextRaw(selectedLabel());
  };
  const pick = (item: ComboOption) => {
    if (item.disabled) return;
    engine.toggle(item);
    typed.set(false);
    if (multiple) { setTextRaw(""); inputEl?.focus(); }
    else { setTextRaw(item.label); closeList(false); inputEl?.focus(); }
  };
  const addCustom = () => {
    const t = untrack(text).trim();
    if (!t || !c.get("allowCustomValue")) return false;
    const found = engine.items().find(i => fold(i.label) === fold(t));
    if (found) { pick(found); return true; }
    if (multiple) { if (!untrack(vals).includes(t)) setVals([...untrack(vals), t]); setTextRaw(""); }
    else { setVals([t]); closeList(false); }
    typed.set(false);
    return true;
  };

  useLayer({
    open: () => open() && !disabled(), close: () => closeList(), anchor: () => rootEl, ui: c.ui, placement: () => c.get("placement"), sameWidth: true,
    inside: () => [rootEl], closeOnEscape: false,
    build: () => (contentEl = h("div", { ...c.attrs("content", { state: () => "open" }) },
      buildListbox(engine, c, props, { multiple, loading: () => !!c.get("loading"), empty: () => c.get("emptyMessage"), onPick: pick, label: () => props["aria-label"] }))),
  });

  const onKey = (e: KeyboardEvent) => {
    if (disabled() || readOnly()) return;
    switch (e.key) {
      case "ArrowDown": e.preventDefault();
        if (!untrack(open)) { openList(); if (!untrack(engine.highlight)) engine.move("first"); } else engine.move(1);
        return;
      case "ArrowUp": e.preventDefault();
        if (!untrack(open)) { openList(); engine.move("last"); } else engine.move(-1);
        return;
      case "PageDown": if (untrack(open)) { e.preventDefault(); engine.move(1, 10); } return;
      case "PageUp": if (untrack(open)) { e.preventDefault(); engine.move(-1, 10); } return;
      case "Home": case "End": if (untrack(open) && e.ctrlKey) { e.preventDefault(); engine.move(e.key === "Home" ? "first" : "last"); } return;
      case "Enter": {
        if (untrack(open)) {
          const item = engine.visible().find(i => i.value === untrack(engine.highlight));
          if (item && !item.disabled) { e.preventDefault(); pick(item); return; }
        }
        if (addCustom()) e.preventDefault();
        return;
      }
      case "Escape":
        if (untrack(open)) { e.preventDefault(); e.stopPropagation(); closeList(); }
        else if (untrack(text)) { e.preventDefault(); setTextRaw(""); typed.set(false); if (!multiple && c.get("clearable")) setVals([]); }
        return;
      case "Tab": if (untrack(open)) { if (c.get("allowCustomValue")) addCustom(); closeList(); } return;
      case "Backspace": if (multiple && !untrack(text) && untrack(vals).length) { setVals(untrack(vals).slice(0, -1)); } return;
    }
  };
  const onInput = (e: any) => {
    typed.set(true); setTextRaw(e.target.value);
    if (!untrack(open)) openList();
    if (!multiple && !e.target.value && c.get("clearable") && untrack(vals).length) setVals([]);
  };
  const onFocusOut = (e: FocusEvent) => {
    const next = e.relatedTarget as Node | null;
    if (next && (rootEl?.contains(next) || contentEl?.contains(next))) return;
    if (untrack(open)) { if (c.get("allowCustomValue")) addCustom(); closeList(); }
    else if (!multiple) { typed.set(false); setTextRaw(selectedLabel()); }
  };

  const chips = () => vals().map(v => h("span", { ...c.attrs("chip", { disabled }), "data-value": v }, [
    h("span", { "data-slot": "chip-label" }, engine.labelOf(v)),
    h("button", {
      ...c.attrs("chip-remove"), type: "button", tabindex: "-1", disabled, "aria-label": `${props.removeLabel ?? "Remove"} ${engine.labelOf(v)}`,
      onMousedown: (e: Event) => e.preventDefault(), onClick: () => { setVals(untrack(vals).filter((x: string) => x !== v)); inputEl?.focus(); },
    }, (props.icons?.x ?? icons.x)()),
  ]));
  const hasValue = () => vals().length > 0 || !!text();

  return h("div", {
    ...forwardProps(props, ["items", "value", "defaultValue", "onValueChange", "multiple", "inputValue", "defaultInputValue", "onInputValueChange", "open", "defaultOpen", "onOpenChange", "filter",
      "allowCustomValue", "loading", "emptyMessage", "loadingMessage", "clearable", "placeholder", "name", "disabled", "readOnly", "required", "invalid", "openOnFocus", "autoHighlight", "max",
      "renderOption", "icons", "removeLabel", "variant", "size", "ref", "id", "aria-label", "placement"]),
    ...c.attrs("root", { disabled, invalid: () => !!c.get("invalid"), state: () => (open() ? "open" : "closed"), multiple: () => multiple, empty: () => !hasValue() }),
    ref: (el: HTMLElement) => { rootEl = el; assignRef(props.ref, el); },
    onFocusout: onFocusOut,
  }, [
    h("div", { ...c.attrs("control"), onMousedown: (e: any) => { if (e.target !== inputEl && !e.target.closest?.("button")) { e.preventDefault(); inputEl?.focus(); } } }, [
      ...(multiple ? [() => chips()] : []),
      h("input", {
        ...c.attrs("input", { disabled, invalid: () => !!c.get("invalid") }), type: "text", id: () => read(props.id), ref: (el: any) => { inputEl = el; },
        value: text, placeholder: () => (multiple && vals().length ? undefined : c.get("placeholder") || undefined),
        disabled, readonly: readOnly, required: () => !!c.get("required") && !vals().length, autocomplete: "off", autocapitalize: "none", spellcheck: "false",
        role: "combobox", "aria-expanded": () => open(), "aria-controls": () => (open() ? engine.listboxId : undefined), "aria-haspopup": "listbox", "aria-autocomplete": "list",
        "aria-activedescendant": () => (open() && engine.highlight() ? engine.optionId(engine.highlight()!) : undefined),
        "aria-invalid": () => (c.get("invalid") ? "true" : undefined), "aria-label": () => props["aria-label"], "aria-busy": () => (c.get("loading") ? "true" : undefined),
        onInput, onKeydown: onKey, onFocus: () => { if (c.get("openOnFocus") !== false && !untrack(open)) openList(); },
        onClick: () => { if (!untrack(open)) openList(); },
      }),
      () => (c.get("clearable") && hasValue() && !disabled() && !readOnly()
        ? h("button", { ...c.attrs("clear"), type: "button", tabindex: "-1", "aria-label": props.clearLabel ?? "Clear", onMousedown: (e: Event) => e.preventDefault(),
          onClick: () => { setVals([]); setTextRaw(""); typed.set(false); inputEl?.focus(); } }, (props.icons?.x ?? icons.x)())
        : null),
      h("button", {
        ...c.attrs("trigger", { state: () => (open() ? "open" : "closed") }), type: "button", tabindex: "-1", disabled, "aria-label": props.toggleLabel ?? "Toggle options", "aria-hidden": "true",
        onMousedown: (e: Event) => e.preventDefault(), onClick: () => { if (untrack(open)) closeList(); else { openList(); inputEl?.focus(); } },
      }, (props.icons?.chevronsUpDown ?? icons.chevronsUpDown)()),
    ]),
    read(props.name) !== undefined
      ? () => (multiple ? vals().map(v => h("input", { type: "hidden", name: read(props.name), value: v })) : h("input", { type: "hidden", name: read(props.name), value: vals()[0] ?? "" }))
      : null,
  ]);
}

// ----------------------------------------------------------------- MultiSelect
/**
 * Dropdown multi-select: a trigger showing chips / a count, and a popup with a search box and checklist.
 * Props: items, value|defaultValue|onValueChange (string[]), open..., filter, searchable (true), placeholder, searchPlaceholder,
 * maxChips (3; extra shown as "+N"), selectAll (adds Select all / Clear actions), max, clearable, name, disabled, invalid, emptyMessage.
 * Slots: root trigger chips chip chip-remove placeholder clear content search listbox option actions action group group-label empty.
 */
export function MultiSelect(props: any) {
  const c = useComponent("MultiSelect", props, { searchable: true, maxChips: 3, autoHighlight: true, placement: "bottom-start", emptyMessage: "No results" }, ["variant", "size"]);
  const uid = useId("multiselect");
  const [vals, setVals] = useControllable<string[]>({
    value: () => { const v = read(props.value); return v === undefined ? undefined : toArray(v); },
    defaultValue: toArray(read(props.defaultValue)), onChange: v => props.onValueChange?.(v),
  });
  const [open, setOpen] = useControllable<boolean>({
    value: () => read(props.open), defaultValue: !!read(props.defaultOpen), onChange: v => props.onOpenChange?.(v),
  });
  const query = signal("");
  const engine = createEngine({ c, props, multiple: true, uid, values: vals, setValues: v => setVals(v), query: () => query() });
  const disabled = () => !!c.get("disabled");
  let rootEl: HTMLElement | null = null, triggerEl: HTMLElement | null = null, searchEl: HTMLInputElement | null = null;

  const close = () => { setOpen(false); query.set(""); };
  const onListKey = (e: KeyboardEvent) => {
    switch (e.key) {
      case "ArrowDown": e.preventDefault(); engine.move(1); return;
      case "ArrowUp": e.preventDefault(); engine.move(-1); return;
      case "Home": if (!c.get("searchable") || e.ctrlKey) { e.preventDefault(); engine.move("first"); } return;
      case "End": if (!c.get("searchable") || e.ctrlKey) { e.preventDefault(); engine.move("last"); } return;
      case "PageDown": e.preventDefault(); engine.move(1, 10); return;
      case "PageUp": e.preventDefault(); engine.move(-1, 10); return;
      case "Enter": case " ": {
        if (e.key === " " && c.get("searchable") && untrack(query)) return; // space is part of the search text
        const item = engine.visible().find(i => i.value === untrack(engine.highlight));
        if (item) { e.preventDefault(); engine.toggle(item); }
        return;
      }
      case "Tab": close(); return;
    }
  };
  const selectAll = () => {
    const ids = engine.visible().filter(i => !i.disabled).map(i => i.value);
    const limit = c.get("max");
    setVals(Array.from(new Set([...untrack(vals), ...ids])).slice(0, limit || undefined));
  };

  useLayer({
    open: () => open() && !disabled(), close, anchor: () => triggerEl, ui: c.ui, placement: () => c.get("placement"), sameWidth: true,
    inside: () => [rootEl], returnFocus: () => triggerEl,
    initialFocus: node => (node.querySelector("input[data-slot=search]") ?? node.querySelector("[role=listbox]")) as HTMLElement | null,
    build: () => {
      const list = buildListbox(engine, c, props, {
        multiple: true, loading: () => !!c.get("loading"), empty: () => c.get("emptyMessage"), onPick: i => engine.toggle(i), label: () => props["aria-label"],
      });
      const wrap: HTMLElement = h("div", { ...c.attrs("content", { state: () => "open" }), onKeydown: (e: KeyboardEvent) => { if (!c.get("searchable") || (e.target as HTMLElement) !== searchEl) onListKey(e); } }, [
        c.get("searchable") ? h("div", c.attrs("search-wrapper"), [
          (props.icons?.search ?? icons.search)(),
          h("input", {
            ...c.attrs("search"), "data-slot": "search", type: "text", ref: (el: any) => { searchEl = el; }, value: query, role: "combobox", autocomplete: "off", spellcheck: "false",
            placeholder: () => props.searchPlaceholder ?? "Search…", "aria-label": () => props.searchLabel ?? "Search options", "aria-expanded": "true", "aria-controls": engine.listboxId, "aria-autocomplete": "list",
            "aria-activedescendant": () => (engine.highlight() ? engine.optionId(engine.highlight()!) : undefined),
            onInput: (e: any) => query.set(e.target.value), onKeydown: onListKey,
          }),
        ]) : null,
        c.get("selectAll") ? h("div", c.attrs("actions"), [
          h("button", { ...c.attrs("action"), type: "button", onMousedown: (e: Event) => e.preventDefault(), onClick: selectAll }, props.selectAllLabel ?? "Select all"),
          h("button", { ...c.attrs("action"), type: "button", onMousedown: (e: Event) => e.preventDefault(), onClick: () => setVals([]) }, props.clearAllLabel ?? "Clear"),
        ]) : null,
        list,
      ]);
      return wrap;
    },
  });

  const summary = () => {
    const v = vals();
    if (!v.length) return h("span", { ...c.attrs("placeholder") }, c.get("placeholder") ?? "Select…");
    const max = Number(c.get("maxChips"));
    const shown = max > 0 ? v.slice(0, max) : v;
    return h("span", c.attrs("chips"), [
      ...shown.map(val => h("span", { ...c.attrs("chip"), "data-value": val }, [
        h("span", { "data-slot": "chip-label" }, engine.labelOf(val)),
        h("span", {
          ...c.attrs("chip-remove"), role: "button", tabindex: "-1", "aria-label": `${props.removeLabel ?? "Remove"} ${engine.labelOf(val)}`,
          onMousedown: (e: Event) => { e.preventDefault(); e.stopPropagation(); },
          onClick: (e: Event) => { e.stopPropagation(); if (!disabled()) setVals(untrack(vals).filter((x: string) => x !== val)); },
        }, (props.icons?.x ?? icons.x)()),
      ])),
      v.length > shown.length ? h("span", { ...c.attrs("chip"), "data-more": "" }, `+${v.length - shown.length}`) : null,
    ]);
  };

  return h("div", {
    ...forwardProps(props, ["items", "value", "defaultValue", "onValueChange", "open", "defaultOpen", "onOpenChange", "filter", "searchable", "placeholder", "searchPlaceholder", "searchLabel",
      "maxChips", "selectAll", "selectAllLabel", "clearAllLabel", "max", "clearable", "name", "disabled", "invalid", "required", "emptyMessage", "loading", "loadingMessage", "renderOption", "icons", "removeLabel",
      "variant", "size", "ref", "id", "aria-label", "placement", "autoHighlight", "clearLabel"]),
    ...c.attrs("root", { disabled, invalid: () => !!c.get("invalid"), state: () => (open() ? "open" : "closed"), empty: () => !vals().length }),
    ref: (el: HTMLElement) => { rootEl = el; assignRef(props.ref, el); },
  }, [
    h("button", {
      ...c.attrs("trigger", { state: () => (open() ? "open" : "closed"), disabled, placeholder: () => !vals().length }), type: "button", disabled, id: () => read(props.id),
      ref: (el: HTMLElement) => { triggerEl = el; }, role: "combobox", "aria-haspopup": "listbox", "aria-expanded": () => open(), "aria-controls": () => (open() ? engine.listboxId : undefined),
      "aria-label": () => props["aria-label"], "aria-invalid": () => (c.get("invalid") ? "true" : undefined), "aria-required": () => (c.get("required") ? "true" : undefined),
      onClick: () => { if (!disabled()) { if (untrack(open)) close(); else setOpen(true); } },
      onKeydown: (e: KeyboardEvent) => {
        if (disabled()) return;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOpen(true); }
        else if (e.key === "Backspace" && untrack(vals).length && c.get("clearable") !== false && !untrack(open)) setVals(untrack(vals).slice(0, -1));
      },
    }, [() => summary(), h("span", { "data-slot": "chevron", "aria-hidden": "true" }, (props.icons?.chevronsUpDown ?? icons.chevronsUpDown)())]),
    () => (c.get("clearable") && vals().length && !disabled()
      ? h("button", { ...c.attrs("clear"), type: "button", "aria-label": props.clearLabel ?? "Clear selection", onClick: () => setVals([]) }, (props.icons?.x ?? icons.x)())
      : null),
    read(props.name) !== undefined ? () => vals().map(v => h("input", { type: "hidden", name: read(props.name), value: v })) : null,
  ]);
}
