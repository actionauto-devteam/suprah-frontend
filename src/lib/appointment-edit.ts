/**
 * Saving an edited appointment (2026-12-22). Only what this person changed is
 * sent, so an older window never undoes a teammate's change, and a cleared
 * field is saved as cleared. When two people changed the same detail, the
 * server says who was first and this window asks which one to keep.
 */

export interface AppointmentDetails {
  title: string
  description: string
  startTime: string
  endTime: string
  type: string
  customTypeDetails: string
  meetingLink: string
  notes: string
  status: string
  outcomeNotes: string
}

const TEXT_FIELDS = ["title", "description", "type", "meetingLink", "notes", "status", "outcomeNotes"] as const

/** The form keeps hours and minutes, so seconds never count as a change. */
const sameMinute = (a: string, b: string): boolean =>
  Math.floor(new Date(a).getTime() / 60_000) === Math.floor(new Date(b).getTime() / 60_000)

export function changedDetails(saved: AppointmentDetails, edited: AppointmentDetails): Partial<AppointmentDetails> {
  const changed: Partial<AppointmentDetails> = {}
  for (const field of TEXT_FIELDS) if (saved[field] !== edited[field]) changed[field] = edited[field]
  if (edited.type === "other" && saved.customTypeDetails !== edited.customTypeDetails) changed.customTypeDetails = edited.customTypeDetails
  // The start and end always travel together.
  if (!sameMinute(saved.startTime, edited.startTime) || !sameMinute(saved.endTime, edited.endTime)) {
    changed.startTime = edited.startTime
    changed.endTime = edited.endTime
  }
  return changed
}

/** The newest change this window knows about; undefined when the history didn't come with the appointment. */
export function lastSeenChange(history: unknown): string | undefined {
  if (!Array.isArray(history)) return undefined
  return String((history[history.length - 1] as { _id?: unknown } | undefined)?._id ?? "")
}

export interface EditClash {
  field: string
  by: string
  /** What it is now; empty when it was cleared. */
  now: string
  /** false: this edit is about something else, but someone cancelled the appointment meanwhile. */
  same: boolean
  /** Saving again with this one means the teammate's change was seen. */
  historyId: string
}

export function readEditClashes(error: unknown): EditClash[] {
  const rows = (error as { response?: { data?: { errors?: unknown } } } | null | undefined)?.response?.data?.errors
  if (!Array.isArray(rows)) return []
  return rows.filter((row) => row?.code === "APPOINTMENT_CHANGED" && row.field).map((row) => ({
    field: String(row.field),
    by: String(row.by || "Someone"),
    now: row.now === "none" ? "" : String(row.now ?? ""),
    same: row.same !== false,
    historyId: String(row.historyId ?? ""),
  }))
}

/** Said when the appointment was deleted while this person was editing it. */
export const deletedText = (error: unknown): string | null =>
  (error as { response?: { status?: number } } | null | undefined)?.response?.status === 404
    ? "Someone deleted this appointment, so your change can't be saved."
    : null

const DETAIL_NAMES: Record<string, string> = {
  title: "the title",
  type: "the type",
  startTime: "the start",
  endTime: "the end",
  salesperson: "the salesperson",
  status: "the status",
  customerMessages: "the messages to the customer",
  location: "the location",
  cars: "the vehicle",
  carPlaces: "the vehicle's location",
  description: "the description",
  notes: "the notes",
  outcomeNotes: "the outcome notes",
  meetingLink: "the meeting link",
}

export function clashLine({ field, by, now, same }: EditClash): string {
  if (!same) return `${by} cancelled this appointment.`
  const name = DETAIL_NAMES[field] ?? "this appointment"
  return now ? `${by} changed ${name} to ${now}.` : `${by} cleared ${name}.`
}

/** The form fields behind each detail in the change history. Location, vehicles and messages are kept apart from the form. */
const FORM_FIELDS: Record<string, string[]> = {
  type: ["type", "customTypeDetails"],
  startTime: ["startDate", "startTime", "endDate", "endTime"],
  endTime: ["endDate", "endTime"],
  salesperson: ["salespersonId"],
}

/** My list on top of the latest one: what others added stays, what they removed stays removed. */
export function mergedList(latest: string[], mine: string[], seen: string[]): string[] {
  const kept = mine.filter((item) => latest.includes(item) || !seen.includes(item))
  return [...new Set([...kept, ...latest.filter((item) => !seen.includes(item))])]
}

const LISTS = ["participants", "guestEmails"]
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/**
 * The form after taking a teammate's changes: the latest appointment, plus
 * what this person changed in other details. `changed` is false when nothing
 * of theirs is left to save.
 */
export function keptEdits<T extends Record<string, unknown>>(
  { before, mine, latest, clashes }: { before: T; mine: T; latest: T; clashes: EditClash[] },
): { form: T; changed: boolean } {
  const taken = new Set(clashes.filter((clash) => clash.same).flatMap(({ field }) => FORM_FIELDS[field] ?? [field]))
  const form = { ...latest } as Record<string, unknown>
  for (const field of Object.keys(mine)) {
    if (taken.has(field) || same(before[field], mine[field])) continue
    form[field] = LISTS.includes(field)
      ? mergedList(latest[field] as string[], mine[field] as string[], before[field] as string[])
      : mine[field]
  }
  return { form: form as T, changed: !same(form, latest) }
}
