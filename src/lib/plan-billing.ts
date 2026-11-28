/**
 * The dealership's plan, paid by card (Phase 1, decisions of 2026-11-27), for
 * the Subscription page. The server decides and checks everything again:
 * only the owner and admins can buy, change or cancel; upgrades are charged
 * now; smaller plans and Suprah Go start when the paid month ends. Buying
 * and changing plans online stays off until a super admin turns it on
 * (2026-11-28).
 */

export type PlanTierId = "suprah_go" | "suprah_premium" | "suprah_premium_pro" | "suprah_premium_ultra" | "suprah_origin"

export interface PlanView {
  tier: PlanTierId
  tierName: string
  status: string
  seatLimit: number | null
  billedByCard: boolean
  renewsAt: string | null
  endsAt: string | null
  scheduledTier: PlanTierId | null
  scheduledAt: string | null
  paymentFailedAt: string | null
  card: { brand: string; last4: string } | null
  canManage: boolean
  /** Online plan buying is on (a super admin's switch, 2026-11-28); missing counts as off. */
  buyingOpen?: boolean
  plans: Array<{ id: PlanTierId; name: string; price: number; seatLimit: number | null; purchasable: boolean }>
  /** Seats and locations in use, and what the plan locks (2026-11-27, Phase 2a). Null if they couldn't be counted. */
  limits?: PlanLimits | null
}

export interface PlanLimits {
  active: boolean
  startsAt: string | null
  seats: { used: number; limit: number | null }
  locations: { used: number; limit: number | null }
  /** Counted caps (Phase 2b, 2026-11-28); missing on an older server. */
  leads?: { used: number; limit: number | null }
  projects?: { used: number; limit: number | null }
  channels?: { used: number; limit: number | null }
  /** Cars ready for sale and how many customers see in Shop. */
  listings?: { ready: number; limit: number | null; shown: number }
  lockedFeatures: Array<{ feature: string; label: string }>
}

/** Whether the dealership has more of something than its plan allows. */
export function overPlan(limits: PlanLimits): boolean {
  const over = (count?: { used: number; limit: number | null }) => !!count && count.limit !== null && count.used > count.limit
  return over(limits.seats) || over(limits.locations) || over(limits.leads) || over(limits.projects) || over(limits.channels)
}

/** "3 of 5", or "3 (unlimited)". */
export const usedOf = (used: number, limit: number | null) => (limit === null ? `${used} (unlimited)` : `${used} of ${limit}`)

export interface PlanPreview {
  tier: PlanTierId
  dueNow: number
  monthly: number
  renewsAt: string | null
  card: { brand: string; last4: string } | null
}

/** What picking a plan card does. */
export type PlanAction =
  | { kind: "none"; note: string }
  | { kind: "blocked"; reason: string }
  /** samePlan: a plan Suprah set by hand, now paid for by card (2026-11-27). */
  | { kind: "subscribe"; tier: PlanTierId; samePlan?: boolean }
  | { kind: "upgrade"; tier: PlanTierId }
  | { kind: "downgrade"; tier: PlanTierId }
  | { kind: "cancel" }
  | { kind: "keep"; tier: PlanTierId }
  /** Online plan buying is off (2026-11-28). */
  | { kind: "closed" }

const RANK: Record<PlanTierId, number> = {
  suprah_go: 0,
  suprah_premium: 1,
  suprah_premium_pro: 2,
  suprah_premium_ultra: 3,
  suprah_origin: 4,
}

export const isPaidPlan = (tier: PlanTierId) =>
  tier === "suprah_premium" || tier === "suprah_premium_pro" || tier === "suprah_premium_ultra"

export const PLAN_MANAGERS_ONLY = "Only your dealership owner and admins can change its plan."

export const PLAN_BUYING_CLOSED =
  "For now, Suprah sets your dealership's plan. To change it, contact Suprah AI support at support@suprahai.com."

