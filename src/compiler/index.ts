// Vayu UI compiler: TSX -> template cloning + fine-grained bindings.
//
// Static intrinsic subtrees become one cached <template> clone; only dynamic
// text / attributes / events get a binding effect. Components compile to
// createComponent with reactive prop getters. Server target compiles to h()
// calls that build SSR descriptors instead of DOM.
//
// Build-time only. Requires the `typescript` peer dependency; the runtime
// shipped to browsers has zero dependencies.
import ts from "typescript";

const VOID: any = new Set("area base br col embed hr img input link meta param source track wbr".split(" "));
const SVG: any = new Set(("svg path circle rect line polyline polygon ellipse g defs use symbol " +
  "linearGradient radialGradient stop clipPath mask pattern foreignObject").split(" "));

function escapeAttr(s: any) {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}
function escapeText(s: any) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
const JSX_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", copy: "\u00a9", reg: "\u00ae", trade: "\u2122",
  hellip: "\u2026", mdash: "\u2014", ndash: "\u2013", lsquo: "\u2018", rsquo: "\u2019", ldquo: "\u201c", rdquo: "\u201d",
  laquo: "\u00ab", raquo: "\u00bb", bull: "\u2022", middot: "\u00b7", times: "\u00d7", divide: "\u00f7",
  larr: "\u2190", rarr: "\u2192", uarr: "\u2191", darr: "\u2193", deg: "\u00b0", plusmn: "\u00b1", euro: "\u20ac",
  pound: "\u00a3", yen: "\u00a5", cent: "\u00a2", sect: "\u00a7", para: "\u00b6", check: "\u2713",
};
/** JSX decodes HTML entities in text and in string attribute values (not in {"expressions"}). */
function decodeJsxEntities(s: string): string {
  if (!s.includes("&")) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]*);/g, (all, e: string) => {
    if (e[0] === "#") {
      const cp = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : all;
    }
    return Object.prototype.hasOwnProperty.call(JSX_ENTITIES, e) ? JSX_ENTITIES[e] : all;
  });
}
function cleanJsxText(text: any) {
  // Same-line text keeps its spaces ("Count: {n}"); multi-line text follows
  // standard JSX whitespace rules (trim lines, join with one space).
  if (!/[\r\n]/.test(text)) return decodeJsxEntities(text);
  const lines = text.split(/\r\n|\n|\r/);
  const parts: any = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed) parts.push(trimmed);
  }
  return decodeJsxEntities(parts.join(" "));
}

export function compile(source: any, options: any = {}) {
  const filename = options.filename || "component.tsx";
  const target = options.target || "client";
  const runtimeImport = options.runtimeImport || "vayu-ui";
  const domImport = options.domImport || runtimeImport;
  const sf = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true,
    filename.endsWith(".tsx") || filename.endsWith(".jsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

  const used: any = new Set();
  const ctx = { source, sf, target, used, hydrate: !!options.hydrate, hmr: !!options.hmr, filename };

  const replacements: any = [];
  collectTopJsx(sf, replacements);
  let code = source;
  // splice from the end so offsets stay valid
  for (let i = replacements.length - 1; i >= 0; i--) {
    const node = replacements[i];
    const generated = genJsx(node, ctx);
    code = code.slice(0, node.getStart(sf)) + generated + code.slice(node.end);
  }

  if (ctx.hmr && target === "client") {
    code = wrapHotComponents(code, filename, used);
  }

  const imports: any = [];
  const domHelpers = ["template", "bindText", "bindAttr", "bindClass", "bindClassList", "bindStyle", "insert", "insertText", "insertClaim", "insertClaimOnce", "claimEl", "on", "spread", "applyProp", "hot"];
  const fromDom = domHelpers.filter((n: any) => used.has(n));
  const fromRuntime = ["createComponent", "h", "Fragment"].filter((n: any) => used.has(n));
  if (domImport === runtimeImport) {
    const all = [...fromRuntime, ...fromDom];
    if (all.length) {
      imports.push(`import { ${all.map((n: any) => `${n} as __vayu_${n}`).join(", ")} } from ${JSON.stringify(runtimeImport)};`);
    }
  } else {
    if (fromRuntime.length) {
      imports.push(`import { ${fromRuntime.map((n: any) => `${n} as __vayu_${n}`).join(", ")} } from ${JSON.stringify(runtimeImport)};`);
    }
    if (fromDom.length) {
      imports.push(`import { ${fromDom.map((n: any) => `${n} as __vayu_${n}`).join(", ")} } from ${JSON.stringify(domImport)};`);
    }
  }
  code = imports.join("\n") + (imports.length ? "\n" : "") + code;

  const transpiled = ts.transpileModule(code, {
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      sourceMap: !!options.sourceMap,
      inlineSourceMap: false,
    },
    fileName: filename,
  });
  return {
    code: transpiled.outputText,
    map: transpiled.sourceMapText || null,
    diagnostics: (transpiled.diagnostics || []).map((d: any) => ts.flattenDiagnosticMessageText(d.messageText, "\n")),
  };
}


