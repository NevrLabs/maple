// NevrLabs selfhost (PATCHES #41): the service map follows the fork's viewer rule (PATCHES #5). A viewer session
// holds no permission, so Customize (`service_map:edit`) stays locked; without a session every control is open.
import * as Policy from "@maple/domain/policy"
import { AsyncResult } from "effect/reactivity"
import { expect, it } from "vitest"
import { grantsOf } from "./ServiceMapPage"

type GrantsQueries = Parameters<typeof grantsOf>[0]

/** The page's queries with only `grants` answered, as the component hands them to the view. */
const queries = (result: unknown): GrantsQueries => ({ grants: result }) as GrantsQueries

it("service map grants follow the viewer rule (PATCHES #41)", () => {
	// a viewer session holds nothing, and nothing until the session answers
	expect(grantsOf(queries(AsyncResult.success([])), true)).toEqual([])
	expect(grantsOf(queries(AsyncResult.initial()), true)).toEqual([])
	// a role that holds the edit permission customizes
	expect(grantsOf(queries(AsyncResult.success(["service_map:edit"])), true)).toEqual(["service_map:edit"])
	// without a session (root on the self-hosted deployment), every permission
	expect(grantsOf(queries(AsyncResult.success([])), false)).toBe(Policy.allPermissions)
})
