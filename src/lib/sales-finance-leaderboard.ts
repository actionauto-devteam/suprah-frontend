export type LeaderboardLane = "sales" | "finance"
export type LeaderboardPeriodKey = "today" | "week_to_date" | "month_to_date" | "last_month"
export type TrackingStatus = "live" | "paused" | "pending"

export type SalesScoringWeights = {
  inStoreRetailSale: number
  splitDealShare: number
  onlineApptSet: number
  onlineApptSold: number
  speedToLead: number
  appointmentShow: number
  doubleConfirmAppt: number
  agedUnit6089: number
  agedUnit90: number
  reviewFiveStar: number
  reviewFiveStarNamed: number
  reviewFourStar: number
  dailyHustleCap: number
  carUnwind: number
  negativeReviewOneStar: number
  negativeReviewTwoStar: number
  negativeReviewNamed: number
  unworkedLeadsMin: number
  unworkedLeadsMax: number
}

export type FinanceScoringWeights = {
  retailDealClosed: number
  financedThroughUs: number
  cashDeal: number
  cashPlusBackend: number
  outOfStateFinanced: number
  backendPer1000: number
  avgBackendPer100: number
  dealDeskCloseRatePerPercent: number
  dealDeskCloseRateCap: number
  fastDeskTurnaround: number
  hireRetain60Days: number
  frontEndDiscount: number
  weOweWritten: number
  carUnwind: number
  negativeReviewOneStar: number
  negativeReviewTwoStar: number
  negativeReviewNamed: number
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
}

export type LeaderboardRepRow = {
  personKey: string
  name: string
  avatarUrl: string
  roleLabel: string
  department: string
  stores: LeaderboardStoreShare[]
  primaryMetric: number
  units: number
  rawDeals: number
  revenue: number | null
  backendTotal: number | null
  avgBackendPerDeal: number | null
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
}

export const PERFORMANCE_PATH = "/api/analytics/leaderboard/performance"
export const SETTINGS_PATH = "/api/analytics/leaderboard/settings"
export const STANDINGS_CAPTION = "3 PM MT standings"

export const BOARD_PERIODS: Array<{ key: LeaderboardPeriodKey; label: string }> = [
  { key: "today", label: "Daily" },
  { key: "week_to_date", label: "Weekly" },
  { key: "month_to_date", label: "Monthly" },
  { key: "last_month", label: "Last Month" },
]

export const DEFAULT_PERIOD: LeaderboardPeriodKey = "month_to_date"
export const DEFAULT_STORE = "all"
export const DEFAULT_LANE: LeaderboardLane = "sales"

export const FALLBACK_SALES_STORES: Array<{ code: string; label: string }> = [
  { code: "all", label: "All" },
  { code: "orem", label: "Orem" },
  { code: "lehi", label: "Lehi" },
  { code: "online", label: "Online" },
]

export const FALLBACK_FINANCE_STORES: Array<{ code: string; label: string }> = [
  { code: "all", label: "All" },
  { code: "orem", label: "Orem" },
  { code: "lehi", label: "Lehi" },
]

export const DEFAULT_WEIGHTS: ScoringWeights = {
  sales: {
    inStoreRetailSale: 15,
    splitDealShare: 7.5,
    onlineApptSet: 2,
    onlineApptSold: 13,
    speedToLead: 3,
    appointmentShow: 2,
    doubleConfirmAppt: 2,
    agedUnit6089: 3,
    agedUnit90: 5,
    reviewFiveStar: 5,
    reviewFiveStarNamed: 3,
    reviewFourStar: 2,
    dailyHustleCap: 80,
    carUnwind: -20,
    negativeReviewOneStar: -10,
    negativeReviewTwoStar: -5,
    negativeReviewNamed: -5,
    unworkedLeadsMin: -15,
    unworkedLeadsMax: -25,
  },
  finance: {
    retailDealClosed: 5,
    financedThroughUs: 4,
    cashDeal: 2,
    cashPlusBackend: 5,
    outOfStateFinanced: 5,
    backendPer1000: 3,
    avgBackendPer100: 1,
    dealDeskCloseRatePerPercent: 1,
    dealDeskCloseRateCap: 30,
    fastDeskTurnaround: 10,
    hireRetain60Days: 10,
    frontEndDiscount: -2,
    weOweWritten: -2,
    carUnwind: -20,
    negativeReviewOneStar: -10,
    negativeReviewTwoStar: -5,
    negativeReviewNamed: -5,
  },
  dealDeskPenaltiesPaused: true,
}

