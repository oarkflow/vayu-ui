# Deployment

Vayu's request handler uses the Fetch API, so the same application handler can
run on Node, Bun, Deno, and Fetch-compatible edge platforms. Keep runtime
adapters in the deployment entry point rather than importing them into browser
code.

## Node HTTP server

```ts
import { createServer } from "node:http";
import { createNodeHandler, createRequestHandler } from "vayu-ui/server";
import { render } from "./server-entry.js";

const app = createRequestHandler({
  render: (url, request, context) => render(url, request, context),
  maxBodyBytes: 1_000_000,
  allowedOrigins: ["https://app.example.com"],
});
createServer(createNodeHandler(app)).listen(3000, "127.0.0.1");
```

`createNodeHandler` forwards disconnect cancellation to streaming responses.
Place a reverse proxy in front of it for TLS and public traffic, and configure
proxy buffering so streamed HTML can flush as it is produced.

## Fetch runtimes

The handler itself takes a standard `Request` and returns a `Response`:

```ts
import { createRequestHandler } from "vayu-ui/server";
import { render } from "./server-entry.js";

export default createRequestHandler({ render });
```

This shape can be exported directly from a Fetch runtime entry point. For
platforms that require a named `fetch` export, export the returned handler as
`fetch`. Keep server-only modules in the server entry and build it separately
from the browser entry. `vayu.config.json` controls public files, output path,
base URL, chunking and build targets; deployment-specific environment values
should be supplied by the host rather than committed to that file.

## Server function hardening

Server functions accept JSON `POST` requests only. Vayu enforces a default
1 MB streamed request limit, validates JSON and UTF-8, and rejects cross-origin
requests. Set `maxBodyBytes` and `allowedOrigins` explicitly for the deployment
and validate user authorization inside the function. The origin guard is CSRF
defense in depth, not authentication.

## Rollouts and static hosting

For client-only or prerendered output, serve the configured output directory
as static files and route browser navigations to the generated `index.html`.
Keep hashed assets from the previous release available during rollouts so
already-open tabs can still load lazy chunks. Verify deep-link refreshes and
the configured base path against the actual host.
