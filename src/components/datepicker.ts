// DatePicker, DateRangePicker, DateTimePicker: typed input (locale aware) + calendar popover.
import {
  h, signal, createEffect, untrack, useComponent, useControllable, forwardProps, read, useId, assignRef,
} from "./core.js";
import {
  type DateRange, type TimeValue, formatDate, parseDateInput, parseTimeInput, startOfDay, isBeforeDay, isAfterDay,
  toISODate, isValidDate, withTime, timeOf, parseTime, formatTime, compareDay,
} from "./date.js";
import { Calendar } from "./calendar.js";
import { TimeField } from "./time.js";
import { icons } from "./icons.js";
import { useLayer } from "./layer.js";
import type { JSXChild, JSXValue, VayuComponentBaseProps } from "../core/jsx-types.js";

type Formatter = ((d: Date) => string) | Intl.DateTimeFormatOptions | undefined;
const NUMERIC: Intl.DateTimeFormatOptions = { year: "numeric", month: "2-digit", day: "2-digit" };
const fmtWith = (f: Formatter, locale: string | undefined, fallback: Intl.DateTimeFormatOptions) =>
  (d: Date) => (typeof f === "function" ? f(d) : formatDate(d, locale, f ?? fallback));

/** Text <-> Date binding shared by every picker input. Commits on blur / Enter; reverts bad text. */
function dateText(o: {
  value: () => Date | null;
  format: (d: Date) => string;
  parse: (text: string) => Date | null;
  accept: (d: Date) => boolean;
  commit: (d: Date | null) => void;
  onInvalid?: (text: string) => void;
}) {
  const text = signal("");
  const editing = signal(false);
  const sync = () => { const v = o.value(); text.set(v && isValidDate(v) ? o.format(v) : ""); };
  createEffect(() => { o.value(); o.format; if (!untrack(editing)) sync(); });
  const finish = () => {
    const raw = untrack(text).trim();
    editing.set(false);
    if (!raw) { o.commit(null); sync(); return; }
    const d = o.parse(raw);
    if (d && o.accept(d)) { o.commit(d); sync(); } else { o.onInvalid?.(raw); sync(); }
  };
  return {
    text, editing,
    onInput: (e: any) => { editing.set(true); text.set(e.target.value); },
    onBlur: finish,
    onKeydown: (e: KeyboardEvent) => { if (e.key === "Enter") { finish(); } },
  };
}

function commonDateProps(c: ReturnType<typeof useComponent>, props: any) {
  const locale = (): string | undefined => c.get("locale") ?? c.ui.locale;
  const min = (): Date | undefined => { const v = c.get("min"); return v ? startOfDay(v) : undefined; };
  const max = (): Date | undefined => { const v = c.get("max"); return v ? startOfDay(v) : undefined; };
  const allowed = (d: Date) =>
    !(min() && isBeforeDay(d, min()!)) && !(max() && isAfterDay(d, max()!)) && !props.isDateDisabled?.(d);
  const calendarProps = () => ({
    locale: locale(), min: min(), max: max(), isDateDisabled: props.isDateDisabled, weekStartsOn: c.get("weekStartsOn"),
    captionLayout: c.get("captionLayout"), showOutsideDays: c.get("showOutsideDays"), fixedWeeks: c.get("fixedWeeks"),
    showWeekNumbers: c.get("showWeekNumbers"), labels: props.labels, icons: props.icons, ...(read(props.calendarProps) || {}),
  });
  return { locale, min, max, allowed, calendarProps };
}
const PICKER_OMIT = ["value", "defaultValue", "onValueChange", "open", "defaultOpen", "onOpenChange", "locale", "min", "max", "isDateDisabled", "weekStartsOn",
  "captionLayout", "showOutsideDays", "fixedWeeks", "showWeekNumbers", "labels", "icons", "calendarProps", "format", "parse", "placeholder", "disabled", "readOnly",
  "required", "invalid", "name", "clearable", "closeOnSelect", "placement", "numberOfMonths", "variant", "size", "onInvalidInput", "ref", "triggerLabel", "presets",
  "startPlaceholder", "endPlaceholder", "startName", "endName", "granularity", "hourCycle", "minuteStep", "defaultTime", "id", "aria-label"];

