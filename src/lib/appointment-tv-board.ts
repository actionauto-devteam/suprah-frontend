/**
 * In-store TV board for today's appointments (2026-12-23).
 * Times are America/Denver. The board only keeps floor-safe fields.
 */

import { appointmentPerson } from "@/lib/appointment-staff-filter"
import { getAppointmentStatusStyle } from "@/lib/appointmentStatus"
import {
  MDT_TZ,
  denverTzAbbr,
  fmtTimeMDT,
  mdtDateKey,
  mdtDayRangeUtc,
  mdtWallTimeToUtc,
} from "@/lib/timezone"

export const TV_BOARD_PATH = "/crm/appointments/tv"
export const TV_REFRESH_MS = 60_000
export const TV_CLOCK_MS = 1_000
export const TV_PAGE_MS = 12_000
export const TV_IMMINENT_MS = 30 * 60_000
export const TV_DEFAULT_DURATION_MS = 60 * 60_000
export const TV_COMING_UP_PAGE_SIZE = 6
export const TV_EARLIER_MAX_ROWS = 3
export const TV_ALL_LOCATIONS = "all"
/** Remembers whether the showroom TV should open with the music bar. Separate from Spotify's playlist key. */
export const TV_MUSIC_STORAGE_KEY = "crm-appointments-tv-music"
/** Remembers whether the TV shows first name + last initial, or the full customer name. */
export const TV_NAMES_STORAGE_KEY = "crm-appointments-tv-names"
/** TV-only Spotify choice. Separate from the dashboard `suprah_spotify_embed` key. */
export const TV_SPOTIFY_STORAGE_KEY = "crm-appointments-tv-spotify"

export const TV_SPOTIFY_CHRISTMAS_EMBED = "https://open.spotify.com/embed/playlist/0CJhLwbVxqVHNHqLiiyZmE"
export const TV_SPOTIFY_COZY_EMBED = "https://open.spotify.com/embed/playlist/5vVSfOsF8YRueAI1dOI0Lh"

/** Clean, classy showroom playlists. Zero explicit. */
export const TV_SPOTIFY_PRESETS = [
  { id: "christmas-jazz", label: "Christmas Jazz", url: "https://open.spotify.com/playlist/0CJhLwbVxqVHNHqLiiyZmE" },
  { id: "cozy-coffee-jazz", label: "Cozy Coffee Shop", url: "https://open.spotify.com/playlist/5vVSfOsF8YRueAI1dOI0Lh" },
  { id: "lounge-jazz", label: "Lounge Jazz", url: "https://open.spotify.com/playlist/3eoPmoi5eI6BkSkPyHjx7N" },
  { id: "luxury-cabin", label: "Luxury Cabin", url: "https://open.spotify.com/playlist/7Dq3ya2rTSrkYMcZ9xL01Q" },
  { id: "clean-acoustic", label: "Clean Acoustic", url: "https://open.spotify.com/playlist/2OSTtYRwumm0rNP3DACPUG" },
] as const

export type TvSpotifyPreset = (typeof TV_SPOTIFY_PRESETS)[number]

/** America/Denver calendar month (1–12), matching the TV board clock. */
export function denverMonth(nowMs: number = Date.now()): number {
  return Number(
    new Intl.DateTimeFormat("en-US", { timeZone: MDT_TZ, month: "numeric" }).format(new Date(nowMs)),
  )
}

/** December: Christmas Instrumental Jazz. January–November: Cozy Coffee Shop Jazz. */
export function defaultTvSpotifyEmbed(nowMs: number): string {
  return denverMonth(nowMs) === 12 ? TV_SPOTIFY_CHRISTMAS_EMBED : TV_SPOTIFY_COZY_EMBED
}

export type TvNamesMode = "short" | "full"

const TERMINAL_STATUSES = new Set(["cancelled", "completed", "no-show"])
const PHONE_RE =
  /(?:\+?1[\s.-]*)?(?:\(?\d{3}\)?[\s.-]*)\d{3}[\s.-]*\d{4}\b/g
const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi
const HAS_PHONE_RE = /(?:\+?1[\s.-]*)?(?:\(?\d{3}\)?[\s.-]*)\d{3}[\s.-]*\d{4}\b/
const HAS_EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i

export type TvCar = {
  name?: unknown
  stockNumber?: unknown
}

