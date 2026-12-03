/**
 * Money on SuprahPay screens, always with cents (2026-12-02): $25.50, $1,234.00.
 *
 * The team's shared formatCurrency (utils/format) rounds to whole dollars,
 * which suits dashboards but made staff see $26 for a $25.50 invoice the
 * customer sees as $25.50. SuprahPay screens import this one instead; it has
 * the same name so each screen only changes where it imports it from.
 */
const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCurrency(amount: number | null | undefined): string {
  const value = Number(amount);
  return usd.format(Number.isFinite(value) ? value : 0);
}
