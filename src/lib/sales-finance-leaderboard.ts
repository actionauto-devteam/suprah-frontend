export type LeaderboardLane = "sales" | "online" | "finance"
export type PreferredLane = "auto" | "sales" | "online" | "finance"
export type LeaderboardPeriodKey =
  | "pay_period"
  | "last_pay_period"
  | "today"
  | "week_to_date"
  | "month_to_date"
  | "last_month"
export type TrackingStatus = "live" | "manual" | "paused" | "unavailable" | "pending"

export type SalesScoringWeights = {
  inStoreRetailSale: number
  onlineApptSet: number
  onlineApptSold: number
  speedToLeadUnder10Min: number
  apptShow: number
  doubleConfirmAppt: number
  agedUnit60To89: number
  agedUnit90Plus: number
  review5Star: number
  review5StarNamedBonus: number
  review4Star: number
  dailyHustleCap: number
  hustleCall: number
  hustleText: number
  hustleConversion: number
  carUnwind: number
  negativeReview1Star: number
  negativeReview2Star: number
  negativeReviewNamedExtra: number
  unworkedLeadPenalty: number
}

export type FinanceScoringWeights = {
  retailDealClosed: number
  financedThroughUs: number
  cashDeal: number
  cashPlusBackendBonus: number
  outOfStateFinancedBonus: number
  backendNetPer1000: number
  avgBackendPer100Pvr: number
  dealDeskCloseRatePerPct: number
  dealDeskCloseRateCap: number
  fastDeskTurnaround: number
  hireAndRetain60Days: number
  frontEndDiscount: number
  weOweWritten: number
  carUnwind: number
  negativeReview1Star: number
  negativeReview2Star: number
  negativeReviewNamedExtra: number
}

export type ScoringWeights = {
  sales: SalesScoringWeights
  finance: FinanceScoringWeights
  dealDeskPenaltiesPaused: boolean
}

export type LeaderboardStoreShare = {
  code: string
  label: string
  units: number
  revenue: number | null
}

export type LeaderboardBreakdownItem = {
  key: string
  label: string
  count: number
  points: number
  detail?: string
  status?: TrackingStatus
  trackingStatus?: TrackingStatus
}

export type RuleMetaItem = {
  key: string
  lane: LeaderboardLane | "shared"
  label: string
  weight: number | boolean
  trackingStatus: TrackingStatus
  detail?: string
}

export type LeaderboardRepRow = {
  personKey: string
  name: string
  avatarUrl: string
  roleLabel: string
  department: string
  title?: string
  isSalesRep?: boolean | null
  isFinanceRep?: boolean | null
  isOnlineRep?: boolean | null
  stores: LeaderboardStoreShare[]
  primaryMetric: number
  units: number
  rawDeals: number
  revenue: number | null
  backendTotal: number | null
  avgBackendPerDeal: number | null
  backEndGross?: number | null
  pvr?: number | null
  dcAftermarketRetail?: number | null
  salesRank: number | null
  performanceRank: number | null
  score: number
  isLagging: boolean
  breakdown: LeaderboardBreakdownItem[]
}

export type LeaderboardStoreTotal = {
  code: string
  label: string
  units: number
  dealCount: number
  revenue: number | null
  backendTotal: number | null
  avgBackendPerDeal: number | null
}

export type BiggestClimber = {
  personKey: string
  name: string
  avatarUrl: string
  places: number | null
  rankDelta: number | null
  previousRank: number | null
  currentRank: number | null
  scoreDelta: number | null
}

export type PerformanceLeaderboard = {
  lane: LeaderboardLane
  period: {
    key: string
    label: string
    from: string
    to: string
    timezone: string
  }
  storeFilter: string
  stores: LeaderboardStoreTotal[]
  totals: {
    units: number
    revenue: number | null
    backendTotal: number | null
    avgBackendPerDeal: number | null
    missingBackendCount?: number | null
    contractedDeals?: number | null
    activeRepCount: number
    dealDeskLinkedCount: number
    dataNotes: string[]
  }
  weights: ScoringWeights
  canViewBottom: boolean
  canEditWeights: boolean
  salesTop: LeaderboardRepRow[]
  salesBottom: LeaderboardRepRow[]
  performanceTop: LeaderboardRepRow[]
  performanceBottom: LeaderboardRepRow[]
  rows: LeaderboardRepRow[]
  self: LeaderboardRepRow | null
  biggestClimber: BiggestClimber | null
  dealDeskPenaltiesPaused: boolean
  standingsNote: string
  ruleMeta: RuleMetaItem[]
  defaultLane?: LeaderboardLane
  preferredLane?: PreferredLane
}

export const PERFORMANCE_PATH = "/api/analytics/leaderboard/performance"
export const SETTINGS_PATH = "/api/analytics/leaderboard/settings"
export const PREFERENCE_PATH = "/api/analytics/leaderboard/preference"
export const PREFERRED_LANE_OPTIONS: Array<{ key: PreferredLane; label: string }> = [
  { key: "auto", label: "Auto (my department)" },
  { key: "sales", label: "In-Person Sales" },
  { key: "online", label: "Online Sales" },
  { key: "finance", label: "F&I" },
]
export const LANE_PILLS: Array<{ key: LeaderboardLane; label: string }> = [
  { key: "sales", label: "In-Person Sales" },
  { key: "online", label: "Online Sales" },
  { key: "finance", label: "F&I" },
]
export const STANDINGS_CAPTION = "Daily, Weekly & Monthly standings at 3 PM MT"
export const FINANCE_DEALS_PVR_RANKING_CAPTION = "Ranked by total back-end profit · ties broken by PVR, then deals"

export function financeContractedCaption(missingBackendCount: number | null | undefined, dealCount?: number | null): string {
  const missing = Number.isFinite(missingBackendCount) ? Math.max(0, Math.round(Number(missingBackendCount))) : 0
  const total = Number.isFinite(dealCount) ? Math.max(0, Math.round(Number(dealCount))) : 0
  return `Contracted deals only · back-end profit · ${missing} of ${total} deals missing back-end`
}
export const DEAL_DESK_PENALTIES_PAUSED_NOTE = "Deal Desk Penalties: PAUSED"

export const BOARD_PERIODS: Array<{ key: LeaderboardPeriodKey; label: string }> = [
  { key: "pay_period", label: "Pay Period" },
  { key: "last_pay_period", label: "Last Pay" },
  { key: "today", label: "Daily" },
  { key: "week_to_date", label: "Weekly" },
  { key: "month_to_date", label: "Monthly" },
  { key: "last_month", label: "Last Month" },
]

export const DEFAULT_PERIOD: LeaderboardPeriodKey = "pay_period"
export const DEFAULT_STORE = "all"
export const DEFAULT_LANE: LeaderboardLane = "sales"

export const FALLBACK_SALES_STORES: Array<{ code: string; label: string }> = [
  { code: "all", label: "All" },
  { code: "orem", label: "Orem" },
  { code: "lehi", label: "Lehi" },
]

export const FALLBACK_ONLINE_STORES: Array<{ code: string; label: string }> = []

export const FALLBACK_FINANCE_STORES: Array<{ code: string; label: string }> = [
  { code: "all", label: "All" },
  { code: "orem", label: "Orem" },
  { code: "lehi", label: "Lehi" },
]

