// Checkbox, Switch, RadioGroup/Radio, TextField (+Label/Input/Textarea/...) — headless.
import {
  h, signal, createEffect, onCleanup, untrack, createContext, useContext, useComponent, useControllable,
  forwardProps, read, isBrowser, useId, nextIndex, isRtl, cx,
} from "./core.js";
import type { JSXValue, VayuComponentBaseProps } from "../core/jsx-types.js";

// ---------------------------------------------------------------- toggles
function toggleControl(name: "Checkbox" | "ToggleSwitch", props: any) {
  const isCheckbox = name === "Checkbox";
  const c = useComponent(name, props, { value: "on" }, ["variant", "size"]);
  const [checked, setChecked] = useControllable<boolean | "indeterminate">({
    value: () => read(props.checked), defaultValue: read(props.defaultChecked) ?? false, onChange: v => props.onCheckedChange?.(v),
  });
  const on = () => checked() === true;
  const mixed = () => checked() === "indeterminate";
  const disabled = () => !!c.get("disabled");
  const state = () => (mixed() ? "indeterminate" : on() ? "checked" : "unchecked");
  const toggle = () => { if (!disabled() && !c.get("readOnly")) setChecked(mixed() ? true : !on()); };
  const button = h("button", {
    ...forwardProps(props, ["checked", "defaultChecked", "onCheckedChange", "disabled", "readOnly", "required", "name", "value", "variant", "size", "onClick", "onKeyDown", "onKeydown"]),
    ...c.attrs("root", { state, disabled, required: () => !!c.get("required") }),
    type: "button", role: isCheckbox ? "checkbox" : "switch",
    "aria-checked": () => (mixed() ? "mixed" : String(on())),
    "aria-required": () => (c.get("required") ? "true" : undefined),
    "aria-disabled": () => (disabled() ? "true" : undefined),
    onClick: (e: any) => { props.onClick?.(e); if (!e.defaultPrevented) toggle(); },
    // WAI-ARIA: Enter must not toggle a checkbox (Space does, via click).
    onKeydown: (e: KeyboardEvent) => { props.onKeyDown?.(e); props.onKeydown?.(e); if (isCheckbox && e.key === "Enter") e.preventDefault(); },
  }, [
    h("span", { ...c.attrs(isCheckbox ? "indicator" : "thumb", { state }), hidden: () => (isCheckbox ? state() === "unchecked" : false) },
      isCheckbox ? props.children : undefined),
    !isCheckbox ? props.children : null,
  ]);
  const nodes: any[] = [button];
  // Native input so the control participates in <form> submission.
  if (props.name !== undefined) {
    nodes.push(h("input", {
      type: "checkbox", tabindex: "-1", "aria-hidden": "true",
      name: () => read(props.name), value: () => c.get("value"),
      checked: on, disabled, required: () => !!c.get("required"),
      style: "position:absolute;opacity:0;pointer-events:none;width:0;height:0;margin:0",
      onChange: () => {},
      "data-slot": "input",
    }));
  }
  return nodes;
}
/** Checkbox with indeterminate state. Props: checked|defaultChecked|onCheckedChange, disabled, required, name, value. */
export const Checkbox = (props: any) => toggleControl("Checkbox", props);
/** Toggle switch (role=switch). Same props as Checkbox minus indeterminate. Named ToggleSwitch because `Switch` is the control-flow component. */
export const ToggleSwitch = (props: any) => toggleControl("ToggleSwitch", props);

// ------------------------------------------------------------ RadioGroup
interface RadioEntry { value: string; el: HTMLElement | null; disabled: () => boolean }
interface RadioCtx {
  value: () => string | undefined; select: (v: string) => void; disabled: () => boolean;
  register: (e: RadioEntry) => () => void; entries: () => RadioEntry[]; c: ReturnType<typeof useComponent>;
  orientation: () => "horizontal" | "vertical"; name: () => string | undefined;
}
const RadioContext = createContext<RadioCtx | null>(null);