/**
 * Same rules as the server. While online plan buying is off, no plan can be
 * bought, upgraded or made smaller by card; a plan already paid by card can
 * still be cancelled or kept.
 */
export function planActionFor(view: PlanView, target: PlanTierId): PlanAction {
  if (view.buyingOpen === true) return actionWhenOpen(view, target)
  const asManager = actionWhenOpen({ ...view, canManage: true }, target)
  if (asManager.kind === "subscribe" || asManager.kind === "upgrade" || asManager.kind === "downgrade") {
    return target === view.tier ? { kind: "none", note: "Your current plan" } : { kind: "closed" }
  }
  return actionWhenOpen(view, target)
}

function actionWhenOpen(view: PlanView, target: PlanTierId): PlanAction {
  if (!view.canManage) return { kind: "blocked", reason: PLAN_MANAGERS_ONLY }
  if (view.tier === "suprah_origin") {
    return { kind: "blocked", reason: "Your dealership is on Suprah Origin, which Suprah sets. Contact Suprah AI support to change it." }
  }
  if (target === "suprah_origin") return { kind: "blocked", reason: "Suprah Origin is set by Suprah only." }

  if (!view.billedByCard) {
    if (target === view.tier) {
      // A paid plan Suprah set by hand (for example a trial) can be paid for by card.
      return isPaidPlan(target) ? { kind: "subscribe", tier: target, samePlan: true } : { kind: "none", note: "Your current plan" }
    }
    if (target === "suprah_go") {
      return { kind: "blocked", reason: "Your plan was set by Suprah. Contact Suprah AI support to change it." }
    }
    return { kind: "subscribe", tier: target }
  }

  const pending = !!view.endsAt || !!view.scheduledTier
  if (target === view.tier) return pending ? { kind: "keep", tier: target } : { kind: "none", note: "Your current plan" }
  if (target === "suprah_go") {
    return view.endsAt ? { kind: "none", note: "Starts when your plan ends" } : { kind: "cancel" }
  }
  if (view.scheduledTier === target) return { kind: "none", note: "Starts when your paid month ends" }
  return RANK[target] > RANK[view.tier] ? { kind: "upgrade", tier: target } : { kind: "downgrade", tier: target }
}

/** The plan card's button text. */
export function planButtonLabel(action: PlanAction, shortName: string): string {
  switch (action.kind) {
    case "subscribe":
      return action.samePlan ? "Pay by card" : `Choose ${shortName}`
    case "upgrade":
      return `Upgrade to ${shortName}`
    case "downgrade":
      return `Switch to ${shortName}`
    case "cancel":
      return "Switch to Go"
    case "keep":
      return `Keep ${shortName}`
    case "none":
      return action.note
    case "blocked":
      return "Ask your dealership owner or an admin"
    case "closed":
      return "Not open yet"
  }
}

const CARD_BRANDS: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
  discover: "Discover",
  diners: "Diners Club",
  jcb: "JCB",
  unionpay: "UnionPay",
}

/** "your Visa ending in 4242" (Stripe sends brands in small letters). */
export function cardText(card: { brand: string; last4: string } | null | undefined): string {
  if (!card?.last4) return "your card on file"
  const brand = CARD_BRANDS[String(card.brand).toLowerCase()] ?? "card"
  return `your ${brand} ending in ${card.last4}`
}

/** Dollars with cents: $1,250.00. */
export const planMoney = (value: number) =>
  `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** A date as "December 27, 2026" (Utah time, like Suprah's notices). */
export function planDate(iso: string | null | undefined): string {
  if (!iso) return "the end of your paid month"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "the end of your paid month"
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Denver" })
}

/** A Stripe payment page id from the return link, or null (never sent on if it doesn't look like one). */
export function checkoutSessionIdFrom(value: string | null): string | null {
  return value && /^cs_[A-Za-z0-9_]{1,200}$/.test(value) ? value : null
}