export type TvAppointment = {
  _id?: unknown
  title?: unknown
  description?: unknown
  notes?: unknown
  startTime?: unknown
  endTime?: unknown
  location?: unknown
  storeCode?: unknown
  type?: unknown
  status?: unknown
  entryType?: unknown
  customerBooking?: {
    firstName?: unknown
    lastName?: unknown
    customerName?: unknown
    phone?: unknown
    email?: unknown
    customerPhone?: unknown
    customerEmail?: unknown
  } | null
  salesperson?: { name?: unknown } | null
  participants?: unknown
  createdBy?: unknown
  changeHistory?: unknown
  cars?: TvCar[] | null
}

export type TvStore = {
  code: string
  name: string
  address?: string
}

export type TvFloorCard = {
  id: string
  startMs: number
  endMs: number
  timeLabel: string
  customerName: string
  title: string
  vehicle: string
  stockNumber: string
  note: string
  repName: string
  storeLabel: string
  typeLabel: string
  status: string
  statusLabel: string
}

export type TvDayPhase = "empty" | "before-first" | "live" | "end-of-day"

export type TvBoardBuckets = {
  phase: TvDayPhase
  now: TvFloorCard[]
  upNext: TvFloorCard[]
  comingUp: TvFloorCard[]
  earlier: TvFloorCard[]
  remainingCount: number
  earlierCount: number
}

export type TvLocationChoice = {
  id: string
  label: string
}

const text = (value: unknown): string =>
  typeof value === "string" || typeof value === "number" ? String(value).trim() : ""

const timeOf = (value: unknown): number =>
  value == null || value === "" ? Number.NaN : Date.parse(String(value))

export function isTvAppointment(appointment: TvAppointment | null | undefined): boolean {
  return (text(appointment?.entryType) || "appointment") === "appointment"
}

export function isTvTerminalStatus(status: unknown): boolean {
  return TERMINAL_STATUSES.has(text(status).toLowerCase())
}

/** Past visits still scheduled, confirmed, pending, or otherwise unmarked. */
export function isTvNeedsFollowUp(
  card: { status: string; endMs: number } | null | undefined,
  nowMs: number,
): boolean {
  if (!card || isTvTerminalStatus(card.status)) return false
  return Number.isFinite(card.endMs) && card.endMs <= nowMs
}

export function tvAppointmentEndMs(appointment: TvAppointment): number {
  const start = timeOf(appointment.startTime)
  const end = timeOf(appointment.endTime)
  if (Number.isFinite(end) && Number.isFinite(start) && end > start) return end
  return Number.isFinite(start) ? start + TV_DEFAULT_DURATION_MS : Number.NaN
}

/** Drop leftover placeholder punctuation such as "Alex ." or "Sam -". */
export function cleanTvCustomerName(value: unknown): string {
  return text(value).replace(/(?:[\s]*[.\-–—,;:]+)+$/g, "").trim()
}

/**
 * Showroom-safe customer name. Default `short` is first name + last initial
 * (`Sarah Martinez` → `Sarah M.`). `full` keeps the cleaned full name.
 */
export function formatTvCustomerName(name: unknown, mode: TvNamesMode = "short"): string {
  const cleaned = cleanTvCustomerName(name).replace(/\s+/g, " ").trim()
  if (!cleaned) return "Guest"
  const parts = cleaned.split(" ").map((part) => cleanTvCustomerName(part)).filter(Boolean)
  if (parts.length === 0) return "Guest"
  if (mode === "full") return parts.join(" ")
  if (parts.length === 1) return parts[0]
  const last = parts[parts.length - 1]
  const initial = last.replace(/[^A-Za-z]/g, "").charAt(0) || last.charAt(0)
  return `${parts[0]} ${initial.toUpperCase()}.`
}

/** Compact chip name: first name plus last initial. */
export function tvShortCustomerName(name: unknown): string {
  return formatTvCustomerName(name, "short")
}

/** First and last name only. Never falls back to a phone number or email. */
export function tvCustomerName(appointment: TvAppointment | null | undefined): string {
  const customer = appointment?.customerBooking
  if (!customer) return ""
  const named = cleanTvCustomerName([cleanTvCustomerName(customer.firstName), cleanTvCustomerName(customer.lastName)].filter(Boolean).join(" "))
  if (named) return named
  const fallback = cleanTvCustomerName(customer.customerName)
  if (!fallback || HAS_PHONE_RE.test(fallback) || HAS_EMAIL_RE.test(fallback)) return ""
  return fallback
}

