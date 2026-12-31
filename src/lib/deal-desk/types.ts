import type { SignedConfirmation } from './signedConfirm';
export type DealStage =
  | 'draft'
  | 'submitted'
  | 'picked_up'
  | 'processing'
  | 'needs_info'
  | 'structured'
  | 'ready_for_fi'
  | 'offered'
  | 'working'
  | 'in_fi'
  | 'follow_up'
  | 'signed'
  | 'funded'
  | 'cancelled';

export type DealSource = 'supra' | 'web' | 'crm' | 'dealerscloud' | (string & {});

export type DealClosedAs = 'declined' | 'sold';

export type DeclineReason = 'credit' | 'income' | 'customer' | 'other';

export interface DeadInfo {
  at: string;
  reason: string;
  /** The stage it goes back to when restored. */
  fromStage: DealStage;
  by: PersonRef | null;
}

export interface DuplicateInfo {
  at: string;
  reason?: string | null;
  keepDealId?: string;
  keepDealNumber: number;
  fromStage: DealStage;
  by: PersonRef | null;
  mergedThread?: boolean;
}

export interface ClosedDuplicateNote {
  dealId?: string;
  dealNumber: number;
  at: string;
  by: PersonRef | null;
  reason?: string | null;
}

export interface DealDeposit {
  amount?: number;
  method?: 'cash' | 'personal_check' | 'cashiers_check' | 'card' | 'ach' | 'other';
  note?: string;
  receivedAt?: string | null;
  receivedBy?: PersonRef | null;
}

export interface PersonRef {
  id?: string;
  name: string;
}

export type DcHandoffStatus = 'requested' | 'entered' | 'failed';

/** Person stamped on a DealersCloud handoff. Name can be missing on an older payload. */
export interface DcActor {
  id?: string;
  name?: string;
}

/**
 * DealersCloud entry request. The desk never calls DealersCloud — a person
 * (or a browser bot) types the entry sheet in. Sensitive fields are not part
 * of this shape.
 */
export interface DcHandoff {
  status: DcHandoffStatus | string;
  requestedBy?: DcActor | null;
  requestedAt?: string;
  snapshot?: Record<string, unknown>;
  fieldOrder?: string[];
  entrySheet?: string | null;
  dcDealId?: string | null;
  dcUrl?: string | null;
  note?: string | null;
  updatedBy?: DcActor | null;
  updatedAt?: string | null;
  history?: DcHandoffHistoryEntry[];
}

export interface DcHandoffHistoryEntry {
  status?: string;
  at?: string;
  by?: DcActor | null;
  note?: string | null;
  dcDealId?: string | null;
  dcUrl?: string | null;
}

export interface DealersCloudRef {
  dealId?: string | null;
  dealUrl?: string | null;
}

/** One row from GET /dc-handoffs. */
export interface DcHandoffListItem {
  dealId: string;
  dealNumber?: number | string | null;
  buyerName?: string | null;
  stock?: string | null;
  requestedAt?: string | null;
  status?: DcHandoffStatus | string | null;
  entrySheet?: string | null;
}

/** Another open deal already using this stock number. */
export interface DuplicateStockDeal {
  dealId: string;
  dealNumber: number;
  customerName?: string | null;
  salespersonName?: string | null;
  stage?: string | null;
}

/** GET /deals/stock-check. `enabled: false` means the desk should stay quiet. */
export interface StockCheckResult {
  enabled?: boolean;
  stockNumber?: string;
  duplicateStock?: DuplicateStockDeal[];
}

export type AutoAdvanceStatus = 'off' | 'paused' | 'waiting' | 'advancing' | 'ready' | 'stopped';

/** One reason auto-advance is holding. Labels come from the API. */
export interface AutoAdvanceHoldReason {
  code: string;
  label: string;
}

/** Visible auto-advance hold. Null / missing means the deal is not held. */
export interface AutoAdvanceHold {
  reasons: AutoAdvanceHoldReason[];
  at: string;
}

/** Lock set when a person moves the deal back, so auto-advance does not re-advance. */
export interface ManualMoveBack {
  at?: string;
  from?: string;
  to?: string;
  reason?: string;
  by?: PersonRef | null;
  clearedAt?: string | null;
}

/** Live auto-advance state on a deal, and the body of GET/POST …/auto-advance. */
export interface AutoAdvance {
  enabled?: boolean;
  paused?: boolean;
  status?: AutoAdvanceStatus | string;
  /** Chip text, e.g. "Auto: waiting on Driver's license". */
  label?: string;
  waitingOn?: string[];
  /** Present on GET/POST …/auto-advance. Absent on older deal payloads. */
  minReadiness?: number;
  /** Same hold as `autoAdvanceHold` on the deal. Present on GET …/auto-advance. */
  hold?: AutoAdvanceHold | null;
  /** Set after a manual move-back. Auto-advance stays held until it clears. */
  manualMoveBack?: ManualMoveBack | null;
}

