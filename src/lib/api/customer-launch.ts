import { apiClient } from "@/lib/api-client"
import type {
  MembershipCardToken,
  PortalReadiness,
  PublicMemberVerification,
  SupportRouting,
} from "@/lib/customer-launch"
import { parsePortalReadiness } from "@/lib/customer-launch"

export async function getPortalSections(): Promise<PortalReadiness | null> {
  const res = await apiClient.get("/api/customer/portal/sections")
  return parsePortalReadiness(res.data?.data ?? res.data)
}

export async function getMembershipCard(): Promise<MembershipCardToken> {
  const res = await apiClient.get<{ success: boolean; data: MembershipCardToken }>("/api/membership/card")
  return res.data.data
}

export async function revokeMembershipCard(): Promise<{ revoked: number }> {
  const res = await apiClient.post<{ success: boolean; data: { revoked: number } }>("/api/membership/card/revoke")
  return res.data.data
}

export async function reportPerkNotHonored(body: {
  locationName: string
  locationId?: string
  perkId?: string
  details?: string
}): Promise<{ id: string; organizationId: string; conversationId: string; status: string }> {
  const res = await apiClient.post("/api/membership/perk-reports", body)
  return res.data.data
}

export async function verifyPublicMember(token: string): Promise<PublicMemberVerification> {
  const res = await apiClient.get(`/api/public/members/${encodeURIComponent(token)}`, {
    _skipAuthRefresh: true,
  } as never)
  const data = res.data?.data ?? res.data
  if (data && typeof data === "object" && "valid" in data) return data as PublicMemberVerification
  return { valid: false }
}

export async function getConcernRouting(): Promise<SupportRouting> {
  const res = await apiClient.get("/api/customer-concern/routing")
  return res.data.data
}

export async function getCallRouting(): Promise<SupportRouting> {
  const res = await apiClient.get("/api/customer-call/routing")
  return res.data.data
}
