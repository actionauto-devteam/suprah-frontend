/**
 * Pure helpers for Deal Builder lender eligibility.
 * Missing fields (an older API) return empty results instead of throwing.
 */

export const DEFAULT_STALE_DAYS = 90;
export const DEFAULT_APPROVER_ROLES = ['admin'];

const SOURCE_KINDS = ['fm_note', 'rate_sheet', 'lender_rep'] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];
export const SOURCE_LABEL: Record<SourceKind, string> = {
  fm_note: 'FM note',
  rate_sheet: 'Rate sheet',
  lender_rep: 'Lender rep',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 24 * 60 * 60 * 1000;

export type Tri = '' | 'yes' | 'no';
export type OutOfStateChoice = '' | 'allowed' | 'not_allowed' | 'in_person_only';

export interface RuleDraft {
  lenderId: string;
  baseRuleId: string;
  reason: string;
  effectiveFrom: string;
  sourceKind: '' | SourceKind;
  sourceReference: string;
  attachmentUrl: string;
  shortName: string;
  outOfState: OutOfStateChoice;
  membershipRequired: Tri;
  membershipHow: string;
  membershipRequirement: string;
  establishedCreditRequired: Tri;
  ftbAllowed: Tri;
  ftbDirect: Tri;
  ftbIndirect: Tri;
  ftbEstablished: Tri;
  ftbMinEmployment: string;
  rankingBoost: string;
  geographicEligibility: string;
  states: string;
  employerEligibility: string;
  employers: string;
  requirement: string;
  minEmploymentMonths: string;
  minResidenceMonths: string;
  minCreditHistoryMonths: string;
  minScore: string;
  maxTerm: string;
  maxLtv: string;
  maxMileage: string;
  minModelYear: string;
}

export function emptyRuleDraft(): RuleDraft {
  return {
    lenderId: '',
    baseRuleId: '',
    reason: '',
    effectiveFrom: '',
    sourceKind: '',
    sourceReference: '',
    attachmentUrl: '',
    shortName: '',
    outOfState: '',
    membershipRequired: '',
    membershipHow: '',
    membershipRequirement: '',
    establishedCreditRequired: '',
    ftbAllowed: '',
    ftbDirect: '',
    ftbIndirect: '',
    ftbEstablished: '',
    ftbMinEmployment: '',
    rankingBoost: '',
    geographicEligibility: '',
    states: '',
    employerEligibility: '',
    employers: '',
    requirement: '',
    minEmploymentMonths: '',
    minResidenceMonths: '',
    minCreditHistoryMonths: '',
    minScore: '',
    maxTerm: '',
    maxLtv: '',
    maxMileage: '',
    minModelYear: '',
  };
}

function asRecord(value: unknown): Record<string, any> | null {
  return value && typeof value === 'object' ? (value as Record<string, any>) : null;
}

export function textList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const text = item.trim();
    if (text) out.push(text);
  }
  return out;
}

export function isLenderId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-fA-F0-9]{24}$/.test(id);
}

export function eligibilityStatus(match: unknown): 'eligible' | 'ineligible' | 'unknown' | null {
  const status = asRecord(match)?.eligibility?.status;
  return status === 'eligible' || status === 'ineligible' || status === 'unknown' ? status : null;
}

export type MembershipStatus = 'qualifies' | 'association' | 'unknown' | 'not_eligible';

export interface MembershipView {
  status: MembershipStatus;
  path: string;
  associationName?: string;
  associationFee?: number;
  viaCoBorrower?: boolean;
  soft?: boolean;
}

export function membershipOf(match: unknown): MembershipView | null {
  const row = asRecord(asRecord(match)?.membership);
  if (!row) return null;
  const status = row.status;
  if (status !== 'qualifies' && status !== 'association' && status !== 'unknown' && status !== 'not_eligible') return null;
  const path = typeof row.path === 'string' ? row.path.trim() : '';
  return {
    status,
    path: status === 'unknown' ? 'Membership: confirm' : path,
    associationName: typeof row.associationName === 'string' ? row.associationName : undefined,
    associationFee: typeof row.associationFee === 'number' ? row.associationFee : undefined,
    viaCoBorrower: row.viaCoBorrower === true,
    soft: row.soft === true,
  };
}