export const SALES_WEIGHT_KEYS = [
  "inStoreRetailSale",
  "onlineApptSet",
  "onlineApptSold",
  "speedToLeadUnder10Min",
  "apptShow",
  "doubleConfirmAppt",
  "agedUnit60To89",
  "agedUnit90Plus",
  "review5Star",
  "review5StarNamedBonus",
  "review4Star",
  "dailyHustleCap",
  "hustleCall",
  "hustleText",
  "hustleConversion",
  "carUnwind",
  "negativeReview1Star",
  "negativeReview2Star",
  "negativeReviewNamedExtra",
  "unworkedLeadPenalty",
] as const satisfies ReadonlyArray<keyof SalesScoringWeights>

export const FINANCE_WEIGHT_KEYS = [
  "retailDealClosed",
  "financedThroughUs",
  "cashDeal",
  "cashPlusBackendBonus",
  "outOfStateFinancedBonus",
  "backendNetPer1000",
  "avgBackendPer100Pvr",
  "dealDeskCloseRatePerPct",
  "dealDeskCloseRateCap",
  "fastDeskTurnaround",
  "hireAndRetain60Days",
  "frontEndDiscount",
  "weOweWritten",
  "carUnwind",
  "negativeReview1Star",
  "negativeReview2Star",
  "negativeReviewNamedExtra",
] as const satisfies ReadonlyArray<keyof FinanceScoringWeights>

export const DEFAULT_WEIGHTS: ScoringWeights = {
  sales: {
    inStoreRetailSale: 15,
    onlineApptSet: 2,
    onlineApptSold: 13,
    speedToLeadUnder10Min: 3,
    apptShow: 2,
    doubleConfirmAppt: 2,
    agedUnit60To89: 3,
    agedUnit90Plus: 5,
    review5Star: 5,
    review5StarNamedBonus: 3,
    review4Star: 2,
    dailyHustleCap: 80,
    hustleCall: 1,
    hustleText: 1,
    hustleConversion: 1,
    carUnwind: -20,
    negativeReview1Star: -10,
    negativeReview2Star: -5,
    negativeReviewNamedExtra: -5,
    unworkedLeadPenalty: -15,
  },
  finance: {
    retailDealClosed: 5,
    financedThroughUs: 4,
    cashDeal: 2,
    cashPlusBackendBonus: 5,
    outOfStateFinancedBonus: 5,
    backendNetPer1000: 3,
    avgBackendPer100Pvr: 1,
    dealDeskCloseRatePerPct: 1,
    dealDeskCloseRateCap: 30,
    fastDeskTurnaround: 10,
    hireAndRetain60Days: 10,
    frontEndDiscount: -2,
    weOweWritten: -2,
    carUnwind: -20,
    negativeReview1Star: -10,
    negativeReview2Star: -5,
    negativeReviewNamedExtra: -5,
  },
  dealDeskPenaltiesPaused: true,
}

export const SALES_WEIGHT_FIELDS: Array<{
  key: keyof SalesScoringWeights
  label: string
  hint: string
}> = [
  { key: "inStoreRetailSale", label: "In-store retail sale", hint: "Split deals earn half (+7.5) automatically." },
  { key: "onlineApptSet", label: "Online appointment set", hint: "Online setter credit when the appointment is booked." },
  { key: "onlineApptSold", label: "Online appointment sold", hint: "Added when that online appointment sells. No profit points." },
  { key: "speedToLeadUnder10Min", label: "Speed to lead", hint: "First touch under 10 minutes." },
  { key: "apptShow", label: "Appointment show", hint: "Online and in-store shows." },
  { key: "doubleConfirmAppt", label: "Double-confirm appointment", hint: "Confirmed twice before the visit." },
  { key: "agedUnit60To89", label: "Aged unit 60–89 days", hint: "Bonus for selling an aged unit." },
  { key: "agedUnit90Plus", label: "Aged unit 90+ days", hint: "Bonus for selling a 90+ day unit." },
  { key: "review5Star", label: "5-star review", hint: "Posted 5-star review." },
  { key: "review5StarNamedBonus", label: "Named 5-star extra", hint: "Extra points when the 5-star review names the rep." },
  { key: "review4Star", label: "4-star review", hint: "Posted 4-star review." },
  { key: "dailyHustleCap", label: "Daily hustle cap", hint: "Calls, texts, and conversion, up to this daily max." },
  { key: "hustleCall", label: "Hustle call", hint: "Points per counted call." },
  { key: "hustleText", label: "Hustle text", hint: "Points per counted text." },
  { key: "hustleConversion", label: "Hustle conversion", hint: "Points per counted conversion." },
  { key: "carUnwind", label: "Car unwind", hint: "Deduction when a delivered deal unwinds." },
  { key: "negativeReview1Star", label: "1-star review", hint: "Deduction for a 1-star review." },
  { key: "negativeReview2Star", label: "2-star review", hint: "Deduction for a 2-star review." },
  { key: "negativeReviewNamedExtra", label: "Named negative extra", hint: "Extra deduction when a negative review names the rep." },
  { key: "unworkedLeadPenalty", label: "Unworked lead penalty", hint: "Must be 0 or between -15 and -25." },
]

export const FINANCE_WEIGHT_FIELDS: Array<{
  key: keyof FinanceScoringWeights
  label: string
  hint: string
}> = [
  { key: "retailDealClosed", label: "Retail deal closed", hint: "Each retail deal closed." },
  { key: "financedThroughUs", label: "Financed through us", hint: "Deal financed in-house." },
  { key: "cashDeal", label: "Cash deal", hint: "Cash retail deal." },
  { key: "cashPlusBackendBonus", label: "Cash + backend bonus", hint: "Cash deal that still carries backend." },
  { key: "outOfStateFinancedBonus", label: "Out-of-state financed", hint: "Bonus for out-of-state financing." },
  { key: "backendNetPer1000", label: "Backend per $1,000 net", hint: "Backend profit versus cost." },
  { key: "avgBackendPer100Pvr", label: "Average backend per $100 PVR", hint: "PVR contribution." },
  { key: "dealDeskCloseRatePerPct", label: "Deal Desk close rate per 1%", hint: "Paused while Deal Desk penalties are paused." },
  { key: "dealDeskCloseRateCap", label: "Deal Desk close rate cap", hint: "Maximum close-rate points." },
  { key: "fastDeskTurnaround", label: "Fast desk turnaround", hint: "Deal structured quickly." },
  { key: "hireAndRetain60Days", label: "Hire and retain 60+ days", hint: "Retention bonus." },
  { key: "frontEndDiscount", label: "Front-end discount", hint: "Paused while Deal Desk penalties are paused." },
  { key: "weOweWritten", label: "We Owe written", hint: "Unavailable until Deal Desk stores We Owe." },
  { key: "carUnwind", label: "Car unwind", hint: "Deduction when a delivered deal unwinds." },
  { key: "negativeReview1Star", label: "1-star review", hint: "Deduction for a 1-star review." },
  { key: "negativeReview2Star", label: "2-star review", hint: "Deduction for a 2-star review." },
  { key: "negativeReviewNamedExtra", label: "Named negative extra", hint: "Extra deduction when a negative review names the finance manager." },
]

const STORE_ALIASES: Record<string, string> = {
  all: "all",
  online: "online",
  remote: "online",
  lehi: "lehi",
  l: "lehi",
  orem: "orem",
  m: "orem",
}

const STORE_ORDER = ["all", "orem", "lehi", "unassigned", "online"]

export function isLane(value: unknown): value is LeaderboardLane {
  return value === "sales" || value === "online" || value === "finance"
}

export function isPreferredLane(value: unknown): value is PreferredLane {
  return value === "auto" || value === "sales" || value === "online" || value === "finance"
}

