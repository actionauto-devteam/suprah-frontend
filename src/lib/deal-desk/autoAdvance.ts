/**
 * Pure helpers for auto-advance, alternative structures, and signing text.
 * Missing fields and unknown codes return empty results instead of throwing,
 * so the desk can hide a section when the API omits it or the route 404s.
 */

export type AutoAdvanceColor = 'amber' | 'blue' | 'green' | 'gray';

export interface AutoAdvanceView {
  label: string;
  /** waiting amber, advancing blue, ready green, paused/stopped gray. */
  color: AutoAdvanceColor;
  className: string;
  dotClassName: string;
}

export interface AutoAdvanceInput {
  enabled?: boolean;
  paused?: boolean;
  status?: string | null;
  label?: string | null;
  waitingOn?: readonly (string | null | undefined)[] | null;
  minReadiness?: number | null;
}

const COLOR: Record<string, { color: AutoAdvanceColor; className: string; dotClassName: string }> = {
  waiting: {
    color: 'amber',
    className: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200',
    dotClassName: 'bg-amber-500',
  },
  advancing: {
    color: 'blue',
    className: 'border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200',
    dotClassName: 'bg-sky-500',
  },
  ready: {
    color: 'green',
    className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
    dotClassName: 'bg-emerald-500',
  },
  paused: {
    color: 'gray',
    className: 'border-border bg-muted text-muted-foreground',
    dotClassName: 'bg-muted-foreground',
  },
  stopped: {
    color: 'gray',
    className: 'border-border bg-muted text-muted-foreground',
    dotClassName: 'bg-muted-foreground',
  },
};

/** Status used for color. An explicit pause wins over a stale status. `off` and unknown hide. */
export function autoAdvanceColorKey(auto?: AutoAdvanceInput | null): string | null {
  if (!auto || auto.enabled === false) return null;
  if (auto.paused === true || auto.status === 'paused') return 'paused';
  if (auto.status === 'stopped') return 'stopped';
  if (auto.status && COLOR[auto.status]) return auto.status;
  return null;
}

/** Chip contents, or null when the deal should not show one. */
export function autoAdvanceView(auto?: AutoAdvanceInput | null): AutoAdvanceView | null {
  const key = autoAdvanceColorKey(auto);
  if (!key) return null;
  const label = plain(auto?.label);
  if (!label) return null;
  const tone = COLOR[key];
  return { label, color: tone.color, className: tone.className, dotClassName: tone.dotClassName };
}

/** Pause while it is moving; resume only from a pause. Stopped and off have no button. */
export function autoAdvanceAction(auto?: AutoAdvanceInput | null): 'pause' | 'resume' | null {
  if (!auto || auto.enabled === false) return null;
  if (auto.paused === true || auto.status === 'paused') return 'resume';
  if (auto.status === 'waiting' || auto.status === 'advancing' || auto.status === 'ready') return 'pause';
  return null;
}

/** Local status flip. The label stays until the server sends the next one. */
export function optimisticAutoAdvance<T extends AutoAdvanceInput>(auto: T, action: 'pause' | 'resume'): T {
  if (action === 'pause') return { ...auto, paused: true, status: 'paused' };
  const status = auto.status === 'paused' || auto.status === 'stopped' || auto.status === 'off' || !auto.status ? 'waiting' : auto.status;
  return { ...auto, paused: false, enabled: auto.enabled !== false, status };
}

/**
 * Reason codes the desk knows by name. Anything else is title-cased from
 * snake_case, and a string that is already a sentence is left as-is.
 */
export const REASON_LABELS: Record<string, string> = {
  no_lender: 'No lender',
  ltv_high: 'LTV too high',
  payment_target: 'Payment target',
  dti_high: 'DTI too high',
  pti_high: 'PTI too high',
  mileage_high: 'Mileage too high',
  down_low: 'Down payment too low',
  no_vehicle: 'No vehicle',
  drivers_license: "Driver's license",
  proof_of_income: 'Proof of income',
  proof_income: 'Proof of income',
  co_signer: 'Co-signer',
  needs_co_signer: 'Needs a co-signer',
  credit_score: 'Credit score',
  amount_financed: 'Amount financed',
};

const ACRONYM: Record<string, string> = {
  ltv: 'LTV',
  dti: 'DTI',
  pti: 'PTI',
  vin: 'VIN',
  apr: 'APR',
  fi: 'F&I',
  ssn: 'SSN',
};

