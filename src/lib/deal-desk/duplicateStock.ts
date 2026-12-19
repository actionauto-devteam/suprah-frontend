/**
 * Duplicate stock warnings. Pure formatting so the desk can warn without
 * blocking a save, and stay quiet when the server omits the fields or turns
 * the check off.
 */

export interface DuplicateStockHit {
  dealId?: string | null;
  dealNumber?: number | string | null;
  customerName?: string | null;
  salespersonName?: string | null;
  stage?: string | null;
}

export interface FormattedDuplicateStockWarning {
  dealId: string;
  dealNumber: string;
  stockNumber: string;
  href: string;
  /** Inside the parentheses. */
  detail: string;
  /** Full sentence, including the stock number and the deal number. */
  text: string;
}

function textOf(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'string') return value.trim();
  return '';
}

function detailFor(hit: DuplicateStockHit): string {
  const bits: string[] = [];
  const customer = textOf(hit.customerName);
  const salesperson = textOf(hit.salespersonName);
  const stage = textOf(hit.stage);
  if (customer) bits.push(customer);
  if (salesperson) bits.push(`salesperson ${salesperson}`);
  if (stage) bits.push(`stage ${stage}`);
  return bits.length ? bits.join(', ') : 'another deal';
}

/** One sentence, or null when this hit cannot be shown. */
export function formatDuplicateStockWarning(
  stockNumber: unknown,
  hit: DuplicateStockHit | null | undefined,
  excludeDealId?: string | null,
): FormattedDuplicateStockWarning | null {
  const stock = textOf(stockNumber);
  if (!stock || !hit) return null;
  const dealId = textOf(hit.dealId);
  const dealNumber = textOf(hit.dealNumber);
  if (!dealId || !dealNumber) return null;
  if (excludeDealId && dealId === textOf(excludeDealId)) return null;
  const detail = detailFor(hit);
  return {
    dealId,
    dealNumber,
    stockNumber: stock,
    href: `/crm/deal-desk/${encodeURIComponent(dealId)}`,
    detail,
    text: `Stock ${stock} is already on Deal #${dealNumber} (${detail})`,
  };
}

/**
 * Warnings to render. `enabled === false` (the stock-check flag) hides them.
 * A missing list, a missing flag, or an empty stock number also hides them.
 */
export function formatDuplicateStockWarnings(
  stockNumber: unknown,
  hits: readonly (DuplicateStockHit | null | undefined)[] | null | undefined,
  enabled: boolean | null | undefined = true,
  excludeDealId?: string | null,
): FormattedDuplicateStockWarning[] {
  if (enabled === false || !textOf(stockNumber) || !hits?.length) return [];
  const out: FormattedDuplicateStockWarning[] = [];
  const seen = new Set<string>();
  for (const hit of hits) {
    const row = formatDuplicateStockWarning(stockNumber, hit, excludeDealId);
    if (!row || seen.has(row.dealId)) continue;
    seen.add(row.dealId);
    out.push(row);
  }
  return out;
}
