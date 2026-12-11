#!/bin/bash
# Build, then serve the AI worker on workerd. Bindings come later: this proves the module graph
# loads and the export is callable, which is the part that was in doubt.
set -euo pipefail
cd "$(dirname "$0")"
./build.sh
exec bunx workerd serve app.capnp "$@"