/** Props: value|defaultValue|onValueChange, name, disabled, required, orientation, loop. */
export function RadioGroup(props: any) {
  const c = useComponent("RadioGroup", props, { orientation: "vertical", loop: true }, ["variant", "size"]);
  const [value, setValue] = useControllable<string | undefined>({
    value: () => read(props.value), defaultValue: read(props.defaultValue), onChange: v => props.onValueChange?.(v as string),
  });
  const list: RadioEntry[] = [];
  const version = signal(0);
  const ctx: RadioCtx = {
    value, select: v => setValue(v), c,
    disabled: () => !!c.get("disabled"),
    orientation: () => c.get("orientation"),
    name: () => read(props.name),
    register(e) { list.push(e); version.set(version.peek() + 1); return () => { list.splice(list.indexOf(e), 1); version.set(version.peek() + 1); }; },
    entries: () => { version(); return list; },
  };
  return RadioContext.Provider({
    value: ctx,
    get children() {
      return h("div", {
        ...forwardProps(props, ["value", "defaultValue", "onValueChange", "name", "disabled", "required", "orientation", "loop", "variant", "size"]),
        ...c.attrs("root", { disabled: ctx.disabled, orientation: ctx.orientation }),
        role: "radiogroup", "aria-orientation": ctx.orientation,
        "aria-required": () => (c.get("required") ? "true" : undefined),
        "aria-disabled": () => (ctx.disabled() ? "true" : undefined),
      }, [props.children, read(props.name) !== undefined ? h("input", { type: "hidden", name: ctx.name, value: () => value() ?? "" }) : null]);
    },
  } as any);
}

/** Props: value (required), disabled. Children render inside an indicator shown when selected. */
export function Radio(props: any) {
  const g = useContext(RadioContext);
  if (!g) throw new Error("<Radio> must be used inside <RadioGroup>");
  const v = () => String(read(props.value));
  const disabled = () => g.disabled() || !!read(props.disabled);
  const checked = () => g.value() === v();
  const entry: RadioEntry = { value: untrack(v), el: null, disabled };
  onCleanup(g.register(entry));
  const tabbable = () => {
    if (disabled()) return false;
    if (g.value() !== undefined && g.entries().some(e => e.value === g.value())) return checked();
    return g.entries().find(e => !e.disabled()) === entry;
  };
  const move = (e: KeyboardEvent) => {
    const entries = g.entries();
    const cur = entries.indexOf(entry);
    const next = nextIndex(e.key, cur, entries.length, {
      orientation: g.c.get("loop") === false ? g.orientation() : "both",
      loop: g.c.get("loop") !== false, rtl: isRtl(), isDisabled: i => entries[i].disabled(),
    });
    if (next < 0) return;
    e.preventDefault();
    g.select(entries[next].value);
    entries[next].el?.focus();
  };
  return h("button", {
    ...forwardProps(props, ["value", "disabled", "onClick", "onKeyDown", "onKeydown", "ref"]),
    ...g.c.attrs("item", { state: () => (checked() ? "checked" : "unchecked"), disabled }, props),
    ref: (el: HTMLElement) => { entry.el = el; if (typeof props.ref === "function") props.ref(el); else if (props.ref) props.ref.current = el; },
    type: "button", role: "radio", disabled,
    "aria-checked": () => String(checked()),
    tabindex: () => (tabbable() ? "0" : "-1"),
    onClick: (e: any) => { props.onClick?.(e); if (!e.defaultPrevented && !disabled()) g.select(v()); },
    onKeydown: (e: KeyboardEvent) => { props.onKeyDown?.(e); props.onKeydown?.(e); if (!e.defaultPrevented) move(e); },
  }, h("span", { ...g.c.attrs("indicator", { state: () => (checked() ? "checked" : "unchecked") }), hidden: () => !checked() }, props.children));
}

// ------------------------------------------------------------- TextField
interface FieldCtx {
  id: string; labelId: string; descId: string; errorId: string;
  invalid: () => boolean; disabled: () => boolean; required: () => boolean; readOnly: () => boolean;
  hasDescription: ReturnType<typeof signal<boolean>>; c: ReturnType<typeof useComponent>;
  value: () => string; setValue: (v: string) => void; name: () => string | undefined;
}
const FieldContext = createContext<FieldCtx | null>(null);
const field = (part: string) => {
  const f = useContext(FieldContext);
  if (!f) throw new Error(`<${part}> must be used inside <TextField>`);
  return f;
};

