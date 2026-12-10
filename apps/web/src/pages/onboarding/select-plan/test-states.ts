/** `/select-plan` parity states: each one as a Foldkit Model and the customer the root holds. */
import {
	BillingCustomer,
	BillingTrialUse,
	CatalogPlan,
	CatalogPlanEligibility,
	CatalogPlanItem,
	CatalogPlanItemPrice,
	CatalogPlanPrice,
} from "@maple/domain/http"
import * as Foldkit from "../model/select-plan"

const item = (featureId: string, included: number, amount: number, secondaryText: string) =>
	new CatalogPlanItem({
		featureId,
		included,
		price: new CatalogPlanItemPrice({ amount, billingUnits: 1, interval: "month" }),
		display: { secondaryText },
	})

const plan = (
	id: string,
	name: string,
	amount: number,
	eligibility?: CatalogPlanEligibility,
	addOn = false,
): CatalogPlan =>
	new CatalogPlan({
		id,
		name,
		description: null,
		addOn,
		autoEnable: false,
		price: new CatalogPlanPrice({ amount, interval: "month" }),
		items: [
			item("logs", 100, 0.3, "then $0.3 per Logs"),
			item("traces", 100, 0.3, "then $0.3 per Traces"),
			item("metrics", 100, 0.3, "then $0.3 per Metrics"),
		],
		archived: false,
		customerEligibility: eligibility ?? null,
	})

export const STARTUP = plan("startup", "Startup", 39, new CatalogPlanEligibility({ trialAvailable: true }))

/** Every scenario a card draws: the active plan, an upgrade, a downgrade, a scheduled one. */
export const MIXED = [
	plan("hobby", "Hobby", 0, new CatalogPlanEligibility({ status: "active" })),
	plan("startup", "Startup", 39, new CatalogPlanEligibility({ attachAction: "upgrade" })),
	plan("growth", "Growth", 199, new CatalogPlanEligibility({ attachAction: "downgrade" })),
	plan("scale", "Scale", 499, new CatalogPlanEligibility({ status: "scheduled" })),
	// Add-ons are not offered here.
	plan("addon", "Add-on", 10, undefined, true),
]

/** An org whose no-card trial ended: the reactivation framing and the Subscribe offer. */
export const LAPSED = new BillingCustomer({
	id: "cus_1",
	subscriptions: [],
	balances: {},
	flags: {},
	trialsUsed: [new BillingTrialUse({ planId: "trial" })],
})
export interface State {
	readonly name: string
	readonly model: Foldkit.Model
	readonly customer: BillingCustomer | undefined
}