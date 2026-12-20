import { setupDom } from "./dom.js";
import { mount } from "../../dist/index.js";

export function setup() {
  const win = setupDom();
  globalThis.Image = win.Image;
  globalThis.HTMLInputElement = win.HTMLInputElement;
  document.body.innerHTML = "";
  document.body.style.overflow = "";
  return win;
}
export const wait = (ms = 0) => new Promise(r => setTimeout(r, ms));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const press = (el, key, init = {}) => {
  const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  el.dispatchEvent(e);
  return e;
};
export const click = el => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
export const pointerdown = el => el.dispatchEvent(new Event("pointerdown", { bubbles: true }));
export function render(fn) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const dispose = mount(fn, host);
  return { host, dispose };
}

/** Type into an <input>: set the value and fire an input event. */
export function typeInto(input, text) {
  input.value = text;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}
export const blur = el => el.dispatchEvent(new Event("blur"));
export const focusOut = (el, related = null) => {
  const e = new Event("focusout", { bubbles: true });
  Object.defineProperty(e, "relatedTarget", { value: related });
  el.dispatchEvent(e);
};
export const pointer = (el, type, init = {}) => el.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...init }), { pointerId: 1 }));