export function stripPrivateContactDetails(value: unknown): string {
  return text(value)
    .replace(PHONE_RE, " ")
    .replace(EMAIL_RE, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .trim()
}

export function tvNoteSnippet(appointment: TvAppointment | null | undefined, max = 90): string {
  const raw = stripPrivateContactDetails(appointment?.description) || stripPrivateContactDetails(appointment?.notes)
  if (!raw) return ""
  if (raw.length <= max) return raw
  return `${raw.slice(0, max - 1).trimEnd()}…`
}

export function tvVehicleLabel(appointment: TvAppointment | null | undefined): { vehicle: string; stockNumber: string } {
  const car = appointment?.cars?.[0]
  return {
    vehicle: text(car?.name),
    stockNumber: text(car?.stockNumber),
  }
}

export function tvTypeLabel(appointment: TvAppointment | null | undefined): string {
  const type = text(appointment?.type).replace(/-/g, " ")
  return type ? type.replace(/\b\w/g, (letter) => letter.toUpperCase()) : "Appointment"
}

function appointmentHaystack(appointment: TvAppointment): string {
  return [appointment.storeCode, appointment.location].map(text).filter(Boolean).join(" ").toLowerCase()
}

/** Short store name for the floor: Lehi, Orem, or the saved location. */
export function tvStoreLabel(appointment: TvAppointment | null | undefined, stores: TvStore[] = []): string {
  if (!appointment) return ""
  const code = text(appointment.storeCode)
  const location = text(appointment.location)
  const byCode = code
    ? stores.find((store) => store.code.toLowerCase() === code.toLowerCase())
    : undefined
  if (byCode) return shortStoreName(byCode.name || byCode.code)

  const haystack = appointmentHaystack(appointment)
  const matched = stores.find((store) => {
    const name = store.name.toLowerCase()
    const storeCode = store.code.toLowerCase()
    return (name && haystack.includes(name)) || (storeCode && haystack.includes(storeCode))
  })
  if (matched) return shortStoreName(matched.name || matched.code)

  const named = location.match(/action auto\s*[-–]\s*([^,]+)/i)
  if (named?.[1]) return shortStoreName(named[1])
  if (/\blehi\b/i.test(location) || /\blehi\b/i.test(code)) return "Lehi"
  if (/\borem\b/i.test(location) || /\borem\b/i.test(code)) return "Orem"
  return shortStoreName(location)
}

export function shortStoreName(value: string): string {
  const cleaned = text(value).replace(/^action auto\s*[-–]?\s*/i, "")
  if (/\blehi\b/i.test(cleaned)) return "Lehi"
  if (/\borem\b/i.test(cleaned)) return "Orem"
  return cleaned.split(",")[0]?.trim() || cleaned
}

export function normalizeTvLocation(value: unknown): string {
  const raw = text(value)
  if (!raw || raw.toLowerCase() === TV_ALL_LOCATIONS) return TV_ALL_LOCATIONS
  return shortStoreName(raw)
}

export function matchesTvLocation(
  appointment: TvAppointment,
  location: unknown,
  stores: TvStore[] = [],
): boolean {
  const filter = normalizeTvLocation(location)
  if (filter === TV_ALL_LOCATIONS) return true
  const label = tvStoreLabel(appointment, stores)
  if (label.toLowerCase() === filter.toLowerCase()) return true
  return appointmentHaystack(appointment).includes(filter.toLowerCase())
}

export function tvLocationChoices(
  appointments: TvAppointment[],
  stores: TvStore[] = [],
): TvLocationChoice[] {
  const labels = new Map<string, string>()
  for (const store of stores) {
    const label = shortStoreName(store.name || store.code)
    if (label) labels.set(label.toLowerCase(), label)
  }
  for (const appointment of appointments) {
    const label = tvStoreLabel(appointment, stores)
    if (label) labels.set(label.toLowerCase(), label)
  }
  const rest = [...labels.values()].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }))
  return [{ id: TV_ALL_LOCATIONS, label: "All" }, ...rest.map((label) => ({ id: label, label }))]
}

/** `?music=1` / `?music=0` wins; otherwise the TV remembers the last Music toggle. */
export function parseTvMusicQuery(value: unknown): boolean | null {
  const raw = text(value).toLowerCase()
  if (raw === "1" || raw === "true" || raw === "on") return true
  if (raw === "0" || raw === "false" || raw === "off") return false
  return null
}

export function resolveTvMusicOpen(query: unknown, stored: unknown): boolean {
  const fromQuery = parseTvMusicQuery(query)
  if (fromQuery !== null) return fromQuery
  return text(stored) === "1"
}

/** `?names=full` / `?names=short` wins; otherwise the TV remembers the last Names toggle. Default is short. */
export function parseTvNamesQuery(value: unknown): TvNamesMode | null {
  const raw = text(value).toLowerCase()
  if (raw === "full") return "full"
  if (raw === "short") return "short"
  return null
}

