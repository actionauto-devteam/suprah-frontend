/**
 * Customer deal status — the page a finance manager texts to the buyer.
 *
 * Contract (adjust this file when the backend lands):
 *   POST   /api/crm/deal-desk/deals/:id/customer-status-link  -> { url, expiresAt }
 *   DELETE /api/crm/deal-desk/deals/:id/customer-status-link  -> revokes
 *   POST   /api/crm/deal-desk/deals/:id/customer-status-text  -> { sent: true, url }
 *          400 { message } when there is no phone or the customer opted out
 *          404 hides the desk panel (feature flag off)
 *   GET    /api/public/deal-status/:token  -> public view, no auth
 *          404 when the link is bad or expired
 *
 * Every JSON body is `{ success, statusCode, data, message }`. The public
 * `data` object is `{ dealership, customerFirstName, vehicle, stage,
 * timeline, needs, nextStep, financeManagerFirstName }`. `timeline` entries
 * are `{ key, label, at }`.
 *
 * Staff calls go through the deal-desk `request` transport with `prefix: ''`
 * so the full path above is the only URL. The public call is a same-origin
 * GET (Next rewrites `/api/*` to the API) and does not send a bearer token.
 *
 * Optional fields the parsers already accept, so a richer payload needs no
 * UI change: `lastSentAt` or `sentAt` on the link or text response, and
 * `preview` or `text` on the link response (used as the confirm-dialog copy).
 * A stored `deal.customerStatus` with the same link shape is shown on open.
 */

export const CUSTOMER_STAGE_ORDER = [
  'received',
  'reviewing',
  'needs_info',
  'approved',
  'ready_to_sign',
  'complete',
] as const;

export const CUSTOMER_STAGE_LABELS: Record<string, string> = {
  received: 'Received',
  reviewing: 'Reviewing',
  needs_info: 'We need a little more from you',
  approved: 'Approved',
  ready_to_sign: 'Ready to sign',
  complete: 'Complete',
  on_hold: 'On hold',
};

const KNOWN_STAGES = new Set<string>([...CUSTOMER_STAGE_ORDER, 'on_hold']);

const NEED_LABELS: Record<string, string> = {
  proof_of_income: 'Proof of income',
  income: 'Proof of income',
  paystub: 'A recent pay stub',
  pay_stub: 'A recent pay stub',
  drivers_license: "Driver's license",
  driver_license: "Driver's license",
  insurance: 'Proof of insurance',
  proof_of_insurance: 'Proof of insurance',
  residence: 'Proof of residence',
  proof_of_residence: 'Proof of residence',
  references: 'Personal references',
  down_payment: 'Down payment',
  signature: 'Your signature',
  bank_statement: 'A bank statement',
  employment: 'Employment details',
};

const BLOCKED_NEED_KEY = /^(ssn|social|social_security|dob|date_of_birth|birth_date|password|secret|token|credit_score|routing|account|account_number)$/;

const STORE_TIME_ZONE = 'America/Denver';

export interface TimelineStep {
  key: string;
  label: string;
  at: string | null;
  when: string | null;
  state: 'done' | 'current' | 'upcoming';
}

export interface CustomerTimeline {
  stage: string;
  onHold: boolean;
  steps: TimelineStep[];
}

export interface CustomerNeed {
  key: string;
  label: string;
}

export interface CustomerCall {
  display: string;
  href: string;
}

export interface StatusLink {
  url: string;
  expiresAt: string | null;
  lastSentAt: string | null;
  preview: string | null;
}

export interface CustomerStatusTextResult {
  sent: true;
  url: string | null;
  expiresAt: string | null;
  lastSentAt: string | null;
}

export type StaffCall<T> =
  | { ok: true; data: T }
  | { ok: false; hidden: true }
  | { ok: false; hidden: false; message: string };

export interface CustomerStatusCall {
  method?: string;
  body?: unknown;
  /** Empty string keeps `request` from prefixing `/api/crm/deal-desk` again. */
  prefix?: string;
}

export type CustomerStatusTransport = (path: string, init?: CustomerStatusCall) => Promise<unknown>;

export interface PublicDealStatus {
  dealershipName: string;
  dealershipPhone: CustomerCall | null;
  greeting: string;
  vehicleLine: string;
  stage: string;
  onHold: boolean;
  steps: TimelineStep[];
  needs: CustomerNeed[];
  showNeeds: boolean;
  nextStep: string;
  financeManager: string;
}

