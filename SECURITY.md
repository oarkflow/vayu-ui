# Security policy

## Supported versions

Security fixes are released for the latest minor version of `vayu`.

## Reporting a vulnerability

Please do not open a public issue for a vulnerability. Use GitHub's
**Report a vulnerability** (private security advisory) on this repository,
and include:

- the affected version and the module (`vayu/server`, CLI dev server, compiler, ...),
- a minimal reproduction or proof of concept,
- the impact you expect.

You will get an acknowledgement within 5 working days. Fixes are published
with a CHANGELOG entry and, where appropriate, a GitHub security advisory.

## Scope notes

- The dev and preview servers bind to `127.0.0.1` by default and are not
  hardened for public hosting. See [docs/deployment.md](docs/deployment.md).
- `createRequestHandler` provides origin allowlists, request limits, CSP
  nonces and security headers; review them before exposing server functions.