export function resolveTvNamesMode(query: unknown, stored: unknown): TvNamesMode {
  return parseTvNamesQuery(query) ?? (text(stored).toLowerCase() === "full" ? "full" : "short")
}

export function tvBoardHref(location: unknown = TV_ALL_LOCATIONS, extra?: Record<string, string>): string {
  const params = new URLSearchParams()
  const filter = normalizeTvLocation(location)
  if (filter !== TV_ALL_LOCATIONS) params.set("location", filter)
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      if (value) params.set(key, value)
    }
  }
  const query = params.toString()
  return query ? `${TV_BOARD_PATH}?${query}` : TV_BOARD_PATH
}

export function isTvToday(startTime: unknown, now: Date | number = Date.now()): boolean {
  const start = timeOf(startTime)
  if (!Number.isFinite(start)) return false
  return mdtDateKey(new Date(start)) === mdtDateKey(new Date(now))
}

export function tvTodayRange(now: Date | number = Date.now()): { start: string; end: string; day: string } {
  const day = todayStrMDTFrom(now)
  return { ...mdtDayRangeUtc(day), day }
}

function todayStrMDTFrom(now: Date | number): string {
  return new Date(now).toLocaleDateString("en-CA", { timeZone: MDT_TZ })
}

export function tvClockParts(now: Date | number = Date.now()): {
  time: string
  date: string
  zone: string
} {
  const date = new Date(now)
  return {
    time: date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
      timeZone: MDT_TZ,
    }),
    date: date.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: MDT_TZ,
    }),
    zone: denverTzAbbr(date),
  }
}

export function toTvFloorCard(appointment: TvAppointment, stores: TvStore[] = []): TvFloorCard | null {
  const id = text(appointment._id)
  const startMs = timeOf(appointment.startTime)
  if (!id || !Number.isFinite(startMs) || !isTvAppointment(appointment)) return null
  const status = text(appointment.status).toLowerCase() || "scheduled"
  const { vehicle, stockNumber } = tvVehicleLabel(appointment)
  const customerName = tvCustomerName(appointment)
  return {
    id,
    startMs,
    endMs: tvAppointmentEndMs(appointment),
    timeLabel: fmtTimeMDT(new Date(startMs)),
    customerName: customerName || text(appointment.title) || "Appointment",
    title: text(appointment.title),
    vehicle,
    stockNumber,
    note: tvNoteSnippet(appointment),
    repName: appointmentPerson(appointment),
    storeLabel: tvStoreLabel(appointment, stores),
    typeLabel: tvTypeLabel(appointment),
    status,
    statusLabel: getAppointmentStatusStyle(status).label,
  }
}

function byStart(a: TvFloorCard, b: TvFloorCard): number {
  return a.startMs - b.startMs || a.customerName.localeCompare(b.customerName)
}

/**
 * Split today's appointments into Now, Up Next, Coming Up, and Earlier.
 * Terminal statuses always go to Earlier so a cancellation leaves the floor.
 */
export function bucketTvAppointments(
  appointments: TvAppointment[],
  now: Date | number = Date.now(),
  stores: TvStore[] = [],
  location: unknown = TV_ALL_LOCATIONS,
): TvBoardBuckets {
  const nowMs = typeof now === "number" ? now : now.getTime()
  const cards = appointments
    .filter((appointment) => isTvToday(appointment.startTime, nowMs) && matchesTvLocation(appointment, location, stores))
    .map((appointment) => toTvFloorCard(appointment, stores))
    .filter((card): card is TvFloorCard => Boolean(card))
    .sort(byStart)

  const earlier: TvFloorCard[] = []
  const live: TvFloorCard[] = []
  const upcoming: TvFloorCard[] = []

  for (const card of cards) {
    if (isTvTerminalStatus(card.status) || card.endMs <= nowMs) {
      earlier.push(card)
    } else if (card.startMs <= nowMs) {
      live.push(card)
    } else {
      upcoming.push(card)
    }
  }

  const imminent = upcoming.filter((card) => card.startMs - nowMs <= TV_IMMINENT_MS)
  const later = upcoming.filter((card) => card.startMs - nowMs > TV_IMMINENT_MS)

  const nowCards = live
  let upNext = imminent
  let comingUp = later

  if (nowCards.length === 0 && upNext.length === 0 && upcoming.length > 0) {
    upNext = upcoming.slice(0, Math.min(2, upcoming.length))
    comingUp = upcoming.slice(upNext.length)
  }

  const remainingCount = nowCards.length + upNext.length + comingUp.length
  let phase: TvDayPhase = "live"
  if (cards.length === 0) phase = "empty"
  else if (remainingCount === 0) phase = "end-of-day"
  else if (nowCards.length === 0 && cards.every((card) => card.startMs > nowMs || isTvTerminalStatus(card.status))) {
    phase = "before-first"
  }

  return {
    phase,
    now: nowCards,
    upNext,
    comingUp,
    earlier,
    remainingCount,
    earlierCount: earlier.length,
  }
}