export function isSalesVolumeLane(lane: LeaderboardLane): boolean {
  return lane === "sales" || lane === "online"
}

export function resolvePreferredLane(
  preferredLane: PreferredLane | null | undefined,
  department?: string | null,
  role?: string | null,
  backendDefaultLane?: LeaderboardLane | null,
): LeaderboardLane {
  if (preferredLane === "sales" || preferredLane === "online" || preferredLane === "finance") return preferredLane
  if (isLane(backendDefaultLane) && backendDefaultLane !== "sales") return backendDefaultLane
  const fromDepartment = defaultLaneForDepartment(department, role)
  if (fromDepartment !== "sales") return fromDepartment
  if (isLane(backendDefaultLane)) return backendDefaultLane
  return fromDepartment
}

export function defaultLaneForDepartment(
  department?: string | null,
  role?: string | null,
): LeaderboardLane {
  const source = String(department ?? "").trim()
  if (!source) return "sales"
  const spaced = source
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
  const compact = spaced.replace(/[^a-z]/g, "")
  if (compact === "onlineteam" || /\bonline\b/.test(spaced)) return "online"
  if (/\bsales\b/.test(spaced) || compact.includes("sales")) return "sales"
  if (
    /\bfinance\b/.test(spaced)
    || /\bf\s*&\s*i\b/.test(spaced)
    || /\bf\s+and\s+i\b/.test(spaced)
    || /\bfi\b/.test(spaced)
  ) {
    return "finance"
  }
  void role
  return "sales"
}

export function departmentFromAuthUser(user: unknown): string | null {
  if (!user || typeof user !== "object") return null
  const row = user as { department?: unknown; personalInfo?: { department?: unknown } }
  if (typeof row.department === "string" && row.department.trim()) return row.department
  if (typeof row.personalInfo?.department === "string" && row.personalInfo.department.trim()) {
    return row.personalInfo.department
  }
  return null
}

export function isPeriodKey(value: unknown): value is LeaderboardPeriodKey {
  return BOARD_PERIODS.some((period) => period.key === value)
}

export function normalizeStoreCode(value: unknown): string {
  const raw = String(value ?? "")
    .trim()
    .toLowerCase()
  if (!raw) return DEFAULT_STORE
  return STORE_ALIASES[raw] || raw.replace(/[^a-z0-9_-]+/g, "-")
}

function storeHaystack(code?: string | null, label?: string | null): string {
  return `${code ?? ""} ${label ?? ""}`.trim().toLowerCase()
}

export function canonicalStoreKey(code?: string | null, label?: string | null): string {
  const rawCode = String(code ?? "").trim()
  const rawLabel = String(label ?? "").trim()
  const hay = storeHaystack(rawCode, rawLabel)
  if (!hay) return DEFAULT_STORE
  const alias = STORE_ALIASES[rawCode.toLowerCase()] || STORE_ALIASES[rawLabel.toLowerCase()]
  if (alias) return alias
  if (hay === "all") return "all"
  if (/\bunknown\b/.test(hay) || /\bunassigned\b/.test(hay)) return "unassigned"
  if (/\bonline\b/.test(hay) || /\bremote\b/.test(hay)) return "online"
  if (hay.includes("orem")) return "orem"
  if (hay.includes("lehi")) return "lehi"
  return rawCode || rawLabel
}

export function preserveStoreCode(code?: string | null, label?: string | null): string {
  const rawCode = String(code ?? "").trim()
  if (rawCode) {
    const alias = STORE_ALIASES[rawCode.toLowerCase()]
    return alias || rawCode
  }
  const rawLabel = String(label ?? "").trim()
  if (!rawLabel) return DEFAULT_STORE
  const alias = STORE_ALIASES[rawLabel.toLowerCase()]
  return alias || rawLabel
}

export function storeLabel(code: string, fallback?: string): string {
  const rawCode = String(code ?? "").trim()
  const rawLabel = fallback?.trim() || ""
  const hay = storeHaystack(rawCode, rawLabel)
  if (
    rawCode.toLowerCase() === "unknown"
    || rawLabel.toLowerCase() === "unknown"
    || rawCode.toLowerCase() === "unassigned"
    || rawLabel.toLowerCase() === "unassigned"
  ) {
    return "Unassigned"
  }
  const source = rawLabel || rawCode
  const numbered = /(?:^|\s)(\d+)$/.exec(source)
  const suffix = numbered ? ` ${numbered[1]}` : ""
  if (hay.includes("orem")) return `Orem${suffix}`
  if (hay.includes("lehi")) return `Lehi${suffix}`
  const normalized = normalizeStoreCode(rawCode || rawLabel)
  if (normalized === "all") return "All"
  if (normalized === "online") return "Online"
  if (normalized === "lehi") return "Lehi"
  if (normalized === "orem") return "Orem"
  return rawLabel || rawCode
}

export function isUnassignedStore(code?: string | null, label?: string | null): boolean {
  return canonicalStoreKey(code, label) === "unassigned" || storeLabel(String(code ?? ""), label ?? undefined) === "Unassigned"
}

export function storeAllowedForLane(lane: LeaderboardLane, store: string | null | undefined): boolean {
  const key = canonicalStoreKey(store, store)
  if (lane === "online") return key === "all" || key === "online"
  if (key === "online") return false
  return true
}

export function resetStoreForLane(lane: LeaderboardLane, store: string | null | undefined): string {
  return storeAllowedForLane(lane, store) ? (normalizeStoreCode(store) || DEFAULT_STORE) : DEFAULT_STORE
}

export function storePills(
  lane: LeaderboardLane,
  stores: Array<{ code?: string; label?: string }> | null | undefined,
): Array<{ code: string; label: string }> {
  if (lane === "online") return FALLBACK_ONLINE_STORES
  const fallback = lane === "finance" ? FALLBACK_FINANCE_STORES : FALLBACK_SALES_STORES
  if (!stores?.length) return fallback

  const seen = new Set<string>(["all"])
  const pills: Array<{ code: string; label: string }> = [{ code: "all", label: "All" }]
  for (const store of stores) {
    const key = canonicalStoreKey(store.code, store.label)
    if (!key || key === "all" || seen.has(key)) continue
    if (key === "online") continue
    if (lane === "finance" && key === "unassigned") continue
    seen.add(key)
    pills.push({
      code: preserveStoreCode(store.code, store.label),
      label: storeLabel(String(store.code ?? ""), store.label),
    })
  }
  return pills.sort((a, b) => {
    const left = STORE_ORDER.indexOf(canonicalStoreKey(a.code, a.label))
    const right = STORE_ORDER.indexOf(canonicalStoreKey(b.code, b.label))
    return (left === -1 ? 99 : left) - (right === -1 ? 99 : right)
  })
}

export function visibleStoreTotals(
  lane: LeaderboardLane,
  stores: LeaderboardStoreTotal[] | null | undefined,
): LeaderboardStoreTotal[] {
  const rows = Array.isArray(stores) ? stores : []
  if (lane === "online") {
    return rows.filter((store) => canonicalStoreKey(store.code, store.label) === "online")
  }
  return rows.filter((store) => canonicalStoreKey(store.code, store.label) !== "online")
}

export function formatUnits(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—"
  const rounded = Math.round(value * 10) / 10
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
  return `${text} ${rounded === 1 ? "unit" : "units"}`
}

export function formatLaneVolume(lane: LeaderboardLane, value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—"
  const rounded = Math.round(value * 10) / 10
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
  if (lane === "finance") return `${text} ${rounded === 1 ? "deal" : "deals"}`
  return `${text} ${rounded === 1 ? "car sold" : "cars sold"}`
}

