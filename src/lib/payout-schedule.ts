/**
 * SuprahPay payout schedules (Phase 3, 2026-12-01): a super admin sets each
 * dealership to weekly, every two weeks or monthly. Payout days follow Utah
 * time; the server works them out and sends them as YYYY-MM-DD dates.
 */

export type PayoutFrequency = "weekly" | "biweekly" | "monthly"

export interface PayoutScheduleView {
  frequency: PayoutFrequency
  /** 1 Monday … 7 Sunday (weekly and every two weeks). */
  weekday: number
  /** 1–28 (monthly). */
  monthDay: number
  /** "Weekly on Mondays", "Every two weeks on Fridays", "Monthly on the 15th". */
  label: string
  /** The latest payout day on or before today. */
  lastPayoutDay: string
  /** The next payout day after today. */
  nextPayoutDay: string
  payoutDayToday: boolean
}

export const PAYOUT_WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

export const PAYOUT_FREQUENCIES: Array<{ value: PayoutFrequency; label: string }> = [
  { value: "weekly", label: "Weekly" },
  { value: "biweekly", label: "Every two weeks" },
  { value: "monthly", label: "Monthly" },
]

/** 1st, 2nd, 3rd, 4th … 28th. */
export function ordinalDay(n: number): string {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) return `${n}th`
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`
}

/** "Mon, Dec 7" for a payout day (YYYY-MM-DD). */
export function payoutDayLabel(iso: string | null | undefined): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ""
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })
}
