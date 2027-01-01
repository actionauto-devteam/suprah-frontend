export type CrmLocationStatus = "active" | "archived"

export interface CrmLocation {
  id: string
  code: string
  name: string
  aliases: string[]
  stockPrefixes?: string[]
  streetAddress?: string
  city?: string
  state?: string
  zip?: string
  phone?: string
  hasAddress?: boolean
  status: CrmLocationStatus
  archivedAt?: string
  revision: number
  createdByName?: string
  updatedByName?: string
  createdAt: string
  updatedAt: string
}

export interface CrmLocationAddress {
  streetAddress: string
  city: string
  state: string
  zip: string
  phone: string
}

export interface CrmLocationAssignmentCounts {
  agents: { total: number; withAssignedStore: number; withoutAssignedStore: number }
  locations: { active: number; withAddress: number; withoutAddress: number }
}

export interface CrmLocationList {
  locations: CrmLocation[]
  counts: { active: number; archived: number; total: number }
  limits: { perOrg: number; aliases: number; name: number; alias: number; code: number }
  canManage: boolean
}

export interface CrmLocationHistoryEntry {
  id: string
  action: "created" | "updated" | "archived" | "restored"
  revision: number
  before?: { name: string; aliases: string[]; stockPrefixes?: string[]; streetAddress?: string; city?: string; state?: string; zip?: string; phone?: string; status: CrmLocationStatus }
  after: { code?: string; name: string; aliases: string[]; stockPrefixes?: string[]; streetAddress?: string; city?: string; state?: string; zip?: string; phone?: string; status: CrmLocationStatus }
  actorName?: string
  actorRole?: string
  createdAt: string
}

export interface CrmLocationSuggestion {
  key: string
  label: string
  variants: string[]
  leadCount: number
  vehicleCount: number
  inReviewLinks: boolean
  usable: boolean
  mapped: { id: string; name: string; code: string; status: CrmLocationStatus } | null
}

export interface CrmLocationIssue {
  field: string
  code: string
  message: string
}

export const LOCATION_HISTORY_LABELS: Record<CrmLocationHistoryEntry["action"], string> = {
  created: "Created",
  updated: "Edited",
  archived: "Archived",
  restored: "Restored",
}

export function normalizeLocationKey(value: string): string {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

export function suggestLocationCode(name: string): string {
  return normalizeLocationKey(name).replace(/ /g, "-").slice(0, 40).replace(/-+$/, "")
}

export function locationKeys(location: Pick<CrmLocation, "code" | "name" | "aliases">): string[] {
  return Array.from(new Set([location.name, location.code, ...location.aliases].map(normalizeLocationKey).filter(Boolean)))
}

const STATE_PATTERN = /^[A-Z]{2}$/
const ZIP_PATTERN = /^\d{5}(-\d{4})?$/

export function emptyLocationAddress(): CrmLocationAddress {
  return { streetAddress: "", city: "", state: "", zip: "", phone: "" }
}

export function locationAddressFrom(location?: Partial<CrmLocation> | null): CrmLocationAddress {
  return {
    streetAddress: String(location?.streetAddress || "").trim(),
    city: String(location?.city || "").trim(),
    state: String(location?.state || "").trim().toUpperCase(),
    zip: String(location?.zip || "").trim(),
    phone: String(location?.phone || "").trim(),
  }
}

export function locationHasStoredAddress(location?: Partial<CrmLocation> | null): boolean {
  if (typeof location?.hasAddress === "boolean") return location.hasAddress
  return Boolean(String(location?.streetAddress || "").trim() && String(location?.city || "").trim())
}

export function locationAddressText(location?: Partial<CrmLocation> | null): string {
  const address = locationAddressFrom(location)
  const region = [address.state, address.zip].filter(Boolean).join(" ")
  return [address.streetAddress, address.city, region].filter(Boolean).join(", ")
}

export function locationAddressChanged(before?: Partial<CrmLocation> | null, after?: Partial<CrmLocation> | null): boolean {
  const left = locationAddressFrom(before)
  const right = locationAddressFrom(after)
  return left.streetAddress !== right.streetAddress
    || left.city !== right.city
    || left.state !== right.state
    || left.zip !== right.zip
    || left.phone !== right.phone
}

export function validateLocationAddress(address: CrmLocationAddress): CrmLocationIssue[] {
  const issues: CrmLocationIssue[] = []
  const streetAddress = address.streetAddress.replace(/\s+/g, " ").trim()
  const city = address.city.replace(/\s+/g, " ").trim()
  const state = address.state.replace(/\s+/g, " ").trim().toUpperCase()
  const zip = address.zip.replace(/\s+/g, " ").trim()
  const phone = address.phone.replace(/\s+/g, " ").trim()
  if (streetAddress.length > 120) issues.push({ field: "streetAddress", code: "too_long", message: "Street address can be at most 120 characters." })
  if (city.length > 60) issues.push({ field: "city", code: "too_long", message: "City can be at most 60 characters." })
  if (state && !STATE_PATTERN.test(state)) issues.push({ field: "state", code: "invalid_format", message: "State must be a two-letter code." })
  if (zip && !ZIP_PATTERN.test(zip)) issues.push({ field: "zip", code: "invalid_format", message: "Enter a valid ZIP code." })
  if (phone) {
    const digits = phone.replace(/\D/g, "")
    if (!(digits.length === 10 || (digits.length === 11 && digits.startsWith("1")))) {
      issues.push({ field: "phone", code: "invalid_format", message: "Enter a 10-digit US phone number." })
    }
  }
  return issues
}

export function assignmentCountsCopy(counts: CrmLocationAssignmentCounts | null | undefined): string {
  if (!counts) return ""
  const agents = Number(counts.agents?.withoutAssignedStore || 0)
  const locations = Number(counts.locations?.withoutAddress || 0)
  if (!agents && !locations) return "Every agent has a store and every location has an address."
  const parts: string[] = []
  if (agents) parts.push(`${agents} agent${agents === 1 ? "" : "s"} without a store`)
  if (locations) parts.push(`${locations} location${locations === 1 ? "" : "s"} without an address`)
  return parts.join(", ")
}

export function assignedLocationIdFrom(value: unknown): string | null {
  if (value == null || value === "") return null
  if (typeof value === "string") return value.trim() || null
  if (typeof value === "object") {
    const record = value as { id?: unknown; _id?: unknown }
    const id = record.id ?? record._id
    return typeof id === "string" && id.trim() ? id.trim() : null
  }
  return null
}
