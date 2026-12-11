#!/bin/bash
# Bundle the AI worker for workerd. `--packages=external` keeps node_modules imports as bare
# specifiers, which is the only mode that gets past alchemy's deploy-time modules
# (`alchemy/src/Website/AstroOutput.ts` -> `@alchemy.run/frontend-frameworks/astro/config`,
# `vite` -> `@vitejs/devtools/config`). workerd then needs `nodeModules` pointing at the install,
# which only the capnp config supports (`workerd serve app.capnp`), not `wrangler.json`.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist/workerd
bun build src/worker.ts --target=bun --format=esm --packages=external \
	--external 'cloudflare:*' --outfile dist/workerd/worker.mjs
echo "bundle: $(wc -c < dist/workerd/worker.mjs) bytes"
