/**
 * Plan limits on the website (Phase 2a, decisions of 2026-11-27). The server
 * checks every request; the website only shows a plain "not on your plan"
 * screen for whole pages a plan doesn't include. Parts of a page (a call
 * button, an SMS campaign) get the server's message instead.
 */

export type PlanFeature =
  | "calling"
  | "sms_campaigns"
  | "autrix_ai"
  | "suprah_mail"
  | "team_pulse_leaderboard"
  | "team_pulse_pro"
  | "transportation"
  | "security_module"

export const PLAN_FEATURE_LABELS: Record<PlanFeature, string> = {
  calling: "calling",
  sms_campaigns: "SMS campaigns",
  autrix_ai: "Autrix AI",
  suprah_mail: "Suprah Mail",
  team_pulse_leaderboard: "the Team Pulse leaderboard",
  team_pulse_pro: "Team Pulse Performance, the Deals Board and the Shift Scheduler",
  transportation: "creating new loads",
  security_module: "the Security module",
}

/** The smallest plan that includes each feature (the Plans page). */
export const PLAN_FEATURE_MIN_PLAN: Record<PlanFeature, string> = {
  calling: "Suprah Premium",
  sms_campaigns: "Suprah Premium",
  autrix_ai: "Suprah Premium",
  suprah_mail: "Suprah Premium",
  team_pulse_leaderboard: "Suprah Premium",
  team_pulse_pro: "Suprah Premium Pro",
  transportation: "Suprah Premium Pro",
  security_module: "Suprah Premium Pro",
}

/**
 * Whole staff pages each feature locks. Below Premium Pro only Create Load is
 * locked (2026-11-28): Transportation, Driver Tracker and driver payouts keep
 * working for loads already made.
 */
export const PLAN_LOCKED_PAGES: Array<{ prefix: string; feature: PlanFeature }> = [
  { prefix: "/transportation/create-load", feature: "transportation" },
  { prefix: "/crm/suprah-mail", feature: "suprah_mail" },
  { prefix: "/crm/supra-leo", feature: "autrix_ai" },
  { prefix: "/crm/ai-tasks", feature: "autrix_ai" },
  { prefix: "/crm/biometrics", feature: "security_module" },
  // Phone settings (numbers, phone menu, my calls, recordings) is all calling
  // (2026-11-29); its old addresses redirect here. The AI agent settings page
  // isn't listed: its Automation tab stays open on every plan.
  { prefix: "/crm/settings/phone-system", feature: "calling" },
]

export interface PlanAccess {
  active: boolean
  startsAt: string | null
  tier: string | null
  locked: PlanFeature[]
}

const onPage = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`)

/** Whether a page is one a plan can lock (only those pages ask the server). */
export function isLockablePage(pathname: string | null | undefined): boolean {
  return !!pathname && PLAN_LOCKED_PAGES.some((page) => onPage(pathname, page.prefix))
}

/** The feature a page needs that the plan doesn't include, or null. */
export function lockedFeatureForPath(pathname: string | null | undefined, access: PlanAccess | null | undefined): PlanFeature | null {
  if (!pathname || !access?.active || !access.locked?.length) return null
  const page = PLAN_LOCKED_PAGES.find((p) => onPage(pathname, p.prefix))
  return page && access.locked.includes(page.feature) ? page.feature : null
}

/**
 * On a plan with a listing cap, when some cars wait (Phase 2b, 2026-11-28):
 * how many customers see, how many are ready for sale, and which show.
 */
export interface PlanListings {
  limit: number
  ready: number
  shownIds: string[]
}

/** A car ready for sale that customers can't see yet: it waits for a spot on the plan. */
export function waitingForPlan(vehicle: { id: string; status?: string }, capped: PlanListings | null | undefined): boolean {
  if (!capped || vehicle.status !== "Ready for Sale") return false
  return !capped.shownIds.includes(vehicle.id)
}

/** The server's "not on your plan" answer (any request), so screens can say so plainly. */
export function planLockFromError(error: unknown): { feature: PlanFeature } | null {
  const errors = (error as { response?: { data?: { errors?: Array<{ code?: string; feature?: string }> } } })?.response?.data?.errors
  const hit = Array.isArray(errors) ? errors.find((e) => e?.code === "PLAN_LOCKED" && e.feature && e.feature in PLAN_FEATURE_LABELS) : null
  return hit ? { feature: hit.feature as PlanFeature } : null
}
