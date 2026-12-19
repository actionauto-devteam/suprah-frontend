/**
 * Turn-car helpers: formatters, staff query building, backend-room tiers,
 * what-if copy, share text, and accuracy parsing. Pure so node tests can load it.
 */

export type TurnCarSort = 'payment' | 'down' | 'rate' | 'fit';
export type TurnCarTier = 'full' | 'limited' | 'none';

export interface TurnCarLender {
  id: string;
  name: string;
}

export interface TurnCarOption {
  vehicleId: string;
  stockNumber: string;
  year: number | null;
  make: string;
  model: string;
  trim: string;
  bodyType: string;
  color: string;
  miles: number | null;
  price: number | null;
  bookValue: number | null;
  photoUrl: string;
  bestLender: TurnCarLender | null;
  rate: number | null;
  termMonths: number | null;
  payment: number | null;
  paymentWithBackend: number | null;
  paymentWithoutBackend: number | null;
  downNeeded: number | null;
  coSignerRequired: boolean | null;
  coSignerReason: string | null;
  stips: string[];
  ltv: number | null;
  backendRoom: number | null;
  backendRoomLimited: boolean;
  noBackendRoom: boolean;
  fitScore: number | null;
}

export interface TurnCarsList {
  enabled: boolean;
  generatedAt: string | null;
  facets: { bodyType: string[] };
  page: number;
  limit: number;
  total: number;
  top: TurnCarOption[];
  options: TurnCarOption[];
}

export interface TurnCarFilters {
  sort?: TurnCarSort | string;
  maxPayment?: number | string | null;
  maxDown?: number | string | null;
  noCoSigner?: boolean;
  bodyType?: string | null;
  page?: number;
  limit?: number;
}

export interface WhatIfInput {
  downPayment?: number | string | null;
  targetPayment?: number | string | null;
  coSigner?: boolean | { income?: number | string | null; creditScore?: number | string | null } | null;
  tradeIn?: { present?: boolean; allowance?: number | string | null; payoff?: number | string | null } | null;
}

export interface TurnCarDiff {
  beforeCount: number;
  afterCount: number;
  newlyQualified: number;
  lowestPaymentBefore: number | null;
  lowestPaymentAfter: number | null;
  summary: string;
}

export interface RecalculateResult {
  preview: boolean;
  persisted: boolean;
  options: TurnCarOption[];
  total: number;
  diff: TurnCarDiff | null;
}

export interface TurnCarsLinkCreated {
  url: string;
  expiresAt: string | null;
  showRates: boolean;
  showCreditDetails: boolean;
}

export interface TurnCarAccuracy {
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
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value != null && (typeof value === 'number' || typeof value === 'boolean') ? String(value) : '';
}

function finite(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const n = Number(value.replace(/[$,\s]/g, ''));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function unwrap(value: unknown): Record<string, unknown> | null {
  const row = asRecord(value);
  if (!row) return null;
  const inner = asRecord(row.data);
  if (inner && (row.success != null || row.statusCode != null) && !('options' in row) && !('enabled' in row) && !('url' in row) && !('diff' in row) && !('cars' in row)) {
    return inner;
  }
  return row;
}

export function formatMoney(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0, minimumFractionDigits: 0 });
}

export function formatPayment(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return `${formatMoney(value)}/mo`;
}

export function formatDown(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return `${formatMoney(value)} down`;
}

export function formatPaymentDown(payment: number | null | undefined, down: number | null | undefined): string {
  if (payment == null && down == null) return '—';
  const pay = payment == null ? '—' : `Est. ${formatMoney(payment)}/mo`;
  const d = down == null ? '—' : `${formatMoney(down)} down`;
  return `${pay} · ${d}`;
}

export function formatRate(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return `${value}%`;
}

export function formatLtv(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return `${Math.round(value * 10) / 10}%`;
}

export function formatMiles(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return `${Math.round(value).toLocaleString('en-US')} mi`;
}

export function vehicleTitle(row: { year?: number | null; make?: string; model?: string; trim?: string }): string {
  return [row.year, row.make, row.model, row.trim].filter(Boolean).join(' ') || 'Vehicle';
}

export function coSignerLabel(required: boolean | null | undefined, reason?: string | null): string {
  if (required === true) return 'Co-signer needed';
  if (required === false) return 'No co-signer';
  return reason ? reason : 'Co-signer unknown';
}

