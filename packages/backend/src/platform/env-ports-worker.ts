import { workerEnvLayer } from "@maple/infra/worker-runtime"
import { Layer, Option } from "effect"
import { AiWorkerFetcher, CodeLoader, SandboxFetcher, SecurityAuditWorkerFetcher } from "./bindings"
import { AI_WORKER_BINDING, CODE_LOADER_BINDING, SANDBOX_BINDING, SECURITY_AUDIT_WORKER_BINDING, fetcherOf, isWorkerLoader } from "./env-ports"

/** The env-backed ports and the Worker's own ConfigProvider, in one layer. Worker-only: the
 * config half comes from alchemy, so this file is the one a Bun host must not import.
 */
/** Every env-backed port, for a graph built on `env`: the Worker's init, a Durable Object's activation, a cron fire. */
export const envPorts = (env: Record<string, unknown>) =>
	Layer.mergeAll(
		workerEnvLayer(env),
		Layer.succeed(AiWorkerFetcher, fetcherOf(env[AI_WORKER_BINDING])),
		Layer.succeed(SecurityAuditWorkerFetcher, fetcherOf(env[SECURITY_AUDIT_WORKER_BINDING])),
		Layer.succeed(SandboxFetcher, fetcherOf(env[SANDBOX_BINDING])),
		Layer.succeed(
			CodeLoader,
			isWorkerLoader(env[CODE_LOADER_BINDING]) ? Option.some(env[CODE_LOADER_BINDING]) : Option.none(),
		),
	)