/**
 * Dev HMR transform: wrap exported components with hot(id, Component) so a
 * re-imported module swaps live instances in place. Function declarations
 * are reassigned at module end (export bindings are live); const/arrow
 * components are wrapped at their initializer.
 */
function wrapHotComponents(code: any, filename: any, used: any) {
  const sf = ts.createSourceFile(filename, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const exported: any = new Set();
  let defaultName: any = null;
  for (const stmt of sf.statements) {
    if (ts.isExportDeclaration(stmt) && stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
      for (const el of stmt.exportClause.elements) {
        exported.add((el.propertyName || el.name).getText());
        if (el.name.getText() === "default") defaultName = (el.propertyName || el.name).getText();
      }
    }
    if (ts.isExportAssignment(stmt) && ts.isIdentifier(stmt.expression)) {
      exported.add(stmt.expression.getText());
      defaultName = stmt.expression.getText();
    }
  }
  const isExported = (stmt: any, name: any) =>
    exported.has(name) ||
    (ts.canHaveModifiers(stmt) && (ts.getModifiers(stmt) || []).some((m: any) => m.kind === ts.SyntaxKind.ExportKeyword));
  const isDefault = (stmt: any, name: any) =>
    name === defaultName ||
    (ts.canHaveModifiers(stmt) && (ts.getModifiers(stmt) || []).some((m: any) => m.kind === ts.SyntaxKind.DefaultKeyword));
  const splices: any = []; // {start, end, text}
  const appends: any = [];
  const hotCall = (name: any, expr: any) => `__vayu_hot(${JSON.stringify(`${filename}:${name}`)}, ${expr})`;
  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt) && stmt.name) {
      const name = stmt.name.getText();
      if ((/^[A-Z]/.test(name) || isDefault(stmt, name)) && isExported(stmt, name)) {
        appends.push(`${name} = ${hotCall(name, name)};`);
        used.add("hot");
      }
    } else if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name) || !decl.initializer) continue;
        const name = decl.name.getText();
        const init = decl.initializer;
        if (!(/^[A-Z]/.test(name) || isDefault(stmt, name))) continue;
        if (!isExported(stmt, name)) continue;
        if (!(ts.isArrowFunction(init) || ts.isFunctionExpression(init))) continue;
        splices.push({
          start: init.getStart(sf), end: init.end,
          text: hotCall(name, code.slice(init.getStart(sf), init.end)),
        });
        used.add("hot");
      }
    } else if (ts.isExportAssignment(stmt)) {
      const expr = stmt.expression;
      if (ts.isArrowFunction(expr) || ts.isFunctionExpression(expr)) {
        splices.push({
          start: expr.getStart(sf), end: expr.end,
          text: hotCall("default", code.slice(expr.getStart(sf), expr.end)),
        });
        used.add("hot");
      }
    }
  }
  let out = code;
  for (let i = splices.length - 1; i >= 0; i--) {
    out = out.slice(0, splices[i].start) + splices[i].text + out.slice(splices[i].end);
  }
  if (appends.length) out += "\n" + appends.join("\n") + "\n";
  return out;
}

function isJsx(node: any) {
  return ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node);
}
function collectTopJsx(node: any, out: any) {
  if (isJsx(node)) { out.push(node); return; }
  node.forEachChild((child: any) => collectTopJsx(child, out));
}

