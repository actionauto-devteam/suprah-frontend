import {
  DEFAULT_WEIGHTS,
  formatPoints,
  type FinanceScoringWeights,
  type RuleMetaItem,
  type SalesScoringWeights,
  type ScoringWeights,
  type TrackingStatus,
} from "@/lib/sales-finance-leaderboard"

export type PlaybookRow = {
  key?: string
  label: string
  points: string
  status: TrackingStatus
  note?: string
}

export type PlaybookSection = {
  title: string
  rows: PlaybookRow[]
}

export type RecognitionTier = {
  title: string
  cadence: string
  items: string[]
}

function pts(value: number): string {
  return `${formatPoints(value)} pts`
}

function applyRuleMeta(rows: PlaybookRow[], ruleMeta: RuleMetaItem[] | undefined, lane: "sales" | "finance"): PlaybookRow[] {
  if (!ruleMeta?.length) return rows
  const byKey = new Map(ruleMeta.filter((item) => item.lane === lane).map((item) => [item.key, item]))
  return rows.map((row) => {
    const meta = row.key ? byKey.get(row.key) : undefined
    if (!meta) return row
    return {
      ...row,
      status: meta.trackingStatus,
      note: meta.detail || row.note,
    }
  })
}

export function salesPlaybook(
  weights: SalesScoringWeights = DEFAULT_WEIGHTS.sales,
  ruleMeta?: RuleMetaItem[],
): PlaybookSection[] {
  const sections: PlaybookSection[] = [
    {
      title: "Close the deal",
      rows: [
        { key: "inStoreRetailSale", label: "In-store retail sale", points: pts(weights.inStoreRetailSale), status: "live", note: "Split deals earn half (+7.5) each" },
        { key: "onlineApptSet", label: "Online appointment setter", points: `${pts(weights.onlineApptSet)} set + ${pts(weights.onlineApptSold)} sold`, status: "live", note: "No profit points. Focus on volume, shows, and service." },
      ],
    },
    {
      title: "Stack bonus points",
      rows: [
        { key: "speedToLeadUnder10Min", label: "Speed to lead, under 10 min", points: pts(weights.speedToLeadUnder10Min), status: "live" },
        { key: "apptShow", label: "Appointment show", points: pts(weights.apptShow), status: "live" },
        { key: "doubleConfirmAppt", label: "Double-confirm appointment", points: pts(weights.doubleConfirmAppt), status: "live" },
        { key: "agedUnit60To89", label: "Aged unit, 60–89 days", points: pts(weights.agedUnit60To89), status: "live" },
        { key: "agedUnit90Plus", label: "Aged unit, 90+ days", points: pts(weights.agedUnit90Plus), status: "live" },
        { key: "review5Star", label: "5-star review", points: pts(weights.review5Star), status: "live", note: `${pts(weights.review5StarNamedBonus)} extra if named` },
        { key: "review4Star", label: "4-star review", points: pts(weights.review4Star), status: "live" },
        { key: "dailyHustleCap", label: "Daily hustle: calls, texts, conversion", points: `up to ${pts(weights.dailyHustleCap)}`, status: "live" },
      ],
    },
    {
      title: "Watch out",
      rows: [
        { key: "carUnwind", label: "Car unwind", points: pts(weights.carUnwind), status: "live" },
        { key: "negativeReview1Star", label: "Negative review, 1-star", points: pts(weights.negativeReview1Star), status: "live", note: `${pts(weights.negativeReviewNamedExtra)} extra if named` },
        { key: "negativeReview2Star", label: "Negative review, 2-star", points: pts(weights.negativeReview2Star), status: "live", note: `${pts(weights.negativeReviewNamedExtra)} extra if named` },
        { key: "unworkedLeadPenalty", label: "Unworked leads / lead gobbler", points: pts(weights.unworkedLeadPenalty), status: "live" },
      ],
    },
  ]
  return sections.map((section) => ({ ...section, rows: applyRuleMeta(section.rows, ruleMeta, "sales") }))
}

