#!/usr/bin/env bash
# Guided publish of the vayu-ui library to npm.
# Plain `pnpm publish` also works: the prepublishOnly script runs the
# test suite and verifies the package before publishing.
# Auth once:  pnpm login   (or npm login — same registry credentials)
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION=$(node -p "require('./package.json').version")
echo "Publishing vayu-ui@$VERSION"

if ! pnpm whoami >/dev/null 2>&1 && ! npm whoami >/dev/null 2>&1; then
  echo "Not logged in to npm. Run: pnpm login" >&2
  exit 1
fi
echo "npm user: $(pnpm whoami 2>/dev/null || npm whoami)"

if npm view "vayu-ui@$VERSION" version >/dev/null 2>&1; then
  echo "vayu-ui@$VERSION is already published. Bump the version first." >&2
  exit 1
fi

pnpm test
node bench/size.mjs
pnpm pack --dry-run
read -r -p "Publish vayu-ui@$VERSION to npm (public)? [y/N] " answer
case "$answer" in
  y|Y) ;;
  *) echo "Aborted."; exit 1 ;;
esac
pnpm publish --access public --no-git-checks
echo "Published. Verify: npm view vayu-ui@$VERSION"
npm view "vayu-ui@$VERSION" name version dist.tarball