export type PublicDealStatusResult =
  | { kind: 'ready'; view: PublicDealStatus }
  | { kind: 'expired'; message: string; call: CustomerCall | null }
  | { kind: 'unavailable'; message: string };

export interface TextPreviewInput {
  firstName?: unknown;
  vehicle?: unknown;
  url?: unknown;
  dealershipName?: unknown;
}

interface StageDraft {
  key: string;
  label: string;
  at: string | null;
}

function plain(value: unknown, max: number): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const text = String(value)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return '';
  return text.length > max ? text.slice(0, max).trim() : text;
}

function containsSsn(value: string): boolean {
  return /\b\d{3}-\d{2}-\d{4}\b/.test(value);
}

function containsSecretWord(value: string): boolean {
  return /\b(?:ssn|social security|password|api key|secret)\b/i.test(value);
}

function looksLikeVin(value: string): boolean {
  return /^[A-HJ-NPR-Z0-9]{17}$/i.test(value);
}

export function unwrapPayload(body: unknown): unknown {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return body;
  const record = body as Record<string, unknown>;
  if ('data' in record && record.data && typeof record.data === 'object' && !Array.isArray(record.data)) {
    return record.data;
  }
  return body;
}

function isoOrNull(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function formatCustomerWhen(value: unknown, timeZone = STORE_TIME_ZONE): string | null {
  const iso = isoOrNull(value);
  if (!iso) return null;
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function lastSentLabel(value: unknown, timeZone = STORE_TIME_ZONE): string {
  const when = formatCustomerWhen(value, timeZone);
  return when ? `Last texted ${when}` : '';
}

export function linkExpiresLabel(value: unknown, timeZone = STORE_TIME_ZONE): string {
  const when = formatCustomerWhen(value, timeZone);
  return when ? `Link expires ${when}` : '';
}

export function customerFirstName(value: unknown): string {
  const raw = plain(value, 40);
  if (!raw) return '';
  const first = raw.split(' ')[0] || '';
  if (!/^[A-Za-z][A-Za-z'’-]*$/.test(first)) return '';
  return first;
}

export function customerGreeting(value: unknown): string {
  const name = customerFirstName(value);
  return name ? `Hi ${name}` : 'Hi there';
}

function vehiclePart(value: unknown, max: number): string {
  const text = plain(value, max);
  if (!text || containsSsn(text) || looksLikeVin(text.replace(/\s/g, ''))) return '';
  if (!/^[A-Za-z0-9][A-Za-z0-9 .&/'’-]*$/.test(text)) return '';
  return text;
}

function yearOf(value: unknown): string {
  const digits = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
  if (!/^\d{4}$/.test(digits)) return '';
  const year = Number(digits);
  if (year < 1980 || year > 2030) return '';
  return digits;
}

export function customerVehicleLine(vehicle: unknown): string {
  if (typeof vehicle === 'string') return vehiclePart(vehicle, 80);
  if (!vehicle || typeof vehicle !== 'object') return '';
  const record = vehicle as Record<string, unknown>;
  return [yearOf(record.year), vehiclePart(record.make, 32), vehiclePart(record.model, 40)].filter(Boolean).join(' ');
}

export function dealershipName(value: unknown): string {
  const text = plain(value, 80);
  if (!text || containsSsn(text) || containsSecretWord(text)) return '';
  if (!/^[A-Za-z0-9][A-Za-z0-9 &'.,’-]*$/.test(text)) return '';
  return text;
}

export function customerNextStep(value: unknown): string {
  const text = plain(value, 280);
  if (!text || containsSsn(text) || containsSecretWord(text) || /[<>]/.test(text)) return '';
  return text;
}

export function financeManagerLine(value: unknown): string {
  const name = customerFirstName(value);
  return name ? `Your finance manager: ${name}` : '';
}

export function customerCall(phone: unknown): CustomerCall | null {
  const digits = String(phone ?? '').replace(/\D/g, '');
  const national = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  if (national.length !== 10) return null;
  if (/^(\d)\1{9}$/.test(national)) return null;
  return {
    display: `(${national.slice(0, 3)}) ${national.slice(3, 6)}-${national.slice(6)}`,
    href: `tel:+1${national}`,
  };
}

export function expiredStatusMessage(phone?: unknown): string {
  const call = typeof phone === 'string' && phone.includes('(') ? null : customerCall(phone);
  const display = call?.display || (typeof phone === 'string' && /^\(\d{3}\) \d{3}-\d{4}$/.test(phone) ? phone : '');
  if (display) return `This link has expired. Call us at ${display}.`;
  return 'This link has expired. Call us and we’ll send you a new link.';
}

function normalizeStage(value: unknown): string {
  if (typeof value !== 'string') return '';
  const key = value.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return KNOWN_STAGES.has(key) ? key : '';
}

function stageLabel(key: string, given: unknown): string {
  const custom = plain(given, 60);
  if (custom && !containsSsn(custom) && !containsSecretWord(custom) && !/[<>]/.test(custom)) return custom;
  return CUSTOMER_STAGE_LABELS[key] || '';
}

function stageDraft(key: unknown, label: unknown, at: unknown): StageDraft | null {
  const normalized = normalizeStage(key);
  if (!normalized) return null;
  return { key: normalized, label: stageLabel(normalized, label), at: isoOrNull(at) };
}

function normalizeStageList(stages: unknown): StageDraft[] {
  if (!Array.isArray(stages)) return [];
  const out: StageDraft[] = [];
  const seen = new Set<string>();
  for (const item of stages) {
    const draft = typeof item === 'string'
      ? stageDraft(item, null, null)
      : item && typeof item === 'object'
        ? stageDraft((item as { key?: unknown }).key, (item as { label?: unknown }).label, (item as { at?: unknown }).at)
        : null;
    if (!draft || seen.has(draft.key)) continue;
    seen.add(draft.key);
    out.push(draft);
  }
  return out;
}

function defaultStages(current: string): StageDraft[] {
  const keys = current === 'needs_info'
    ? ['received', 'reviewing', 'needs_info', 'approved', 'ready_to_sign', 'complete']
    : ['received', 'reviewing', 'approved', 'ready_to_sign', 'complete'];
  return keys.map((key) => ({ key, label: CUSTOMER_STAGE_LABELS[key], at: null }));
}

function withCurrentStage(steps: StageDraft[], current: string): StageDraft[] {
  if (!current || current === 'on_hold' || steps.some((step) => step.key === current)) return steps;
  const currentPos = CUSTOMER_STAGE_ORDER.indexOf(current as (typeof CUSTOMER_STAGE_ORDER)[number]);
  if (currentPos < 0) return steps;
  const draft: StageDraft = { key: current, label: CUSTOMER_STAGE_LABELS[current], at: null };
  let insertAt = steps.length;
  for (let i = 0; i < steps.length; i += 1) {
    const pos = CUSTOMER_STAGE_ORDER.indexOf(steps[i].key as (typeof CUSTOMER_STAGE_ORDER)[number]);
    if (pos > currentPos) {
      insertAt = i;
      break;
    }
  }
  const next = steps.slice();
  next.splice(insertAt, 0, draft);
  return next;
}

export function customerTimeline(stage: unknown, stages: unknown, timeZone = STORE_TIME_ZONE): CustomerTimeline {
  const current = normalizeStage(stage);
  const provided = normalizeStageList(stages);
  const steps = withCurrentStage(provided.length ? provided : defaultStages(current), current);
  const currentIndex = steps.findIndex((step) => step.key === current);
  return {
    stage: current,
    onHold: current === 'on_hold',
    steps: steps.map((step, index) => {
      let state: TimelineStep['state'];
      if (currentIndex >= 0) state = index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'upcoming';
      else state = step.at ? 'done' : 'upcoming';
      return {
        key: step.key,
        label: step.label,
        at: step.at,
        when: formatCustomerWhen(step.at, timeZone),
        state,
      };
    }),
  };
}

function needFrom(item: unknown, index: number): CustomerNeed | null {
  if (typeof item === 'string') {
    const label = plain(item, 80);
    if (!label || containsSsn(label) || containsSecretWord(label)) return null;
    return { key: `need-${index}`, label };
  }
  if (!item || typeof item !== 'object') return null;
  const record = item as { key?: unknown; label?: unknown };
  const key = plain(record.key, 60).toLowerCase().replace(/[\s-]+/g, '_');
  if (!key || BLOCKED_NEED_KEY.test(key)) return null;
  const given = plain(record.label, 80);
  if (given && (containsSsn(given) || containsSecretWord(given))) return null;
  const label = given || NEED_LABELS[key];
  if (!label) return null;
  return { key, label };
}

export function customerNeeds(needs: unknown): CustomerNeed[] {
  if (!Array.isArray(needs)) return [];
  const out: CustomerNeed[] = [];
  const seen = new Set<string>();
  needs.forEach((item, index) => {
    const need = needFrom(item, index);
    if (!need || seen.has(need.key)) return;
    seen.add(need.key);
    out.push(need);
  });
  return out;
}

export function showNeedsChecklist(needs: unknown): boolean {
  return customerNeeds(needs).length > 0;
}

export function customerStatusTextPreview(input: TextPreviewInput): string {
  const name = customerFirstName(input.firstName);
  const vehicle = customerVehicleLine(input.vehicle);
  const dealer = dealershipName(input.dealershipName);
  const url = safeHttpUrl(input.url) || '';
  const hello = name ? `Hi ${name}` : 'Hi';
  const subject = vehicle ? `your ${vehicle}` : 'your deal';
  const place = dealer ? ` at ${dealer}` : '';
  const link = url ? ` ${url}` : '';
  return `${hello}, here’s where ${subject} stands${place}.${link}`;
}

export function confirmTextPreview(serverPreview: unknown, input: TextPreviewInput): string {
  const server = plain(serverPreview, 600);
  if (server && !containsSsn(server) && !containsSecretWord(server) && !/[<>]/.test(server)) return server;
  return customerStatusTextPreview(input);
}

function messageOf(body: unknown): string {
  const top = body && typeof body === 'object' ? (body as { message?: unknown }).message : undefined;
  const inner = unwrapPayload(body);
  const nested = inner && typeof inner === 'object' ? (inner as { message?: unknown }).message : undefined;
  const message = typeof top === 'string' && top.trim() ? top : typeof nested === 'string' ? nested : '';
  return message.replace(/\s+/g, ' ').trim().slice(0, 400);
}

export function customerStatusErrorMessage(status: number, body: unknown): { hidden: true } | { hidden: false; message: string } {
  if (status === 404) return { hidden: true };
  const cleaned = messageOf(body);
  const generic = !cleaned || /^request failed \(\d+\)$/i.test(cleaned);
  if (status === 400) {
    return { hidden: false, message: generic ? 'This customer can’t be texted right now.' : cleaned };
  }
  return { hidden: false, message: generic ? 'Something went wrong. Try again.' : cleaned };
}

function failureFromUnknown(err: unknown): { hidden: true } | { hidden: false; message: string } {
  const status = err && typeof err === 'object' && typeof (err as { status?: unknown }).status === 'number'
    ? (err as { status: number }).status
    : 0;
  const body = err && typeof err === 'object' && 'body' in (err as object) ? (err as { body?: unknown }).body : undefined;
  const message = err instanceof Error ? err.message : '';
  return customerStatusErrorMessage(status, body ?? { message });
}

export function customerStatusLinkPath(id: unknown): string {
  return `/api/crm/deal-desk/deals/${encodeURIComponent(String(id ?? '').trim())}/customer-status-link`;
}

export function customerStatusTextPath(id: unknown): string {
  return `/api/crm/deal-desk/deals/${encodeURIComponent(String(id ?? '').trim())}/customer-status-text`;
}

export function publicDealStatusPath(token: unknown): string {
  return `/api/public/deal-status/${encodeURIComponent(String(token ?? '').trim())}`;
}

export function parseCustomerStatusLink(body: unknown): StatusLink | null {
  const data = unwrapPayload(body);
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  const url = safeHttpUrl(record.url);
  if (!url) return null;
  const preview = plain(record.preview ?? record.text, 600);
  return {
    url,
    expiresAt: isoOrNull(record.expiresAt),
    lastSentAt: isoOrNull(record.lastSentAt ?? record.sentAt),
    preview: preview && !containsSsn(preview) && !containsSecretWord(preview) ? preview : null,
  };
}

export function parseCustomerStatusText(body: unknown): CustomerStatusTextResult | null {
  const data = unwrapPayload(body);
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  if (record.sent !== true) return null;
  return {
    sent: true,
    url: safeHttpUrl(record.url),
    expiresAt: isoOrNull(record.expiresAt),
    lastSentAt: isoOrNull(record.lastSentAt ?? record.sentAt),
  };
}

export function readStoredCustomerStatus(value: unknown): { link: StatusLink | null; lastSentAt: string | null } {
  if (!value || typeof value !== 'object') return { link: null, lastSentAt: null };
  const link = parseCustomerStatusLink(value);
  const record = value as Record<string, unknown>;
  const lastSentAt = isoOrNull(record.lastSentAt ?? record.sentAt) || link?.lastSentAt || null;
  return { link, lastSentAt };
}

function envelopeOf(body: unknown): { success?: boolean; statusCode?: number } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {};
  const record = body as Record<string, unknown>;
  if (!('success' in record) && !('statusCode' in record)) return {};
  return {
    success: typeof record.success === 'boolean' ? record.success : undefined,
    statusCode: typeof record.statusCode === 'number' ? record.statusCode : undefined,
  };
}

function expiredFromBody(body: unknown): PublicDealStatusResult {
  const data = unwrapPayload(body);
  const record = data && typeof data === 'object' ? data as Record<string, unknown> : {};
  const dealer = record.dealership && typeof record.dealership === 'object' ? record.dealership as Record<string, unknown> : {};
  const call = customerCall(dealer.phone ?? record.phone);
  return {
    kind: 'expired',
    message: expiredStatusMessage(call?.display ?? null),
    call,
  };
}

const UNAVAILABLE = 'We couldn’t load this page. Open the link from your text again.';

export function readPublicDealStatus(status: number, body: unknown): PublicDealStatusResult {
  const envelope = envelopeOf(body);
  if (status === 404 || envelope.statusCode === 404) return expiredFromBody(body);
  if (status < 200 || status >= 300 || envelope.success === false) return { kind: 'unavailable', message: UNAVAILABLE };
  const data = unwrapPayload(body);
  if (!data || typeof data !== 'object') return { kind: 'unavailable', message: UNAVAILABLE };
  const record = data as Record<string, unknown>;
  const dealer = record.dealership && typeof record.dealership === 'object' ? record.dealership as Record<string, unknown> : {};
  const stepsInput = record.timeline !== undefined ? record.timeline : record.stages;
  const providedStages = normalizeStageList(stepsInput);
  const timeline = customerTimeline(record.stage, stepsInput);
  if (!timeline.stage && providedStages.length === 0) return { kind: 'unavailable', message: UNAVAILABLE };
  const needs = customerNeeds(record.needs);
  return {
    kind: 'ready',
    view: {
      dealershipName: dealershipName(dealer.name),
      dealershipPhone: customerCall(dealer.phone),
      greeting: customerGreeting(record.customerFirstName),
      vehicleLine: customerVehicleLine(record.vehicle),
      stage: timeline.stage,
      onHold: timeline.onHold,
      steps: timeline.steps,
      needs,
      showNeeds: needs.length > 0,
      nextStep: customerNextStep(record.nextStep),
      financeManager: financeManagerLine(record.financeManagerFirstName ?? record.fmFirstName),
    },
  };
}

export async function createCustomerStatusLink(id: string, request: CustomerStatusTransport): Promise<StaffCall<StatusLink>> {
  try {
    const data = await request(customerStatusLinkPath(id), { method: 'POST', body: {}, prefix: '' });
    const link = parseCustomerStatusLink(data);
    if (!link) return { ok: false, hidden: false, message: 'The status link didn’t come back. Try again.' };
    return { ok: true, data: link };
  } catch (err) {
    const failure = failureFromUnknown(err);
    if (failure.hidden) return { ok: false, hidden: true };
    return { ok: false, hidden: false, message: failure.message };
  }
}

export async function revokeCustomerStatusLink(id: string, request: CustomerStatusTransport): Promise<StaffCall<{ revoked: true }>> {
  try {
    await request(customerStatusLinkPath(id), { method: 'DELETE', prefix: '' });
    return { ok: true, data: { revoked: true } };
  } catch (err) {
    const failure = failureFromUnknown(err);
    if (failure.hidden) return { ok: false, hidden: true };
    return { ok: false, hidden: false, message: failure.message };
  }
}

export async function sendCustomerStatusText(id: string, request: CustomerStatusTransport): Promise<StaffCall<CustomerStatusTextResult>> {
  try {
    const data = await request(customerStatusTextPath(id), { method: 'POST', body: {}, prefix: '' });
    const text = parseCustomerStatusText(data);
    if (!text) return { ok: false, hidden: false, message: 'The text didn’t send. Try again.' };
    return { ok: true, data: text };
  } catch (err) {
    const failure = failureFromUnknown(err);
    if (failure.hidden) return { ok: false, hidden: true };
    return { ok: false, hidden: false, message: failure.message };
  }
}

export async function loadPublicDealStatus(
  token: string,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<PublicDealStatusResult> {
  const clean = String(token ?? '').trim();
  if (!clean || clean.length > 512) return expiredFromBody(null);
  try {
    const res = await fetchImpl(publicDealStatusPath(clean), {
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
      headers: { Accept: 'application/json' },
    });
    const body = await res.json().catch(() => null);
    return readPublicDealStatus(res.status, body);
  } catch {
    return { kind: 'unavailable', message: 'We couldn’t load this page. Check your connection and try the link again.' };
  }
}
