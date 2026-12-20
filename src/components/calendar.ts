// Calendar: single / multiple / range selection, full keyboard grid (WAI-ARIA date picker
// pattern), multi-month, min/max/disabled dates, month/year dropdown caption, locale aware.
import {
  h, signal, createEffect, onCleanup, untrack, useComponent, useControllable, forwardProps, read, useId, isBrowser, isRtl, cx,
} from "./core.js";
import {
  type DateRange, startOfDay, startOfMonth, addDays, addMonths, addYears, isSameDay, isSameMonth, compareDay, isBeforeDay, isAfterDay,
  isBetweenDays, clampDay, monthMatrix, formatDate, monthNames, weekdayNames, localeWeekStart, startOfWeek, endOfWeek, toISODate, isoWeek, isValidDate,
} from "./date.js";
import { icons } from "./icons.js";

export interface CalendarDayState {
  date: Date; selected: boolean; today: boolean; outside: boolean; disabled: boolean; focused: boolean; weekend: boolean;
  rangeStart: boolean; rangeEnd: boolean; rangeMiddle: boolean; preview: boolean;
}

const emptyFor = (mode: string): any => (mode === "range" ? { start: null, end: null } : mode === "multiple" ? [] : null);

/** Set attributes from a map, removing falsy ones. Cheaper than one effect per attribute. */
function applyAttrs(el: Element, attrs: Record<string, string | boolean | null | undefined>) {
  for (const k of Object.keys(attrs)) {
    const v = attrs[k];
    if (v === false || v == null) { if (el.hasAttribute(k)) el.removeAttribute(k); }
    else { const s = v === true ? "" : String(v); if (el.getAttribute(k) !== s) el.setAttribute(k, s); }
  }
}

/**
 * Props: mode ("single"|"multiple"|"range"), value|defaultValue|onValueChange
 * (Date | Date[] | {start,end}), month|defaultMonth|onMonthChange, numberOfMonths, min, max,
 * isDateDisabled(date), weekStartsOn, locale, showOutsideDays, fixedWeeks, showWeekNumbers,
 * captionLayout ("label"|"dropdown"), renderDay(date, state), maxSelections, readOnly, disabled, autoFocus.
 * Slots (classes): root months month header title prev next dropdown grid weekdays weekday week weeknumber cell day.
 */
