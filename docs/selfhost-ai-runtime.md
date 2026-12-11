# Running the AI runtime outside workerd

> **Superseded — read this first.** workerd itself now runs Workers *and* Durable Objects on your own
> machines, in a cluster, from a `wrangler.json`
> ([workerd.dev](https://workerd.dev/), [compatibility table](https://workerd.dev/docs/cloudflare-compat/)).
> The runtime APIs we rely on are **Yes**: Workers, Durable Objects, RPC, WebSockets, Cron
> (experimental), plus a `docker run cloudflare/workerd` image and a `workerd deploy` that takes
> Workers, Durable Objects and Facets. So the cheapest way to run `apps/ai` in the self-host stack is
> to run it on workerd, unchanged — not to port it to Bun. What that costs:
>
> | Binding | workerd | Consequence |
> |---|---|---|
> | Durable Objects, RPC | Yes | `ChatSessionObject` works as shipped — no shim, no port |
> | Cron | Experimental (`--experimental`) | scheduled handlers need the flag |
> | Queues | Experimental | queue producers/consumers need the flag; not available in a cluster yet |
> | KV, R2, D1, Workflows | Experimental | fine with the flag |
> | **Hyperdrive** | **No** | the one real change: `MAPLE_DB` must become a direct PG connection (`pg` over `cloudflare:sockets`) instead of a Hyperdrive binding |
> | Workers AI | No | already dropped — org model providers (OpenRouter/OpenAI/Anthropic/custom) replace it |
> | Browser Rendering, Containers | No | not used by the AI worker |
>
> Alchemy cannot deploy to workerd today; it stays the source of truth for the worker's bindings and
> can emit the `wrangler.json` `workerd serve` reads. The Bun port below is the fallback if we would
> rather not take the Hyperdrive change or the experimental surface.

Why: the self-hosted stack runs investigations, auto-triage and chat only if the `ChatSession` Durable
Object is reachable. It is not — `apps/selfhost/src/ports.ts:213` leaves the port unbound, so
`InvestigationStarter` (`packages/backend/src/services/errors/InvestigationStarter.ts:113`) answers
`no_binding` and the UI reports `agent_unavailable`. A model provider configured in Settings → AI is
inert there because no turn ever starts.

Decision: port the session to Bun rather than run `apps/ai` under workerd. One process, one binary,
no Cloudflare Queues/Hyperdrive emulation. Chat, investigations and triage then work anywhere the
`maple` binary or the self-host container runs.

## What already exists

| Piece | Where | Portable? |
|---|---|---|
| The turn itself (agent loop, tools, diagnosis, review) | `apps/ai/src/chat/turn-runner.ts` | Yes — Effect, no Worker APIs on the main path |
| The runtime layer the turn builds | `apps/ai/src/chat/do-runtime.ts` (`chatPlatformLayer`) | Yes |
| The session's responsibilities | `apps/ai/src/chat/ChatSession.ts` | **No** — DO storage, alarms, SSE fan-out, RPC |
| The port callers hold | `packages/backend/src/platform/bindings.ts:333` (`ChatSessions`) | Yes — already an interface |
| Provider seam (org key, federation, Maple) | `packages/ai-platform/src/Llm.ts` | Yes — Bun already runs it for PR review |
| Worker-only bits on the turn path | `CodeLoader`, `WorkersAiBinding` | Optional already (`Option`); Bun supplies `none` |

So the work is the middle row: replace the object, keep the turn.

## Shape

```mermaid
flowchart LR
  subgraph bun[maple binary / selfhost container]
    API[apps/selfhost/src/api.ts]
    PORT[ChatSessions port]
    STORE[(chat_session_events<br/>chat_session_turns)]
    TURN[turn-runner<br/>packages/chat-runtime]
    LLM[ai-platform Llm]
    API --> PORT --> TURN --> LLM
    PORT --> STORE
    TURN --> STORE
  end
  subgraph cf[upstream Cloudflare]
    DO[ChatSession DO]
    DO --> TURN2[turn-runner]
    TURN2 --> LLM
  end
```

The turn moves to `packages/chat-runtime` and takes a **narrow interface** instead of the DO class:

```ts
interface ChatSessionState {
  append(event: ChatEventInput): Promise<number>          // returns the new cursor
  since(cursor: number): Promise<ReadonlyArray<ChatEvent>>
  cursor(): Promise<number>
  holdsTurn(messageId: string): Promise<boolean>
}
```

`apps/ai`'s `ChatSession` keeps its Durable Object storage and implements this; the Bun one implements
it over Postgres. Everything else the DO does today (SSE, proposals, alarms) stays where it is until
its slice.

## Storage (Postgres, self-host only)

```sql
CREATE TABLE IF NOT EXISTS selfhost_chat_events (
  session_id text NOT NULL,
  cursor     bigint NOT NULL,
  event      jsonb  NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, cursor)
);

CREATE TABLE IF NOT EXISTS selfhost_chat_turn (
  session_id  text PRIMARY KEY,
  message_id  text NOT NULL,
  claimed_at  timestamptz NOT NULL DEFAULT now()
);
```

- **Cursor**: `INSERT … (SELECT coalesce(max(cursor),0)+1 …)` inside the session's advisory lock, which
  is the same `pg_advisory_xact_lock` trick `InvestigationStarter.lockAdmissions` already uses.
- **One turn per session**: the claim is `INSERT … ON CONFLICT DO NOTHING`; a loser gets `busy`, which
  is exactly what `StartInvestigationTurnResult` already models.
- **Streaming**: the Bun API has no `subscribe` consumer for investigations (the pass writes a report,
  not a token stream), so the first slice ships without SSE. Chat's `/events` endpoint arrives with
  slice 2, as a `LISTEN`/`NOTIFY` cursor feed or a 250 ms cursor poll — homelab scale makes the poll
  fine, and it costs one query per open tab.

## Spike: does the turn bundle for Bun? (run)

`bun build` of a one-line entry that imports `runChatSessionTurn` with `--target=bun` fails, and the
failures are all one cause:

```
error: Could not resolve: "@alchemy.run/frontend-frameworks/astro/config"
    at node_modules/alchemy/src/Website/AstroOutput.ts:65
error: Could not resolve: "cloudflare:workers"
    at node_modules/alchemy/src/Workers/Workerd/Module.ts:22
```

The turn's import graph drags Alchemy's deploy-side modules in. The edge is
`packages/backend/src/platform/chat-sessions.ts` → `@maple/infra/cloudflare` (`resolveWorkerName`,
`stageDeployment`) and `@maple/infra/worker-runtime`. That file is the *Worker* binding factory; the
port interface it implements lives in `platform/bindings.ts` and is clean.

So slice 0 has a concrete, small task: make nothing on the turn's path import `chat-sessions.ts`.
Either the turn takes the port from `bindings.ts` only, or the Worker factory moves to `apps/ai` where
Alchemy already lives. Until that edge is cut, no Bun entry can import the turn.

## Edges left to cut (measured)

The port split (landed) took Alchemy out of `chat-sessions.ts`. `bun build --target=bun` of the turn
then failed on the next two, both reached from the turn's own modules:

| Edge | File | What it supplies | Bun replacement |
|---|---|---|---|
| `@maple/infra/worker-runtime` | `packages/backend/src/platform/env-ports.ts:9` (`workerEnvLayer(env)`) | a ConfigProvider over the Worker's `env` via `alchemy/Runtime` | `ConfigProvider` over the same record, no alchemy |
| `@maple/infra/worker-telemetry` | `apps/ai/src/chat/do-runtime.ts:8` (`runtimeTelemetry`) | the OTel layer (`@maple-dev/alchemy/telemetry`, `@alchemy.run/cloudflare`) | take the telemetry layer from the host; Bun passes an OTel layer or `Layer.empty` |

Both are "the host supplies it", not logic: the same injection the chat-sessions port already got.
After them the spike should bundle; if it does not, the next error names the next edge and the move
repeats.

## Better than porting: shim the three primitives

Measured on `apps/ai/src/chat/ChatSession.ts` (1 300 lines of turn/transcript/claim logic): it reads
exactly three things off its object —

```ts
ctx.storage.sql.exec<T>(sql, ...params)   // .toArray() / .one()
ctx.storage.setAlarm(ms) / deleteAlarm() / deleteAll()
ctx.waitUntil(promise)
```

so the session does not need to be rewritten at all. Give it those three and it runs on Bun with one
SQLite file per session id (`apps/selfhost/src/ai/do-shim.ts`, ~100 lines, tested: rows and params,
`one()` on an empty result throws, an alarm fires once and is replaced by a later `setAlarm`,
`deleteAlarm` cancels). Upstream keeps its Durable Object; the self-host gets the same class.

## Slices

0. **Spike** — import `turn-runner` into a Bun entry, drive one investigation turn against PGlite with
   a stub session. Proves the turn has no hidden Worker dependency. *Gate: a test that a pass reaches
   `submit_diagnosis` and writes a diagnosis row.*
1. **Investigation turns** — `ChatSessions` layer in `apps/selfhost/src/ports.ts` over the shim
   (`session(id)` → the `ChatSession` instance in this process), `InvestigationStarter` unchanged. *Gate: the
   "Investigate this incident" button produces a report on a compose stack.*
2. **Chat surface** — `/api/chat/sessions/:id/{messages,events,history,abort}` served from the same
   store, SSE by poll. *Gate: a chat reply in the UI.*
3. **Proposals and approvals** — `settleProposal` over the event log.
4. **Packaging** — `apps/selfhost/src/ai.ts` as an entry in `build-images.sh`, and `packages/local-server`
   exposes the same layer so `scripts/build-local-binary.sh` bakes it into `maple`. *Gate:
   `maple` starts, investigations run against chDB + PGlite with no network.*

Skipped deliberately: alarms, DO hibernation semantics, cross-process session affinity. A single-tenant
self-host runs one process; the advisory lock is the whole concurrency story.
