/**
 * Finance-office app handoff.
 *
 * After a Deal Desk deal is signed, staff take one explicit action to invite
 * that buyer. Signing never creates or sends an invite. Ordinary customer
 * invites stay unchanged.
 *
 * Staff prefix: /api/crm/finance-handoff
 * Buyer: existing GET/POST /api/auth/invite/:shortCode, plus POST .../accept
 *
 * Verified against backend PR #106 (cursor/finance-office-handoff-f2a6).
 */

export const FINANCE_HANDOFF_PREFIX = '/api/crm/finance-handoff';
export const HANDOFF_WELCOME_QUERY = 'handoff';
export const MY_GARAGE_PATH = '/customer';
export const HANDOFF_GARAGE_HREF = `${MY_GARAGE_PATH}?welcome=${HANDOFF_WELCOME_QUERY}`;

export type HandoffStatus = 'pending' | 'registered' | 'completed' | 'revoked' | 'expired';
export type HandoffDelivery = 'link' | 'email' | 'sms';
export type ExistingAccount = 'none' | 'same_dealership' | 'unassigned' | 'other_dealership';

export type HandoffBlocker =
  | 'deal_not_signed'
  | 'deal_dead'
  | 'buyer_email_required'
  | 'vehicle_vin_required'
  | 'vehicle_not_in_inventory'
  | 'buyer_belongs_to_another_dealership'
  | string;

export interface HandoffBuyer {
  name: string;
  email: string;
  smsAvailable: boolean;
}

export interface HandoffVehicle {
  vin: string;
  year: number | null;
  make: string | null;
  model: string | null;
  trim: string;
  stockNumber: string;
  label: string;
}

export interface HandoffRecord {
  id: string;
  status: HandoffStatus;
  expiresAt: string | null;
  lastSentAt: string | null;
  lastSentChannel: HandoffDelivery | null;
  acceptedAt: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  garageTransferId: string | null;
  link: string | null;
  qrPayload: string | null;
}

export interface FinanceHandoffStatus {
  dealId: string;
  dealNumber: number | null;
  stage: string;
  eligible: boolean;
  blockers: HandoffBlocker[];
  canIssue: boolean;
  buyer: HandoffBuyer;
  vehicle: HandoffVehicle;
  existingAccount: ExistingAccount;
  nextPath: string;
  handoff: HandoffRecord | null;
}

export interface HandoffDeliveryResult {
  sent: boolean;
  channel: HandoffDelivery;
  link?: string;
  reused?: boolean;
}

export interface FinanceHandoffInviteResult extends FinanceHandoffStatus {
  delivery?: HandoffDeliveryResult;
}

export interface PublicHandoffInvite {
  handoff: true;
  nextPath: string;
  boundEmailMasked: string;
}

const STATUSES = new Set<HandoffStatus>(['pending', 'registered', 'completed', 'revoked', 'expired']);
const DELIVERIES = new Set<HandoffDelivery>(['link', 'email', 'sms']);
const ACCOUNTS = new Set<ExistingAccount>(['none', 'same_dealership', 'unassigned', 'other_dealership']);
const OPEN_STATUSES = new Set<HandoffStatus>(['pending', 'registered']);

const asString = (value: unknown): string => (typeof value === 'string' ? value : value == null ? '' : String(value));
const asBool = (value: unknown): boolean => value === true;
const asNumber = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
};

export function parseHandoffStatus(raw: unknown): FinanceHandoffStatus | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  const dealId = asString(data.dealId).trim();
  if (!dealId) return null;
  const buyerRaw = (data.buyer && typeof data.buyer === 'object' ? data.buyer : {}) as Record<string, unknown>;
  const vehicleRaw = (data.vehicle && typeof data.vehicle === 'object' ? data.vehicle : {}) as Record<string, unknown>;
  const existingAccount = ACCOUNTS.has(data.existingAccount as ExistingAccount)
    ? (data.existingAccount as ExistingAccount)
    : 'none';
  return {
    dealId,
    dealNumber: asNumber(data.dealNumber),
    stage: asString(data.stage),
    eligible: asBool(data.eligible),
    blockers: Array.isArray(data.blockers) ? data.blockers.map((b) => asString(b)).filter(Boolean) : [],
    canIssue: asBool(data.canIssue),
    buyer: {
      name: asString(buyerRaw.name),
      email: asString(buyerRaw.email),
      smsAvailable: asBool(buyerRaw.smsAvailable),
    },
    vehicle: {
      vin: asString(vehicleRaw.vin),
      year: asNumber(vehicleRaw.year),
      make: vehicleRaw.make == null ? null : asString(vehicleRaw.make),
      model: vehicleRaw.model == null ? null : asString(vehicleRaw.model),
      trim: asString(vehicleRaw.trim),
      stockNumber: asString(vehicleRaw.stockNumber),
      label: asString(vehicleRaw.label),
    },
    existingAccount,
    nextPath: asString(data.nextPath) || MY_GARAGE_PATH,
    handoff: parseHandoffRecord(data.handoff),
  };
}

