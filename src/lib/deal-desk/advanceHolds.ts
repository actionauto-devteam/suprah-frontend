/**
 * Pure helpers for auto-advance holds, move-back targets, and the
 * DealersCloud deal number required to mark a deal signed.
 * Missing fields return empty results so older payloads stay quiet.
 */

export interface HoldReason {
  code?: string | null;
  label?: string | null;
}

export interface AutoAdvanceHold {
  reasons?: readonly (HoldReason | null | undefined)[] | null;
  at?: string | Date | null;
}

export interface HoldBadgeView {
  label: string;
  reasons: string[];
  tooltip: string;
  at: string | null;
}

/** Fallback labels when a payload sends a code without a label. */
export const HOLD_LABELS: Record<string, string> = {
  customer_undecided: 'Customer is still shopping or has not decided',
  missing_documents: 'Required documents are missing',
  documents_pending: 'A thread message says documents are missing or pending',
  lender_stips: 'Lender stipulations are still outstanding',
  price_request_open: 'An open price request is pending',
  stock_conflict: 'This stock number or VIN is on another active deal',
  vehicle_unavailable: 'The vehicle is sold or pending sold',
  needs_info: 'The deal has an unresolved needs-info item',
  manual_move_back: 'A person moved this deal back; auto-advance is held',
};

const STAGE_RANK: Record<string, number> = {
  draft: 0,
  submitted: 1,
  picked_up: 2,
  processing: 3,
  needs_info: 4,
  structured: 5,
  ready_for_fi: 6,
  offered: 7,
  working: 8,
  in_fi: 9,
  follow_up: 9,
  signed: 10,
  funded: 11,
  cancelled: 12,
};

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
  follow_up: 'Follow Up',
  signed: 'Signed',
  funded: 'Funded',
  cancelled: 'Cancelled',
};

/** Stages the desk cannot move back from, or back to. */
const BACK_BLOCKED = new Set(['draft', 'processing', 'funded', 'cancelled']);

const OPEN_STAGES = new Set([
  'submitted',
  'picked_up',
  'processing',
  'needs_info',
  'structured',
  'ready_for_fi',
  'offered',
  'working',
  'in_fi',
]);

function plain(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
}

function titleFromCode(code: string): string {
  const words = code.split(/[\s_-]+/).filter(Boolean).map((word, i) => {
    const lower = word.toLowerCase();
    if (i === 0) return lower.charAt(0).toUpperCase() + lower.slice(1);
    return lower;
  });
  return words.join(' ');
}

/** Human label for one hold reason. Prefers the API label. */
export function holdReasonLabel(reason?: HoldReason | string | null): string | null {
  if (reason == null) return null;
  if (typeof reason === 'string') {
    const raw = plain(reason);
    if (!raw) return null;
    return HOLD_LABELS[raw] || (/\s/.test(raw) ? raw : titleFromCode(raw));
  }
  const label = plain(reason.label);
  if (label) return label;
  const code = plain(reason.code);
  if (!code) return null;
  return HOLD_LABELS[code] || titleFromCode(code);
}

/** Unique reason labels, in the order the server sent them. */
export function holdReasonLabels(hold?: AutoAdvanceHold | null): string[] {
  if (!hold || !Array.isArray(hold.reasons)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const reason of hold.reasons) {
    const label = holdReasonLabel(reason);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    out.push(label);
  }
  return out;
}

/** True when the payload has at least one usable hold reason. */
export function hasAutoAdvanceHold(hold?: AutoAdvanceHold | null): boolean {
  return holdReasonLabels(hold).length > 0;
}

/**
 * Badge copy: `Auto: held — {first reason label}`.
 * Null when there is no hold to show.
 */
export function holdBadgeLabel(hold?: AutoAdvanceHold | null): string | null {
  const reasons = holdReasonLabels(hold);
  if (!reasons.length) return null;
  return `Auto: held — ${reasons[0]}`;
}

