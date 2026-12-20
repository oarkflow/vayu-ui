#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
node examples/ssr-hydration/check.mjs
