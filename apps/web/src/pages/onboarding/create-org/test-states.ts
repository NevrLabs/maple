/** `/org-required` parity states: each one as a Foldkit Model, for the baselines and the port's checks. */
import { OrgId } from "@maple/domain"
import { Option } from "effect"
import type { ClerkOrganization, UserInvitation } from "../../../platform/clerk"
import * as Foldkit from "../model/create-org"

export const EMAIL = "david@acme.dev"

export const MEMBER: ClerkOrganization = {
	id: OrgId.make("org_redirect"),
	name: "Redirect test US",
	imageUrl: "",
	homeRegion: "us",
	isServedHere: true,
	isRegionOpen: false,
	flags: {
		aiAutoTriage: false,
		alertFlows: false,
		dataSources: false,
		deployments: false,
		llmEvals: false,
		securityAudit: false,
		securityPosture: false,
	},
}

export const INVITATION: UserInvitation = {
	id: "orginv_1",
	orgId: "org_heartbeat",
	orgName: "Heartbeat",
	imageUrl: "",
}

export const PICTURED: UserInvitation = {
	id: "orginv_2",
	orgId: "org_pictured",
	orgName: "Pictured Co",
	imageUrl: "https://img.clerk.com/pictured.png",
}

export const USER = Option.some({ fullName: "David Smith", email: EMAIL, imageUrl: "" })

export interface State {
	readonly name: string
	readonly model: Foldkit.Model
	readonly email: string | null
	readonly memberships: ReadonlyArray<ClerkOrganization>
	/** A deployment with more than one region: the region cards and the preview's flag show. */
	readonly showRegions: boolean
}