/** Compile an expression node to code, transforming any JSX inside it. */
function genExpr(node: any, ctx: any): string {
  const inner: any = [];
  node.forEachChild((child: any) => collectTopJsx(child, inner));
  if (isJsx(node)) return genJsx(node, ctx);
  let text = ctx.source.slice(node.getStart(ctx.sf), node.end);
  const base = node.getStart(ctx.sf);
  for (let i = inner.length - 1; i >= 0; i--) {
    const n = inner[i];
    text = text.slice(0, n.getStart(ctx.sf) - base) + genJsx(n, ctx) + text.slice(n.end - base);
  }
  return text;
}

function tagName(node: any) {
  const opening = ts.isJsxElement(node) ? node.openingElement : node;
  return opening.tagName.getText();
}
function isComponentTag(tag: any) {
  return /^[A-Z]/.test(tag) || tag.includes(".");
}
function attributes(node: any) {
  const opening = ts.isJsxElement(node) ? node.openingElement : node;
  return opening.attributes.properties;
}
function childrenOf(node: any) {
  return ts.isJsxElement(node) || ts.isJsxFragment(node) ? node.children : [];
}

function genChildValue(child: any, ctx: any): string {
  if (ts.isJsxText(child)) return JSON.stringify(cleanJsxText(child.text));
  if (ts.isJsxExpression(child)) return child.expression ? `(${genExpr(child.expression, ctx)})` : "null";
  return genJsx(child, ctx);
}
function meaningfulChildren(node: any) {
  return childrenOf(node).filter((c: any) => {
    if (ts.isJsxText(c)) return cleanJsxText(c.text) !== "";
    if (ts.isJsxExpression(c)) return !!c.expression;
    return true;
  });
}

function genJsx(node: any, ctx: any): string {
  if (ts.isJsxFragment(node)) {
    ctx.used.add("h"); ctx.used.add("Fragment");
    const kids: string[] = meaningfulChildren(node).map((c: any) => genChildValue(c, ctx));
    return `__vayu_h(__vayu_Fragment, null${kids.length ? ", " + kids.join(", ") : ""})`;
  }
  const tag = tagName(node);
  if (isComponentTag(tag)) return genComponent(node, tag, ctx);
  const scope = { next: 0 };
  if (ctx.target === "server" || SVG.has(tag) || !isTemplateAble(node)) {
    return genH(node, tag, ctx, scope);
  }
  return genTemplate(node, tag, ctx, scope);
}

function genComponent(node: any, tag: any, ctx: any) {
  ctx.used.add("createComponent");
  const props: any = [];
  for (const attr of attributes(node)) {
    if (ts.isJsxSpreadAttribute(attr)) {
      props.push(`...(${genExpr(attr.expression, ctx)})`);
      continue;
    }
    const name = attr.name.getText();
    if (!attr.initializer) props.push(`${JSON.stringify(name)}: true`);
    else if (ts.isStringLiteral(attr.initializer)) props.push(`${JSON.stringify(name)}: ${JSON.stringify(decodeJsxEntities(attr.initializer.text))}`);
    else if (ts.isJsxExpression(attr.initializer) && attr.initializer.expression) {
      // Reactive prop getter: the child tracks the parent's signal directly.
      props.push(`get ${JSON.stringify(name)}() { return (${genExpr(attr.initializer.expression, ctx)}); }`);
    }
  }
  const kids = meaningfulChildren(node);
  if (kids.length === 1) {
    props.push(`get children() { return ${genChildValue(kids[0], ctx)}; }`);
  } else if (kids.length > 1) {
    props.push(`get children() { return [${kids.map((c: any) => genChildValue(c, ctx)).join(", ")}]; }`);
  }
  return `__vayu_createComponent(${tag}, { ${props.join(", ")} })`;
}

