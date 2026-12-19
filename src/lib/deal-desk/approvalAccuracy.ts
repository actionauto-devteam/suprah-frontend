/**
 * DealersCloud approval accuracy.
 * The desk predicts a lender structure. An FM records what DealersCloud
 * actually did. Gaps are actual minus predicted. A hit is approved as-is,
 * the same lender, and a payment within $25.
 * `{enabled:false}` (the flag is off) hides every surface.
 */

export const PAYMENT_HIT_DOLLARS = 25;
export const MIN_TRACK_SAMPLE = 5;

export const OUTCOME_RESULTS = ['approved_as_is', 'countered', 'declined', 'customer_walked'] as const;
export type OutcomeResult = (typeof OUTCOME_RESULTS)[number];

export const OUTCOME_RESULT_LABEL: Record<OutcomeResult, string> = {
  approved_as_is: 'Approved as-is',
  countered: 'Countered',
  declined: 'Declined',
  customer_walked: 'Customer walked',
};

export const REASON_CODES = [
  'rate_higher',
  'ltv_too_high',
  'pti_dti',
  'income_verification',
  'credit_score',
  'time_on_job',
  'stips',
  'out_of_state',
  'customer_declined_terms',
  'other',
] as const;
export type OutcomeReasonCode = (typeof REASON_CODES)[number];

export const REASON_LABEL: Record<OutcomeReasonCode, string> = {
  rate_higher: 'Rate higher',
  ltv_too_high: 'LTV too high',
  pti_dti: 'PTI / DTI',
  income_verification: 'Income verification',
  credit_score: 'Credit score',
  time_on_job: 'Time on job',
  stips: 'Stips',
  out_of_state: 'Out of state',
  customer_declined_terms: 'Customer declined terms',
  other: 'Other',
};

export const CLASSIFICATIONS = ['hit', 'partial', 'miss', 'walked'] as const;
export type OutcomeClassification = (typeof CLASSIFICATIONS)[number];

export const CLASSIFICATION_LABEL: Record<OutcomeClassification, string> = {
  hit: 'Hit',
  partial: 'Partial',
  miss: 'Miss',
  walked: 'Walked',
};

const REASON_SET = new Set<string>(REASON_CODES);
const RESULT_SET = new Set<string>(OUTCOME_RESULTS);
const CLASS_SET = new Set<string>(CLASSIFICATIONS);

export interface OutcomeDraft {
  result: OutcomeResult | '';
  lenderId: string;
  lenderName: string;
  rate: string;
  term: string;
  payment: string;
  amountFinanced: string;
  reasonCode: OutcomeReasonCode | '';
  reason: string;
  backendProducts: { name: string; price: string }[];
}

export interface ScoreCounts {
  hits: number;
  partials: number;
  misses: number;
  walked: number;
  scored: number;
  hitRate: number | null;
  partialRate: number | null;
  missRate: number | null;
}

export interface AccuracyReport {
  enabled: true;
  totals: ScoreCounts & { outcomes: number; unscored: number };
  hitRate: number | null;
  partialRate: number | null;
  missRate: number | null;
  walkedCount: number;
  byLender: (ScoreCounts & { lenderId: string; lenderName: string })[];
  byRule: (ScoreCounts & { ruleId: string; version: number | null })[];
  byFm: (ScoreCounts & { fmId: string; fmName: string })[];
  byApprover: (ScoreCounts & { type: string; userId: string; userName: string })[];
  paymentGap: { average: number | null; median: number | null; count: number } | null;
  topMissReasons: { reasonCode: string; label: string; count: number }[];
  recentMisses: {
    dealId: string;
    dealNumber: string;
    lenderName: string;
    reasonCode: string;
    reasonLabel: string;
    reason: string;
    paymentGap: number | null;
    predictedAt: string;
    recordedAt: string;
    href: string;
  }[];
  turnCars?: {
    offered: number;
    chosen: number;
    sold: number;
    rate: number;
    byLender: { lenderId: string; lenderName: string; offered: number; chosen: number; sold: number; rate: number }[];
    customerLink: {
      created: number;
      views: number;
      picks: number;
      soldAfterPick: number;
      byMethod: { text: number; copy: number; in_person: number; unshared: number };
    };
  } | null;
}

function asRecord(value: unknown): Record<string, any> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, any>) : null;
}

