#!/bin/bash
# Bundle the AI worker for workerd, self-contained: this workerd (1.20261127.1) has no
# `nodeModules` field, so bare specifiers cannot be resolved at runtime and the bundle must inline.
# Three imports are deploy-time only and sit in dynamic imports on paths a worker never takes
# (alchemy's Astro build, vite's devtools, sigil's devtools). `ws` is transitive and unused.
set -euo pipefail
cd "$(dirname "$0")/.."
bun build src/worker.ts --target=bun --format=esm \
	--external 'cloudflare:*' \
	--external '@alchemy.run/frontend-frameworks/*' \
	--external '@vitejs/*' \
	--external 'react-devtools-core' \
	--alias=ws=./workerd/ws-stub.mjs \
	--outfile workerd/worker.mjs
echo "bundle: $(wc -c < workerd/worker.mjs) bytes"
