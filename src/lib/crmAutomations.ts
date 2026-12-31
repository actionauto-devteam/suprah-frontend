import { apiClient } from "@/lib/api-client"

export type AutomationStatus = "draft" | "test" | "active" | "inactive"
export type AudienceFieldType = "boolean" | "text" | "choice" | "tags"
export type AutomationRepeatMode = "every_time" | "once_per_days"
export type AutomationStepType =
  | "send_review_invitation"
  | "send_message"
  | "send_appointment_confirmation"
  | "send_email"
  | "send_notification"
  | "assign_team_member"
  | "unassign_team_member"
  | "send_ai_follow_up"
  | "create_task"
  | "update_lead_status"
  | "assign_lead_group"
  | "assign_dynamic"
  | "create_deal"
  | "move_deal"
  | "wait"
  | "branch"

export interface AutomationFilter {
  field: string
  operator: string
  value: string | null
}

export interface AudienceField {
  key: string
  label: string
  type: AudienceFieldType
  help?: string
  choices?: Array<{ value: string; label: string }>
}

export interface AutomationTrigger {
  source: string
  event: string | null
  date: string | null
  time: string | null
  filters: AutomationFilter[]
  repeat: { mode: AutomationRepeatMode; days: number | null; per: string[] }
  quietFor?: { amount: number; unit: "hours" | "days" } | null
  sendingHours: "sending_hours" | "any_time"
  stopOnReply: boolean
  cancelFirstOnReply: boolean
  aiContinuesOnReply: boolean
  stopOnFailure: boolean
  includeStaffAdded?: boolean
}

export interface AutomationStep {
  id: string
  type: AutomationStepType
  config: Record<string, unknown>
}

export interface BranchPath {
  id: string
  filters: AutomationFilter[]
  repeat: AutomationTrigger["repeat"]
  steps: AutomationStep[]
}

export interface BranchConfig {
  timing: StepTiming
  paths: BranchPath[]
  else: { doNothing: boolean; steps: AutomationStep[] }
}

export interface AutomationAlerts {
  enabled: boolean
  condition: "min_events" | "percentage_drop"
  minEvents: number
  days: number
  dropPercent: number
  userIds: string[]
  lastAlertAt: string | null
}

export interface Automation {
  id: string
  name: string
  locations: { mode: "all" | "specific"; ids: string[] }
  trigger: AutomationTrigger | null
  steps: AutomationStep[]
  status: AutomationStatus
  statusChangedAt?: string | null
  tags: string[]
  alerts?: AutomationAlerts
  createdBy: { userId: string; name: string }
  updatedBy: { userId: string; name: string }
  createdAt: string
  updatedAt: string
}

export interface AutomationSource {
  key: string
  label: string
  groups: Array<{ label: string; events: Array<{ key: string; label: string; connected?: boolean }> }>
}

export interface AutomationOptions {
  sources: AutomationSource[]
  audienceFields: AudienceField[]
  audienceOperators: Record<AudienceFieldType, Array<{ value: string; label: string }>>
  actions: Array<{ key: AutomationStepType; label: string; group: string; connected?: boolean }>
  engineEnabled: boolean
  variables: Array<{ key: string; label: string }>
  locations: Array<{ id: string; name: string }>
  team: Array<{ id: string; name: string; email?: string; role: string }>
  agentName: string
  canEdit: boolean
  inventoryVariables?: string[]
  priceDropMinimum?: number
  dateRunLimit?: number
  leadGroups?: Array<{ id: string; name: string; members: number }>
  dealStages?: Array<{ value: string; label: string; open: boolean }>
}

export type AutomationDraft = Pick<Automation, "name" | "locations" | "trigger" | "steps">

export const AUTOMATION_STATUS_LABELS: Record<AutomationStatus, string> = {
  draft: "Draft",
  test: "Test mode",
  active: "Active",
  inactive: "Inactive",
}

export const AUTOMATION_STATUS_STYLES: Record<AutomationStatus, string> = {
  draft: "border-zinc-300 bg-zinc-50 text-zinc-600 dark:border-zinc-500/40 dark:bg-zinc-400/10 dark:text-zinc-300",
  test: "border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-400/40 dark:bg-sky-400/10 dark:text-sky-300",
  active: "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-400/10 dark:text-emerald-300",
  inactive: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-300",
}