/** Accept either the unwrapped `data` object or the `{success,data}` envelope. */
export function unwrapData(value: unknown): Record<string, any> | null {
  const row = asRecord(value);
  if (!row) return null;
  const inner = asRecord(row.data);
  if (inner && (row.success != null || row.statusCode != null) && !('enabled' in row) && !('hits' in row) && !('totals' in row) && !('predictions' in row) && !('records' in row)) {
    return inner;
  }
  return row;
}

export function featureEnabled(value: unknown): boolean {
  const row = unwrapData(value);
  return !!row && row.enabled !== false;
}

function finite(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const n = Number(value.replace(/[$,\s]/g, ''));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value != null && (typeof value === 'number' || typeof value === 'boolean') ? String(value) : '';
}

function int(value: unknown): number {
  const n = finite(value);
  return n == null ? 0 : Math.round(n);
}

/** A share the API sends as 0–1, rendered as a whole percent. */
export function formatShare(rate: unknown): string {
  const n = finite(rate);
  if (n == null) return '—';
  return `${Math.round(n * 100)}%`;
}

export function formatPaymentGap(gap: unknown): string {
  const n = finite(gap);
  if (n == null) return '—';
  const abs = Math.abs(n);
  const cents = Math.round(abs * 100) % 100 !== 0;
  const body = abs.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  });
  if (n > 0) return `+${body}`;
  if (n < 0) return `-${body}`;
  return body;
}

export function formatRateGap(gap: unknown): string {
  const n = finite(gap);
  if (n == null) return '—';
  const body = Math.abs(n).toFixed(2);
  if (n > 0) return `+${body} pts`;
  if (n < 0) return `-${body} pts`;
  return '0.00 pts';
}

/** Actual minus predicted. Null when either side is missing. */
export function signedGap(actual: unknown, predicted: unknown): number | null {
  const a = finite(actual);
  const b = finite(predicted);
  if (a == null || b == null) return null;
  return Math.round((a - b) * 100) / 100;
}

export function reasonLabel(code: unknown): string {
  const key = text(code);
  return REASON_SET.has(key) ? REASON_LABEL[key as OutcomeReasonCode] : key;
}

export function resultLabel(result: unknown): string {
  const key = text(result);
  return RESULT_SET.has(key) ? OUTCOME_RESULT_LABEL[key as OutcomeResult] : key;
}

export function classificationLabel(value: unknown): string {
  const key = text(value);
  return CLASS_SET.has(key) ? CLASSIFICATION_LABEL[key as OutcomeClassification] : '';
}

export function isHit(input: { result?: unknown; lenderMatched?: unknown; paymentGap?: unknown }): boolean {
  if (text(input.result) !== 'approved_as_is') return false;
  if (input.lenderMatched !== true) return false;
  const gap = finite(input.paymentGap);
  if (gap == null) return false;
  return Math.abs(gap) <= PAYMENT_HIT_DOLLARS;
}

/**
 * Prefer the server classification. Otherwise: walked, then the hit rule,
 * declined is a miss, and any other recorded approval is a partial.
 */
export function classificationOf(input: {
  result?: unknown;
  classification?: unknown;
  lenderMatched?: unknown;
  paymentGap?: unknown;
}): OutcomeClassification | null {
  const given = text(input.classification);
  if (CLASS_SET.has(given)) return given as OutcomeClassification;
  const result = text(input.result);
  if (!result) return null;
  if (result === 'customer_walked') return 'walked';
  if (isHit(input)) return 'hit';
  if (result === 'declined') return 'miss';
  if (result === 'approved_as_is' || result === 'countered') return 'partial';
  return null;
}

export function isOutcomePending(deal: unknown): boolean {
  return asRecord(deal)?.outcomePending === true;
}

export function outcomePendingNotice(payload: unknown): { dealId: string; dealNumber: string; customerName: string; href: string; title: string; body: string } | null {
  const row = unwrapData(payload);
  if (!row || row.enabled === false) return null;
  const deal = asRecord(row.deal) || row;
  const dealId = text(deal.dealId || deal.id || row.dealId);
  if (!dealId) return null;
  const dealNumber = text(deal.dealNumber ?? row.dealNumber);
  const customerName = text(deal.customerName || row.customerName);
  return {
    dealId,
    dealNumber,
    customerName,
    href: `/crm/deal-desk/${dealId}`,
    title: dealNumber ? `Deal #${dealNumber} needs a DealersCloud result` : 'A deal needs a DealersCloud result',
    body: customerName || 'Record what DealersCloud came back with.',
  };
}

