// KitProvider: scopes the styled kit (vayu-ui/kit.css) to a subtree and applies theme tokens.
//
//   <KitProvider theme="system" radius="0.75rem" accent="#7c3aed">…app…</KitProvider>
//
// It renders a [data-vayu-kit] wrapper AND a body-level portal root with the same attributes, so
// dialogs, popovers, menus and toasts (which render outside the tree) are styled and themed too.
import { h, signal, createEffect, onCleanup, UIProvider, forwardProps, read, isBrowser, type UIConfig } from "./core.js";

/** Derive a readable foreground (black/white) for a hex accent colour. */
function readableOn(hex: string): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "#ffffff";
  const v = m[1].length === 3 ? m[1].split("").map(c => c + c).join("") : m[1];
  const [r, g, b] = [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "#0f172a" : "#ffffff";
}

/**
 * Props: theme ("light" | "dark" | "system"; omit to follow a `.dark` ancestor), radius (CSS length), accent (hex: sets
 * --vk-primary, --vk-ring and a readable foreground), tokens ({ "--vk-border": "#ddd", … } overrides), config (extra UIConfig),
 * class / className, as. Any other props are forwarded to the wrapper element.
 */
export function KitProvider(props: any) {
  const system = signal(false);
  if (isBrowser() && typeof matchMedia === "function") {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    system.set(mq.matches);
    const on = (e: MediaQueryListEvent) => system.set(e.matches);
    mq.addEventListener?.("change", on);
    onCleanup(() => mq.removeEventListener?.("change", on));
  }
  const theme = (): string | undefined => {
    const t = read(props.theme);
    return t === "system" ? (system() ? "dark" : "light") : t;
  };
  const vars = (): string => {
    const out: Record<string, string> = { ...(read(props.tokens) || {}) };
    const radius = read(props.radius), accent = read(props.accent);
    if (radius) out["--vk-radius"] = radius;
    if (accent) { out["--vk-primary"] = accent; out["--vk-ring"] = accent; out["--vk-primary-fg"] = readableOn(accent); out["--vk-accent-fg"] = accent; }
    return Object.entries(out).map(([k, v]) => `${k}:${v}`).join(";");
  };

  let portalRoot: HTMLElement | null = null;
  if (isBrowser()) {
    portalRoot = document.createElement("div");
    portalRoot.setAttribute("data-vayu-kit", "");
    portalRoot.setAttribute("data-slot", "portal-root");
    document.body.appendChild(portalRoot);
    createEffect(() => {
      const t = theme(), v = vars();
      if (t) portalRoot!.setAttribute("data-theme", t); else portalRoot!.removeAttribute("data-theme");
      portalRoot!.style.cssText = v;
    });
    onCleanup(() => portalRoot?.remove());
  }

  const config: UIConfig = { portalContainer: () => portalRoot, ...(read(props.config) || {}) };
  return UIProvider({
    config,
    get children() {
      return h(props.as || "div", {
        ...forwardProps(props, ["theme", "radius", "accent", "tokens", "config", "as"]),
        "data-vayu-kit": "", "data-theme": theme, style: vars,
        class: () => [read(props.class), read(props.className)].filter(Boolean).join(" ") || undefined,
      }, props.children);
    },
  } as any);
}
