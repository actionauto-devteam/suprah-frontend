/**
 * Multi-trade deals and purchase-contract fields.
 *
 * Both are off unless bootstrap sends `features`. With the flags missing,
 * callers keep the single `tradeIn` payload and the cash/finance types.
 * Trade credit is the allowance when that number is set, including 0,
 * otherwise the ACV, otherwise 0.
 */

export const MAX_TRADES = 8;

export interface DeskFeatures {
  multiTrade: boolean;
  purchaseContract: boolean;
  purchaseTypes: Array<'cash' | 'finance' | 'purchase_contract'>;
  purchaseContractDocuments: string[];
}

export interface TradeDraft {
  key: string;
  id: string;
  vin: string;
  color: string;
  year: string;
  make: string;
  model: string;
  trim: string;
  mileage: string;
  acv: string;
  allowance: string;
  desiredValue: string;
  payoff: string;
  payoffPerDiem: string;
  payoffGoodThrough: string;
  lienholder: string;
}

export interface TradeLine {
  key: string;
  label: string;
  value: number;
  acv: number | null;
  payoff: number | null;
}

export interface TradeTotals {
  tradeCount: number;
  tradeValue: number;
  tradePayoff: number;
  netTradeEquity: number;
}

const OFF: DeskFeatures = {
  multiTrade: false,
  purchaseContract: false,
  purchaseTypes: ['cash', 'finance'],
  purchaseContractDocuments: [],
};

const PURCHASE_TYPES = new Set(['cash', 'finance', 'purchase_contract']);

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function asRecord(row: unknown): Record<string, unknown> {
  return row && typeof row === 'object' ? (row as Record<string, unknown>) : {};
}

export function numOrU(v: unknown): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const x = typeof v === 'string' ? Number(String(v).replace(/[$,%\s]/g, '')) : Number(v);
  return Number.isFinite(x) ? x : undefined;
}

function text(v: unknown): string | undefined {
  if (v === undefined || v === null) return undefined;
  const s = String(v).trim();
  return s ? s : undefined;
}

