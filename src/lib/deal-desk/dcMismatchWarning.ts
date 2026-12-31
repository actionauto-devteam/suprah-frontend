/**
 * DealersCloud mismatch warning helpers. Pure so node tests can load this file.
 *
 * The backend sets `dcMismatchWarning` when the read-only closed-deal sync
 * disagrees with the desk on stock, cash vs finance, or lender.
 */

export interface DcMismatchWarning {
  mismatch: true;
  label: string;
  message: string;
  matchedBy: string;
  dcDealNumber: string | null;
  dcStockNumber: string | null;
  differentCar: boolean;
  canReleaseHeldCar: boolean;
  heldCarReleased: boolean;
}

export function dcMismatchWarningOf(deal: unknown): DcMismatchWarning | null {
  if (!deal || typeof deal !== 'object') return null;
  const row = (deal as { dcMismatchWarning?: Partial<DcMismatchWarning> | null }).dcMismatchWarning;
  if (!row || typeof row !== 'object' || row.mismatch !== true || !row.message) return null;
  return row as DcMismatchWarning;
}

export function dcMismatchBadgeLabel(deal: unknown): string | null {
  return dcMismatchWarningOf(deal) ? 'DC mismatch' : null;
}

export function dcMismatchBannerText(deal: unknown): string | null {
  return dcMismatchWarningOf(deal)?.message || null;
}

export function canReleaseHeldCar(deal: unknown): boolean {
  return dcMismatchWarningOf(deal)?.canReleaseHeldCar === true;
}