/** Path shown on the recommendation and the lender card. */
export function membershipPathLabel(match: unknown): string {
  const membership = membershipOf(match);
  if (!membership) return '';
  if (membership.status === 'unknown') return 'Membership: confirm';
  if (membership.status === 'association') {
    const fee = membership.associationFee === 0 ? 'free' : membership.associationFee != null ? `$${membership.associationFee}` : '';
    return [membership.path || membership.associationName, fee && !String(membership.path || '').includes(fee) ? fee : ''].filter(Boolean).join(' · ');
  }
  return membership.path;
}

export function membershipUseAnyway(match: unknown): boolean {
  const membership = membershipOf(match);
  if (!membership?.soft || membership.status !== 'not_eligible') return false;
  return eligibilityStatus(match) !== 'ineligible';
}

/** One short line under a ranked lender. Reasons come first, then info notes. */
export function lenderReasonLine(match: unknown): string {
  const eligibility = asRecord(asRecord(match)?.eligibility);
  if (!eligibility) return '';
  const reasons = textList(eligibility.reasons);
  const info = textList(eligibility.info);
  const primary = reasons[0] || info[0] || '';
  if (!primary) return '';
  const extra = reasons.length + info.length - 1;
  return extra > 0 ? `${primary} (+${extra})` : primary;
}

export function doesntQualifyList(deal: unknown): Record<string, any>[] {
  const list = asRecord(deal)?.doesntQualify;
  if (!Array.isArray(list)) return [];
  return list.filter((item) => {
    const row = asRecord(item);
    return !!row && typeof row.name === 'string' && row.name.trim().length > 0;
  });
}

export interface FmNoteView {
  id?: string;
  author: string;
  authorId?: string;
  text: string;
  createdAt?: string;
  tags: string[];
}

export function fmNotesOf(match: unknown): FmNoteView[] {
  const notes = asRecord(match)?.fmNotes;
  if (!Array.isArray(notes)) return [];
  const out: FmNoteView[] = [];
  for (const raw of notes) {
    const note = asRecord(raw);
    if (!note) continue;
    const text = typeof note.text === 'string' ? note.text.trim() : '';
    if (!text) continue;
    const authorRecord = asRecord(note.author);
    const author =
      typeof note.author === 'string'
        ? note.author.trim()
        : typeof authorRecord?.name === 'string'
          ? authorRecord.name.trim()
          : typeof note.authorName === 'string'
            ? note.authorName.trim()
            : '';
    const created =
      typeof note.createdAt === 'string'
        ? note.createdAt
        : note.createdAt instanceof Date && !Number.isNaN(note.createdAt.getTime())
          ? note.createdAt.toISOString()
          : undefined;
    out.push({
      id: note.id != null && String(note.id) ? String(note.id) : undefined,
      author,
      authorId: authorRecord?.id != null && String(authorRecord.id) ? String(authorRecord.id) : undefined,
      text,
      createdAt: created,
      tags: textList(note.tags),
    });
  }
  return out;
}

export function formatVerifiedDate(iso: unknown): string {
  if (typeof iso !== 'string' || !iso) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return iso.slice(0, 10);
  return `${month} ${Number(match[3])}, ${match[1]}`;
}

function verifiedAt(rule: Record<string, any> | null): string | null {
  if (!rule) return null;
  if (typeof rule.lastVerifiedAt === 'string' && rule.lastVerifiedAt) return rule.lastVerifiedAt;
  if (rule.lastVerifiedAt instanceof Date && !Number.isNaN(rule.lastVerifiedAt.getTime())) return rule.lastVerifiedAt.toISOString();
  return null;
}

/** A rule with no `stale` flag is stale once it is at least `staleDays` old. Proposals are not marked stale. */
export function isRuleStale(rule: unknown, now = Date.now(), staleDays = DEFAULT_STALE_DAYS): boolean {
  const row = asRecord(rule);
  if (!row) return false;
  if (row.stale === true) return true;
  if (row.stale === false) return false;
  const at = verifiedAt(row);
  if (!at) return row.status === 'active';
  const then = new Date(at).getTime();
  if (!Number.isFinite(then)) return false;
  const days = typeof staleDays === 'number' && staleDays > 0 ? staleDays : DEFAULT_STALE_DAYS;
  return now - then >= days * DAY_MS;
}

