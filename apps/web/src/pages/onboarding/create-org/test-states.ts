/** `/org-required` parity states: each one as a Foldkit Model, for the baselines and the port's checks. */
import { OrgId } from "@maple/domain"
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