function departmentKey(value?: string | null): string {
  return String(value ?? "")
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
}

function compactKey(value?: string | null): string {
  return departmentKey(value).replace(/[^a-z0-9]/g, "")
}

export function isOnlineSalesRow(
  row: Pick<LeaderboardRepRow, "roleLabel" | "department" | "isOnlineRep">,
): boolean {
  if (row.isOnlineRep === true) return true
  const role = compactKey(row.roleLabel)
  const department = compactKey(row.department)
  return role === "online" || department === "onlineteam" || department === "online" || /\bonline\b/.test(departmentKey(row.department))
}

export function isFinanceRosterRow(
  row: Pick<LeaderboardRepRow, "roleLabel" | "department" | "title" | "isFinanceRep" | "isOnlineRep">,
): boolean {
  if (row.isFinanceRep === true && row.isOnlineRep !== true) {
    const department = compactKey(row.department)
    if (department !== "salesandfinance") return true
  }
  const hay = `${departmentKey(row.department)} ${departmentKey(row.roleLabel)} ${departmentKey(row.title)}`
  if (/\bsales\b/.test(hay) && !/\bfinance\b/.test(compactKey(row.department))) return false
  return (
    compactKey(row.roleLabel) === "finance"
    || compactKey(row.department) === "finance"
    || compactKey(row.department) === "fundingteam"
    || compactKey(row.department) === "fi"
    || (/\b(finance|funding|f\s*&\s*i)\b/.test(hay) && !/\bsales\b/.test(hay))
  )
}

const NON_SALES_KEYS = [
  "admin",
  "administrator",
  "owner",
  "recon",
  "reconditioning",
  "wholesale",
  "webdev",
  "webdeveloper",
  "developer",
  "service",
  "detail",
  "detailer",
  "assistant",
  "bot",
  "system",
  "test",
  "accounting",
  "office",
  "hr",
]

export function isNonSalesRosterRow(
  row: Pick<LeaderboardRepRow, "roleLabel" | "department" | "title" | "isSalesRep" | "isFinanceRep" | "isOnlineRep">,
): boolean {
  if (isOnlineSalesRow(row)) return false
  if (row.isSalesRep === false) return true
  const department = compactKey(row.department)
  const role = compactKey(row.roleLabel)
  if (department === "salesandfinance" || department === "sales" || role === "sales") {
    return isFinanceRosterRow(row) && department !== "salesandfinance"
  }
  if (isFinanceRosterRow(row)) return true
  const hay = `${departmentKey(row.department)} ${departmentKey(row.roleLabel)} ${departmentKey(row.title)}`
  return NON_SALES_KEYS.some((key) => compactKey(hay).includes(key) || new RegExp(`\\b${key}\\b`).test(hay))
}

export function rowBelongsOnLane(
  row: Pick<LeaderboardRepRow, "roleLabel" | "department" | "title" | "isSalesRep" | "isFinanceRep" | "isOnlineRep">,
  lane: LeaderboardLane,
): boolean {
  if (lane === "finance") return true
  if (isNonSalesRosterRow(row)) return false
  if (lane === "online") return isOnlineSalesRow(row)
  return !isOnlineSalesRow(row) && !isFinanceRosterRow(row)
}

function withLaneRanks(rows: LeaderboardRepRow[], lane: LeaderboardLane): LeaderboardRepRow[] {
  const salesSorted = sortRoster(rows, "sales", lane)
  const performanceSorted = sortRoster(rows, "performance", lane)
  const salesRank = new Map(salesSorted.map((row, index) => [row.personKey, index + 1]))
  const performanceRank = new Map(performanceSorted.map((row, index) => [row.personKey, index + 1]))
  return rows.map((row) => ({
    ...row,
    salesRank: salesRank.get(row.personKey) ?? row.salesRank,
    performanceRank: performanceRank.get(row.personKey) ?? row.performanceRank,
  }))
}

export function scopeBoardToLane(board: PerformanceLeaderboard, lane: LeaderboardLane): PerformanceLeaderboard {
  if (lane === "finance") {
    return {
      ...board,
      lane,
      stores: visibleStoreTotals(lane, board.stores),
    }
  }

  const keep = (row: LeaderboardRepRow | null | undefined) => Boolean(row && rowBelongsOnLane(row, lane))
  const sourceRows = board.rows.length
    ? board.rows
    : [...board.salesTop, ...board.performanceTop, ...board.salesBottom, ...board.performanceBottom, ...(board.self ? [board.self] : [])]
  const unique = new Map<string, LeaderboardRepRow>()
  for (const row of sourceRows) {
    if (keep(row) && !unique.has(row.personKey)) unique.set(row.personKey, row)
  }
  const scopedRows = withLaneRanks(Array.from(unique.values()), lane)
  const salesSorted = sortRoster(scopedRows, "sales", lane)
  const performanceSorted = sortRoster(scopedRows, "performance", lane)
  const stores = visibleStoreTotals(lane, board.stores)
  const scopedUnits = stores.length ? stores.reduce((sum, store) => sum + store.units, 0) : board.totals.units
  const scopedRevenue = stores.length
    ? stores.reduce((sum, store) => sum + (store.revenue ?? 0), 0)
    : board.totals.revenue
  const self = keep(board.self) ? scopedRows.find((row) => row.personKey === board.self?.personKey) ?? board.self : null
  const climber = board.biggestClimber && scopedRows.some((row) => row.personKey === board.biggestClimber?.personKey)
    ? board.biggestClimber
    : null

  return {
    ...board,
    lane,
    stores,
    totals: {
      ...board.totals,
      units: stores.length ? scopedUnits : board.totals.units,
      revenue: stores.length ? scopedRevenue : board.totals.revenue,
      activeRepCount: scopedRows.length || board.totals.activeRepCount,
    },
    salesTop: salesSorted.slice(0, 3),
    salesBottom: board.canViewBottom ? salesSorted.slice(-3).reverse() : [],
    performanceTop: performanceSorted.slice(0, 3),
    performanceBottom: board.canViewBottom ? performanceSorted.slice(-3).reverse() : [],
    rows: board.canViewBottom ? scopedRows : [],
    self,
    biggestClimber: climber,
  }
}

export function formatLaneCount(_lane: LeaderboardLane, value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—"
  const rounded = Math.round(value * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

export function formatBoardPeriodRange(from: string, to: string, periodKey?: string): string {
  const start = formatBoardDate(from)
  const end = formatBoardDate(to)
  if (!start || !end) return ""
  const range = start === end ? start : `${start} – ${end}`
  if (periodKey === "pay_period" || periodKey === "last_pay_period") {
    return `${range} · Resets 1st & 16th (MT)`
  }
  return range
}

function formatBoardDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return ""
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12))
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
}

export function formatMoney(value: number | null | undefined): string | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })
}

export function formatScore(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—"
  const rounded = Math.round(value * 10) / 10
  const text = Number.isInteger(rounded) ? rounded.toLocaleString("en-US") : rounded.toFixed(1)
  return `${text} ${Math.abs(rounded) === 1 ? "pt" : "pts"}`
}

function noteAlreadyCovered(notes: string[], candidate: string): boolean {
  const needle = candidate.trim().toLowerCase()
  if (!needle) return true
  return notes.some((note) => {
    const hay = note.trim().toLowerCase()
    return hay === needle || hay.includes(needle)
  })
}