export interface VerificationView {
  label: string;
  stale: boolean;
}

/** Last-verified line for a ranked lender. Absent rules (old API) return null. */
export function verificationView(rules: unknown, now = Date.now(), staleDays = DEFAULT_STALE_DAYS): VerificationView | null {
  if (!Array.isArray(rules) || !rules.length) return null;
  const rule = asRecord(rules.find((item) => asRecord(item)));
  if (!rule) return null;
  const at = verifiedAt(rule);
  const hasFlag = rule.stale === true || rule.stale === false;
  if (!at && !hasFlag && !rule.status && !rule.source) return null;
  if (!at && !hasFlag) return null;
  const stale = isRuleStale(rule, now, staleDays);
  return { label: at ? `Last verified ${formatVerifiedDate(at)}` : 'Not verified', stale };
}

/** Admin list: the rule record itself, not the applied-rule view. */
export function ruleVerification(rule: unknown, now = Date.now(), staleDays = DEFAULT_STALE_DAYS): VerificationView | null {
  const row = asRecord(rule);
  if (!row) return null;
  if (!row.status && !verifiedAt(row) && row.stale == null) return null;
  const at = verifiedAt(row);
  const stale = row.status === 'active' ? isRuleStale(row, now, staleDays) : row.stale === true;
  if (!at && !stale) return null;
  return { label: at ? `Last verified ${formatVerifiedDate(at)}` : 'Not verified', stale };
}

export function staleDaysFrom(settings: unknown): number {
  const days = asRecord(settings)?.lenderRuleStaleDays;
  return typeof days === 'number' && Number.isFinite(days) && days > 0 ? days : DEFAULT_STALE_DAYS;
}

export function settingsHasLenderRuleConfig(settings: unknown): boolean {
  const row = asRecord(settings);
  if (!row) return false;
  return Array.isArray(row.lenderRuleApproverRoles) || Array.isArray(row.lenderRuleApproverIds) || typeof row.lenderRuleStaleDays === 'number';
}

/**
 * null = the API didn't say (show the buttons and trust a 403).
 * Approvers default to CRM admins when the settings exist but name nobody.
 */
export function isLenderRuleApprover(
  actor: { id?: string | null; role?: string | null } | null | undefined,
  settings: unknown,
): boolean | null {
  if (!settingsHasLenderRuleConfig(settings)) return null;
  const row = asRecord(settings) || {};
  const roles = Array.isArray(row.lenderRuleApproverRoles) ? row.lenderRuleApproverRoles.map((role) => String(role).trim()).filter(Boolean) : [];
  const ids = Array.isArray(row.lenderRuleApproverIds) ? row.lenderRuleApproverIds.map((id) => String(id)).filter(Boolean) : [];
  const useRoles = roles.length || ids.length ? roles : [...DEFAULT_APPROVER_ROLES];
  const role = actor?.role ? String(actor.role) : '';
  const id = actor?.id ? String(actor.id) : '';
  return useRoles.includes(role) || (!!id && ids.includes(id));
}

export function approverFromPayload(
  data: unknown,
  actor: { id?: string | null; role?: string | null } | null | undefined,
  settings: unknown,
): boolean | null {
  const row = asRecord(data);
  if (typeof row?.canApprove === 'boolean') return row.canApprove;
  if (typeof row?.isApprover === 'boolean') return row.isApprover;
  const permissions = asRecord(row?.permissions);
  if (typeof permissions?.approve === 'boolean') return permissions.approve;
  return isLenderRuleApprover(actor, settings);
}

export function canProposeLenderRule(
  roles: { isFm?: boolean; isAdmin?: boolean } | null | undefined,
  approver: boolean | null,
): boolean {
  if (roles?.isFm || roles?.isAdmin || approver === true) return true;
  if (approver === false && roles) return false;
  return true;
}

export function showApproverActions(approver: boolean | null): boolean {
  return approver !== false;
}

/** True only when the server flagged the rule. A missing field stays off. */
export function ruleNeedsReview(rule: unknown): boolean {
  return asRecord(rule)?.needsReview === true;
}