function genH(node: any, tag: any, ctx: any, scope: any = { next: 0 }) {
  ctx.used.add("h");
  const id = scope.next++;
  const props: any = [];
  if (ctx.hydrate && ctx.target === "server") props.push(`"data-vb": ${JSON.stringify(String(id))}`);
  for (const attr of attributes(node)) {
    if (ts.isJsxSpreadAttribute(attr)) { props.push(`...(${genExpr(attr.expression, ctx)})`); continue; }
    const name = attr.name.getText();
    if (!attr.initializer) props.push(`${JSON.stringify(name)}: true`);
    else if (ts.isStringLiteral(attr.initializer)) props.push(`${JSON.stringify(name)}: ${JSON.stringify(decodeJsxEntities(attr.initializer.text))}`);
    else if (ts.isJsxExpression(attr.initializer) && attr.initializer.expression) {
      const expr = attr.initializer.expression;
      if (/^on[A-Z]/.test(name) || name === "ref") props.push(`${JSON.stringify(name)}: (${genExpr(expr, ctx)})`);
      else props.push(`${JSON.stringify(name)}: () => (${genExpr(expr, ctx)})`);
    }
  }
  const kids: any = [];
  for (const c of meaningfulChildren(node)) {
    if (ts.isJsxExpression(c) && c.expression && !isJsx(c.expression)) {
      if (ts.isStringLiteral(c.expression)) { kids.push(JSON.stringify(c.expression.text)); continue; }
      const slotId = scope.next++;
      const value = `() => (${genExpr(c.expression, ctx)})`;
      if (ctx.hydrate && ctx.target === "server") {
        kids.push(`{ __vayuMarker: "vb:${slotId}" }`, value, `{ __vayuMarker: "/vb:${slotId}" }`);
      } else kids.push(value);
    } else if ((ts.isJsxElement(c) || ts.isJsxSelfClosingElement(c)) && !isComponentTag(tagName(c))) {
      kids.push(genH(c, tagName(c), ctx, scope));
    } else if (ts.isJsxText(c)) {
      kids.push(JSON.stringify(cleanJsxText(c.text)));
    } else {
      const slotId = scope.next++;
      const value = genChildValue(c, ctx);
      if (ctx.hydrate && ctx.target === "server") {
        kids.push(`{ __vayuMarker: "vb:${slotId}" }`, value, `{ __vayuMarker: "/vb:${slotId}" }`);
      } else kids.push(value);
    }
  }
  return `__vayu_h(${JSON.stringify(tag)}, { ${props.join(", ")} }${kids.length ? ", " + kids.join(", ") : ""})`;
}

function isTemplateAble(node: any) {
  // Intrinsic roots always template-compile; component/fragment children
  // become placeholder insertions inside the cloned template.
  const tag = tagName(node);
  if (isComponentTag(tag) || SVG.has(tag)) return false;
  for (const child of childrenOf(node)) {
    if ((ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child)) &&
        !isComponentTag(tagName(child)) && SVG.has(tagName(child))) return false;
  }
  return true;
}

function genTemplate(node: any, tag: any, ctx: any, scope: any = { next: 0 }) {
  ctx.used.add("template");
  const bindings: any = []; // {path, code(varName)}
  let html = "";
  buildHtml(node, [], ctx, bindings, (s: any) => { html += s; }, scope);
  const vars: any = new Map();
  const varFor = (path: any) => {
    const key = Array.isArray(path) ? path.join(".") : path;
    if (!vars.has(key)) vars.set(key, key === "" ? "_r" : `_n${vars.size}`);
    return vars.get(key);
  };
  const bindingCode = bindings.map((b: any) => b.code(varFor)).join("\n");
  if ([...vars.keys()].some((k: any) => k.startsWith("claim:"))) ctx.used.add("claimEl");
  const declarations = [...vars.entries()]
    .filter(([key]: any) => key !== "")
    .map(([key, name]: any) => {
      if (key.startsWith("claim:")) {
        return `const ${name} = __vayu_claimEl(_r, ${key.slice(6)});`;
      }
      const path = key.split(".").map(Number);
      return `const ${name} = _r${path.map((i: any) => `.childNodes[${i}]`).join("")};`;
    }).join("\n");
  return `(() => { const _r = __vayu_template(${JSON.stringify(html)}); ${declarations} ${bindingCode} return _r; })()`;
}

