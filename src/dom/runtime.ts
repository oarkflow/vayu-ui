// Vayu UI DOM renderer: real DOM nodes, fine-grained bindings, no virtual DOM.
// Components run once. Dynamic values subscribe directly to the exact text
// node / attribute / insertion point they affect.
import { isSafeAttr } from "../core/security.js";
import {
  batch, createEffect, createOwner, disposeOwner, getOwner, runWithOwner,
  untrack, onCleanup, handleError, __namedSignals,
  type Owner,
} from "../core/reactive.js";

// Checked dynamically so the same module can SSR in Node and render in a
// browser (or a DOM test environment) without import-order traps.
const isServer = () => typeof document === "undefined";

export const Fragment = Symbol("vayu-fragment");

const SVG_TAGS: any = new Set(("svg path circle rect line polyline polygon ellipse g defs use symbol text tspan " +
  "linearGradient radialGradient stop clipPath mask pattern image foreignObject").split(" "));
const VOID_TAGS: any = new Set("area base br col embed hr img input link meta param source track wbr".split(" "));
const PROP_ATTRS: any = new Set(["value", "checked", "selected", "disabled", "readOnly", "multiple", "muted", "volume", "currentTime", "indeterminate"]);

function isNode(v: any) {
  return v != null && typeof v === "object" && typeof v.nodeType === "number";
}
function isDescriptor(v: any) {
  return v != null && typeof v === "object" && (v.__vayuDynamic || v.__vayuSsr || v.__vayuContext || v.__vayuIsland || v.__vayuMarker || v.__vayuMatch);
}

export function createComponent<P>(fn: (props: P) => any, props: P = {} as P): any {
  const owner = createOwner();
  let result: any;
  try {
    runWithOwner(owner, () => {
      result = untrack(() => fn(props));
    });
  } catch (err: any) {
    handleError(err, owner); // reports, then boundary handles or rethrows
    return null;
  }
  if (isDescriptor(result) && result.__vayuContext) {
    // Context provider: children render under an owner carrying the value.
    if (isServer()) return result;
    owner.context = new Map([[result.__vayuContext.id, result.value]]);
    return runWithOwner(owner, () => untrack(() => {
      const children = result.children;
      return typeof children === "function" ? children() : children;
    }));
  }
  if (result && typeof result === "object" && !isNode(result) && !Array.isArray(result) && !isDescriptor(result) && typeof result.then !== "function") {
    // A component may return a plain object only via descriptors; anything else is a bug.
    throw new Error(`Component ${fn.name || "anonymous"} returned an invalid value. Return JSX, a DOM node, a string, an array, or null.`);
  }
  return result;
}

/** Hyperscript / JSX runtime entry. Also the SSR node builder when no DOM exists. */
export function h(type: any, props: any, ...children: any) {
  props = props || {};
  if (children.length === 1) children = children[0];
  else if (children.length === 0) children = props.children;
  if (type === Fragment) return children == null ? [] : (Array.isArray(children) ? children : [children]);
  if (typeof type === "function") {
    const p = { ...props };
    if (children !== undefined) p.children = children;
    return createComponent(type, p);
  }
  if (isServer()) {
    return { __vayuSsr: true, tag: type, props, children };
  }
  const el = SVG_TAGS.has(type)
    ? document.createElementNS("http://www.w3.org/2000/svg", type)
    : document.createElement(type);
  for (const key in props) {
    if (key === "children") continue;
    applyProp(el, key, props[key]);
  }
  if (children !== undefined && children !== null) insert(el, children);
  return el;
}

export function applyProp(el: any, key: any, value: any) {
  if (key === "ref") {
    if (typeof value === "function") value(el);
    else if (value && typeof value === "object") value.current = el;
    return;
  }
  if (key.startsWith("on") && key.length > 2) {
    const event = key.slice(2).toLowerCase();
    if (typeof value === "function") on(el, event, value);
    else if (value?.__vayuAction) {
      el.setAttribute(`data-vayu-on${event}`, value.__vayuAction);
      if (value.args !== undefined) el.setAttribute("data-vayu-args", JSON.stringify(value.args));
    }
    return;
  }
  if (key === "class" || key === "className") { bindClass(el, value); return; }
  if (key === "classList") { bindClassList(el, value); return; }
  if (key === "style") { bindStyle(el, value); return; }
  if (key === "innerHTML") {
    // Explicit opt-in only; strings elsewhere are always escaped as text.
    if (typeof value === "function") createEffect(() => { el.innerHTML = value() ?? ""; });
    else el.innerHTML = value ?? "";
    return;
  }
  if (key === "textContent") { bindTextContent(el, value); return; }
  if (typeof value === "function") {
    createEffect(() => setAttr(el, key, value()));
  } else {
    setAttr(el, key, value);
  }
}

export function setAttr(el: any, key: any, value: any) {
  if (key === "htmlFor") key = "for";
  if (!isSafeAttr(key, value)) {
    el.removeAttribute?.(key);
    return;
  }
  if (typeof value === "boolean" && /^(aria-|data-)/.test(key)) value = String(value);
  if (key === "class" || key === "className") { el.setAttribute("class", value ?? ""); return; }
  if (PROP_ATTRS.has(key) && key in el) {
    if (el[key] !== value) el[key] = value;
    if (key === "disabled" || key === "checked" || key === "selected") {
      if (value) el.setAttribute(key, ""); else el.removeAttribute(key);
    }
    return;
  }
  if (value === false || value === null || value === undefined) {
    el.removeAttribute(key);
  } else if (value === true) {
    el.setAttribute(key, "");
  } else {
    const v = String(value);
    if (el.getAttribute(key) !== v) el.setAttribute(key, v);
  }
}

export function on(el: any, event: any, handler: any, options?: any) {
  el.addEventListener(event, handler, options);
  const owner = getOwner();
  if (owner) owner.cleanups.push(() => el.removeEventListener(event, handler, options));
  return () => el.removeEventListener(event, handler, options);
}