export function dealHref(dealId: unknown): string {
  const id = text(dealId);
  return id ? `/crm/deal-desk/${id}` : '';
}

function rateOr(rate: unknown, hits: number, scored: number): number | null {
  const given = finite(rate);
  if (given != null) return given;
  if (scored > 0) return hits / scored;
  return null;
}

/** `This week: 78% approved as predicted (14 of 18)`. Hidden when the flag is off. */
export function weekAccuracyLine(summary: unknown): string | null {
  const row = unwrapData(summary);
  if (!row || row.enabled !== true) return null;
  const hits = finite(row.hits);
  const scored = finite(row.scored);
  if (hits == null || scored == null) return null;
  if (scored <= 0) return 'This week: no scored outcomes yet';
  const rate = rateOr(row.hitRate, hits, scored);
  return `This week: ${formatShare(rate)} approved as predicted (${Math.round(hits)} of ${Math.round(scored)})`;
}

export function trackRecordLine(record: unknown): string | null {
  const row = asRecord(record);
  if (!row) return null;
  const sample = finite(row.sampleSize);
  if (sample == null || sample < MIN_TRACK_SAMPLE) return 'Not enough history yet';
  const approved = int(row.approvedAsIs);
  const total = finite(row.total);
  const of = total == null ? Math.round(sample) : Math.round(total);
  const bucket = text(row.bucket);
  return `Track record: ${approved} of ${of} as-is${bucket ? ` (bucket ${bucket})` : ''}`;
}

export function actorName(value: unknown): string {
  if (value === 'auto') return 'Auto';
  if (typeof value === 'string' && value.trim()) return value.trim() === 'auto' ? 'Auto' : value.trim();
  const row = asRecord(value);
  const name = text(row?.name);
  return name || '';
}

export function approverTypeLabel(value: unknown): string {
  const key = text(value).toLowerCase();
  if (key === 'desk') return 'Desk';
  if (key === 'auto') return 'Auto';
  if (key === 'manual') return 'Manual';
  return text(value);
}

export function emptyOutcomeDraft(): OutcomeDraft {
  return {
    result: '',
    lenderId: '',
    lenderName: '',
    rate: '',
    term: '',
    payment: '',
    amountFinanced: '',
    reasonCode: '',
    reason: '',
    backendProducts: [],
  };
}

function numField(value: unknown): string {
  const n = finite(value);
  return n == null ? '' : String(n);
}

function lenderOf(value: unknown): { id: string; name: string } {
  const row = asRecord(value);
  return { id: text(row?.id), name: text(row?.name) };
}

function productsOf(value: unknown): { name: string; price: string }[] {
  if (!Array.isArray(value)) return [];
  const out: { name: string; price: string }[] = [];
  for (const item of value) {
    const row = asRecord(item);
    if (!row) continue;
    const name = text(row.name);
    const price = numField(row.price);
    if (!name && !price) continue;
    out.push({ name, price });
  }
  return out;
}

export function predictionFrom(value: unknown): Record<string, any> | null {
  const row = asRecord(value);
  if (!row) return null;
  const lender = lenderOf(row.lender);
  if (!text(row.id) && !lender.name && finite(row.payment) == null && finite(row.rate) == null) return null;
  return row;
}

/** Prefill the FM form from the prediction, then overlay a saved outcome when editing. */
export function draftFromSources(prediction: unknown, outcome?: unknown, result?: OutcomeResult | ''): OutcomeDraft {
  const predicted = predictionFrom(prediction);
  const saved = asRecord(outcome);
  const lender = lenderOf(saved?.lender);
  const predictedLender = lenderOf(predicted?.lender);
  const savedResult = text(saved?.result);
  const picked = result || (RESULT_SET.has(savedResult) ? (savedResult as OutcomeResult) : '');
  const reasonCode = text(saved?.reasonCode);
  const products = productsOf(saved?.backendProducts);
  return {
    result: picked,
    lenderId: lender.id || predictedLender.id,
    lenderName: lender.name || predictedLender.name,
    rate: numField(saved?.rate ?? predicted?.rate),
    term: numField(saved?.term ?? predicted?.term),
    payment: numField(saved?.payment ?? predicted?.payment),
    amountFinanced: numField(saved?.amountFinanced ?? predicted?.amountFinanced),
    reasonCode: REASON_SET.has(reasonCode) ? (reasonCode as OutcomeReasonCode) : '',
    reason: text(saved?.reason),
    backendProducts: products,
  };
}