export function reasonLabel(code?: string | null): string | null {
  if (code == null) return null;
  const raw = String(code).trim();
  if (!raw) return null;
  const key = raw.toLowerCase().replace(/[\s-]+/g, '_');
  if (REASON_LABELS[key]) return REASON_LABELS[key];
  if (/\s/.test(raw) && !raw.includes('_')) return raw;
  const words = raw.split(/[\s_-]+/).filter(Boolean).map((word, i) => {
    const lower = word.toLowerCase();
    if (ACRONYM[lower]) return ACRONYM[lower];
    if (i === 0) return lower.charAt(0).toUpperCase() + lower.slice(1);
    return lower;
  });
  return words.length ? words.join(' ') : null;
}

/** Unique human labels, in the order the server sent them. */
export function reasonChips(reasons?: readonly (string | null | undefined)[] | null): string[] {
  if (!Array.isArray(reasons) || !reasons.length) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const reason of reasons) {
    const label = reasonLabel(reason);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    out.push(label);
  }
  return out;
}

export function waitingLabels(
  blockers?: readonly ({ code?: string | null; label?: string | null } | null | undefined)[] | null,
  waitingOn?: readonly (string | null | undefined)[] | null,
): string[] {
  if (Array.isArray(blockers)) {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const blocker of blockers) {
      if (!blocker) continue;
      const label = plain(blocker.label) || reasonLabel(blocker.code);
      if (!label || seen.has(label)) continue;
      seen.add(label);
      out.push(label);
    }
    return out;
  }
  return reasonChips(waitingOn);
}

export function readinessNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

export function readinessCompare(readiness: unknown, minReadiness: unknown): { readiness: number; minReadiness: number; met: boolean } | null {
  const current = readinessNumber(readiness);
  const min = readinessNumber(minReadiness);
  if (current == null || min == null) return null;
  return { readiness: current, minReadiness: min, met: current >= min };
}

const STAGE_LABEL: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Waiting pickup',
  picked_up: 'In review',
  processing: 'AI processing',
  needs_info: 'Needs info',
  structured: 'Structured',
  ready_for_fi: 'Ready for F&I',
  offered: 'Offered to FM',
  working: 'Working / Deposit',
  in_fi: 'In F&I',
  signed: 'Signed',
  funded: 'Funded',
  cancelled: 'Cancelled',
};

function stageLabel(value: unknown): string | null {
  const raw = plain(value);
  if (!raw) return null;
  return STAGE_LABEL[raw] || reasonLabel(raw);
}

export interface AutoMoveRow {
  caption: string | null;
  at: string | null;
  readiness: number | null;
  lenderId: string | null;
  reasons: string[];
}

/** Auto moves only, newest first. A missing list is an empty timeline. */
export function autoMoveRows(history: unknown): AutoMoveRow[] {
  if (!Array.isArray(history)) return [];
  const rows: (AutoMoveRow & { order: number })[] = [];
  history.forEach((entry, order) => {
    if (!entry || typeof entry !== 'object') return;
    const row = entry as { from?: unknown; to?: unknown; at?: unknown; by?: unknown; reasons?: unknown; readiness?: unknown; lenderId?: unknown };
    const by = plain(row.by);
    if (by && by !== 'auto') return;
    const from = stageLabel(row.from);
    const to = stageLabel(row.to);
    const caption = from && to ? `${from} → ${to}` : to ? `Moved to ${to}` : from ? `Left ${from}` : null;
    const reasons = reasonChips(Array.isArray(row.reasons) ? (row.reasons as string[]) : null);
    const at = plain(row.at);
    const readiness = readinessNumber(row.readiness);
    const lenderId = plain(row.lenderId);
    if (!caption && !reasons.length && !at && readiness == null && !lenderId) return;
    rows.push({ caption, at: at || null, readiness, lenderId: lenderId || null, reasons, order });
  });
  rows.sort((a, b) => {
    const at = time(a.at);
    const bt = time(b.at);
    if (at !== bt) return bt - at;
    return b.order - a.order;
  });
  return rows.map(({ order: _order, ...row }) => row);
}

export function signingHeading(text: unknown, formatWhen: (iso: string) => string = (iso) => iso): string | null {
  if (!text || typeof text !== 'object') return null;
  const row = text as { status?: unknown; body?: unknown; sentAt?: unknown };
  const status = plain(row.status);
  const body = plain(row.body);
  if (status === 'sent') {
    const sentAt = plain(row.sentAt);
    const when = sentAt ? formatWhen(sentAt).trim() : '';
    return when ? `Sent ${when}` : 'Sent';
  }
  if (status === 'pending' || body) return 'Draft signing text (not sent)';
  return null;
}