function day(v: unknown): string {
  if (v == null || v === '') return '';
  const s = String(v);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

function field(v: unknown): string {
  return v == null ? '' : String(v);
}

export function readFeatures(boot: { features?: unknown } | null | undefined): DeskFeatures {
  const features = boot?.features;
  if (!features || typeof features !== 'object') return { ...OFF, purchaseTypes: [...OFF.purchaseTypes] };
  const row = features as Record<string, unknown>;
  const multiTrade = row.multiTrade === true;
  const purchaseContract = row.purchaseContract === true;
  if (!multiTrade && !purchaseContract) return { ...OFF, purchaseTypes: [...OFF.purchaseTypes] };
  let purchaseTypes: DeskFeatures['purchaseTypes'] = ['cash', 'finance'];
  if (purchaseContract) {
    const incoming = Array.isArray(row.purchaseTypes) ? row.purchaseTypes : ['cash', 'finance', 'purchase_contract'];
    const filtered = incoming.filter((item): item is 'cash' | 'finance' | 'purchase_contract' => typeof item === 'string' && PURCHASE_TYPES.has(item));
    purchaseTypes = filtered.length ? filtered : ['cash', 'finance', 'purchase_contract'];
  }
  let purchaseContractDocuments: string[] = [];
  if (purchaseContract) {
    const incoming = Array.isArray(row.purchaseContractDocuments) ? row.purchaseContractDocuments : ['drivers_license'];
    const filtered = incoming.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
    purchaseContractDocuments = filtered.length ? filtered : ['drivers_license'];
  }
  return { multiTrade, purchaseContract, purchaseTypes, purchaseContractDocuments };
}

export function newTradeKey(): string {
  return `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function emptyTrade(): TradeDraft {
  return {
    key: newTradeKey(),
    id: '',
    vin: '',
    color: '',
    year: '',
    make: '',
    model: '',
    trim: '',
    mileage: '',
    acv: '',
    allowance: '',
    desiredValue: '',
    payoff: '',
    payoffPerDiem: '',
    payoffGoodThrough: '',
    lienholder: '',
  };
}

export function tradeDraftFrom(row: unknown, key?: string): TradeDraft {
  const r = asRecord(row);
  const id = r.id == null || r.id === '' ? '' : String(r.id);
  return {
    key: key || id || newTradeKey(),
    id,
    vin: field(r.vin),
    color: field(r.color),
    year: field(r.year),
    make: field(r.make),
    model: field(r.model),
    trim: field(r.trim),
    mileage: field(r.mileage ?? r.miles),
    acv: field(r.acv),
    allowance: field(r.allowance),
    desiredValue: field(r.desiredValue),
    payoff: field(r.payoff),
    payoffPerDiem: field(r.payoffPerDiem),
    payoffGoodThrough: day(r.payoffGoodThrough),
    lienholder: field(r.lienholder),
  };
}

/** Allowance when it is set, including 0. Otherwise ACV. Otherwise 0. */
export function tradeCredit(trade: { allowance?: unknown; acv?: unknown } | null | undefined): number {
  if (!trade) return 0;
  const allowance = numOrU(trade.allowance);
  if (allowance != null) return allowance;
  const acv = numOrU(trade.acv);
  return acv != null ? acv : 0;
}

export function tradeTotals(trades: Array<{ allowance?: unknown; acv?: unknown; value?: unknown; payoff?: unknown }>): TradeTotals {
  let value = 0;
  let payoff = 0;
  for (const trade of trades) {
    const explicit = numOrU(trade.value);
    value += explicit != null ? explicit : tradeCredit(trade);
    payoff += numOrU(trade.payoff) ?? 0;
  }
  return {
    tradeCount: trades.length,
    tradeValue: round2(value),
    tradePayoff: round2(payoff),
    netTradeEquity: round2(value - payoff),
  };
}

/**
 * Trades to edit. A saved `trades` list wins. An empty list does not hide a
 * legacy trade that is still `tradeIn.present`.
 */
export function draftsFromDeal(deal: { trades?: unknown; tradeIn?: unknown } | null | undefined): TradeDraft[] {
  const trades = Array.isArray(deal?.trades) ? deal.trades : null;
  const tradeIn = asRecord(deal?.tradeIn);
  if (trades && trades.length) return trades.slice(0, MAX_TRADES).map((row) => tradeDraftFrom(row));
  if (tradeIn.present === true) return [tradeDraftFrom(tradeIn)];
  return [];
}

export function serializeTrades(drafts: TradeDraft[]): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const draft of drafts.slice(0, MAX_TRADES)) {
    const item: Record<string, unknown> = {};
    const vin = text(draft.vin);
    const year = numOrU(draft.year);
    const make = text(draft.make);
    const model = text(draft.model);
    const trim = text(draft.trim);
    const color = text(draft.color);
    const mileage = numOrU(draft.mileage);
    const acv = numOrU(draft.acv);
    const allowance = numOrU(draft.allowance);
    const desiredValue = numOrU(draft.desiredValue);
    const payoff = numOrU(draft.payoff);
    const payoffPerDiem = numOrU(draft.payoffPerDiem);
    const payoffGoodThrough = text(draft.payoffGoodThrough);
    const lienholder = text(draft.lienholder);
    if (vin) item.vin = vin;
    if (year != null) item.year = year;
    if (make) item.make = make;
    if (model) item.model = model;
    if (trim) item.trim = trim;
    if (color) item.color = color;
    if (mileage != null) item.mileage = mileage;
    if (acv != null) item.acv = acv;
    if (allowance != null) item.allowance = allowance;
    if (desiredValue != null) item.desiredValue = desiredValue;
    if (payoff != null) item.payoff = payoff;
    if (payoffPerDiem != null) item.payoffPerDiem = payoffPerDiem;
    if (payoffGoodThrough) item.payoffGoodThrough = payoffGoodThrough;
    if (lienholder) item.lienholder = lienholder;
    if (Object.keys(item).length) out.push(item);
  }
  return out;
}

/** First vehicle, with allowance and payoff set to the worksheet totals. */
export function legacyMirror(trades: Array<Record<string, unknown>>): Record<string, unknown> {
  if (!trades.length) return { present: false };
  const first = trades[0] || {};
  const totals = tradeTotals(trades);
  const out: Record<string, unknown> = {
    present: true,
    allowance: totals.tradeValue,
    payoff: totals.tradePayoff,
  };
  for (const key of ['vin', 'year', 'make', 'model', 'trim', 'color', 'mileage', 'acv', 'desiredValue', 'payoffPerDiem', 'payoffGoodThrough', 'lienholder']) {
    if (first[key] !== undefined) out[key] = first[key];
  }
  return out;
}

export function contractNumbers(input: { rate?: unknown; term?: unknown; monthlyPayment?: unknown }): { rate?: number; term?: number; monthlyPayment?: number } {
  const out: { rate?: number; term?: number; monthlyPayment?: number } = {};
  const rate = numOrU(input.rate);
  const term = numOrU(input.term);
  const monthlyPayment = numOrU(input.monthlyPayment);
  if (rate != null) out.rate = rate;
  if (term != null) out.term = term;
  if (monthlyPayment != null) out.monthlyPayment = monthlyPayment;
  return out;
}

/**
 * Adds `trades` and purchase-contract numbers only while the matching flag
 * is on. With both flags off the payload keeps the caller's `tradeIn` and
 * does not gain `trades`, `rate`, `term`, or `monthlyPayment`.
 */
export function withDeskFeatures<T extends { tradeIn?: unknown; fourSquare?: object }>(
  payload: T,
  input: {
    features: DeskFeatures;
    trades?: TradeDraft[];
    purchaseType?: string;
    rate?: unknown;
    term?: unknown;
    monthlyPayment?: unknown;
  },
): T {
  const fourSquare: Record<string, unknown> = { ...((payload.fourSquare as Record<string, unknown> | undefined) || {}) };
  delete fourSquare.rate;
  delete fourSquare.term;
  delete fourSquare.monthlyPayment;
  let purchaseType = input.purchaseType || (typeof fourSquare.purchaseType === 'string' ? fourSquare.purchaseType : undefined);
  if (purchaseType === 'purchase_contract' && !input.features.purchaseContract) purchaseType = 'finance';
  if (purchaseType) fourSquare.purchaseType = purchaseType;
  if (input.features.purchaseContract && purchaseType === 'purchase_contract') {
    Object.assign(fourSquare, contractNumbers(input));
  }
  const next = { ...payload, fourSquare } as T & { trades?: Record<string, unknown>[]; tradeIn?: unknown };
  if (input.features.multiTrade) {
    const trades = serializeTrades(input.trades || []);
    next.trades = trades;
    next.tradeIn = legacyMirror(trades);
  }
  return next;
}

/**
 * Lines for the four-square and the worksheet summary. `null` means this
 * payload has no `trades` array (or only an empty one hiding a legacy trade),
 * so the caller keeps rendering `tradeIn`.
 */
export function summaryTradeLines(deal: {
  trades?: unknown;
  tradeIn?: unknown;
  tradeCount?: unknown;
  tradeValue?: unknown;
  tradePayoff?: unknown;
  netTradeEquity?: unknown;
} | null | undefined): { lines: TradeLine[]; totals: TradeTotals } | null {
  if (!deal || !Array.isArray(deal.trades)) return null;
  const tradeIn = asRecord(deal.tradeIn);
  if (deal.trades.length === 0 && tradeIn.present === true) return null;
  const lines = deal.trades.map((row, index) => {
    const r = asRecord(row);
    const label = text(r.label) || [r.year, r.make, r.model].filter((part) => text(part)).join(' ') || `Trade ${index + 1}`;
    const value = numOrU(r.value);
    return {
      key: r.id != null && String(r.id) ? String(r.id) : `i-${index}`,
      label,
      value: value != null ? value : tradeCredit(r),
      acv: numOrU(r.acv) ?? null,
      payoff: numOrU(r.payoff) ?? null,
    };
  });
  const computed = tradeTotals(lines.map((line) => ({ value: line.value, payoff: line.payoff })));
  const count = numOrU(deal.tradeCount);
  const value = numOrU(deal.tradeValue);
  const payoff = numOrU(deal.tradePayoff);
  const equity = numOrU(deal.netTradeEquity);
  return {
    lines,
    totals: {
      tradeCount: count != null ? count : lines.length,
      tradeValue: value != null ? value : computed.tradeValue,
      tradePayoff: payoff != null ? payoff : computed.tradePayoff,
      netTradeEquity: equity != null ? equity : computed.netTradeEquity,
    },
  };
}

/** Queue badge. One trade, or no trades field, stays unlabeled. */
export function queueTradeLabel(deal: { tradeCount?: unknown; trades?: unknown } | null | undefined): string | null {
  if (!deal) return null;
  const count = typeof deal.tradeCount === 'number' ? deal.tradeCount : Array.isArray(deal.trades) ? deal.trades.length : 0;
  if (!(count > 1)) return null;
  return `${count} trades`;
}
