/**
 * Appointments page pay-period scoping, unique-visit counts, duplicate-create
 * handling, and silent close of a previous Denver day.
 *
 * Query params match backend PR #86. Unknown fields stay optional so the page
 * still works before that API is deployed.
 */

const MDT_TZ = "America/Denver"

const mdtDateKey = (value: Date | string) =>
  (typeof value === "string" ? new Date(value) : value).toLocaleDateString("en-CA", { timeZone: MDT_TZ })

export const PAY_PERIOD = "pay_period"
export const LAST_PAY_PERIOD = "last_pay_period"
export const ALL_TIME = "all"

export type AppointmentPeriodChoice = typeof PAY_PERIOD | typeof LAST_PAY_PERIOD | typeof ALL_TIME

export const PERIOD_CHOICES: Array<{ id: AppointmentPeriodChoice; label: string }> = [
  { id: PAY_PERIOD, label: "This pay period" },
  { id: LAST_PAY_PERIOD, label: "Last pay period" },
  { id: ALL_TIME, label: "All time" },
]

export type AppointmentCounts = {
  open?: number
  upcoming?: number
  completed?: number
  cancelled?: number
  noShow?: number
  pastOpen?: number
  duplicatesDropped?: number
}

export type AppointmentPeriodInfo = {
  key?: string
  label?: string
  from?: string
  to?: string
  start?: string
  end?: string
  timezone?: string
}

export type AppointmentListMeta = {
  counts: AppointmentCounts | null
  period: AppointmentPeriodInfo | null
}

export type PayPeriodBounds = {
  from: string
  to: string
  label: string
}

const CLOSING_STATUSES = new Set(["completed", "cancelled", "no-show"])

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null

const asFiniteNumber = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined

const asNonEmptyString = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim() : undefined

const pad2 = (n: number) => String(n).padStart(2, "0")

const ymd = (year: number, month: number, day: number) => `${year}-${pad2(month)}-${pad2(day)}`

const lastDayOfMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()

const denverParts = (now: Date) => {
  const [year, month, day] = todayStrFrom(now).split("-").map(Number)
  return { year, month, day }
}

const todayStrFrom = (now: Date) => now.toLocaleDateString("en-CA", { timeZone: MDT_TZ })

const monthLabel = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month - 1, day, 18)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  })

/** Inclusive America/Denver pay-period days: 1st–15th or 16th–end of month. */
export function payPeriodBounds(choice: AppointmentPeriodChoice, now: Date = new Date()): PayPeriodBounds | null {
  if (choice === ALL_TIME) return null
  const { year, month, day } = denverParts(now)
  const currentFirstHalf = day <= 15

  let fromYear = year
  let fromMonth = month
  let toYear = year
  let toMonth = month
  let fromDay: number
  let toDay: number

  if (choice === PAY_PERIOD) {
    fromDay = currentFirstHalf ? 1 : 16
    toDay = currentFirstHalf ? 15 : lastDayOfMonth(year, month)
  } else if (currentFirstHalf) {
    fromMonth = month === 1 ? 12 : month - 1
    fromYear = month === 1 ? year - 1 : year
    toYear = fromYear
    toMonth = fromMonth
    fromDay = 16
    toDay = lastDayOfMonth(fromYear, fromMonth)
  } else {
    fromDay = 1
    toDay = 15
  }

  const from = ymd(fromYear, fromMonth, fromDay)
  const to = ymd(toYear, toMonth, toDay)
  return { from, to, label: formatPayPeriodRange(from, to) }
}

export function formatPayPeriodRange(from: string, to: string): string {
  const start = /^(\d{4})-(\d{2})-(\d{2})$/.exec(from)
  const end = /^(\d{4})-(\d{2})-(\d{2})$/.exec(to)
  if (!start || !end) return `${from} – ${to}`
  const startYear = Number(start[1])
  const startMonth = Number(start[2])
  const startDay = Number(start[3])
  const endYear = Number(end[1])
  const endMonth = Number(end[2])
  const endDay = Number(end[3])
  if (startYear === endYear && startMonth === endMonth) {
    return `${monthLabel(startYear, startMonth, startDay)}–${endDay}, ${endYear}`
  }
  if (startYear === endYear) {
    return `${monthLabel(startYear, startMonth, startDay)} – ${monthLabel(endYear, endMonth, endDay)}, ${endYear}`
  }
  return `${monthLabel(startYear, startMonth, startDay)}, ${startYear} – ${monthLabel(endYear, endMonth, endDay)}, ${endYear}`
}

/** Query params for list/overview endpoints. Calendar month views keep startDate/endDate. */
export function appointmentPeriodParams(choice: AppointmentPeriodChoice): { period: AppointmentPeriodChoice } {
  return { period: choice }
}

export function readAppointmentCounts(body: unknown): AppointmentCounts | null {
  const root = asRecord(body)
  const nested = asRecord(root?.data)
  const raw = asRecord(root?.counts) ?? asRecord(nested?.counts)
  if (!raw) return null
  const counts: AppointmentCounts = {}
  const open = asFiniteNumber(raw.open)
  const upcoming = asFiniteNumber(raw.upcoming)
  const completed = asFiniteNumber(raw.completed)
  const cancelled = asFiniteNumber(raw.cancelled)
  const noShow = asFiniteNumber(raw.noShow ?? raw["no-show"])
  const pastOpen = asFiniteNumber(raw.pastOpen)
  const duplicatesDropped = asFiniteNumber(raw.duplicatesDropped)
  if (open !== undefined) counts.open = open
  if (upcoming !== undefined) counts.upcoming = upcoming
  if (completed !== undefined) counts.completed = completed
  if (cancelled !== undefined) counts.cancelled = cancelled
  if (noShow !== undefined) counts.noShow = noShow
  if (pastOpen !== undefined) counts.pastOpen = pastOpen
  if (duplicatesDropped !== undefined) counts.duplicatesDropped = duplicatesDropped
  return Object.keys(counts).length ? counts : null
}

