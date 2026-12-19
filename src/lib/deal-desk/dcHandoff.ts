/**
 * DealersCloud handoff — Phase A.
 *
 * Suprah does not call DealersCloud. These helpers decide when a deal can be
 * sent, which pasted links are safe to open, and how a status should read.
 * They stay quiet when the payload omits the fields (the flag is off).
 */

export const DC_HANDOFF_STATUSES = ['requested', 'entered', 'failed'] as const;
export type DcHandoffStatusValue = (typeof DC_HANDOFF_STATUSES)[number];

const STATUS_LABEL: Record<DcHandoffStatusValue, string> = {
  requested: 'Requested',
  entered: 'Entered',
  failed: 'Failed',
};

/** Stages that mean a finance manager already took the deal. */
const FM_ACCEPTED_STAGES = new Set(['working', 'in_fi', 'signed', 'funded']);

const DC_ROOTS = ['dealerscloud.com', 'autodealerscloud.com'];

const SENSITIVE_LABEL =
  /^(ssn|social security(?: number)?|dob|d\.?o\.?b\.?|date of birth|birth\s*date|driver'?s?\s*licen[cs]e(?:\s*(?:number|#|no\.?))?|dl(?:\s*(?:number|#|no\.?))?|gross monthly income|monthly income|other monthly income|income)\b/i;

const SSN_PATTERN = /\b\d{3}-\d{2}-\d{4}\b/g;

export interface DcEligibilityInput {
  stage?: string | null;
  dead?: unknown;
  timestamps?: { acceptedAt?: string | null } | null;
  offerAttempts?: { outcome?: string | null }[] | null;
}

export interface HandoffFailureInput {
  status?: number;
  message?: string;
  details?: string[];
}

export type HandoffFailureView =
  | { kind: 'hidden' }
  | { kind: 'dead'; message: string }
  | { kind: 'missing'; fields: string[] }
  | { kind: 'message'; message: string };

function text(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'string') return value.trim();
  return '';
}

/** A dead deal is an object (the desk's Dead marker) or any other truthy flag. */
export function isDeadDeal(dead: unknown): boolean {
  if (dead == null || dead === false) return false;
  if (typeof dead === 'string') return dead.trim().length > 0;
  return true;
}

/**
 * Finance already accepted: an acceptedAt stamp, an accepted offer attempt,
 * or a stage past the offer (Working / In F&I / Signed / Funded).
 */
export function financeManagerAccepted(deal: DcEligibilityInput | null | undefined): boolean {
  if (!deal) return false;
  if (text(deal.timestamps?.acceptedAt)) return true;
  if (Array.isArray(deal.offerAttempts) && deal.offerAttempts.some((attempt) => text(attempt?.outcome).toLowerCase() === 'accepted')) {
    return true;
  }
  return FM_ACCEPTED_STAGES.has(deal.stage || '');
}

/** Ready for F&I, or a finance manager already accepted. Never a dead deal. */
export function canSendToDealersCloud(deal: DcEligibilityInput | null | undefined): boolean {
  if (!deal || isDeadDeal(deal.dead)) return false;
  if (deal.stage === 'ready_for_fi') return true;
  return financeManagerAccepted(deal);
}

export function dcStatusLabel(status: unknown): string {
  if (typeof status !== 'string') return '';
  const key = status.trim().toLowerCase();
  return key === 'requested' || key === 'entered' || key === 'failed' ? STATUS_LABEL[key] : '';
}

export function isDcHandoffStatus(status: unknown): status is DcHandoffStatusValue {
  return dcStatusLabel(status) !== '';
}

/** Queue filter: only deals still waiting for someone to type them into DealersCloud. */
export function isDcEntryRequested(deal: { dcHandoff?: { status?: string | null } | null } | null | undefined): boolean {
  return text(deal?.dcHandoff?.status).toLowerCase() === 'requested';
}

function allowedDcHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (!host || host === 'localhost' || host.includes(':')) return false;
  return DC_ROOTS.some((root) => host === root || host.endsWith(`.${root}`));
}

/**
 * Why a pasted URL cannot be saved or opened. Null means it is https on
 * dealerscloud.com, autodealerscloud.com, or a subdomain of either.
 */
export function dcUrlProblem(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return 'Enter the DealersCloud link.';
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return 'Enter a full https link from DealersCloud.';
  }
  if (url.protocol !== 'https:') return 'The DealersCloud link has to start with https://.';
  if (url.username || url.password) return 'The DealersCloud link can’t include a username or password.';
  if (!allowedDcHost(url.hostname)) return 'Use a link on dealerscloud.com or autodealerscloud.com.';
  return null;
}

export function isDealersCloudUrl(value: unknown): boolean {
  return dcUrlProblem(value) === null;
}

