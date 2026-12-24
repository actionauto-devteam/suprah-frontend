/**
 * Appointments → Deal Desk → F&I strip for the showroom TV board.
 * Counts only — never customer names, phones, or emails.
 */

import {
  CORE_COLUMNS,
  STAGE_META,
  countLateDeals,
} from "@/lib/deal-desk/format"
import type { DealStage } from "@/lib/deal-desk/types"
import {
  TV_ALL_LOCATIONS,
  isTvNeedsFollowUp,
  normalizeTvLocation,
  shortStoreName,
  tvAllDayCards,
  tvDaySummary,
  type TvBoardBuckets,
} from "@/lib/appointment-tv-board"

export type TvPipelineDeal = {
  stage?: unknown
  stageEnteredAt?: unknown
  stockNumber?: unknown
  storeCode?: unknown
  location?: unknown
  dead?: unknown
}

export type TvPipelineStore = {
  code?: unknown
  name?: unknown
  stockPrefixes?: unknown
}

export type TvAppointmentLeadIn = {
  today: number
  completed: number
  followUp: number
  active: number
}

export type TvDealStageCount = {
  stage: DealStage
  label: string
  short: string
  dot: string
  count: number
  late: number
  targetMinutes: number | null
}

export type TvPipelineSnapshot = {
  appointments: TvAppointmentLeadIn
  stages: TvDealStageCount[]
  storeFilterApplied: boolean
}

export type TvPipelineLoadState = "idle" | "loading" | "ready" | "hidden"

const text = (value: unknown): string =>
  typeof value === "string" || typeof value === "number" ? String(value).trim() : ""

const prefixesOf = (store: TvPipelineStore): string[] => {
  if (!Array.isArray(store.stockPrefixes)) return []
  return store.stockPrefixes.map((prefix) => text(prefix).toUpperCase()).filter(Boolean)
}

/** Drop every Deal Desk field the TV strip does not need, including customer PII. */
export function sanitizeTvPipelineDeal(raw: unknown): TvPipelineDeal | null {
  if (!raw || typeof raw !== "object") return null
  const deal = raw as Record<string, unknown>
  const stage = text(deal.stage)
  if (!stage) return null
  return {
    stage,
    stageEnteredAt: text(deal.stageEnteredAt) || undefined,
    stockNumber: text(deal.stockNumber) || undefined,
    storeCode: text(deal.storeCode) || undefined,
    location: text(deal.location) || undefined,
    dead: deal.dead ? true : undefined,
  }
}

export function sanitizeTvPipelineDeals(raw: unknown): TvPipelineDeal[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { deals?: unknown }).deals)
      ? (raw as { deals: unknown[] }).deals
      : []
  return list.map(sanitizeTvPipelineDeal).filter((deal): deal is TvPipelineDeal => Boolean(deal && !deal.dead))
}

export function tvAppointmentLeadIn(buckets: TvBoardBuckets, nowMs: number): TvAppointmentLeadIn {
  const summary = tvDaySummary(buckets, nowMs)
  const completed = tvAllDayCards(buckets).filter((card) => text(card.status).toLowerCase() === "completed").length
  const followUp = buckets.earlier.filter((card) => isTvNeedsFollowUp(card, nowMs)).length
  return {
    today: summary.today,
    completed,
    followUp,
    active: buckets.remainingCount,
  }
}

export function tvPipelineStoreLabel(store: TvPipelineStore): string {
  return shortStoreName(text(store.name) || text(store.code))
}

function storeMatchesFilter(store: TvPipelineStore, filter: string): boolean {
  const label = tvPipelineStoreLabel(store)
  const code = text(store.code)
  return label.toLowerCase() === filter.toLowerCase() || code.toLowerCase() === filter.toLowerCase()
}

function dealHaystack(deal: TvPipelineDeal): string {
  return [deal.storeCode, deal.location].map(text).filter(Boolean).join(" ").toLowerCase()
}

function dealHasStoreField(deal: TvPipelineDeal): boolean {
  return Boolean(text(deal.storeCode) || text(deal.location))
}

function stockPrefixMatch(stockNumber: unknown, prefixes: string[]): boolean {
  const stock = text(stockNumber).toUpperCase()
  if (!stock || prefixes.length === 0) return false
  return prefixes.some((prefix) => stock.startsWith(prefix))
}

/** True when a store-specific TV filter can honestly split Deal Desk counts. */
export function canFilterTvPipelineByStore(
  deals: TvPipelineDeal[],
  stores: TvPipelineStore[] = [],
): boolean {
  if (stores.some((store) => prefixesOf(store).length > 0)) return true
  return deals.some(dealHasStoreField)
}

export function matchesTvPipelineStore(
  deal: TvPipelineDeal,
  location: unknown,
  stores: TvPipelineStore[] = [],
): boolean {
  const filter = normalizeTvLocation(location)
  if (filter === TV_ALL_LOCATIONS) return true

  const code = text(deal.storeCode)
  const haystack = dealHaystack(deal)
  if (code || haystack) {
    const matched = stores.find((store) => storeMatchesFilter(store, filter))
    if (matched) {
      const storeCode = text(matched.code)
      const storeName = text(matched.name).toLowerCase()
      if (storeCode && code.toLowerCase() === storeCode.toLowerCase()) return true
      if (storeName && haystack.includes(storeName)) return true
      if (storeCode && haystack.includes(storeCode.toLowerCase())) return true
    }
    if (haystack.includes(filter.toLowerCase())) return true
    if (/\blehi\b/i.test(filter) && (/\blehi\b/i.test(haystack) || code.toLowerCase() === "lehi")) return true
    if (/\borem\b/i.test(filter) && (/\borem\b/i.test(haystack) || code.toLowerCase() === "orem")) return true
  }

  const store = stores.find((item) => storeMatchesFilter(item, filter))
  if (store) return stockPrefixMatch(deal.stockNumber, prefixesOf(store))
  return false
}