export interface AutoAdvanceBlocker {
  code?: string;
  label?: string;
}

/** One automatic stage move. */
export interface AutoAdvanceMove {
  from?: string;
  to?: string;
  at?: string;
  by?: 'auto' | string;
  reasons?: string[];
  readiness?: number;
  lenderId?: string;
}

export interface SigningText {
  status?: 'pending' | 'sent' | string;
  body?: string;
  draftedAt?: string;
  sentAt?: string;
}

export interface AlternativeVehicle {
  stockNumber?: string;
  year?: number;
  make?: string;
  model?: string;
  price?: number;
  bodyStyle?: string;
}

export interface AlternativeOption {
  rank?: number;
  kind?: 'lender' | 'term' | 'down_payment' | 'co_signer' | 'inventory' | string;
  lender?: string;
  term?: number;
  rate?: number;
  payment?: number;
  down?: number;
  ltv?: number;
  amountFinanced?: number;
  approvalOdds?: number | string;
  gross?: number;
  /** Plain sentence describing what changed. */
  changed?: string;
  needsCoSigner?: boolean;
  vehicle?: AlternativeVehicle | null;
}

export interface DealAlternatives {
  generatedAt?: string;
  /** Machine codes such as no_lender, ltv_high, payment_target. */
  reasons?: string[];
  inputs?: Record<string, unknown>;
  options?: AlternativeOption[];
}


export interface DealSummary {
  id: string;
  dealNumber: number;
  source: DealSource;
  /**
   * Marketing / customer-journey source when the list payload includes it.
   * Older summaries omit this; the badge then uses worksheet.leadSource or `source`.
   */
  leadSource?: string | null;
  stage: DealStage;
  stageLabel: string;
  fmClock?: { remainingMinutes?: number; tone?: 'green' | 'yellow' | 'red'; paused?: boolean; overdue?: boolean; jasonFlag?: boolean; label?: string } | null;
  /** Present when this deal left the signed-in FM in the last 7 days. */
  fmClockMovedOff?: {
    at: string;
    toFm: { id: string | null; name: string | null };
    reason?: string;
  } | null;
  closedAs?: DealClosedAs | null;
  /** Set while the deal is marked Dead (on the Dead deals tab). */
  dead?: DeadInfo | null;
  /** Set while the deal is closed as a duplicate of another deal. */
  duplicateOf?: DuplicateInfo | null;
  /** On the kept deal: deals closed as its duplicates. */
  closedDuplicates?: ClosedDuplicateNote[];
  stageEnteredAt: string;
  customerName: string;
  vehicleLabel: string;
  stockNumber?: string | null;
  /**
   * Queue summaries and `deal:upsert` set this when the stock number is
   * already on another deal. Absent on older payloads — no badge then.
   */
  hasDuplicateStock?: boolean;
  /** Deal detail (and create / submit / start) include the other deals. Updates include it only when the stock number changed. */
  duplicateStock?: DuplicateStockDeal[];
  purchaseType?: 'cash' | 'finance' | 'purchase_contract';
  outOfState?: boolean;
  createdBy?: PersonRef | null;
  /** Present on some payloads; summaries usually send `salesperson.id`. */
  salespersonId?: string | null;
  salesperson: PersonRef | null;
  reviewer: PersonRef | null;
  financeManager: PersonRef | null;
  offer: { fmId?: string; fmName?: string; offeredAt?: string; expiresAt?: string; round?: number } | null;
  rotations: number;
  escalated: boolean;
  amountFinanced?: number;
  ltv?: number;
  dti?: number;
  pti?: number;
  readiness?: number;
  estPayment?: number;
  bestLender: { name: string; fit: string; rate?: number } | null;
  selectedLender?: { name: string; rate?: number; term?: number; payment?: number } | null;
  blockingFlags: number;
  warningFlags: number;
  /**
   * Soft cash-deal warnings. Missing on older payloads — no chip then.
   * These never block submit or F&I.
   */
  warnings?: { code: string; label?: string; message: string; blocksSubmit?: boolean; blocksFi?: boolean }[];
  docCount: number;
  /**
   * Present only while multi-trade is on. `value` is the credit: allowance
   * when that number is set (including 0), otherwise ACV.
   */
  trades?: DealTrade[];
  tradeCount?: number;
  tradeValue?: number;
  tradePayoff?: number;
  netTradeEquity?: number;
  /**
   * Present on a purchase-contract deal while that flag is on.
   * Rate, term, and payment are the recorded contract, not a lender quote.
   */
  contract?: {
    rate: number | null;
    term: number | null;
    monthlyPayment: number | null;
    downPayment: number | null;
    amountFinanced: number | null;
  };
  /** Set by the server. Absent on older payloads — the badge then uses `source`. */
  creditAppReceived?: boolean;
  /**
   * DealersCloud handoff. Missing when that flag is off (hide the UI).
   * Null means the deal has not been sent yet.
   */
  dcHandoff?: DcHandoff | null;
  /**
   * Auto-advance chip. Missing, `enabled: false`, or status `off` hides it.
   * Older payloads omit the object.
   */
  autoAdvance?: AutoAdvance | null;
  /**
   * Why auto-advance is holding. Null / missing hides the hold badge.
   * When set, the desk shows this instead of the usual auto-advance status.
   */
  autoAdvanceHold?: AutoAdvanceHold | null;
  /** Numeric DealersCloud deal number, once one has been recorded. */
  dcDealNumber?: number | null;
  /** FM confirmation recorded when the deal was marked Signed. Absent on older payloads. */
  signedConfirmation?: SignedConfirmation | null;
  /**
   * Set when the read-only DealersCloud closed-deals sync shows this open deal's
   * DC deal #, VIN or stock number as Contracted or Funded. Amber alert only.
   * Null when nothing matches; missing when the alert flag is off.
   */
  dcContractedAlert?: import('./dcContractedAlert').DcContractedAlert | null;
  /**
   * Set when DealersCloud disagrees with the desk on stock, cash vs finance,
   * or lender. Amber warning. Null when they agree; missing when the flag is off.
   */
  dcMismatchWarning?: import('./dcMismatchWarning').DcMismatchWarning | null;
  /**
   * The desk predicted a DealersCloud result and nobody has recorded it yet.
   * Missing or false hides the queue badge.
   */
  outcomePending?: boolean;
  /**
   * Server gap list. Each entry clears once that item is saved.
   * `blocksFi` items are still required before Structured / Ready for F&I / In F&I.
   */
  missingItems?: { code: string; label: string; blocksSubmit: boolean; blocksFi: boolean }[];
  /**
   * Submit completeness gaps. `{ code, label }[]`; `key` is accepted as an alias.
   * Absent on older payloads.
   */
  missing?: { code: string; label: string }[] | unknown;
  /** True when a deal already past Submitted is still missing gate items. */
  incomplete?: boolean;
  /** Set after a staff/manager submit override. Null when none. */
  submitOverride?: { reason?: string | null; at?: string | null; by?: PersonRef | null; missing?: unknown } | null;
  submittedAt?: string;
  createdAt: string;
  updatedAt: string;
  lastActivityAt?: string;
  /** Automated-text consent for this customer's phone. */
  smsConsent?: { status?: string | null; at?: string | null; source?: string | null } | null;
  /**
   * Set when this deal’s stock/VIN sold on another deal or left inventory.
   * Null when the flag is off or the unit is still available.
   */
  vehicleSold?: VehicleSoldFlag | null;
  /** Present while turn cars are on and the desk has computed options. */
  turnCar?: TurnCarState | null;
  /** Customer tapped “I like this one”. Does not change `vehicle`. */
  customerPick?: CustomerPick | null;
  /** Stage the deal left when it moved to Follow Up. Optional on older payloads. */
  followUpFromStatus?: DealStage | string | null;
  followUpAt?: string | null;
  followUpBy?: PersonRef | null;
  /** Staff view of the customer cars link. Token is never returned after create. */
  turnCarsLink?: TurnCarsLink | null;
}