/** Event delegation for large lists: one listener at the root. */
export function delegate(root: any, event: any, selector: any, handler: any) {
  return on(root, event, (e: any) => {
    const target = e.target.closest ? e.target.closest(selector) : null;
    if (target && root.contains(target)) handler(e, target);
  });
}

// ------------------------------------------------------------- bindings
// These are what the compiler emits. Each creates exactly one effect.

export function bindText(node: any, fn: any) {
  createEffect(() => {
    let v = fn();
    if (typeof v === "function") v = v();
    const text = v === null || v === undefined || v === false ? "" : String(v);
    if (node.data !== text) node.data = text;
  });
}

export function bindTextContent(el: any, value: any) {
  if (typeof value === "function") {
    createEffect(() => {
      let v = value();
      if (typeof v === "function") v = v();
      el.textContent = v === null || v === undefined ? "" : String(v);
    });
  } else el.textContent = value ?? "";
}

export function bindAttr(el: any, key: any, fn: any) {
  createEffect(() => {
    let v = fn();
    if (typeof v === "function") v = v();
    setAttr(el, key, v);
  });
}

export function bindClass(el: any, value: any) {
  if (typeof value === "function") {
    createEffect(() => {
      let v = value();
      if (typeof v === "function") v = v();
      setAttr(el, "class", classString(v));
    });
  } else setAttr(el, "class", classString(value));
}

function classString(v: any): string {
  if (!v) return "";
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.map(classString).filter(Boolean).join(" ");
  if (typeof v === "object") return Object.keys(v).filter((k: any) => v[k]).join(" ");
  return String(v);
}

export function bindClassList(el: any, value: any) {
  const apply = (obj: any) => {
    if (!obj) return;
    for (const k in obj) el.classList.toggle(k, !!obj[k]);
  };
  if (typeof value === "function") createEffect(() => apply(value()));
  else apply(value);
}

export function bindStyle(el: any, value: any) {
  const apply = (v: any) => {
    if (!v) { el.removeAttribute("style"); return; }
    if (typeof v === "string") { el.style.cssText = v; return; }
    for (const k in v) {
      const val = v[k];
      if (k.startsWith("--")) el.style.setProperty(k, val ?? "");
      else el.style[k] = val == null ? "" : (typeof val === "number" && !/opacity|zIndex|flex|order|lineHeight|fontWeight/.test(k) ? val + "px" : String(val));
    }
  };
  if (typeof value === "function") createEffect(() => apply(value()));
  else apply(value);
}

export function spread(el: any, props: any) {
  const apply = (p: any) => {
    if (!p) return;
    for (const key in p) if (key !== "children") applyProp(el, key, p[key]);
  };
  if (typeof props === "function") createEffect(() => apply(props()));
  else apply(props);
}


// ------------------------------------------------- hydration claiming
// Compiled with { hydrate: true }, templates carry data-vb="id" on elements
// and <!--vb:id-->...<!--/vb:id--> marker pairs around dynamic slots in both
// the SSR HTML and the client template. hydrate() then claims the existing
// DOM nodes instead of re-creating them: bindings attach to the SSR nodes,
// text nodes update in place, nested components and For rows claim their
// SSR roots by identity. Mismatches fall back to creating fresh nodes and
// are counted on the returned dispose function (dispose.mismatches).
let hydrationState: any = null;
function noteMismatch(state = hydrationState, info = "") {
  if (!state) return;
  state.mismatches++;
  if ((globalThis as any).__VAYU_HYDRATE_DEBUG) console.trace("[vayu hydrate mismatch]", info);
}
let claimSlot: any = null; // { nodes: Node[], used: Set } while evaluating a slot

function claimCandidate(tag: any) {
  if (claimSlot) {
    const el = claimSlot.nodes.find((n: any) => n.nodeType === 1 && !claimSlot.used.has(n));
    if (!el) return null;
    claimSlot.used.add(el);
    return el;
  }
  if (hydrationState?.roots.length) {
    return hydrationState.roots.shift();
  }
  return null;
}

function scopedWalk(root: any, visit: any) {
  // Walk root's subtree skipping nested slot contents (marker pairs), which
  // belong to nested components with their own id scope.
  let skipDepth = 0;
  const walk = (node: any) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 8) {
        if (/^vb:\d+$/.test(child.data)) { if (skipDepth === 0 && visit(child) === false) return false; skipDepth++; continue; }
        if (/^\/vb:\d+$/.test(child.data)) { skipDepth = Math.max(0, skipDepth - 1); continue; }
      }
      if (skipDepth > 0) continue;
      if (visit(child) === false) return false;
      if (child.nodeType === 1 && walk(child) === false) return false;
    }
    return true;
  };
  walk(root);
}

/** Compiler runtime (hydrate mode): resolve a claimed element by binding id. */
export function claimEl(root: any, id: any) {
  if (root.getAttribute && root.getAttribute("data-vb") === String(id)) return root;
  let found: any = null;
  scopedWalk(root, (node: any) => {
    if (node.nodeType === 1 && node.getAttribute("data-vb") === String(id)) { found = node; return false; }
  });
  if (!found && hydrationState) noteMismatch();
  return found || root;
}

function findSlot(root: any, id: any) {
  let start: any = null;
  scopedWalk(root, (node: any) => {
    if (node.nodeType === 8 && node.data === `vb:${id}`) { start = node; return false; }
  });
  if (!start) return null;
  const nodes: any = [];
  let n = start.nextSibling;
  while (n && !(n.nodeType === 8 && n.data === `/vb:${id}`)) { nodes.push(n); n = n.nextSibling; }
  return { start, end: n, parent: start.parentNode, nodes };
}

function adoptSlotValue(parent: any, anchor: any, current: any, value: any) {
  // Returns the node list now representing the slot.
  if (value && value.nodeType === 8 && value.data === "for" && current.length) {
    // Keyed list: existing rows stay, For owns them from here.
    parent.insertBefore(value, anchor);
    return [];
  }
  const next = toNodes(value);
  if (current.length === 1 && next.length === 1 &&
      current[0].nodeType === 3 && next[0].nodeType === 3) {
    if (current[0].data !== next[0].data) current[0].data = next[0].data;
    return current;
  }
  if (next.length === current.length && next.every((n: any, i: any) => n === current[i])) return current;
  removeNodes(current.filter((n: any) => !next.includes(n)));
  for (const n of next) if (n.parentNode !== parent) parent.insertBefore(n, anchor);
  return next;
}