export function parseHandoffRecord(raw: unknown): HandoffRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  const status = STATUSES.has(data.status as HandoffStatus) ? (data.status as HandoffStatus) : null;
  if (!status) return null;
  const channel = DELIVERIES.has(data.lastSentChannel as HandoffDelivery)
    ? (data.lastSentChannel as HandoffDelivery)
    : null;
  return {
    id: asString(data.id),
    status,
    expiresAt: data.expiresAt == null ? null : asString(data.expiresAt),
    lastSentAt: data.lastSentAt == null ? null : asString(data.lastSentAt),
    lastSentChannel: channel,
    acceptedAt: data.acceptedAt == null ? null : asString(data.acceptedAt),
    revokedAt: data.revokedAt == null ? null : asString(data.revokedAt),
    revokeReason: data.revokeReason == null ? null : asString(data.revokeReason),
    garageTransferId: data.garageTransferId == null ? null : asString(data.garageTransferId),
    link: data.link == null || data.link === '' ? null : asString(data.link),
    qrPayload: data.qrPayload == null || data.qrPayload === '' ? null : asString(data.qrPayload),
  };
}

export function parseInviteResult(raw: unknown): FinanceHandoffInviteResult | null {
  const status = parseHandoffStatus(raw);
  if (!status) return null;
  const data = raw as Record<string, unknown>;
  const deliveryRaw = data.delivery && typeof data.delivery === 'object' ? (data.delivery as Record<string, unknown>) : null;
  if (!deliveryRaw) return status;
  const channel = DELIVERIES.has(deliveryRaw.channel as HandoffDelivery)
    ? (deliveryRaw.channel as HandoffDelivery)
    : 'link';
  return {
    ...status,
    delivery: {
      sent: asBool(deliveryRaw.sent),
      channel,
      link: deliveryRaw.link == null ? undefined : asString(deliveryRaw.link),
      reused: deliveryRaw.reused === true,
    },
  };
}

export function readPublicHandoffInvite(raw: unknown): PublicHandoffInvite | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  if (data.handoff !== true) return null;
  return {
    handoff: true,
    nextPath: asString(data.nextPath) || MY_GARAGE_PATH,
    boundEmailMasked: asString(data.boundEmailMasked),
  };
}

export function dealLooksSoldForHandoff(deal: {
  stage?: string | null;
  followUpFromStatus?: string | null;
  dead?: { at?: unknown } | null;
}): boolean {
  if (deal?.dead?.at) return false;
  const stage = String(deal?.stage || '');
  const live = stage === 'follow_up' && deal.followUpFromStatus ? String(deal.followUpFromStatus) : stage;
  return live === 'signed' || live === 'funded';
}

export function isOpenHandoff(status: HandoffStatus | null | undefined): boolean {
  return Boolean(status && OPEN_STATUSES.has(status));
}

/** True only after that channel was actually used to deliver the invite. */
export function handoffChannelUsed(
  handoff: Pick<HandoffRecord, 'lastSentAt' | 'lastSentChannel'> | null | undefined,
  channel: 'email' | 'sms',
): boolean {
  return Boolean(handoff?.lastSentAt) && handoff?.lastSentChannel === channel;
}

export function handoffStatusLabel(status: HandoffStatus | null | undefined): string {
  switch (status) {
    case 'pending':
      return 'Invite ready';
    case 'registered':
      return 'Buyer started sign-up';
    case 'completed':
      return 'In My Garage';
    case 'revoked':
      return 'Invite revoked';
    case 'expired':
      return 'Invite expired';
    default:
      return 'Not invited yet';
  }
}

export function existingAccountNote(state: ExistingAccount): string {
  switch (state) {
    case 'same_dealership':
      return 'This buyer already has a customer account here. They sign in, and the car is added to My Garage.';
    case 'unassigned':
      return 'This email already has a customer account with no dealership. Accepting links it here only.';
    case 'other_dealership':
      return 'This buyer already has an account at another dealership. That account cannot be moved.';
    default:
      return 'This buyer does not have a customer account yet. The invite creates one with the email on the deal.';
  }
}