export const VALUELESS_OPERATORS = new Set(["is_true", "is_false", "present", "not_present"])

export type StepTiming = { when: "on" | "after" | "before"; amount: number | null; unit: "minutes" | "hours" | "days" | null }

export const TIMED_STEP_TYPES = new Set<AutomationStepType>(["send_message", "send_review_invitation", "send_appointment_confirmation", "send_email", "send_ai_follow_up"])
export const ASSIGNABLE_STEP_TYPES = new Set<AutomationStepType>(["send_message", "send_review_invitation", "send_appointment_confirmation", "send_email"])
export const FUTURE_TIME_EVENTS = new Set(["appointment_booked", "appointment_confirmed", "appointment_rescheduled"])
export const AI_AGENT_ASSIGNEE = "ai_agent"
export const INVENTORY_EVENTS = new Set(["vehicle_added", "vehicle_price_dropped"])
export const QUIET_LIMITS: Record<"hours" | "days", number> = { hours: 168, days: 30 }
export const DEFAULT_QUIET_FOR = { amount: 24, unit: "hours" as const }
export const RESTRICTED_LEAD_STATUSES = new Set(["Do Not Contact"])
export const ON_TRIGGER: StepTiming = { when: "on", amount: null, unit: null }

export function triggerHelp(trigger: AutomationTrigger, options: Pick<AutomationOptions, "priceDropMinimum" | "dateRunLimit">): string | null {
  if (trigger.source === "on_a_date") return `Runs once at the date and time you pick, for every lead that matches the audience (up to ${options.dateRunLimit || 500} leads). Add at least one audience filter. Leads marked Do Not Contact are never included.`
  switch (trigger.event) {
    case "lead_went_quiet":
      return "Runs when our last text to an open lead got no reply for the time you pick. It runs once for each quiet spell, and texts sent by an automation do not start a new one."
    case "voicemail_received":
      return "Runs when a caller leaves a voicemail on one of your Suprah numbers."
    case "call_abandoned":
      return "Runs when a caller hangs up before anyone answers. These calls also count as Missed calls, so use this or a Missed call automation, not both."
    case "vehicle_added":
      return "Runs for each open lead from the last 180 days whose vehicle of interest has the same year, make and model as a vehicle added to inventory. Up to 25 leads per vehicle."
    case "vehicle_price_dropped":
      return `Runs for each open lead from the last 180 days who asked about that vehicle when its price goes down by $${(options.priceDropMinimum || 250).toLocaleString("en-US")} or more. Up to 25 leads per price drop.`
    default:
      return null
  }
}
export const MAX_STEPS = 20
export const MAX_TOTAL_STEPS = 60
export const MAX_BRANCH_DEPTH = 3
export const MAX_BRANCH_PATHS = 5

export function allowsBeforeTrigger(trigger: AutomationTrigger | null): boolean {
  return Boolean(trigger && (trigger.source === "on_a_date" || FUTURE_TIME_EVENTS.has(String(trigger.event))))
}

export function stepTiming(config: Record<string, unknown>): StepTiming {
  const timing = config.timing as StepTiming | undefined
  return timing && timing.when ? timing : ON_TRIGGER
}

export function timingLabel(timing: StepTiming): string {
  if (timing.when === "on" || !timing.amount || !timing.unit) return "Immediately after the trigger"
  const unit = timing.amount === 1 ? timing.unit.slice(0, -1) : timing.unit
  return `${timing.amount} ${unit} ${timing.when === "before" ? "before" : "after"} the trigger`
}

export function filterComplete(filter: AutomationFilter): boolean {
  if (!filter.field || !filter.operator) return false
  return VALUELESS_OPERATORS.has(filter.operator) || Boolean(filter.value?.trim())
}

export function describeFilter(filter: AutomationFilter, options: Pick<AutomationOptions, "audienceFields" | "audienceOperators">): string {
  const field = options.audienceFields.find((item) => item.key === filter.field)
  if (!field) return "Unknown filter"
  const operator = options.audienceOperators[field.type]?.find((item) => item.value === filter.operator)?.label || filter.operator
  if (VALUELESS_OPERATORS.has(filter.operator)) return `${field.label} ${operator}`
  const value = field.choices?.find((choice) => choice.value === filter.value)?.label || filter.value || ""
  return `${field.label} ${operator} ${value}`
}

