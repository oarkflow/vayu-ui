// Slider: single value or multi-thumb range. Keyboard (arrows, Page, Home/End), pointer drag with
// capture, step snapping, min distance between thumbs, marks, RTL/vertical/inverted, form inputs.
import {
  h, signal, createEffect, untrack, useComponent, useControllable, forwardProps, read, isBrowser, isRtl, assignRef, useId,
} from "./core.js";

/** Decimal places of a step, so 0.1 steps do not accumulate float noise. */
const decimals = (n: number) => { const s = String(n); const i = s.indexOf("."); return i < 0 ? 0 : s.length - i - 1; };
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Snap to the nearest step from `min`, clamped to [min, max]. */
export function snapValue(value: number, min: number, max: number, step: number): number {
  const p = Math.max(decimals(step), decimals(min));
  // toFixed guards ties that float error pushes below .5 (0.35 / 0.1 === 3.4999999999999996).
  const snapped = Math.round(Number(((value - min) / step).toFixed(8))) * step + min;
  return clamp(Number(snapped.toFixed(p)), min, max);
}
/** Pointer position -> raw value. `ratio` is 0..1 along the track in value direction. */
export function valueFromRatio(ratio: number, min: number, max: number, step: number): number {
  return snapValue(min + clamp(ratio, 0, 1) * (max - min), min, max, step);
}
/** Replace thumb `index`, keeping order and `minGap` between neighbours. */
export function setThumb(values: number[], index: number, next: number, min: number, max: number, minGap: number): number[] {
  const lo = index === 0 ? min : values[index - 1] + minGap;
  const hi = index === values.length - 1 ? max : values[index + 1] - minGap;
  const out = values.slice();
  out[index] = clamp(next, lo, Math.max(lo, hi));
  return out;
}

export interface SliderMark { value: number; label?: any }

/**
 * Props: value|defaultValue|onValueChange (number | number[]), onValueCommit, min, max, step, minStepsBetweenThumbs,
 * orientation, inverted, disabled, name, marks (true | number[] | {value,label}[]), getAriaLabel(index), getValueText(value, index).
 * A number value renders one thumb; an array renders one per entry (range slider).
 * Slots: root track range thumb marks mark label.
 */