export const SALES_WEIGHT_FIELDS: Array<{
  key: keyof SalesScoringWeights
  label: string
  hint: string
}> = [
  { key: "inStoreRetailSale", label: "In-store retail sale", hint: "Split deals use the split share for each salesperson." },
  { key: "splitDealShare", label: "Split deal share", hint: "Each salesperson on a split retail deal." },
  { key: "onlineApptSet", label: "Online appointment set", hint: "Online setter credit when the appointment is booked." },
  { key: "onlineApptSold", label: "Online appointment sold", hint: "Added when that online appointment sells. No profit points." },
  { key: "speedToLead", label: "Speed to lead", hint: "First touch under 10 minutes." },
  { key: "appointmentShow", label: "Appointment show", hint: "Online and in-store shows." },
  { key: "doubleConfirmAppt", label: "Double-confirm appointment", hint: "Confirmed twice before the visit." },
  { key: "agedUnit6089", label: "Aged unit 60–89 days", hint: "Bonus for selling an aged unit." },
  { key: "agedUnit90", label: "Aged unit 90+ days", hint: "Bonus for selling a 90+ day unit." },
  { key: "reviewFiveStar", label: "5-star review", hint: "Posted 5-star review." },
  { key: "reviewFiveStarNamed", label: "Named 5-star extra", hint: "Extra points when the 5-star review names the rep." },
  { key: "reviewFourStar", label: "4-star review", hint: "Posted 4-star review." },
  { key: "dailyHustleCap", label: "Daily hustle cap", hint: "Calls, texts, and conversion, up to this daily max." },
  { key: "carUnwind", label: "Car unwind", hint: "Deduction when a delivered deal unwinds." },
  { key: "negativeReviewOneStar", label: "1-star review", hint: "Deduction for a 1-star review." },
  { key: "negativeReviewTwoStar", label: "2-star review", hint: "Deduction for a 2-star review." },
  { key: "negativeReviewNamed", label: "Named negative extra", hint: "Extra deduction when a negative review names the rep." },
  { key: "unworkedLeadsMin", label: "Unworked leads minimum", hint: "Smallest lead-gobbler deduction." },
  { key: "unworkedLeadsMax", label: "Unworked leads maximum", hint: "Largest lead-gobbler deduction." },
]