export function groupTvCardsByTime(cards: TvFloorCard[]): Array<{ timeLabel: string; cards: TvFloorCard[] }> {
  const groups: Array<{ timeLabel: string; cards: TvFloorCard[] }> = []
  for (const card of cards) {
    const last = groups[groups.length - 1]
    if (last && last.timeLabel === card.timeLabel) last.cards.push(card)
    else groups.push({ timeLabel: card.timeLabel, cards: [card] })
  }
  return groups
}

/** Confirmed visits are ready. Anything still scheduled still needs a confirmation call. */
export function isTvConfirmed(status: unknown): boolean {
  return text(status).toLowerCase() === "confirmed"
}

export function tvConfirmationLabel(status: unknown): string {
  return isTvConfirmed(status) ? "CONFIRMED" : "UNCONFIRMED"
}

export function tvUnconfirmedCount(cards: Array<{ status: string }>): number {
  return cards.filter((card) => !isTvConfirmed(card.status)).length
}

/** Section header copy such as `12 upcoming · 4 unconfirmed`. */
export function tvUpcomingSummary(cards: Array<{ status: string }>): string {
  const count = cards.length
  const upcoming = `${count} upcoming`
  const unconfirmed = tvUnconfirmedCount(cards)
  return unconfirmed > 0 ? `${upcoming} · ${unconfirmed} unconfirmed` : upcoming
}

export function tvAllDayCards(buckets: TvBoardBuckets): TvFloorCard[] {
  return [...buckets.earlier, ...buckets.now, ...buckets.upNext, ...buckets.comingUp]
}

export type TvDaySummary = {
  today: number
  cancelled: number
  left: number
  unconfirmed: number
  followUp: number
  label: string
}

/**
 * Full-day scoreboard. `today` counts non-cancelled visits, matching the
 * appointments page Today card. Cancelled visits stay labeled separately.
 */
export function tvDaySummary(buckets: TvBoardBuckets, nowMs: number): TvDaySummary {
  const cards = tvAllDayCards(buckets)
  const cancelled = cards.filter((card) => text(card.status).toLowerCase() === "cancelled").length
  const today = cards.length - cancelled
  const remaining = [...buckets.now, ...buckets.upNext, ...buckets.comingUp]
  const left = remaining.length
  const unconfirmed = tvUnconfirmedCount(remaining)
  const followUp = buckets.earlier.filter((card) => isTvNeedsFollowUp(card, nowMs)).length
  const parts = [`${today} today`]
  if (cancelled > 0) parts.push(`${cancelled} cancelled`)
  parts.push(`${left} left`)
  if (unconfirmed > 0) parts.push(`${unconfirmed} unconfirmed`)
  if (followUp > 0) parts.push(`${followUp} follow-up`)
  return { today, cancelled, left, unconfirmed, followUp, label: parts.join(" · ") }
}

/** Calm countdown for the floor: `in 35m`, `in 2h`. Empty once the visit has started. */
export function tvCountdownLabel(startMs: number, nowMs: number): string {
  const delta = startMs - nowMs
  if (!(delta > 0) || !Number.isFinite(delta)) return ""
  const minutes = Math.max(1, Math.round(delta / 60_000))
  if (minutes < 60) return `in ${minutes}m`
  const hours = Math.round(minutes / 60)
  return `in ${Math.max(1, hours)}h`
}

/** Two compact columns on a wide TV once there are enough upcoming rows to scan. */
export function tvComingColumns(count: number, wide: boolean): number {
  if (!wide || count < 4) return 1
  return 2
}

/** How many coming-up cards fit in the leftover TV height. */
export function tvFitPageSize(availablePx: number, itemPx: number, gapPx = 8): number {
  if (!(availablePx > 0) || !(itemPx > 0)) return 1
  return Math.max(1, Math.floor((availablePx + gapPx) / (itemPx + gapPx)))
}

