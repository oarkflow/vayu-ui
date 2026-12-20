# Progressive web apps

PWA support is opt-in when scaffolding an app:

```sh
vayu-ui create my-app --pwa
```

The scaffold adds `manifest.webmanifest`, Vayu install icons in SVG and PNG
formats, a production-only service worker registration, and `public/sw.js`.
The regular `vayu-ui build` copies `public/` into the output directory, so the
manifest, worker, and icons ship with the app without another plugin.

The worker precaches the app shell during install, removes old Vayu cache
versions during activation, serves same-origin static files from cache when
available, and refreshes them in the background. Navigations try the network
first and fall back to the cached app shell offline. Requests under `/api/`
and `/__vayu/` are excluded so app data and development runtime modules are
not silently cached. Only successful same-origin basic responses are cached.

The manifest URLs and registration scope are relative to the app base path.
Deploy the site over HTTPS (localhost is also treated as secure by browsers).
Review the cache policy if your app serves authenticated or frequently changing
static responses, and update the worker cache version when changing cache
semantics. Add app-specific icons and metadata before shipping a branded app.

This starter worker is a small offline baseline. It does not cache API data,
provide background sync, or show update prompts; apps that need those behaviors
should add them deliberately.
