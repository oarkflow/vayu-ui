// Document head management: title, meta, link, html attributes.
//
//   useHead({ title: "Users", meta: [{ name: "description", content: "…" }] });
//   useHead(() => ({ title: `User ${id()}` }));   // reactive
//
// Client: tags are created/updated in <head> and removed when the owning
// component is disposed (route change). Last writer wins for title.
// Server: entries are collected per render; call renderPage() and inject
// `head` into your document template.
import { createEffect, onCleanup, useContext, renderScope } from "../core/reactive.js";
import { isSafeAttr } from "../core/security.js";

export interface HeadTag { [attr: string]: string | boolean | undefined }
export interface HeadInput {
  title?: string;
  titleTemplate?: string;           // "%s | My App"
  meta?: HeadTag[];
  link?: HeadTag[];
  htmlAttrs?: Record<string, string>;
}
type HeadSource = HeadInput | (() => HeadInput);

const HEAD_KEY = Symbol.for("vayu.head");
const ATTR = "data-vayu-head";

function resolve(source: HeadSource): HeadInput {
  return typeof source === "function" ? source() : source;
}
function applyTemplate(input: HeadInput, template?: string) {
  const tpl = input.titleTemplate ?? template;
  return input.title != null && tpl ? tpl.replace("%s", input.title) : input.title;
}

// ---- server collection ----------------------------------------------------
function esc(s: unknown) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function tagHtml(name: string, tag: HeadTag) {
  let attrs = "";
  for (const [k, v] of Object.entries(tag)) {
    if (v === undefined || v === false || !isSafeAttr(k, v)) continue;
    attrs += v === true ? ` ${k}` : ` ${k}="${esc(v)}"`;
  }
  return `<${name}${attrs} ${ATTR}>`;
}

/** Render collected head entries (SSR). Later entries override earlier titles. */
export function renderHeadEntries(entries: HeadInput[]): { head: string; htmlAttrs: string } {
  let title: string | undefined;
  let template: string | undefined;
  for (const e of entries) if (e.titleTemplate) template = e.titleTemplate;
  for (const e of entries) { const t = applyTemplate(e, template); if (t != null) title = t; }
  const out: string[] = [];
  if (title != null) out.push(`<title>${esc(title)}</title>`);
  const seen = new Set<string>();
  const dedupe = (name: string, tag: HeadTag) => {
    const key = tag.name ? `${name}:name:${tag.name}` : tag.property ? `${name}:prop:${tag.property}`
      : tag.rel && tag.href ? `${name}:${tag.rel}:${tag.href}` : "";
    if (key) { if (seen.has(key)) return false; seen.add(key); }
    return true;
  };
  // Iterate newest-first so later entries win dedupe, then restore order.
  const tags: string[] = [];
  for (const e of [...entries].reverse()) {
    for (const t of [...(e.link || [])].reverse()) if (dedupe("link", t)) tags.unshift(tagHtml("link", t));
    for (const t of [...(e.meta || [])].reverse()) if (dedupe("meta", t)) tags.unshift(tagHtml("meta", t));
  }
  const attrs = Object.assign({}, ...entries.map(e => e.htmlAttrs || {}));
  const htmlAttrs = Object.entries(attrs)
    .filter(([k, v]) => isSafeAttr(k, v)).map(([k, v]) => ` ${k}="${esc(v)}"`).join("");
  return { head: out.concat(tags).join(""), htmlAttrs };
}

// ---- client ---------------------------------------------------------------
interface ClientState { stack: Array<{ input: HeadInput }>; baseTitle?: string }
function clientState(): ClientState {
  const g: any = globalThis;
  return (g[HEAD_KEY] ??= { stack: [] });
}

function syncClient() {
  const state = clientState();
  const doc = document;
  let template: string | undefined;
  for (const { input } of state.stack) if (input.titleTemplate) template = input.titleTemplate;
  if (state.baseTitle === undefined) state.baseTitle = doc.title;
  let title = state.baseTitle;
  for (const { input } of state.stack) { const t = applyTemplate(input, template); if (t != null) title = t; }
  if (doc.title !== title) doc.title = title;

  doc.head.querySelectorAll(`[${ATTR}]`).forEach((n: Element) => n.remove());
  const seen = new Set<string>();
  for (const { input } of [...state.stack].reverse()) {
    for (const [name, list] of [["link", input.link], ["meta", input.meta]] as const) {
      for (const tag of [...(list || [])].reverse()) {
        const key = tag.name ? `${name}:n:${tag.name}` : tag.property ? `${name}:p:${tag.property}`
          : tag.rel && tag.href ? `${name}:${tag.rel}:${tag.href}` : "";
        if (key) { if (seen.has(key)) continue; seen.add(key); }
        const el = doc.createElement(name);
        for (const [k, v] of Object.entries(tag)) {
          if (v === undefined || v === false || !isSafeAttr(k, v)) continue;
          el.setAttribute(k, v === true ? "" : String(v));
        }
        el.setAttribute(ATTR, "");
        doc.head.appendChild(el);
      }
    }
    for (const [k, v] of Object.entries(input.htmlAttrs || {})) {
      if (isSafeAttr(k, v)) doc.documentElement.setAttribute(k, v);
    }
  }
}

/** Manage <title>/<meta>/<link>/<html> attributes from any component. */
export function useHead(source: HeadSource): void {
  const scope = useContext(renderScope);
  if (scope) {
    // SSR: collect (reactive sources are read once).
    const list: HeadInput[] = scope.get(HEAD_KEY) ?? [];
    scope.set(HEAD_KEY, list);
    list.push(resolve(source));
    return;
  }
  if (typeof document === "undefined") return;
  const state = clientState();
  const entry = { input: {} as HeadInput };
  state.stack.push(entry);
  createEffect(() => { entry.input = resolve(source); syncClient(); });
  onCleanup(() => {
    const i = state.stack.indexOf(entry);
    if (i >= 0) state.stack.splice(i, 1);
    syncClient();
  });
}

/** Internal: read collected entries from an SSR render scope. */
export function collectHead(scope: Map<unknown, any>): HeadInput[] {
  return scope.get(HEAD_KEY) ?? [];
}