/** Page size in cards: fitted rows times the current column count. */
export function tvComingPageSize(availablePx: number, rowPx: number, columns: number, gapPx = 8): number {
  const cols = Math.max(1, columns)
  return tvFitPageSize(availablePx, rowPx, gapPx) * cols
}

/** How many earlier chips fit in at most three wrapping footer rows. */
export function tvEarlierPageSize(
  availablePx: number,
  chipPx: number,
  chipsPerRow: number,
  gapPx = 6,
  maxRows = TV_EARLIER_MAX_ROWS,
): number {
  const rows = Math.min(Math.max(1, maxRows), tvFitPageSize(availablePx, chipPx, gapPx))
  return Math.max(1, rows * Math.max(1, chipsPerRow))
}

export function tvNowPageSize(count: number, wide: boolean): number {
  if (!wide) return Math.max(1, count)
  return Math.min(3, Math.max(1, count))
}

export function tvPage<T>(items: T[], page: number, pageSize: number): { items: T[]; page: number; pages: number } {
  const size = Math.max(1, pageSize)
  const pages = Math.max(1, Math.ceil(items.length / size))
  const safePage = ((page % pages) + pages) % pages
  return {
    items: items.slice(safePage * size, safePage * size + size),
    page: safePage,
    pages,
  }
}

export function mergeTvAppointments(...lists: TvAppointment[][]): TvAppointment[] {
  const byId = new Map<string, TvAppointment>()
  for (const list of lists) {
    for (const item of list) {
      const id = text(item?._id)
      if (id) byId.set(id, item)
    }
  }
  return [...byId.values()]
}

/** Sample board used by `?demo=1` so a store can preview the TV layout. */
export function sampleTvAppointments(now: Date | number = Date.now()): TvAppointment[] {
  const day = todayStrMDTFrom(now)
  const at = (hour: number, minute: number) => {
    const [year, month, date] = day.split("-").map(Number)
    return mdtWallTimeToUtc(year, month, date, hour, minute).toISOString()
  }

  return [
    sample("demo-1", "Casey Brooks", "Check out SUV", "2022 Demo Crossover", "DEMO-101", "Orem", "confirmed", at(10, 0), "Taylor Kim", ""),
    sample("demo-2", "Jamie Park", "Test Drive", "2026 Demo Compact SUV", "DEMO-102", "Orem", "scheduled", at(10, 0), "Chris Diaz", ""),
    sample("demo-3", "Devon Ellis", "Test Update", "2018 Demo Wagon", "DEMO-103", "Lehi", "scheduled", at(10, 0), "Dana Cruz", ""),
    sample("demo-4", "Quinn Hayes", "Test drive", "2023 Demo Hatchback", "DEMO-104", "Orem", "scheduled", at(10, 0), "Chris Diaz", ""),
    sample("demo-5", "Alex Rivera", "Phone Call", "2021 Demo Pickup", "DEMO-105", "Lehi", "scheduled", at(11, 0), "Blake Reed", "Call (801) 555-0142 before arriving"),
    sample("demo-6", "Sam Patel", "Video Walkaround", "2019 Demo Minivan", "DEMO-106", "Lehi", "scheduled", at(11, 0), "Taylor Kim", ""),
    sample("demo-7", "Jordan Lee", "Test Drive", "2024 Demo SUV", "DEMO-107", "Orem", "confirmed", at(13, 30), "Chris Diaz", ""),
    sample("demo-8", "Riley Chen", "Trade appraisal", "2018 Demo Wagon", "DEMO-108", "Lehi", "scheduled", at(15, 0), "Blake Reed", ""),
    sample("demo-9", "Morgan Blake", "Delivery", "2025 Demo Crossover", "DEMO-109", "Orem", "completed", at(9, 0), "Taylor Kim", ""),
    sample("demo-10", "Avery Cole", "Follow-up", "2020 Demo Sedan", "DEMO-110", "Lehi", "cancelled", at(9, 30), "Dana Cruz", ""),
  ]
}