/** Compiler runtime (hydrate mode): reactive slot claiming SSR nodes. */
export function insertClaim(root: any, id: any, value: any) {
  const slot = findSlot(root, id);
  if (!slot?.end) {
    if (hydrationState) noteMismatch();
    return insert(root, value);
  }
  const fn = value?.__vayuDynamic ? value.fn : value;
  if (typeof fn !== "function") {
    return adoptSlotValue(slot.parent, slot.end, slot.nodes, fn);
  }
  return claimSlotEffect(slot, fn);
}

function claimSlotEffect(slot: any, fn: any) {
  let current = slot.nodes;
  let first = true;
  const parentOwner = getOwner();
  createEffect(() => {
    const childOwner = createOwner(parentOwner);
    onCleanup(() => disposeOwner(childOwner));
    let v;
    if (first) {
      const prevSlot = claimSlot;
      claimSlot = { nodes: current, used: new Set() };
      try { v = runWithOwner(childOwner, () => fn()); }
      finally { claimSlot = prevSlot; first = false; }
    } else {
      v = runWithOwner(childOwner, () => fn());
    }
    if (typeof v === "function" && !isNode(v)) {
      const inner = v();
      if (inner === null || typeof inner !== "object" || isNode(inner) || Array.isArray(inner)) v = inner;
    }
    current = runWithOwner(childOwner, () => adoptSlotValue(slot.parent, slot.end, current, v));
  });
  return slot.end;
}

/** Compiler runtime (hydrate mode): one-shot component slot claiming. */
export function insertClaimOnce(root: any, id: any, thunk: any) {
  const slot = findSlot(root, id);
  if (!slot?.end) {
    if (hydrationState) noteMismatch();
    return insert(root, thunk());
  }
  const prevSlot = claimSlot;
  claimSlot = { nodes: slot.nodes, used: new Set() };
  let v;
  try { v = thunk(); } finally { claimSlot = prevSlot; }
  // Control-flow components (Show/Switch/For/Suspense) return dynamic
  // descriptors: keep the slot reactive, claiming on first evaluation.
  if (v?.__vayuDynamic) return claimSlotEffect(slot, v.fn);
  return adoptSlotValue(slot.parent, slot.end, slot.nodes, v);
}

const templateCache: any = new Map();

const SLOT_OPEN = /^vb:\d+$/;
const SLOT_CLOSE = /^\/vb:\d+$/;
/** Children that matter for structure: elements, text and slot markers. */
function structuralChildren(node: any): any[] {
  const out: any[] = [];
  for (const child of node.childNodes) {
    if (child.nodeType === 8 && !SLOT_OPEN.test(child.data) && !SLOT_CLOSE.test(child.data)) continue;
    out.push(child);
  }
  return out;
}
/**
 * True when the server element has the same static shape as the client
 * template: same tags in the same order, no extra or missing nodes, and
 * every slot marker pair present. Slot contents are dynamic and skipped.
 * Text content and attributes are not compared (they are bound or claimed).
 */
function sameShape(server: any, client: any): boolean {
  if (server.nodeType !== client.nodeType) return false;
  if (client.nodeType === 1 && server.localName !== client.localName) return false;
  if (client.nodeType !== 1) return true;
  const want = structuralChildren(client);
  const have = structuralChildren(server);
  let at = 0;
  for (const c of want) {
    if (c.nodeType === 8) {
      if (!SLOT_OPEN.test(c.data)) continue; // closing markers are consumed with their opener
      const s = have[at++];
      if (s?.nodeType !== 8 || s.data !== c.data) return false;
      const close = "/" + c.data;
      let depth = 1;
      while (depth > 0) {
        const n = have[at++];
        if (!n) return false;
        if (n.nodeType === 8) {
          if (SLOT_OPEN.test(n.data)) depth++;
          else if (n.data === close || SLOT_CLOSE.test(n.data)) depth--;
        }
      }
      continue;
    }
    const s = have[at++];
    if (!s || !sameShape(s, c)) return false;
  }
  return at === have.length;
}
function clientShape(html: any) {
  cloneTemplate(html); // populates the cache
  return templateCache.get(html).content.firstChild;
}

/**
 * Compiler runtime: parse static HTML once, clone per instance. When hydrating,
 * a server element is only claimed if it has the same static shape as the
 * template; otherwise it is replaced by a fresh clone and counted as a mismatch.
 * Pass `shell = true` for templates whose children are filled in afterwards
 * (such as SVG icons), which skips the shape comparison.
 */
export function template(html: any, shell = false) {
  if (hydrationState || claimSlot) {
    const tag = (html.match(/^<([a-zA-Z][\w-]*)/) || [])[1];
    const candidate = claimCandidate(tag);
    if (candidate && tag && candidate.tagName.toLowerCase() === tag.toLowerCase() && (shell || !hydrationState?.shape || hydrationState.shape(candidate, html))) {
      if (hydrationState) hydrationState.claimed.add(candidate);
      return candidate;
    }
    if (hydrationState) noteMismatch(hydrationState, `template ${tag} candidate ${candidate ? candidate.tagName : "none"} slot ${claimSlot ? claimSlot.nodes.map((n: any) =>n.nodeName).join(",") : "none"}`);
    const clone = cloneTemplate(html);
    if (candidate?.parentNode) candidate.parentNode.replaceChild(clone, candidate);
    return clone;
  }
  return cloneTemplate(html);
}

function cloneTemplate(html: any) {
  let tpl = templateCache.get(html);
  if (!tpl) {
    tpl = document.createElement("template");
    tpl.innerHTML = html;
    templateCache.set(html, tpl);
  }
  return tpl.content.firstChild.cloneNode(true);
}

// ------------------------------------------------------------- insertion

