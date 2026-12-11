// BOUNDARY: This module owns unparsed external values and narrows them before domain use.
/**
 * The ports still filled straight off a Worker env, plus the env itself (`workerEnvLayer`).
 *
 * A service binding would be an alchemy client if alchemy could express it: `Workers.Fetch` needs
 * the target Worker inside the init, where only platform services are available. Narrowed here,
 * once, so services depend on a typed port instead of reading `WorkerEnvironment`.
 */
import { Layer, Option } from "effect"
import { AiWorkerFetcher, CodeLoader, SandboxFetcher, SecurityAuditWorkerFetcher } from "./bindings"

/** The service-binding names the Workers declare in their props. */
export const AI_WORKER_BINDING = "AI_WORKER"
export const SECURITY_AUDIT_WORKER_BINDING = "SECURITY_AUDIT_WORKER"
export const SANDBOX_BINDING = "SANDBOX"
export const CODE_LOADER_BINDING = "CODE_LOADER"

const isFetcher = (value: unknown): value is Fetcher =>
	typeof value === "object" && value !== null && "fetch" in value && typeof value.fetch === "function"

export const fetcherOf = (value: unknown): Option.Option<Fetcher> =>
	isFetcher(value) ? Option.some(value) : Option.none()

export const isWorkerLoader = (value: unknown): value is WorkerLoader =>
	typeof value === "object" &&
	value !== null &&
	"load" in value &&
	typeof value.load === "function" &&
	"get" in value &&
	typeof value.get === "function"