export interface VehicleSoldFlag {
  stockNumber: string | null;
  vin: string | null;
  soldOnDealId: string | null;
  soldOnDealNumber: number | null;
  source: 'deal' | 'inventory' | 'dealerscloud' | string;
  at: string;
  resolvedAt: string | null;
}

export interface TurnCarOriginalVehicle {
  stockNumber?: string | null;
  vin?: string | null;
  year?: number | null;
  make?: string | null;
  model?: string | null;
  trim?: string | null;
  price?: number | null;
}

export interface TurnCarState {
  originalVehicle?: TurnCarOriginalVehicle | null;
  chosenVehicleId?: string | null;
  optionsCount?: number;
  chosenAt?: string | null;
  chosenBy?: PersonRef | null;
  source?: 'staff' | 'customer_pick' | string | null;
  sold?: boolean | null;
}

export interface CustomerPick {
  vehicleId: string;
  at: string | null;
}

export interface TurnCarsLink {
  active: boolean;
  expiresAt?: string | null;
  revokedAt?: string | null;
  showRates: boolean;
  showCreditDetails: boolean;
  views: number;
  firstViewedAt?: string | null;
  lastViewedAt?: string | null;
  shareMethod?: 'text' | 'copy' | 'in_person' | null;
  sharedAt?: string | null;
  version?: number;
  updatedAt?: string | null;
}