export function readAppointmentPeriod(body: unknown): AppointmentPeriodInfo | null {
  const root = asRecord(body)
  const nested = asRecord(root?.data)
  const raw = root?.period ?? nested?.period
  if (typeof raw === "string" && raw.trim()) return { key: raw.trim(), label: raw.trim() }
  const period = asRecord(raw)
  if (!period) return null
  const info: AppointmentPeriodInfo = {}
  const key = asNonEmptyString(period.key)
  const label = asNonEmptyString(period.label)
  const from = asNonEmptyString(period.from) ?? asNonEmptyString(period.startDate)
  const to = asNonEmptyString(period.to) ?? asNonEmptyString(period.endDate)
  const start = asNonEmptyString(period.start)
  const end = asNonEmptyString(period.end)
  const timezone = asNonEmptyString(period.timezone)
  if (key) info.key = key
  if (label) info.label = label
  if (from) info.from = from
  if (to) info.to = to
  if (start) info.start = start
  if (end) info.end = end
  if (timezone) info.timezone = timezone
  return Object.keys(info).length ? info : null
}

export function readAppointmentListMeta(body: unknown): AppointmentListMeta {
  return { counts: readAppointmentCounts(body), period: readAppointmentPeriod(body) }
}

export function mergeAppointmentListMeta(current: AppointmentListMeta, next: AppointmentListMeta): AppointmentListMeta {
  return {
    counts: next.counts ?? current.counts,
    period: next.period ?? current.period,
  }
}

export function emptyAppointmentListMeta(): AppointmentListMeta {
  return { counts: null, period: null }
}

/** Active pay-period label from the API, or a Denver 1st–15th / 16th–EOM fallback. */
export function appointmentPeriodLabel(
  choice: AppointmentPeriodChoice,
  period: AppointmentPeriodInfo | null | undefined,
  now: Date = new Date(),
): string {
  if (choice === ALL_TIME) return period?.label || "All time"
  if (period?.label) return period.label
  const from = period?.from || (period?.start ? mdtDateKey(period.start) : "")
  const to = period?.to || (period?.end ? mdtDateKey(period.end) : "")
  if (from && to) return formatPayPeriodRange(from.slice(0, 10), to.slice(0, 10))
  return payPeriodBounds(choice, now)?.label ?? PERIOD_CHOICES.find((item) => item.id === choice)?.label ?? "This pay period"
}

export function appointmentInPayPeriod(
  startTime: unknown,
  choice: AppointmentPeriodChoice,
  now: Date = new Date(),
): boolean {
  if (choice === ALL_TIME) return true
  if (startTime == null || startTime === "") return false
  const bounds = payPeriodBounds(choice, now)
  if (!bounds) return true
  const day = mdtDateKey(String(startTime))
  return day >= bounds.from && day <= bounds.to
}

export function liveOpenCount(counts: AppointmentCounts | null | undefined, fallback: number): number {
  return typeof counts?.open === "number" ? counts.open : fallback
}

export function uniqueVisitTotal(total: unknown, fallback: number): number {
  return typeof total === "number" && Number.isFinite(total) ? total : fallback
}

export function duplicatesHiddenNote(counts: AppointmentCounts | null | undefined): string | null {
  const dropped = counts?.duplicatesDropped
  if (typeof dropped !== "number" || dropped <= 0) return null
  return dropped === 1 ? "1 duplicate hidden" : `${dropped} duplicates hidden`
}

export function isPreviousDenverDay(startTime: unknown, now: Date = new Date()): boolean {
  if (startTime == null || startTime === "") return false
  const startMs = Date.parse(String(startTime))
  if (!Number.isFinite(startMs)) return false
  return mdtDateKey(new Date(startMs)) < todayStrFrom(now)
}

/** Silent close: completed / cancelled / no-show on a previous Denver day. */
export function silentCloseFields(
  status: unknown,
  startTime: unknown,
  now: Date = new Date(),
): { customerMessagesOff: true } | Record<string, never> {
  if (!CLOSING_STATUSES.has(String(status))) return {}
  return isPreviousDenverDay(startTime, now) ? { customerMessagesOff: true } : {}
}

export function isDuplicateAppointmentConflict(status: unknown, message: unknown): boolean {
  if (status !== 409) return false
  const text = String(message ?? "").trim()
  if (/double-booking conflict:/i.test(text) || /time slot is no longer available/i.test(text)) return false
  return true
}

export const DUPLICATE_APPOINTMENT_MESSAGE =
  "An appointment for this customer at that time already exists."

export function duplicateAppointmentMessage(status: unknown, message: unknown): string | null {
  if (!isDuplicateAppointmentConflict(status, message)) return null
  const text = String(message ?? "").trim()
  return text || DUPLICATE_APPOINTMENT_MESSAGE
}