export function reviewDealHref(rule: unknown): string | null {
  const row = asRecord(rule);
  const id = row?.reviewDealId != null ? String(row.reviewDealId).trim() : '';
  return id ? `/crm/deal-desk/${id}` : null;
}

export function rulesFromPayload(data: unknown): Record<string, any>[] {
  const list = Array.isArray(data) ? data : asRecord(data)?.rules;
  if (!Array.isArray(list)) return [];
  const out: Record<string, any>[] = [];
  for (const raw of list) {
    const rule = asRecord(raw);
    if (!rule) continue;
    out.push({
      ...rule,
      id: rule.id != null ? String(rule.id) : rule._id != null ? String(rule._id) : undefined,
      lenderId: rule.lenderId != null ? String(rule.lenderId) : undefined,
      lenderName: typeof rule.lenderName === 'string' && rule.lenderName.trim() ? rule.lenderName.trim() : 'Lender',
    });
  }
  return out;
}

const STATUS_ORDER: Record<string, number> = { proposed: 0, active: 1, expired: 2, rejected: 3 };

export function groupRulesByLender(rules: unknown): { lenderId: string; lenderName: string; rules: Record<string, any>[] }[] {
  const list = Array.isArray(rules) ? rules : rulesFromPayload(rules);
  const groups = new Map<string, { lenderId: string; lenderName: string; rules: Record<string, any>[] }>();
  for (const raw of list) {
    const rule = asRecord(raw);
    if (!rule) continue;
    const lenderId = rule.lenderId ? String(rule.lenderId) : 'unknown';
    const lenderName = typeof rule.lenderName === 'string' && rule.lenderName.trim() ? rule.lenderName.trim() : 'Lender';
    const group = groups.get(lenderId) || { lenderId, lenderName, rules: [] };
    group.rules.push(rule);
    groups.set(lenderId, group);
  }
  const out = [...groups.values()];
  for (const group of out) {
    group.rules.sort((a, b) => (STATUS_ORDER[String(a.status)] ?? 9) - (STATUS_ORDER[String(b.status)] ?? 9));
  }
  out.sort((a, b) => a.lenderName.localeCompare(b.lenderName));
  return out;
}

export function ruleSummary(rule: unknown): string {
  const row = asRecord(rule);
  if (!row) return '';
  const bits: string[] = [];
  if (row.outOfState === 'not_allowed') bits.push('No out-of-state');
  else if (row.outOfState === 'in_person_only') bits.push('Out-of-state in person only');
  else if (row.outOfState === 'allowed') bits.push('Out-of-state allowed');
  if (row.membershipRequired === true) bits.push('Membership required');
  const ftb = asRecord(row.firstTimeBuyer);
  if (ftb?.allowed === false) bits.push('No first-time buyers');
  else if (ftb?.indirect === false) bits.push('No indirect first-time buyers');
  else if (ftb?.direct === false) bits.push('No direct first-time buyers');
  if (typeof row.minScore === 'number') bits.push(`Score ${row.minScore}+`);
  if (typeof row.maxTerm === 'number') bits.push(`Max ${row.maxTerm} mo`);
  if (typeof row.maxLtv === 'number') bits.push(`Max LTV ${row.maxLtv}%`);
  if (typeof row.minCreditHistoryMonths === 'number') bits.push(`${row.minCreditHistoryMonths} mo credit`);
  if (typeof row.requirement === 'string' && row.requirement.trim()) bits.push(row.requirement.trim());
  const source = asRecord(row.source);
  if (source && (SOURCE_KINDS as readonly string[]).includes(source.kind)) {
    const label = SOURCE_LABEL[source.kind as SourceKind];
    bits.push(source.reference ? `${label}: ${source.reference}` : label);
  }
  return bits.join(' · ');
}

export interface HistoryView {
  at?: string;
  actorName: string;
  action: string;
  reason: string;
}

const ACTION_LABEL: Record<string, string> = {
  seeded: 'Seeded',
  proposed: 'Proposed',
  approved: 'Approved',
  rejected: 'Rejected',
  expired: 'Expired',
  verified: 'Verified',
};

export function historyActionLabel(action: unknown): string {
  const key = typeof action === 'string' ? action : '';
  return ACTION_LABEL[key] || (key ? key.replace(/_/g, ' ') : 'Updated');
}

