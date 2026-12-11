# Running `apps/ai` on workerd

Measured on the Mac, 2026-12-11 (`workerd 2026-12-09` via `bunx workerd`):

| Attempt | Result |
|---|---|
| `bun build --target=browser` | fails: `react-devtools-core`, `node:module`, `child_process` — all reached through `@alchemy.run/sigil` devtools and `@cloudflare/unenv-preset` |
| `bun build --target=bun` (inlines packages) | fails: `@alchemy.run/frontend-frameworks/astro/config` at `alchemy/src/Website/AstroOutput.ts:65`, `@vitejs/devtools/config` at `vite/dist/node/chunks/node.js` — alchemy's barrel is on the graph |
| `bun build --target=bun --packages=external` | **works**: 294 modules, 2 944 800 bytes, `cloudflare:*` external |
| `wrangler.json` with `nodeModules` | rejected: unknown field; workerd's wrangler.json accepts only `main`, `compatibility_date`, `compatibility_flags`, `vars`, `durable_objects`, `exports`, `migrations`, `kv_namespaces`, `r2_buckets`, `triggers`, `queues`, `workflows`, `d1_databases`, `secrets_store_secrets`, `ratelimits`, `no_bundle`, `assets`, `observability`, … |

So the next step is `workerd serve app.capnp` (not wrangler.json), where `nodeModules` is a worker
field, plus the bindings the worker reads. Binding gaps against the workerd compatibility table:
Hyperdrive is **No**, so `MAPLE_DB` has to arrive as something else (`pg` over `cloudflare:sockets`).

```
workerd serve app.capnp     # sockets: *:8787 -> service "main"
```