export interface DealTrade {
  id: string | null;
  index: number;
  label: string;
  vin: string | null;
  year: number | null;
  make: string | null;
  model: string | null;
  trim: string | null;
  color: string | null;
  mileage: number | null;
  acv: number | null;
  allowance: number | null;
  /** Credit in the total: allowance when set (including 0), otherwise ACV. */
  value: number;
  desiredValue: number | null;
  payoff: number | null;
  payoffPerDiem: number | null;
  payoffGoodThrough: string | null;
  lienholder: string | null;
}

export interface DealFlag {
  level: 'block' | 'warn' | 'info';
  code: string;
  message: string;
}

export interface LenderMatch {
  lenderId?: string;
  name: string;
  type?: string;
  fit: 'strong' | 'good' | 'stretch' | 'fail';
  score: number;
  rate?: number;
  rateMax?: number;
  term?: number;
  payment?: number;
  dti?: number;
  pti?: number;
  reasons: string[];
  partnerKey?: string;
  tierLabel?: string;
  baseRate?: number;
  rateSteps?: { label: string; value: number }[];
  maxLtv?: number;
  flat?: number;
  flatPct?: number;
  processingFee?: number;
  estimateOnly?: boolean;
  notes?: string[];
  /** True when this lender is on the unverified-rates list. */
  ratesUnverified?: boolean;
  /** Set when Cyprus is suggested after America First cuts the deal back for DTI. */
  fallbackFor?: string;
  /**
   * How this lender has matched DealersCloud on similar deals.
   * Missing when approval tracking is off — the row stays as it was.
   */
  trackRecord?: LenderTrackRecord | null;
  /**
   * Present when lender rules ran. Missing on an older payload — the ranking
   * then stays the rate-sheet list it already was.
   */
  eligibility?: LenderEligibility;
  membership?: {
    status?: 'qualifies' | 'association' | 'unknown' | 'not_eligible' | string;
    path?: string;
    associationName?: string;
    associationFee?: number;
    viaCoBorrower?: boolean;
    soft?: boolean;
  };
  appliedRules?: AppliedLenderRule[];
  fmNotes?: FmNote[];
}

export type EligibilityStatus = 'eligible' | 'ineligible' | 'unknown';

export interface LenderEligibility {
  status?: EligibilityStatus | string;
  reasons?: string[];
  info?: string[];
  rankingAdjustment?: number;
}

export interface AppliedLenderRule {
  id?: string;
  version?: number;
  status?: string;
  source?: { kind?: string; reference?: string; attachmentUrl?: string };
  lastVerifiedAt?: string | null;
  stale?: boolean;
  effectiveFrom?: string;
  effectiveTo?: string | null;
}

export interface FmNote {
  id?: string;
  author?: { id?: string; name?: string } | string;
  authorName?: string;
  text?: string;
  createdAt?: string;
  tags?: string[];
}

export interface SelectedLender extends LenderMatch {
  selectedAt: string;
  selectedBy: PersonRef | null;
  note?: string;
  /** still in the current match list at the same rate */
  current: boolean;
}

export interface Worksheet {
  dealDate?: string;
  salesRepName?: string;
  leadSource?: string;
  appointmentSet?: boolean;
  walkaroundVideoSent?: boolean;
  deliveryToday?: boolean;
  outOfState?: boolean;
}

export interface Address {
  street?: string;
  city?: string;
  state?: string;
  zip?: string;
}

export interface DealDocument {
  id: string;
  kind: string;
  name: string;
  mime: string;
  size: number;
  uploadedAt: string;
  uploadedBy: PersonRef | null;
  hasExtraction: boolean;
}

