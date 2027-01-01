/**
 * Deal Queue search. The list API already matches name, deal #, VIN and stock
 * on the server. The client re-checks live `deal:upsert` rows, so this haystack
 * has to include the same fields — otherwise a stock-number hit is dropped
 * after the server found it.
 */

export interface QueueSearchDeal {
  dealNumber?: number | string | null;
  customerName?: string | null;
  vehicleLabel?: string | null;
  stockNumber?: string | null;
  vin?: string | null;
}

export function queueSearchNeedle(q: string): string {
  return q.trim().toLowerCase().replace(/^#/, '');
}

export function dealMatchesQueueQuery(deal: QueueSearchDeal, q: string): boolean {
  const needle = queueSearchNeedle(q);
  if (!needle) return true;
  const hay = [deal.dealNumber, deal.customerName, deal.vehicleLabel, deal.stockNumber, deal.vin]
    .filter((part) => part != null && String(part).trim() !== '')
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

/** Open-queue chips that do not apply on Closed, Dead or Duplicates. */
export function scopeUsesOpenQueueFilters(scope: string): boolean {
  return scope !== 'closed' && scope !== 'dead' && scope !== 'duplicates';
}
