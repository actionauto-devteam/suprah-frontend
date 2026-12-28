/**
 * Salesperson “Claim Deal” for Deal Desk deals with no salesperson.
 *
 * This is separate from Finance Manager claiming (`POST …/deals/:id/claim`).
 * A deal is unassigned when it has no salesperson id and no salesperson
 * person. Claim Deal is shown only in that case so salespeople can take
 * auto-created deals instead of being blocked.
 */

export const SALESPERSON_CLAIM_SUCCESS = 'Deal claimed — you are now the salesperson on this deal';
export const SALESPERSON_CLAIM_CONFLICT = 'This deal was already claimed by another salesperson.';

export interface SalespersonClaimPerson {
  id?: string | null;
  name?: string | null;
}

export interface SalespersonClaimDealInput {
  id?: string | null;
  stage?: string | null;
  dead?: unknown;
  salespersonId?: string | null;
  salesperson?: SalespersonClaimPerson | string | null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function salespersonIdOf(deal: SalespersonClaimDealInput | null | undefined): string {
  if (!deal) return '';
  const fromField = text(deal.salespersonId);
  if (fromField) return fromField;
  if (deal.salesperson && typeof deal.salesperson === 'object') return text(deal.salesperson.id);
  return '';
}

function salespersonNameOf(deal: SalespersonClaimDealInput | null | undefined): string {
  if (!deal) return '';
  if (typeof deal.salesperson === 'string') return text(deal.salesperson);
  if (deal.salesperson && typeof deal.salesperson === 'object') return text(deal.salesperson.name);
  return '';
}

/** True when the deal has no salesperson id and no salesperson person. */
export function isUnassignedDeal(deal: SalespersonClaimDealInput | null | undefined): boolean {
  if (!deal) return false;
  return !salespersonIdOf(deal) && !salespersonNameOf(deal);
}

/**
 * Claim Deal is for open, unassigned deals. Dead, cancelled, and funded
 * deals stay as they are. F&I claiming is a different button and is not
 * decided here.
 */
export function canShowSalespersonClaim(deal: SalespersonClaimDealInput | null | undefined): boolean {
  if (!isUnassignedDeal(deal)) return false;
  if (deal?.dead) return false;
  const stage = text(deal?.stage);
  if (stage === 'cancelled' || stage === 'funded') return false;
  return true;
}

/** Same Deal Desk prefix as `POST …/deals/:id/claim`. */
export function salespersonClaimPath(id: string): string {
  return `/deals/${encodeURIComponent(id)}/take-salesperson`;
}

export function financeClaimPath(id: string): string {
  return `/deals/${encodeURIComponent(id)}/claim`;
}

export function salespersonClaimFailure(error: { status?: number; message?: string } | null | undefined): {
  conflict: boolean;
  message: string;
} {
  if (error?.status === 409) {
    const fromServer = text(error.message);
    return {
      conflict: true,
      message: fromServer && !/^request failed \(409\)$/i.test(fromServer) ? fromServer : SALESPERSON_CLAIM_CONFLICT,
    };
  }
  return {
    conflict: false,
    message: text(error?.message) || 'Couldn’t claim this deal. Try again.',
  };
}

/** After Start Deal, skip auto-submit when nobody is the salesperson yet. */
export function shouldSubmitStartedDeal(deal: SalespersonClaimDealInput | null | undefined): boolean {
  if (!deal?.id) return false;
  if (isUnassignedDeal(deal)) return false;
  return deal.stage === 'draft' || deal.stage === 'needs_info';
}

export function startedDealHref(deal: { id?: string | null } | null | undefined): string | null {
  const id = text(deal?.id);
  return id ? `/crm/deal-desk/${id}` : null;
}

/** A 409 from Start Deal may still carry the existing deal so the page can open it. */
export function dealIdFromStartError(error: { payload?: unknown } | null | undefined): string | null {
  const payload = error?.payload;
  if (!payload || typeof payload !== 'object') return null;
  const row = payload as Record<string, unknown>;
  const nested = row.data && typeof row.data === 'object' ? (row.data as Record<string, unknown>) : null;
  const deal = (row.deal && typeof row.deal === 'object' ? row.deal : nested?.deal && typeof nested.deal === 'object' ? nested.deal : null) as
    | { id?: unknown }
    | null;
  const id = text(deal?.id) || text(row.dealId) || text(nested?.dealId);
  return id || null;
}
