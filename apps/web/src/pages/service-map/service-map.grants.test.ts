// NevrLabs selfhost (PATCHES #41): the service map follows the fork's viewer rule (PATCHES #5). A viewer session
// holds no permission, so Customize (`service_map:edit`) stays locked; without a session every control is open.
import * as Policy from "@maple/domain/policy"
import { AsyncResult } from "effect/reactivity"
import { expect, it } from "vitest"
import { grantsOf, type ServiceMapQueries } from "./ServiceMapPage"

const held = (grants: ReadonlyArray<Policy.Permission>): ServiceMapQueries["grants"] =>
	AsyncResult.success(grants) as ServiceMapQueries["grants"]

it("service map grants follow the viewer rule (PATCHES #41)", () => {
	// a viewer session holds nothing, and nothing until the session answers
	expect(grantsOf(held([]), true)).toEqual([])
	expect(grantsOf(AsyncResult.initial() as ServiceMapQueries["grants"], true)).toEqual([])
	// a role that holds the edit permission customizes
	expect(grantsOf(held(["service_map:edit"]), true)).toEqual(["service_map:edit"])
	// without a session (root on the self-hosted deployment), every permission
	expect(grantsOf(held([]), false)).toBe(Policy.allPermissions)
})