export const FINANCE_WEIGHT_FIELDS: Array<{
  key: keyof FinanceScoringWeights
  label: string
  hint: string
}> = [
  { key: "retailDealClosed", label: "Retail deal closed", hint: "Each retail deal closed." },
  { key: "financedThroughUs", label: "Financed through us", hint: "Deal financed in-house." },
  { key: "cashDeal", label: "Cash deal", hint: "Cash retail deal." },
  { key: "cashPlusBackend", label: "Cash + backend bonus", hint: "Cash deal that still carries backend." },
  { key: "outOfStateFinanced", label: "Out-of-state financed", hint: "Bonus for out-of-state financing." },
  { key: "backendPer1000", label: "Backend per $1,000 net", hint: "Backend profit versus cost." },
  { key: "avgBackendPer100", label: "Average backend per $100 PVR", hint: "PVR contribution." },
  { key: "dealDeskCloseRatePerPercent", label: "Deal Desk close rate per 1%", hint: "Paused while Deal Desk penalties are paused." },
  { key: "dealDeskCloseRateCap", label: "Deal Desk close rate cap", hint: "Maximum close-rate points." },
  { key: "fastDeskTurnaround", label: "Fast desk turnaround", hint: "Deal structured quickly." },
  { key: "hireRetain60Days", label: "Hire and retain 60+ days", hint: "Retention bonus." },
  { key: "frontEndDiscount", label: "Front-end discount", hint: "Paused while Deal Desk penalties are paused." },
  { key: "weOweWritten", label: "We Owe written", hint: "Paused while Deal Desk penalties are paused." },
  { key: "carUnwind", label: "Car unwind", hint: "Deduction when a delivered deal unwinds." },
  { key: "negativeReviewOneStar", label: "1-star review", hint: "Deduction for a 1-star review." },
  { key: "negativeReviewTwoStar", label: "2-star review", hint: "Deduction for a 2-star review." },
  { key: "negativeReviewNamed", label: "Named negative extra", hint: "Extra deduction when a negative review names the finance manager." },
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

const STORE_ORDER = ["all", "orem", "lehi", "online"]

export function isLane(value: unknown): value is LeaderboardLane {
  return value === "sales" || value === "finance"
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

export function storeLabel(code: string, fallback?: string): string {
  const normalized = normalizeStoreCode(code)
  if (normalized === "all") return "All"
  if (normalized === "online") return "Online"
  if (normalized === "lehi") return "Lehi"
  if (normalized === "orem") return "Orem"
  return fallback?.trim() || code
}

export function storePills(
  lane: LeaderboardLane,
  stores: Array<{ code?: string; label?: string }> | null | undefined,
): Array<{ code: string; label: string }> {
  const fallback = lane === "finance" ? FALLBACK_FINANCE_STORES : FALLBACK_SALES_STORES
  const seen = new Set<string>()
  const pills: Array<{ code: string; label: string }> = []
  const source = stores?.length ? [{ code: "all", label: "All" }, ...stores] : fallback
  for (const store of source) {
    const code = normalizeStoreCode(store.code || store.label)
    if (!code || seen.has(code)) continue
    if (lane === "finance" && code === "online") continue
    seen.add(code)
    pills.push({ code, label: storeLabel(code, store.label) })
  }
  for (const store of fallback) {
    if (!seen.has(store.code)) {
      seen.add(store.code)
      pills.push(store)
    }
  }
  return pills.sort((a, b) => {
    const left = STORE_ORDER.indexOf(a.code)
    const right = STORE_ORDER.indexOf(b.code)
    return (left === -1 ? 99 : left) - (right === -1 ? 99 : right)
  })
}

export function formatUnits(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—"
  const rounded = Math.round(value * 10) / 10
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
  return `${text} ${rounded === 1 ? "unit" : "units"}`
}

export function formatLaneVolume(lane: LeaderboardLane, value: number | null | undefined): string {
  if (lane !== "finance") return formatUnits(value)
  if (value === null || value === undefined || !Number.isFinite(value)) return "—"
  const rounded = Math.round(value * 10) / 10
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
  return `${text} ${rounded === 1 ? "deal" : "deals"}`
}

export function formatMoney(value: number | null | undefined): string | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })
}

