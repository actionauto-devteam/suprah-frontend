import { MDT_TZ, fmtTimeMDT, fmtWeekdayDateMDT, mdtDateKey, mdtWallTimeToUtc } from "@/lib/timezone"

export const CAMPAIGN_BATCH_SIZE = 500
export const MAX_CAMPAIGN_RECIPIENTS = 5000
export const DEFAULT_SENDS_PER_MINUTE = 20
const SENDING_START_HOUR = 9
const SENDING_END_HOUR = 20

const denverHourFormatter = new Intl.DateTimeFormat("en-US", { timeZone: MDT_TZ, hour: "2-digit", hourCycle: "h23" })

export interface AudienceCount {
  count: number
  recipients: number
  sendsPerMinute: number
}

export interface BatchPlanOptions {
  sendsPerMinute?: number
  repeated?: number
  contact?: "phone" | "email"
}

export interface BatchConfirmOptions {
  sendsPerMinute?: number
  skipped?: string
}

const REPEATED_LABEL = {
  phone: ["repeated phone number", "repeated phone numbers"],
  email: ["repeated email address", "repeated email addresses"],
} as const

export interface CampaignBatchState {
  status: string
  totalRecipients: number
  sentCount: number
  failedCount: number
  skippedCount: number
  uncertainCount?: number
  batchCount?: number
  currentBatch?: number
  nextBatchAt?: string | null
}

const formatCount = (value: number) => value.toLocaleString("en-US")
const leadsLabel = (value: number) => `${formatCount(value)} lead${value === 1 ? "" : "s"}`

export function batchCountFor(count: number): number {
  return Math.max(1, Math.ceil(Math.max(0, count) / CAMPAIGN_BATCH_SIZE))
}

export function isOverCampaignMax(count: number | null | undefined): boolean {
  return typeof count === "number" && count > MAX_CAMPAIGN_RECIPIENTS
}

export function readAudienceCount(data: unknown): AudienceCount | null {
  const value = data as { count?: unknown; recipients?: unknown; sendsPerMinute?: unknown } | null | undefined
  if (!value || typeof value.count !== "number") return null
  const recipients = typeof value.recipients === "number" ? Math.min(Math.max(0, value.recipients), value.count) : value.count
  const sendsPerMinute = typeof value.sendsPerMinute === "number" && value.sendsPerMinute > 0 ? value.sendsPerMinute : DEFAULT_SENDS_PER_MINUTE
  return { count: value.count, recipients, sendsPerMinute }
}

function denverDay(date: Date): [number, number, number] {
  const [year, month, day] = mdtDateKey(date).split("-").map(Number)
  return [year, month, day]
}

const nextMinute = (date: Date) => Math.ceil(date.getTime() / 60_000) * 60_000

export function firstSendTime(startAt: Date): Date {
  const firstRun = new Date(nextMinute(startAt))
  const hour = Number(denverHourFormatter.format(firstRun))
  if (hour >= SENDING_START_HOUR && hour < SENDING_END_HOUR) return startAt
  const [year, month, day] = denverDay(firstRun)
  return mdtWallTimeToUtc(year, month, day + (hour >= SENDING_END_HOUR ? 1 : 0), SENDING_START_HOUR)
}

export function lastBatchDate(count: number, startAt: Date, sendsPerMinute: number = DEFAULT_SENDS_PER_MINUTE): Date {
  const first = firstSendTime(startAt)
  const [year, month, day] = denverDay(first)
  const firstBatchMinutes = Math.max(1, Math.ceil(Math.min(Math.max(0, count), CAMPAIGN_BATCH_SIZE) / Math.max(1, sendsPerMinute)))
  const firstDayEnd = mdtWallTimeToUtc(year, month, day, SENDING_END_HOUR)
  const firstBatchSpills = nextMinute(first) + (firstBatchMinutes - 1) * 60_000 >= firstDayEnd.getTime()
  return mdtWallTimeToUtc(year, month, day + (firstBatchSpills ? 1 : 0) + batchCountFor(count) - 1, 12)
}