function toNodes(value: any, out: any = []) {
  if (value === null || value === undefined || value === false || value === true) return out;
  if (Array.isArray(value)) {
    for (const v of value) toNodes(v, out);
    return out;
  }
  if (isNode(value)) { out.push(value); return out; }
  // Nested reactive children (accessors, Show/Switch descriptors) get their own
  // effect instead of being evaluated inside the parent's: otherwise a signal
  // read by one child re-runs the parent and recreates every sibling (inputs
  // lose focus and listeners). Hydration keeps the eager path it relies on.
  // "Claiming" only matters when there are real SSR nodes to adopt. Hydrate-compiled
  // output also runs in plain client renders, where claimSlot exists but is empty.
  if (!hydrationState && !(claimSlot?.nodes.length)) {
    if (value.__vayuDynamic) { out.push(...slot(value.fn)); return out; }
    if (typeof value === "function") { out.push(...slot(value)); return out; }
  }
  if (isDescriptor(value)) return toNodes(resolveDescriptor(value), out);
  if (typeof value === "function") return toNodes(value(), out);
  out.push(document.createTextNode(String(value)));
  return out;
}

/** Comment-delimited range whose content is maintained by its own effect. */
function slot(fn: any): any[] {
  const start: any = document.createComment("");
  const end = document.createComment("");
  start.__vayuSlotEnd = end;
  const holder = document.createDocumentFragment();
  holder.append(start, end);
  const parentOwner = getOwner();
  createEffect(() => {
    const childOwner = createOwner(parentOwner);
    onCleanup(() => disposeOwner(childOwner));
    let v = runWithOwner(childOwner, () => fn());
    if (typeof v === "function" && !isNode(v)) {
      const inner = v();
      if (inner === null || typeof inner !== "object" || isNode(inner) || Array.isArray(inner)) v = inner;
    }
    const next = runWithOwner(childOwner, () => toNodes(v));
    const host = end.parentNode;
    if (!host) return;
    for (let n = start.nextSibling; n && n !== end;) { const x = n.nextSibling; n.remove(); n = x; }
    for (const n of next) host.insertBefore(n, end);
  });
  return Array.from(holder.childNodes);
}

/** Remove nodes, including the live content of any slot ranges among them. */
function removeNodes(list: any[]) {
  for (const n of list) {
    const end = n.__vayuSlotEnd;
    if (end) for (let x = n.nextSibling; x && x !== end;) { const nx = x.nextSibling; x.remove(); x = nx; }
    n.remove();
  }
}

function resolveDescriptor(d: any) {
  if (d.__vayuMarker) return document.createComment(d.__vayuMarker);
  if (d.__vayuDynamic) return d.fn();
  if (d.__vayuIsland) return d.component ? createComponent(d.component, d.props || {}) : null;
  if (d.__vayuContext) {
    const owner = createOwner();
    owner.context = new Map([[d.__vayuContext.id, d.value]]);
    return runWithOwner(owner, () => (typeof d.children === "function" ? d.children() : d.children));
  }
  return null;
}

/**
 * Insert a (possibly reactive) value into parent before marker.
 * Function values become a fine-grained effect that swaps only its own nodes.
 */
export function insert(parent: any, value: any, marker: any = null) {
  if (value?.__vayuDynamic) return insert(parent, value.fn, marker);
  if (Array.isArray(value)) {
    for (const item of value) insert(parent, item, marker);
    return marker;
  }
  if (typeof value === "function") {
    let current: any = [];
    const anchor = marker || document.createComment("");
    if (!marker) parent.appendChild(anchor);
    const parentOwner = getOwner();
    createEffect(() => {
      // Each dynamic subtree gets its own owner; swapping disposes the old
      // subtree's effects/listeners instead of leaking them on detached nodes.
      const childOwner = createOwner(parentOwner);
      onCleanup(() => disposeOwner(childOwner));
      let v = runWithOwner(childOwner, () => value());
      if (typeof v === "function" && !isNode(v)) {
        // signal accessor passed directly as a child: {count}
        const inner = v();
        if (inner === null || typeof inner !== "object" || isNode(inner) || Array.isArray(inner)) v = inner;
      }
      const next = runWithOwner(childOwner, () => toNodes(v));
      // fast path: single text node updated in place
      if (current.length === 1 && next.length === 1 &&
          current[0].nodeType === 3 && next[0].nodeType === 3) {
        if (current[0].data !== next[0].data) current[0].data = next[0].data;
        return;
      }
      removeNodes(current);
      for (const n of next) (anchor.parentNode || parent).insertBefore(n, anchor);
      current = next;
    });
    return anchor;
  }
  if (value && typeof value.then === "function") {
    const anchor = marker || document.createComment("");
    if (!marker) parent.appendChild(anchor);
    const owner = getOwner();
    value.then((v: any) => {
      if (owner?.disposed || anchor.parentNode !== parent) return;
      runWithOwner(owner, () => insert(parent, v, anchor));
    }).catch((error: unknown) => { if (!owner?.disposed) handleError(error, owner); });
    return anchor;
  }
  const nodes = toNodes(value);
  for (const n of nodes) {
    if (marker) parent.insertBefore(n, marker);
    else parent.appendChild(n);
  }
  return marker;
}

/** Fast text binding for compiler-classified property/identifier expressions. */
export function insertText(parent: any, value: any, marker: any = null) {
  const slot = marker || document.createComment("");
  if (!marker) parent.appendChild(slot);
  const textNode = document.createTextNode("");
  parent.replaceChild(textNode, slot);
  const anchor = textNode;
  const parentOwner = getOwner();
  let current: any[] = [];

  createEffect(() => {
    let v = value();
    if (typeof v === "function" && !isNode(v)) {
      const inner = v();
      if (inner === null || typeof inner !== "object" || isNode(inner) || Array.isArray(inner)) v = inner;
    }
    if (v === null || v === undefined || typeof v === "boolean" || typeof v !== "object") {
      textNode.data = v === null || v === undefined || typeof v === "boolean" ? "" : String(v);
      for (const node of current) node.remove();
      current = [];
      return;
    }

    // Preserve generic JSX child behavior for nodes, arrays, descriptors and
    // promises. The common primitive path above avoids a child owner per text.
    const childOwner = createOwner(parentOwner);
    onCleanup(() => disposeOwner(childOwner));
    textNode.data = "";
    if (v && typeof v.then === "function") {
      for (const node of current) node.remove();
      current = [];
      v.then((resolved: any) => {
        if (childOwner.disposed || anchor.parentNode !== parent) return;
        const nodes = runWithOwner(childOwner, () => toNodes(resolved));
        for (const node of nodes) parent.insertBefore(node, anchor);
        current = nodes;
      }).catch((error: unknown) => { if (!childOwner.disposed) handleError(error, childOwner); });
      return;
    }
    const next = runWithOwner(childOwner, () => toNodes(v));
    for (const node of current) node.remove();
    for (const node of next) parent.insertBefore(node, anchor);
    current = next;
  });
  return anchor;
}