function buildHtml(node: any, path: any, ctx: any, bindings: any, emit: any, scope: any = { next: 0 }) {
  const tag = tagName(node);
  const id = scope.next++;
  const varKey = ctx.hydrate ? (path.length === 0 ? "" : `claim:${id}`) : path.join(".");
  const varForPath = (varFor: any) => ctx.hydrate && path.length > 0 ? varFor(varKey) : varFor(path);
  emit(`<${tag}`);
  if (ctx.hydrate) emit(` data-vb="${id}"`);
  for (const attr of attributes(node)) {
    if (ts.isJsxSpreadAttribute(attr)) {
      ctx.used.add("spread");
      const expr = genExpr(attr.expression, ctx);
      bindings.push({ code: (varFor: any) => `__vayu_spread(${varForPath(varFor)}, () => (${expr}));` });
      continue;
    }
    const rawName = attr.name.getText();
    const name = rawName === "className" ? "class" : rawName === "htmlFor" ? "for" : rawName;
    if (!attr.initializer) { emit(` ${name}="${/^(aria-|data-)/.test(name) ? "true" : ""}"`); continue; }
    if (ts.isStringLiteral(attr.initializer)) {
      emit(` ${name}="${escapeAttr(decodeJsxEntities(attr.initializer.text))}"`);
      continue;
    }
    if (ts.isJsxExpression(attr.initializer) && attr.initializer.expression) {
      const exprNode = attr.initializer.expression;
      const expr = genExpr(exprNode, ctx);
      if (/^on[A-Z]/.test(rawName)) {
        ctx.used.add("on");
        const event = rawName.slice(2).toLowerCase();
        bindings.push({ code: (varFor: any) => `__vayu_on(${varForPath(varFor)}, ${JSON.stringify(event)}, (${expr}));` });
      } else if (rawName === "ref") {
        bindings.push({ code: (varFor: any) => `{ const __ref = (${expr}); if (typeof __ref === "function") __ref(${varForPath(varFor)}); else if (__ref && typeof __ref === "object") __ref.current = ${varForPath(varFor)}; }` });
      } else if (name === "class") {
        ctx.used.add("bindClass");
        bindings.push({ code: (varFor: any) => `__vayu_bindClass(${varForPath(varFor)}, () => (${expr}));` });
      } else if (rawName === "classList") {
        ctx.used.add("bindClassList");
        bindings.push({ code: (varFor: any) => `__vayu_bindClassList(${varForPath(varFor)}, () => (${expr}));` });
      } else if (rawName === "style") {
        ctx.used.add("bindStyle");
        bindings.push({ code: (varFor: any) => `__vayu_bindStyle(${varForPath(varFor)}, () => (${expr}));` });
      } else if (rawName === "innerHTML" || rawName === "textContent") {
        ctx.used.add("applyProp");
        bindings.push({ code: (varFor: any) => `__vayu_applyProp(${varForPath(varFor)}, ${JSON.stringify(rawName)}, () => (${expr}));` });
      } else {
        ctx.used.add("bindAttr");
        bindings.push({ code: (varFor: any) => `__vayu_bindAttr(${varForPath(varFor)}, ${JSON.stringify(name)}, () => (${expr}));` });
      }
    }
  }
  emit(">");
  if (VOID.has(tag)) return;
  let childIndex = 0;
  for (const child of childrenOf(node)) {
    if (ts.isJsxText(child)) {
      const text = cleanJsxText(child.text);
      if (!text) continue;
      emit(escapeText(text));
      childIndex++;
    } else if (ts.isJsxExpression(child)) {
      if (!child.expression) continue;
      const exprNode = child.expression;
      if (ts.isStringLiteral(exprNode)) {
        emit(escapeText(exprNode.text));
        childIndex++;
        continue;
      }
      const slotId = scope.next++;
      emit(ctx.hydrate ? `<!--vb:${slotId}--><!--/vb:${slotId}-->` : "<!---->");
      const expr = genExpr(exprNode, ctx);
      const placeholderPath = [...path, childIndex];
      if (ctx.hydrate) {
        ctx.used.add("insertClaim");
        bindings.push({
          code: () => `__vayu_insertClaim(_r, ${slotId}, () => (${expr}));`,
        });
      } else {
        const simpleText = ts.isPropertyAccessExpression(exprNode) || ts.isIdentifier(exprNode) || ts.isNumericLiteral(exprNode);
        ctx.used.add(simpleText ? "insertText" : "insert");
        bindings.push({
          code: (varFor: any) => `__vayu_${simpleText ? "insertText" : "insert"}(${varForPath(varFor)}, () => (${expr}), ${varFor(placeholderPath)});`,
        });
      }
      childIndex++;
    } else if (ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child)) {
      if (isComponentTag(tagName(child))) {
        const slotId = scope.next++;
        emit(ctx.hydrate ? `<!--vb:${slotId}--><!--/vb:${slotId}-->` : "<!---->");
        const code = genJsx(child, ctx);
        const placeholderPath = [...path, childIndex];
        if (ctx.hydrate) {
          ctx.used.add("insertClaimOnce");
          bindings.push({
            code: () => `__vayu_insertClaimOnce(_r, ${slotId}, () => (${code}));`,
          });
        } else {
          ctx.used.add("insert");
          bindings.push({
            code: (varFor: any) => `__vayu_insert(${varForPath(varFor)}, ${code}, ${varFor(placeholderPath)});`,
          });
        }
      } else {
        buildHtml(child, [...path, childIndex], ctx, bindings, emit, scope);
      }
      childIndex++;
    } else if (ts.isJsxFragment(child)) {
      const slotId = scope.next++;
      emit(ctx.hydrate ? `<!--vb:${slotId}--><!--/vb:${slotId}-->` : "<!---->");
      const code = genJsx(child, ctx);
      const placeholderPath = [...path, childIndex];
      if (ctx.hydrate) {
        ctx.used.add("insertClaimOnce");
        bindings.push({
          code: () => `__vayu_insertClaimOnce(_r, ${slotId}, () => (${code}));`,
        });
      } else {
        ctx.used.add("insert");
        bindings.push({
          code: (varFor: any) => `__vayu_insert(${varForPath(varFor)}, ${code}, ${varFor(placeholderPath)});`,
        });
      }
      childIndex++;
    }
  }
  emit(`</${tag}>`);
}

