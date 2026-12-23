import { test } from "node:test";
import assert from "node:assert";
import { setupDom, tick } from "./helpers/dom.js";

test("router: nested layout, params, guard, loader, 404", async () => {
  setupDom();
  const { h, mount } = await import("../dist/index.js");
  const { createRouter, Router } = await import("../dist/router.js");
  const Layout = (p) => h("div", null, h("nav", null, "NAV"), p.children);
  const router = createRouter({
    mode: "memory", initialPath: "/",
    routes: [{ path: "/", layout: Layout, children: [
      { path: "", component: () => h("h1", null, "Home") },
      { path: "users/:id", component: (p) => h("h1", null, "User ", () => p.params().id, " data:", () => p.data()),
        loader: async ({ params }) => "loaded-" + params.id },
      { path: "admin", component: () => h("h1", null, "Admin"), guard: () => "/login" },
      { path: "login", component: () => h("h1", null, "Login") },
    ]}],
  });
  const c = document.createElement("div"); document.body.appendChild(c);
  mount(() => h(Router, { router, fallback: h("h1", null, "404") }), c);
  await tick();
  assert.match(c.innerHTML, /NAV/); assert.match(c.innerHTML, /Home/);
  await router.navigate("/users/7"); await tick();
  assert.match(c.innerHTML, /User 7/);
  assert.match(c.innerHTML, /loaded-7/);
  await router.navigate("/admin"); await tick();
  assert.match(c.innerHTML, /Login/);
  await router.navigate("/missing"); await tick();
  assert.match(c.innerHTML, /404/);
});

test("store: deep reactivity, defineStore actions/getters/reset", async () => {
  setupDom();
  const { createEffect } = await import("../dist/index.js");
  const { createStore, defineStore } = await import("../dist/store.js");
  const [state, setState] = createStore({ user: { name: "a" }, count: 0 });
  const seen = [];
  createEffect(() => seen.push(state.user.name));
  setState("user", "name", "b");
  setState({ count: 5 });
  assert.deepEqual(seen, ["a", "b"]);
  assert.equal(state.count, 5);

  const useCart = defineStore("cart-test", {
    state: () => ({ items: [] }),
    getters: { total: (s) => s.items.length },
    actions: { add(x) { this.items = [...this.items, x]; } },
  });
  const cart = useCart();
  cart.add("book");
  assert.equal(cart.total, 1);
  cart.$reset();
  assert.equal(cart.total, 0);
});

test("data: query dedupe/cache/invalidate, mutation optimistic rollback", async () => {
  setupDom();
  const { createQuery, createMutation, QueryClient } = await import("../dist/data.js");
  const client = new QueryClient();
  let calls = 0;
  const fetcher = async () => { calls++; return ["a"]; };
  const q1 = createQuery(["items"], fetcher, { client, staleTime: 10000 });
  const _q2 = createQuery(["items"], fetcher, { client, staleTime: 10000 });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(calls, 1);
  assert.deepEqual(q1.data(), ["a"]);
  client.invalidate(["items"]);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(calls, 2);

  const mutation = createMutation(async () => { throw new Error("nope"); }, {
    client, queryKey: ["items"],
    optimistic: (prev) => [...prev, "optimistic"],
  });
  await assert.rejects(() => mutation.mutateAsync());
  assert.deepEqual(client.getQueryData(["items"]), ["a"]); // rolled back
});

test("forms: validation, touched, submit", async () => {
  setupDom();
  const { createForm, validateWith, required, email } = await import("../dist/forms.js");
  let submitted = null;
  const form = createForm({
    initialValues: { email: "" },
    validate: validateWith({ email: [required(), email()] }),
    onSubmit: (v) => { submitted = v; },
  });
  assert.equal(await form.handleSubmit(), false);
  assert.match(form.errors.peek().email, /Required/);
  form.setValue("email", "sujit@example.com");
  assert.equal(await form.handleSubmit(), true);
  assert.equal(submitted.email, "sujit@example.com");
});

test("server: SSR escaping, stream, islands, server fn, prerender", async () => {
  const savedDocument = globalThis.document;
  delete globalThis.document; // SSR runs without a DOM, like a real server
  try {
  const { h, For } = await import("../dist/index.js");
  const { renderToString, renderToStream, Island, defineServerFn, createRequestHandler, prerender } =
    await import("../dist/server.js");
  const App = () => h("main", null,
    h("h1", null, "<script>alert(1)</script>"),
    h("ul", null, h(For, { each: [1, 2], children: (n) => h("li", null, n) })),
    h(Island, { name: "counter", props: { initial: 2 }, component: (p) => h("button", null, p.initial) }));
  const html = await renderToString(App);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /data-vayu-island="counter"/);
  let streamed = "";
  for await (const chunk of renderToStream(App)) streamed += chunk;
  assert.equal(streamed, html);

  defineServerFn("mul", async (a, b) => a * b);
  const handler = createRequestHandler({ render: async () => html });
  const res = await handler(new Request("http://x/__vayu/fn/mul", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ args: [3, 4] }),
  }));
  assert.deepEqual(await res.json(), { result: 12 });

  const fs = await import("node:fs");
  const os = await import("node:os");
  const dir = fs.mkdtempSync(os.tmpdir() + "/vayu-ssg-");
  const written = await prerender({ outDir: dir, routes: [
    { path: "/", render: async () => html },
    { path: "/about", html: "<h1>About</h1>" },
  ]});
  assert.equal(written.length, 2);
  assert.ok(fs.existsSync(dir + "/about/index.html"));
  } finally { globalThis.document = savedDocument; }
});