// ------------------------------------------------------------- control flow
// Control-flow components return dynamic descriptors so the same code
// renders on the server (evaluated once) and client (reactive effect).

function dynamic(fn: any) { return { __vayuDynamic: true, fn }; }

export function Show(props: any) {
  return dynamic(() => {
    const when = typeof props.when === "function" ? props.when() : props.when;
    if (!when) { const fb = props.fallback; return typeof fb === "function" ? fb() : (fb ?? null); }
    const children = props.children;
    return typeof children === "function" ? children(() => when) : children;
  });
}

export function Switch(props: any) {
  return dynamic(() => {
    const rawChildren = props.children;
    const children = Array.isArray(rawChildren) ? rawChildren : [rawChildren];
    for (const child of children) {
      if (child?.__vayuMatch) {
        const when = typeof child.when === "function" ? child.when() : child.when;
        if (when) { const cc = child.children; return typeof cc === "function" ? cc(() => when) : cc; }
      }
    }
    const fb = props.fallback;
    return typeof fb === "function" ? fb() : (fb ?? null);
  });
}
export function Match(props: any) {
  return { __vayuMatch: true, when: props.when, children: props.children };
}

/**
 * Keyed list with minimal DOM moves (LIS). Each row gets its own owner;
 * removed rows dispose their effects and listeners.
 */
