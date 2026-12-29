/**
 * DealersCloud contracted alert helpers. Pure so node tests can load this file.
 *
 * The backend sets `dcContractedAlert` on Deal Desk summaries and details when
 * the read-only DealersCloud closed-deals sync shows the deal's DC deal #, VIN
 * or stock number as Contracted (or Funded) while the Suprah deal is still
 * open. It is an amber, non-blocking alert only.
 */

export interface DcContractedAlert {
  contracted: true;
  dcDealNumber: string | null;
  status: string;
  date: string | null;
  contractedAt: string | null;
  lender: string | null;
  matchedBy: 'dcDealNumber' | 'vin' | 'stock' | string;
  vin: string | null;
  stockNumber: string | null;
  message: string;
}

export function dcContractedAlertOf(deal: unknown): DcContractedAlert | null {
  if (!deal || typeof deal !== 'object') return null;
  const row = (deal as { dcContractedAlert?: Partial<DcContractedAlert> | null }).dcContractedAlert;
  if (!row || typeof row !== 'object' || row.contracted !== true) return null;
  return row as DcContractedAlert;
}

export function isDcContracted(deal: unknown): boolean {
  return dcContractedAlertOf(deal) !== null;
}

/** Short card badge, e.g. "DC #919438 Contracted". */
export function dcContractedBadgeLabel(deal: unknown): string | null {
  const alert = dcContractedAlertOf(deal);
  if (!alert) return null;
  const verb = String(alert.status || '').toLowerCase() === 'funded' ? 'Funded' : 'Contracted';
  return alert.dcDealNumber ? `DC #${alert.dcDealNumber} ${verb}` : `DC ${verb}`;
}

/** Banner text, e.g. "Contracted in DealersCloud #919438 on 12/21/2026, update this deal". */
export function dcContractedBannerText(deal: unknown): string | null {
  const alert = dcContractedAlertOf(deal);
  if (!alert) return null;
  if (alert.message) return alert.message;
  const verb = String(alert.status || '').toLowerCase() === 'funded' ? 'Funded' : 'Contracted';
  const dealBit = alert.dcDealNumber ? `DealersCloud #${alert.dcDealNumber}` : 'DealersCloud';
  return `${verb} in ${dealBit}${alert.date ? ` on ${alert.date}` : ''}, update this deal`;
}