export function audienceSummary(filters: AutomationFilter[], options: Pick<AutomationOptions, "audienceFields" | "audienceOperators">): string {
  if (!filters.length) return "All contacts"
  if (filters.length === 1) return describeFilter(filters[0], options)
  return `${filters.length} filters`
}

export const STEP_HELP: Record<AutomationStepType, string> = {
  send_review_invitation: "Text the customer a link to rate their visit.",
  send_message: "Text the customer. \"Reply STOP to opt out.\" is added at the end if it is missing.",
  send_appointment_confirmation: "Text the customer their next appointment and ask them to confirm.",
  send_email: "Email the customer.",
  send_notification: "Notify people on your team in Suprah.",
  assign_team_member: "Give the lead to a team member.",
  unassign_team_member: "Take the lead off the team member it is assigned to.",
  send_ai_follow_up: "The AI agent writes and sends a follow-up text.",
  create_task: "Add a task for your team on this lead.",
  update_lead_status: "Change the lead's status.",
  assign_lead_group: "Give the lead to the next person in a Lead Group and notify the group.",
  assign_dynamic: "Give the lead to the team member who handled the trigger.",
  create_deal: "Start a deal on the Deal Board for this lead.",
  move_deal: "Move this lead's open deal to another stage.",
  wait: "Pause before the next step.",
  branch: "Only the first condition that matches will be executed.",
}

export const NEW_TRIGGER_DEFAULTS: Omit<AutomationTrigger, "source" | "event"> = {
  date: null,
  time: null,
  filters: [],
  repeat: { mode: "once_per_days", days: 365, per: ["customer_phone"] },
  sendingHours: "sending_hours",
  stopOnReply: true,
  cancelFirstOnReply: true,
  aiContinuesOnReply: false,
  stopOnFailure: false,
}

