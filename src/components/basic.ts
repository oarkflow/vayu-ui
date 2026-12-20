// Button, Toggle, Progress, Avatar, Separator — headless.
import {
  h, signal, createEffect, onCleanup, untrack, useComponent, useControllable, forwardProps, read, isBrowser,
} from "./core.js";
import type { JSXChild, JSXEventHandler, JSXValue, VayuComponentBaseProps } from "../core/jsx-types.js";

export interface ButtonProps extends VayuComponentBaseProps {
  as?: "button" | "a";
  href?: string;
  target?: "_self" | "_blank" | "_parent" | "_top";
  rel?: string;
  type?: "button" | "submit" | "reset";
  color?: string;
  loading?: JSXValue<boolean | undefined>;
  tabindex?: number | string;
}
export interface ToggleProps extends VayuComponentBaseProps {
  pressed?: JSXValue<boolean | undefined>;
  defaultPressed?: boolean;
  onPressedChange?: (pressed: boolean) => void;
}
export interface ProgressProps extends VayuComponentBaseProps {
  value?: JSXValue<number | null | undefined>;
  max?: number;
  getValueLabel?: (value: number, max: number) => string;
}
export interface SeparatorProps extends VayuComponentBaseProps {
  orientation?: "horizontal" | "vertical";
  decorative?: boolean;
}
export interface AvatarProps extends VayuComponentBaseProps {
  src?: JSXValue<string | undefined>;
  alt?: JSXValue<string | undefined>;
  delayMs?: number;
  crossOrigin?: "anonymous" | "use-credentials";
}

/**
 * Button. Variants/sizes are data-attributes + theme classes; nothing is styled.
 *   <Button variant="outline" size="sm" loading={saving()} onClick={save}>Save</Button>
 *   <Button as="a" href="/docs">Docs</Button>
 * Props: variant, size, color, disabled, loading, type, as, classes, class.
 * Loading keeps focus (aria-busy + aria-disabled) and blocks clicks.
 */
export function Button(props: ButtonProps) {
  const c = useComponent("Button", props, { type: "button" }, ["variant", "size", "color"]);
  const as: string = untrack(() => c.get("as")) || (props.href !== undefined ? "a" : "button");
  const native = as === "button";
  const disabled = () => !!c.get("disabled");
  const loading = () => !!c.get("loading");
  const blocked = () => disabled() || loading();
  const activate = (e: Event) => { if (blocked()) { e.preventDefault(); e.stopPropagation(); return false; } return true; };
  const attrs: Record<string, any> = {
    ...forwardProps(props, ["variant", "size", "color", "disabled", "loading", "type", "as", "onClick", "onKeyDown", "onKeydown"]),
    ...c.attrs("root", { disabled, loading }),
    "aria-busy": () => (loading() ? "true" : undefined),
    onClick: (e: any) => { if (activate(e)) props.onClick?.(e); },
  };
  if (native) {
    attrs.type = () => c.get("type");
    attrs.disabled = disabled;
    attrs["aria-disabled"] = () => (loading() ? "true" : undefined);
  } else {
    attrs.role = props.role ?? "button";
    attrs.tabindex = () => (disabled() ? "-1" : props.tabindex ?? "0");
    attrs["aria-disabled"] = () => (blocked() ? "true" : undefined);
    attrs.onKeydown = (e: KeyboardEvent) => {
      props.onKeyDown?.(e as Parameters<NonNullable<ButtonProps["onKeyDown"]>>[0]); props.onKeydown?.(e as Parameters<NonNullable<ButtonProps["onKeydown"]>>[0]);
      if (e.defaultPrevented || as === "a" && e.key !== " ") return;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); (e.currentTarget as HTMLElement).click(); }
    };
  }
  return h(as, attrs, props.children);
}