export function financePlaybook(
  weights: FinanceScoringWeights = DEFAULT_WEIGHTS.finance,
  dealDeskPenaltiesPaused = DEFAULT_WEIGHTS.dealDeskPenaltiesPaused,
  ruleMeta?: RuleMetaItem[],
): PlaybookSection[] {
  const penaltyStatus: TrackingStatus = dealDeskPenaltiesPaused ? "paused" : "live"
  const sections: PlaybookSection[] = [
    {
      title: "Deal structure",
      rows: [
        { key: "retailDealClosed", label: "Retail deal closed", points: pts(weights.retailDealClosed), status: "live" },
        { key: "financedThroughUs", label: "Financed through us", points: pts(weights.financedThroughUs), status: "live" },
        { key: "cashDeal", label: "Cash deal", points: pts(weights.cashDeal), status: "live" },
        { key: "cashPlusBackendBonus", label: "Cash + backend", points: pts(weights.cashPlusBackendBonus), status: "live" },
        { key: "outOfStateFinancedBonus", label: "Out-of-state financed", points: pts(weights.outOfStateFinancedBonus), status: "live" },
      ],
    },
    {
      title: "Big backend and hustle",
      rows: [
        { key: "backendNetPer1000", label: "Backend profit vs cost", points: `${pts(weights.backendNetPer1000)} per $1,000 net`, status: "live" },
        { key: "avgBackendPer100Pvr", label: "Average backend (PVR)", points: `${pts(weights.avgBackendPer100Pvr)} per $100 PVR`, status: "live" },
        { key: "dealDeskCloseRatePerPct", label: "Deal Desk close rate", points: `${pts(weights.dealDeskCloseRatePerPct)} per 1%, up to ${pts(weights.dealDeskCloseRateCap)}`, status: penaltyStatus },
        { key: "fastDeskTurnaround", label: "Fast desk turnaround", points: pts(weights.fastDeskTurnaround), status: "live" },
        { key: "hireAndRetain60Days", label: "Hire and retain, 60+ days", points: pts(weights.hireAndRetain60Days), status: "manual" },
      ],
    },
    {
      title: "Protect the deal",
      rows: [
        { key: "frontEndDiscount", label: "Front-end discount", points: pts(weights.frontEndDiscount), status: penaltyStatus },
        { key: "weOweWritten", label: "We Owe written", points: pts(weights.weOweWritten), status: "unavailable" },
        { key: "carUnwind", label: "Car unwind", points: pts(weights.carUnwind), status: "live" },
        { key: "negativeReview1Star", label: "Negative review, 1-star", points: pts(weights.negativeReview1Star), status: "live", note: `${pts(weights.negativeReviewNamedExtra)} extra if named` },
        { key: "negativeReview2Star", label: "Negative review, 2-star", points: pts(weights.negativeReview2Star), status: "live", note: `${pts(weights.negativeReviewNamedExtra)} extra if named` },
      ],
    },
  ]
  return sections.map((section) => ({ ...section, rows: applyRuleMeta(section.rows, ruleMeta, "finance") }))
}

export const RECOGNITION_TIERS: RecognitionTier[] = [
  {
    title: "Weekly #1",
    cadence: "Each week",
    items: [
      "In-store: Gold #1 pin, VIP parking, weekend demo pass",
      "Online: team treat for the weekly leader",
    ],
  },
  {
    title: "Monthly champs",
    cadence: "Month close",
    items: [
      "Sales and F&I champions",
      "Biggest climber recognition",
    ],
  },
  {
    title: "Monthly Online Team",
    cadence: "Month close",
    items: ["Online #1 and #2"],
  },
  {
    title: "Quarterly",
    cadence: "Quarter close",
    items: ["Getaway or custom watch for quarterly leaders"],
  },
  {
    title: "Annual President's Club",
    cadence: "Year close",
    items: ["Top sales and top F&I of the year"],
  },
]

export function playbookFromWeights(weights: ScoringWeights, ruleMeta?: RuleMetaItem[]) {
  return {
    sales: salesPlaybook(weights.sales, ruleMeta),
    finance: financePlaybook(weights.finance, weights.dealDeskPenaltiesPaused, ruleMeta),
    recognition: RECOGNITION_TIERS,
  }
}
