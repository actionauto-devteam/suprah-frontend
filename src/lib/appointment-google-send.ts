/**
 * Appointments page → "Send my appointments to Google Calendar" (2026-12-28):
 * reads the server's answer and says what happened in plain words.
 */

export interface SendToGoogleResult {
  /** Added to Google Calendar on this press. */
  sent: number
  /** Google didn't take these this time. */
  failed: number
  /** Still to send after this press, the ones that failed included. */
  left: number
  /** Booked or changed in the last 2 minutes. */
  waiting: number
}

export type SendResultTone = "done" | "problem" | "info"

const count = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0

export function readSendResult(body: unknown): SendToGoogleResult {
  const data = (body as { data?: unknown } | null)?.data ?? body
  const row = (data && typeof data === "object" ? data : {}) as Record<string, unknown>
  return { sent: count(row.sent), failed: count(row.failed), left: count(row.left), waiting: count(row.waiting) }
}

const appointments = (n: number) => `${n} appointment${n === 1 ? "" : "s"}`

export function sendResultText({ sent, failed, left, waiting }: SendToGoogleResult): string {
  const more = Math.max(0, left - failed)
  const parts: string[] = []
  if (sent) parts.push(`Sent ${appointments(sent)} to your Google Calendar.`)
  if (failed) {
    parts.push(sent
      ? `${appointments(failed)} couldn't be sent this time.`
      : `Google Calendar didn't take ${failed === 1 ? "your appointment" : "your appointments"} this time.`)
    parts.push("Try again in a few minutes. If it keeps happening, disconnect Google Calendar and connect it again.")
  }
  if (more) parts.push(`${more} more ${more === 1 ? "appointment" : "appointments"} to send: press the button again.`)
  if (waiting) parts.push(`${appointments(waiting)} ${waiting === 1 ? "was" : "were"} booked or changed just now: send again in 2 minutes.`)
  return parts.length ? parts.join(" ") : "Nothing to send. Your appointments from the last 3 months on are already on your Google Calendar."
}

/** Said on the page when Google Calendar is disconnected, so the button follows at once (2026-12-29). */
export const GOOGLE_CALENDAR_CHANGED = "suprah:google-calendar-changed"

export function announceGoogleCalendarChange(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(GOOGLE_CALENDAR_CHANGED))
}

export function sendResultTone({ sent, failed }: SendToGoogleResult): SendResultTone {
  if (failed) return "problem"
  return sent ? "done" : "info"
}
