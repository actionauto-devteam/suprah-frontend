export type BoardTab = "employees" | "locations"
export type MetricFormat = "count" | "duration" | "rating" | "money" | "credit"
export type SortDirection = "asc" | "desc"

export interface BoardMetric {
  key: string
  group: "Inbox" | "Calls" | "Reviews" | "Payments" | "Sales"
  label: string
  unit: [string, string]
  format: MetricFormat
  better: "high" | "low"
  tabs: BoardTab[]
  ready: boolean
  hint?: string
}

export interface BoardRow {
  id: string
  name: string
  subtitle: string
  avatar: string
  former: boolean
  values: Record<string, number | null>
}

export interface RankedRow extends BoardRow {
  rank: number | null
}

export interface BoardPeriod {
  preset: string
  label: string
  from: string
  to: string
  days: number
  timezone: string
}

export interface BoardResponse {
  tab: BoardTab
  period: BoardPeriod
  metrics: string[]
  rows: BoardRow[]
  unknown: { values: Record<string, number | null> } | null
  totals: Record<string, number | null>
  generatedAt: string
}

export interface BoardSettings {
  timezone: string
  columns: Record<BoardTab, string[]>
  catalog: BoardMetric[]
  scoringWeights?: unknown
  updatedBy?: { name?: string } | null
  updatedAt?: string | null
}

export const PERIODS: Array<{ value: string; label: string }> = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "week_to_date", label: "Week to Date" },
  { value: "last_week", label: "Last Week" },
  { value: "month_to_date", label: "Month to Date" },
  { value: "last_30_days", label: "Last 30 Days" },
  { value: "last_month", label: "Last Month" },
  { value: "year_to_date", label: "Year to Date" },
  { value: "last_year", label: "Last Year" },
  { value: "last_12_months", label: "Last 12 Months" },
  { value: "custom", label: "Custom" },
]

export const DEFAULT_PERIOD = "week_to_date"

export const UNKNOWN_LOCATION_ID = "unknown"

const FALLBACK_ZONES = [
  "America/Denver",
  "America/Phoenix",
  "America/Los_Angeles",
  "America/Chicago",
  "America/New_York",
  "America/Anchorage",
  "Pacific/Honolulu",
  "Asia/Manila",
  "UTC",
]

const AVATAR_COLORS = ["#0f766e", "#7c3aed", "#2563eb", "#db2777", "#ea580c", "#4b5563", "#0891b2", "#16a34a", "#c026d3", "#b45309"]

export function formatDuration(minutes: number): string {
  const totalSec = Math.max(0, Math.round(minutes * 60))
  if (totalSec < 60) return `${totalSec}s`
  const totalMin = Math.round(totalSec / 60)
  if (totalMin < 60) return `${totalMin}m`
  const hours = Math.floor(totalMin / 60)
  const rest = totalMin % 60
  return rest ? `${hours}h ${rest}m` : `${hours}h`
}

export function formatValue(value: number | null | undefined, format: MetricFormat): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—"
  if (format === "duration") return formatDuration(value)
  if (format === "rating") return value.toFixed(1)
  if (format === "money") return value.toLocaleString("en-US", { style: "currency", currency: "USD" })
  if (format === "credit") return value.toLocaleString("en-US", { maximumFractionDigits: 1 })
  return Math.round(value).toLocaleString("en-US")
}

export function unitFor(metric: Pick<BoardMetric, "unit">, value: number | null | undefined): string {
  return value === 1 ? metric.unit[0] : metric.unit[1]
}

export function totalLabel(metric: BoardMetric, value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—"
  if (metric.format === "duration") return `${formatDuration(value)} median`
  if (metric.format === "rating") return `${value.toFixed(1)} average`
  return `${formatValue(value, metric.format)} ${unitFor(metric, value)}`
}