function popupParts(c: ReturnType<typeof useComponent>, state: { open: () => boolean; setOpen: (v: boolean) => void }, props: any, uid: string) {
  const refs: { root: HTMLElement | null; input: HTMLElement | null; trigger: HTMLElement | null; openedBy: "input" | "trigger" } =
    { root: null, input: null, trigger: null, openedBy: "input" };
  const disabled = () => !!c.get("disabled");
  const trigger = () => h("button", {
    ...c.attrs("trigger", { state: () => (state.open() ? "open" : "closed"), disabled }), type: "button", disabled,
    ref: (el: HTMLElement) => { refs.trigger = el; }, "aria-label": () => props.triggerLabel ?? "Choose date", "aria-haspopup": "dialog",
    "aria-expanded": () => state.open(), "aria-controls": () => (state.open() ? uid + "-content" : undefined),
    onClick: () => { refs.openedBy = "trigger"; state.setOpen(!state.open()); },
  }, (props.icons?.calendar ?? icons.calendar)());
  const openKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" && (e.altKey || !state.open())) { e.preventDefault(); refs.openedBy = "input"; state.setOpen(true); }
  };
  return { refs, trigger, openKey, disabled };
}

// -------------------------------------------------------------------- DatePicker
/**
 * Props: value|defaultValue|onValueChange (Date | null), open|defaultOpen|onOpenChange, format (fn | Intl options),
 * parse (fn), placeholder, min, max, isDateDisabled, locale, weekStartsOn, disabled, readOnly, required, invalid, name,
 * clearable, closeOnSelect (true), placement, numberOfMonths, captionLayout, calendarProps, onInvalidInput.
 * Slots: root input trigger clear content (+ Calendar slots via calendarProps.classes).
 */