export function turnCarTier(option: Pick<TurnCarOption, 'backendRoomLimited' | 'noBackendRoom'>): TurnCarTier {
  if (option.noBackendRoom) return 'none';
  if (option.backendRoomLimited) return 'limited';
  return 'full';
}

export function turnCarTierLabel(tier: TurnCarTier): string {
  if (tier === 'limited') return 'Limited backend room';
  if (tier === 'none') return 'No backend room';
  return 'Full backend room';
}

export function groupTurnCarsByTier(options: TurnCarOption[]): { tier: TurnCarTier; label: string; options: TurnCarOption[] }[] {
  const buckets: Record<TurnCarTier, TurnCarOption[]> = { full: [], limited: [], none: [] };
  for (const option of options) buckets[turnCarTier(option)].push(option);
  return (['full', 'limited', 'none'] as TurnCarTier[])
    .filter((tier) => buckets[tier].length)
    .map((tier) => ({ tier, label: turnCarTierLabel(tier), options: buckets[tier] }));
}

const STAFF_SORTS = new Set(['payment', 'down', 'rate', 'fit']);

export function staffTurnCarsQuery(filters: TurnCarFilters = {}): Record<string, string> {
  const q: Record<string, string> = {};
  const sort = text(filters.sort);
  if (STAFF_SORTS.has(sort)) q.sort = sort;
  const maxPayment = finite(filters.maxPayment);
  if (maxPayment != null) q.maxPayment = String(maxPayment);
  const maxDown = finite(filters.maxDown);
  if (maxDown != null) q.maxDown = String(maxDown);
  if (filters.noCoSigner) q.noCoSigner = 'true';
  const bodyType = text(filters.bodyType);
  if (bodyType) q.bodyType = bodyType;
  if (filters.page && filters.page > 1) q.page = String(filters.page);
  if (filters.limit) q.limit = String(filters.limit);
  return q;
}

export function queryString(params: Record<string, string | number | boolean | null | undefined>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '' || v === false) continue;
    p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : '';
}

function lenderOf(value: unknown): TurnCarLender | null {
  const row = asRecord(value);
  if (!row) return null;
  const name = text(row.name);
  const id = text(row.id);
  if (!name && !id) return null;
  return { id, name: name || 'Lender' };
}

export function readTurnCarOption(value: unknown): TurnCarOption | null {
  const row = asRecord(value);
  if (!row) return null;
  const vehicleId = text(row.vehicleId || row.id);
  if (!vehicleId) return null;
  const stips = Array.isArray(row.stips) ? row.stips.map(text).filter(Boolean) : [];
  const paymentWithBackend = finite(row.paymentWithBackend ?? row.payment);
  return {
    vehicleId,
    stockNumber: text(row.stockNumber),
    year: finite(row.year),
    make: text(row.make),
    model: text(row.model),
    trim: text(row.trim),
    bodyType: text(row.bodyType),
    color: text(row.color),
    miles: finite(row.miles ?? row.mileage),
    price: finite(row.price),
    bookValue: finite(row.bookValue),
    photoUrl: text(row.photoUrl),
    bestLender: lenderOf(row.bestLender),
    rate: finite(row.rate),
    termMonths: finite(row.termMonths ?? row.term),
    payment: finite(row.payment) ?? paymentWithBackend,
    paymentWithBackend,
    paymentWithoutBackend: finite(row.paymentWithoutBackend),
    downNeeded: finite(row.downNeeded ?? row.down),
    coSignerRequired: row.coSignerRequired === true ? true : row.coSignerRequired === false ? false : null,
    coSignerReason: text(row.coSignerReason) || null,
    stips,
    ltv: finite(row.ltv),
    backendRoom: finite(row.backendRoom),
    backendRoomLimited: row.backendRoomLimited === true,
    noBackendRoom: row.noBackendRoom === true,
    fitScore: finite(row.fitScore),
  };
}

export function readTurnCarOptions(value: unknown): TurnCarOption[] {
  if (!Array.isArray(value)) return [];
  const out: TurnCarOption[] = [];
  for (const item of value) {
    const row = readTurnCarOption(item);
    if (row) out.push(row);
  }
  return out;
}