export function leaderboardDataNotes(
  board: Pick<PerformanceLeaderboard, "period" | "totals" | "dealDeskPenaltiesPaused" | "lane">,
  lane: LeaderboardLane = board.lane ?? "sales",
): string[] {
  const notes: string[] = []
  const add = (value: string) => {
    const text = value.trim()
    if (!text || noteAlreadyCovered(notes, text)) return
    notes.push(text)
  }

  if (board.period?.from && board.period?.to) {
    add(formatBoardPeriodRange(board.period.from, board.period.to, board.period.key))
  }
  for (const note of board.totals?.dataNotes ?? []) add(note)
  if (lane === "finance") add(FINANCE_DEALS_PVR_RANKING_CAPTION)
  if (lane === "finance" && board.dealDeskPenaltiesPaused) add(DEAL_DESK_PENALTIES_PAUSED_NOTE)
  return notes
}

export function formatStandingsCaption(note?: string | null): string {
  let text = String(note ?? "").trim() || STANDINGS_CAPTION
  text = text
    .replace(/pay periods? resets?(?: on the)? 1st\s*(?:&|and)\s*16th(?:\s*\(mt\))?/gi, " ")
    .replace(/resets?\s+1st\s*(?:&|and)\s*16th(?:\s*\(mt\))?/gi, " ")
    .replace(/america\/denver/gi, " ")
    .replace(/\s*[·•]\s*/g, " · ")
    .replace(/\s+/g, " ")
    .replace(/^(?:\s*·\s*)+|(?:\s*·\s*)+$/g, "")
    .trim()
  return text || STANDINGS_CAPTION
}

export function formatFinanceKpiMoney(
  value: number | null | undefined,
  units: number,
): string {
  const formatted = formatMoney(value)
  if (formatted) return formatted
  if (value === 0) return formatMoney(0) || "$0"
  if (units > 0) return "$0"
  return "—"
}

export function formatPoints(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—"
  const rounded = Math.round(value * 10) / 10
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
  return rounded > 0 ? `+${text}` : text
}

export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—"
  return (Math.round(value * 10) / 10).toLocaleString("en-US")
}

export function shareOfLeader(value: number, leader: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(leader) || leader <= 0) return 0
  return Math.max(0, Math.min(100, (value / leader) * 100))
}

export function compareSales(a: LeaderboardRepRow, b: LeaderboardRepRow): number {
  if (b.units !== a.units) return b.units - a.units
  const revenueA = a.revenue ?? Number.NEGATIVE_INFINITY
  const revenueB = b.revenue ?? Number.NEGATIVE_INFINITY
  if (revenueB !== revenueA) return revenueB - revenueA
  return a.name.localeCompare(b.name, "en", { sensitivity: "base" })
}

function finiteMetric(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  const next = typeof value === "number" ? value : Number(value)
  return Number.isFinite(next) ? next : null
}

export function financeDealCount(row: Pick<LeaderboardRepRow, "units">): number {
  return Number.isFinite(row.units) ? row.units : 0
}

export function financePvr(
  row: Pick<LeaderboardRepRow, "units" | "backendTotal" | "avgBackendPerDeal" | "backEndGross" | "pvr">,
): number {
  const explicit = finiteMetric(row.pvr) ?? finiteMetric(row.avgBackendPerDeal)
  if (explicit !== null) return explicit
  const gross = finiteMetric(row.backEndGross) ?? finiteMetric(row.backendTotal)
  const deals = financeDealCount(row)
  if (gross !== null && deals > 0) return gross / deals
  return 0
}

export function financeBackEndGross(
  row: Pick<LeaderboardRepRow, "units" | "backendTotal" | "avgBackendPerDeal" | "backEndGross" | "pvr">,
): number {
  const explicit = finiteMetric(row.backEndGross) ?? finiteMetric(row.backendTotal)
  if (explicit !== null) return explicit
  const pvr = finiteMetric(row.pvr) ?? finiteMetric(row.avgBackendPerDeal)
  if (pvr !== null) return financeDealCount(row) * pvr
  return 0
}

export function compareFinanceDealsPvr(a: LeaderboardRepRow, b: LeaderboardRepRow): number {
  const grossDiff = financeBackEndGross(b) - financeBackEndGross(a)
  if (grossDiff) return grossDiff
  const pvrDiff = financePvr(b) - financePvr(a)
  if (pvrDiff) return pvrDiff
  const dealDiff = financeDealCount(b) - financeDealCount(a)
  if (dealDiff) return dealDiff
  return a.name.localeCompare(b.name, "en", { sensitivity: "base" })
}

export function sortFinanceDealsPvr(rows: LeaderboardRepRow[]): LeaderboardRepRow[] {
  return [...rows].sort(compareFinanceDealsPvr)
}

export function financeGrossLabel(row: LeaderboardRepRow): string {
  return formatMoney(financeBackEndGross(row)) || "$0"
}

export function financeRetailTitle(row: LeaderboardRepRow): string | undefined {
  const retail = row.dcAftermarketRetail
  if (retail == null || !Number.isFinite(retail)) return undefined
  return `DC aftermarket retail ${formatMoney(retail) || "$0"}`
}

export function financePvrLabel(row: LeaderboardRepRow): string {
  return `${formatMoney(financePvr(row)) || "$0"} PVR`
}

export function financeDealsPvrCaption(row: LeaderboardRepRow): string {
  return `${financePvrLabel(row)} · ${formatLaneVolume("finance", financeDealCount(row))}`
}

export function laneSalesMetricValue(
  lane: LeaderboardLane,
  row: LeaderboardRepRow,
): number {
  return lane === "finance" ? financeBackEndGross(row) : row.units
}

export function comparePerformance(a: LeaderboardRepRow, b: LeaderboardRepRow): number {
  if (b.score !== a.score) return b.score - a.score
  if (b.units !== a.units) return b.units - a.units
  const revenueA = a.revenue ?? Number.NEGATIVE_INFINITY
  const revenueB = b.revenue ?? Number.NEGATIVE_INFINITY
  if (revenueB !== revenueA) return revenueB - revenueA
  return a.name.localeCompare(b.name, "en", { sensitivity: "base" })
}

export function sortRoster(
  rows: LeaderboardRepRow[],
  mode: "sales" | "performance",
  lane: LeaderboardLane = "sales",
): LeaderboardRepRow[] {
  if (mode === "performance") return [...rows].sort(comparePerformance)
  if (lane === "finance") return sortFinanceDealsPvr(rows)
  return [...rows].sort(compareSales)
}

export function topBreakdownBadges(row: LeaderboardRepRow, limit = 3): LeaderboardBreakdownItem[] {
  return [...row.breakdown]
    .filter((item) => item.points !== 0 && breakdownStatus(item) !== "paused")
    .sort((a, b) => Math.abs(b.points) - Math.abs(a.points) || b.count - a.count)
    .slice(0, limit)
}

export function cloneWeights(weights: ScoringWeights = DEFAULT_WEIGHTS): ScoringWeights {
  return {
    sales: { ...weights.sales },
    finance: { ...weights.finance },
    dealDeskPenaltiesPaused: weights.dealDeskPenaltiesPaused,
  }
}

export function parseWeight(value: unknown, fallback: number): number {
  const next = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(next)) return fallback
  return Math.round(next * 100) / 100
}

function readNumber(source: Record<string, unknown>, keys: string[], fallback: number): number {
  for (const key of keys) {
    if (source[key] !== undefined) return parseWeight(source[key], fallback)
  }
  return fallback
}

export function isValidUnworkedLeadPenalty(value: number): boolean {
  return value === 0 || (value <= -15 && value >= -25)
}

