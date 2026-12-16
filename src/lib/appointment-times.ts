/**
 * Appointments only ask for a start (2026-12-15). A new one lasts one hour; an
 * existing one keeps its length when its start changes (online bookings can be
 * 15, 30, 45 or 60 minutes). Events, tasks and reminders still have an end.
 */

export const APPOINTMENT_MINUTES = 60

type WithTimes = { startTime?: unknown; endTime?: unknown; entryType?: unknown }

const timeOf = (value: unknown) => (value == null ? Number.NaN : new Date(value as string | Date).getTime())

/** Records without an entry type are appointments (the server default). */
export const isStartOnly = (entry: WithTimes | null | undefined): boolean => (entry?.entryType ?? "appointment") === "appointment"

/** When an appointment that starts here ends, in the server's format. */
export function appointmentEnd(start: Date | string, existing?: WithTimes | null): string {
  const length = timeOf(existing?.endTime) - timeOf(existing?.startTime)
  return new Date(timeOf(start) + (length > 0 ? length : APPOINTMENT_MINUTES * 60_000)).toISOString()
}

const CONFLICT = /^\s*double-booking conflict:\s*/i

/** The server's answer when this salesperson already has an appointment then. */
export const isDoubleBooking = (message: string | null | undefined): boolean => CONFLICT.test(message ?? "")

export const doubleBookingText = (message: string | null | undefined): string => (message ?? "").replace(CONFLICT, "")
