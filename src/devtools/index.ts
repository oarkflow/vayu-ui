// Vayu UI devtools overlay: named signals, route, and store inspection.
// Development only — do not ship to production.
import { __namedSignals } from "../core/reactive.js";
import { h } from "../dom/runtime.js";
import { listStores, getStore } from "../state/store.js";

export function mountDevtools(options: any = {}) {
  const panel = h("div", {
    style: "position:fixed;right:12px;bottom:12px;z-index:99999;background:#111;color:#eee;" +
      "font:12px/1.5 monospace;padding:10px 12px;border-radius:8px;max-width:340px;" +
      "max-height:50vh;overflow:auto;box-shadow:0 4px 24px rgba(0,0,0,.4)",
  });
  const title = h("div", { style: "font-weight:bold;margin-bottom:6px" }, "Vayu UI devtools");
  const body = h("pre", { style: "margin:0;white-space:pre-wrap" });
  panel.append(title, body);
  document.body.appendChild(panel);
  const render = () => {
    const lines: any = [];
    if (options.router) {
      lines.push(`route: ${options.router.location.peek().path}`);
      lines.push(`params: ${JSON.stringify(options.router.params.peek())}`);
    }
    for (const [name, sig] of __namedSignals) {
      try { lines.push(`${name}: ${JSON.stringify(sig.peek())}`); } catch {}
    }
    for (const id of listStores()) {
      const store = getStore(id);
      if (store?.$state) lines.push(`store ${id}: ${JSON.stringify(store.$state)}`);
    }
    body.textContent = lines.join("\n") || "(no named signals, router, or stores)";
  };
  render();
  const timer = setInterval(render, options.interval || 500);
  return () => { clearInterval(timer); panel.remove(); };
}