export interface DealDetail extends DealSummary {
  worksheet: Worksheet;
  customer: {
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    dob?: string;
    leadId?: string;
    address?: { street?: string; city?: string; state?: string; zip?: string };
  };
  coBuyer: {
    present?: boolean;
    firstName?: string;
    lastName?: string;
    phone?: string;
    email?: string;
    address?: Address;
    grossMonthlyIncome?: number;
    otherMonthlyIncome?: number;
    employer?: string;
    jobTitle?: string;
    employmentMonths?: number;
    relationship?: string;
  };
  vehicle: {
    vin?: string;
    stockNumber?: string;
    year?: number;
    make?: string;
    model?: string;
    trim?: string;
    color?: string;
    vtrNumber?: string;
    mileage?: number;
    condition?: 'new' | 'used' | 'cpo';
    price?: number;
    bookValue?: number;
    bookSource?: string;
  };
  tradeIn: {
    present?: boolean;
    vin?: string;
    year?: number;
    make?: string;
    model?: string;
    trim?: string;
    color?: string;
    mileage?: number;
    /** Appraised cash value. Used as the credit when allowance is unset. */
    acv?: number;
    allowance?: number;
    desiredValue?: number;
    payoff?: number;
    /** True when the trade has no payoff. */
    noPayoff?: boolean;
    payoffPerDiem?: number;
    payoffGoodThrough?: string;
    lienholder?: string;
  };
  fourSquare: {
    salePrice?: number;
    docFee?: number;
    otherFees?: number;
    taxRate?: number;
    downPayment?: number;
    backendProducts?: number;
    desiredPayment?: number;
    desiredTerm?: number;
    purchaseType?: 'cash' | 'finance' | 'purchase_contract';
    /** Purchase contract APR percent. 0 is a real rate. */
    rate?: number;
    /** Purchase contract term in months. Counts as set at 1 or more. */
    term?: number;
    /** Purchase contract payment. Counts as set when greater than 0. */
    monthlyPayment?: number;
    downPaymentWhen?: string;
    downPaymentMethod?: 'cash' | 'personal_check' | 'cashiers_check' | 'card';
    priceComments?: string;
    firstTimeBuyer?: boolean;
    isFirstTimeBuyer?: boolean;
    /** Dealer submits the loan. Absent until someone answers it. */
    isIndirect?: boolean;
    /** Buyer signs the contract at the dealership. */
    signingInPerson?: boolean;
    preApproval?: { has?: boolean; where?: string; amount?: number; rate?: number; term?: number; ltv?: number };
  };
  creditApp: {
    employer?: string;
    jobTitle?: string;
    employmentMonths?: number;
    grossMonthlyIncome?: number;
    otherMonthlyIncome?: number;
    housingStatus?: 'own' | 'rent' | 'family' | 'other';
    housingPayment?: number;
    residenceMonths?: number;
    monthlyDebt?: number;
    creditScore?: number;
    /** Present when the server records a tier instead of a numeric score. */
    creditTier?: string;
    creditScoreSource?: 'self_reported' | 'bureau' | 'lender';
    isFirstTimeBuyer?: boolean;
    /** Age of the credit file, in months. */
    creditHistoryMonths?: number;
    creditUnionMember?: boolean;
    ssnLast4?: string;
    ssnMasked?: string;
    hasFullSsn?: boolean;
    consent?: { granted: boolean; at?: string };
  };
  membership?: {
    borrower?: {
      workCounty?: string;
      unionOrSchool?: string;
      currentCreditUnions?: string[];
      familyCreditUnions?: string[];
      willingToJoinAssociation?: boolean;
    };
    coBorrower?: {
      workCounty?: string;
      unionOrSchool?: string;
      currentCreditUnions?: string[];
      familyCreditUnions?: string[];
      willingToJoinAssociation?: boolean;
    };
  };
  documents: DealDocument[];
  analysis: null | {
    computedAt: string;
    rulesVersion: string;
    taxAmount: number;
    netTrade: number;
    amountFinanced: number;
    bookValueUsed?: number;
    ltv?: number;
    dti?: number;
    pti?: number;
    estRate?: number;
    estTerm?: number;
    estPayment?: number;
    readiness: number;
    flags: DealFlag[];
    /** Ranking / fallback warnings. Missing on older payloads. */
    warnings?: { code: string; message: string }[];
    aiSummary?: string;
    aiProvider?: string;
    hasExtraction?: boolean;
  };
  lenderMatches: LenderMatch[];
  /**
   * The prediction the desk is waiting to compare with DealersCloud.
   * Missing when approval tracking is off.
   */
  currentPrediction?: ApprovalPrediction | null;
  /**
   * The latest recorded DealersCloud result, when someone has saved one.
   */
  outcome?: DealOutcomeSummary | null;
  /**
   * Lenders a program rule removed from the ranking. Omitted when lender
   * rules are off — treat a missing list as empty.
   */
  doesntQualify?: LenderMatch[];
  selectedLender: SelectedLender | null;
  stageHistory: { stage: DealStage; label: string; enteredAt: string; exitedAt?: string; durationMs?: number; actorName?: string }[];
  offerAttempts: { fmId: string; fmName?: string; offeredAt?: string; outcome: string; at: string; round: number }[];
  timestamps: Record<string, string | undefined>;
  needsInfoNote?: string;
  /** Structured needs-info items. Unresolved rows can hold auto-advance. */
  needsInfoItems?: { label?: string; status?: string; resolved?: boolean; done?: boolean }[];
  /** Open price / discount request. An open status can hold auto-advance. */
  priceRequest?: { status?: string; amount?: number; note?: string; requestedAt?: string } | null;
  cancelReason?: string;
  declineReason?: DeclineReason;
  depositRequested: boolean;
  /** Deposit taken during Working / Deposit. */
  deposit?: DealDeposit | null;
  /** Links recorded after someone pastes the deal back from DealersCloud. */
  externalRefs?: {
    dealersCloud?: DealersCloudRef | null;
  } | null;
  /** What auto-advance is held on. Omitted when there is nothing to wait for. */
  blockers?: AutoAdvanceBlocker[];
  /** Automatic stage moves. Manual history stays on stageHistory. */
  history?: AutoAdvanceMove[];
  /** Draft or already-sent signing copy. The desk shows it read-only. */
  signingText?: SigningText | null;
  /** Other structures that could fund the deal. Hidden when `options` is missing. */
  alternatives?: DealAlternatives | null;
  /**
   * Customer status link, when that flag is on and one has been created.
   * Absent until the server sends it. A 404 from the customer-status calls
   * hides the panel; a missing field does not.
   */
  customerStatus?: {
    url?: string | null;
    expiresAt?: string | null;
    lastSentAt?: string | null;
    sentAt?: string | null;
    preview?: string | null;
    text?: string | null;
  } | null;
}