export function For(props: any) {
  if (isServer()) {
    return dynamic(() => {
      const items = typeof props.each === "function" ? props.each() : props.each;
      if (!items || items.length === 0) return props.fallback ?? null;
      return items.map((item: any, i: any) => props.children(item, () => i));
    });
  }
  const anchor = document.createComment("for");
  const parentOwner = getOwner();
  const claimRows: Node[] | null = claimSlot?.nodes ?? null;
  let fallback: { owner: Owner; nodes: Node[] } | undefined;
  function clearFallback() {
    if (!fallback) return;
    for (const node of fallback.nodes) node.parentNode?.removeChild(node);
    disposeOwner(fallback.owner);
    fallback = undefined;
  }
  let claimConsumed = false;
  let rows: any = new Map(); // key -> {node, owner, item, setIndex}
  let order: any = [];       // keys in current DOM order
  let started = false;

  const keyOf = props.key
    ? (item: any, i: any) => (typeof props.key === "function" ? props.key(item, i) : item[props.key])
    : (item: any) => item;
  const reuseItems = props.reuseItems === true;
  function makeItemView(item: any) {
    if (!reuseItems || item === null || typeof item !== "object") return { item, view: item, value: null };
    const value = __signal(item, { equals: () => false });
    const view = new Proxy({}, {
      get(_target, property) {
        const current = value();
        return current == null ? undefined : Reflect.get(current, property, current);
      },
      set(_target, property, next) {
        const current = value();
        if (current == null) return false;
        const changed = Reflect.set(current, property, next, current);
        if (changed) value.set(current);
        return changed;
      },
      deleteProperty(_target, property) {
        const current = value();
        if (current == null) return true;
        const changed = Reflect.deleteProperty(current, property);
        if (changed) value.set(current);
        return changed;
      },
      has(_target, property) {
        const current = value();
        return current != null && Reflect.has(current, property);
      },
      ownKeys() {
        const current = value();
        return current == null ? [] : Reflect.ownKeys(current);
      },
      getOwnPropertyDescriptor(_target, property) {
        const current = value();
        const descriptor = current == null ? undefined : Reflect.getOwnPropertyDescriptor(current, property);
        return descriptor ? { ...descriptor, configurable: true } : undefined;
      },
      getPrototypeOf() {
        const current = value();
        return current == null ? Object.prototype : Reflect.getPrototypeOf(current);
      },
    });
    return { item, view, value };
  }

  let latestItems: any = [];
  createEffect(() => {
    const items = (typeof props.each === "function" ? props.each() : props.each) || [];
    latestItems = items;
    if (!anchor.parentNode) {
      // First run may happen before insert() attaches the anchor.
      if (!started) {
        started = true;
        queueMicrotask(() => { if (!parentOwner?.disposed && anchor.parentNode && !claimConsumed) render(latestItems); });
      }
      return;
    }
    started = true;
    render(items);
  });

  function render(items: any) {
    const parent = anchor.parentNode;
    if (!parent) return;
    if (!items || items.length === 0) {
      for (const row of rows.values()) { row.node.remove(); disposeOwner(row.owner); }
      rows = new Map(); order = [];
      if (!claimConsumed) for (const node of claimRows ?? []) node.parentNode?.removeChild(node);
      claimConsumed = true;
      clearFallback();
      const owner = createOwner(parentOwner);
      const nodes = runWithOwner(owner, () => untrack(() => toNodes(props.fallback)));
      fallback = { owner, nodes };
      for (const n of nodes) parent.insertBefore(n, anchor);
      return;
    }
    clearFallback();

    // Initial client mount has no previous keys to reconcile. Build the rows
    // into one fragment and skip the Maps/Sets/LIS needed for later updates.
    // Hydration keeps the regular path so server nodes can be claimed.
    if (rows.size === 0 && order.length === 0 && !claimRows) {
      const initialRows: any = new Map();
      const fragment = document.createDocumentFragment();
      const initialOrder: any[] = [];
      items.forEach((item: any, i: number) => {
        const key = keyOf(item, i);
        const owner = createOwner(parentOwner);
        const index = __signal(i);
        const itemView = makeItemView(item);
        let node;
        runWithOwner(owner, () => {
          node = untrack(() => props.children(itemView.view, index));
        });
        const nodes = toNodes(node);
        if (nodes.length !== 1) {
          disposeOwner(owner);
          throw new Error("For children must return exactly one root node per row.");
        }
        const row = { node: nodes[0], owner, item, itemValue: itemView.value, setIndex: (v: any) => index.set(v) };
        initialRows.set(key, row);
        initialOrder.push(key);
        fragment.appendChild(row.node);
      });
      parent.insertBefore(fragment, anchor);
      rows = initialRows;
      order = initialOrder;
      claimConsumed = true;
      return;
    }

    const keys = items.map(keyOf);
    if (claimRows && !claimConsumed) {
      order = keys.slice(0, claimRows.length);
      for (const extra of claimRows.slice(items.length)) extra.parentNode?.removeChild(extra);
    }
    // Common keyed operations avoid constructing the full diff/LIS state.
    // Same-order updates still refresh item/index bindings below, but never
    // need DOM movement analysis.
    if (keys.length === order.length) {
      let left = -1;
      let right = -1;
      let reusableOrder = true;
      for (let i = 0; i < keys.length; i++) {
        const row = rows.get(keys[i]);
        if (!row || (row.item !== items[i] && !(reuseItems && row.itemValue))) reusableOrder = false;
        if (keys[i] !== order[i]) {
          if (left < 0) left = i;
          else if (right < 0) right = i;
          else reusableOrder = false;
        }
      }
      if (reusableOrder && left < 0) {
        batch(() => items.forEach((item: any, i: number) => {
          const row = rows.get(keys[i]);
          if (row.item !== item && row.itemValue) row.itemValue.set(item);
          row.item = item;
          row.setIndex(i);
        }));
        claimConsumed = true;
        return;
      }
      if (reusableOrder && right >= 0 && keys[left] === order[right] && keys[right] === order[left]) {
        let unchanged = true;
        for (let i = 0; i < items.length; i++) {
          if (items[i] !== rows.get(keys[i]).item) { unchanged = false; break; }
        }
        if (unchanged) {
          const rowA = rows.get(order[left]);
          const rowB = rows.get(order[right]);
          const afterB = rowB.node.nextSibling;
          parent.insertBefore(rowB.node, rowA.node);
          parent.insertBefore(rowA.node, afterB);
          batch(() => {
            rowB.setIndex(left);
            rowA.setIndex(right);
          });
          order = keys;
          claimConsumed = true;
          return;
        }
      }
    }

    const keySet: any = new Set(keys);
    const recreated: any = new Set();
    // remove vanished rows
    for (const [key, row] of [...rows]) {
      if (!keySet.has(key)) {
        row.node.remove();
        disposeOwner(row.owner);
        rows.delete(key);
      }
    }
    // create new rows, refresh index accessors
    const newRows: any = new Map();
    batch(() => items.forEach((item: any, i: any) => {
      const key = keys[i];
      let row = rows.get(key);
      if (row && row.item !== item) {
        if (reuseItems && row.itemValue) {
          row.item = item;
          row.itemValue.set(item);
        } else {
          // Same key, new item object: re-create the row so content is correct.
          row.node.remove();
          disposeOwner(row.owner);
          rows.delete(key);
          recreated.add(key);
          row = null;
        }
      }
      if (!row) {
        const owner = createOwner(parentOwner);
        const index = __signal(i);
        const itemView = makeItemView(item);
        let node;
        const prevSlot = claimSlot;
        if (claimRows && !claimConsumed && claimRows[i]) {
          claimSlot = { nodes: [claimRows[i]], used: new Set() };
        }
        try {
          runWithOwner(owner, () => {
            node = untrack(() => props.children(itemView.view, index));
          });
        } finally { claimSlot = prevSlot; }
        const nodes = toNodes(node);
        if (nodes.length !== 1) {
          disposeOwner(owner);
          throw new Error("For children must return exactly one root node per row.");
        }
        if (!claimConsumed && claimRows?.[i] && nodes[0] !== claimRows[i]) {
          if (claimRows[i].parentNode === parent) parent.replaceChild(nodes[0], claimRows[i]);
        }
        row = { node: nodes[0], owner, item, itemValue: itemView.value, setIndex: (v: any) => index.set(v) };
      } else {
        row.setIndex(i);
        row.item = item;
      }
      newRows.set(key, row);
    }));
    let sameOrder = recreated.size === 0 && keys.length === order.length;
    if (sameOrder) for (let i = 0; i < keys.length; i++) {
      if (keys[i] !== order[i]) { sameOrder = false; break; }
    }
    if (sameOrder) {
      rows = newRows;
      order = keys;
      claimConsumed = true;
      return;
    }

    // Minimal moves: keep the longest subsequence already in correct order.
    const oldIndex: any = new Map(order.map((k: any, i: any) => [k, i]));
    const seq = keys.map((k: any) => (oldIndex.has(k) && !recreated.has(k) ? oldIndex.get(k) : -1));
    const keep = lisKeep(seq);
    // Insert contiguous runs of new/moved rows as one DocumentFragment.
    // One insertBefore per row is O(n^2) in some DOM implementations and
    // forces repeated layout work in browsers; fragments avoid both.
    let i = 0;
    while (i < keys.length) {
      if (seq[i] !== -1 && keep.has(i)) { i++; continue; }
      const fragment = document.createDocumentFragment();
      let j = i;
      while (j < keys.length && (seq[j] === -1 || !keep.has(j))) {
        fragment.appendChild(newRows.get(keys[j]).node);
        j++;
      }
      const before = j < keys.length ? newRows.get(keys[j]).node : anchor;
      parent.insertBefore(fragment, before);
      i = j;
    }
    rows = newRows;
    order = keys;
    claimConsumed = true;
  }

  if (parentOwner) parentOwner.cleanups.push(() => {
    clearFallback();
    for (const row of rows.values()) { row.node.remove(); disposeOwner(row.owner); }
  });
  return anchor;
}

