// ESLint plugin for Vayu UI (flat config):
//   import vayu from "vayu-ui/eslint-plugin";
//   export default [vayu.configs.recommended];
//
// Rules target the mistakes that fine-grained reactivity makes easy:
//   vayu/no-props-destructuring   destructuring props loses reactivity
//   vayu/no-unsafe-inner-html     innerHTML must go through sanitizeHtml()
//   vayu/no-react-imports         importing React alongside Vayu is a porting leftover
type Node = any;
type Context = { report(d: { node: Node; messageId: string; data?: Record<string, string> }): void };

const isComponentName = (name?: string) => !!name && /^[A-Z]/.test(name);

function checkParams(context: Context, fn: Node, name?: string) {
  if (!isComponentName(name)) return;
  const first = fn.params?.[0];
  if (first && first.type === "ObjectPattern") context.report({ node: first, messageId: "destructured", data: { name: name! } });
}

const noPropsDestructuring = {
  meta: {
    type: "problem",
    docs: { description: "Disallow destructuring component props; components run once, so destructured values never update." },
    messages: { destructured: "Don't destructure props in `{{name}}`: values are read once and lose reactivity. Read `props.x` instead." },
    schema: [],
  },
  create(context: Context) {
    return {
      FunctionDeclaration: (node: Node) => checkParams(context, node, node.id?.name),
      VariableDeclarator: (node: Node) => {
        const init = node.init;
        if (init && (init.type === "ArrowFunctionExpression" || init.type === "FunctionExpression") && node.id?.type === "Identifier") {
          checkParams(context, init, node.id.name);
        }
      },
    };
  },
};

const noUnsafeInnerHtml = {
  meta: {
    type: "problem",
    docs: { description: "Require innerHTML values to be passed through sanitizeHtml() (or be string literals)." },
    messages: { unsafe: "`innerHTML` must be a string literal or wrapped in sanitizeHtml() to prevent XSS." },
    schema: [],
  },
  create(context: Context) {
    const safe = (expr: Node): boolean => {
      if (!expr) return true;
      if (expr.type === "Literal" || (expr.type === "TemplateLiteral" && expr.expressions.length === 0)) return true;
      if (expr.type === "CallExpression" && expr.callee.type === "Identifier" && expr.callee.name === "sanitizeHtml") return true;
      if (expr.type === "ArrowFunctionExpression" && expr.body.type !== "BlockStatement") return safe(expr.body);
      return false;
    };
    return {
      JSXAttribute(node: Node) {
        if (node.name?.name !== "innerHTML") return;
        const v = node.value;
        if (!v || v.type === "Literal") return;
        if (v.type === "JSXExpressionContainer" && !safe(v.expression)) context.report({ node, messageId: "unsafe" });
      },
      Property(node: Node) {
        if ((node.key?.name === "innerHTML" || node.key?.value === "innerHTML") && !safe(node.value)) context.report({ node, messageId: "unsafe" });
      },
    };
  },
};

const noReactImports = {
  meta: {
    type: "suggestion",
    docs: { description: "Disallow importing react/react-dom; use the equivalent vayu-ui exports." },
    messages: { react: "Import from \"vayu-ui\" instead of \"{{source}}\"." },
    schema: [],
  },
  create(context: Context) {
    return {
      ImportDeclaration(node: Node) {
        const source = String(node.source.value);
        if (source === "react" || source === "react-dom" || source.startsWith("react/") || source.startsWith("react-dom/")) {
          context.report({ node, messageId: "react", data: { source } });
        }
      },
    };
  },
};

const rules = {
  "no-props-destructuring": noPropsDestructuring,
  "no-unsafe-inner-html": noUnsafeInnerHtml,
  "no-react-imports": noReactImports,
};

const plugin: any = { meta: { name: "vayu-ui", version: "1" }, rules, configs: {} };
plugin.configs.recommended = {
  name: "vayu/recommended",
  plugins: { vayu: plugin },
  rules: { "vayu/no-props-destructuring": "error", "vayu/no-unsafe-inner-html": "error", "vayu/no-react-imports": "warn" },
};
export default plugin;
export { rules };
