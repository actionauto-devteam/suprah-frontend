/**
 * Appointments page (2026-12-15): whose appointments the page shows. Yours,
 * the whole team's customer appointments, or one team member's. The server
 * decides what each choice may show and who may change an appointment.
 */

export const MY_APPOINTMENTS = "me"
export const ALL_STAFF = "all"
export const STAFF_FILTER_STORAGE_KEY = "crm-appointments-staff-filter"

/** The list comes from the server in parts of this size. */
export const APPOINTMENT_PART = 500
/** Safety stop, far above a busy team's month. */
const MOST_PARTS = 10

export interface AppointmentStaffMember {
  id: string
  name: string
  isMe: boolean
}

export function readAppointmentStaff(body: unknown): AppointmentStaffMember[] {
  const rows = (body as { data?: unknown } | null | undefined)?.data
  if (!Array.isArray(rows)) return []
  return rows
    .filter((row): row is { id: unknown; name: unknown; isMe?: unknown } => Boolean(row?.id && row?.name))
    .map((row) => ({ id: String(row.id), name: String(row.name), isMe: row.isMe === true }))
}

/** The saved choice, once the team is known: someone who left, or yourself, goes back to your own. */
export function checkedStaffChoice(choice: string, staff: AppointmentStaffMember[]): string {
  if (choice === MY_APPOINTMENTS || choice === ALL_STAFF) return choice
  const person = staff.find((member) => member.id === choice)
  return person && !person.isMe ? choice : MY_APPOINTMENTS
}

export function staffChoiceLabel(choice: string, staff: AppointmentStaffMember[]): string {
  if (choice === MY_APPOINTMENTS) return "My appointments"
  if (choice === ALL_STAFF) return "All staff"
  return staff.find((member) => member.id === choice)?.name ?? "Loading…"
}

/** Every typed word has to be somewhere in the name, in any order. */
export function nameMatches(name: string, search: string): boolean {
  const text = name.toLowerCase()
  return search.toLowerCase().split(/\s+/).filter(Boolean).every((word) => text.includes(word))
}

/** "me" is the server's default, so it isn't sent. */
export const staffParams = (choice: string): { staff?: string } => (choice === MY_APPOINTMENTS ? {} : { staff: choice })

const nameOf = (person: unknown): string => {
  const value = person as { fullName?: unknown; name?: unknown } | null | undefined
  return typeof value === "object" && value ? String(value.fullName || value.name || "").trim() : ""
}

/** Who an appointment belongs to, to show when the list has more than one person's. */
export function appointmentPerson(appointment: unknown): string {
  const apt = (appointment || {}) as {
    salesperson?: { name?: unknown } | null
    participants?: unknown
    createdBy?: unknown
    changeHistory?: Array<{ action?: unknown; byName?: unknown; byUserId?: unknown }>
  }
  const salesperson = nameOf(apt.salesperson)
  if (salesperson) return salesperson
  const created = Array.isArray(apt.changeHistory) ? apt.changeHistory.find((entry) => entry?.action === "created") : undefined
  if (created?.byName === "Website booking" && !created.byUserId) return "No salesperson yet"
  const people = (Array.isArray(apt.participants) ? apt.participants : []).map(nameOf).filter(Boolean)
  return people.join(", ") || nameOf(apt.createdBy)
}

/**
 * Reads a list in parts until it's complete, or until `enough` says the rest
 * isn't needed. A team's month can be longer than one part.
 */
export async function readAllParts<T extends { _id?: unknown }>(
  readPart: (part: { skip: number; limit: number }) => Promise<{ items: T[]; total: number }>,
  enough?: (items: T[]) => boolean,
): Promise<{ items: T[]; total: number }> {
  const items: T[] = []
  const seen = new Set<string>()
  let total = 0
  for (let part = 0; part < MOST_PARTS; part += 1) {
    const skip = part * APPOINTMENT_PART
    const answer = await readPart({ skip, limit: APPOINTMENT_PART })
    total = answer.total
    for (const item of answer.items) {
      // One may move between parts while the list is being read; keep it once.
      const id = item?._id == null ? "" : String(item._id)
      if (id && seen.has(id)) continue
      if (id) seen.add(id)
      items.push(item)
    }
    if (!answer.items.length || skip + answer.items.length >= total || enough?.(items)) break
  }
  return { items, total }
}