export interface DatePickerProps extends VayuComponentBaseProps {
  value?: JSXValue<Date | null | undefined>;
  defaultValue?: Date | null;
  onValueChange?: (value: Date | null) => void;
  open?: JSXValue<boolean | undefined>;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  format?: string | Intl.DateTimeFormatOptions | ((date: Date) => string);
  parse?: (text: string) => Date | null;
  placeholder?: string;
  min?: Date;
  max?: Date;
  isDateDisabled?: (date: Date) => boolean;
  locale?: string;
  weekStartsOn?: number;
  readOnly?: boolean;
  required?: boolean;
  invalid?: boolean;
  name?: string;
  clearable?: boolean;
  closeOnSelect?: boolean;
  placement?: "top" | "bottom" | "left" | "right" | "top-start" | "top-end" | "bottom-start" | "bottom-end" | "left-start" | "left-end" | "right-start" | "right-end";
  numberOfMonths?: number;
  captionLayout?: "label" | "dropdown";
  calendarProps?: Record<string, unknown>;
  onInvalidInput?: (text: string) => void;
  triggerLabel?: string;
  hourCycle?: 12 | 24;
  clearLabel?: string;
  icons?: Partial<Record<"calendar" | "clear" | "x" | "chevronLeft" | "chevronRight" | "chevronsLeft" | "chevronsRight" | "clock", () => JSXChild>>;
}
export function DatePicker(props: DatePickerProps) {
  const c = useComponent("DatePicker", props, { placement: "bottom-start", closeOnSelect: true, numberOfMonths: 1, placeholder: "" }, ["variant", "size"]);
  const { locale, min, max, allowed, calendarProps } = commonDateProps(c, props);
  const [value, setValue] = useControllable<Date | null>({
    value: () => read(props.value), defaultValue: read(props.defaultValue) ?? null, onChange: v => props.onValueChange?.(v),
  });
  const [open, setOpen] = useControllable<boolean>({
    value: () => read(props.open), defaultValue: !!read(props.defaultOpen), onChange: v => props.onOpenChange?.(v),
  });
  const uid = useId("datepicker");
  const format = () => fmtWith(c.raw("format"), locale(), NUMERIC);
  const parse = (t: string) => (typeof c.raw("parse") === "function" ? c.raw("parse")(t) : parseDateInput(t, locale()));
  const t = dateText({
    value, format: d => format()(d), parse, accept: allowed,
    commit: d => setValue(d ? startOfDay(d) : null), onInvalid: s => props.onInvalidInput?.(s),
  });
  const p = popupParts(c, { open, setOpen }, props, uid);
  const disabled = p.disabled, readOnly = () => !!c.get("readOnly");

  useLayer({
    open, close: () => setOpen(false), anchor: () => p.refs.root, ui: c.ui, placement: () => c.get("placement"),
    inside: () => [p.refs.trigger, p.refs.input],
    returnFocus: () => (p.refs.openedBy === "trigger" ? p.refs.trigger : p.refs.input) as HTMLElement | null,
    initialFocus: node => node.querySelector<HTMLElement>('button[data-date][tabindex="0"]') ?? node.querySelector<HTMLElement>("button[data-date]"),
    build: () => h("div", { ...c.attrs("content", { state: () => "open" }), role: "dialog", "aria-label": () => props.triggerLabel ?? "Choose date", id: uid + "-content" },
      h(Calendar, {
        ...calendarProps(), mode: "single", value, numberOfMonths: () => c.get("numberOfMonths"), defaultMonth: untrack(value) ?? undefined,
        classes: props.classes?.calendar, onValueChange: (d: Date | null) => {
          setValue(d ? startOfDay(d) : null);
          if (c.get("closeOnSelect")) setOpen(false);
        },
      })),
  });

  return h("div", {
    ...forwardProps(props, PICKER_OMIT),
    ...c.attrs("root", { disabled, invalid: () => !!c.get("invalid"), state: () => (open() ? "open" : "closed"), empty: () => !value() }),
    ref: (el: HTMLElement) => { p.refs.root = el; assignRef(props.ref, el); },
  }, [
    h("input", {
      ...c.attrs("input", { disabled, invalid: () => !!c.get("invalid") }), type: "text", id: () => read(props.id), ref: (el: HTMLElement) => { p.refs.input = el; },
      value: t.text, placeholder: () => c.get("placeholder") || undefined, disabled, readonly: readOnly, required: () => !!c.get("required"),
      autocomplete: "off", inputmode: "numeric", "aria-haspopup": "dialog", "aria-expanded": () => open(), "aria-controls": () => (open() ? uid + "-content" : undefined),
      "aria-invalid": () => (c.get("invalid") ? "true" : undefined), "aria-label": () => props["aria-label"],
      onInput: t.onInput, onBlur: t.onBlur, onKeydown: (e: KeyboardEvent) => { t.onKeydown(e); p.openKey(e); },
    }),
    () => (c.get("clearable") && value() && !disabled() && !readOnly()
      ? h("button", { ...c.attrs("clear"), type: "button", "aria-label": props.clearLabel ?? "Clear date", onClick: () => { setValue(null); p.refs.input?.focus(); } }, (props.icons?.x ?? icons.x)())
      : null),
    p.trigger(),
    read(props.name) !== undefined ? h("input", { type: "hidden", name: () => read(props.name), value: () => (value() ? toISODate(value()!) : "") }) : null,
  ]);
}