export function dealersCloudDealNumber(
  handoff?: { dcDealId?: string | null } | null,
  ref?: { dealId?: string | null } | null,
): string {
  return text(handoff?.dcDealId) || text(ref?.dealId);
}

/**
 * Openable href. The handoff URL wins when it is a DealersCloud https link.
 * An unsafe or empty handoff URL falls through to the saved external ref.
 */
export function dealersCloudHref(
  handoff?: { dcUrl?: string | null } | null,
  ref?: { dealUrl?: string | null } | null,
): string | null {
  const primary = text(handoff?.dcUrl);
  if (primary && isDealersCloudUrl(primary)) return primary;
  const fallback = text(ref?.dealUrl);
  if (fallback && isDealersCloudUrl(fallback)) return fallback;
  return null;
}

export function dealIdFromLookup(data: { id?: string | number | null } | null | undefined): string {
  if (!data || data.id == null) return '';
  return text(data.id);
}

export interface EnteredHandoffInput {
  dcDealId?: unknown;
  dcUrl?: unknown;
  note?: unknown;
}

export interface EnteredHandoffErrors {
  dcDealId?: string;
  dcUrl?: string;
}

/** Client check before PATCH status=entered. Null means the body is safe to send. */
export function enteredHandoffErrors(input: EnteredHandoffInput): EnteredHandoffErrors | null {
  const errors: EnteredHandoffErrors = {};
  if (!text(input.dcDealId)) errors.dcDealId = 'Enter the DealersCloud deal number.';
  const urlProblem = dcUrlProblem(input.dcUrl);
  if (urlProblem) errors.dcUrl = urlProblem;
  return errors.dcDealId || errors.dcUrl ? errors : null;
}

export function failedHandoffError(note: unknown): string | null {
  if (!text(note)) return 'Add a note about why entry failed.';
  return null;
}

export function enteredHandoffBody(input: EnteredHandoffInput): { status: 'entered'; dcDealId: string; dcUrl: string; note?: string } {
  const note = text(input.note);
  return {
    status: 'entered',
    dcDealId: text(input.dcDealId),
    dcUrl: text(input.dcUrl),
    ...(note ? { note } : {}),
  };
}

export function failedHandoffBody(note: unknown): { status: 'failed'; note: string } {
  return { status: 'failed', note: text(note) };
}

/**
 * Turn a failed handoff call into what the screen should show.
 * 404 hides the feature. 400 lists the missing fields. 409 is a dead deal.
 */
export function handoffFailureView(error: HandoffFailureInput | null | undefined): HandoffFailureView {
  const status = error?.status ?? 0;
  if (status === 404) return { kind: 'hidden' };
  const details = Array.isArray(error?.details) ? error.details.map((line) => text(line)).filter(Boolean) : [];
  const message = text(error?.message);
  if (status === 409) {
    return { kind: 'dead', message: message || 'This deal is dead, so it can’t go to DealersCloud.' };
  }
  if (status === 400) {
    const fields = details.length ? unique(details) : message ? [message] : ['DealersCloud needs more on this deal.'];
    return { kind: 'missing', fields };
  }
  return { kind: 'message', message: message || 'That didn’t work. Try again.' };
}

function unique(lines: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of lines) {
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(line);
  }
  return out;
}

/**
 * Entry sheet text safe to show and copy. Drops SSN, date of birth, driver's
 * license, and income lines. The API does not send those; this is a backstop
 * so a stray line never lands on screen.
 */
export function visibleEntrySheet(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '';
  const kept: string[] = [];
  for (const line of value.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) {
      kept.push('');
      continue;
    }
    const label = trimmed.includes(':') ? trimmed.slice(0, trimmed.indexOf(':')).trim() : trimmed;
    if (SENSITIVE_LABEL.test(label)) continue;
    kept.push(line.replace(SSN_PATTERN, '[redacted]'));
  }
  return kept.join('\n').replace(/^\n+|\n+$/g, '').replace(/\n{3,}/g, '\n\n');
}

/** Prefer the top-level sheet the handoff route returns, then the one on the object. */
export function entrySheetText(handoff?: { entrySheet?: string | null } | null, entrySheet?: string | null): string {
  if (typeof entrySheet === 'string') return entrySheet;
  if (typeof handoff?.entrySheet === 'string') return handoff.entrySheet;
  return '';
}

export function sortHandoffsOldestFirst<T extends { requestedAt?: string | null }>(rows: readonly T[]): T[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const ta = Date.parse(a.row.requestedAt || '');
      const tb = Date.parse(b.row.requestedAt || '');
      const da = Number.isFinite(ta) ? ta : Number.POSITIVE_INFINITY;
      const db = Number.isFinite(tb) ? tb : Number.POSITIVE_INFINITY;
      if (da !== db) return da - db;
      return a.index - b.index;
    })
    .map((item) => item.row);
}
