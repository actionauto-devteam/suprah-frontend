import { apiClient } from "@/lib/api-client"
import type { LaunchPerk } from "@/lib/customer-launch"

export interface LoyaltySettings {
  organizationId?: string | null
  configured?: boolean
  memberPricingEnabled: boolean
  memberPricingCapPerCustomer: number | null
  memberPricingMaxShareOfMargin: number | null
  automaticCashReferralPayouts: boolean
  cashWithdrawalsEnabled: boolean
  referralRewardEnabled: boolean
  referralRewardAmount: number | null
  referralRewardCapPerCustomer: number | null
  referralRewardMaxShareOfMargin: number | null
  counterOfferText: string
  counterOfferTerms: string
}

export interface LoyaltyCostRecord {
  _id?: string
  organizationId?: string
  customerUserId?: string
  customerId?: string | null
  kind?: string
  funding?: string
  amount?: number
  alreadyInSaleProfit?: boolean
  sourceType?: string
  sourceId?: string
  paymentId?: string | null
  referralId?: string | null
  perkId?: string | null
  saleMargin?: number | null
  occurredAt?: string
  notes?: string
}

export interface PerkHonorReport {
  _id: string
  customerUserId?: string
  perkId?: string | null
  locationId?: string | null
  locationName: string
  details?: string
  status?: string
  conversationId?: string | null
  createdAt?: string
}

export interface LoyaltyImpact {
  organizationId?: string
  defaultsNowInEffect?: Record<string, boolean>
  currentUsers?: {
    customerCount?: number
    customersWithWalletBalance?: number
    totalWalletBalance?: number
    pendingWithdrawalCount?: number
    pendingWithdrawalAmount?: number
    completedReferralRewardCount?: number
    completedReferralRewardAmount?: number
    shippingRelatedReferralRewardCount?: number
    shippingRelatedReferralRewardAmount?: number
    membersWithPoints?: number
  }
  preserved?: Record<string, boolean>
  notes?: string[]
}

function crmHeaders(token: string) {
  return {
    headers: { Authorization: `Bearer ${token}` },
    _skipAuthRefresh: true,
  } as never
}

export async function getLoyaltySettings(token: string): Promise<LoyaltySettings> {
  const res = await apiClient.get("/api/crm/loyalty/settings", crmHeaders(token))
  return res.data.data
}

export async function patchLoyaltySettings(token: string, body: Partial<LoyaltySettings>): Promise<LoyaltySettings> {
  const res = await apiClient.patch("/api/crm/loyalty/settings", body, crmHeaders(token))
  return res.data.data
}

export async function listLoyaltyPerks(token: string): Promise<LaunchPerk[]> {
  const res = await apiClient.get("/api/crm/loyalty/perks", crmHeaders(token))
  return res.data.data ?? []
}

export async function createLoyaltyPerk(token: string, body: Record<string, unknown>): Promise<LaunchPerk> {
  const res = await apiClient.post("/api/crm/loyalty/perks", body, crmHeaders(token))
  return res.data.data
}

export async function patchLoyaltyPerk(token: string, id: string, body: Record<string, unknown>): Promise<LaunchPerk> {
  const res = await apiClient.patch(`/api/crm/loyalty/perks/${id}`, body, crmHeaders(token))
  return res.data.data
}

export async function recordPerkRedemption(
  token: string,
  id: string,
  body: { customerUserId: string; saleMargin?: number; sourceId?: string },
) {
  const res = await apiClient.post(`/api/crm/loyalty/perks/${id}/redemptions`, body, crmHeaders(token))
  return res.data.data
}

export async function listLoyaltyCostRecords(
  token: string,
  params?: { customerUserId?: string; page?: number; limit?: number },
): Promise<{ records: LoyaltyCostRecord[]; total: number; page: number; limit: number }> {
  const res = await apiClient.get("/api/crm/loyalty/cost-records", {
    headers: { Authorization: `Bearer ${token}` },
    _skipAuthRefresh: true,
    params,
  } as never)
  return res.data.data
}

export async function listPerkHonorReports(token: string): Promise<PerkHonorReport[]> {
  const res = await apiClient.get("/api/crm/loyalty/perk-reports", crmHeaders(token))
  return res.data.data ?? []
}

export async function getLoyaltyImpact(token: string): Promise<LoyaltyImpact> {
  const res = await apiClient.get("/api/crm/loyalty/impact", crmHeaders(token))
  return res.data.data
}
