// TimeField (segmented spinbuttons) and TimePicker (field + column popover). Values are
// 24-hour strings: "HH:mm" or "HH:mm:ss" (null when empty/incomplete) — form- and JSON-friendly.
import {
  h, signal, createEffect, untrack, useComponent, useControllable, forwardProps, read, useId, assignRef,
} from "./core.js";
import { type TimeValue, formatTime, parseTime, to12Hour, from12Hour, localeHourCycle, localePeriodLabels, timeToSeconds } from "./date.js";
import { icons } from "./icons.js";
import { useLayer } from "./layer.js";

type SegName = "hour" | "minute" | "second" | "period";
interface Parts { hour: number | null; minute: number | null; second: number | null; period: "AM" | "PM" | null }
const pad = (n: number) => String(n).padStart(2, "0");

function fromValue(v: string | null | undefined, cycle: 12 | 24): Parts {
  const t = parseTime(v ?? "");
  if (!t) return { hour: null, minute: null, second: null, period: null };
  if (cycle === 24) return { hour: t.hour, minute: t.minute, second: t.second, period: null };
  const { hour12, period } = to12Hour(t.hour);
  return { hour: hour12, minute: t.minute, second: t.second, period };
}
function toTime(p: Parts, cycle: 12 | 24, gran: string): TimeValue | null {
  if (p.hour == null) return null;
  if (gran !== "hour" && p.minute == null) return null;
  if (gran === "second" && p.second == null) return null;
  if (cycle === 12 && !p.period) return null;
  return { hour: cycle === 12 ? from12Hour(p.hour, p.period!) : p.hour, minute: p.minute ?? 0, second: p.second ?? 0 };
}

/**
 * Props: value|defaultValue|onValueChange ("HH:mm" | "HH:mm:ss" | null), hourCycle (12|24, default from locale),
 * granularity ("hour"|"minute"|"second"), minuteStep, locale, min, max ("HH:mm"), disabled, readOnly, required,
 * invalid, name, aria-label. Slots: root segment separator.
 */
