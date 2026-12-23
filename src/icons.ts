// Shared by the generated packs and custom SVG trees. No JSX transform or
// React runtime is needed to render these components.
import { createContext, createEffect, createUniqueId, useContext } from "./core/reactive.js";
import { applyProp, h, insert, template } from "./dom/runtime.js";

type Value<T> = T | (() => T);
type Attributes = Record<string, unknown>;
export interface IconTree {
  tag: string;
  attr: Record<string, string | number>;
  child: readonly IconTree[];
}
export interface IconDefaults {
  size?: Value<number | string>;
  color?: Value<string>;
  className?: Value<string>;
  style?: Value<string | Record<string, string | number | undefined>>;
  attr?: Attributes;
}
export interface IconProps extends IconDefaults {
  width?: Value<number | string>;
  height?: Value<number | string>;
  class?: Value<string>;
  title?: Value<string | undefined>;
  decorative?: Value<boolean>;
  strokeWidth?: Value<number | string>;
  stroke?: Value<string>;
  fill?: Value<string>;
  ref?: ((svg: SVGSVGElement) => void) | { current: SVGSVGElement | null };
  onClick?: (event: MouseEvent) => void;
  "aria-label"?: Value<string>;
  "aria-labelledby"?: Value<string>;
  "aria-hidden"?: Value<boolean | "true" | "false">;
  [attribute: string]: unknown;
}
export type IconBaseProps = IconProps;
export type IconType = (props?: IconProps) => any;
export const IconContext = createContext<IconDefaults>({});

const ns = "http://www.w3.org/2000/svg";
const special = new Set(["size", "attr", "class", "className", "style", "title", "children",
  "decorative", "innerHTML", "textContent", "key", "icon"]);
const svgAttr = /^(?:stroke[A-Z]|fill[A-Z]|clip[A-Z]|stop[A-Z]|enableBackground|colorInterpolation|vectorEffect|paintOrder|shapeRendering)/;
function attribute(name: string) {
  if (name === "tabIndex") return "tabindex";
  return svgAttr.test(name) ? name.replace(/[A-Z]/g, ch => "-" + ch.toLowerCase()) : name;
}
function read(value: unknown): any {
  return typeof value === "function" ? value() : value;
}

export function renderIcon(tree: IconTree, props: IconProps = {}) {
  const defaults = useContext(IconContext);
  const server = typeof document === "undefined";
  let prefix: string;
  const localId = (id: string) => (prefix ??= createUniqueId("vayu-icon")) + "-" + id;
  function attributes(source: IconTree["attr"]) {
    const result: Attributes = {};
    for (const [name, value] of Object.entries(source)) {
      result[attribute(name)] = name === "id" ? localId(String(value))
        : typeof value === "string" && value.includes("url(#")
          ? value.replace(/url\(#([^)]+)\)/g, (_, id) => "url(#" + localId(id) + ")") : value;
    }
    return result;
  }
  function geometry(node: IconTree): any {
    const attrs = attributes(node.attr);
    if (server) return h(node.tag, attrs, node.child.map(geometry));
    // Explicit namespaces also cover filter primitives, masks and gradients.
    const el = document.createElementNS(ns, node.tag);
    for (const [key, value] of Object.entries(attrs)) applyProp(el, key, value);
    for (const child of node.child) el.appendChild(geometry(child));
    return el;
  }

  const attrs: Attributes = {
    xmlns: ns, fill: "currentColor", stroke: "currentColor", "stroke-width": 0,
    focusable: "false", "data-slot": "icon", ...attributes(tree.attr),
  };
  // Source packs sometimes provide conflicting decorative defaults.
  delete attrs.role;
  delete attrs["aria-hidden"];
  const title = () => read(props.title);
  const label = () => read(props["aria-label"]) ?? (read(props["aria-labelledby"]) ? undefined : title() || undefined);
  const decorative = () => read(props.decorative) ?? !(label() || read(props["aria-labelledby"]));
  const size = () => read(props.size) ?? read(defaults.size) ?? "1em";
  attrs.width = () => read(props.width) ?? size();
  attrs.height = () => read(props.height) ?? size();
  attrs["aria-hidden"] = () => decorative() ? "true" : undefined;
  attrs.role = () => decorative() ? undefined : "img";
  attrs["aria-label"] = () => decorative() ? undefined : label();
  if (defaults.color != null || "color" in props) attrs.color = () => read(props.color) ?? read(defaults.color);
  if (defaults.className || "class" in props || "className" in props) {
    attrs.class = () => [read(defaults.className), read(props.class), read(props.className)].filter(Boolean).join(" ");
  }
  // Align the icon optically with surrounding text. Merge the default before
  // context and instance styles so callers can still choose their own layout.
  attrs.style = () => {
    const base = read(defaults.style), own = read(props.style);
    if ((base == null || typeof base === "object") && (own == null || typeof own === "object")) {
      return { verticalAlign: "-0.125em", ...(base || {}), ...(own || {}) };
    }
    return own ?? base ?? { verticalAlign: "-0.125em" };
  };
  for (const source of [defaults.attr, props.attr, props]) {
    if (!source) continue;
    for (const name of Object.keys(source)) {
      if (special.has(name) || (source === props && ["width", "height", "color", "aria-label"].includes(name))) continue;
      const key = attribute(name);
      // Compiled JSX uses getters. Read them inside the binding, while
      // leaving refs and listeners as functions for applyProp.
      if (name === "ref" || /^on[A-Z]/.test(name)) attrs[key] = source[name];
      else attrs[key] = () => {
        const value = read(source[name]);
        return key === "focusable" && typeof value === "boolean" ? String(value) : value;
      };
    }
  }
  const children = tree.child.map(geometry);
  if (server) {
    if (title()) children.unshift(h("title", null, String(title())));
    return h("svg", attrs, children, props.children);
  }
  // template() claims an existing server SVG when hydrating.
  const svg: SVGSVGElement = template("<svg></svg>", true);
  svg.replaceChildren(...children);
  for (const name of svg.getAttributeNames()) if (!(name in attrs)) svg.removeAttribute(name);
  for (const [key, value] of Object.entries(attrs)) applyProp(svg, key, value);
  if ("title" in props || svg.firstElementChild?.localName === "title") {
    const el = document.createElementNS(ns, "title");
    createEffect(() => {
      const text = title();
      if (!text) { el.remove(); return; }
      el.textContent = String(text);
      if (el.parentNode !== svg) svg.prepend(el);
    });
  }
  if ("children" in props) insert(svg, props.children);
  return svg;
}

/** Build a reusable component from a trusted SVG tree. */
export function GenIcon(tree: IconTree): IconType {
  return props => renderIcon(tree, props);
}
export const createIcon = GenIcon;
export const IconBase = GenIcon({ tag: "svg", attr: { viewBox: "0 0 24 24" }, child: [] });
export function Icon(props: IconProps & { icon: IconType }) {
  return props.icon(props);
}
