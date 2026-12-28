/**
 * Gaps the desk can fill in after a deal is submitted.
 *
 * A server `missingItems` list wins when the payload includes one, including
 * an empty list. Items that block neither submit nor F&I (stock number) are
 * left off the checklist. Otherwise the checklist is computed from fields the
 * deal already carries.
 */

export interface GapItem {
  label: string;
  blocksSubmit: boolean;
  /** Still required before Structured, Ready for F&I, or In F&I. */
  blocksFi: boolean;
}

export interface DealGapInput {
  purchaseType?: string | null;
  fourSquare?: {
    purchaseType?: string | null;
    /** Purchase-contract APR. 0 is set. */
    rate?: number | string | null;
    /** Purchase-contract months. Set when at least 1. */
    term?: number | string | null;
    /** Purchase-contract payment. Set when greater than 0. */
    monthlyPayment?: number | string | null;
  } | null;
  creditApp?: {
    grossMonthlyIncome?: number | string | null;
    consent?: { granted?: boolean } | null;
    consentGranted?: boolean;
  } | null;
  documents?: { kind?: string | null }[] | null;
  /** True when the backend already knows this deal came in as a credit app. */
  creditAppReceived?: boolean | null;
  source?: string | null;
  /** Server-provided gap list. An array (even empty) is the source of truth. */
  missing?: unknown;
  missingItems?: unknown;
}

const KEY_LABELS: Record<string, string> = {
  grossmonthlyincome: 'Monthly income',
  monthlyincome: 'Monthly income',
  creditauthorization: 'Credit authorization',
  creditconsent: 'Credit authorization',
  consent: 'Credit authorization',
  creditapp: 'Credit app',
  creditapplication: 'Credit app',
  creditapplicationdocument: 'Credit app',
  documentcreditapp: 'Credit app',
  driverslicense: "Driver's license",
  driverlicense: "Driver's license",
  driverslicence: "Driver's license",
  documentdriverslicense: "Driver's license",
  rate: 'Rate',
  term: 'Term',
  monthlypayment: 'Monthly payment',
};

const CREDIT_APP_KINDS = new Set(['credit_app', 'credit_application', 'creditapp']);
const LICENSE_KINDS = new Set(['drivers_license', 'driver_license', 'drivers_licence', 'driverslicense']);

/** Moves into Structured, Ready for F&I, and In F&I. */
export const STAGE_GATE_ACTIONS = new Set(['analyze', 'approve', 'startFi']);

function purchaseTypeOf(deal: DealGapInput): string {
  return deal.purchaseType || deal.fourSquare?.purchaseType || '';
}

function isCash(deal: DealGapInput): boolean {
  return purchaseTypeOf(deal) === 'cash';
}

function isPurchaseContract(deal: DealGapInput): boolean {
  return purchaseTypeOf(deal) === 'purchase_contract';
}

/** 0% is a real contract rate. Blank is not. */
function rateSet(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0;
  if (typeof value !== 'string' || !value.trim()) return false;
  const n = Number(value.replace(/[$,%\s]/g, ''));
  return Number.isFinite(n) && n >= 0;
}

/** A term counts once it is at least one month. */
function termSet(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 1;
  if (typeof value !== 'string' || !value.trim()) return false;
  const n = Number(value.replace(/[$,\s]/g, ''));
  return Number.isFinite(n) && n >= 1;
}

function positiveAmount(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0;
  if (typeof value !== 'string') return false;
  const n = Number(value.replace(/[$,\s]/g, ''));
  return Number.isFinite(n) && n > 0;
}

function canonicalLabel(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const key = trimmed.toLowerCase().replace(/^document[:\s]*/i, '').replace(/[^a-z0-9]/g, '');
  return KEY_LABELS[key] || trimmed;
}