export function parseTurnCarsList(value: unknown): TurnCarsList {
  const row = unwrap(value) || {};
  const facets = asRecord(row.facets) || {};
  const bodyType = Array.isArray(facets.bodyType) ? facets.bodyType.map(text).filter(Boolean) : [];
  return {
    enabled: row.enabled !== false,
    generatedAt: text(row.generatedAt) || null,
    facets: { bodyType },
    page: finite(row.page) ?? 1,
    limit: finite(row.limit) ?? 50,
    total: finite(row.total) ?? 0,
    top: readTurnCarOptions(row.top),
    options: readTurnCarOptions(row.options),
  };
}

export function whatIfBody(input: WhatIfInput): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  const down = finite(input.downPayment);
  if (down != null) body.downPayment = down;
  const target = finite(input.targetPayment);
  if (target != null) body.targetPayment = target;
  if (input.coSigner === true) body.coSigner = true;
  else if (input.coSigner && typeof input.coSigner === 'object') {
    const income = finite(input.coSigner.income);
    const creditScore = finite(input.coSigner.creditScore);
    const co: Record<string, number> = {};
    if (income != null) co.income = income;
    if (creditScore != null) co.creditScore = creditScore;
    body.coSigner = Object.keys(co).length ? co : true;
  }
  if (input.tradeIn?.present) {
    body.tradeIn = {
      present: true,
      allowance: finite(input.tradeIn.allowance) ?? 0,
      payoff: finite(input.tradeIn.payoff) ?? 0,
    };
  }
  return body;
}

export function readTurnCarDiff(value: unknown): TurnCarDiff | null {
  const row = asRecord(value);
  if (!row) return null;
  const afterCount = finite(row.afterCount);
  const beforeCount = finite(row.beforeCount);
  if (afterCount == null && beforeCount == null && !text(row.summary)) return null;
  return {
    beforeCount: beforeCount ?? 0,
    afterCount: afterCount ?? 0,
    newlyQualified: finite(row.newlyQualified) ?? 0,
    lowestPaymentBefore: finite(row.lowestPaymentBefore),
    lowestPaymentAfter: finite(row.lowestPaymentAfter),
    summary: text(row.summary) || whatIfSummary({
      beforeCount: beforeCount ?? 0,
      afterCount: afterCount ?? 0,
      lowestPaymentAfter: finite(row.lowestPaymentAfter),
    }),
  };
}

export function whatIfSummary(diff: { beforeCount: number; afterCount: number; lowestPaymentAfter: number | null }): string {
  const from = diff.lowestPaymentAfter != null ? `, from ${formatMoney(diff.lowestPaymentAfter)}/mo` : '';
  return `Now qualifies on ${diff.afterCount} cars (was ${diff.beforeCount})${from}`;
}

export function parseRecalculate(value: unknown): RecalculateResult {
  const row = unwrap(value) || {};
  return {
    preview: row.preview === true,
    persisted: row.persisted === true,
    options: readTurnCarOptions(row.options),
    total: finite(row.total) ?? 0,
    diff: readTurnCarDiff(row.diff),
  };
}

export function parseTurnCarsLink(value: unknown): TurnCarsLinkCreated | null {
  const row = unwrap(value);
  if (!row) return null;
  const url = text(row.url);
  if (!url) return null;
  return {
    url,
    expiresAt: text(row.expiresAt) || null,
    showRates: row.showRates === true,
    showCreditDetails: row.showCreditDetails === true,
  };
}

export function turnCarsTextPreview(input: { firstName?: string | null; dealershipName?: string | null; url?: string | null; updated?: boolean }): string {
  const first = text(input.firstName) || 'there';
  const dealer = text(input.dealershipName) || 'the dealership';
  const url = text(input.url);
  if (input.updated) return `Hi ${first}, good news — your options at ${dealer} were updated: ${url} Reply STOP to opt out.`;
  return `Hi ${first}, here are cars you're pre-qualified for at ${dealer}: ${url} Estimates are subject to final lender approval. Reply STOP to opt out.`;
}

export function customerCarsPath(token: unknown): string {
  return `/cars/${encodeURIComponent(text(token))}`;
}

export function publicTurnCarsApiPath(token: unknown): string {
  return `/api/public/turn-cars/${encodeURIComponent(text(token))}`;
}