test("cli: create + build produces runnable dist", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  const { createApp, buildApp } = await import("../dist/cli.js");
  const dir = fs.mkdtempSync(os.tmpdir() + "/vayu-app-");
  await createApp(dir, "demo");
  assert.ok(fs.existsSync(path.join(dir, "src/App.tsx")));
  const scaffoldPkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
  assert.equal(scaffoldPkg.scripts.dev, "vayu dev");
  assert.equal(scaffoldPkg.scripts.build, "vayu build");
  assert.equal(scaffoldPkg.scripts.preview, "vayu preview");
  const rootPkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.match(rootPkg.scripts.dev, /--root playground/);
  assert.match(rootPkg.scripts.build, /--root playground --hydrate/);
  assert.ok(rootPkg.scripts.release, "guided publish script");
  assert.ok(rootPkg.scripts.prepublishOnly, "pnpm publish gate");
  await buildApp({ root: dir, bundle: false });
  assert.ok(fs.existsSync(path.join(dir, "dist/index.html")));
  assert.ok(fs.existsSync(path.join(dir, "dist/src/main.js")));
  assert.ok(fs.existsSync(path.join(dir, "dist/__vayu/dist/index.js")));
  const appJs = fs.readFileSync(path.join(dir, "dist/src/App.js"), "utf8");
  assert.match(appJs, /__vayu_template/);
});