/** Busy-day preview: 3 now, 12 upcoming across the next ~5 hours, 8 earlier. All fictional. */
export function sampleBusyTvAppointments(now: Date | number = Date.now()): TvAppointment[] {
  const nowMs = typeof now === "number" ? now : now.getTime()
  const atOffset = (minutes: number) => new Date(nowMs + minutes * 60_000).toISOString()
  return [
    sample("busy-now-1", "Casey Brooks", "Test Drive", "2024 Demo SUV", "DEMO-201", "Orem", "confirmed", atOffset(-10), "Taylor Kim", ""),
    sample("busy-now-2", "Jamie Park", "Walkaround", "2023 Demo Hatchback", "DEMO-202", "Lehi", "scheduled", atOffset(-8), "Chris Diaz", ""),
    sample("busy-now-3", "Devon Ellis", "Delivery", "2025 Demo Crossover", "DEMO-203", "Orem", "scheduled", atOffset(-5), "Dana Cruz", ""),
    sample("busy-up-1", "Quinn Hayes", "Test Drive", "2022 Demo Pickup", "DEMO-204", "Lehi", "scheduled", atOffset(40), "Blake Reed", ""),
    sample("busy-up-2", "Alex Rivera", "Appraisal", "2019 Demo Wagon", "DEMO-205", "Orem", "confirmed", atOffset(55), "Taylor Kim", ""),
    sample("busy-up-3", "Sam Patel", "Test Drive", "2021 Demo Sedan", "DEMO-206", "Lehi", "scheduled", atOffset(75), "Chris Diaz", ""),
    sample("busy-up-4", "Jordan Lee", "Walkaround", "2020 Demo Minivan", "DEMO-207", "Orem", "scheduled", atOffset(95), "Dana Cruz", ""),
    sample("busy-up-5", "Riley Chen", "Delivery", "2024 Demo Crossover", "DEMO-208", "Lehi", "confirmed", atOffset(115), "Blake Reed", ""),
    sample("busy-up-6", "Morgan Blake", "Test Drive", "2026 Demo SUV", "DEMO-209", "Orem", "scheduled", atOffset(140), "Taylor Kim", ""),
    sample("busy-up-7", "Avery Quinn", "Phone Call", "2023 Demo Sedan", "DEMO-215", "Lehi", "scheduled", atOffset(165), "Chris Diaz", ""),
    sample("busy-up-8", "Parker Lane", "Walkaround", "2022 Demo Hatchback", "DEMO-216", "Orem", "confirmed", atOffset(190), "Dana Cruz", ""),
    sample("busy-up-9", "Reese Nolan", "Appraisal", "2018 Demo Wagon", "DEMO-217", "Lehi", "scheduled", atOffset(215), "Blake Reed", ""),
    sample("busy-up-10", "Hayden Cole", "Test Drive", "2025 Demo Pickup", "DEMO-218", "Orem", "confirmed", atOffset(240), "Taylor Kim", ""),
    sample("busy-up-11", "Finley Drew", "Delivery", "2024 Demo Minivan", "DEMO-219", "Lehi", "scheduled", atOffset(265), "Chris Diaz", ""),
    sample("busy-up-12", "Cameron West", "Test Drive", "2026 Demo Crossover", "DEMO-220", "Orem", "scheduled", atOffset(295), "Dana Cruz", ""),
    sample("busy-old-1", "Avery Cole", "Follow-up", "2018 Demo Sedan", "DEMO-210", "Lehi", "completed", atOffset(-180), "Chris Diaz", ""),
    sample("busy-old-2", "Parker Shaw", "Test Drive", "2017 Demo Hatchback", "DEMO-211", "Orem", "completed", atOffset(-160), "Dana Cruz", ""),
    sample("busy-old-3", "Shawn Reed", "Walkaround", "2016 Demo Wagon", "DEMO-212", "Lehi", "no-show", atOffset(-140), "Blake Reed", ""),
    sample("busy-old-4", "Logan Price", "Delivery", "2015 Demo Pickup", "DEMO-213", "Orem", "cancelled", atOffset(-120), "Taylor Kim", ""),
    sample("busy-old-5", "Drew Hale", "Appraisal", "2014 Demo SUV", "DEMO-214", "Lehi", "scheduled", atOffset(-100), "Chris Diaz", ""),
    sample("busy-old-6", "Skyler Moss", "Test Drive", "2019 Demo Sedan", "DEMO-221", "Orem", "scheduled", atOffset(-90), "Dana Cruz", ""),
    sample("busy-old-7", "Micah Ford", "Walkaround", "2020 Demo Hatchback", "DEMO-222", "Lehi", "scheduled", atOffset(-85), "Blake Reed", ""),
    sample("busy-old-8", "Harper Quinn", "Appraisal", "2018 Demo Pickup", "DEMO-223", "Orem", "confirmed", atOffset(-80), "Taylor Kim", ""),
  ]
}

/**
 * Laptop/TV fit preview: 1 now, 1 up next, 5 upcoming, 9 earlier.
 * All names and stock numbers are fictional.
 */
