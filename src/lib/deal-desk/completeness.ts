/**
 * Submit completeness gate.
 *
 * Contract: docs/deal-desk-completeness-gate-api.md
 *   deal.missing?: { code, label }[]   (`key` accepted as an alias)
 *   deal.incomplete?: boolean
 *   deal.submitOverride?: { reason, at, by, missing } | null
 *   permissions.submitOverride
 *   POST /deals/:id/submit  { override: true, overrideReason }
 *
 * When every field is absent the helpers return empty / false and the desk
 * stays as it is.
 */

export interface MissingItem {
  /** Machine code from the API (`code`, or `key` on an older payload). */
  key: string;
  code: string;
  label: string;
}

export interface SubmitOverrideRecord {
  reason?: string | null;
  at?: string | null;
  by?: { id?: string; name?: string } | null;
  missing?: unknown;
}

export interface CompletenessDeal {
  stage?: string | null;
  missing?: unknown;
  missingItems?: unknown;
  missingFields?: unknown;
  incomplete?: unknown;
  isIncomplete?: unknown;
  completenessIncomplete?: unknown;
  completeness?: unknown;
  submitOverride?: unknown;
  dead?: unknown;
  salesperson?: { id?: string | null } | null;
  createdBy?: { id?: string | null } | null;
}

export interface CompletenessRoles {
  isStaff?: boolean;
  isManager?: boolean;
  isAdmin?: boolean;
}

/** Stages the salesperson can still edit before the deal is on the live desk. */
export const EDITABLE_INCOMPLETE_STAGES = new Set(['draft', 'needs_info']);

const KEY_LABELS: Record<string, string> = {
  customername: 'Customer name',
  customer: 'Customer name',
  name: 'Customer name',
  customercontact: 'Customer phone or email',
  phone: 'Phone or email',
  email: 'Phone or email',
  phoneoremail: 'Phone or email',
  contact: 'Phone or email',
  salesperson: 'Salesperson',
  owner: 'Salesperson',
  salesrep: 'Salesperson',
  vehicleid: 'Stock number or VIN',
  vehicle: 'Vehicle',
  stock: 'Vehicle',
  stocknumber: 'Vehicle',
  vin: 'Vehicle',
  paymentmethod: 'Payment method',
  purchasetype: 'Payment method (cash or finance)',
  payment: 'Payment method',
  downpayment: 'Down payment',
  cashamount: 'Cash amount',
  down: 'Cash amount',
  creditapp: 'Credit application',
  creditapplication: 'Credit app',
  creditscore: 'Credit score or tier',
  credittier: 'Credit score or tier',
  score: 'Credit score or tier',
  tier: 'Credit score or tier',
  tradevehicle: 'Trade year/make/model or VIN',
  tradepayoff: "Trade payoff or 'no payoff'",
  trade: 'Trade info',
  tradein: 'Trade info',
  tradeinfo: 'Trade info',
};

const FI_GAP_KEYS = new Set([
  'grossmonthlyincome',
  'monthlyincome',
  'creditauthorization',
  'creditconsent',
  'consent',
  'driverslicense',
  'driverlicense',
  'driverslicence',
  'rate',
  'term',
  'monthlypayment',
]);