export function historyEntries(payload: unknown): HistoryView[] {
  const list = Array.isArray(payload) ? payload : asRecord(payload)?.history;
  if (!Array.isArray(list)) return [];
  return list.flatMap((raw) => {
    const entry = asRecord(raw);
    if (!entry) return [];
    const at = typeof entry.at === 'string' ? entry.at : entry.at instanceof Date ? entry.at.toISOString() : undefined;
    return [{
      at,
      actorName: typeof entry.actorName === 'string' && entry.actorName.trim() ? entry.actorName.trim() : 'System',
      action: historyActionLabel(entry.action),
      reason: typeof entry.reason === 'string' ? entry.reason.trim() : '',
    }];
  });
}

export function lenderRuleErrorMessage(status: number | undefined, message: unknown): string {
  const msg = typeof message === 'string' ? message.trim() : '';
  if (status === 403) {
    if (/approver/i.test(msg)) return 'Only a lender-rule approver can do that.';
    if (/finance manager/i.test(msg)) return 'Only a finance manager can propose a lender rule.';
    if (/own (proposal|notes)/i.test(msg)) return msg;
    if (/not allowed/i.test(msg)) return 'Lender rules are limited to the desk team.';
    return msg || 'You don’t have permission to do that.';
  }
  if (status === 404) {
    if (msg && !/^not found$/i.test(msg) && !/request failed/i.test(msg) && !/cannot (get|post|patch|delete)/i.test(msg)) return msg;
    return 'This isn’t available on this server yet.';
  }
  if (status === 409) return msg || 'This lender already has a proposal waiting.';
  return msg || 'Something went wrong. Try again.';
}

function triFrom(value: unknown): Tri {
  return value === true ? 'yes' : value === false ? 'no' : '';
}

function numText(value: unknown): string {
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
}

export function draftFromRule(rule: unknown): RuleDraft {
  const row = asRecord(rule) || {};
  const source = asRecord(row.source);
  const ftb = asRecord(row.firstTimeBuyer);
  const kind = source && (SOURCE_KINDS as readonly string[]).includes(source.kind) ? (source.kind as SourceKind) : '';
  const outOfState: OutOfStateChoice =
    row.outOfState === 'allowed' || row.outOfState === 'not_allowed' || row.outOfState === 'in_person_only' ? row.outOfState : '';
  return {
    ...emptyRuleDraft(),
    lenderId: row.lenderId != null ? String(row.lenderId) : '',
    baseRuleId: row.id != null ? String(row.id) : row._id != null ? String(row._id) : '',
    sourceKind: kind,
    sourceReference: typeof source?.reference === 'string' ? source.reference : '',
    attachmentUrl: typeof source?.attachmentUrl === 'string' ? source.attachmentUrl : '',
    shortName: typeof row.shortName === 'string' ? row.shortName : '',
    outOfState,
    membershipRequired: triFrom(row.membershipRequired),
    membershipHow: typeof row.membershipHow === 'string' ? row.membershipHow : '',
    membershipRequirement: typeof row.membershipRequirement === 'string' ? row.membershipRequirement : '',
    establishedCreditRequired: triFrom(row.establishedCreditRequired),
    ftbAllowed: triFrom(ftb?.allowed),
    ftbDirect: triFrom(ftb?.direct),
    ftbIndirect: triFrom(ftb?.indirect),
    ftbEstablished: triFrom(ftb?.establishedCreditRequired),
    ftbMinEmployment: numText(ftb?.minEmploymentMonths),
    rankingBoost: numText(asRecord(row.rankingAdjustments)?.ftbWithEstablishedCredit),
    geographicEligibility: typeof row.geographicEligibility === 'string' ? row.geographicEligibility : '',
    states: textList(row.states).join(', '),
    employerEligibility: typeof row.employerEligibility === 'string' ? row.employerEligibility : '',
    employers: textList(row.employers).join(', '),
    requirement: typeof row.requirement === 'string' ? row.requirement : '',
    minEmploymentMonths: numText(row.minEmploymentMonths),
    minResidenceMonths: numText(row.minResidenceMonths),
    minCreditHistoryMonths: numText(row.minCreditHistoryMonths),
    minScore: numText(row.minScore),
    maxTerm: numText(row.maxTerm),
    maxLtv: numText(row.maxLtv),
    maxMileage: numText(row.maxMileage),
    minModelYear: numText(row.minModelYear),
  };
}