export function filterTvPipelineDeals(
  deals: TvPipelineDeal[],
  location: unknown,
  stores: TvPipelineStore[] = [],
): TvPipelineDeal[] {
  const filter = normalizeTvLocation(location)
  if (filter === TV_ALL_LOCATIONS) return deals
  if (!canFilterTvPipelineByStore(deals, stores)) return []
  return deals.filter((deal) => matchesTvPipelineStore(deal, filter, stores))
}

export function tvDealStageCounts(
  deals: TvPipelineDeal[],
  sla: Record<string, number> | undefined,
  nowMs: number,
): TvDealStageCount[] {
  return CORE_COLUMNS.map((stage) => {
    const list = deals.filter((deal) => text(deal.stage) === stage)
    const target = sla?.[stage]
    return {
      stage,
      label: STAGE_META[stage].label,
      short: STAGE_META[stage].short,
      dot: STAGE_META[stage].dot,
      count: list.length,
      late: countLateDeals(
        list.map((deal) => ({ stage, stageEnteredAt: text(deal.stageEnteredAt) || undefined })),
        sla,
        nowMs,
      ),
      targetMinutes: typeof target === "number" && target > 0 ? target : null,
    }
  })
}

export function buildTvPipelineSnapshot(input: {
  buckets: TvBoardBuckets
  nowMs: number
  deals: TvPipelineDeal[]
  sla?: Record<string, number>
  location?: unknown
  stores?: TvPipelineStore[]
}): TvPipelineSnapshot {
  const location = input.location ?? TV_ALL_LOCATIONS
  const stores = input.stores ?? []
  const filter = normalizeTvLocation(location)
  const storeFilterApplied = filter !== TV_ALL_LOCATIONS && canFilterTvPipelineByStore(input.deals, stores)
  const deals = filterTvPipelineDeals(input.deals, location, stores)
  return {
    appointments: tvAppointmentLeadIn(input.buckets, input.nowMs),
    stages: tvDealStageCounts(deals, input.sla, input.nowMs),
    storeFilterApplied: filter === TV_ALL_LOCATIONS || storeFilterApplied,
  }
}

/**
 * Hide the strip while Deal Desk is loading, unauthorized, or unable to
 * honor a store filter. Appointment counts stay on the existing header.
 */
export function shouldShowTvPipelineStrip(input: {
  loadState: TvPipelineLoadState
  location?: unknown
  deals?: TvPipelineDeal[]
  stores?: TvPipelineStore[]
}): boolean {
  if (input.loadState !== "ready") return false
  const filter = normalizeTvLocation(input.location)
  if (filter === TV_ALL_LOCATIONS) return true
  return canFilterTvPipelineByStore(input.deals ?? [], input.stores ?? [])
}

/** Demo SLA matching the live Deal Desk board defaults shown on the floor. */
export const TV_PIPELINE_DEMO_SLA: Record<string, number> = {
  submitted: 5,
  picked_up: 3,
  structured: 10,
  ready_for_fi: 5,
  working: 60,
  in_fi: 20,
}

export const TV_PIPELINE_DEMO_STORES: TvPipelineStore[] = [
  { code: "lehi", name: "Action Auto - Lehi", stockPrefixes: ["L"] },
  { code: "orem", name: "Action Auto - Orem", stockPrefixes: ["M"] },
]

function demoDeal(
  stage: DealStage,
  stockNumber: string,
  minutesAgo: number,
  nowMs: number,
): TvPipelineDeal {
  return {
    stage,
    stockNumber,
    stageEnteredAt: new Date(nowMs - minutesAgo * 60_000).toISOString(),
  }
}

/** Fictional open-deal counts for `?demo=1`. Stock prefixes split Lehi / Orem. */
export function sampleTvPipelineDeals(nowMs: number = Date.now()): TvPipelineDeal[] {
  const deals: TvPipelineDeal[] = []
  const push = (stage: DealStage, count: number, lateCount: number, lateMinutes: number, okMinutes: number, store: "L" | "M") => {
    for (let i = 0; i < count; i += 1) {
      const late = i < lateCount
      deals.push(demoDeal(stage, `${store}${1000 + deals.length}`, late ? lateMinutes : okMinutes, nowMs))
    }
  }
  push("picked_up", 18, 18, 20, 2, "L")
  push("picked_up", 17, 17, 20, 2, "M")
  push("structured", 4, 4, 30, 4, "L")
  push("structured", 3, 3, 30, 4, "M")
  push("working", 4, 4, 150, 20, "L")
  push("working", 3, 3, 150, 20, "M")
  push("in_fi", 2, 2, 50, 8, "L")
  push("in_fi", 1, 1, 50, 8, "M")
  return deals
}

const PII_KEY_RE = /customer|phone|email|ssn|firstName|lastName|buyer/i
const PII_VALUE_RE = /(?:\+?1[\s.-]*)?(?:\(?\d{3}\)?[\s.-]*)\d{3}[\s.-]*\d{4}\b|\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i

/** True when a rendered strip payload still carries customer identity. */
export function tvPipelineContainsPii(value: unknown): boolean {
  const walk = (node: unknown): boolean => {
    if (node == null) return false
    if (typeof node === "string") return PII_VALUE_RE.test(node)
    if (typeof node !== "object") return false
    if (Array.isArray(node)) return node.some(walk)
    return Object.entries(node as Record<string, unknown>).some(([key, child]) => PII_KEY_RE.test(key) || walk(child))
  }
  return walk(value)
}