function canon(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function labelFor(key: string, given?: string): string {
  if (given && given.trim()) return given.trim();
  return KEY_LABELS[canon(key)] || key.trim();
}

function itemFrom(raw: unknown): MissingItem | null {
  if (typeof raw === 'string' && raw.trim()) {
    const key = raw.trim();
    return { key, code: key, label: labelFor(key) };
  }
  const row = asRecord(raw);
  if (!row) return null;
  if (row.missing === false || row.ok === true || row.present === true || row.complete === true) return null;
  const key = [row.code, row.key, row.field, row.id].find((v) => typeof v === 'string' && v.trim()) as string | undefined;
  const label = [row.label, row.message, row.name].find((v) => typeof v === 'string' && v.trim()) as string | undefined;
  if (!key && !label) return null;
  const resolvedKey = (key || label || '').trim();
  return { key: resolvedKey, code: resolvedKey, label: labelFor(resolvedKey, label) };
}

function parseList(raw: unknown): MissingItem[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const out: MissingItem[] = [];
  for (const entry of raw) {
    const item = itemFrom(entry);
    if (!item) continue;
    const id = canon(item.key) || canon(item.label);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(item);
  }
  return out;
}

function isFiGapItem(raw: unknown): boolean {
  const row = asRecord(raw);
  if (!row) {
    if (typeof raw === 'string') return FI_GAP_KEYS.has(canon(raw));
    return false;
  }
  if ('blocksFi' in row || 'blocksSubmit' in row) return true;
  const key = [row.code, row.key, row.label].find((v) => typeof v === 'string') as string | undefined;
  return !!key && FI_GAP_KEYS.has(canon(key));
}

/** True when the array is the F&I gap list, not the submit completeness list. */
export function isFiGapList(raw: unknown): boolean {
  if (!Array.isArray(raw) || !raw.length) return false;
  return raw.some(isFiGapItem);
}

function listsFrom(deal: CompletenessDeal | null | undefined): unknown[] {
  if (!deal) return [];
  const nested = asRecord(deal.completeness);
  return [
    deal.missing,
    nested?.missing,
    nested?.items,
    deal.missingFields,
    deal.missingItems,
  ];
}

/**
 * Server missing-items list, or null when the payload does not include one.
 * An empty array means the deal is complete.
 */
function submitItemsFromMissingItems(raw: unknown): MissingItem[] | null {
  if (!Array.isArray(raw)) return null;
  const flagged = raw.some((item) => {
    const row = asRecord(item);
    return !!row && 'blocksSubmit' in row;
  });
  if (!flagged) {
    if (isFiGapList(raw)) return null;
    return parseList(raw);
  }
  return parseList(raw.filter((item) => asRecord(item)?.blocksSubmit === true));
}

export function readMissingItems(deal: CompletenessDeal | null | undefined): MissingItem[] | null {
  if (!deal) return null;
  const nested = asRecord(deal.completeness);
  for (const raw of [deal.missing, nested?.missing, nested?.items, deal.missingFields]) {
    if (!Array.isArray(raw)) continue;
    if (isFiGapList(raw) && !raw.some((item) => asRecord(item)?.blocksSubmit === true && asRecord(item)?.blocksFi !== true)) continue;
    return parseList(raw);
  }
  return submitItemsFromMissingItems(deal.missingItems);
}

function flagFrom(value: unknown): boolean | null {
  if (value === true) return true;
  if (value === false) return false;
  return null;
}

/** Incomplete flag. False when the field is absent so older payloads stay quiet. */
export function readIncomplete(deal: CompletenessDeal | null | undefined): boolean {
  if (!deal) return false;
  const nested = asRecord(deal.completeness);
  const flags = [
    flagFrom(deal.incomplete),
    flagFrom(deal.isIncomplete),
    flagFrom(deal.completenessIncomplete),
    flagFrom(nested?.incomplete),
  ];
  for (const flag of flags) if (flag !== null) return flag;
  const missing = readMissingItems(deal);
  return !!(missing && missing.length);
}

export function isEditableIncompleteStage(stage?: string | null): boolean {
  return !!stage && EDITABLE_INCOMPLETE_STAGES.has(stage);
}

/** Submitted or later — these deals are not pulled back when incomplete. */
export function isPastSubmitted(stage?: string | null): boolean {
  if (!stage) return false;
  return stage !== 'draft' && stage !== 'needs_info';
}

export function showIncompleteBadge(deal: CompletenessDeal | null | undefined): boolean {
  return !!deal && isPastSubmitted(deal.stage) && readIncomplete(deal);
}

export function showSubmitChecklist(deal: CompletenessDeal | null | undefined): boolean {
  if (!deal || !isEditableIncompleteStage(deal.stage)) return false;
  const missing = readMissingItems(deal);
  return !!(missing && missing.length);
}

export function missingLine(items: MissingItem[] | null | undefined): string {
  if (!items?.length) return '';
  return `Missing: ${items.map((item) => item.label).join(', ')}`;
}

export function readSubmitOverride(deal: CompletenessDeal | null | undefined): SubmitOverrideRecord | null {
  const row = asRecord(deal?.submitOverride);
  if (!row) return null;
  return {
    reason: typeof row.reason === 'string' ? row.reason : typeof row.overrideReason === 'string' ? row.overrideReason : null,
    at: typeof row.at === 'string' ? row.at : null,
    by: asRecord(row.by) as SubmitOverrideRecord['by'],
    missing: row.missing,
  };
}

export function canOverrideSubmit(
  roles?: CompletenessRoles | null,
  opts?: { permissions?: { submitOverride?: boolean } | null; deal?: CompletenessDeal | null },
): boolean {
  if (opts?.permissions && typeof opts.permissions.submitOverride === 'boolean') {
    return opts.permissions.submitOverride;
  }
  if (opts?.deal && !isEditableIncompleteStage(opts.deal.stage)) return false;
  if (readSubmitOverride(opts?.deal)) return false;
  return !!(roles?.isStaff || roles?.isManager || roles?.isAdmin);
}

/** Body for a staff/manager override. Reason must be at least 3 characters. */
export function submitOverrideBody(reason: string): { override: true; overrideReason: string } {
  return { override: true, overrideReason: reason.trim() };
}

export function overrideReasonReady(reason: string): boolean {
  return reason.trim().length >= 3;
}

/** Stages the owning salesperson / creator can still edit. */
export const OWNER_EDIT_STAGES = new Set([
  'draft',
  'needs_info',
  'submitted',
  'picked_up',
  'processing',
  'structured',
  'ready_for_fi',
  'offered',
  'working',
]);

export function isDealOwner(
  deal: { salesperson?: { id?: string | null } | null; createdBy?: { id?: string | null } | null } | null | undefined,
  meId?: string | null,
): boolean {
  if (!deal || !meId) return false;
  return deal.salesperson?.id === meId || deal.createdBy?.id === meId;
}

/**
 * Edit access. Trust `permissions.edit` when the server sends it true.
 * If it is missing or false, the owner can still edit through Working / Deposit.
 */
export function canEditDeal(opts: {
  permissions?: { edit?: boolean } | null;
  deal?: CompletenessDeal | null;
  meId?: string | null;
}): boolean {
  if (opts.permissions?.edit === true) return true;
  const deal = opts.deal;
  if (!deal || deal.dead) return false;
  if (!deal.stage || !OWNER_EDIT_STAGES.has(deal.stage)) return false;
  return isDealOwner(deal, opts.meId);
}

export interface FieldTarget {
  step: number;
  field: string;
}

/** Form step and `data-deal-field` for a missing-item key. */
export function fieldTarget(key: string, opts?: { cash?: boolean }): FieldTarget {
  const id = canon(key);
  if (id === 'customername' || id === 'customer' || id === 'name' || id === 'firstname' || id === 'lastname') {
    return { step: 0, field: 'customer_name' };
  }
  if (id === 'phone' || id === 'email' || id === 'phoneoremail' || id === 'contact' || id === 'customercontact') {
    return { step: 0, field: 'contact' };
  }
  if (id === 'salesperson' || id === 'owner' || id === 'salesrep') {
    return { step: 0, field: 'salesperson' };
  }
  if (id === 'paymentmethod' || id === 'purchasetype' || id === 'payment') {
    return { step: 0, field: 'payment_method' };
  }
  if (id === 'vehicle' || id === 'stock' || id === 'stocknumber' || id === 'vin' || id === 'vehicleid') {
    return { step: 1, field: 'vehicle' };
  }
  if (id === 'tradepayoff') {
    return { step: opts?.cash ? 1 : 2, field: 'trade_payoff' };
  }
  if (id === 'trade' || id === 'tradein' || id === 'tradeinfo' || id === 'tradevehicle') {
    return { step: 1, field: 'trade' };
  }
  if (id === 'downpayment' || id === 'cashamount' || id === 'down') {
    return { step: opts?.cash ? 1 : 2, field: 'down_payment' };
  }
  if (id === 'creditapp' || id === 'creditapplication') {
    return { step: 4, field: 'credit_app' };
  }
  if (id === 'creditscore' || id === 'credittier' || id === 'score' || id === 'tier') {
    return { step: 3, field: 'credit_score' };
  }
  return { step: 0, field: 'customer_name' };
}

export function editDealHref(dealId: string, key?: string): string {
  const base = `/crm/deal-desk/new?edit=${encodeURIComponent(dealId)}`;
  return key ? `${base}&focus=${encodeURIComponent(key)}` : base;
}

function errorPayload(error: unknown): Record<string, unknown> | null {
  if (!error || typeof error !== 'object') return null;
  const row = error as Record<string, unknown>;
  const payload = asRecord(row.payload) || asRecord(row.details) || row;
  return payload;
}

/** Missing items from a blocked submit response, or null when the error is unrelated. */
export function missingFromError(error: unknown): MissingItem[] | null {
  const payload = errorPayload(error);
  if (!payload) return null;
  const nested = asRecord(payload.deal);
  const fromPayload = readMissingItems(payload as CompletenessDeal)
    || (nested ? readMissingItems(nested as CompletenessDeal) : null);
  if (fromPayload) return fromPayload;
  const details = Array.isArray((error as { details?: unknown }).details)
    ? ((error as { details: unknown[] }).details)
    : null;
  if (details?.length && !isFiGapList(details)) {
    const list = parseList(details);
    if (list?.length) return list;
  }
  return null;
}

export interface CompletenessSnapshot {
  customerName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  email?: string | null;
  salesperson?: string | null;
  stockNumber?: string | null;
  vin?: string | null;
  purchaseType?: string | null;
  downPayment?: number | string | null;
  creditScore?: number | string | null;
  creditTier?: string | null;
  creditAppOnFile?: boolean | null;
  hasTrade?: boolean | null;
  tradeInfo?: string | null;
  tradePayoffOk?: boolean | null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
}

function amountSet(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'string' || !value.trim()) return false;
  return Number.isFinite(Number(value.replace(/[$,\s]/g, '')));
}