export function formatScore(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—"
  const rounded = Math.round(value * 10) / 10
  return `${Number.isInteger(rounded) ? rounded.toLocaleString("en-US") : rounded.toFixed(1)} pts`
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

export function comparePerformance(a: LeaderboardRepRow, b: LeaderboardRepRow): number {
  if (b.score !== a.score) return b.score - a.score
  if (b.units !== a.units) return b.units - a.units
  const revenueA = a.revenue ?? Number.NEGATIVE_INFINITY
  const revenueB = b.revenue ?? Number.NEGATIVE_INFINITY
  if (revenueB !== revenueA) return revenueB - revenueA
  return a.name.localeCompare(b.name, "en", { sensitivity: "base" })
}

export function sortRoster(rows: LeaderboardRepRow[], mode: "sales" | "performance"): LeaderboardRepRow[] {
  return [...rows].sort(mode === "sales" ? compareSales : comparePerformance)
}

export function topBreakdownBadges(row: LeaderboardRepRow, limit = 3): LeaderboardBreakdownItem[] {
  return [...row.breakdown]
    .filter((item) => item.points !== 0 && item.status !== "paused")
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

export function normalizeWeights(input: unknown): ScoringWeights {
  const source = (input && typeof input === "object" ? input : {}) as Record<string, unknown>
  const sales = (source.sales && typeof source.sales === "object" ? source.sales : {}) as Record<string, unknown>
  const finance = (source.finance && typeof source.finance === "object" ? source.finance : {}) as Record<string, unknown>
  const paused = source.dealDeskPenaltiesPaused
  return {
    sales: {
      inStoreRetailSale: readNumber(sales, ["inStoreRetailSale", "soldUnit"], DEFAULT_WEIGHTS.sales.inStoreRetailSale),
      splitDealShare: readNumber(sales, ["splitDealShare"], DEFAULT_WEIGHTS.sales.splitDealShare),
      onlineApptSet: readNumber(sales, ["onlineApptSet", "apptBooked"], DEFAULT_WEIGHTS.sales.onlineApptSet),
      onlineApptSold: readNumber(sales, ["onlineApptSold"], DEFAULT_WEIGHTS.sales.onlineApptSold),
      speedToLead: readNumber(sales, ["speedToLead"], DEFAULT_WEIGHTS.sales.speedToLead),
      appointmentShow: readNumber(sales, ["appointmentShow", "apptCompleted"], DEFAULT_WEIGHTS.sales.appointmentShow),
      doubleConfirmAppt: readNumber(sales, ["doubleConfirmAppt"], DEFAULT_WEIGHTS.sales.doubleConfirmAppt),
      agedUnit6089: readNumber(sales, ["agedUnit6089"], DEFAULT_WEIGHTS.sales.agedUnit6089),
      agedUnit90: readNumber(sales, ["agedUnit90"], DEFAULT_WEIGHTS.sales.agedUnit90),
      reviewFiveStar: readNumber(sales, ["reviewFiveStar"], DEFAULT_WEIGHTS.sales.reviewFiveStar),
      reviewFiveStarNamed: readNumber(sales, ["reviewFiveStarNamed"], DEFAULT_WEIGHTS.sales.reviewFiveStarNamed),
      reviewFourStar: readNumber(sales, ["reviewFourStar"], DEFAULT_WEIGHTS.sales.reviewFourStar),
      dailyHustleCap: readNumber(sales, ["dailyHustleCap", "activityDailyCap"], DEFAULT_WEIGHTS.sales.dailyHustleCap),
      carUnwind: readNumber(sales, ["carUnwind"], DEFAULT_WEIGHTS.sales.carUnwind),
      negativeReviewOneStar: readNumber(sales, ["negativeReviewOneStar"], DEFAULT_WEIGHTS.sales.negativeReviewOneStar),
      negativeReviewTwoStar: readNumber(sales, ["negativeReviewTwoStar"], DEFAULT_WEIGHTS.sales.negativeReviewTwoStar),
      negativeReviewNamed: readNumber(sales, ["negativeReviewNamed"], DEFAULT_WEIGHTS.sales.negativeReviewNamed),
      unworkedLeadsMin: readNumber(sales, ["unworkedLeadsMin"], DEFAULT_WEIGHTS.sales.unworkedLeadsMin),
      unworkedLeadsMax: readNumber(sales, ["unworkedLeadsMax"], DEFAULT_WEIGHTS.sales.unworkedLeadsMax),
    },
    finance: {
      retailDealClosed: readNumber(finance, ["retailDealClosed", "dealStructured"], DEFAULT_WEIGHTS.finance.retailDealClosed),
      financedThroughUs: readNumber(finance, ["financedThroughUs", "signedOrFundedDeal"], DEFAULT_WEIGHTS.finance.financedThroughUs),
      cashDeal: readNumber(finance, ["cashDeal"], DEFAULT_WEIGHTS.finance.cashDeal),
      cashPlusBackend: readNumber(finance, ["cashPlusBackend"], DEFAULT_WEIGHTS.finance.cashPlusBackend),
      outOfStateFinanced: readNumber(finance, ["outOfStateFinanced"], DEFAULT_WEIGHTS.finance.outOfStateFinanced),
      backendPer1000: readNumber(finance, ["backendPer1000"], DEFAULT_WEIGHTS.finance.backendPer1000),
      avgBackendPer100: readNumber(finance, ["avgBackendPer100", "backendPer500"], DEFAULT_WEIGHTS.finance.avgBackendPer100),
      dealDeskCloseRatePerPercent: readNumber(finance, ["dealDeskCloseRatePerPercent"], DEFAULT_WEIGHTS.finance.dealDeskCloseRatePerPercent),
      dealDeskCloseRateCap: readNumber(finance, ["dealDeskCloseRateCap"], DEFAULT_WEIGHTS.finance.dealDeskCloseRateCap),
      fastDeskTurnaround: readNumber(finance, ["fastDeskTurnaround", "fastTurnBonus"], DEFAULT_WEIGHTS.finance.fastDeskTurnaround),
      hireRetain60Days: readNumber(finance, ["hireRetain60Days"], DEFAULT_WEIGHTS.finance.hireRetain60Days),
      frontEndDiscount: readNumber(finance, ["frontEndDiscount"], DEFAULT_WEIGHTS.finance.frontEndDiscount),
      weOweWritten: readNumber(finance, ["weOweWritten"], DEFAULT_WEIGHTS.finance.weOweWritten),
      carUnwind: readNumber(finance, ["carUnwind"], DEFAULT_WEIGHTS.finance.carUnwind),
      negativeReviewOneStar: readNumber(finance, ["negativeReviewOneStar"], DEFAULT_WEIGHTS.finance.negativeReviewOneStar),
      negativeReviewTwoStar: readNumber(finance, ["negativeReviewTwoStar"], DEFAULT_WEIGHTS.finance.negativeReviewTwoStar),
      negativeReviewNamed: readNumber(finance, ["negativeReviewNamed"], DEFAULT_WEIGHTS.finance.negativeReviewNamed),
    },
    dealDeskPenaltiesPaused: typeof paused === "boolean" ? paused : DEFAULT_WEIGHTS.dealDeskPenaltiesPaused,
  }
}

export function salesFormulaPreview(weights: SalesScoringWeights): string {
  return [
    `${weights.inStoreRetailSale} in-store sale`,
    `${weights.splitDealShare} split share`,
    `${weights.onlineApptSet}+${weights.onlineApptSold} online set/sold`,
    `${weights.speedToLead} speed to lead`,
    `${weights.appointmentShow} show`,
    `${weights.doubleConfirmAppt} double-confirm`,
    `${weights.agedUnit6089}/${weights.agedUnit90} aged units`,
    `reviews ${weights.reviewFiveStar}/${weights.reviewFourStar}`,
    `hustle up to ${weights.dailyHustleCap}`,
    `unwind ${weights.carUnwind}`,
  ].join(" · ")
}

export function financeFormulaPreview(weights: FinanceScoringWeights): string {
  return [
    `${weights.retailDealClosed} retail closed`,
    `${weights.financedThroughUs} financed`,
    `${weights.cashDeal} cash`,
    `+${weights.cashPlusBackend} cash/backend`,
    `${weights.backendPer1000} per $1,000 backend`,
    `${weights.avgBackendPer100} per $100 PVR`,
    `close rate up to ${weights.dealDeskCloseRateCap}`,
    `${weights.fastDeskTurnaround} fast turn`,
    `unwind ${weights.carUnwind}`,
  ].join(" · ")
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

function asStatus(value: unknown): TrackingStatus | undefined {
  return value === "live" || value === "paused" || value === "pending" ? value : undefined
}

function normalizeStoreShare(input: unknown): LeaderboardStoreShare | null {
  if (!input || typeof input !== "object") return null
  const row = input as Record<string, unknown>
  const code = normalizeStoreCode(row.code || row.label)
  if (!code || code === "all") return null
  return {
    code,
    label: storeLabel(code, asString(row.label)),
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
      status: asStatus(row.status),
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
    backendTotal: asNullableNumber(row.backendTotal),
    avgBackendPerDeal: asNullableNumber(row.avgBackendPerDeal),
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
  const code = normalizeStoreCode(row.code || row.label)
  if (!code || code === "all") return null
  return {
    code,
    label: storeLabel(code, asString(row.label)),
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
    places: asNullableNumber(row.places ?? row.climb),
  }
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
    storeFilter: normalizeStoreCode(row.storeFilter || DEFAULT_STORE),
    stores,
    totals: {
      units: asNumber(totals.units),
      revenue: asNullableNumber(totals.revenue),
      backendTotal: asNullableNumber(totals.backendTotal),
      avgBackendPerDeal: asNullableNumber(totals.avgBackendPerDeal),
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
  }
}

export function boardHasActivity(board: PerformanceLeaderboard): boolean {
  return board.totals.units > 0 || board.totals.activeRepCount > 0 || board.salesTop.length > 0 || Boolean(board.self)
}

export function laneSalesTitle(lane: LeaderboardLane): string {
  return lane === "finance" ? "Deals & PVR" : "Sales"
}

export function laneBoardTitle(lane: LeaderboardLane): string {
  return lane === "finance" ? "F&I" : "Sales & Online"
}

export function secondaryMetricLabel(lane: LeaderboardLane, row: LeaderboardRepRow): string | null {
  if (lane === "finance") {
    const avg = formatMoney(row.avgBackendPerDeal)
    if (avg) return `${avg} PVR`
    return formatMoney(row.backendTotal)
  }
  return formatMoney(row.revenue)
}

export function trackingLabel(status: TrackingStatus | undefined): string {
  if (status === "paused") return "Paused"
  if (status === "pending") return "Pending data"
  return "Live"
}