/** Tooltip / popover text listing every hold reason. */
export function holdTooltip(hold?: AutoAdvanceHold | null): string | null {
  const reasons = holdReasonLabels(hold);
  if (!reasons.length) return null;
  return reasons.join('\n');
}

export function holdBadgeView(hold?: AutoAdvanceHold | null): HoldBadgeView | null {
  const reasons = holdReasonLabels(hold);
  if (!reasons.length) return null;
  const at = hold?.at instanceof Date ? hold.at.toISOString() : plain(hold?.at);
  return {
    label: `Auto: held — ${reasons[0]}`,
    reasons,
    tooltip: reasons.join('\n'),
    at: at || null,
  };
}

/** Hold from a deal, a GET …/auto-advance body, or a nested autoAdvance.hold. */
export function parseAutoAdvanceHold(payload: unknown): AutoAdvanceHold | null {
  if (!payload || typeof payload !== 'object') return null;
  const root = payload as Record<string, unknown>;
  const nestedDeal = root.deal && typeof root.deal === 'object' ? (root.deal as Record<string, unknown>) : null;
  const nestedAuto = firstObject(root.autoAdvance) || firstObject(nestedDeal?.autoAdvance);
  const candidate =
    firstHold(root.autoAdvanceHold)
    || firstHold(root.hold)
    || firstHold(nestedDeal?.autoAdvanceHold)
    || firstHold(nestedAuto?.hold)
    || firstHold(nestedDeal?.autoAdvance && typeof nestedDeal.autoAdvance === 'object' ? (nestedDeal.autoAdvance as Record<string, unknown>).hold : null);
  if (!candidate) return null;
  return hasAutoAdvanceHold(candidate) ? candidate : null;
}

function firstObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function firstHold(value: unknown): AutoAdvanceHold | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as AutoAdvanceHold;
  if (!Array.isArray(row.reasons)) return null;
  return row;
}

export function stageRank(stage: unknown): number {
  const key = plain(stage);
  if (!key) return -1;
  return STAGE_RANK[key] ?? -1;
}

export function isEarlierStage(from: unknown, to: unknown): boolean {
  const a = stageRank(from);
  const b = stageRank(to);
  return a >= 0 && b >= 0 && b < a;
}

export function stageDisplayLabel(stage: unknown): string | null {
  const key = plain(stage);
  if (!key) return null;
  return STAGE_LABEL[key] || titleFromCode(key);
}

export interface MoveBackDeal {
  stage?: string | null;
  stageHistory?: readonly ({ stage?: string | null } | null | undefined)[] | null;
}

function allowedBackTarget(stage: string): boolean {
  return !!stage && !BACK_BLOCKED.has(stage) && stage !== 'draft' && stageRank(stage) >= 0;
}

/** Earlier stages the picker can offer, latest first. */
export function earlierMoveBackStages(deal?: MoveBackDeal | null): { stage: string; label: string }[] {
  const from = plain(deal?.stage);
  if (!from || BACK_BLOCKED.has(from)) return [];
  const out: { stage: string; label: string }[] = [];
  const seen = new Set<string>();
  const history = [...(deal?.stageHistory || [])].reverse();
  for (const entry of history) {
    const stage = plain(entry?.stage);
    if (!stage || stage === from || seen.has(stage) || !isEarlierStage(from, stage) || !allowedBackTarget(stage)) continue;
    seen.add(stage);
    out.push({ stage, label: stageDisplayLabel(stage) || stage });
  }
  const ranked = Object.keys(STAGE_RANK)
    .filter((stage) => isEarlierStage(from, stage) && allowedBackTarget(stage) && !seen.has(stage))
    .sort((a, b) => stageRank(b) - stageRank(a));
  for (const stage of ranked) {
    seen.add(stage);
    out.push({ stage, label: stageDisplayLabel(stage) || stage });
  }
  return out;
}

/** Default picker value: last earlier stage in history, otherwise the previous open rank. */
export function previousMoveBackStage(deal?: MoveBackDeal | null): string | null {
  const options = earlierMoveBackStages(deal);
  return options[0]?.stage || null;
}

