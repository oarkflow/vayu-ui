// Vayu UI testing utilities (framework-agnostic, no dependencies).
import { mount, createComponent } from "../dom/runtime.js";

let containers: any = [];

export function render(component: any, props: any = {}) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const dispose = mount(() => createComponent(component, props), container);
  containers.push({ container, dispose });
  return {
    container,
    unmount: () => { dispose(); container.remove(); },
    rerender: () => {},
    getByText: (text: any) => getByText(container, text),
    queryByText: (text: any) => queryByText(container, text),
    getByRole: (role: any, opts: any) => getByRole(container, role, opts),
  };
}

export function cleanup() {
  for (const { container, dispose } of containers) { dispose(); container.remove(); }
  containers = [];
}

export function queryByText(root: any, text: any) {
  const walker = document.createTreeWalker(root, 4 /* SHOW_TEXT */);
  let node;
  while ((node = walker.nextNode())) {
    if ((node.textContent || "").trim() === text || (node.textContent || "").includes(text)) {
      return node.parentElement;
    }
  }
  return null;
}
export function getByText(root: any, text: any) {
  const el = queryByText(root, text);
  if (!el) throw new Error(`Unable to find element with text: ${text}\n${root.innerHTML}`);
  return el;
}
export function getByRole(root: any, role: any, options: any = {}) {
  const els = root.querySelectorAll(`[role="${role}"]${role === "button" ? ", button" : ""}${role === "link" ? ", a[href]" : ""}${role === "textbox" ? ", input:not([type=checkbox]):not([type=radio]), textarea" : ""}`);
  for (const el of els) {
    if (!options.name || el.textContent.trim() === options.name || el.getAttribute("aria-label") === options.name) return el;
  }
  throw new Error(`Unable to find role=${role}${options.name ? ` name=${options.name}` : ""}\n${root.innerHTML}`);
}

export const fireEvent = {
  click: (el: any) => el.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true })),
  input: (el: any, value: any) => {
    el.value = value;
    el.dispatchEvent(new window.Event("input", { bubbles: true }));
  },
  change: (el: any, value: any) => {
    if (value !== undefined) el.value = value;
    el.dispatchEvent(new window.Event("change", { bubbles: true }));
  },
  submit: (el: any) => el.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })),
  keyDown: (el: any, key: any) => el.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true })),
};

export async function waitFor(fn: any, { timeout = 1000, interval = 10 }: any = {}) {
  const start = Date.now();
  for (;;) {
    try { return fn(); } catch (err: any) {
      if (Date.now() - start > timeout) throw err;
      await new Promise((r: any) => setTimeout(r, interval));
    }
  }
}
