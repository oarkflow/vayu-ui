import type { ReadonlySignal } from "./reactive.js";

/** Values accepted by Vayu's fine-grained JSX runtime. */
export type JSXValue<T> = T | ReadonlySignal<T> | (() => T);
export type JSXClassValue = string | number | false | null | undefined | readonly JSXClassValue[] | { readonly [className: string]: unknown };
export type JSXChild = string | number | boolean | null | undefined | Node | ReadonlySignal<JSXChild> | (() => JSXChild) | readonly JSXChild[] |
  { readonly __vayuDynamic: boolean; readonly fn: (...args: never[]) => unknown } |
  { readonly __vayuMatch: boolean; readonly when: unknown; readonly children: unknown } |
  Promise<JSXChild | (() => JSXChild)>;
export type JSXStyle = string | Partial<CSSStyleDeclaration> & Record<`--${string}`, string | number | undefined>;
export type JSXEventHandler<E extends Event, T extends HTMLElement = HTMLElement> = (event: Omit<E, "currentTarget" | "target"> & { currentTarget: T & { disabled?: boolean; value?: string }; target: EventTarget & T }) => void;

export interface JSXBaseAttributes {
  children?: JSXChild;
  id?: JSXValue<string | undefined>;
  class?: JSXValue<string | undefined>;
  className?: JSXValue<string | undefined>;
  style?: JSXValue<JSXStyle | undefined>;
  title?: JSXValue<string | undefined>;
  role?: JSXValue<string | undefined>;
  tabIndex?: JSXValue<number | undefined>;
  tabindex?: JSXValue<number | string | undefined>;
  hidden?: JSXValue<boolean | undefined>;
  slot?: string;
  part?: string;
  dir?: "ltr" | "rtl" | "auto";
  lang?: string;
  draggable?: boolean;
  spellCheck?: boolean;
  contentEditable?: boolean | "true" | "false" | "plaintext-only";
  accessKey?: string;
  onClick?: JSXEventHandler<MouseEvent>;
  onclick?: JSXEventHandler<MouseEvent>;
  onDblClick?: JSXEventHandler<MouseEvent>;
  onMouseDown?: JSXEventHandler<MouseEvent>;
  onMouseUp?: JSXEventHandler<MouseEvent>;
  onMouseEnter?: JSXEventHandler<MouseEvent>;
  onMouseLeave?: JSXEventHandler<MouseEvent>;
  onPointerDown?: JSXEventHandler<PointerEvent>;
  onPointerUp?: JSXEventHandler<PointerEvent>;
  onKeyDown?: JSXEventHandler<KeyboardEvent>;
  onKeydown?: JSXEventHandler<KeyboardEvent>;
  onKeyUp?: JSXEventHandler<KeyboardEvent>;
  onInput?: JSXEventHandler<InputEvent>;
  onChange?: JSXEventHandler<Event>;
  onSubmit?: JSXEventHandler<SubmitEvent>;
  onFocus?: JSXEventHandler<FocusEvent>;
  onBlur?: JSXEventHandler<FocusEvent>;
  onReset?: JSXEventHandler<Event>;
  onScroll?: JSXEventHandler<Event>;
  onLoad?: JSXEventHandler<Event>;
  onError?: JSXEventHandler<Event>;
  ref?: ((element: HTMLElement | SVGElement) => void) | { current: HTMLElement | SVGElement | null };
  [attribute: `data-${string}`]: string | number | boolean | undefined;
  [attribute: `aria-${string}`]: string | number | boolean | undefined;
}