function triValue(value: Tri, original: unknown): boolean | null | undefined {
  if (value === 'yes') return true;
  if (value === 'no') return false;
  if (original === true || original === false) return null;
  return undefined;
}

function textValue(value: string, original: unknown): string | null | undefined {
  const trimmed = value.trim();
  if (trimmed) return trimmed;
  if (typeof original === 'string' && original.trim()) return null;
  return undefined;
}

function numberValue(value: string, original: unknown, label: string): { value?: number | null; error?: string } {
  const trimmed = value.trim();
  if (!trimmed) return typeof original === 'number' ? { value: null } : {};
  const n = Number(trimmed);
  if (!Number.isFinite(n)) return { error: `Enter a number for ${label}.` };
  return { value: n };
}

function listValue(value: string, original: unknown): string[] | null | undefined {
  const items = value.split(',').map((part) => part.trim()).filter(Boolean);
  if (items.length) return items;
  if (Array.isArray(original) && original.length) return null;
  return undefined;
}

export function proposalBody(
  draft: RuleDraft,
  options: { original?: unknown; mode?: 'create' | 'patch' } = {},
): { ok: true; body: Record<string, unknown> } | { ok: false; error: string } {
  const reason = draft.reason.trim();
  if (reason.length < 3) return { ok: false, error: 'Add a reason (at least 3 characters).' };
  if (!draft.sourceKind) return { ok: false, error: 'Pick where this rule came from.' };
  const reference = draft.sourceReference.trim();
  if (!reference) return { ok: false, error: 'Add a reference for the source.' };
  const mode = options.mode || 'create';
  if (mode === 'create' && !isLenderId(draft.lenderId)) return { ok: false, error: 'Pick a lender.' };
  if (mode === 'create' && draft.baseRuleId && !isLenderId(draft.baseRuleId)) return { ok: false, error: 'That rule can’t be changed.' };

  const original = asRecord(options.original);
  const body: Record<string, unknown> = { reason };
  if (mode === 'create') {
    body.lenderId = draft.lenderId;
    if (draft.baseRuleId) body.baseRuleId = draft.baseRuleId;
  }
  const when = draft.effectiveFrom.trim();
  if (when) {
    const date = new Date(when);
    if (Number.isNaN(date.getTime())) return { ok: false, error: 'That effective date isn’t valid.' };
    body.effectiveFrom = date.toISOString();
  }

  const attachment = draft.attachmentUrl.trim();
  body.source = {
    kind: draft.sourceKind,
    reference,
    ...(attachment ? { attachmentUrl: attachment } : {}),
  };

  const assign = (key: string, value: unknown) => {
    if (value !== undefined) body[key] = value;
  };
  assign('shortName', textValue(draft.shortName, original?.shortName));
  assign('membershipHow', textValue(draft.membershipHow, original?.membershipHow));
  assign('membershipRequirement', textValue(draft.membershipRequirement, original?.membershipRequirement));
  assign('geographicEligibility', textValue(draft.geographicEligibility, original?.geographicEligibility));
  assign('employerEligibility', textValue(draft.employerEligibility, original?.employerEligibility));
  assign('requirement', textValue(draft.requirement, original?.requirement));
  assign('membershipRequired', triValue(draft.membershipRequired, original?.membershipRequired));
  assign('establishedCreditRequired', triValue(draft.establishedCreditRequired, original?.establishedCreditRequired));
  if (draft.outOfState) body.outOfState = draft.outOfState;
  else if (original?.outOfState) body.outOfState = null;
  assign('states', listValue(draft.states, original?.states));
  assign('employers', listValue(draft.employers, original?.employers));

  const numbers: [keyof RuleDraft, string, string][] = [
    ['minEmploymentMonths', 'minEmploymentMonths', 'minimum months on the job'],
    ['minResidenceMonths', 'minResidenceMonths', 'minimum months at the residence'],
    ['minCreditHistoryMonths', 'minCreditHistoryMonths', 'minimum credit history'],
    ['minScore', 'minScore', 'minimum score'],
    ['maxTerm', 'maxTerm', 'maximum term'],
    ['maxLtv', 'maxLtv', 'maximum LTV'],
    ['maxMileage', 'maxMileage', 'maximum mileage'],
    ['minModelYear', 'minModelYear', 'oldest model year'],
  ];
  for (const [draftKey, bodyKey, label] of numbers) {
    const parsed = numberValue(String(draft[draftKey] ?? ''), original?.[bodyKey], label);
    if (parsed.error) return { ok: false, error: parsed.error };
    assign(bodyKey, parsed.value);
  }

  const boost = numberValue(draft.rankingBoost, asRecord(original?.rankingAdjustments)?.ftbWithEstablishedCredit, 'the ranking adjustment');
  if (boost.error) return { ok: false, error: boost.error };
  if (boost.value === null) body.rankingAdjustments = null;
  else if (boost.value !== undefined) body.rankingAdjustments = { ftbWithEstablishedCredit: boost.value };

  const originalFtb = asRecord(original?.firstTimeBuyer);
  const ftb: Record<string, unknown> = {};
  const putFtb = (key: string, value: boolean | number | null | undefined) => {
    if (value !== undefined) ftb[key] = value;
  };
  putFtb('allowed', triValue(draft.ftbAllowed, originalFtb?.allowed));
  putFtb('direct', triValue(draft.ftbDirect, originalFtb?.direct));
  putFtb('indirect', triValue(draft.ftbIndirect, originalFtb?.indirect));
  putFtb('establishedCreditRequired', triValue(draft.ftbEstablished, originalFtb?.establishedCreditRequired));
  const ftbMonths = numberValue(draft.ftbMinEmployment, originalFtb?.minEmploymentMonths, 'first-time buyer months on the job');
  if (ftbMonths.error) return { ok: false, error: ftbMonths.error };
  putFtb('minEmploymentMonths', ftbMonths.value);
  if (Object.keys(ftb).length) body.firstTimeBuyer = ftb;

  return { ok: true, body };
}