// ------------------------------------------------------------- DateTimePicker
const DT_DEFAULT: Intl.DateTimeFormatOptions = { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" };

/** Split typed "12/19/2026, 2:30 PM" into date + time text (time may be absent). */
function splitDateTime(text: string): { date: string; time: string | null } {
  const m = /^(.*?)[,\sT]+(\d{1,2}(?:[:.]\d{2}){0,2}\s*(?:[ap]\.?m\.?)?)\s*$/i.exec(text.trim());
  return m && /[:.]|[ap]/i.test(m[2]) ? { date: m[1].trim(), time: m[2] } : { date: text.trim(), time: null };
}

/**
 * Value is a Date carrying both date and time (local). Props: everything DatePicker takes, plus
 * granularity ("minute"|"second"), hourCycle, minuteStep, defaultTime ("HH:mm", used until a time is chosen).
 * Slots: root input trigger clear content footer (+ TimeField/Calendar slots).
 */
export interface DateTimePickerProps extends Omit<DatePickerProps, "value" | "defaultValue" | "onValueChange"> {
  value?: JSXValue<Date | null | undefined>;
  defaultValue?: Date | null;
  onValueChange?: (value: Date | null) => void;
  granularity?: "hour" | "minute" | "second";
  defaultTime?: string;
  timeLabel?: string;
  doneLabel?: string;
}
export function DateTimePicker(props: DateTimePickerProps) {
  const c = useComponent("DateTimePicker", props, { placement: "bottom-start", closeOnSelect: false, granularity: "minute", defaultTime: "00:00", placeholder: "" }, ["variant", "size"]);
  const { locale, allowed, calendarProps } = commonDateProps(c, props);
  const [value, setValue] = useControllable<Date | null>({
    value: () => read(props.value), defaultValue: read(props.defaultValue) ?? null, onChange: v => props.onValueChange?.(v),
  });
  const [open, setOpen] = useControllable<boolean>({
    value: () => read(props.open), defaultValue: !!read(props.defaultOpen), onChange: v => props.onOpenChange?.(v),
  });
  const uid = useId("datetimepicker");
  const secs = () => c.get("granularity") === "second";
  const pendingTime = signal<TimeValue>(parseTime(c.get("defaultTime")) ?? { hour: 0, minute: 0, second: 0 });
  const timeValue = () => (value() ? timeOf(value()!) : pendingTime());
  const format = (d: Date) => typeof c.raw("format") === "function" ? c.raw("format")(d)
    : formatDate(d, locale(), c.raw("format") ?? { ...DT_DEFAULT, ...(secs() ? { second: "2-digit" } : {}), ...(c.get("hourCycle") ? { hour12: c.get("hourCycle") === 12 } : {}) });
  const parse = (txt: string): Date | null => {
    if (typeof c.raw("parse") === "function") return c.raw("parse")(txt);
    const { date, time } = splitDateTime(txt);
    const d = parseDateInput(date, locale());
    if (!d) return null;
    const tv = time ? parseTimeInput(time) : timeValue();
    return tv ? withTime(d, tv) : null;
  };
  const t = dateText({ value, format, parse, accept: allowed, commit: d => setValue(d), onInvalid: s => props.onInvalidInput?.(s) });
  const p = popupParts(c, { open, setOpen }, props, uid);
  const disabled = p.disabled, readOnly = () => !!c.get("readOnly");

  const setDay = (d: Date | null) => {
    if (!d) { setValue(null); return; }
    setValue(withTime(d, untrack(timeValue)));
  };
  const setTime = (s: string | null) => {
    const tv = parseTime(s);
    if (!tv) return;
    pendingTime.set(tv);
    const cur = untrack(value);
    if (cur) setValue(withTime(cur, tv));
  };

  useLayer({
    open, close: () => setOpen(false), anchor: () => p.refs.root, ui: c.ui, placement: () => c.get("placement"),
    inside: () => [p.refs.trigger, p.refs.input],
    returnFocus: () => (p.refs.openedBy === "trigger" ? p.refs.trigger : p.refs.input) as HTMLElement | null,
    initialFocus: node => node.querySelector<HTMLElement>('button[data-date][tabindex="0"]') ?? node.querySelector<HTMLElement>("button[data-date]"),
    build: () => h("div", { ...c.attrs("content", { state: () => "open" }), role: "dialog", "aria-label": () => props.triggerLabel ?? "Choose date and time", id: uid + "-content" }, [
      h(Calendar, {
        ...calendarProps(), mode: "single", value: () => (value() ? startOfDay(value()!) : null), numberOfMonths: 1, defaultMonth: untrack(value) ?? undefined,
        classes: props.classes?.calendar, onValueChange: setDay,
      }),
      h("div", c.attrs("footer"), [
        h(TimeField, {
          value: () => formatTime(timeValue(), secs()), onValueChange: setTime, granularity: () => c.get("granularity"), hourCycle: () => c.get("hourCycle"),
          minuteStep: () => c.get("minuteStep"), locale, "aria-label": props.timeLabel ?? "Time", classes: props.classes?.time,
        }),
        h("button", { ...c.attrs("done"), type: "button", onClick: () => setOpen(false) }, props.doneLabel ?? "Done"),
      ]),
    ]),
  });

  return h("div", {
    ...forwardProps(props, PICKER_OMIT.concat(["timeLabel", "doneLabel", "clearLabel"])),
    ...c.attrs("root", { disabled, invalid: () => !!c.get("invalid"), state: () => (open() ? "open" : "closed"), empty: () => !value() }),
    ref: (el: HTMLElement) => { p.refs.root = el; assignRef(props.ref, el); },
  }, [
    h("input", {
      ...c.attrs("input", { disabled, invalid: () => !!c.get("invalid") }), type: "text", id: () => read(props.id), ref: (el: HTMLElement) => { p.refs.input = el; },
      value: t.text, placeholder: () => c.get("placeholder") || undefined, disabled, readonly: readOnly, required: () => !!c.get("required"),
      autocomplete: "off", "aria-haspopup": "dialog", "aria-expanded": () => open(), "aria-controls": () => (open() ? uid + "-content" : undefined),
      "aria-invalid": () => (c.get("invalid") ? "true" : undefined), "aria-label": () => props["aria-label"],
      onInput: t.onInput, onBlur: t.onBlur, onKeydown: (e: KeyboardEvent) => { t.onKeydown(e); p.openKey(e); },
    }),
    () => (c.get("clearable") && value() && !disabled() && !readOnly()
      ? h("button", { ...c.attrs("clear"), type: "button", "aria-label": props.clearLabel ?? "Clear", onClick: () => { setValue(null); p.refs.input?.focus(); } }, (props.icons?.x ?? icons.x)())
      : null),
    p.trigger(),
    read(props.name) !== undefined ? h("input", { type: "hidden", name: () => read(props.name), value: () => (value() ? toLocalISO(value()!, secs()) : "") }) : null,
  ]);
}
const toLocalISO = (d: Date, secs: boolean) => `${toISODate(d)}T${formatTime(timeOf(d), secs)}`;

// ------------------------------------------------------------- DateRangePicker
export interface RangePreset { label: string; value: DateRange | (() => DateRange) }

/**
 * Value is { start: Date|null, end: Date|null }. Props: value|defaultValue|onValueChange, open..., format, parse, min, max,
 * isDateDisabled, locale, numberOfMonths (default 2), closeOnSelect (true: closes when the range is complete),
 * presets ([{label, value}]), startName/endName (hidden form inputs), startPlaceholder/endPlaceholder, clearable.
 * Slots: root start end separator trigger clear content presets preset.
 */
export interface DateRangePickerProps extends Omit<DatePickerProps, "value" | "defaultValue" | "onValueChange"> {
  value?: JSXValue<DateRange | undefined>;
  defaultValue?: DateRange;
  onValueChange?: (value: DateRange) => void;
  presets?: RangePreset[];
  startName?: string;
  endName?: string;
  startPlaceholder?: string;
  endPlaceholder?: string;
  startLabel?: string;
  endLabel?: string;
  separator?: string;
}
export function DateRangePicker(props: DateRangePickerProps) {
  const c = useComponent("DateRangePicker", props, { placement: "bottom-start", closeOnSelect: true, numberOfMonths: 2, placeholder: "" }, ["variant", "size"]);
  const { locale, allowed, calendarProps } = commonDateProps(c, props);
  const empty: DateRange = { start: null, end: null };
  const [value, setValue] = useControllable<DateRange>({
    value: () => read(props.value), defaultValue: read(props.defaultValue) ?? empty, onChange: v => props.onValueChange?.(v),
  });
  const [open, setOpen] = useControllable<boolean>({
    value: () => read(props.open), defaultValue: !!read(props.defaultOpen), onChange: v => props.onOpenChange?.(v),
  });
  const uid = useId("daterange");
  const format = () => fmtWith(c.raw("format"), locale(), NUMERIC);
  const parse = (t: string) => (typeof c.raw("parse") === "function" ? c.raw("parse")(t) : parseDateInput(t, locale()));
  const set = (patch: Partial<DateRange>) => {
    const cur = untrack(value);
    let next = { ...cur, ...patch };
    if (next.start && next.end && compareDay(next.start, next.end) > 0) next = patch.start ? { start: next.start, end: null } : { start: null, end: next.end };
    setValue(next);
  };
  const start = dateText({ value: () => value().start, format: d => format()(d), parse, accept: allowed, commit: d => set({ start: d ? startOfDay(d) : null }), onInvalid: s => props.onInvalidInput?.(s) });
  const end = dateText({ value: () => value().end, format: d => format()(d), parse, accept: allowed, commit: d => set({ end: d ? startOfDay(d) : null }), onInvalid: s => props.onInvalidInput?.(s) });
  const p = popupParts(c, { open, setOpen }, props, uid);
  const disabled = p.disabled, readOnly = () => !!c.get("readOnly");
  const hasValue = () => !!(value().start || value().end);
  const presets = (): RangePreset[] => read(props.presets) || [];

  useLayer({
    open, close: () => setOpen(false), anchor: () => p.refs.root, ui: c.ui, placement: () => c.get("placement"),
    inside: () => [p.refs.trigger, p.refs.input],
    returnFocus: () => (p.refs.openedBy === "trigger" ? p.refs.trigger : p.refs.input) as HTMLElement | null,
    initialFocus: node => node.querySelector<HTMLElement>('button[data-date][tabindex="0"]') ?? node.querySelector<HTMLElement>("button[data-date]"),
    build: () => h("div", { ...c.attrs("content", { state: () => "open" }), role: "dialog", "aria-label": () => props.triggerLabel ?? "Choose date range", id: uid + "-content" }, [
      presets().length ? h("div", c.attrs("presets"), presets().map(pr => h("button", {
        ...c.attrs("preset"), type: "button",
        onClick: () => { const v = typeof pr.value === "function" ? pr.value() : pr.value; setValue({ start: v.start, end: v.end }); if (v.end && c.get("closeOnSelect")) setOpen(false); },
      }, pr.label))) : null,
      h(Calendar, {
        ...calendarProps(), mode: "range", value, numberOfMonths: () => c.get("numberOfMonths"), defaultMonth: untrack(value).start ?? undefined,
        classes: props.classes?.calendar, onValueChange: (r: DateRange) => {
          setValue(r);
          if (r.start && r.end && c.get("closeOnSelect")) setOpen(false);
        },
      }),
    ]),
  });

  const field = (kind: "start" | "end", t: ReturnType<typeof dateText>, placeholder: () => string | undefined) => h("input", {
    ...c.attrs(kind, { disabled }), type: "text", ref: (el: HTMLElement) => { if (kind === "start") p.refs.input = el; },
    value: t.text, placeholder, disabled, readonly: readOnly, autocomplete: "off", inputmode: "numeric",
    "aria-label": () => (kind === "start" ? props.startLabel ?? "Start date" : props.endLabel ?? "End date"),
    "aria-haspopup": "dialog", "aria-expanded": () => open(), "aria-controls": () => (open() ? uid + "-content" : undefined),
    onInput: t.onInput, onBlur: t.onBlur, onKeydown: (e: KeyboardEvent) => { t.onKeydown(e); p.openKey(e); },
  });
  const nameOf = (suffix: "start" | "end") => (suffix === "start" ? read(props.startName) : read(props.endName)) ?? (read(props.name) !== undefined ? `${read(props.name)}_${suffix}` : undefined);

  return h("div", {
    ...forwardProps(props, PICKER_OMIT.concat(["startLabel", "endLabel", "clearLabel"])),
    ...c.attrs("root", { disabled, invalid: () => !!c.get("invalid"), state: () => (open() ? "open" : "closed"), empty: () => !hasValue() }),
    ref: (el: HTMLElement) => { p.refs.root = el; assignRef(props.ref, el); }, role: "group", "aria-label": () => props["aria-label"] ?? "Date range",
  }, [
    field("start", start, () => props.startPlaceholder ?? (c.get("placeholder") || undefined)),
    h("span", { ...c.attrs("separator"), "aria-hidden": "true" }, props.separator ?? "–"),
    field("end", end, () => props.endPlaceholder ?? (c.get("placeholder") || undefined)),
    () => (c.get("clearable") && hasValue() && !disabled() && !readOnly()
      ? h("button", { ...c.attrs("clear"), type: "button", "aria-label": props.clearLabel ?? "Clear range", onClick: () => { setValue({ start: null, end: null }); p.refs.input?.focus(); } }, (props.icons?.x ?? icons.x)())
      : null),
    p.trigger(),
    nameOf("start") ? h("input", { type: "hidden", name: nameOf("start"), value: () => (value().start ? toISODate(value().start!) : "") }) : null,
    nameOf("end") ? h("input", { type: "hidden", name: nameOf("end"), value: () => (value().end ? toISODate(value().end!) : "") }) : null,
  ]);
}