export function sampleShowroomTvAppointments(now: Date | number = Date.now()): TvAppointment[] {
  const nowMs = typeof now === "number" ? now : now.getTime()
  const dayStartMs = Date.parse(mdtDayRangeUtc(todayStrMDTFrom(nowMs)).start)
  const atOffset = (minutes: number) => {
    const ms = nowMs + minutes * 60_000
    const clamped = minutes < 0 ? Math.max(ms, dayStartMs + 5 * 60_000) : ms
    return new Date(clamped).toISOString()
  }
  return [
    sample("floor-now-1", "Casey Brooks", "Test Drive", "2024 Demo SUV", "DEMO-301", "Orem", "confirmed", atOffset(-12), "Taylor Kim", ""),
    sample("floor-next-1", "Quinn Hayes", "Walkaround", "2022 Demo Pickup", "DEMO-302", "Lehi", "scheduled", atOffset(18), "Blake Reed", ""),
    sample("floor-up-1", "Alex Rivera", "Appraisal", "2019 Demo Wagon", "DEMO-303", "Orem", "confirmed", atOffset(50), "Taylor Kim", ""),
    sample("floor-up-2", "Sam Patel", "Test Drive", "2021 Demo Sedan", "DEMO-304", "Lehi", "scheduled", atOffset(75), "Chris Diaz", ""),
    sample("floor-up-3", "Jordan Lee", "Delivery", "2024 Demo Crossover", "DEMO-305", "Orem", "confirmed", atOffset(100), "Dana Cruz", ""),
    sample("floor-up-4", "Riley Chen", "Walkaround", "2020 Demo Minivan", "DEMO-306", "Lehi", "scheduled", atOffset(130), "Blake Reed", ""),
    sample("floor-up-5", "Morgan Blake", "Test Drive", "2026 Demo SUV", "DEMO-307", "Orem", "scheduled", atOffset(160), "Taylor Kim", ""),
    sample("floor-old-1", "Avery Cole", "Follow-up", "2018 Demo Sedan", "DEMO-308", "Lehi", "completed", atOffset(-210), "Chris Diaz", ""),
    sample("floor-old-2", "Parker Shaw", "Test Drive", "2017 Demo Hatchback", "DEMO-309", "Orem", "completed", atOffset(-190), "Dana Cruz", ""),
    sample("floor-old-3", "Shawn Reed", "Walkaround", "2016 Demo Wagon", "DEMO-310", "Lehi", "no-show", atOffset(-170), "Blake Reed", ""),
    sample("floor-old-4", "Logan Price", "Delivery", "2015 Demo Pickup", "DEMO-311", "Orem", "cancelled", atOffset(-150), "Taylor Kim", ""),
    sample("floor-old-5", "Drew Hale", "Appraisal", "2014 Demo SUV", "DEMO-312", "Lehi", "scheduled", atOffset(-130), "Chris Diaz", ""),
    sample("floor-old-6", "Skyler Moss", "Test Drive", "2019 Demo Sedan", "DEMO-313", "Orem", "scheduled", atOffset(-115), "Dana Cruz", ""),
    sample("floor-old-7", "Micah Ford", "Walkaround", "2020 Demo Hatchback", "DEMO-314", "Lehi", "confirmed", atOffset(-100), "Blake Reed", ""),
    sample("floor-old-8", "Harper Quinn", "Appraisal", "2018 Demo Pickup", "DEMO-315", "Orem", "completed", atOffset(-90), "Taylor Kim", ""),
    sample("floor-old-9", "Jamie Park", "Delivery", "2023 Demo Hatchback", "DEMO-316", "Lehi", "completed", atOffset(-80), "Chris Diaz", ""),
  ]
}

function sample(
  id: string,
  name: string,
  title: string,
  vehicle: string,
  stock: string,
  store: string,
  status: string,
  startTime: string,
  rep: string,
  description: string,
): TvAppointment {
  const [firstName, ...rest] = name.split(" ")
  return {
    _id: id,
    title,
    description,
    startTime,
    endTime: new Date(Date.parse(startTime) + TV_DEFAULT_DURATION_MS).toISOString(),
    location: store === "Orem"
      ? "Action Auto - Orem, 273 S State Street Orem Utah, 84058"
      : "Action Auto - Lehi, 170 W State Street Lehi Utah, 84043",
    storeCode: store.toLowerCase(),
    type: title.toLowerCase().includes("phone") ? "phone" : "in-person",
    status,
    entryType: "appointment",
    customerBooking: { firstName: cleanTvCustomerName(firstName), lastName: cleanTvCustomerName(rest.join(" ")) },
    salesperson: { name: rep },
    cars: [{ name: vehicle, stockNumber: stock }],
  }
}