export interface EligibilityWrite {
  fourSquare: {
    firstTimeBuyer?: boolean;
    isFirstTimeBuyer?: boolean;
    isIndirect?: boolean;
    signingInPerson?: boolean;
  };
  creditApp: {
    isFirstTimeBuyer?: boolean;
    creditHistoryMonths?: number;
    creditUnionMember?: boolean;
  };
}

function flag(value: unknown): boolean | undefined {
  return value === true || value === false ? value : undefined;
}

/** Fields the deal update accepts. Unanswered questions are left off the payload. */
export function eligibilityWrite(input: {
  firstTimeBuyer?: unknown;
  isIndirect?: unknown;
  signingInPerson?: unknown;
  creditHistoryMonths?: unknown;
  creditUnionMember?: unknown;
}): EligibilityWrite {
  const firstTimeBuyer = flag(input.firstTimeBuyer);
  const isIndirect = flag(input.isIndirect);
  const signingInPerson = flag(input.signingInPerson);
  const creditUnionMember = flag(input.creditUnionMember);
  let creditHistoryMonths: number | undefined;
  if (input.creditHistoryMonths !== '' && input.creditHistoryMonths != null) {
    const n = typeof input.creditHistoryMonths === 'number' ? input.creditHistoryMonths : Number(String(input.creditHistoryMonths).replace(/[^\d.-]/g, ''));
    if (Number.isFinite(n)) creditHistoryMonths = n;
  }
  return {
    fourSquare: {
      ...(firstTimeBuyer !== undefined ? { firstTimeBuyer, isFirstTimeBuyer: firstTimeBuyer } : {}),
      ...(isIndirect !== undefined ? { isIndirect } : {}),
      ...(signingInPerson !== undefined ? { signingInPerson } : {}),
    },
    creditApp: {
      ...(firstTimeBuyer !== undefined ? { isFirstTimeBuyer: firstTimeBuyer } : {}),
      ...(creditHistoryMonths !== undefined ? { creditHistoryMonths } : {}),
      ...(creditUnionMember !== undefined ? { creditUnionMember } : {}),
    },
  };
}
