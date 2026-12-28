/** Linked CRM lead on a Deal Desk deal, or null when the deal has no lead. */
export function dealLinkedLeadId(deal: { customer?: { leadId?: string | null } | null } | null | undefined): string | null {
  const id = String(deal?.customer?.leadId || '').trim();
  return id || null;
}

/** Lead Inbox deep link used from Deal Desk. `/crm/leads` accepts both `lead` and `leadId`. */
export function dealCrmLeadHref(leadId: string): string {
  return `/crm/leads?lead=${encodeURIComponent(leadId)}`;
}

export const DEAL_CRM_UNLINKED_HINT =
  'This deal is not linked to a CRM lead, so there is no customer conversation to open.';

export const DEAL_CRM_UNLINKED_TITLE = 'No linked CRM lead';