export function blockerMessage(blocker: HandoffBlocker): string {
  switch (blocker) {
    case 'deal_not_signed':
      return 'Invite the buyer after this deal is signed.';
    case 'deal_dead':
      return 'This deal is marked Dead, so the buyer cannot be invited.';
    case 'buyer_email_required':
      return 'Add the buyer’s email on this deal before inviting them. The invite only works for that email.';
    case 'vehicle_vin_required':
      return 'Add the VIN on this deal before inviting the buyer. My Garage needs that VIN.';
    case 'vehicle_not_in_inventory':
      return 'The purchased vehicle is not in this dealership’s inventory, so it cannot be added to My Garage.';
    case 'buyer_belongs_to_another_dealership':
      return 'This buyer already has an account at another dealership. The account cannot be moved.';
    default:
      return 'This deal is not ready for a buyer invite.';
  }
}

export function blockerMessages(blockers: HandoffBlocker[]): string[] {
  return [...new Set(blockers.map(blockerMessage))];
}

export function emailMatchesBoundMask(email: string, mask: string): boolean {
  const value = email.trim().toLowerCase();
  const bound = mask.trim().toLowerCase();
  const atEmail = value.indexOf('@');
  const atMask = bound.indexOf('@');
  if (atEmail < 1 || atMask < 1) return false;
  if (value.slice(atEmail) !== bound.slice(atMask)) return false;
  const local = value.slice(0, atEmail);
  const maskedLocal = bound.slice(0, atMask);
  if (!maskedLocal.includes('*')) return local === maskedLocal;
  const visible = maskedLocal.replace(/\*+$/g, '');
  return Boolean(visible) && local.startsWith(visible);
}

export function handoffJoinNote(orgName: string, boundEmailMasked: string): string {
  const dealer = orgName.trim() || 'your dealership';
  const emailBit = boundEmailMasked.trim()
    ? ` Use the email ${boundEmailMasked.trim()} from the deal.`
    : ' Use the email on the deal.';
  return `${dealer} invited you to open My Garage and see the vehicle you purchased.${emailBit} Next, you'll confirm that email with a 6-digit code.`;
}

export function handoffSignedInNote(signedInEmail: string, boundEmailMasked: string): string {
  const who = signedInEmail.trim() || 'this account';
  const bound = boundEmailMasked.trim();
  if (bound) {
    return `You're signed in as ${who}. This invite is for ${bound}. Accept to add the purchased vehicle to My Garage.`;
  }
  return `You're signed in as ${who}. Accept this invite to add the purchased vehicle to My Garage.`;
}

export function handoffSignInHref(email: string, shortCode: string): string {
  const code = shortCode.trim();
  const next = code ? `/join/${encodeURIComponent(code)}` : HANDOFF_GARAGE_HREF;
  const params = new URLSearchParams();
  if (email.trim()) params.set('email', email.trim());
  params.set('redirect_url', next);
  return `/sign-in?${params.toString()}`;
}

export function handoffVerifyHref(email: string): string {
  const params = new URLSearchParams();
  params.set('email', email.trim().toLowerCase());
  params.set('next', HANDOFF_GARAGE_HREF);
  return `/verify-email?${params.toString()}`;
}

export function garageWelcomeVisible(search: string | URLSearchParams | null | undefined): boolean {
  if (!search) return false;
  const params = typeof search === 'string' ? new URLSearchParams(search.startsWith('?') ? search.slice(1) : search) : search;
  return params.get('welcome') === HANDOFF_WELCOME_QUERY;
}

/** Preview fixtures stay on /dev and never ship as a production route. */
export function financeHandoffPreviewAllowed(nodeEnv: string | undefined): boolean {
  return nodeEnv !== 'production';
}

export const PREVIEW_HANDOFF_STATUS: FinanceHandoffStatus = {
  dealId: 'preview-deal-1042',
  dealNumber: 1042,
  stage: 'signed',
  eligible: true,
  blockers: [],
  canIssue: true,
  buyer: {
    name: 'Alex Rivera',
    email: 'alex@example.com',
    smsAvailable: true,
  },
  vehicle: {
    vin: '1HGCM82633A004352',
    year: 2022,
    make: 'Honda',
    model: 'Civic',
    trim: 'Sport',
    stockNumber: 'H1234',
    label: '2022 Honda Civic',
  },
  existingAccount: 'none',
  nextPath: MY_GARAGE_PATH,
  handoff: {
    id: 'preview-handoff-1',
    status: 'pending',
    expiresAt: '2027-01-05T04:00:00.000Z',
    lastSentAt: null,
    lastSentChannel: 'link',
    acceptedAt: null,
    revokedAt: null,
    revokeReason: null,
    garageTransferId: null,
    link: 'https://www.suprah-app.com/join/Ab12Cd34',
    qrPayload: 'https://www.suprah-app.com/join/Ab12Cd34',
  },
};
