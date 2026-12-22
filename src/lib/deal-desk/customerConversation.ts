/**
 * CRM conversation URL for a Deal Desk customer.
 *
 * Deals store the linked lead on `customer.leadId`. The leads inbox already
 * opens that conversation from `?leadId=`. When the deal has no lead id,
 * fall back to the existing `?leadSearch=` phone lookup. Access is still
 * enforced by `/api/leads/:id` on the CRM page.
 */

export type DealCustomerConversationSource = {
  leadId?: string | null;
  phone?: string | null;
};

export function customerConversationHref(
  customer?: DealCustomerConversationSource | null,
): string | null {
  const leadId = customer?.leadId?.trim();
  if (leadId) return `/crm/leads?leadId=${encodeURIComponent(leadId)}`;
  const phone = customer?.phone?.trim();
  if (phone) return `/crm/leads?leadSearch=${encodeURIComponent(phone)}`;
  return null;
}