export interface JSXInputAttributes {
  type?: "button" | "checkbox" | "color" | "date" | "datetime-local" | "email" | "file" | "hidden" | "month" | "number" | "password" | "radio" | "range" | "reset" | "search" | "submit" | "tel" | "text" | "time" | "url" | "week";
  name?: string;
  value?: JSXValue<string | number | readonly string[] | undefined>;
  checked?: JSXValue<boolean | undefined>;
  disabled?: JSXValue<boolean | undefined>;
  readOnly?: boolean;
  required?: boolean;
  multiple?: boolean;
  min?: string | number;
  max?: string | number;
  step?: string | number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  placeholder?: string;
  autoComplete?: string;
  inputMode?: "none" | "text" | "tel" | "url" | "email" | "numeric" | "decimal" | "search";
  accept?: string;
  src?: string;
  alt?: string;
  rows?: number;
  cols?: number;
  defaultValue?: string | number;
  defaultChecked?: boolean;
  onChange?: JSXEventHandler<Event>;
}

export interface JSXSVGAttributes {
  viewBox?: string;
  xmlns?: string;
  width?: string | number;
  height?: string | number;
  fill?: string;
  stroke?: string;
  strokeWidth?: string | number;
  strokeLinecap?: "butt" | "round" | "square";
  strokeLinejoin?: "arcs" | "bevel" | "miter" | "miter-clip" | "round";
  d?: string;
  cx?: string | number;
  cy?: string | number;
  r?: string | number;
  x?: string | number;
  y?: string | number;
  x1?: string | number;
  x2?: string | number;
  y1?: string | number;
  y2?: string | number;
  points?: string;
  rx?: string | number;
  ry?: string | number;
  opacity?: string | number;
  preserveAspectRatio?: string;
  focusable?: boolean | "true" | "false";
}

type TagAttributes<K extends string> = JSXBaseAttributes &
  (K extends "input" ? JSXInputAttributes : {}) &
  (K extends "textarea" ? Omit<JSXInputAttributes, "type" | "checked" | "defaultChecked"> : {}) &
  (K extends "button" ? { type?: "button" | "submit" | "reset"; disabled?: JSXValue<boolean | undefined>; name?: string; value?: string | number } : {}) &
  (K extends "a" ? { href?: string; target?: "_self" | "_blank" | "_parent" | "_top"; rel?: string; download?: string | boolean } : {}) &
  (K extends "img" ? { src?: string; alt?: string; width?: number | string; height?: number | string; loading?: "eager" | "lazy"; decoding?: "async" | "auto" | "sync" } : {}) &
  (K extends "form" ? { action?: string; method?: "get" | "post"; encType?: string; noValidate?: boolean } : {}) &
  (K extends "label" ? { htmlFor?: string } : {}) &
  (K extends "select" ? { name?: string; value?: JSXValue<string | readonly string[] | undefined>; disabled?: boolean; required?: boolean; multiple?: boolean } : {}) &
  (K extends "option" ? { value?: string | number; selected?: boolean; disabled?: boolean; label?: string } : {});

export type JSXIntrinsicElements = {
  [K in keyof HTMLElementTagNameMap]: TagAttributes<K & string>
} & {
  [K in keyof SVGElementTagNameMap]: JSXBaseAttributes & JSXSVGAttributes
} & {
  Fragment: { children?: JSXChild };
};

/** Props shared by Vayu's headless components. Component-specific options are added by each component. */
export interface VayuComponentBaseProps {
  children?: JSXChild;
  id?: JSXValue<string | undefined>;
  class?: JSXValue<string | undefined>;
  className?: JSXValue<string | undefined>;
  classes?: Record<string, JSXClassValue | ((state: Record<string, unknown>) => JSXClassValue)>;
  variant?: string;
  size?: string;
  role?: string;
  disabled?: JSXValue<boolean | undefined>;
  ref?: ((element: HTMLElement) => void) | { current: HTMLElement | null };
  onClick?: JSXEventHandler<MouseEvent>;
  onKeyDown?: JSXEventHandler<KeyboardEvent>;
  onKeydown?: JSXEventHandler<KeyboardEvent>;
  [attribute: `data-${string}`]: string | number | boolean | undefined;
  [attribute: `aria-${string}`]: string | number | boolean | undefined;
}

