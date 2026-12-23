import {
  DEFAULT_WEIGHTS,
  formatPoints,
  type FinanceScoringWeights,
  type SalesScoringWeights,
  type ScoringWeights,
  type TrackingStatus,
} from "@/lib/sales-finance-leaderboard"

export type PlaybookRow = {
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

export function salesPlaybook(weights: SalesScoringWeights = DEFAULT_WEIGHTS.sales): PlaybookSection[] {
  return [
    {
      title: "Close the deal",
      rows: [
        { label: "In-store retail sale", points: pts(weights.inStoreRetailSale), status: "live", note: `Split deal ${pts(weights.splitDealShare)} each` },
        { label: "Online appointment setter", points: `${pts(weights.onlineApptSet)} set + ${pts(weights.onlineApptSold)} sold`, status: "live", note: "No profit points. Focus on volume, shows, and service." },
      ],
    },
    {
      title: "Stack bonus points",
      rows: [
        { label: "Speed to lead, under 10 min", points: pts(weights.speedToLead), status: "live" },
        { label: "Appointment show", points: pts(weights.appointmentShow), status: "live" },
        { label: "Double-confirm appointment", points: pts(weights.doubleConfirmAppt), status: "live" },
        { label: "Aged unit, 60–89 days", points: pts(weights.agedUnit6089), status: "live" },
        { label: "Aged unit, 90+ days", points: pts(weights.agedUnit90), status: "live" },
        { label: "5-star review", points: pts(weights.reviewFiveStar), status: "live", note: `${pts(weights.reviewFiveStarNamed)} extra if named` },
        { label: "4-star review", points: pts(weights.reviewFourStar), status: "live" },
        { label: "Daily hustle: calls, texts, conversion", points: `up to ${pts(weights.dailyHustleCap)}`, status: "live" },
      ],
    },
    {
      title: "Watch out",
      rows: [
        { label: "Car unwind", points: pts(weights.carUnwind), status: "live" },
        { label: "Negative review, 1-star", points: pts(weights.negativeReviewOneStar), status: "live", note: `${pts(weights.negativeReviewNamed)} extra if named` },
        { label: "Negative review, 2-star", points: pts(weights.negativeReviewTwoStar), status: "live", note: `${pts(weights.negativeReviewNamed)} extra if named` },
        { label: "Unworked leads / lead gobbler", points: `${weights.unworkedLeadsMin} to ${weights.unworkedLeadsMax} pts`, status: "pending" },
      ],
    },
  ]
}

export function financePlaybook(
  weights: FinanceScoringWeights = DEFAULT_WEIGHTS.finance,
  dealDeskPenaltiesPaused = DEFAULT_WEIGHTS.dealDeskPenaltiesPaused,
): PlaybookSection[] {
  const penaltyStatus: TrackingStatus = dealDeskPenaltiesPaused ? "paused" : "live"
  return [
    {
      title: "Deal structure",
      rows: [
        { label: "Retail deal closed", points: pts(weights.retailDealClosed), status: "live" },
        { label: "Financed through us", points: pts(weights.financedThroughUs), status: "live" },
        { label: "Cash deal", points: pts(weights.cashDeal), status: "live" },
        { label: "Cash + backend", points: pts(weights.cashPlusBackend), status: "live", note: "Out-of-state financed" },
        { label: "Out-of-state financed", points: pts(weights.outOfStateFinanced), status: "live" },
      ],
    },
    {
      title: "Big backend and hustle",
      rows: [
        { label: "Backend profit vs cost", points: `${pts(weights.backendPer1000)} per $1,000 net`, status: "live" },
        { label: "Average backend (PVR)", points: `${pts(weights.avgBackendPer100)} per $100 PVR`, status: "live" },
        { label: "Deal Desk close rate", points: `${pts(weights.dealDeskCloseRatePerPercent)} per 1%, up to ${pts(weights.dealDeskCloseRateCap)}`, status: penaltyStatus },
        { label: "Fast desk turnaround", points: pts(weights.fastDeskTurnaround), status: "live" },
        { label: "Hire and retain, 60+ days", points: pts(weights.hireRetain60Days), status: "pending" },
      ],
    },
    {
      title: "Protect the deal",
      rows: [
        { label: "Front-end discount", points: pts(weights.frontEndDiscount), status: penaltyStatus },
        { label: "We Owe written", points: pts(weights.weOweWritten), status: penaltyStatus },
        { label: "Car unwind", points: pts(weights.carUnwind), status: "live" },
        { label: "Negative review, 1-star", points: pts(weights.negativeReviewOneStar), status: "live", note: `${pts(weights.negativeReviewNamed)} extra if named` },
        { label: "Negative review, 2-star", points: pts(weights.negativeReviewTwoStar), status: "live", note: `${pts(weights.negativeReviewNamed)} extra if named` },
      ],
    },
  ]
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

export function playbookFromWeights(weights: ScoringWeights) {
  return {
    sales: salesPlaybook(weights.sales),
    finance: financePlaybook(weights.finance, weights.dealDeskPenaltiesPaused),
    recognition: RECOGNITION_TIERS,
  }
}