function lisKeep(seq: any) {
  // Longest increasing subsequence over existing (seq >= 0) entries.
  const _idx: any = [];
  const prev = new Array(seq.length).fill(-1);
  const tails: any = [];
  for (let i = 0; i < seq.length; i++) {
    if (seq[i] < 0) continue;
    let lo = 0, hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (seq[tails[mid]] < seq[i]) lo = mid + 1; else hi = mid;
    }
    if (lo > 0) prev[i] = tails[lo - 1];
    tails[lo] = i;
  }
  const keep: any = new Set();
  let k = tails[tails.length - 1];
  while (k !== undefined && k !== -1) { keep.add(k); k = prev[k]; }
  return keep;
}

export function Index(props: any) {
  // Non-keyed list: rows keyed by position, item is an accessor.
  return For({
    each: () => {
      const items = typeof props.each === "function" ? props.each() : props.each;
      return (items || []).map((_: any, i: any) => i);
    },
    fallback: props.fallback,
    children: (i: any) => props.children(
      () => (typeof props.each === "function" ? props.each() : props.each)[i],
      i,
    ),
  });
}

export function Portal(props: any) {
  if (isServer()) return null;
  const target = props.mount || document.body;
  const rawChildren = props.children;
  const nodes = toNodes(typeof rawChildren === "function" ? rawChildren() : rawChildren);
  for (const n of nodes) target.appendChild(n);
  const owner = getOwner();
  if (owner) owner.cleanups.push(() => { for (const n of nodes) n.remove(); });
  return document.createComment("portal");
}

export function ErrorBoundary(props: any) {
  const owner = createOwner();
  const { signal } = ErrorBoundary.__deps;
  const error = signal(null);
  owner.errorHandler = (err: any) => error.set(err);
  return dynamic(() => {
    const err = error();
    if (err) {
      const fb = props.fallback;
      return typeof fb === "function" ? fb(err, () => error.set(null)) : fb;
    }
    return runWithOwner(owner, () =>
      (() => { const c = props.children; return typeof c === "function" ? c() : c; })());
  });
}
import { signal as __signal } from "../core/reactive.js";
ErrorBoundary.__deps = { signal: __signal };

export function Suspense(props: any) {
  const owner = getOwner();
  return dynamic(() => {
    const raw = props.children;
    const child = typeof raw === "function" ? raw() : raw;
    if (isServer() || !child || typeof child.then !== "function") return child;

    const anchor = document.createComment("suspense");
    const pending = createOwner(getOwner());
    let nodes = runWithOwner(pending, () => toNodes(props.fallback));
    const cleanup = () => {
      disposeOwner(pending);
      for (const node of nodes) node.remove();
    };
    onCleanup(cleanup);
    Promise.resolve(child).then(value => {
      const parent = anchor.parentNode;
      if (!parent || pending.disposed || owner?.disposed) return;
      cleanup();
      nodes = runWithOwner(owner, () => toNodes(value));
      for (const node of nodes) parent.insertBefore(node, anchor);
    }).catch(error => {
      if (!owner?.disposed && anchor.parentNode) handleError(error, owner);
    });
    return [...nodes, anchor];
  });
}

export function Dynamic(props: any) {
  return dynamic(() => {
    const comp = typeof props.component === "function" && props.component.length !== undefined && !props.component.__node
      ? props.component
      : props.component;
    const { component, children, ...rest } = props;
    if (!comp) return null;
    if (typeof comp === "string") return h(comp, rest, children);
    return createComponent(comp, { ...rest, children });
  });
}

// ------------------------------------------------------------- mounting

export function mount(component: any, container: Element): () => void {
  const owner = createOwner(null);
  try {
    runWithOwner(owner, () => {
      const node = typeof component === "function" ? createComponent(component, {}) : component;
      insert(container, node);
    });
  } catch (err) { disposeOwner(owner); throw err; }
  return () => {
    disposeOwner(owner);
    container.textContent = "";
  };
}

export function render(component: any, container: any) { return mount(component, container); }

/**
 * Node-claiming hydration: renders the client component while claiming the
 * SSR DOM nodes in container instead of re-creating them. Compile both the
 * server and client bundles with { hydrate: true } so templates carry the
 * data-vb / marker pairs claiming relies on. Static structure, dynamic text,
 * nested components, Show and keyed For rows keep their SSR node identity;
 * bindings and listeners attach to the claimed nodes. Mismatches fall back
 * to fresh nodes and are counted on dispose.mismatches. Components authored
 * with h()/jsx-runtime (no compiler markers) fall back to takeover.
 */
export function hydrate(component: any, container: Element): (() => void) & { mismatches: number; claimed: number } {
  if (!container.childNodes.length) {
    const dispose = mount(component, container) as any;
    dispose.mismatches = 0;
    dispose.claimed = 0;
    return dispose;
  }
  const state = {
    container,
    roots: [...container.children],
    mismatches: 0,
    claimed: new Set(),
    // Only reachable from hydrate(), so apps that never hydrate tree-shake it away.
    shape: (server: any, html: any) => sameShape(server, clientShape(html)),
  };
  const owner = createOwner();
  let node: any;
  owner.idScope = { next: 0 };
  const previous = hydrationState;
  hydrationState = state;
  try {
    runWithOwner(owner, () => {
      node = typeof component === "function" ? createComponent(component, {}) : component;
    });
  } catch (err) {
    disposeOwner(owner);
    throw err;
  } finally {
    hydrationState = previous;
  }
  if (isNode(node) && node.parentNode === container) {
    for (const child of [...container.childNodes]) {
      if (child !== node) { noteMismatch(state); child.remove(); }
    }
  } else {
    noteMismatch(state);
    container.textContent = "";
    // Takeover still needs live bindings for root signals and control flow.
    try { runWithOwner(owner, () => insert(container, node)); }
    catch (err) { disposeOwner(owner); throw err; }
  }
  for (const el of container.querySelectorAll("[data-vb]")) el.removeAttribute("data-vb");
  const dispose = () => { disposeOwner(owner); container.textContent = ""; };
  dispose.mismatches = state.mismatches;
  dispose.claimed = state.claimed.size;
  return dispose;
}