/** Which completeness keys the current deal or form already satisfies. */
export function snapshotFromDeal(deal: {
  customerName?: string | null;
  customer?: { firstName?: string | null; lastName?: string | null; phone?: string | null; email?: string | null } | null;
  salesperson?: { name?: string | null } | null;
  worksheet?: { salesRepName?: string | null } | null;
  stockNumber?: string | null;
  vehicle?: { stockNumber?: string | null; vin?: string | null } | null;
  purchaseType?: string | null;
  fourSquare?: { purchaseType?: string | null; downPayment?: number | string | null } | null;
  creditApp?: { creditScore?: number | string | null; creditTier?: string | null } | null;
  creditAppReceived?: boolean | null;
  documents?: { kind?: string | null }[] | null;
  tradeIn?: { present?: boolean; year?: unknown; make?: unknown; model?: unknown; vin?: unknown; payoff?: unknown; noPayoff?: unknown } | null;
  trades?: { year?: unknown; make?: unknown; model?: unknown; vin?: unknown; payoff?: unknown; noPayoff?: unknown }[] | null;
  tradeCount?: number | null;
  source?: string | null;
} | null | undefined): CompletenessSnapshot {
  if (!deal) return {};
  const docs = Array.isArray(deal.documents) ? deal.documents : [];
  const sourceKey = String(deal.source || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const creditAppOnFile = deal.creditAppReceived === true
    || sourceKey === 'dealerscloud' || sourceKey === 'creditapp' || sourceKey === 'creditapplication'
    || docs.some((doc) => /credit[_-]?app/i.test(String(doc.kind || '')));
  const trades = Array.isArray(deal.trades) ? deal.trades : [];
  const trade = deal.tradeIn;
  const hasTrade = trade?.present === true || trades.length > 0 || (typeof deal.tradeCount === 'number' && deal.tradeCount > 0);
  const tradeBits = [
    trade?.year, trade?.make, trade?.model, trade?.vin,
    ...trades.flatMap((row) => [row.year, row.make, row.model, row.vin]),
  ].map(text).filter(Boolean);
  const payoffSet = (row: { payoff?: unknown; noPayoff?: unknown } | null | undefined) =>
    !!row && (row.noPayoff === true || amountSet(row.payoff));
  const tradePayoffOk = !hasTrade || (trades.length ? trades.every(payoffSet) : payoffSet(trade));
  return {
    customerName: deal.customerName,
    firstName: deal.customer?.firstName,
    lastName: deal.customer?.lastName,
    phone: deal.customer?.phone,
    email: deal.customer?.email,
    salesperson: deal.worksheet?.salesRepName || deal.salesperson?.name,
    stockNumber: deal.vehicle?.stockNumber || deal.stockNumber,
    vin: deal.vehicle?.vin,
    purchaseType: deal.fourSquare?.purchaseType || deal.purchaseType,
    downPayment: deal.fourSquare?.downPayment,
    creditScore: deal.creditApp?.creditScore,
    creditTier: deal.creditApp?.creditTier,
    creditAppOnFile,
    hasTrade,
    tradeInfo: tradeBits.join(' '),
    tradePayoffOk,
  };
}

export function filledKeys(snapshot: CompletenessSnapshot): Record<string, boolean> {
  const name = text(snapshot.customerName) || [snapshot.firstName, snapshot.lastName].map(text).filter(Boolean).join(' ');
  const contact = !!(text(snapshot.phone) || text(snapshot.email));
  const vehicle = !!(text(snapshot.stockNumber) || text(snapshot.vin));
  const payment = /^(cash|finance|purchasecontract)$/.test(canon(text(snapshot.purchaseType)));
  const down = amountSet(snapshot.downPayment);
  const score = amountSet(snapshot.creditScore) || !!text(snapshot.creditTier);
  const tradeOk = snapshot.hasTrade !== true || !!text(snapshot.tradeInfo);
  return {
    customername: !!name,
    customer: !!name,
    name: !!name,
    customercontact: contact,
    phone: contact,
    email: contact,
    phoneoremail: contact,
    contact,
    salesperson: !!text(snapshot.salesperson),
    owner: !!text(snapshot.salesperson),
    salesrep: !!text(snapshot.salesperson),
    vehicleid: vehicle,
    vehicle,
    stock: vehicle,
    stocknumber: vehicle,
    vin: vehicle,
    paymentmethod: payment,
    purchasetype: payment,
    payment,
    downpayment: down,
    cashamount: down,
    down,
    creditapp: snapshot.creditAppOnFile === true,
    creditapplication: snapshot.creditAppOnFile === true,
    creditscore: score,
    credittier: score,
    score,
    tier: score,
    tradevehicle: tradeOk,
    trade: tradeOk,
    tradein: tradeOk,
    tradeinfo: tradeOk,
    tradepayoff: snapshot.tradePayoffOk !== false,
  };
}

/**
 * Drop items the live form has already filled, so the checklist updates
 * without an extra save. Unknown keys stay until the server clears them.
 */
export function remainingMissing(
  items: MissingItem[] | null | undefined,
  filled: Record<string, boolean>,
): MissingItem[] {
  if (!items?.length) return [];
  return items.filter((item) => {
    const id = canon(item.key) || canon(item.label);
    if (id in filled) return !filled[id];
    return true;
  });
}

/**
 * Submit-gate items the chosen deal type does not need.
 *
 * The server's `missing` list describes the deal as it was last saved. When the
 * form switches the deal type to Cash or Purchase contract before saving, the
 * finance-only items (credit application, credit score or tier) no longer
 * block submit. A cash deal also does not need a down payment once a sale
 * price or vehicle price is entered (the server's "Cash amount" rule).
 * Purchase contracts keep the down payment requirement.
 */
export function missingForDealType(
  items: MissingItem[] | null | undefined,
  dealType: { purchaseType?: string | null; hasPrice?: boolean | null } | null | undefined,
): MissingItem[] {
  if (!items?.length) return [];
  const type = canon(text(dealType?.purchaseType));
  if (type !== 'cash' && type !== 'purchasecontract') return [...items];
  return items.filter((item) => {
    const id = canon(text(item.key) || text(item.code));
    const label = canon(text(item.label));
    const credit = /^(creditapp|creditapplication|creditscore|credittier|score|tier)$/.test(id)
      || /^(creditapplication|creditapp|creditscoreortier)$/.test(label);
    if (credit) return false;
    if (type === 'cash' && dealType?.hasPrice === true && (id === 'downpayment' || label === 'downpayment')) return false;
    return true;
  });
}