export function turnCarsTabCount(deal: unknown): number {
  const row = asRecord(deal);
  const turn = asRecord(row?.turnCar);
  const n = finite(turn?.optionsCount);
  return n == null ? 0 : Math.max(0, Math.round(n));
}

/** No lender fits, or the estimated payment is above the customer's target. */
export function noPathOnSelectedCar(deal: unknown): boolean {
  const row = asRecord(deal);
  if (!row) return false;
  const four = asRecord(row.fourSquare) || {};
  const purchase = text(four.purchaseType || row.purchaseType);
  if (purchase === 'cash' || purchase === 'purchase_contract') return false;
  const matches = Array.isArray(row.lenderMatches) ? row.lenderMatches : [];
  const fits = matches.filter((item) => text(asRecord(item)?.fit) && text(asRecord(item)?.fit) !== 'fail');
  if (!fits.length) return true;
  const desired = finite(four.desiredPayment);
  const selected = asRecord(row.selectedLender);
  const analysis = asRecord(row.analysis);
  const payment = finite(selected?.payment) ?? finite(row.estPayment) ?? finite(analysis?.estPayment);
  if (desired != null && payment != null && payment > desired) return true;
  return false;
}

export function shouldOpenTurnCarsTab(deal: unknown, tabParam?: string | null): boolean {
  if (text(tabParam) === 'turn-cars') return true;
  return turnCarsTabCount(deal) > 0 && noPathOnSelectedCar(deal);
}

export function customerPickVehicleId(deal: unknown): string | null {
  const pick = asRecord(asRecord(deal)?.customerPick);
  const id = text(pick?.vehicleId);
  return id || null;
}

export function formatTurnCarHitRate(rate: unknown): string {
  const n = finite(rate);
  if (n == null) return '—';
  // Backend sends 0–100 (one decimal). Older 0–1 shares still render.
  const pct = n > 0 && n <= 1 ? n * 100 : n;
  return `${Math.round(pct * 10) / 10}%`;
}

export function parseTurnCarAccuracy(value: unknown): TurnCarAccuracy | null {
  const root = unwrap(value) || asRecord(value);
  const row = asRecord(root?.turnCars) || (root && ('offered' in root || 'byLender' in root) ? root : null);
  if (!row) return null;
  const byMethodRaw = asRecord(asRecord(row.customerLink)?.byMethod) || {};
  const link = asRecord(row.customerLink) || {};
  const byLender = Array.isArray(row.byLender)
    ? row.byLender.map((item) => {
        const rec = asRecord(item) || {};
        return {
          lenderId: text(rec.lenderId),
          lenderName: text(rec.lenderName) || 'Lender',
          offered: finite(rec.offered) ?? 0,
          chosen: finite(rec.chosen) ?? 0,
          sold: finite(rec.sold) ?? 0,
          rate: finite(rec.rate) ?? 0,
        };
      })
    : [];
  return {
    offered: finite(row.offered) ?? 0,
    chosen: finite(row.chosen) ?? 0,
    sold: finite(row.sold) ?? 0,
    rate: finite(row.rate) ?? 0,
    byLender,
    customerLink: {
      created: finite(link.created) ?? 0,
      views: finite(link.views) ?? 0,
      picks: finite(link.picks) ?? 0,
      soldAfterPick: finite(link.soldAfterPick) ?? 0,
      byMethod: {
        text: finite(byMethodRaw.text) ?? 0,
        copy: finite(byMethodRaw.copy) ?? 0,
        in_person: finite(byMethodRaw.in_person) ?? 0,
        unshared: finite(byMethodRaw.unshared) ?? 0,
      },
    },
  };
}

export function shareMethodLabel(method: unknown): string {
  const key = text(method);
  if (key === 'text') return 'Text';
  if (key === 'copy') return 'Copy link';
  if (key === 'in_person') return 'In person';
  if (key === 'unshared') return 'Not shared';
  return key || '—';
}

export function lastViewedLabel(iso: unknown, views: unknown): string {
  const count = finite(views) ?? 0;
  const when = text(iso);
  if (!count && !when) return 'Not viewed yet';
  const viewBit = count === 1 ? '1 view' : `${count} views`;
  if (!when) return viewBit;
  const d = new Date(when);
  if (Number.isNaN(d.getTime())) return viewBit;
  return `${viewBit} · last viewed ${d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`;
}