export function normalizeWeights(input: unknown): ScoringWeights {
  const source = (input && typeof input === "object" ? input : {}) as Record<string, unknown>
  const sales = (source.sales && typeof source.sales === "object" ? source.sales : {}) as Record<string, unknown>
  const finance = (source.finance && typeof source.finance === "object" ? source.finance : {}) as Record<string, unknown>
  const paused = source.dealDeskPenaltiesPaused
  const unworked = readNumber(sales, ["unworkedLeadPenalty", "unworkedLeadsMin"], DEFAULT_WEIGHTS.sales.unworkedLeadPenalty)
  return {
    sales: {
      inStoreRetailSale: readNumber(sales, ["inStoreRetailSale", "soldUnit"], DEFAULT_WEIGHTS.sales.inStoreRetailSale),
      onlineApptSet: readNumber(sales, ["onlineApptSet", "apptBooked"], DEFAULT_WEIGHTS.sales.onlineApptSet),
      onlineApptSold: readNumber(sales, ["onlineApptSold"], DEFAULT_WEIGHTS.sales.onlineApptSold),
      speedToLeadUnder10Min: readNumber(sales, ["speedToLeadUnder10Min", "speedToLead"], DEFAULT_WEIGHTS.sales.speedToLeadUnder10Min),
      apptShow: readNumber(sales, ["apptShow", "appointmentShow", "apptCompleted"], DEFAULT_WEIGHTS.sales.apptShow),
      doubleConfirmAppt: readNumber(sales, ["doubleConfirmAppt"], DEFAULT_WEIGHTS.sales.doubleConfirmAppt),
      agedUnit60To89: readNumber(sales, ["agedUnit60To89", "agedUnit6089"], DEFAULT_WEIGHTS.sales.agedUnit60To89),
      agedUnit90Plus: readNumber(sales, ["agedUnit90Plus", "agedUnit90"], DEFAULT_WEIGHTS.sales.agedUnit90Plus),
      review5Star: readNumber(sales, ["review5Star", "reviewFiveStar"], DEFAULT_WEIGHTS.sales.review5Star),
      review5StarNamedBonus: readNumber(sales, ["review5StarNamedBonus", "reviewFiveStarNamed"], DEFAULT_WEIGHTS.sales.review5StarNamedBonus),
      review4Star: readNumber(sales, ["review4Star", "reviewFourStar"], DEFAULT_WEIGHTS.sales.review4Star),
      dailyHustleCap: readNumber(sales, ["dailyHustleCap", "activityDailyCap"], DEFAULT_WEIGHTS.sales.dailyHustleCap),
      hustleCall: readNumber(sales, ["hustleCall"], DEFAULT_WEIGHTS.sales.hustleCall),
      hustleText: readNumber(sales, ["hustleText"], DEFAULT_WEIGHTS.sales.hustleText),
      hustleConversion: readNumber(sales, ["hustleConversion"], DEFAULT_WEIGHTS.sales.hustleConversion),
      carUnwind: readNumber(sales, ["carUnwind"], DEFAULT_WEIGHTS.sales.carUnwind),
      negativeReview1Star: readNumber(sales, ["negativeReview1Star", "negativeReviewOneStar"], DEFAULT_WEIGHTS.sales.negativeReview1Star),
      negativeReview2Star: readNumber(sales, ["negativeReview2Star", "negativeReviewTwoStar"], DEFAULT_WEIGHTS.sales.negativeReview2Star),
      negativeReviewNamedExtra: readNumber(sales, ["negativeReviewNamedExtra", "negativeReviewNamed"], DEFAULT_WEIGHTS.sales.negativeReviewNamedExtra),
      unworkedLeadPenalty: isValidUnworkedLeadPenalty(unworked) ? unworked : DEFAULT_WEIGHTS.sales.unworkedLeadPenalty,
    },
    finance: {
      retailDealClosed: readNumber(finance, ["retailDealClosed", "dealStructured"], DEFAULT_WEIGHTS.finance.retailDealClosed),
      financedThroughUs: readNumber(finance, ["financedThroughUs", "signedOrFundedDeal"], DEFAULT_WEIGHTS.finance.financedThroughUs),
      cashDeal: readNumber(finance, ["cashDeal"], DEFAULT_WEIGHTS.finance.cashDeal),
      cashPlusBackendBonus: readNumber(finance, ["cashPlusBackendBonus", "cashPlusBackend"], DEFAULT_WEIGHTS.finance.cashPlusBackendBonus),
      outOfStateFinancedBonus: readNumber(finance, ["outOfStateFinancedBonus", "outOfStateFinanced"], DEFAULT_WEIGHTS.finance.outOfStateFinancedBonus),
      backendNetPer1000: readNumber(finance, ["backendNetPer1000", "backendPer1000"], DEFAULT_WEIGHTS.finance.backendNetPer1000),
      avgBackendPer100Pvr: readNumber(finance, ["avgBackendPer100Pvr", "avgBackendPer100", "backendPer500"], DEFAULT_WEIGHTS.finance.avgBackendPer100Pvr),
      dealDeskCloseRatePerPct: readNumber(finance, ["dealDeskCloseRatePerPct", "dealDeskCloseRatePerPercent"], DEFAULT_WEIGHTS.finance.dealDeskCloseRatePerPct),
      dealDeskCloseRateCap: readNumber(finance, ["dealDeskCloseRateCap"], DEFAULT_WEIGHTS.finance.dealDeskCloseRateCap),
      fastDeskTurnaround: readNumber(finance, ["fastDeskTurnaround", "fastTurnBonus"], DEFAULT_WEIGHTS.finance.fastDeskTurnaround),
      hireAndRetain60Days: readNumber(finance, ["hireAndRetain60Days", "hireRetain60Days"], DEFAULT_WEIGHTS.finance.hireAndRetain60Days),
      frontEndDiscount: readNumber(finance, ["frontEndDiscount"], DEFAULT_WEIGHTS.finance.frontEndDiscount),
      weOweWritten: readNumber(finance, ["weOweWritten"], DEFAULT_WEIGHTS.finance.weOweWritten),
      carUnwind: readNumber(finance, ["carUnwind"], DEFAULT_WEIGHTS.finance.carUnwind),
      negativeReview1Star: readNumber(finance, ["negativeReview1Star", "negativeReviewOneStar"], DEFAULT_WEIGHTS.finance.negativeReview1Star),
      negativeReview2Star: readNumber(finance, ["negativeReview2Star", "negativeReviewTwoStar"], DEFAULT_WEIGHTS.finance.negativeReview2Star),
      negativeReviewNamedExtra: readNumber(finance, ["negativeReviewNamedExtra", "negativeReviewNamed"], DEFAULT_WEIGHTS.finance.negativeReviewNamedExtra),
    },
    dealDeskPenaltiesPaused: typeof paused === "boolean" ? paused : DEFAULT_WEIGHTS.dealDeskPenaltiesPaused,
  }
}

export function buildWeightsSavePayload(weights: ScoringWeights): {
  scoringWeights: ScoringWeights
} {
  if (!isValidUnworkedLeadPenalty(weights.sales.unworkedLeadPenalty)) {
    throw new Error("sales.unworkedLeadPenalty must be 0 or between -15 and -25")
  }
  const normalized = normalizeWeights(weights)
  const sales = {} as SalesScoringWeights
  for (const key of SALES_WEIGHT_KEYS) sales[key] = normalized.sales[key]
  const finance = {} as FinanceScoringWeights
  for (const key of FINANCE_WEIGHT_KEYS) finance[key] = normalized.finance[key]
  return {
    scoringWeights: {
      sales,
      finance,
      dealDeskPenaltiesPaused: normalized.dealDeskPenaltiesPaused,
    },
  }
}