export function TimeField(props: any) {
  const c = useComponent("TimeField", props, { granularity: "minute", minuteStep: 1 }, ["variant", "size"]);
  const locale = (): string | undefined => c.get("locale") ?? c.ui.locale;
  const cycle = (): 12 | 24 => c.get("hourCycle") ?? localeHourCycle(locale());
  const gran = (): "hour" | "minute" | "second" => c.get("granularity");
  const step = () => Math.max(1, Number(c.get("minuteStep")) || 1);
  const periods = () => localePeriodLabels(locale());

  const parts = signal<Parts>(fromValue(read(props.value) ?? read(props.defaultValue), untrack(cycle)));
  let lastEmitted: string | null = (read(props.value) ?? read(props.defaultValue)) ?? null;
  const asString = (p: Parts): string | null => { const t = toTime(p, cycle(), gran()); return t ? formatTime(t, gran() === "second") : null; };

  // Controlled sync: only react to values that did not originate here (keeps partial typing intact).
  createEffect(() => {
    const v = (read(props.value) ?? null) as string | null;
    if (read(props.value) === undefined) return;
    if (v !== lastEmitted) { lastEmitted = v; parts.set(fromValue(v, cycle())); }
  });
  const update = (patch: Partial<Parts>) => {
    const next = { ...untrack(parts), ...patch };
    parts.set(next);
    const s = asString(next);
    if (s !== lastEmitted) { lastEmitted = s; props.onValueChange?.(s); }
  };

  const disabled = () => !!c.get("disabled");
  const readOnly = () => !!c.get("readOnly");
  const segNames = (): SegName[] => {
    const out: SegName[] = ["hour"];
    if (gran() !== "hour") out.push("minute");
    if (gran() === "second") out.push("second");
    if (cycle() === 12) out.push("period");
    return out;
  };
  const range = (seg: SegName): [number, number] => seg === "hour" ? (cycle() === 12 ? [1, 12] : [0, 23]) : [0, 59];
  const nowPart = (seg: SegName): number => {
    const d = new Date();
    if (seg === "hour") return cycle() === 12 ? to12Hour(d.getHours()).hour12 : d.getHours();
    return seg === "minute" ? d.getMinutes() : d.getSeconds();
  };
  const bump = (seg: SegName, dir: 1 | -1, amount = 1) => {
    if (disabled() || readOnly()) return;
    if (seg === "period") { update({ period: untrack(parts).period === "PM" ? "AM" : "PM" }); return; }
    const [lo, hi] = range(seg);
    const cur = untrack(parts)[seg];
    const stepBy = seg === "minute" ? step() * amount : amount;
    let n = cur == null ? nowPart(seg) : cur + dir * stepBy;
    if (cur != null && seg === "minute" && step() > 1 && amount === 1) n = dir > 0 ? Math.floor(cur / step()) * step() + step() : Math.ceil(cur / step()) * step() - step();
    const size = hi - lo + 1;
    n = ((((n - lo) % size) + size) % size) + lo;
    update({ [seg]: n, ...(seg === "hour" && cycle() === 12 && !untrack(parts).period ? { period: nowPeriod() } : {}) } as any);
  };
  const nowPeriod = (): "AM" | "PM" => (new Date().getHours() >= 12 ? "PM" : "AM");

  const buffers: Record<string, string> = {};
  const segEls: Record<string, HTMLElement> = {};
  const focusSeg = (name: SegName | undefined) => { if (name) segEls[name]?.focus(); };
  const neighbor = (name: SegName, d: 1 | -1) => segNames()[segNames().indexOf(name) + d];

  const typeDigit = (seg: SegName, digit: string) => {
    if (disabled() || readOnly()) return;
    const [lo, hi] = range(seg);
    let buf = (buffers[seg] ?? "") + digit;
    let n = parseInt(buf, 10);
    if (n > hi) { buf = digit; n = parseInt(buf, 10); }
    if (n > hi) return;
    const isHour = seg === "hour";
    // Can another digit still produce a valid value? (e.g. 12h hour "1" -> 10..12)
    const canExtend = n * 10 <= hi && buf.length < 2;
    const val = Math.max(lo, n === 0 && lo === 1 ? 0 : n);
    if (n === 0 && lo === 1) { buffers[seg] = buf; return; } // "0" waiting for the next digit in 12h
    update({ [seg]: Math.max(lo, val), ...(isHour && cycle() === 12 && !untrack(parts).period ? { period: nowPeriod() } : {}) } as any);
    if (canExtend) buffers[seg] = buf;
    else { buffers[seg] = ""; focusSeg(neighbor(seg, 1)); }
  };

  const onKey = (seg: SegName) => (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (/^\d$/.test(k) && seg !== "period") { e.preventDefault(); typeDigit(seg, k); return; }
    buffers[seg] = "";
    switch (k) {
      case "ArrowUp": e.preventDefault(); bump(seg, 1); return;
      case "ArrowDown": e.preventDefault(); bump(seg, -1); return;
      case "PageUp": e.preventDefault(); bump(seg, 1, seg === "hour" ? 3 : 10); return;
      case "PageDown": e.preventDefault(); bump(seg, -1, seg === "hour" ? 3 : 10); return;
      case "Home": if (seg !== "period") { e.preventDefault(); if (!disabled() && !readOnly()) update({ [seg]: range(seg)[0] } as any); } return;
      case "End": if (seg !== "period") { e.preventDefault(); if (!disabled() && !readOnly()) update({ [seg]: range(seg)[1] } as any); } return;
      case "ArrowLeft": e.preventDefault(); focusSeg(neighbor(seg, -1)); return;
      case "ArrowRight": e.preventDefault(); focusSeg(neighbor(seg, 1)); return;
      case "Backspace": case "Delete": e.preventDefault(); if (!disabled() && !readOnly()) update({ [seg]: null } as any); return;
    }
    if (seg === "period" && !disabled() && !readOnly()) {
      const kk = k.toLowerCase();
      if (kk === "a" || kk === periods().am[0]?.toLowerCase()) { e.preventDefault(); update({ period: "AM" }); }
      else if (kk === "p" || kk === periods().pm[0]?.toLowerCase()) { e.preventDefault(); update({ period: "PM" }); }
    }
  };

  const labelOf = (seg: SegName) => ({ hour: "hours", minute: "minutes", second: "seconds", period: "AM/PM" }[seg]);
  const textOf = (seg: SegName): string => {
    const p = parts();
    if (seg === "period") return p.period ? (p.period === "AM" ? periods().am : periods().pm) : "––";
    const v = p[seg];
    return v == null ? "––" : pad(v);
  };
  const segment = (seg: SegName) => {
    const [lo, hi] = seg === "period" ? [0, 1] : range(seg);
    return h("span", {
      ...c.attrs("segment", { placeholder: () => (seg === "period" ? !parts().period : parts()[seg] == null), segment: () => seg, disabled }),
      ref: (el: HTMLElement) => { segEls[seg] = el; },
      role: "spinbutton", tabindex: () => (disabled() ? "-1" : "0"), inputmode: "numeric", "data-segment": seg,
      "aria-label": () => labelOf(seg), "aria-valuemin": String(lo), "aria-valuemax": String(hi),
      "aria-valuenow": () => { const p = parts(); const v = seg === "period" ? (p.period ? (p.period === "PM" ? 1 : 0) : null) : p[seg]; return v == null ? undefined : String(v); },
      "aria-valuetext": () => (textOf(seg) === "––" ? "Empty" : textOf(seg)),
      "aria-disabled": () => (disabled() ? "true" : undefined), "aria-readonly": () => (readOnly() ? "true" : undefined),
      onKeydown: onKey(seg), onBlur: () => { buffers[seg] = ""; },
      onFocus: () => { buffers[seg] = ""; },
    }, () => textOf(seg));
  };

  const out = () => (asString(parts()) ?? "");
  const invalid = () => {
    const t = toTime(parts(), cycle(), gran());
    if (!t) return false;
    const lo = parseTime(c.get("min")), hi = parseTime(c.get("max"));
    return (!!lo && timeToSeconds(t) < timeToSeconds(lo)) || (!!hi && timeToSeconds(t) > timeToSeconds(hi));
  };
  return h("div", {
    ...forwardProps(props, ["value", "defaultValue", "onValueChange", "hourCycle", "granularity", "minuteStep", "locale", "min", "max", "disabled", "readOnly", "required", "invalid", "name", "variant", "size", "ref"]),
    ...c.attrs("root", { disabled, invalid: () => !!c.get("invalid") || invalid(), readonly: readOnly }),
    ref: (el: HTMLElement) => assignRef(props.ref, el),
    role: "group", "aria-label": () => props["aria-label"] ?? "Time",
  }, () => {
    const names = segNames();
    const nodes: any[] = [];
    names.forEach((n, i) => {
      if (i > 0) nodes.push(h("span", { ...c.attrs("separator"), "aria-hidden": "true" }, n === "period" ? " " : ":"));
      nodes.push(segment(n));
    });
    if (read(props.name) !== undefined) nodes.push(h("input", { type: "hidden", name: () => read(props.name), value: out }));
    return nodes;
  });
}