export function repeatedNote(repeated: number | undefined, contact: "phone" | "email" = "phone"): string {
  const value = Math.max(0, Math.floor(repeated ?? 0))
  return value > 0 ? `${formatCount(value)} ${REPEATED_LABEL[contact][value === 1 ? 0 : 1]}` : ""
}

export function batchPlanText(count: number, startAt: Date, options: BatchPlanOptions = {}): string {
  const batches = batchCountFor(count)
  if (batches <= 1) return ""
  const skipped = repeatedNote(options.repeated, options.contact)
  const who = skipped ? `${leadsLabel(count)} after skipping ${skipped}` : leadsLabel(count)
  return `${who}: ${batches} batches of up to ${CAMPAIGN_BATCH_SIZE}, one a day. Last batch goes out ${fmtWeekdayDateMDT(lastBatchDate(count, startAt, options.sendsPerMinute))}.`
}

export function overMaxText(count: number): string {
  return `This audience has ${leadsLabel(count)}. One campaign can reach up to ${formatCount(MAX_CAMPAIGN_RECIPIENTS)} leads (${MAX_CAMPAIGN_RECIPIENTS / CAMPAIGN_BATCH_SIZE} batches of ${CAMPAIGN_BATCH_SIZE}, one a day). Narrow your status filter before sending.`
}

export function batchConfirmText(
  count: number,
  startAt: Date,
  scheduled: boolean,
  verb: string,
  options: BatchConfirmOptions = {},
): string {
  const batches = batchCountFor(count)
  const first = firstSendTime(startAt)
  const waits = first.getTime() !== startAt.getTime()
  const who = options.skipped ? `${leadsLabel(count)} (${options.skipped} skipped)` : leadsLabel(count)
  const start = scheduled || waits ? `starting ${fmtWeekdayDateMDT(first)} at ${fmtTimeMDT(first)} Mountain Time` : "starting now"
  const hours = waits ? " (campaigns only go out 9 AM to 8 PM)" : ""
  return `This will ${verb} ${who} in ${batches} batches of up to ${CAMPAIGN_BATCH_SIZE}, one a day, ${start}${hours}. Last batch goes out ${fmtWeekdayDateMDT(lastBatchDate(count, startAt, options.sendsPerMinute))}. You can cancel anytime to stop the batches that haven't gone out yet.`
}

export function isBatchedCampaign(campaign: Pick<CampaignBatchState, "batchCount">): boolean {
  return (campaign.batchCount ?? 1) > 1
}

export function campaignBatchLine(campaign: CampaignBatchState, now: Date = new Date()): string {
  const batches = campaign.batchCount ?? 1
  if (batches <= 1) return ""
  const current = Math.min(Math.max(campaign.currentBatch ?? 1, 1), batches)
  if (campaign.status === "completed") return `Sent in ${batches} batches.`
  if (campaign.status === "cancelled") {
    const handled = campaign.sentCount + campaign.failedCount + campaign.skippedCount + (campaign.uncertainCount ?? 0)
    const missed = Math.max(0, campaign.totalRecipients - handled)
    return missed > 0 ? `Cancelled. ${leadsLabel(missed)} did not get it.` : "Cancelled."
  }
  if (campaign.status === "sending") {
    const next = campaign.nextBatchAt ? new Date(campaign.nextBatchAt) : null
    if (next && !Number.isNaN(next.getTime())) {
      if (next.getTime() > now.getTime()) {
        return `Batch ${current} of ${batches} sent. Next batch: ${fmtWeekdayDateMDT(next)} at ${fmtTimeMDT(next)} (Mountain Time).`
      }
      return `Sending batch ${Math.min(current + 1, batches)} of ${batches}.`
    }
    return `Sending batch ${current} of ${batches}.`
  }
  return `${batches} batches of up to ${CAMPAIGN_BATCH_SIZE}, one a day.`
}