export function salesFormulaPreview(weights: SalesScoringWeights): string {
  return [
    `${weights.inStoreRetailSale} in-store sale`,
    "split deals earn half (+7.5)",
    `${weights.onlineApptSet}+${weights.onlineApptSold} online set/sold`,
    `${weights.speedToLeadUnder10Min} speed to lead`,
    `${weights.apptShow} show`,
    `${weights.doubleConfirmAppt} double-confirm`,
    `${weights.agedUnit60To89}/${weights.agedUnit90Plus} aged units`,
    `reviews ${weights.review5Star}/${weights.review4Star}`,
    `hustle up to ${weights.dailyHustleCap}`,
    `unwind ${weights.carUnwind}`,
  ].join(" · ")
}

export function financeFormulaPreview(weights: FinanceScoringWeights): string {
  return [
    `${weights.retailDealClosed} retail closed`,
    `${weights.financedThroughUs} financed`,
    `${weights.cashDeal} cash`,
    `+${weights.cashPlusBackendBonus} cash/backend`,
    `${weights.backendNetPer1000} per $1,000 backend`,
    `${weights.avgBackendPer100Pvr} per $100 PVR`,
    `close rate up to ${weights.dealDeskCloseRateCap}`,
    `${weights.fastDeskTurnaround} fast turn`,
    `unwind ${weights.carUnwind}`,
  ].join(" · ")
}

export function formatStoreKpi(
  lane: LeaderboardLane,
  store: Pick<LeaderboardStoreTotal, "units" | "dealCount">,
): string {
  if (store.units === store.dealCount) {
    const count = formatLaneCount(lane, lane === "finance" ? store.dealCount : store.units)
    return lane === "finance" ? `${count} ${store.dealCount === 1 ? "deal" : "deals"}` : `${count} ${store.units === 1 ? "car" : "cars"}`
  }
  return `${formatLaneVolume(lane, store.units)} · ${store.dealCount} ${store.dealCount === 1 ? "deal" : "deals"}`
}

function asNumber(value: unknown, fallback = 0): number {
  const next = typeof value === "number" ? value : Number(value)
  return Number.isFinite(next) ? next : fallback
}

function asNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  const next = typeof value === "number" ? value : Number(value)
  return Number.isFinite(next) ? next : null
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback
}

export function normalizeTrackingStatus(value: unknown): TrackingStatus | undefined {
  if (value === "live" || value === "manual" || value === "paused" || value === "unavailable" || value === "pending") {
    return value
  }
  return undefined
}

export function normalizeStoreShare(input: unknown): LeaderboardStoreShare | null {
  if (!input || typeof input !== "object") return null
  const row = input as Record<string, unknown>
  const rawCode = asString(row.code)
  const rawLabel = asString(row.label)
  const code = preserveStoreCode(rawCode, rawLabel)
  if (!code || canonicalStoreKey(rawCode, rawLabel) === "all") return null
  return {
    code,
    label: storeLabel(rawCode || code, rawLabel),
    units: asNumber(row.units),
    revenue: asNullableNumber(row.revenue),
  }
}

function normalizeBreakdown(input: unknown): LeaderboardBreakdownItem[] {
  if (!Array.isArray(input)) return []
  return input.flatMap((item) => {
    if (!item || typeof item !== "object") return []
    const row = item as Record<string, unknown>
    const key = asString(row.key)
    const label = asString(row.label, key)
    if (!key && !label) return []
    return [{
      key: key || label,
      label: label || key,
      count: asNumber(row.count),
      points: asNumber(row.points),
      detail: asString(row.detail) || undefined,
      status: normalizeTrackingStatus(row.trackingStatus ?? row.status),
      trackingStatus: normalizeTrackingStatus(row.trackingStatus ?? row.status),
    }]
  })
}

export function normalizeRepRow(input: unknown): LeaderboardRepRow | null {
  if (!input || typeof input !== "object") return null
  const row = input as Record<string, unknown>
  const personKey = asString(row.personKey || row.id)
  const name = asString(row.name)
  if (!personKey || !name) return null
  return {
    personKey,
    name,
    avatarUrl: asString(row.avatarUrl || row.avatar),
    roleLabel: asString(row.roleLabel || row.role),
    department: asString(row.department),
    title: asString(row.title) || undefined,
    isSalesRep: typeof row.isSalesRep === "boolean" ? row.isSalesRep : null,
    isFinanceRep: typeof row.isFinanceRep === "boolean" ? row.isFinanceRep : null,
    isOnlineRep: typeof row.isOnlineRep === "boolean" ? row.isOnlineRep : null,
    stores: Array.isArray(row.stores)
      ? row.stores.flatMap((store) => {
          const next = normalizeStoreShare(store)
          return next ? [next] : []
        })
      : [],
    primaryMetric: asNumber(row.primaryMetric, asNumber(row.units)),
    units: asNumber(row.units),
    rawDeals: asNumber(row.rawDeals),
    revenue: asNullableNumber(row.revenue),
    backendTotal: asNullableNumber(row.backendTotal ?? row.backEndGross ?? row.backendGross ?? row.totalBackEndGross ?? row.totalBackendGross),
    avgBackendPerDeal: asNullableNumber(row.avgBackendPerDeal ?? row.pvr ?? row.avgPvr),
    backEndGross: asNullableNumber(row.backEndGross ?? row.backendGross ?? row.totalBackEndGross ?? row.totalBackendGross ?? row.backendTotal),
    pvr: asNullableNumber(row.pvr ?? row.avgPvr ?? row.avgBackendPerDeal),
    dcAftermarketRetail: asNullableNumber(row.dcAftermarketRetail),
    salesRank: asNullableNumber(row.salesRank),
    performanceRank: asNullableNumber(row.performanceRank),
    score: asNumber(row.score),
    isLagging: Boolean(row.isLagging),
    breakdown: normalizeBreakdown(row.breakdown),
  }
}

function normalizeStoreTotal(input: unknown): LeaderboardStoreTotal | null {
  if (!input || typeof input !== "object") return null
  const row = input as Record<string, unknown>
  const rawCode = asString(row.code)
  const rawLabel = asString(row.label)
  const code = preserveStoreCode(rawCode, rawLabel)
  if (!code || canonicalStoreKey(rawCode, rawLabel) === "all") return null
  return {
    code,
    label: storeLabel(rawCode || code, rawLabel),
    units: asNumber(row.units),
    dealCount: asNumber(row.dealCount),
    revenue: asNullableNumber(row.revenue),
    backendTotal: asNullableNumber(row.backendTotal),
    avgBackendPerDeal: asNullableNumber(row.avgBackendPerDeal),
  }
}

function normalizeRows(input: unknown): LeaderboardRepRow[] {
  if (!Array.isArray(input)) return []
  return input.flatMap((row) => {
    const next = normalizeRepRow(row)
    return next ? [next] : []
  })
}

function normalizeClimber(input: unknown): BiggestClimber | null {
  if (!input || typeof input !== "object") return null
  const row = input as Record<string, unknown>
  const personKey = asString(row.personKey || row.id)
  const name = asString(row.name)
  if (!personKey || !name) return null
  return {
    personKey,
    name,
    avatarUrl: asString(row.avatarUrl || row.avatar),
    places: asNullableNumber(row.rankDelta ?? row.places ?? row.climb),
    rankDelta: asNullableNumber(row.rankDelta ?? row.places ?? row.climb),
    previousRank: asNullableNumber(row.previousRank),
    currentRank: asNullableNumber(row.currentRank),
    scoreDelta: asNullableNumber(row.scoreDelta),
  }
}