export interface DealMessage {
  id: string;
  dealId: string;
  kind: 'user' | 'system' | 'ai';
  authorId?: string;
  authorName?: string;
  body: string;
  /** User ids @mentioned in `body`. The body itself still reads "@Name". */
  mentions?: string[];
  createdAt: string;
  mergedFromDealNumber?: number | null;
}

export interface DealEvent {
  id: string;
  action: string;
  actorName?: string;
  from?: string;
  to?: string;
  meta?: Record<string, unknown>;
  createdAt: string;
}

export interface DealPermissions {
  edit: boolean;
  submit: boolean;
  /** Deal Desk staff and managers, draft or needs_info only. */
  submitOverride?: boolean;
  pickup: boolean;
  returnToQueue: boolean;
  analyze: boolean;
  requestInfo: boolean;
  approve: boolean;
  approveOverride: boolean;
  acceptOffer: boolean;
  declineOffer: boolean;
  release: boolean;
  markSigned: boolean;
  /** Signed or funded deal whose DealersCloud car differs, and the hold is still in place. */
  releaseHeldCar?: boolean;
  /** Reviewer, manager, or admin, and the deal has an earlier stage. */
  moveBack?: boolean;
  markFunded: boolean;
  cancel: boolean;
  decline: boolean;
  markSold: boolean;
  backToStructured: boolean;
  revealSsn: boolean;
  uploadDocs: boolean;
  message: boolean;
  back: boolean;
  backTo: DealStage | null;
  assignFm: boolean;
  assignFmDirect: boolean;
  assignReviewer: boolean;
  assignSalesperson: boolean;
  selectLender: boolean;
  downloadSummary: boolean;
  claim: boolean;
  /** Draft only: the person who started it, or a manager. */
  deleteDraft?: boolean;
  /** Admin only, on a funded deal: put it back to Signed. */
  undoFunded?: boolean;
  /** Working / Deposit → In F&I (the deal's FM, or a manager). */
  startFi?: boolean;
  /** Anyone can mark a deal Dead (with a reason)… */
  markDead?: boolean;
  /** …and anyone can bring it back. */
  restoreDead?: boolean;
  /** Admins and Finance Managers: close this deal as a duplicate of another. */
  closeAsDuplicate?: boolean;
  /** Admins and Finance Managers: reopen a deal closed as a duplicate. */
  reopenDuplicate?: boolean;
}

export interface Roles {
  isAdmin: boolean;
  isManager: boolean;
  isReviewer: boolean;
  isFm: boolean;
  isStaff: boolean;
}

export interface Bootstrap {
  actor: { id: string; name: string; role: string };
  roles: Roles;
  settings: {
    sla: Record<string, number>;
    acceptWindowSeconds: number;
    requireDocsToSubmit: boolean;
    defaultTaxRate: number;
    defaultDocFee: number;
    aiEnabled: boolean;
    assignmentMode?: 'manual' | 'auto';
    showLiveEstimate?: boolean;
    /** Desk owner setting. Off or absent (default): show the Finance Manager in place of the desk owner. */
    showDeskOwner?: boolean;
  };
  capabilities: { aiProvider: 'anthropic' | 'openai' | 'none'; piiEncryption: boolean };
  myPresence: { available: boolean; activeDealCount: number } | null;
  /**
   * Absent unless a Deal Desk flag is on. Missing `features`, or a missing
   * flag, means that part of the desk stays as it is today.
   */
  features?: {
    multiTrade?: true;
    purchaseContract?: true;
    purchaseTypes?: Array<'cash' | 'finance' | 'purchase_contract'>;
    purchaseContractDocuments?: string[];
    cuMembership?: true;
  };
  consentText: string;
  smsConsentText?: string;
  smsConsentTextVersion?: string;
  requiredDocuments: string[];
  requiredDocumentsCash?: string[];
  documentKinds: string[];
}

export interface FmPresence {
  userId: string;
  name: string;
  available: boolean;
  activeDealCount: number;
  lastAssignedAt: string | null;
}

export interface TimingStat {
  count: number;
  avgMs: number | null;
  medianMs: number | null;
  p90Ms: number | null;
}