export function signingBody(text: unknown): string | null {
  if (!text || typeof text !== 'object') return null;
  return plain((text as { body?: unknown }).body) || null;
}

export interface AlternativeOptionInput {
  rank?: number | null;
  kind?: string | null;
  lender?: string | null;
  term?: number | null;
  rate?: number | null;
  payment?: number | null;
  down?: number | null;
  ltv?: number | null;
  amountFinanced?: number | null;
  approvalOdds?: number | string | null;
  gross?: number | null;
  changed?: string | null;
  needsCoSigner?: boolean | null;
  vehicle?: {
    stockNumber?: string | null;
    year?: number | string | null;
    make?: string | null;
    model?: string | null;
    price?: number | null;
    bodyStyle?: string | null;
  } | null;
}

const KIND_LABEL: Record<string, string> = {
  lender: 'Lender',
  term: 'Term',
  down_payment: 'Down payment',
  co_signer: 'Co-signer',
  inventory: 'Another vehicle',
};

export function optionKindLabel(kind?: string | null): string | null {
  const raw = plain(kind);
  if (!raw) return null;
  return KIND_LABEL[raw] || reasonLabel(raw);
}

export interface OptionFact {
  k: string;
  v: string;
}

export function formatRate(value: unknown): string | null {
  const n = readinessNumber(value);
  if (n == null) return null;
  const rounded = Math.round(n * 100) / 100;
  return `${rounded}%`;
}

export function formatMoney(value: unknown): string | null {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : null;
  if (n == null) return null;
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
}

/** LTV is already a percent (115 → 115%), matching the rest of the desk. */
export function formatLtv(value: unknown): string | null {
  const n = readinessNumber(value);
  if (n == null) return null;
  const rounded = Math.round(n * 10) / 10;
  return `${rounded}%`;
}

/**
 * Odds may be a fraction (0.72) or a percent (72). A value of 1 is 100%.
 * A non-empty string is shown as the server wrote it.
 */
export function formatApprovalOdds(value: unknown): string | null {
  if (typeof value === 'string') {
    const raw = value.trim();
    return raw || null;
  }
  const n = typeof value === 'number' && Number.isFinite(value) ? value : null;
  if (n == null) return null;
  const pct = n >= 0 && n <= 1 ? Math.round(n * 100) : Math.round(n);
  return `${pct}%`;
}

export function optionFacts(option?: AlternativeOptionInput | null): OptionFact[] {
  if (!option) return [];
  const facts: OptionFact[] = [];
  const lender = plain(option.lender);
  if (lender) facts.push({ k: 'Lender', v: lender });
  const term = readinessNumber(option.term);
  if (term != null && term >= 1) facts.push({ k: 'Term', v: `${term} mo` });
  const rate = formatRate(option.rate);
  if (rate) facts.push({ k: 'Rate', v: rate });
  const payment = formatMoney(option.payment);
  if (payment) facts.push({ k: 'Payment', v: `${payment}/mo` });
  const down = formatMoney(option.down);
  if (down) facts.push({ k: 'Down', v: down });
  const ltv = formatLtv(option.ltv);
  if (ltv) facts.push({ k: 'LTV', v: ltv });
  const odds = formatApprovalOdds(option.approvalOdds);
  if (odds) facts.push({ k: 'Approval odds', v: odds });
  return facts;
}

export function inventoryHref(stockNumber: unknown): string | null {
  const stock = plain(stockNumber);
  if (!stock) return null;
  return `/inventory?search=${encodeURIComponent(stock)}`;
}

export interface VehicleLine {
  title: string | null;
  stockNumber: string | null;
  href: string | null;
  price: string | null;
  bodyStyle: string | null;
}

export function vehicleLine(vehicle: AlternativeOptionInput['vehicle']): VehicleLine | null {
  if (!vehicle || typeof vehicle !== 'object') return null;
  const year = plain(vehicle.year);
  const make = plain(vehicle.make);
  const model = plain(vehicle.model);
  const title = [year, make, model].filter(Boolean).join(' ') || null;
  const stockNumber = plain(vehicle.stockNumber) || null;
  const bodyStyle = plain(vehicle.bodyStyle) || null;
  const price = formatMoney(vehicle.price);
  if (!title && !stockNumber && !bodyStyle && !price) return null;
  return { title, stockNumber, href: inventoryHref(stockNumber), price, bodyStyle };
}

