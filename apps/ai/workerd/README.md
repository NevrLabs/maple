# Running `apps/ai` on workerd

`workerd 2026-12-09` (installed by `bunx workerd`; no Docker needed). Measured on the Mac.

## What works

`bash build.sh` produces `workerd/worker.mjs` — **21 028 747 bytes, 4 094 modules**, `cloudflare:*`
external. Three deploy-time imports stay external because they only appear in dynamic imports on
paths a worker never takes: `@alchemy.run/frontend-frameworks/*` (alchemy's Astro build),
`@vitejs/*` (devtools), `react-devtools-core` (sigil devtools). Without those externals the bundle
cannot be produced at all — that is the whole reason `wrangler.json` + `nodeModules` was abandoned:
this workerd has no `nodeModules` field, so bare specifiers must not survive the bundler.

`workerd serve app.capnp` then parses the config and loads the module graph. Its own words:

```
service main: Uncaught Error: No such module "ws".           <- transitive, no app import
warning: A DurableObjectNamespace referenced the class "ChatSessionObject",
         but no such Durable Object class is exported from the worker.
service main: durableObjectStorage config refers to a service "do-storage",
         but no such service is defined.
service main: The compatibility flag nodejs_compat became the default as of 2026-08-04
```

## Four things left, in order

1. `ws` survives as a bare specifier (nothing in `apps/ai` or `packages/*` imports it; it is a
   transitive optional import). Alias it to an empty stub, or find the dependent and drop it.
2. `ChatSessionObject` is imported into `worker.ts` and used as a generic argument — never
   re-exported — so workerd cannot see the class. `export { ChatSessionObject }` is the fix, and it
   is a one-line change to a file upstream owns.
3. `durableObjectStorage` needs a disk *service* (`(name = "disk", disk = (path = ".", writable = true))`)
   rather than a path, per `workerd.capnp`'s `localDisk` designator.
4. `compatibilityFlags = [ "nodejs_compat" ]` is now the default — drop it.

## Bindings

Hyperdrive does not exist in workerd, so `MAPLE_DB` cannot arrive as it does on Cloudflare: it needs
the PG connection string plus `pg` over `cloudflare:sockets`. Everything else the worker reads is a
var or a secret, which capnp takes directly.

## Where it stands (parked)

Four fixes were attempted after the boot above; two did not take:

- `--alias=ws=./workerd/ws-stub.mjs` — bun still emits `import "ws"`, workerd still refuses to start.
- `export { ChatSessionObject }` in `worker.ts` — workerd still reports *no such class is exported*,
  which means `MapleAi.make` composes the module's exports and does not pass an added one through.
- `durableObjectStorage = (localDisk = "disk")` with `(name = "disk", disk = (path = "do-storage", writable = true))`
  — workerd exits with `invalid path component; part =` (empty), so the disk-service shape is still wrong.
- dropping `nodejs_compat` — correct, that one is done.

Three of the four are fights with alchemy's packaging rather than with workerd, which is the signal:
**the self-host API already runs the AI worker in-process** (`makeMcpFetcher`), so the cheap shim is
a `ChatSessions` layer over `apps/selfhost/src/ai/do-shim.ts` — no second container, no capnp, no
bundle. This directory is kept as the measurement, not as the plan.