export interface QueueMetrics {
  range: string;
  since: string;
  generatedAt: string;
  sla: Record<string, number>;
  live: {
    open: number;
    late: number;
    byStage: { stage: DealStage; label: string; target?: number; count: number; ok: number; warn: number; late: number; oldestMs: number }[];
  };
  timings: {
    firstPickup: TimingStat;
    submitToFi: TimingStat;
    submitToSigned: TimingStat;
    fmAccept: TimingStat;
    timeInFi: TimingStat;
    byStage: ({ stage: DealStage; label: string; target?: number } & TimingStat)[];
  };
  rotation: { acceptedDeals: number; declined: number; expired: number; escalated: number; avgRotationsPerDeal: number };
  bySource: Record<string, number>;
  byFm: { id: string; name: string; offers: number; accepted: number; declined: number; expired: number; signed: number; acceptRate: number; avgAcceptMs: number | null }[];
  bySalesperson: { id: string; name: string; submitted: number; needsInfo: number; signed: number; avgPickupMs: number | null }[];
  daily: { date: string; submitted: number; signed: number; funded: number }[];
  presence: FmPresence[];
}

export interface DealDeskSettings {
  orgKey: string;
  dealerName: string;
  reviewerIds: string[];
  financeManagerIds: string[];
  managerIds: string[];
  acceptWindowSeconds: number;
  maxRoundsBeforeEscalation: number;
  maxActiveDealsPerFm: number;
  slaMinutes: Record<string, number>;
  defaultTaxRate: number;
  defaultDocFee: number;
  maxRateMarkup: number;
  aiEnabled: boolean;
  requireDocsToSubmit: boolean;
  assignmentMode: 'manual' | 'auto';
  showLiveEstimate: boolean;
  /** Show the separate desk owner. Off by default. */
  showDeskOwner?: boolean;
  fmClockHours?: { timezone: string; days: number[]; start: string; end: string };
  fmClockExistingGraceMinutes?: number;
  /** Present once the server stores lender-rule governance. Absent on an older settings payload. */
  lenderRuleApproverRoles?: Array<'employee' | 'manager' | 'admin'>;
  lenderRuleApproverIds?: string[];
  lenderRuleStaleDays?: number;
  widget: { enabled: boolean; allowedOrigins: string[]; depositAmount: number; headline?: string; accentColor?: string };
}

export type LenderRuleStatus = 'active' | 'proposed' | 'expired' | 'rejected';
export type LenderRuleSourceKind = 'fm_note' | 'rate_sheet' | 'lender_rep';

export interface LenderRule {
  id?: string;
  lenderId?: string;
  lenderName?: string;
  active?: boolean;
  version?: number;
  status?: LenderRuleStatus | string;
  owner?: string | null;
  effectiveFrom?: string;
  effectiveTo?: string | null;
  source?: { kind?: LenderRuleSourceKind | string; reference?: string; attachmentUrl?: string };
  lastVerifiedAt?: string | null;
  lastVerifiedBy?: string | null;
  shortName?: string;
  membershipRequired?: boolean;
  membershipHow?: string;
  membershipRequirement?: string;
  outOfState?: 'allowed' | 'not_allowed' | 'in_person_only' | string;
  establishedCreditRequired?: boolean;
  rankingAdjustments?: { ftbWithEstablishedCredit?: number | null };
  geographicEligibility?: string;
  states?: string[];
  employerEligibility?: string;
  employers?: string[];
  requirement?: string;
  firstTimeBuyer?: {
    allowed?: boolean | null;
    direct?: boolean | null;
    indirect?: boolean | null;
    establishedCreditRequired?: boolean | null;
    minEmploymentMonths?: number | null;
  };
  minEmploymentMonths?: number;
  minResidenceMonths?: number;
  minCreditHistoryMonths?: number;
  minScore?: number;
  maxTerm?: number;
  maxLtv?: number;
  maxMileage?: number;
  minModelYear?: number;
  updatedAt?: string;
  /** Set when a recorded miss should make someone look at this rule again. */
  needsReview?: boolean;
  reviewReason?: string | null;
  reviewDealId?: string | null;
}

export type OutcomeResult = 'approved_as_is' | 'countered' | 'declined' | 'customer_walked';
export type OutcomeReasonCode =
  | 'rate_higher'
  | 'ltv_too_high'
  | 'pti_dti'
  | 'income_verification'
  | 'credit_score'
  | 'time_on_job'
  | 'stips'
  | 'out_of_state'
  | 'customer_declined_terms'
  | 'other';
export type OutcomeClassification = 'hit' | 'partial' | 'miss' | 'walked';
export type ApproverType = 'desk' | 'auto' | 'manual';