export function validateOutcomeDraft(draft: OutcomeDraft): { ok: true } | { ok: false; error: string } {
  if (!draft.result || !RESULT_SET.has(draft.result)) return { ok: false, error: 'Choose a DealersCloud result.' };
  if ((draft.result === 'countered' || draft.result === 'declined') && !draft.reasonCode) {
    return { ok: false, error: 'Choose a reason.' };
  }
  return { ok: true };
}

export function outcomeRequestBody(draft: OutcomeDraft): Record<string, unknown> {
  const lender: { id?: string; name: string } = { name: draft.lenderName.trim() };
  if (draft.lenderId.trim()) lender.id = draft.lenderId.trim();
  const body: Record<string, unknown> = {
    result: draft.result,
    lender,
    source: 'fm',
    backendProducts: draft.backendProducts
      .map((item) => ({ name: item.name.trim(), price: finite(item.price) }))
      .filter((item) => item.name || item.price != null)
      .map((item) => ({ name: item.name, price: item.price ?? 0 })),
  };
  const rate = finite(draft.rate);
  const term = finite(draft.term);
  const payment = finite(draft.payment);
  const amountFinanced = finite(draft.amountFinanced);
  if (rate != null) body.rate = rate;
  if (term != null) body.term = term;
  if (payment != null) body.payment = payment;
  if (amountFinanced != null) body.amountFinanced = amountFinanced;
  if (draft.reasonCode) body.reasonCode = draft.reasonCode;
  if (draft.reason.trim()) body.reason = draft.reason.trim();
  return body;
}

function scoreCounts(raw: unknown): ScoreCounts {
  const row = asRecord(raw) || {};
  const hits = int(row.hits);
  const partials = int(row.partials);
  const misses = int(row.misses);
  const walked = int(row.walked);
  const scored = finite(row.scored) == null ? hits + partials + misses : int(row.scored);
  return {
    hits,
    partials,
    misses,
    walked,
    scored,
    hitRate: rateOr(row.hitRate, hits, scored),
    partialRate: rateOr(row.partialRate, partials, scored),
    missRate: rateOr(row.missRate, misses, scored),
  };
}

export function accuracyFromPayload(value: unknown): AccuracyReport | null {
  const row = unwrapData(value);
  if (!row || row.enabled === false) return null;
  if (row.enabled !== true && !asRecord(row.totals)) return null;
  const totalsRaw = asRecord(row.totals) || {};
  const totals = {
    ...scoreCounts({ ...row, ...totalsRaw, hitRate: totalsRaw.hitRate ?? row.hitRate, partialRate: totalsRaw.partialRate ?? row.partialRate, missRate: totalsRaw.missRate ?? row.missRate }),
    outcomes: int(totalsRaw.outcomes),
    unscored: int(totalsRaw.unscored),
  };
  const list = <T>(value: unknown, map: (row: Record<string, any>) => T | null): T[] => {
    if (!Array.isArray(value)) return [];
    const out: T[] = [];
    for (const item of value) {
      const rec = asRecord(item);
      if (!rec) continue;
      const mapped = map(rec);
      if (mapped) out.push(mapped);
    }
    return out;
  };
  const gap = asRecord(row.paymentGap);
  return {
    enabled: true,
    totals,
    hitRate: rateOr(row.hitRate, totals.hits, totals.scored),
    partialRate: rateOr(row.partialRate, totals.partials, totals.scored),
    missRate: rateOr(row.missRate, totals.misses, totals.scored),
    walkedCount: finite(row.walkedCount) == null ? totals.walked : int(row.walkedCount),
    byLender: list(row.byLender, (item) => ({
      ...scoreCounts(item),
      lenderId: text(item.lenderId),
      lenderName: text(item.lenderName) || 'Lender',
    })),
    byRule: list(row.byRule, (item) => ({
      ...scoreCounts(item),
      ruleId: text(item.ruleId),
      version: finite(item.version),
    })),
    byFm: list(row.byFm, (item) => ({
      ...scoreCounts(item),
      fmId: text(item.fmId),
      fmName: text(item.fmName) || 'Finance Manager',
    })),
    byApprover: list(row.byApprover, (item) => ({
      ...scoreCounts(item),
      type: text(item.type),
      userId: text(item.userId),
      userName: text(item.userName) || approverTypeLabel(item.type) || 'Approver',
    })),
    paymentGap: gap
      ? { average: finite(gap.average), median: finite(gap.median), count: int(gap.count) }
      : null,
    topMissReasons: list(row.topMissReasons, (item) => ({
      reasonCode: text(item.reasonCode),
      label: reasonLabel(item.reasonCode) || 'Other',
      count: int(item.count),
    })),
    recentMisses: list(row.recentMisses, (item) => {
      const dealId = text(item.dealId);
      if (!dealId) return null;
      return {
        dealId,
        dealNumber: text(item.dealNumber),
        lenderName: text(item.lenderName),
        reasonCode: text(item.reasonCode),
        reasonLabel: reasonLabel(item.reasonCode),
        reason: text(item.reason),
        paymentGap: finite(item.paymentGap),
        predictedAt: text(item.predictedAt),
        recordedAt: text(item.recordedAt),
        href: `/crm/deal-desk/${dealId}`,
      };
    }),
    turnCars: parseTurnCarsAccuracy(row.turnCars),
  };
}