function gapFromItem(item: unknown): GapItem | null {
  if (typeof item === 'string') {
    const label = canonicalLabel(item);
    return label ? { label, blocksSubmit: false, blocksFi: false } : null;
  }
  if (!item || typeof item !== 'object') return null;
  const row = item as Record<string, unknown>;
  if (row.missing === false || row.ok === true || row.present === true || row.complete === true) return null;
  const text = [row.label, row.message, row.name, row.key, row.code].find((v) => typeof v === 'string' && v.trim()) as string | undefined;
  const label = text ? (typeof row.label === 'string' && row.label.trim() ? row.label.trim() : canonicalLabel(text)) : '';
  if (!label) return null;
  const flagged = 'blocksSubmit' in row || 'blocksFi' in row;
  const blocksSubmit = row.blocksSubmit === true;
  const blocksFi = row.blocksFi === true;
  // Stock number and anything else that blocks neither step is noise on the card.
  if (flagged && !blocksSubmit && !blocksFi) return null;
  return { label, blocksSubmit, blocksFi };
}

function normalizeList(items: unknown[]): GapItem[] {
  const seen = new Set<string>();
  const out: GapItem[] = [];
  for (const item of items) {
    const gap = gapFromItem(item);
    if (!gap || seen.has(gap.label)) continue;
    seen.add(gap.label);
    out.push(gap);
  }
  return out;
}

/** `{ code, label }` submit-gate rows (`key` is an alias), not the F&I gap list. */
function isCompletenessMissingList(items: unknown[]): boolean {
  if (!items.length) return false;
  return items.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const row = item as Record<string, unknown>;
    const id = typeof row.code === 'string' || typeof row.key === 'string';
    return id && typeof row.label === 'string' && !('blocksFi' in row) && !('blocksSubmit' in row);
  });
}

function serverList(deal: DealGapInput): GapItem[] | null {
  if (Array.isArray(deal.missingItems) && !isCompletenessMissingList(deal.missingItems)) {
    return normalizeList(deal.missingItems);
  }
  if (Array.isArray(deal.missing) && !isCompletenessMissingList(deal.missing)) {
    return normalizeList(deal.missing);
  }
  return null;
}

function hasKind(documents: { kind?: string | null }[], names: Set<string>): boolean {
  return documents.some((doc) => names.has(String(doc.kind || '').toLowerCase().replace(/[\s-]+/g, '_')));
}

function later(label: string): GapItem {
  return { label, blocksSubmit: false, blocksFi: true };
}

function computedList(deal: DealGapInput): GapItem[] {
  const documents = Array.isArray(deal.documents) ? deal.documents : [];
  const missing: GapItem[] = [];
  if (isPurchaseContract(deal)) {
    if (!positiveAmount(deal.creditApp?.grossMonthlyIncome)) missing.push(later('Gross monthly income'));
    if (!rateSet(deal.fourSquare?.rate)) missing.push(later('Rate'));
    if (!termSet(deal.fourSquare?.term)) missing.push(later('Term'));
    if (!positiveAmount(deal.fourSquare?.monthlyPayment)) missing.push(later('Monthly payment'));
  } else if (!isCash(deal)) {
    if (!positiveAmount(deal.creditApp?.grossMonthlyIncome)) missing.push(later('Monthly income'));
    const consent = deal.creditApp?.consent?.granted === true || deal.creditApp?.consentGranted === true;
    if (!consent) missing.push(later('Credit authorization'));
    if (!hasKind(documents, CREDIT_APP_KINDS)) missing.push(later('Credit app'));
  }
  if (!hasKind(documents, LICENSE_KINDS)) missing.push(later("Driver's license"));
  return missing;
}

/**
 * Gaps still worth showing, or null when this payload can't say. An empty
 * array means every tracked item is filled in. Items that block F&I carry
 * `blocksFi` so the card can label them.
 */
export function missingDealItems(deal: DealGapInput | null | undefined): GapItem[] | null {
  if (!deal) return null;
  const fromServer = serverList(deal);
  if (fromServer) return fromServer;
  if (!deal.creditApp || typeof deal.creditApp !== 'object') return null;
  return computedList(deal);
}

