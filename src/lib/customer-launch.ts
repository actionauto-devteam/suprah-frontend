/**
 * Customer-app launch helpers. The live backend may not have these fields
 * yet; callers treat a missing `launch` overlay as "keep current behavior".
 */

export interface LaunchPerk {
  id: string
  name: string
  description: string
  terms: string
  funding: "partner" | "dealer" | string
  partnerName: string
  costAmount: number | null
  capPerCustomer: number | null
  maxShareOfMargin: number | null
  active: boolean
  counterVisible: boolean
}

export interface MembershipLaunch {
  mode?: string
  memberPricingEnabled?: boolean
  effectiveDiscountPercent?: number
  perks?: LaunchPerk[]
  counterOfferText?: string
  counterOfferTerms?: string
}

export interface WalletLaunch {
  referralTrackingEnabled?: boolean
  automaticCashReferralPayouts?: boolean
  cashWithdrawalsEnabled?: boolean
  referralRewardEnabled?: boolean
  referralRewardAmount?: number | null
  /** Present when a later backend re-enables cash-out of previously earned balances. */
  legacyWithdrawalsEnabled?: boolean
  existingBalanceWithdrawable?: boolean
  withdrawableBalance?: number | null
  withdrawalsAllowed?: boolean
}

export interface MembershipCardToken {
  token: string
  expiresAt: string
  verifyPath?: string
  firstName?: string
  dealership?: string
  offer?: { text?: string; terms?: string } | null
}

export interface PublicMemberVerification {
  valid: boolean
  firstName?: string
  dealership?: string
  offer?: { text?: string; terms?: string } | null
}

export interface PortalSection {
  id: string
  path: string
  ready: boolean
  mode?: string
  summary?: string
}

export interface PortalReadiness {
  sections: PortalSection[]
  readyPaths: string[]
  unfinishedPaths: string[]
}

export interface SupportRouting {
  linked: boolean
  organizationId: string | null
  dealershipName: string | null
  repaired?: boolean
  fallback: {
    channel?: string
    email?: string
    message?: string
  } | null
}

export function hasLaunchOverlay(value: unknown): boolean {
  return Boolean(value && typeof value === "object")
}

export function configuredOffer(text?: string | null, terms?: string | null): { text: string; terms: string } | null {
  const offerText = String(text ?? "").trim()
  const offerTerms = String(terms ?? "").trim()
  if (!offerText && !offerTerms) return null
  return { text: offerText, terms: offerTerms }
}

export function offerFromUnknown(offer: unknown): { text: string; terms: string } | null {
  if (!offer || typeof offer !== "object") return null
  const row = offer as { text?: unknown; terms?: unknown }
  return configuredOffer(
    typeof row.text === "string" ? row.text : "",
    typeof row.terms === "string" ? row.terms : "",
  )
}

export function activePerks(perks: LaunchPerk[] | undefined | null): LaunchPerk[] {
  return (perks ?? []).filter((perk) => perk && perk.active !== false && String(perk.name || "").trim())
}

export function memberPricingPercent(launch: MembershipLaunch | null | undefined, fallbackPercent = 0): number {
  if (!launch) return fallbackPercent
  if (!launch.memberPricingEnabled) return 0
  const percent = Number(launch.effectiveDiscountPercent ?? 0)
  return Number.isFinite(percent) && percent > 0 ? percent : 0
}

export function referralRewardCopy(launch: WalletLaunch | null | undefined): {
  title: string
  headline: string
  canEarnCash: boolean
  amount: number | null
} {
  if (!launch) {
    return {
      title: "Refer & Earn",
      headline: "Share your referral link and see what you've earned.",
      canEarnCash: false,
      amount: null,
    }
  }
  const amount = typeof launch.referralRewardAmount === "number" && launch.referralRewardAmount > 0
    ? launch.referralRewardAmount
    : null
  const canEarnCash = Boolean(launch.referralRewardEnabled && amount != null && launch.automaticCashReferralPayouts)
  if (canEarnCash && amount != null) {
    return {
      title: "Refer & Earn",
      headline: `Share your dealership with friends. A configured referral reward of $${amount.toFixed(2)} is paid after a qualifying vehicle purchase.`,
      canEarnCash: true,
      amount,
    }
  }
  return {
    title: "Refer a Friend",
    headline: "Share your dealership with friends. Referral tracking stays on. No cash reward is offered until your dealership configures one.",
    canEarnCash: false,
    amount: null,
  }
}

/**
 * Show the withdraw control only when the API allows cash-out, or when the
 * customer still has a withdrawable existing balance.
 *
 * Latest launch backend: `launch.cashWithdrawalsEnabled` is true when this
 * customer has an available existing cash balance, or when an admin turned
 * cash withdrawals on. A zero balance with the flag off hides the button.
 */
export function canRequestWithdrawal(params: {
  launch?: WalletLaunch | null
  walletBalance?: number
  netAvailable?: number
}): boolean {
  const launch = params.launch
  if (!launch) return true
  if (launch.cashWithdrawalsEnabled === true) return true
  if (launch.withdrawalsAllowed === true) return true
  if (launch.legacyWithdrawalsEnabled === true) return true
  if (launch.existingBalanceWithdrawable === true) return true
  const withdrawable = Number(launch.withdrawableBalance)
  if (Number.isFinite(withdrawable) && withdrawable > 0) return true
  const available = Number(params.netAvailable ?? params.walletBalance ?? 0)
  return Number.isFinite(available) && available > 0
}

export function memberVerifyUrl(token: string, origin?: string): string {
  const path = `/member/${encodeURIComponent(token)}`
  if (origin) return `${origin.replace(/\/$/, "")}${path}`
  if (typeof window !== "undefined") return `${window.location.origin}${path}`
  return path
}

export function parsePortalReadiness(payload: unknown): PortalReadiness | null {
  if (!payload || typeof payload !== "object") return null
  const data = payload as Partial<PortalReadiness>
  if (!Array.isArray(data.sections) && !Array.isArray(data.readyPaths)) return null
  const sections = Array.isArray(data.sections) ? data.sections : []
  const readyPaths = Array.isArray(data.readyPaths)
    ? data.readyPaths.map(String)
    : sections.filter((section) => section?.ready).map((section) => String(section.path))
  const unfinishedPaths = Array.isArray(data.unfinishedPaths)
    ? data.unfinishedPaths.map(String)
    : sections.filter((section) => section && !section.ready).map((section) => String(section.path))
  return { sections, readyPaths, unfinishedPaths }
}

export function sectionMode(readiness: PortalReadiness | null | undefined, id: string): string | undefined {
  return readiness?.sections.find((section) => section.id === id)?.mode
}

export function isLaunchApiMissing(error: unknown): boolean {
  const status = (error as { response?: { status?: number } })?.response?.status
  return status === 404 || status === 405 || status === 501
}
