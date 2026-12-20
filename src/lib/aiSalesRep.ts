/**
 * Online sales rep settings, coaching, and shadow-draft corrections.
 * Shapes match GET/PATCH /api/crm/ai-sales-rep and the coaching/correct routes.
 */

import { AI_AGENT_NAME_MAX_LENGTH, cleanAiAgentName, isValidAiAgentName } from "@/lib/aiAgentIdentity"

export const SALES_REP_MODES = ["draft", "live"] as const
export type SalesRepMode = (typeof SALES_REP_MODES)[number]

export const SALES_REP_COACHING_MAX_LENGTH = 800
export const SALES_REP_CORRECTION_MAX_LENGTH = 1000

export const SALES_REP_TOGGLE_FORBIDDEN = "Only people your admin has allowed can change the online sales rep."
export const SALES_REP_MANAGED_LINE = "The online sales rep is managed by people your admin has allowed."

export interface SalesRepSettings {
  enabled: boolean
  mode: SalesRepMode
  displayName: string
}

export interface SalesRepSettingsPayload {
  salesRep: SalesRepSettings
  envEnabled: boolean
  active: boolean
}

export interface SalesRepCoachingRule {
  id: string
  instruction: string
  status: string
  channel?: string
  createdByName?: string
  updatedAt?: string
  createdAt?: string
}

export interface SalesRepPatchBody {
  enabled?: boolean
  mode?: SalesRepMode
  displayName?: string
}

export function isSalesRepMode(value: unknown): value is SalesRepMode {
  return value === "draft" || value === "live"
}

export function unwrapApiData(payload: unknown): unknown {
  if (!payload || typeof payload !== "object") return payload
  const record = payload as Record<string, unknown>
  if ("data" in record) return record.data
  return payload
}

export function readSalesRepSettings(payload: unknown): SalesRepSettingsPayload | null {
  const data = unwrapApiData(payload)
  if (!data || typeof data !== "object") return null
  const record = data as Record<string, unknown>
  const raw = record.salesRep && typeof record.salesRep === "object"
    ? record.salesRep as Record<string, unknown>
    : record
  const displayName = cleanAiAgentName(raw.displayName)
  return {
    salesRep: {
      enabled: raw.enabled === true,
      mode: raw.mode === "live" ? "live" : "draft",
      displayName: isValidAiAgentName(displayName) ? displayName : "",
    },
    envEnabled: record.envEnabled === true,
    active: record.active === true,
  }
}

function asRule(value: unknown): SalesRepCoachingRule | null {
  if (!value || typeof value !== "object") return null
  const record = value as Record<string, unknown>
  const id = String(record.id || record._id || "").trim()
  const instruction = typeof record.instruction === "string" ? record.instruction.trim() : ""
  if (!id || !instruction) return null
  return {
    id,
    instruction,
    status: typeof record.status === "string" ? record.status : "active",
    channel: typeof record.channel === "string" ? record.channel : undefined,
    createdByName: typeof record.createdByName === "string" ? record.createdByName : undefined,
    updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : undefined,
    createdAt: typeof record.createdAt === "string" ? record.createdAt : undefined,
  }
}

export function readSalesRepCoachingList(payload: unknown): SalesRepCoachingRule[] {
  const data = unwrapApiData(payload)
  const rows = Array.isArray(data)
    ? data
    : data && typeof data === "object" && Array.isArray((data as { data?: unknown }).data)
      ? (data as { data: unknown[] }).data
      : []
  return rows.map(asRule).filter((rule): rule is SalesRepCoachingRule => Boolean(rule && rule.status !== "deleted"))
}

export function readSalesRepCoachingRule(payload: unknown): SalesRepCoachingRule | null {
  return asRule(unwrapApiData(payload))
}

export function buildSalesRepPatch(input: {
  enabled?: boolean
  mode?: unknown
  displayName?: unknown
}): { ok: true; body: SalesRepPatchBody } | { ok: false; message: string } {
  const body: SalesRepPatchBody = {}
  if (typeof input.enabled === "boolean") body.enabled = input.enabled
  if (input.mode !== undefined) {
    if (!isSalesRepMode(input.mode)) return { ok: false, message: "Choose Draft or Live." }
    body.mode = input.mode
  }
  if (input.displayName !== undefined) {
    const displayName = cleanAiAgentName(input.displayName)
    if (!isValidAiAgentName(displayName)) return { ok: false, message: "The display name needs at least one letter." }
    body.displayName = displayName
  }
  if (!Object.keys(body).length) return { ok: false, message: "Nothing to save." }
  return { ok: true, body }
}

export function buildSalesRepCoachingBody(instruction: unknown): { ok: true; body: { instruction: string } } | { ok: false; message: string } {
  const text = String(instruction ?? "").trim()
  if (!text) return { ok: false, message: "Enter a coaching rule." }
  if (text.length > SALES_REP_COACHING_MAX_LENGTH) return { ok: false, message: "That coaching rule is too long." }
  return { ok: true, body: { instruction: text } }
}

export function buildShadowDraftCorrectionBody(correctedText: unknown): { ok: true; body: { correctedText: string } } | { ok: false; message: string } {
  const text = String(correctedText ?? "").trim()
  if (!text) return { ok: false, message: "Enter the reply it should have sent." }
  if (text.length > SALES_REP_CORRECTION_MAX_LENGTH) return { ok: false, message: "That correction is too long." }
  return { ok: true, body: { correctedText: text } }
}

export function readHttpStatus(error: unknown): number | null {
  if (!error || typeof error !== "object") return null
  const status = (error as { response?: { status?: unknown } }).response?.status
  return typeof status === "number" ? status : null
}

export function readServerMessage(error: unknown): string | null {
  if (!error || typeof error !== "object") return null
  const data = (error as { response?: { data?: unknown } }).response?.data
  if (!data || typeof data !== "object" || !("message" in data)) return null
  const message = (data as { message?: unknown }).message
  return typeof message === "string" && message.trim() ? message.trim() : null
}

export function salesRepErrorMessage(error: unknown, fallback: string): string {
  const server = readServerMessage(error)
  if (readHttpStatus(error) === 403) return server || SALES_REP_TOGGLE_FORBIDDEN
  return server || fallback
}

/** Toggle users see the editor. Everyone else sees status only while it is on, matching the Grok switch. */
export function salesRepSectionView(input: {
  canToggle: boolean
  enabled: boolean
}): "edit" | "readonly" | "hidden" {
  if (input.canToggle) return "edit"
  if (input.enabled) return "readonly"
  return "hidden"
}

export function salesRepStatusLine(settings: SalesRepSettingsPayload): string {
  const name = settings.salesRep.displayName || "Online sales rep"
  if (!settings.salesRep.enabled) return `${name} is off.`
  const mode = settings.salesRep.mode === "live" ? "Live" : "Draft"
  if (!settings.envEnabled) return `${name} is on in ${mode} mode, but the server switch is off.`
  if (settings.active) return `${name} is on in ${mode} mode.`
  return `${name} is on in ${mode} mode.`
}

export { AI_AGENT_NAME_MAX_LENGTH }