export function Slider(props: any) {
  const c = useComponent("Slider", props, { min: 0, max: 100, step: 1, orientation: "horizontal", minStepsBetweenThumbs: 0 }, ["variant", "size"]);
  const range = Array.isArray(untrack(() => read(props.value) ?? read(props.defaultValue)));
  const min = () => Number(c.get("min")), max = () => Number(c.get("max")), step = () => Math.max(Number(c.get("step")) || 1, Number.EPSILON);
  const minGap = () => Number(c.get("minStepsBetweenThumbs")) * step();
  const normalize = (v: any): number[] => (Array.isArray(v) ? v : [v ?? min()]).map((n: number) => snapValue(Number(n), min(), max(), step()));
  const [values, setValues] = useControllable<number[]>({
    value: () => { const v = read(props.value); return v === undefined ? undefined : normalize(v); },
    defaultValue: normalize(read(props.defaultValue) ?? (range ? [min(), max()] : min())),
    onChange: v => props.onValueChange?.(range ? v : v[0]),
  });
  const orientation = (): "horizontal" | "vertical" => c.get("orientation");
  const vertical = () => orientation() === "vertical";
  const disabled = () => !!c.get("disabled");
  const flipped = () => !!c.get("inverted") !== (!vertical() && isRtl());
  const pct = (v: number) => ((v - min()) / (max() - min() || 1)) * 100;
  const dragging = signal<number | null>(null);
  const uid = useId("slider");
  let track: HTMLElement | null = null;
  const thumbEls: HTMLElement[] = [];

  const commit = () => props.onValueCommit?.(range ? untrack(values) : untrack(values)[0]);
  const ratioFromEvent = (e: PointerEvent) => {
    const r = track!.getBoundingClientRect();
    let ratio = vertical() ? 1 - (e.clientY - r.top) / (r.height || 1) : (e.clientX - r.left) / (r.width || 1);
    if (flipped()) ratio = 1 - ratio;
    return ratio;
  };
  const nearest = (v: number) => {
    const vs = untrack(values);
    let best = 0;
    for (let i = 1; i < vs.length; i++) if (Math.abs(vs[i] - v) < Math.abs(vs[best] - v) || (Math.abs(vs[i] - v) === Math.abs(vs[best] - v) && v > vs[best])) best = i;
    return best;
  };
  const moveTo = (index: number, value: number) => {
    const next = setThumb(untrack(values), index, snapValue(value, min(), max(), step()), min(), max(), minGap());
    setValues(next);
  };

  const onPointerDown = (e: PointerEvent) => {
    if (disabled() || e.button !== 0 || !track) return;
    const raw = min() + clamp(ratioFromEvent(e), 0, 1) * (max() - min());
    const fromThumb = (e.target as HTMLElement).closest?.("[role=slider]") as HTMLElement | null;
    const index = fromThumb ? thumbEls.indexOf(fromThumb) : nearest(raw);
    if (index < 0) return;
    e.preventDefault();
    dragging.set(index);
    if (!fromThumb) moveTo(index, raw);
    thumbEls[index]?.focus({ preventScroll: true });
    try { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); } catch { /* synthetic events */ }
  };
  const onPointerMove = (e: PointerEvent) => {
    const i = untrack(dragging);
    if (i == null || !track) return;
    moveTo(i, min() + clamp(ratioFromEvent(e), 0, 1) * (max() - min()));
  };
  const endDrag = () => { if (untrack(dragging) != null) { dragging.set(null); commit(); } };

  const onKey = (index: number) => (e: KeyboardEvent) => {
    if (disabled() || e.altKey || e.ctrlKey || e.metaKey) return;
    const cur = untrack(values)[index];
    const dirSign = (k: string) => {
      if (k === "ArrowRight") return vertical() ? 0 : (flipped() ? -1 : 1);
      if (k === "ArrowLeft") return vertical() ? 0 : (flipped() ? 1 : -1);
      if (k === "ArrowUp") return flipped() && vertical() ? -1 : 1;
      if (k === "ArrowDown") return flipped() && vertical() ? 1 : -1;
      return 0;
    };
    let next: number | null = null;
    const big = Math.max(step(), (max() - min()) / 10);
    if (e.key.startsWith("Arrow")) { const s = dirSign(e.key); if (s) next = cur + s * step() * (e.shiftKey ? 10 : 1); }
    else if (e.key === "PageUp") next = cur + big;
    else if (e.key === "PageDown") next = cur - big;
    else if (e.key === "Home") next = min();
    else if (e.key === "End") next = max();
    if (next == null) return;
    e.preventDefault();
    moveTo(index, next);
    commit();
  };

  const markList = (): SliderMark[] => {
    const m = read(props.marks);
    if (!m) return [];
    if (m === true) { const out: SliderMark[] = []; for (let v = min(); v <= max() + 1e-9; v += step()) out.push({ value: snapValue(v, min(), max(), step()) }); return out; }
    return (m as any[]).map(x => (typeof x === "number" ? { value: x } : x));
  };
  const posStyle = (v: number) => {
    const p = flipped() ? 100 - pct(v) : pct(v);
    return vertical() ? `bottom:${p}%` : `left:${p}%`;
  };
  const rangeStyle = () => {
    const vs = values();
    const lo = range ? pct(vs[0]) : 0, hi = pct(vs[vs.length - 1]);
    const [a, b] = flipped() ? [100 - hi, 100 - lo] : [lo, hi];
    return vertical() ? `bottom:${a}%;height:${b - a}%` : `left:${a}%;width:${b - a}%`;
  };
  const label = (i: number) => (props.getAriaLabel ? props.getAriaLabel(i) : props["aria-label"] ? (range ? `${props["aria-label"]} ${i === 0 ? "minimum" : i === values().length - 1 ? "maximum" : i + 1}` : props["aria-label"]) : undefined);

  const thumbs = values().map((_, i) => h("span", {
    ...c.attrs("thumb", { dragging: () => dragging() === i, disabled }),
    ref: (el: HTMLElement) => { thumbEls[i] = el; },
    role: "slider", tabindex: () => (disabled() ? "-1" : "0"), "data-index": String(i),
    "aria-valuemin": () => String(i === 0 ? min() : values()[i - 1] + minGap()),
    "aria-valuemax": () => String(i === values().length - 1 ? max() : values()[i + 1] - minGap()),
    "aria-valuenow": () => String(values()[i]), "aria-orientation": orientation,
    "aria-valuetext": () => (props.getValueText ? props.getValueText(values()[i], i) : undefined),
    "aria-label": () => label(i), "aria-labelledby": () => (props["aria-labelledby"]), "aria-disabled": () => (disabled() ? "true" : undefined),
    style: () => posStyle(values()[i]), onKeydown: onKey(i),
  }));

  return h("div", {
    ...forwardProps(props, ["value", "defaultValue", "onValueChange", "onValueCommit", "min", "max", "step", "minStepsBetweenThumbs", "orientation", "inverted", "disabled", "name", "marks", "getAriaLabel", "getValueText", "variant", "size", "ref", "aria-label", "aria-labelledby"]),
    ...c.attrs("root", { orientation, disabled, dragging: () => dragging() != null }),
    ref: (el: HTMLElement) => assignRef(props.ref, el), id: () => read(props.id) ?? uid,
    onPointerdown: onPointerDown, onPointermove: onPointerMove, onPointerup: endDrag, onPointercancel: endDrag,
    style: "touch-action:none",
  }, [
    h("span", { ...c.attrs("track", { orientation }), ref: (el: HTMLElement) => { track = el; }, style: "position:relative" }, [
      h("span", { ...c.attrs("range"), style: rangeStyle }),
      ...thumbs,
    ]),
    () => (markList().length ? h("span", c.attrs("marks"), markList().map(m => h("span", {
      ...c.attrs("mark", { active: () => { const vs = values(); return range ? m.value >= vs[0] && m.value <= vs[vs.length - 1] : m.value <= vs[0]; } }),
      style: posStyle(m.value), "data-value": String(m.value),
    }, m.label ?? null))) : null),
    ...(isBrowser() && read(props.name) !== undefined ? values().map((_, i) => h("input", { type: "hidden", name: () => read(props.name), value: () => String(values()[i]) })) : []),
  ]);
}