test("single main entry exports the whole API", async () => {
  const v = await import("../dist/index.js");
  for (const name of [
    "signal", "computed", "createApp", "mount", "hydrate", "Show", "For",
    "createRouter", "Router", "Link", "useParams",
    "createStore", "defineStore",
    "createQuery", "createMutation", "createResource", "serverFn",
    "createForm", "validators", "required",
    "renderToString", "renderToStream", "Island", "defineServerFn", "prerender",
    "mountDevtools", "testRender", "fireEvent", "loadCompiler",
  ]) {
    assert.ok(v[name] !== undefined, `missing main-entry export: ${name}`);
  }
  const { compile } = await v.loadCompiler();
  const { code } = compile("export default function App(){ return <main>hi</main>; }");
  assert.match(code, /from "vayu"/, "compiled output imports main entry only");
  assert.doesNotMatch(code, /vayu\//, "no subpath imports in compiled output");
});

test("React-like composable components with hooks", async () => {
  const { h, mount, useState, useMemo, useEffect, useRef, createContext, useContext } =
    await import("../dist/index.js");
  const Theme = createContext("light");
  const seen = [];
  function Card(props) {
    return h("section", null, h("h2", null, props.title), props.children);
  }
  function Counter() {
    const [count, setCount] = useState(0);
    const double = useMemo(() => count() * 2);
    const ref = useRef(0);
    useEffect(() => { seen.push(count()); return () => seen.push("cleanup:" + count()); });
    const theme = useContext(Theme);
    return h(Card, { title: theme },
      h("button", { onClick: () => { ref.current++; setCount(count() + 1); } },
        "Count: ", count, " / ", double));
  }
  const root = document.createElement("div");
  document.body.appendChild(root);
  const dispose = mount(() => h(Theme.Provider, { value: "dark" }, () => h(Counter)), root);
  assert.match(root.textContent, /dark/);
  assert.match(root.textContent, /Count: 0 \/ 0/);
  root.querySelector("button").click();
  assert.match(root.textContent, /Count: 1 \/ 2/);
  assert.deepEqual(seen, [0, "cleanup:1", 1]);
  dispose();
});

test("utility CSS: variants, arbitrary, opacity, preflight, @apply", async () => {
  const { generateCss, expandApply, cx, preflightCss } = await import("../dist/index.js");
  const css = generateCss(
    ["px-4", "bg-blue-600", "hover:bg-blue-700", "md:flex", "dark:bg-slate-900",
     "w-[37px]", "-mt-2", "bg-red-500/50", "group-hover:opacity-100",
     "grid-cols-3", "text-sm", "unknown-thing"],
    { preflight: false },
  );
  assert.match(css, /\.px-4\{padding-left:1rem;padding-right:1rem\}/);
  assert.match(css, /hover\\:bg-blue-700:hover/);
  assert.match(css, /@media \(min-width:768px\)/);
  assert.match(css, /\.dark \.dark\\:bg-slate-900/);
  assert.match(css, /width:37px/);
  assert.match(css, /margin-top:-0\.5rem/);
  assert.match(css, /color-mix\(in srgb, #ef4444 50%, transparent\)/);
  assert.match(css, /\.group:hover \.group-hover\\:opacity-100/);
  assert.doesNotMatch(css, /unknown-thing/);
  assert.match(preflightCss, /box-sizing:border-box/);
  assert.match(generateCss(["flex"]), /box-sizing:border-box/);
  assert.match(expandApply(".btn{ @apply px-4 py-2 bg-blue-600; }"),
    /\.btn\{ padding-left:1rem;padding-right:1rem;padding-top:0\.5rem;padding-bottom:0\.5rem;background-color:#2563eb; \}/);
  assert.equal(cx("a", false && "b", { c: true, d: false }), "a c");
});

test("useForm: register validation, handleSubmit, field array, reset", async () => {
  setupDom();
  const { h, mount, useForm, useFieldArray, installShims } = await import("../dist/index.js");
  assert.ok(Array.isArray(installShims()));
  let form;
  let submitted = null;
  function Signup() {
    form = useForm({ defaultValues: { email: "", members: [{ email: "" }] }, mode: "onChange" });
    const members = useFieldArray({ control: form.control, name: "members" });
    form._members = members;
    return h("form", {
      onSubmit: form.handleSubmit((values) => { submitted = values; }),
    },
      h("input", { ...form.register("email", {
        required: "Email is required",
        pattern: { value: /@/, message: "Invalid email" },
      }) }),
      h("button", { type: "submit" }, "Join"));
  }
  const root = document.createElement("div");
  document.body.appendChild(root);
  mount(Signup, root);
  const input = root.querySelector("input");
  input.value = "not-an-email";
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
  input.dispatchEvent(new window.Event("change", { bubbles: true }));
  await tick();
  assert.equal(form.formState.errors().email?.message, "Invalid email");
  assert.equal(form.getValues("email"), "not-an-email");
  assert.equal(form.formState.isDirty(), true);
  input.value = "ada@example.com";
  input.dispatchEvent(new window.Event("change", { bubbles: true }));
  await tick();
  assert.equal(form.formState.errors().email, undefined);
  form._members.append({ email: "grace@example.com" });
  assert.equal(form._members.fields().length, 2);
  form._members.remove(0);
  assert.equal(form.getValues("members")[0].email, "grace@example.com");
  const ok = await form.handleSubmit((values) => { submitted = values; })();
  assert.equal(ok, true);
  assert.equal(submitted.email, "ada@example.com");
  assert.equal(form.formState.submitCount(), 1);
  form.reset();
  assert.equal(form.getValues("email"), "");
  assert.equal(form.formState.isDirty(), false);
});

test("history router changes the URL and handles back/forward", async () => {
  setupDom();
  const { h, mount, createRouter, Router, Link } = await import("../dist/index.js");
  const router = createRouter({
    mode: "history",
    routes: [
      { path: "/", component: () => h("h1", null, "Home") },
      { path: "/users/:id", component: () => h("h1", null, "User") },
    ],
  });
  const root = document.createElement("div");
  document.body.appendChild(root);
  mount(() => h("div", null,
    h(Link, { router, to: "/users/42" }, "User 42"),
    h(Router, { router })), root);
  await tick();
  assert.equal(window.location.pathname, "/");
  root.querySelector("a").click();
  await tick();
  assert.equal(window.location.pathname, "/users/42");
  assert.match(root.textContent, /User/);
  window.history.back();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(window.location.pathname, "/");
  assert.match(root.textContent, /Home/);
});

test("useForm register() exposes aria-invalid reactively and aria-required", async () => {
  const { useForm } = await import("../dist/forms.js");
  const { createRoot } = await import("../dist/index.js");
  await createRoot(async dispose => {
    const { register, handleSubmit, formState, setValue } = useForm({ defaultValues: { email: "" } });
    const props = register("email", { required: "Email is required" });
    assert.equal(props["aria-required"], "true");
    assert.equal(props["aria-invalid"](), undefined, "valid before validation");
    await handleSubmit(() => {})();
    assert.ok(formState.errors().email);
    assert.equal(props["aria-invalid"](), "true", "invalid after a failed submit");
    setValue("email", "a@b.c");
    await handleSubmit(() => {})();
    assert.equal(props["aria-invalid"](), undefined, "cleared once valid");
    assert.equal(register("optional")["aria-required"], undefined);
    dispose();
  });
});
