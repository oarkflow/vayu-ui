# Project configuration

New projects include `vayu.config.json`. Vayu also reads JSON from `.vayurc`,
`.vayurc.json`, or `vayu.config` for existing projects. If more than one file
exists, the first matching file in that order is used; `.vayurc` takes
precedence.

```json
{
  "paths": {
    "src": "src",
    "entry": "src/main.tsx",
    "public": "public",
    "out": "dist"
  },
  "base": "/",
  "server": {
    "host": "127.0.0.1",
    "port": 5173,
    "previewPort": 4173
  },
  "build": {
    "bundle": true,
    "chunking": "split",
    "hydrate": false,
    "sourcemap": false,
    "compress": false,
    "target": "es2022",
    "minify": true,
    "entryNames": "[name]-[hash]",
    "chunkNames": "[name]-[hash]",
    "assetNames": "[name]-[hash]"
  }
}
```

The directory settings are project-relative. `paths.src` controls source
scanning and compilation, `paths.entry` selects the module script, `paths.public`
maps files to the site root during development and is copied to the production
output, and `paths.out` controls both build output and preview input. The
top-level `srcDir`, `publicDir`, `outDir`, and `entry` aliases are also accepted.
Configured paths must stay inside the project root.

`base` prefixes generated URLs in dev, build, and preview. Set it to the mount
path used by the deployment, such as `"/console/"`. `server.host`, `server.port`,
and `server.previewPort` set the defaults; CLI flags override them.

## Chunking

`build.chunking` selects the output model:

- `"split"` bundles ESM and splits dynamic imports into hashed chunks.
- `"single"` bundles into one JavaScript file, with no dynamic chunk splitting.
- `"none"` emits unbundled ESM and the small Vayu runtime modules it imports.

`build.bundle` can disable bundling as a direct alternative. `hydrate`,
`sourcemap`, `compress`, `mode`, `target`, and `minify` configure build output.
`entryNames`, `chunkNames`, and `assetNames` pass naming templates to esbuild;
`external` and `define` set external packages and compile-time constants.

CLI flags override configuration where available:

```sh
vayu-ui build --out-dir release --base /console/ --chunking split --hydrate
vayu-ui preview --out-dir release --base /console/
```

Use `pnpm build -- --out-dir release` when invoking the CLI through a package
script. Preview reads the same configured output directory as build.

Configuration files currently use JSON. JavaScript and TypeScript config files
are not evaluated.