export function foldText(text: string): string {
  return String(text || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
}

export function matchesSearch(row: Pick<BoardRow, "name" | "subtitle">, query: string): boolean {
  const needle = foldText(query)
  if (!needle) return true
  return foldText(`${row.name} ${row.subtitle}`).includes(needle)
}

export function defaultDirection(metric: Pick<BoardMetric, "better">): SortDirection {
  return metric.better === "low" ? "asc" : "desc"
}

export function sortRows<T extends BoardRow>(rows: T[], metricKey: string, direction: SortDirection): T[] {
  return [...rows].sort((a, b) => {
    const left = a.values[metricKey]
    const right = b.values[metricKey]
    const leftMissing = left === null || left === undefined || !Number.isFinite(left)
    const rightMissing = right === null || right === undefined || !Number.isFinite(right)
    if (leftMissing !== rightMissing) return leftMissing ? 1 : -1
    if (!leftMissing && !rightMissing && left !== right) return direction === "desc" ? (right as number) - (left as number) : (left as number) - (right as number)
    return a.name.localeCompare(b.name, "en", { sensitivity: "base" })
  })
}

export function rankRows(rows: BoardRow[], metricKey: string, direction: SortDirection): RankedRow[] {
  return sortRows(rows, metricKey, direction).map((row, index) => ({ ...row, rank: index + 1 }))
}

export function initialsOf(name: string): string {
  const parts = String(name || "")
    .split(/\s+/)
    .map((part) => part.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean)
  const letters = parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : (parts[0] || "?").slice(0, 2)
  return letters.toUpperCase()
}

export function avatarColor(name: string): string {
  let hash = 0
  for (const char of String(name || "")) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

export function csvCell(value: unknown): string {
  const text = String(value ?? "")
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

function csvNumber(value: number | null | undefined, format: MetricFormat): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return ""
  if (format === "money") return value.toFixed(2)
  if (format === "rating") return value.toFixed(1)
  if (format === "duration") return String(Math.round(value * 10) / 10)
  return String(value)
}

function csvHeader(metric: BoardMetric): string {
  if (metric.format === "money") return `${metric.label} (USD)`
  if (metric.format === "duration") return `${metric.label} (minutes)`
  return metric.label
}

export function buildBoardCsv(input: { tab: BoardTab; metrics: BoardMetric[]; rows: RankedRow[]; totals: Record<string, number | null> }): string {
  const nameHeaders = input.tab === "locations" ? ["Location", "Address"] : ["Name", "Job title"]
  const lines = [["Rank", ...nameHeaders, ...input.metrics.map(csvHeader)].map(csvCell).join(",")]
  for (const row of input.rows) {
    lines.push([row.rank ?? "", row.name, row.subtitle, ...input.metrics.map((metric) => csvNumber(row.values[metric.key], metric.format))].map(csvCell).join(","))
  }
  lines.push(["Totals", "", "", ...input.metrics.map((metric) => csvNumber(input.totals[metric.key], metric.format))].map(csvCell).join(","))
  return `﻿${lines.join("\r\n")}\r\n`
}

export function boardFileName(tab: BoardTab, period: Pick<BoardPeriod, "from" | "to">): string {
  return `leaderboard_${tab}_${period.from}_to_${period.to}.csv`
}

function zonePart(timeZone: string, at: Date, timeZoneName: "shortOffset" | "longGeneric"): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName }).formatToParts(at)
    return parts.find((part) => part.type === "timeZoneName")?.value || ""
  } catch {
    return ""
  }
}

export function zoneOffsetLabel(timeZone: string, at: Date = new Date()): string {
  const value = zonePart(timeZone, at, "shortOffset")
  return value === "GMT" ? "GMT+0" : value || timeZone
}

export function zoneLongName(timeZone: string, at: Date = new Date()): string {
  return zonePart(timeZone, at, "longGeneric") || timeZone
}

export function zoneLine(timeZone: string, at: Date = new Date()): string {
  return `Data displayed in ${zoneLongName(timeZone, at)} (${zoneOffsetLabel(timeZone, at)})`
}

export function zoneOptionLabel(timeZone: string, at: Date = new Date()): string {
  return `${zoneOffsetLabel(timeZone, at)} - ${timeZone}`
}

export function zoneOptions(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
  try {
    const all = intl.supportedValuesOf ? intl.supportedValuesOf("timeZone") : []
    if (all.length) return Array.from(new Set(["America/Denver", ...all, "UTC"]))
  } catch {
    return FALLBACK_ZONES
  }
  return FALLBACK_ZONES
}

export function todayInZone(timeZone: string, now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now)
    const pick = (type: string) => parts.find((part) => part.type === type)?.value || ""
    return `${pick("year")}-${pick("month")}-${pick("day")}`
  } catch {
    return now.toISOString().slice(0, 10)
  }
}

const LIVE_PRESETS = new Set(["today", "week_to_date", "month_to_date", "last_30_days", "year_to_date", "last_12_months"])

export function isLiveBoard(period: Pick<BoardPeriod, "preset" | "to" | "timezone">, now: Date = new Date()): boolean {
  if (LIVE_PRESETS.has(period.preset)) return true
  return period.preset === "custom" && period.to >= todayInZone(period.timezone, now)
}

export function showingLabel(tab: BoardTab, count: number): string {
  const noun = tab === "locations" ? (count === 1 ? "location" : "locations") : count === 1 ? "employee" : "employees"
  return `Showing ${count} ${noun}`
}
