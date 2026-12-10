// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
/** The Local trace detail page on fixture data, for its tests: no server, no root. */
import { FIXTURE_TRACE_ID } from "@maple/views/fixtures/trace-fixture"
import type { NativeContext, NativePageProps } from "../../context"
import { testContext } from "../../testing/context"

export const detailProps = (search = "", overrides: Partial<NativeContext> = {}): NativePageProps => ({
	context: testContext(`/traces/${FIXTURE_TRACE_ID}`, search, overrides),
})

