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
  const path = `/api/public/members/${encodeURIComponent(token)}`
  const base = typeof window !== "undefined" ? "" : (process.env.NEXT_PUBLIC_API_URL || "")
  const url = `${base.replace(/\/$/, "")}${path}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    })
    if (res.status === 404 || res.status === 405 || res.status === 501) {
      const error = new Error("Launch verification is not available") as Error & { response?: { status: number } }
      error.response = { status: res.status }
      throw error
    }
    if (!res.ok) return { valid: false }
    const payload = await res.json().catch(() => null)
    const data = payload?.data ?? payload
    if (data && typeof data === "object" && "valid" in data) return data as PublicMemberVerification
    return { valid: false }
  } finally {
    clearTimeout(timer)
  }
}

export async function getConcernRouting(): Promise<SupportRouting> {
  const res = await apiClient.get("/api/customer-concern/routing")
  return res.data.data
}

export async function getCallRouting(): Promise<SupportRouting> {
  const res = await apiClient.get("/api/customer-call/routing")
  return res.data.data
}