function normalizeRuleMeta(input: unknown): RuleMetaItem[] {
  if (!Array.isArray(input)) return []
  return input.flatMap((item) => {
    if (!item || typeof item !== "object") return []
    const row = item as Record<string, unknown>
    const key = asString(row.key)
    if (!key) return []
    const lane = row.lane === "finance" || row.lane === "online" || row.lane === "shared" ? row.lane : "sales"
    const trackingStatus = normalizeTrackingStatus(row.trackingStatus ?? row.status) || "live"
    return [{
      key,
      lane,
      label: asString(row.label, key),
      weight: typeof row.weight === "boolean" ? row.weight : asNumber(row.weight),
      trackingStatus,
      detail: asString(row.detail) || undefined,
    }]
  })
}

export function unwrapPayload(input: unknown): unknown {
  if (!input || typeof input !== "object") return input
  const row = input as Record<string, unknown>
  if (row.data && typeof row.data === "object") return row.data
  return input
}

export function normalizePerformanceBoard(input: unknown): PerformanceLeaderboard | null {
  const payload = unwrapPayload(input)
  if (!payload || typeof payload !== "object") return null
  const row = payload as Record<string, unknown>
  const lane = isLane(row.lane) ? row.lane : DEFAULT_LANE
  const period = (row.period && typeof row.period === "object" ? row.period : {}) as Record<string, unknown>
  const totals = (row.totals && typeof row.totals === "object" ? row.totals : {}) as Record<string, unknown>
  const stores = Array.isArray(row.stores)
    ? row.stores.flatMap((store) => {
        const next = normalizeStoreTotal(store)
        return next ? [next] : []
      })
    : []
  const rows = normalizeRows(row.rows)
  const canViewBottom = Boolean(row.canViewBottom)
  const weights = normalizeWeights(row.weights)
  const paused = typeof row.dealDeskPenaltiesPaused === "boolean"
    ? row.dealDeskPenaltiesPaused
    : weights.dealDeskPenaltiesPaused
  return {
    lane,
    period: {
      key: asString(period.key, DEFAULT_PERIOD),
      label: asString(period.label, "Month to Date"),
      from: asString(period.from),
      to: asString(period.to),
      timezone: asString(period.timezone, "America/Denver"),
    },
    storeFilter: preserveStoreCode(asString(row.storeFilter), "") || DEFAULT_STORE,
    stores,
    totals: {
      units: asNumber(totals.units),
      revenue: asNullableNumber(totals.revenue),
      backendTotal: asNullableNumber(totals.backendTotal),
      avgBackendPerDeal: asNullableNumber(totals.avgBackendPerDeal),
      missingBackendCount: asNullableNumber(totals.missingBackendCount),
      contractedDeals: asNullableNumber(totals.contractedDeals),
      activeRepCount: asNumber(totals.activeRepCount, rows.length),
      dealDeskLinkedCount: asNumber(totals.dealDeskLinkedCount),
      dataNotes: Array.isArray(totals.dataNotes)
        ? totals.dataNotes.filter((note): note is string => typeof note === "string" && note.trim().length > 0)
        : [],
    },
    weights: { ...weights, dealDeskPenaltiesPaused: paused },
    canViewBottom,
    canEditWeights: Boolean(row.canEditWeights),
    salesTop: normalizeRows(row.salesTop).slice(0, 3),
    salesBottom: canViewBottom ? normalizeRows(row.salesBottom).slice(0, 3) : [],
    performanceTop: normalizeRows(row.performanceTop).slice(0, 3),
    performanceBottom: canViewBottom ? normalizeRows(row.performanceBottom).slice(0, 3) : [],
    rows: canViewBottom ? rows : [],
    self: normalizeRepRow(row.self),
    biggestClimber: normalizeClimber(row.biggestClimber),
    dealDeskPenaltiesPaused: paused,
    standingsNote: formatStandingsCaption(asString(row.standingsNote, STANDINGS_CAPTION)),
    ruleMeta: normalizeRuleMeta(row.ruleMeta),
    defaultLane: isLane(row.defaultLane) ? row.defaultLane : undefined,
    preferredLane: isPreferredLane(row.preferredLane) ? row.preferredLane : undefined,
  }
}

export function boardHasActivity(board: PerformanceLeaderboard): boolean {
  return board.totals.units > 0 || board.totals.activeRepCount > 0 || board.salesTop.length > 0 || Boolean(board.self)
}

export function laneSalesTitle(lane: LeaderboardLane): string {
  return lane === "finance" ? "Deals & PVR" : "Sales"
}

export function financeDealsPvrField(
  board: Pick<PerformanceLeaderboard, "rows" | "salesTop" | "salesBottom" | "self">,
): LeaderboardRepRow[] {
  const seen = new Set<string>()
  const rows = Array.isArray(board.rows) ? board.rows : []
  const source = [
    ...(rows.length ? rows : []),
    ...(Array.isArray(board.salesTop) ? board.salesTop : []),
    ...(Array.isArray(board.salesBottom) ? board.salesBottom : []),
    ...(board.self ? [board.self] : []),
  ]
  const unique = source.filter((row) => {
    if (seen.has(row.personKey)) return false
    seen.add(row.personKey)
    return true
  })
  return sortFinanceDealsPvr(unique)
}

export function podiumRows(
  board: Pick<PerformanceLeaderboard, "salesTop" | "performanceTop" | "rows" | "salesBottom" | "self" | "lane">,
  mode: "sales" | "performance",
  lane: LeaderboardLane = board.lane ?? "sales",
): LeaderboardRepRow[] {
  if (mode === "performance") return board.performanceTop.slice(0, 3)
  if (lane === "finance") return financeDealsPvrField(board).slice(0, 3)
  return board.salesTop.slice(0, 3)
}

export function restOfField(
  rows: LeaderboardRepRow[],
  mode: "sales" | "performance",
  lane: LeaderboardLane = "sales",
): LeaderboardRepRow[] {
  return sortRoster(rows, mode, lane).slice(3)
}

export function financeDealsPvrBottom(rows: LeaderboardRepRow[], limit = 3): LeaderboardRepRow[] {
  return sortFinanceDealsPvr(rows).slice(-limit).reverse()
}

export function financeDealsPvrRank(
  board: Pick<PerformanceLeaderboard, "rows" | "salesTop" | "salesBottom" | "self">,
  personKey: string,
): number | null {
  const index = financeDealsPvrField(board).findIndex((row) => row.personKey === personKey)
  return index >= 0 ? index + 1 : null
}

export function laneBoardTitle(lane: LeaderboardLane): string {
  if (lane === "finance") return "F&I"
  if (lane === "online") return "Online Sales"
  return "In-Person Sales"
}

export function secondaryMetricLabel(lane: LeaderboardLane, row: LeaderboardRepRow): string | null {
  if (lane === "finance") {
    return financeDealsPvrCaption(row)
  }
  return formatMoney(row.revenue)
}

export function trackingLabel(status: TrackingStatus | undefined): string {
  if (status === "paused") return "Paused"
  if (status === "manual") return "Manual"
  if (status === "unavailable") return "Unavailable"
  if (status === "pending") return "Pending data"
  return "Live"
}

export function breakdownStatus(item: Pick<LeaderboardBreakdownItem, "status" | "trackingStatus">): TrackingStatus {
  return item.trackingStatus || item.status || "live"
}