export function repeatLabel(repeat: AutomationTrigger["repeat"]): string {
  if (repeat.mode === "every_time") return "Every time"
  return `Once per ${repeat.days || 365} day${repeat.days === 1 ? "" : "s"}`
}

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `step-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function newBranchPath(): BranchPath {
  return { id: newId(), filters: [], repeat: { ...NEW_TRIGGER_DEFAULTS.repeat }, steps: [] }
}

export function branchConfig(config: Record<string, unknown>): BranchConfig {
  const paths = Array.isArray(config.paths) ? (config.paths as BranchPath[]) : []
  const other = (config.else || {}) as Partial<BranchConfig["else"]>
  return {
    timing: stepTiming(config),
    paths: paths.map((path) => ({ ...path, filters: path.filters || [], repeat: path.repeat || { ...NEW_TRIGGER_DEFAULTS.repeat }, steps: path.steps || [] })),
    else: { doNothing: Boolean(other.doNothing), steps: Array.isArray(other.steps) ? other.steps : [] },
  }
}

export function countSteps(steps: AutomationStep[]): number {
  return steps.reduce((total, step) => {
    if (step.type !== "branch") return total + 1
    const branch = branchConfig(step.config)
    return total + 1 + branch.paths.reduce((sum, path) => sum + countSteps(path.steps), 0) + countSteps(branch.else.steps)
  }, 0)
}

export function newStep(type: AutomationStepType): AutomationStep {
  const step = baseStep(type)
  if (TIMED_STEP_TYPES.has(type) || type === "branch") step.config.timing = ON_TRIGGER
  if (ASSIGNABLE_STEP_TYPES.has(type)) step.config.assignTo = null
  return step
}

function baseStep(type: AutomationStepType): AutomationStep {
  const id = newId()
  const config: Record<AutomationStepType, Record<string, unknown>> = {
    send_review_invitation: {},
    send_message: { body: "" },
    send_appointment_confirmation: {},
    send_email: { subject: "", body: "" },
    send_notification: { recipients: "admins", userIds: [], message: "" },
    assign_team_member: { userId: "" },
    unassign_team_member: {},
    send_ai_follow_up: { instructions: "" },
    create_task: { recipients: "assigned", userIds: [], task: "" },
    update_lead_status: { status: "" },
    assign_lead_group: { groupId: "" },
    assign_dynamic: {},
    create_deal: { stage: "new" },
    move_deal: { stage: "" },
    wait: { amount: 1, unit: "days" },
    branch: { paths: [newBranchPath()], else: { doNothing: false, steps: [] } },
  }
  return { id, type, config: config[type] }
}

export function eventLabel(sources: AutomationSource[], trigger: AutomationTrigger | null): { title: string; source: string } | null {
  if (!trigger) return null
  const source = sources.find((item) => item.key === trigger.source)
  if (!source) return null
  if (!source.groups.length) return { title: "On a date", source: source.label }
  const event = source.groups.flatMap((group) => group.events).find((item) => item.key === trigger.event)
  return event ? { title: event.label, source: source.label } : null
}

export function formatAutomationDate(value: string | null | undefined): string {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Denver" })
}

export function automationError(err: unknown, fallback: string): string {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback
}

export async function automationRequest<T>(
  getToken: () => Promise<string | null>,
  method: "get" | "post" | "patch" | "delete",
  path: string,
  body?: unknown,
): Promise<T> {
  const token = await getToken()
  if (!token) throw new Error("Please sign in again")
  const headers = { Authorization: `Bearer ${token}` }
  const url = `/api/crm/automations${path}`
  const res = method === "get" || method === "delete"
    ? await apiClient[method](url, { headers })
    : await apiClient[method](url, body ?? {}, { headers })
  return (res.data?.data || res.data) as T
}

export type AutomationRunStatus = "filtered" | "waiting" | "running" | "completed" | "stopped" | "failed"

export type MonitorStatus = "message_sent" | "processed" | "scheduled" | "filtered" | "failed"
export type MonitorRange = "today" | "last_7_days" | "last_30_days" | "month_to_date" | "last_month"
export type MonitorGroup = "day" | "week" | "month"
export type MonitorMode = "live" | "test" | "podium"
export type LogStatus = "sent" | "test" | "skipped" | "failed" | "done"

export const PODIUM_REQUIRED_COLUMNS = ["Automation Type", "Created At", "Status"]
export const PODIUM_KEY_COLUMNS = ["Automation Type", "Data Feed Name", "Automation Display Name", "Created At", "Customer Phone Number", "Customer Email", "Customer Name", "Location Name"]
export const PODIUM_BATCH_SIZE = 500
export const PODIUM_MAX_ROWS = 20000

export interface PodiumImportResult {
  added: number
  updated: number
  unchanged: number
  skipped: number
  tooOld: number
}

export interface AutomationRunRow {
  id: string
  automationId: string
  automationName: string
  mode: MonitorMode
  event: string
  status: AutomationRunStatus
  display: MonitorStatus
  step: string
  channel: string
  reason: string | null
  retryable?: boolean
  contact: { leadId: string | null; name: string; firstName: string; phone: string; email: string }
  triggerAt: string
  nextRunAt: string | null
  createdAt: string
  log: Array<{ type: string; status: LogStatus; detail: string; at: string }>
}

export interface MonitorRangeInfo {
  key: MonitorRange
  from: string
  to: string
}

export interface AutomationActivityPage {
  mode: MonitorMode
  engineEnabled: boolean
  range: MonitorRangeInfo
  page: number
  pages: number
  total: number
  items: AutomationRunRow[]
}

export interface AutomationActivitySummary {
  mode: MonitorMode
  engineEnabled: boolean
  range: MonitorRangeInfo
  group: MonitorGroup
  buckets: Array<{ from: string; to: string; counts: Record<MonitorStatus, number>; total: number }>
  counts: Record<MonitorStatus, number>
  total: number
  dayToDate: number
  monthToDate: number
}

export interface AutomationLogRow {
  id: string
  runId: string
  automationId: string
  automationName: string
  contact: AutomationRunRow["contact"]
  type: string
  step: string
  status: LogStatus
  channel: string
  detail: string
  at: string
}

export interface AutomationLogPage {
  mode: MonitorMode
  range: MonitorRangeInfo
  page: number
  pages: number
  total: number
  items: AutomationLogRow[]
}

export interface AutomationExportCount {
  view: "events" | "logs"
  mode: MonitorMode
  range: { from: string; to: string }
  total: number
  limit: number
  rows: number
}

export interface ReengagementSummary {
  range: { from: string; to: string }
  enabled: boolean
  windowDays: number
  days: Array<{ day: string; sent: number; engaged: number; booked: number }>
  totals: { sent: number; engaged: number; booked: number }
}

export const MONITOR_STATUS_ORDER: MonitorStatus[] = ["message_sent", "processed", "scheduled", "filtered", "failed"]

export const MONITOR_STATUS_LABELS: Record<MonitorStatus, string> = {
  message_sent: "Message Sent",
  processed: "Processed",
  scheduled: "Scheduled",
  filtered: "Filtered",
  failed: "Failed",
}

export const MONITOR_STATUS_HELP: Record<MonitorStatus, string> = {
  message_sent: "The automation ran and sent at least one text or email (in Test Mode: would have sent).",
  processed: "The automation ran but sent no text or email. For example it only notified the team, or the contact replied before the first message.",
  scheduled: "The automation started and is waiting for its next step.",
  filtered: "The event did not match the locations, audience or repeat rule, so nothing ran. The reason column says why.",
  failed: "A step could not be done, for example a text could not be sent.",
}

export const MONITOR_STATUS_STYLES: Record<MonitorStatus, string> = {
  message_sent: "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-400/10 dark:text-emerald-300",
  processed: "border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-400/40 dark:bg-sky-400/10 dark:text-sky-300",
  scheduled: "border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-400/40 dark:bg-violet-400/10 dark:text-violet-300",
  filtered: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-300",
  failed: "border-red-300 bg-red-50 text-red-700 dark:border-red-400/40 dark:bg-red-400/10 dark:text-red-300",
}

export const LOG_STATUS_STYLES: Record<LogStatus, string> = {
  sent: MONITOR_STATUS_STYLES.message_sent,
  test: MONITOR_STATUS_STYLES.processed,
  skipped: "border-zinc-300 bg-zinc-50 text-zinc-600 dark:border-zinc-500/40 dark:bg-zinc-400/10 dark:text-zinc-300",
  failed: MONITOR_STATUS_STYLES.failed,
  done: "border-zinc-300 bg-zinc-50 text-zinc-600 dark:border-zinc-500/40 dark:bg-zinc-400/10 dark:text-zinc-300",
}

export const MONITOR_RANGE_LABELS: Record<MonitorRange, string> = {
  today: "Today",
  last_7_days: "Last 7 days",
  last_30_days: "Last 30 days",
  month_to_date: "Month to Date",
  last_month: "Last month",
}

export const MONITOR_GROUP_LABELS: Record<MonitorGroup, string> = {
  day: "By Day",
  week: "By Week",
  month: "By Month",
}

export function calendarDate(day: string, options: Intl.DateTimeFormatOptions): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", ...options })
}

export function automationToday(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Denver" })
}

export async function automationDownload(getToken: () => Promise<string | null>, path: string): Promise<{ blob: Blob; filename: string }> {
  const token = await getToken()
  if (!token) throw new Error("Please sign in again")
  const res = await apiClient.get(`/api/crm/automations${path}`, { headers: { Authorization: `Bearer ${token}` }, responseType: "blob" })
  const disposition = String(res.headers?.["content-disposition"] || "")
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] || "automation-activity.csv"
  return { blob: res.data as Blob, filename }
}

export const LOG_STATUS_LABELS: Record<LogStatus, string> = {
  sent: "Sent",
  test: "Test only",
  skipped: "Skipped",
  failed: "Failed",
  done: "Done",
}

export const ENGINE_OFF_NOTE = "Automations are turned off on this server. You can turn them on here, but nothing runs until the server setting is switched on."

export interface DataSync {
  id: string
  type: "appointment"
  name: string
  status: "active" | "inactive"
  locations: { mode: "all" | "specific"; ids: string[] }
  setupComplete: boolean
  updatedAt: string
}

export const DATA_SYNC_TYPE_LABELS: Record<DataSync["type"], string> = {
  appointment: "Appointment sync",
}
