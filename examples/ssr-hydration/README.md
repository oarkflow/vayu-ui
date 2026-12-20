# SSR + node-claiming hydration

Compile the same component twice with `{ hydrate: true }` — server target
for SSR, client target for the browser. Templates carry `data-vb` ids and
slot markers in both outputs, so `hydrate()` claims the SSR DOM nodes by
identity instead of re-creating them.

```bash
./test.sh
```

In an app: `vayu-ui build --hydrate` for the client bundle, and
`compile(src, { target: "server", hydrate: true })` for the server bundle.