/** Move back is offered when the server allows it and the deal is not on the first stage. */
export function canShowMoveBack(opts: { moveBack?: boolean | null; stage?: string | null; stageHistory?: MoveBackDeal['stageHistory'] }): boolean {
  if (opts.moveBack !== true) return false;
  return earlierMoveBackStages({ stage: opts.stage, stageHistory: opts.stageHistory }).length > 0;
}

/** Mark signed is allowed on draft and every open stage. */
export function canMarkSignedFromStage(stage: unknown): boolean {
  const key = plain(stage);
  if (!key) return false;
  if (key === 'signed' || key === 'funded' || key === 'cancelled') return false;
  return OPEN_STAGES.has(key) || key === 'draft' || key === 'follow_up';
}

export function canShowMarkSigned(opts: { markSigned?: boolean | null; stage?: string | null; dead?: unknown }): boolean {
  if (opts.markSigned !== true) return false;
  if (opts.dead) return false;
  return canMarkSignedFromStage(opts.stage);
}

/** UI copy for the Signed / F&I DealersCloud deal number. Data field stays `dcDealNumber`. */
export const DC_DEAL_ID_LABEL = 'DealersCloud Deal ID';
export const DC_DEAL_ID_HELPER =
  'The deal number from DealersCloud (6 digits, starts with 9). Not the VIN or stock #.';
/** Matches backend PR #77. Shown as a warning until that check is live. */
export const DC_DEAL_NUMBER_FORMAT_MESSAGE =
  'DealersCloud deal number must be exactly 6 digits starting with 9 (for example 919674).';
export const DC_DEAL_NUMBER_PATTERN = /^9\d{5}$/;

/** Keep digits only so a pasted VIN suffix or stock # cannot sneak letters in. */
export function stripDcDealNumberInput(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(Math.trunc(value)).replace(/\D/g, '');
  return String(value ?? '').replace(/\D/g, '');
}

/** Prefill for the Mark signed dialog. Empty when the deal has no number yet. */
export function dcDealNumberPrefill(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return String(Math.trunc(value));
  const raw = stripDcDealNumberInput(value);
  return raw || '';
}

/**
 * Hard client check matching the live Signed endpoint: required, digits, positive.
 * Null means the value is safe to send. The server still owns the final say.
 */
export function dcDealNumberError(value: unknown): string | null {
  const raw = stripDcDealNumberInput(value);
  if (!raw) return 'Enter the DealersCloud Deal ID.';
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n <= 0) return 'DealersCloud deal number must be a positive number.';
  return null;
}

/**
 * Soft format check aligned with backend PR #77 (6 digits starting with 9).
 * Does not block submit: the live Signed endpoint still accepts other positive numbers.
 */
export function dcDealNumberFormatWarning(value: unknown): string | null {
  const raw = stripDcDealNumberInput(value);
  if (!raw) return null;
  if (DC_DEAL_NUMBER_PATTERN.test(raw)) return null;
  return DC_DEAL_NUMBER_FORMAT_MESSAGE;
}

/** Parsed number, or null when the hard client check fails. */
export function parseDcDealNumber(value: unknown): number | null {
  if (dcDealNumberError(value)) return null;
  const raw = stripDcDealNumberInput(value);
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

/** Body for POST /deals/:id/stage when marking signed. */
export function markSignedBody(dcDealNumber: unknown): { to: 'signed'; dcDealNumber: number } | null {
  const n = parseDcDealNumber(dcDealNumber);
  if (n == null) return null;
  return { to: 'signed', dcDealNumber: n };
}

/** Body for POST /deals/:id/stage/back. */
export function moveBackBody(reason: unknown, to?: unknown): { reason: string; to?: string } | null {
  const text = plain(reason);
  if (!text) return null;
  const target = plain(to);
  return target ? { reason: text, to: target } : { reason: text };
}