/**
 * Badge when the server says a credit app arrived. If that flag is missing,
 * fall back to the deal source (older payloads).
 */
export function creditAppReceivedVisible(deal: {
  creditAppReceived?: boolean | null;
  source?: unknown;
  purchaseType?: string | null;
  fourSquare?: { purchaseType?: string | null } | null;
} | null | undefined): boolean {
  if (!deal) return false;
  // The server sends false for a purchase contract while that flag is on.
  // An explicit boolean still wins, so a flag-off payload that says true
  // keeps the badge it has today.
  if (typeof deal.creditAppReceived === 'boolean') return deal.creditAppReceived;
  if ((deal.purchaseType || deal.fourSquare?.purchaseType) === 'purchase_contract') return false;
  return isCreditAppSource(deal.source);
}

/**
 * Amber "No credit app yet" when the server says the application is missing.
 * Cash and purchase-contract deals skip it. An omitted flag stays hidden so
 * older payloads keep today's layout. This is a label only.
 */
export function creditAppMissingVisible(deal: {
  creditAppReceived?: boolean | null;
  source?: unknown;
  purchaseType?: string | null;
  fourSquare?: { purchaseType?: string | null } | null;
} | null | undefined): boolean {
  if (!deal || deal.creditAppReceived !== false) return false;
  const purchaseType = deal.purchaseType || deal.fourSquare?.purchaseType;
  return purchaseType !== 'cash' && purchaseType !== 'purchase_contract';
}

/** DealersCloud (and the same value with spaces or punctuation) is a credit app. */
export function isCreditAppSource(source: unknown): boolean {
  if (typeof source !== 'string' || !source.trim()) return false;
  const key = source.toLowerCase().replace(/[^a-z0-9]/g, '');
  return key === 'dealerscloud' || key === 'creditapp' || key === 'creditapplication';
}

function texts(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.trim()) out.push(item.trim());
    else if (item && typeof item === 'object') {
      const row = item as Record<string, unknown>;
      const text = [row.message, row.label, row.msg].find((v) => typeof v === 'string' && v.trim()) as string | undefined;
      if (text) out.push(text.trim());
    }
  }
  return out;
}

/** Pull a readable sentence out of a failed Deal Desk response. */
export function formatApiFailure(status: number, json: unknown): { message: string; details: string[] } {
  const body = json && typeof json === 'object' ? (json as Record<string, unknown>) : {};
  const details: string[] = [];
  const seen = new Set<string>();
  for (const line of [...texts(body.missingItems), ...texts(body.missing), ...texts(body.errors)]) {
    if (seen.has(line)) continue;
    seen.add(line);
    details.push(line);
  }
  let message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message || /^request failed \(\d+\)$/i.test(message)) {
    message = details.join(', ') || `Request failed (${status})`;
  }
  return { message, details };
}

/**
 * For a blocked move into Structured / Ready for F&I / In F&I, the server's
 * own sentence is the message. Other actions return null so the caller keeps
 * its usual error.
 */
function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message.trim();
  if (error && typeof error === 'object' && typeof (error as { message?: unknown }).message === 'string') {
    return (error as { message: string }).message.trim();
  }
  return '';
}

export function stageGateFailure(actionKey: string | undefined, error: unknown): { title: string; body?: string } | null {
  if (!actionKey || !STAGE_GATE_ACTIONS.has(actionKey)) return null;
  const message = errorMessage(error);
  const rawDetails = (error as { details?: unknown } | null)?.details;
  const details = Array.isArray(rawDetails) ? rawDetails.map((d) => String(d).trim()).filter(Boolean) : [];
  const title = message && !/^request failed \(\d+\)$/i.test(message)
    ? message
    : details.join(', ') || message || 'The server blocked this move.';
  const body = details.filter((d) => d !== title && !title.includes(d)).join(' · ') || undefined;
  return { title, body };
}