/** Two-state toggle button (aria-pressed). Props: pressed, defaultPressed, onPressedChange. */
export function Toggle(props: ToggleProps) {
  const c = useComponent("Toggle", props, {}, ["variant", "size"]);
  const [pressed, setPressed] = useControllable<boolean>({
    value: () => read(props.pressed), defaultValue: !!read(props.defaultPressed), onChange: v => props.onPressedChange?.(v),
  });
  const disabled = () => !!c.get("disabled");
  return h("button", {
    ...forwardProps(props, ["variant", "size", "disabled", "pressed", "defaultPressed", "onPressedChange", "onClick"]),
    ...c.attrs("root", { state: () => (pressed() ? "on" : "off"), disabled }),
    type: "button", disabled,
    "aria-pressed": () => pressed(),
    onClick: (e: any) => { props.onClick?.(e); if (!e.defaultPrevented && !disabled()) setPressed(p => !p); },
  }, props.children);
}

/**
 * Progress bar. value=null/undefined => indeterminate.
 * Parts: root (role=progressbar) + indicator. CSS var --progress (0-100) is set on the root.
 */
export function Progress(props: ProgressProps) {
  const c = useComponent("Progress", props, { max: 100 }, ["variant", "size"]);
  const max = () => Number(c.get("max")) || 100;
  const value = () => { const v = read(props.value); return v == null || Number.isNaN(Number(v)) ? null : Math.min(Math.max(Number(v), 0), max()); };
  const percent = () => { const v = value(); return v == null ? null : (v / max()) * 100; };
  const state = () => (value() == null ? "indeterminate" : value()! >= max() ? "complete" : "loading");
  const label = () => { const f = props.getValueLabel; const v = value(); return f && v != null ? f(v, max()) : undefined; };
  return h("div", {
    ...forwardProps(props, ["value", "max", "variant", "size", "getValueLabel"]),
    ...c.attrs("root", { state }),
    role: "progressbar", "aria-valuemin": "0", "aria-valuemax": () => String(max()),
    "aria-valuenow": () => (value() == null ? undefined : String(value())),
    "aria-valuetext": label,
    style: () => (percent() == null ? undefined : `--progress:${percent()}`),
  }, [h("div", {
    ...c.attrs("indicator", { state }),
    style: () => (percent() == null ? undefined : `width:${percent()}%`),
  }), props.children]);
}

/** Separator. decorative=true removes it from the accessibility tree. */
export function Separator(props: SeparatorProps) {
  const c = useComponent("Separator", props, { orientation: "horizontal" }, ["variant"]);
  const decorative = () => !!c.get("decorative");
  return h("div", {
    ...forwardProps(props, ["orientation", "decorative", "variant"]),
    ...c.attrs("root", { orientation: () => c.get("orientation") }),
    role: () => (decorative() ? "none" : "separator"),
    "aria-orientation": () => (!decorative() && c.get("orientation") === "vertical" ? "vertical" : undefined),
  });
}

/**
 * Avatar with image + fallback. The fallback (children) renders until the
 * image loads, or forever if it fails; `delayMs` avoids flashing it.
 */
export function Avatar(props: AvatarProps) {
  const c = useComponent("Avatar", props, { delayMs: 0 }, ["size", "variant"]);
  const status = signal<"idle" | "loading" | "loaded" | "error">("idle");
  const delayed = signal(c.get("delayMs") === 0);
  if (isBrowser()) {
    createEffect(() => {
      const src = read(props.src);
      if (!src) { status.set("error"); return; }
      status.set("loading");
      const img = new Image();
      img.onload = () => status.set("loaded");
      img.onerror = () => status.set("error");
      if (props.crossOrigin) img.crossOrigin = props.crossOrigin;
      img.src = src;
      onCleanup(() => { img.onload = img.onerror = null; });
    });
    const delay = Number(untrack(() => c.get("delayMs")));
    if (delay > 0) { const t = setTimeout(() => delayed.set(true), delay); onCleanup(() => clearTimeout(t)); }
  }
  return h("span", {
    ...forwardProps(props, ["src", "alt", "size", "variant", "delayMs", "crossOrigin"]),
    ...c.attrs("root", { status: () => status() }),
  }, [
    h("img", {
      ...c.attrs("image"), alt: () => read(props.alt) ?? "", src: () => (status() === "loaded" ? read(props.src) : undefined),
      hidden: () => status() !== "loaded",
    }),
    () => (status() === "loaded" || !delayed() ? null : h("span", c.attrs("fallback"), props.children)),
  ]);
}