// ------------------------------------------------------------------ TimePicker
/**
 * Props: everything TimeField takes, plus open|defaultOpen|onOpenChange, placement, minuteStep (column granularity).
 * Slots: root field trigger content column option.
 */
export function TimePicker(props: any) {
  const c = useComponent("TimePicker", props, { granularity: "minute", minuteStep: 1, placement: "bottom-start" }, ["variant", "size"]);
  const locale = (): string | undefined => c.get("locale") ?? c.ui.locale;
  const cycle = (): 12 | 24 => c.get("hourCycle") ?? localeHourCycle(locale());
  const gran = (): "hour" | "minute" | "second" => c.get("granularity");
  const [value, setValue] = useControllable<string | null>({
    value: () => read(props.value), defaultValue: read(props.defaultValue) ?? null, onChange: v => props.onValueChange?.(v),
  });
  const [open, setOpen] = useControllable<boolean>({
    value: () => read(props.open), defaultValue: !!read(props.defaultOpen), onChange: v => props.onOpenChange?.(v),
  });
  const uid = useId("timepicker");
  let anchor: HTMLElement | null = null;
  let trigger: HTMLElement | null = null;

  const current = (): TimeValue => parseTime(value()) ?? { hour: 0, minute: 0, second: 0 };
  const commit = (t: TimeValue) => setValue(formatTime(t, gran() === "second"));
  const disabled = () => !!c.get("disabled");

  interface ColItem { label: string; selected: () => boolean; set: () => void }
  const parsed = () => parseTime(value());
  const columnItems = (kind: SegName): ColItem[] => {
    if (kind === "hour") {
      const hours = cycle() === 12 ? Array.from({ length: 12 }, (_, i) => i + 1) : Array.from({ length: 24 }, (_, i) => i);
      return hours.map(hr => ({
        label: pad(hr),
        selected: () => { const v = parsed(); return !!v && (cycle() === 12 ? to12Hour(v.hour).hour12 === hr : v.hour === hr); },
        set: () => {
          const cur = untrack(current);
          commit({ ...cur, hour: cycle() === 12 ? from12Hour(hr, to12Hour(cur.hour).period) : hr });
        },
      }));
    }
    if (kind === "minute" || kind === "second") {
      const stepN = kind === "minute" ? Math.max(1, Number(c.get("minuteStep")) || 1) : 1;
      return Array.from({ length: Math.ceil(60 / stepN) }, (_, i) => i * stepN).map(n => ({
        label: pad(n), selected: () => parsed()?.[kind] === n, set: () => commit({ ...untrack(current), [kind]: n } as TimeValue),
      }));
    }
    const lab = localePeriodLabels(locale());
    return (["AM", "PM"] as const).map(per => ({
      label: per === "AM" ? lab.am : lab.pm,
      selected: () => { const v = parsed(); return !!v && to12Hour(v.hour).period === per; },
      set: () => { const cur = untrack(current); commit({ ...cur, hour: from12Hour(to12Hour(cur.hour).hour12, per) }); },
    }));
  };

  const buildContent = () => {
    const kinds: SegName[] = ["hour", ...(gran() !== "hour" ? ["minute"] : []), ...(gran() === "second" ? ["second"] : []), ...(cycle() === 12 ? ["period"] : [])] as SegName[];
    const names: Record<string, string> = { hour: "Hours", minute: "Minutes", second: "Seconds", period: "AM/PM" };
    const node: HTMLElement = h("div", {
      ...c.attrs("content", { state: () => "open" }), role: "dialog", "aria-label": () => props["aria-label"] ?? "Choose time", id: uid + "-content",
    }, kinds.map(kind => {
      const col: HTMLElement = h("div", {
        ...c.attrs("column", { kind: () => kind }), role: "listbox", "aria-label": names[kind],
        onKeydown: (e: KeyboardEvent) => {
          const opts = Array.from(col.querySelectorAll<HTMLElement>('[role="option"]'));
          const i = opts.indexOf(document.activeElement as HTMLElement);
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const n = opts[Math.min(opts.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)))];
            n?.focus(); n?.click();
          } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            const cols = Array.from(node.querySelectorAll<HTMLElement>('[role="listbox"]'));
            const target = cols[cols.indexOf(col) + (e.key === "ArrowRight" ? 1 : -1)];
            ((target?.querySelector('[aria-selected="true"]') ?? target?.querySelector('[role="option"]')) as HTMLElement | null)?.focus();
          } else if (e.key === "Enter") { e.preventDefault(); setOpen(false); }
        },
      }, columnItems(kind).map(item => h("button", {
        ...c.attrs("option", { selected: item.selected }), type: "button", role: "option",
        "aria-selected": () => String(item.selected()), tabindex: () => (item.selected() ? "0" : "-1"), onClick: () => item.set(),
      }, item.label)));
      return col;
    }));
    return node;
  };

  useLayer({
    open, close: () => setOpen(false), anchor: () => anchor, ui: c.ui, build: buildContent, placement: () => c.get("placement"),
    inside: () => [trigger], returnFocus: () => trigger,
    initialFocus: node => (node.querySelector('[aria-selected="true"]') ?? node.querySelector('[role="option"]')) as HTMLElement | null,
  });

  return h("div", {
    ...forwardProps(props, ["value", "defaultValue", "onValueChange", "open", "defaultOpen", "onOpenChange", "placement", "variant", "size", "hourCycle", "granularity", "minuteStep", "locale", "disabled", "readOnly", "name", "ref", "min", "max", "required", "invalid"]),
    ...c.attrs("root", { disabled, state: () => (open() ? "open" : "closed") }),
    ref: (el: HTMLElement) => { anchor = el; assignRef(props.ref, el); },
  }, [
    h(TimeField, {
      value, onValueChange: (v: string | null) => setValue(v), hourCycle: cycle, granularity: gran, minuteStep: () => c.get("minuteStep"), locale, disabled, readOnly: () => c.get("readOnly"),
      name: props.name, min: () => c.get("min"), max: () => c.get("max"), invalid: () => c.get("invalid"), required: () => c.get("required"),
      "aria-label": () => props["aria-label"], classes: { root: props.classes?.field },
    }),
    h("button", {
      ...c.attrs("trigger", { state: () => (open() ? "open" : "closed") }), type: "button", disabled,
      ref: (el: HTMLElement) => { trigger = el; }, "aria-label": () => props.triggerLabel ?? "Open time picker", "aria-haspopup": "dialog",
      "aria-expanded": () => open(), "aria-controls": () => (open() ? uid + "-content" : undefined),
      onClick: () => setOpen(!open()),
    }, (props.icons?.clock ?? icons.clock)()),
  ]);
}