/** Scope CSS class names with a suffix; returns {css, map}. */
export function compileCss(css: any, scopeId: any) {
  const map: Record<string, string> = {};
  const scoped = css.replace(/\.([a-zA-Z_][\w-]*)/g, (m: any, name: any) => {
    if (!map[name]) map[name] = `${name}__${scopeId}`;
    return `.${map[name]}`;
  });
  return { css: scoped, map };
}

/**
 * Generate a routes module from a file-routing directory.
 * index.tsx -> /, [id].tsx -> /:id, [...rest].tsx -> /*rest, layout.tsx wraps children.
 */
export async function generateFileRoutes(dir: any, options: any = {}) {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const importPrefix = options.importPrefix || "./routes";
  const entries: any = [];
  const walk = (current: any, routePath: any) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full, routePath + "/" + segment(entry.name));
      } else if (/\.(tsx|ts|jsx|js)$/.test(entry.name)) {
        const base = entry.name.replace(/\.(tsx|ts|jsx|js)$/, "");
        const rel = path.relative(dir, full).replace(/\\/g, "/");
        if (base === "layout") entries.push({ path: routePath || "/", layout: true, file: rel });
        else if (base === "index") entries.push({ path: routePath || "/", file: rel });
        else entries.push({ path: (routePath + "/" + segment(base)).replace(/\/+/g, "/"), file: rel });
      }
    }
  };
  const segment = (s: any) => {
    if (s.startsWith("[...") && s.endsWith("]")) return "*" + s.slice(4, -1);
    if (s.startsWith("[") && s.endsWith("]")) return ":" + s.slice(1, -1);
    return s;
  };
  walk(dir, "");
  entries.sort((a: any, b: any) => a.path.localeCompare(b.path));
  const imports = entries.map((e: any, i: any) => `import Route${i} from ${JSON.stringify(importPrefix + "/" + e.file)};`).join("\n");
  const routes = entries.map((e: any, i: any) =>
    `  { path: ${JSON.stringify(e.path)}, ${e.layout ? "layout" : "component"}: Route${i} },`).join("\n");
  return `// Generated by vayu-ui file routing. Do not edit.\n${imports}\n\nexport const routes = [\n${routes}\n];\n`;
}

/** Vite plugin (no vite dependency; plain plugin object). */
export function vitePlugin(options: any = {}) {
  return {
    name: "vayu-ui",
    enforce: "pre",
    transform(code: any, id: any) {
      if (!/\.(tsx|jsx)$/.test(id)) return null;
      const result = compile(code, { filename: id, ...options });
      return { code: result.code, map: result.map };
    },
  };
}