/**
 * Form field wiring: label/description/error ids + aria-describedby/invalid.
 *   <TextField value={v()} onValueChange={setV} invalid={!!err()} required>
 *     <FieldLabel>Name</FieldLabel><FieldInput /><FieldDescription>Shown…</FieldDescription><FieldErrorMessage>{err()}</FieldErrorMessage>
 *   </TextField>
 */
export interface TextFieldProps extends VayuComponentBaseProps {
  value?: JSXValue<string | undefined>;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  invalid?: JSXValue<boolean | undefined>;
  required?: boolean;
  readOnly?: boolean;
  name?: string;
}
export function TextField(props: TextFieldProps) {
  const c = useComponent("TextField", props, {}, ["variant", "size"]);
  const base = read(props.id) ?? useId("field");
  const [value, setValue] = useControllable<string>({
    value: () => read(props.value), defaultValue: read(props.defaultValue) ?? "", onChange: v => props.onValueChange?.(v),
  });
  const f: FieldCtx = {
    id: base, labelId: base + "-label", descId: base + "-desc", errorId: base + "-error",
    invalid: () => !!c.get("invalid"), disabled: () => !!c.get("disabled"),
    required: () => !!c.get("required"), readOnly: () => !!c.get("readOnly"),
    hasDescription: signal(false), c, value, setValue: v => setValue(v), name: () => read(props.name),
  };
  return FieldContext.Provider({
    value: f,
    get children() {
      return h("div", {
        ...forwardProps(props, ["id", "value", "defaultValue", "onValueChange", "invalid", "disabled", "required", "readOnly", "name", "variant", "size"]),
        ...c.attrs("root", { invalid: f.invalid, disabled: f.disabled, required: f.required }),
      }, props.children);
    },
  } as any);
}

export function FieldLabel(props: any) {
  const f = field("FieldLabel");
  return h("label", {
    ...forwardProps(props), ...f.c.attrs("label", { invalid: f.invalid, disabled: f.disabled }, props),
    id: f.labelId, for: f.id,
  }, [props.children, () => (f.required() && props.requiredMark !== false ? h("span", { "aria-hidden": "true", "data-slot": "required" }, props.requiredMark ?? " *") : null)]);
}

function control(tag: "input" | "textarea", props: any) {
  const f = field(tag === "input" ? "FieldInput" : "FieldTextarea");
  const ref = (el: any) => {
    if (typeof props.ref === "function") props.ref(el); else if (props.ref) props.ref.current = el;
    // Keep the DOM value in sync with controlled state without clobbering the caret.
    createEffect(() => { const v = f.value(); if (el.value !== v) el.value = v; });
  };
  return h(tag, {
    ...forwardProps(props, ["ref", "onInput", "onChange"]),
    ...f.c.attrs(tag, { invalid: f.invalid, disabled: f.disabled }, props),
    ref, id: f.id, name: f.name, disabled: f.disabled, readonly: f.readOnly, required: f.required,
    type: tag === "input" ? () => read(props.type) ?? "text" : undefined,
    "aria-invalid": () => (f.invalid() ? "true" : undefined),
    "aria-describedby": () => cx(f.hasDescription() && f.descId, f.invalid() && f.errorId) || undefined,
    onInput: (e: any) => { props.onInput?.(e); if (!e.defaultPrevented) f.setValue(e.target.value); },
    onChange: (e: any) => props.onChange?.(e),
  });
}
export const FieldInput = (props: any) => control("input", props);
export const FieldTextarea = (props: any) => control("textarea", props);

export function FieldDescription(props: any) {
  const f = field("FieldDescription");
  f.hasDescription.set(true);
  onCleanup(() => f.hasDescription.set(false));
  return h("p", { ...forwardProps(props), ...f.c.attrs("description", undefined, props), id: f.descId }, props.children);
}
/** Rendered only while the field is invalid (or forceMount). Announced politely. */
export function FieldErrorMessage(props: any) {
  const f = field("FieldErrorMessage");
  return () => (f.invalid() || props.forceMount
    ? h("p", { ...forwardProps(props, ["forceMount"]), ...f.c.attrs("error", undefined, props), id: f.errorId, role: "alert", "aria-live": "polite" }, props.children)
    : null);
}
