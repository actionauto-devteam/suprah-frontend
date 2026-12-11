/**
 * Appointments page (2026-12-12): the Follow up list, and the date ranges the
 * page asks the server for.
 *
 * Follow up = customer appointments that ended in the last 30 days but were
 * never marked Completed or No-show, so staff can close them and follow up.
 */

export const FOLLOW_UP_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000
const OPEN_STATUSES = new Set(["scheduled", "confirmed"])

export type AppointmentLike = {
  _id?: unknown
  status?: unknown
  entryType?: unknown
  startTime?: unknown
  endTime?: unknown
}

/** An appointment as the server sends it; fields are checked where they are used. */
export type AppointmentRecord = AppointmentLike & { [key: string]: unknown }

const timeOf = (value: unknown) => (value == null || value === "" ? Number.NaN : Date.parse(String(value)))

/** When the appointment ended: its end time, or its start time when the end is missing. */
export function endedAtMs(appointment: AppointmentLike): number {
  const end = timeOf(appointment.endTime)
  return Number.isFinite(end) ? end : timeOf(appointment.startTime)
}

export function needsFollowUp(appointment: AppointmentLike | null | undefined, now: number): boolean {
  if (!appointment) return false
  // Older records without an entry type are appointments (the server default).
  if ((appointment.entryType ?? "appointment") !== "appointment") return false
  if (!OPEN_STATUSES.has(String(appointment.status))) return false
  const ended = endedAtMs(appointment)
  return Number.isFinite(ended) && ended <= now && ended >= now - FOLLOW_UP_DAYS * DAY_MS
}

/** One copy of each appointment; a later list replaces an earlier copy. */
export function mergeAppointments<T extends AppointmentLike>(...lists: T[][]): T[] {
  const byId = new Map<string, T>()
  const loose: T[] = []
  for (const list of lists) {
    for (const item of list) {
      const id = item?._id == null ? "" : String(item._id)
      if (id) byId.set(id, item)
      else if (item) loose.push(item)
    }
  }
  return [...byId.values(), ...loose]
}

/** Ended appointments still waiting to be marked, most recently ended first. */
export function followUpAppointments<T extends AppointmentLike>(appointments: T[], now: number): T[] {
  return mergeAppointments(appointments)
    .filter((appointment) => needsFollowUp(appointment, now))
    .sort((a, b) => endedAtMs(b) - endedAtMs(a))
}

/** The server's list answer: `{ data: [...], total }`, or a bare list. */
export function readAppointmentList<T = AppointmentRecord>(body: unknown): { items: T[]; total: number } {
  const value = body as { data?: unknown; total?: unknown } | null | undefined
  const data = value?.data ?? value
  const items = Array.isArray(data)
    ? data
    : Array.isArray((data as { appointments?: unknown } | null)?.appointments)
      ? (data as { appointments: T[] }).appointments
      : []
  const total = typeof value?.total === "number" && Number.isFinite(value.total) ? value.total : items.length
  return { items: items as T[], total }
}

const ymd = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`

/**
 * The first and last day the month grid shows for this date's month (weeks
 * start on Sunday, like the calendar). The week and day being viewed are
 * always inside it.
 */
export function calendarGridDays(viewDate: Date): { first: string; last: string } {
  const first = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1)
  first.setDate(first.getDate() - first.getDay())
  const last = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 0)
  last.setDate(last.getDate() + (6 - last.getDay()))
  return { first: ymd(first), last: ymd(last) }
}
