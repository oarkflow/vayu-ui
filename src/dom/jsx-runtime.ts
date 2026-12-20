import { h, Fragment } from "./runtime.js";
export { Fragment };
export function jsx(type: any, props: any) {
  const { children, ...rest } = props || {};
  return h(type, rest, children);
}
export const jsxs = jsx;
export const jsxDEV = jsx;
