/**
 * Gaps the desk can fill in after a deal is submitted.
 *
 * Submit only needs a customer name, a phone or email, and a salesperson.
 * Monthly income, credit authorization, the credit application, and the
 * driver's license stay visible as a checklist and clear as each one is filled.
 *
 * A server list (`missingItems`, or `missing`) wins when the payload includes
 * one — including an empty list, which means nothing is missing. Otherwise the
 * checklist is computed from fields the deal already carries (the detail
 * payload today; the queue card when those fields are on the summary).
 */

export interface DealGapInput {
  purchaseType?: string | null;
  fourSquare?: { purchaseType?: string | null } | null;
  creditApp?: {
    grossMonthlyIncome?: number | string | null;
    consent?: { granted?: boolean } | null;
    consentGranted?: boolean;
  } | null;
  documents?: { kind?: string | null }[] | null;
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
};

const CREDIT_APP_KINDS = new Set(['credit_app', 'credit_application', 'creditapp']);
const LICENSE_KINDS = new Set(['drivers_license', 'driver_license', 'drivers_licence', 'driverslicense']);

/** Moves into Structured, Ready for F&I, and In F&I. */
export const STAGE_GATE_ACTIONS = new Set(['analyze', 'approve', 'startFi']);

function isCash(deal: DealGapInput): boolean {
  return (deal.purchaseType || deal.fourSquare?.purchaseType) === 'cash';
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

function labelFromItem(item: unknown): string | null {
  if (typeof item === 'string') return canonicalLabel(item) || null;
  if (!item || typeof item !== 'object') return null;
  const row = item as Record<string, unknown>;
  if (row.missing === false || row.ok === true || row.present === true || row.complete === true) return null;
  const text = [row.label, row.message, row.name, row.key, row.code].find((v) => typeof v === 'string' && v.trim()) as string | undefined;
  return text ? canonicalLabel(text) || null : null;
}

function normalizeList(items: unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const label = labelFromItem(item);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    out.push(label);
  }
  return out;
}

function serverList(deal: DealGapInput): string[] | null {
  if (Array.isArray(deal.missingItems)) return normalizeList(deal.missingItems);
  if (Array.isArray(deal.missing)) return normalizeList(deal.missing);
  return null;
}

function hasKind(documents: { kind?: string | null }[], names: Set<string>): boolean {
  return documents.some((doc) => names.has(String(doc.kind || '').toLowerCase().replace(/[\s-]+/g, '_')));
}

function computedList(deal: DealGapInput): string[] {
  const documents = Array.isArray(deal.documents) ? deal.documents : [];
  const missing: string[] = [];
  if (!isCash(deal)) {
    if (!positiveAmount(deal.creditApp?.grossMonthlyIncome)) missing.push('Monthly income');
    const consent = deal.creditApp?.consent?.granted === true || deal.creditApp?.consentGranted === true;
    if (!consent) missing.push('Credit authorization');
    if (!hasKind(documents, CREDIT_APP_KINDS)) missing.push('Credit app');
  }
  if (!hasKind(documents, LICENSE_KINDS)) missing.push("Driver's license");
  return missing;
}

/**
 * Labels still missing, or null when this payload can't say (a queue summary
 * with neither a server list nor a credit application). An empty array means
 * every tracked item is filled in.
 */
export function missingDealItems(deal: DealGapInput | null | undefined): string[] | null {
  if (!deal) return null;
  const fromServer = serverList(deal);
  if (fromServer) return fromServer;
  if (!deal.creditApp || typeof deal.creditApp !== 'object') return null;
  return computedList(deal);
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