function parseTurnCarsAccuracy(value: unknown): AccuracyReport['turnCars'] {
  const row = asRecord(value);
  if (!row) return null;
  const link = asRecord(row.customerLink) || {};
  const byMethod = asRecord(link.byMethod) || {};
  return {
    offered: int(row.offered),
    chosen: int(row.chosen),
    sold: int(row.sold),
    rate: finite(row.rate) ?? 0,
    byLender: Array.isArray(row.byLender)
      ? row.byLender.map((item) => {
          const rec = asRecord(item) || {};
          return {
            lenderId: text(rec.lenderId),
            lenderName: text(rec.lenderName) || 'Lender',
            offered: int(rec.offered),
            chosen: int(rec.chosen),
            sold: int(rec.sold),
            rate: finite(rec.rate) ?? 0,
          };
        })
      : [],
    customerLink: {
      created: int(link.created),
      views: int(link.views),
      picks: int(link.picks),
      soldAfterPick: int(link.soldAfterPick),
      byMethod: {
        text: int(byMethod.text),
        copy: int(byMethod.copy),
        in_person: int(byMethod.in_person),
        unshared: int(byMethod.unshared),
      },
    },
  };
}

export interface OutcomeView {
  enabled: true;
  current: Record<string, any> | null;
  predictions: Record<string, any>[];
  outcome: Record<string, any> | null;
  history: Record<string, any>[];
  diff: { paymentGap: number | null; rateGap: number | null; lenderMatched: boolean | null } | null;
}

export function outcomeViewFromPayload(value: unknown): OutcomeView | null {
  const row = unwrapData(value);
  if (!row || row.enabled === false) return null;
  const current = predictionFrom(row.currentPrediction);
  const predictions = Array.isArray(row.predictions) ? row.predictions.map(asRecord).filter((item): item is Record<string, any> => !!item) : [];
  const outcome = asRecord(row.outcome);
  const history = Array.isArray(row.history) ? row.history.map(asRecord).filter((item): item is Record<string, any> => !!item) : [];
  const diffRow = asRecord(row.diff);
  const hasSignal = row.enabled === true || !!current || !!outcome || predictions.length > 0 || history.length > 0;
  if (!hasSignal) return null;
  return {
    enabled: true,
    current: current || predictions.find((item) => item.current) || predictions[0] || null,
    predictions,
    outcome,
    history,
    diff: diffRow
      ? {
          paymentGap: finite(diffRow.paymentGap),
          rateGap: finite(diffRow.rateGap),
          lenderMatched: typeof diffRow.lenderMatched === 'boolean' ? diffRow.lenderMatched : null,
        }
      : null,
  };
}

export function dateInputValue(value: unknown): string {
  const raw = text(value);
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function showOutcomeCard(deal: unknown): boolean {
  const row = asRecord(deal);
  if (!row) return false;
  return row.outcomePending === true || predictionFrom(row.currentPrediction) != null || asRecord(row.outcome) != null;
}