function optionHasContent(option: AlternativeOptionInput): boolean {
  return Boolean(plain(option.changed) || optionFacts(option).length || option.needsCoSigner === true || vehicleLine(option.vehicle));
}

/** Up to `limit` usable options, lowest rank first. Missing `options` hides the card. */
export function visibleAlternatives(alternatives: unknown, limit = 3): AlternativeOptionInput[] {
  if (!alternatives || typeof alternatives !== 'object') return [];
  const options = (alternatives as { options?: unknown }).options;
  if (!Array.isArray(options)) return [];
  const ranked = options
    .map((option, index) => ({ option, index }))
    .filter((row): row is { option: AlternativeOptionInput; index: number } => !!row.option && typeof row.option === 'object' && optionHasContent(row.option as AlternativeOptionInput));
  ranked.sort((a, b) => {
    const ar = readinessNumber(a.option.rank);
    const br = readinessNumber(b.option.rank);
    if (ar == null && br == null) return a.index - b.index;
    if (ar == null) return 1;
    if (br == null) return -1;
    return ar - br || a.index - b.index;
  });
  return ranked.slice(0, Math.max(0, limit)).map((row) => row.option);
}

export function alternativeReasons(alternatives: unknown): string[] {
  if (!alternatives || typeof alternatives !== 'object') return [];
  const reasons = (alternatives as { reasons?: unknown }).reasons;
  return reasonChips(Array.isArray(reasons) ? (reasons as string[]) : null);
}

/** GET/POST …/auto-advance, a wrapped `{ autoAdvance }`, or a deal. Null when unusable. */
export function parseAutoAdvancePayload(payload: unknown): { auto: AutoAdvanceInput | null; minReadiness: number | null; deal: Record<string, unknown> | null; hold: Record<string, unknown> | null } | null {
  if (!payload || typeof payload !== 'object') return null;
  const root = payload as Record<string, unknown>;
  const nestedDeal = root.deal && typeof root.deal === 'object' ? (root.deal as Record<string, unknown>) : null;
  const source = firstObject(root.autoAdvance) || firstObject(nestedDeal?.autoAdvance) || (looksLikeAuto(root) ? root : null);
  const auto = source ? normalizeAuto(source) : null;
  const minReadiness = readinessNumber(root.minReadiness ?? source?.minReadiness ?? nestedDeal?.minReadiness);
  const hold = firstHold(root.autoAdvanceHold) || firstHold(root.hold) || firstHold(nestedDeal?.autoAdvanceHold) || firstHold(source?.hold) || firstHold(firstObject(nestedDeal?.autoAdvance)?.hold);
  if (!auto && minReadiness == null && !nestedDeal && !hold) return null;
  return { auto, minReadiness, deal: nestedDeal, hold };
}

function firstHold(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object') return null;
  const reasons = (value as { reasons?: unknown }).reasons;
  if (!Array.isArray(reasons) || !reasons.length) return null;
  return value as Record<string, unknown>;
}

function looksLikeAuto(value: Record<string, unknown>): boolean {
  return 'status' in value || 'label' in value || 'enabled' in value || 'paused' in value || 'waitingOn' in value || 'minReadiness' in value;
}

function normalizeAuto(source: Record<string, unknown>): AutoAdvanceInput | null {
  const auto: AutoAdvanceInput = {};
  if (typeof source.enabled === 'boolean') auto.enabled = source.enabled;
  if (typeof source.paused === 'boolean') auto.paused = source.paused;
  const status = plain(source.status);
  if (status) auto.status = status;
  const label = typeof source.label === 'string' ? source.label : null;
  if (label != null) auto.label = label;
  if (Array.isArray(source.waitingOn)) auto.waitingOn = source.waitingOn.filter((item) => typeof item === 'string') as string[];
  const min = readinessNumber(source.minReadiness);
  if (min != null) auto.minReadiness = min;
  if (auto.enabled == null && auto.paused == null && !auto.status && auto.label == null && !auto.waitingOn && auto.minReadiness == null) return null;
  return auto;
}

function firstObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function plain(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
}

function time(iso: string | null): number {
  if (!iso) return 0;
  const n = new Date(iso).getTime();
  return Number.isFinite(n) ? n : 0;
}