/**
 * Hydrate islands: elements with data-vayu-island="name" and optional
 * data-vayu-props='{"..."}' / data-vayu-strategy="load|idle|visible|interaction".
 * Registry maps name -> component or () => import(...) lazy loader.
 */
export function hydrateIslands(registry: any, root = document) {
  const disposers: Array<() => void> = [];
  let disposed = false;
  for (const el of root.querySelectorAll("[data-vayu-island]")) {
    const name = el.getAttribute("data-vayu-island")!;
    const entry = registry[name];
    if (!entry) continue;
    const strategy = el.getAttribute("data-vayu-strategy") || "load";
    let done = false;
    const activate = async () => {
      if (done || disposed) return;
      done = true;
      let props = {};
      try { props = JSON.parse(el.getAttribute("data-vayu-props") || "{}"); } catch {}
      const owner = createOwner(null);
      disposers.push(() => disposeOwner(owner));
      try {
        // A zero-argument function can be a component or a module loader.
        // Invoke it once under an owner and inspect its actual return value.
        const component = entry.default ?? entry;
        let node = runWithOwner(owner, () => createComponent(component, props));
        if (node && typeof node.then === "function") {
          node = await node;
          if (disposed) return;
          const loaded = node?.default ?? node;
          if (typeof loaded === "function") node = runWithOwner(owner, () => createComponent(loaded, props));
        }
        el.textContent = "";
        runWithOwner(owner, () => insert(el, node));
        disposers.push(() => { el.textContent = ""; });
      } catch (error) {
        disposeOwner(owner);
        if (!disposed) console.error("Failed to activate island", name, error);
      }
    };
    if (strategy === "idle") {
      if (window.requestIdleCallback) {
        const id = window.requestIdleCallback(activate);
        disposers.push(() => window.cancelIdleCallback?.(id));
      } else {
        const id = setTimeout(activate, 1);
        disposers.push(() => clearTimeout(id));
      }
    } else if (strategy === "visible" && typeof IntersectionObserver !== "undefined") {
      const io = new IntersectionObserver(entries => {
        if (entries.some(e => e.isIntersecting)) { io.disconnect(); activate(); }
      });
      io.observe(el);
      disposers.push(() => io.disconnect());
    } else if (strategy === "interaction") {
      const events = ["click", "focusin", "pointerdown", "keydown"];
      const remove = () => events.forEach(e => el.removeEventListener(e, handler));
      const handler = () => { remove(); activate(); };
      events.forEach(e => el.addEventListener(e, handler));
      disposers.push(remove);
    } else activate();
  }
  return () => {
    if (disposed) return;
    disposed = true;
    for (const dispose of disposers) dispose();
  };
}

// ------------------------------------------------------------- HMR
// Compiler dev mode wraps exported components with hot(id, Component).
// The proxy tracks live instances; when the module is re-imported after an
// edit, hot() is called again with the new implementation and every instance
// re-renders in place with its original props. Named signals
// (signal(v, { name: "count" })) keep their values across the swap.
// Production builds compile without the wrapper, so this tree-shakes out.
const hotRegistry: any = new Map();

export function hot(id: any, fn: any) {
  let entry = hotRegistry.get(id);
  if (entry) {
    entry.fn = fn;
    if (typeof window !== "undefined") {
      (window as any).__VAYU_HOT_COUNT__ = ((window as any).__VAYU_HOT_COUNT__ || 0) + 1;
    }
    for (const instance of [...entry.instances]) renderHotInstance(entry, instance);
    return entry.proxy;
  }
  entry = { fn, instances: new Set(), proxy: null };
  entry.proxy = function HotComponent(props: any) {
    const instance = {
      props,
      anchor: document.createComment(`hot:${id}`),
      nodes: [],
      owner: null,
    };
    entry.instances.add(instance);
    const parentOwner = getOwner();
    if (parentOwner) parentOwner.cleanups.push(() => {
      entry.instances.delete(instance);
      if (instance.owner) disposeOwner(instance.owner);
    });
    renderHotInstance(entry, instance, true);
    return [...instance.nodes, instance.anchor];
  };
  hotRegistry.set(id, entry);
  return entry.proxy;
}

function renderHotInstance(entry: any, instance: any, initial = false) {
  const snapshot: any = new Map();
  if (!initial) {
    for (const [name, sig] of __namedSignals) {
      try { snapshot.set(name, sig.peek ? sig.peek() : sig()); } catch { /* ignore */ }
    }
  }
  if (instance.owner) disposeOwner(instance.owner);
  for (const n of instance.nodes) n.remove();
  instance.owner = createOwner();
  let node;
  runWithOwner(instance.owner, () => {
    node = createComponent(entry.fn, instance.props);
  });
  instance.nodes = toNodes(node);
  if (instance.anchor.parentNode) {
    for (const n of instance.nodes) instance.anchor.parentNode.insertBefore(n, instance.anchor);
  }
  // Restore named-signal state into the new implementation.
  for (const [name, value] of snapshot) {
    const sig = __namedSignals.get(name);
    if (sig?.set && sig.peek() !== value) sig.set(value);
  }
}

/** Manually swap a hot component implementation (testing / custom HMR). */
export function updateHot(id: any, fn: any) {
  const entry = hotRegistry.get(id);
  if (!entry) return hot(id, fn);
  return hot(id, fn);
}

export function hotInstanceCount(id: any) {
  const entry = hotRegistry.get(id);
  return entry ? entry.instances.size : 0;
}

export function injectStyle(id: any, css: any) {
  if (isServer()) return;
  let el = document.querySelector(`style[data-vayu="${id}"]`);
  if (!el) {
    el = document.createElement("style");
    el.setAttribute("data-vayu", id);
    document.head.appendChild(el);
  }
  el.textContent = css;
}

export { VOID_TAGS, SVG_TAGS, isNode, toNodes };