/** Same shape on a ranked lender, a live quote, and GET /lenders/track-record. */
export interface LenderTrackRecord {
  lenderId?: string;
  lenderName?: string;
  approvedAsIs?: number;
  total?: number;
  partial?: number;
  miss?: number;
  avgDeltaDollars?: number | null;
  /** `rule:<ids>` or an LTV band such as `115-125`. */
  bucket?: string;
  sampleSize?: number;
}

export interface ApprovalPrediction {
  id?: string;
  dealNumber?: number | string;
  predictedAt?: string;
  predictedBy?: { id?: string; name?: string } | 'auto';
  approverType?: ApproverType | string;
  lender?: { id?: string; name?: string } | null;
  rate?: number | null;
  term?: number | null;
  payment?: number | null;
  down?: number | null;
  amountFinanced?: number | null;
  ltv?: number | null;
  bookValue?: number | null;
  bookSource?: string | null;
  readiness?: number | null;
  appliedRules?: { id?: string; version?: number }[];
  current?: boolean;
}

/** Compact outcome on the deal detail. The outcome GET may send the same fields plus the structure. */
export interface DealOutcomeSummary {
  result?: OutcomeResult | string;
  classification?: OutcomeClassification | null;
  lenderMatched?: boolean | null;
  paymentGap?: number | null;
  rateGap?: number | null;
  reasonCode?: OutcomeReasonCode | string | null;
  reason?: string | null;
  source?: string | null;
  recordedAt?: string | null;
  predictionId?: string | null;
  lender?: { id?: string; name?: string } | null;
  rate?: number | null;
  term?: number | null;
  payment?: number | null;
  amountFinanced?: number | null;
  backendProducts?: { name?: string; price?: number | null }[];
}

export interface LenderRuleHistoryEntry {
  at?: string;
  actorId?: string | null;
  actorName?: string | null;
  action?: string;
  reason?: string;
}

export interface Person {
  id: string;
  name: string;
  email?: string;
  role?: string;
  avatar?: string;
  department?: string;
}

export interface Lender {
  id: string;
  name: string;
  type: 'bank' | 'credit_union' | 'captive' | 'subprime' | 'other';
  active: boolean;
  minScore?: number;
  maxLtv?: number;
  maxDti?: number;
  maxPti?: number;
  maxTerm?: number;
  minAmount?: number;
  maxAmount?: number;
  maxMileage?: number;
  maxVehicleAge?: number;
  rateTiers: { minScore: number; rate: number }[];
  notes?: string | string[];
  partnerKey?: string;
  source?: string;
  effectiveDate?: string;
  scoreModel?: string;
  estimateOnly?: boolean;
  minYear?: number;
  maxRate?: number;
  maxOtdLtv?: number;
  processingFee?: number;
  flatMax?: number;
  flatMinAmount?: number;
  tiers?: LenderTier[];
  rateAdds?: { label: string; add: number }[];
  ltvOverageAdds?: { upTo: number; add: number }[];
  termMileageCaps?: { maxMileage: number; maxTerm: number }[];
  flats?: { label?: string; pct?: number; fixed?: number; cap?: number }[];
  states?: string[];
  valuation?: string;
  contact?: { phone?: string; email?: string; rep?: string };
  lienholder?: string;
  updatedAt?: string;
}

export interface LenderRateRow {
  minYear?: number;
  maxYear?: number;
  minTerm?: number;
  maxTerm: number;
  minAmount?: number;
  maxLtv?: number;
  maxMileage?: number;
  condition?: 'new' | 'used';
  rate: number | null;
}

export interface LenderTier {
  label: string;
  minScore: number;
  maxScore?: number;
  maxLtv?: number;
  maxOtdLtv?: number;
  maxDti?: number;
  maxAmount?: number;
  maxTerm?: number;
  rates: LenderRateRow[];
  note?: string;
}

export interface QuoteResult {
  matches: LenderMatch[];
  fitCount: number;
  total: number;
  topReasons?: string[];
  /** Ranking / fallback warnings. Missing when ranking v2 is off. */
  warnings?: { code: string; message: string }[];
  /** Lenders a program rule removed. Missing when rules are off. */
  doesntQualify?: LenderMatch[];
}

export interface RateGuide {
  amounts: number[];
  terms: number[];
  bands: { key: string; label: string; score: number; range: string; cells: ({ rate?: number; payment?: number; lender?: string } | null)[][] }[];
  assumptions: string;
}

export type DealScope = 'needs_me' | 'open' | 'mine' | 'moved_off' | 'closed' | 'drafts' | 'dead' | 'follow_up' | 'duplicates';

export interface LikelyDuplicateGroup {
  matchOn: Array<'name' | 'phone' | 'email'>;
  matchWhy: string[];
  suggestedKeep: number;
  suggestedKeepWhy: string;
  deals: Array<{
    dealNumber: number;
    stage: string;
    financeManager: string | null;
    createdAt: string | null;
    dcDealNumber: string | null;
    customerName: string;
  }>;
}