export function Calendar(props: any) {
  const c = useComponent("Calendar", props, {
    mode: "single", numberOfMonths: 1, showOutsideDays: true, fixedWeeks: false, captionLayout: "label",
  }, ["variant", "size"]);
  const uid = useId("cal");
  const locale = (): string | undefined => c.get("locale") ?? c.ui.locale;
  const weekStart = (): number => c.get("weekStartsOn") ?? localeWeekStart(locale());
  const mode = (): "single" | "multiple" | "range" => c.get("mode");
  const min = (): Date | undefined => { const v = c.get("min"); return v ? startOfDay(v) : undefined; };
  const max = (): Date | undefined => { const v = c.get("max"); return v ? startOfDay(v) : undefined; };
  const today = startOfDay(new Date());

  const [value, setValue] = useControllable<any>({
    value: () => read(props.value), defaultValue: read(props.defaultValue) ?? emptyFor(untrack(mode)),
    onChange: v => props.onValueChange?.(v),
  });
  const selectedAnchor = (): Date | null => {
    const v = value();
    return v instanceof Date ? v : Array.isArray(v) ? v[0] ?? null : v?.start ?? null;
  };
  const initialMonth = () => startOfMonth(clampDay(read(props.defaultMonth) ?? selectedAnchor() ?? today, min(), max()));
  const [month, setMonth] = useControllable<Date>({
    value: () => { const m = read(props.month); return m ? startOfMonth(m) : undefined; },
    defaultValue: untrack(initialMonth), onChange: m => props.onMonthChange?.(m),
  });
  const count = () => Math.max(1, Number(c.get("numberOfMonths")) || 1);
  const focused = signal<Date>(untrack(() => {
    const a = selectedAnchor(), m = month();
    return a && isSameMonth(a, m) ? a : isSameMonth(today, m) ? today : m;
  }));
  const setFocus = (d: Date) => focused.set(d);
  const hover = signal<Date | null>(null);

  const isDisabled = (d: Date) =>
    !!c.get("disabled") || (!!min() && isBeforeDay(d, min()!)) || (!!max() && isAfterDay(d, max()!)) || !!props.isDateDisabled?.(d);

  const visible = (d: Date) => {
    const m = month();
    return compareDay(d, m) >= 0 && compareDay(d, new Date(m.getFullYear(), m.getMonth() + count(), 0)) <= 0;
  };

  const select = (d: Date) => {
    if (c.get("readOnly") || isDisabled(d)) return;
    const m = mode(), cur = untrack(value);
    if (m === "single") {
      setValue(cur && isSameDay(cur, d) && c.get("allowDeselect") ? null : d);
    } else if (m === "multiple") {
      const list: Date[] = cur || [];
      const i = list.findIndex(x => isSameDay(x, d));
      const limit = c.get("maxSelections");
      if (i >= 0) setValue(list.filter((_, j) => j !== i));
      else if (!limit || list.length < limit) setValue([...list, d].sort(compareDay));
    } else {
      const r: DateRange = cur || { start: null, end: null };
      if (!r.start || r.end) setValue({ start: d, end: null });
      else setValue(compareDay(d, r.start) < 0 ? { start: d, end: r.start } : { start: r.start, end: d });
    }
  };

  const dayState = (d: Date, shown: Date): CalendarDayState => {
    const v = value(), m = mode();
    let selected = false, rangeStart = false, rangeEnd = false, rangeMiddle = false, preview = false;
    if (m === "single") selected = isSameDay(v, d);
    else if (m === "multiple") selected = (v || []).some((x: Date) => isSameDay(x, d));
    else {
      const r: DateRange = v || { start: null, end: null };
      rangeStart = isSameDay(r.start, d); rangeEnd = isSameDay(r.end, d);
      selected = rangeStart || rangeEnd;
      if (r.start && r.end) rangeMiddle = !selected && isBetweenDays(d, r.start, r.end);
      else if (r.start && !r.end && hover()) {
        const h2 = hover()!;
        preview = !selected && isBetweenDays(d, r.start, h2) && !isSameDay(d, r.start);
      }
    }
    return {
      date: d, selected, today: isSameDay(d, today), outside: !isSameMonth(d, shown), disabled: isDisabled(d),
      focused: isSameDay(d, focused()), weekend: d.getDay() === 0 || d.getDay() === 6, rangeStart, rangeEnd, rangeMiddle, preview,
    };
  };

  let root: HTMLElement | null = null;
  const focusDay = (d: Date) => {
    const find = () => root?.querySelector<HTMLElement>(`button[data-date="${toISODate(d)}"]:not([data-outside])`) ?? root?.querySelector<HTMLElement>(`button[data-date="${toISODate(d)}"]`);
    const el = find();
    if (el) { el.focus({ preventScroll: true }); return; }
    queueMicrotask(() => queueMicrotask(() => find()?.focus({ preventScroll: true })));
  };
  const moveFocus = (d: Date) => {
    const next = clampDay(d, min(), max());
    setFocus(next);
    if (!visible(next)) setMonth(startOfMonth(next));
    focusDay(next);
  };
  // Keep the roving focus date inside the visible months when navigating with the arrows.
  createEffect(() => {
    const m = month(); const f = focused();
    if (!visible(f)) {
      const target = new Date(m.getFullYear(), m.getMonth(), Math.min(f.getDate(), new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()));
      untrack(() => setFocus(clampDay(target, min(), max())));
    }
  });

  const onGridKeydown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const f = untrack(focused), rtl = isRtl();
    let next: Date | null = null;
    switch (e.key) {
      case "ArrowLeft": next = addDays(f, rtl ? 1 : -1); break;
      case "ArrowRight": next = addDays(f, rtl ? -1 : 1); break;
      case "ArrowUp": next = addDays(f, -7); break;
      case "ArrowDown": next = addDays(f, 7); break;
      case "Home": next = startOfWeek(f, weekStart()); break;
      case "End": next = endOfWeek(f, weekStart()); break;
      case "PageUp": next = e.shiftKey ? addYears(f, -1) : addMonths(f, -1); break;
      case "PageDown": next = e.shiftKey ? addYears(f, 1) : addMonths(f, 1); break;
      default: return;
    }
    e.preventDefault();
    moveFocus(next);
  };

  const monthLabel = (m: Date) => formatDate(m, locale(), { month: "long", year: "numeric" });
  const canPrev = () => !min() || compareDay(startOfMonth(min()!), month()) < 0;
  const canNext = () => !max() || compareDay(addMonths(month(), count()), max()!) <= 0;
  const nav = (n: number) => { const m = addMonths(untrack(month), n); setMonth(startOfMonth(m)); };

  const labels = () => ({ prev: "Previous month", next: "Next month", month: "Month", year: "Year", ...(read(props.labels) || {}) });
  const iconOf = (name: "chevronLeft" | "chevronRight") => (props.icons?.[name] ?? icons[name])();

  // The header (title, prev/next, dropdowns) is built once per month slot and stays in the DOM while
  // navigating, so focus never drops when a nav button is pressed; only the day grid re-renders.
  const renderMonthHeader = (monthAt: () => Date, index: number, titleId: string) => {
    const dropdown = c.get("captionLayout") === "dropdown";
    const names = monthNames(locale());
    const y0 = (min() ?? addYears(today, -100)).getFullYear(), y1 = (max() ?? addYears(today, 20)).getFullYear();
    const years = Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i);
    const makeSelects = () => {
      const monthSel: HTMLSelectElement = h("select", {
        ...c.attrs("dropdown"), "data-part": "month", "aria-label": () => labels().month,
        onChange: (e: any) => { const m = monthAt(); setMonth(startOfMonth(new Date(m.getFullYear(), Number(e.target.value), 1))); },
      }, names.map((n, i) => h("option", { value: String(i) }, n)));
      const yearSel: HTMLSelectElement = h("select", {
        ...c.attrs("dropdown"), "data-part": "year", "aria-label": () => labels().year,
        onChange: (e: any) => { const m = monthAt(); setMonth(startOfMonth(new Date(Number(e.target.value), m.getMonth(), 1))); },
      }, years.map(y => h("option", { value: String(y) }, String(y))));
      // Set after the options exist (option.selected before insertion is unreliable across engines).
      createEffect(() => { monthSel.value = String(monthAt().getMonth()); yearSel.value = String(monthAt().getFullYear()); });
      return [monthSel, yearSel];
    };
    const title = dropdown
      ? h("div", { ...c.attrs("title"), id: titleId, "aria-live": "polite" }, makeSelects())
      : h("div", { ...c.attrs("title"), id: titleId, "aria-live": "polite", "aria-atomic": "true" }, () => monthLabel(monthAt()));
    return h("div", c.attrs("header"), [
      index === 0 ? h("button", {
        ...c.attrs("prev"), type: "button", "aria-label": () => labels().prev, disabled: () => !canPrev(), onClick: () => nav(-1),
      }, iconOf("chevronLeft")) : h("span", { "data-slot": "spacer", "aria-hidden": "true" }),
      title,
      index === count() - 1 ? h("button", {
        ...c.attrs("next"), type: "button", "aria-label": () => labels().next, disabled: () => !canNext(), onClick: () => nav(1),
      }, iconOf("chevronRight")) : h("span", { "data-slot": "spacer", "aria-hidden": "true" }),
    ]);
  };

  const renderGrid = (m: Date, titleId: string) => {
    const weeks = monthMatrix(m, weekStart(), !!c.get("fixedWeeks"));
    const names = weekdayNames(locale(), weekStart(), "short");
    const long = weekdayNames(locale(), weekStart(), "long");
    const showOutside = c.get("showOutsideDays") && count() === 1;
    const weekNumbers = !!c.get("showWeekNumbers");
    const multi = mode() !== "single";
    return h("table", {
      ...c.attrs("grid"), role: "grid", "aria-labelledby": titleId, "aria-multiselectable": multi ? "true" : undefined,
      onKeydown: onGridKeydown,
    }, [
      h("thead", null, h("tr", c.attrs("weekdays"), [
        weekNumbers ? h("th", { ...c.attrs("weeknumber"), "aria-hidden": "true" }, "") : null,
        ...names.map((n, i) => h("th", { ...c.attrs("weekday"), scope: "col", "aria-label": long[i] }, h("abbr", { title: long[i] }, n))),
      ])),
      h("tbody", null, weeks.map(week => h("tr", c.attrs("week"), [
        weekNumbers ? h("th", { ...c.attrs("weeknumber"), scope: "row" }, String(isoWeek(week[0]))) : null,
        ...week.map(d => renderDay(d, m, showOutside)),
      ]))),
    ]);
  };

  const renderMonth = (index: number) => {
    const titleId = `${uid}-title-${index}`;
    const monthAt = () => addMonths(month(), index);
    return h("div", { ...c.attrs("month"), "data-month": () => { const m = monthAt(); return `${m.getFullYear()}-${m.getMonth() + 1}`; } }, [
      renderMonthHeader(monthAt, index, titleId),
      () => renderGrid(monthAt(), titleId),
    ]);
  };

  const renderDay = (d: Date, shown: Date, showOutside: boolean) => {
    if (!isSameMonth(d, shown) && !showOutside) return h("td", { ...c.attrs("cell"), "aria-hidden": "true", "data-outside": "" });
    const label = formatDate(d, locale(), { weekday: "long", year: "numeric", month: "long", day: "numeric" });
    const cell: HTMLElement = h("td", { ...c.attrs("cell"), role: "gridcell" });
    const button: HTMLElement = h("button", {
      type: "button", "data-slot": "day", "data-component": "Calendar", "data-date": toISODate(d), "aria-label": label,
      onClick: () => { select(d); setFocus(d); },
      onFocus: () => setFocus(d),
      onPointerenter: () => { if (mode() === "range") hover.set(d); },
      onPointerleave: () => { if (mode() === "range") hover.set(null); },
    }, () => (props.renderDay ? props.renderDay(d, dayState(d, shown)) : String(d.getDate())));
    createEffect(() => {
      const st = dayState(d, shown);
      const flags = {
        "data-selected": st.selected, "data-today": st.today, "data-outside": st.outside, "data-disabled": st.disabled,
        "data-focused": st.focused, "data-weekend": st.weekend, "data-range-start": st.rangeStart, "data-range-end": st.rangeEnd,
        "data-range-middle": st.rangeMiddle, "data-range-preview": st.preview,
      };
      applyAttrs(button, {
        ...flags, tabindex: st.focused ? "0" : "-1", "aria-disabled": st.disabled ? "true" : null, "aria-current": st.today ? "date" : null,
        class: c.cls("day", st as any) || null,
      });
      applyAttrs(cell, {
        "aria-selected": mode() === "single" || st.selected || st.rangeMiddle ? String(st.selected || st.rangeMiddle) : null,
        "data-selected": st.selected, "data-outside": st.outside, "data-range-start": st.rangeStart, "data-range-end": st.rangeEnd,
        "data-range-middle": st.rangeMiddle, "data-range-preview": st.preview, "data-today": st.today, "data-disabled": st.disabled,
        class: c.cls("cell", st as any) || null,
      });
    });
    cell.appendChild(button);
    return cell;
  };

  if (!isBrowser()) return h("div", { ...c.attrs("root") });
  root = h("div", {
    ...forwardProps(props, ["mode", "value", "defaultValue", "onValueChange", "month", "defaultMonth", "onMonthChange", "numberOfMonths", "min", "max", "isDateDisabled", "weekStartsOn", "locale",
      "showOutsideDays", "fixedWeeks", "showWeekNumbers", "captionLayout", "renderDay", "maxSelections", "readOnly", "disabled", "autoFocus", "labels", "icons", "allowDeselect", "variant", "size", "ref"]),
    ...c.attrs("root", { mode: () => mode(), disabled: () => !!c.get("disabled") }, undefined),
    role: "group", "aria-label": () => props["aria-label"] ?? "Calendar",
    ref: (el: HTMLElement) => { root = el; if (typeof props.ref === "function") props.ref(el); else if (props.ref) props.ref.current = el; },
  }, h("div", c.attrs("months"), () => Array.from({ length: count() }, (_, i) => renderMonth(i))));
  if (props.autoFocus) queueMicrotask(() => focusDay(untrack(focused)));
  return root;
}
