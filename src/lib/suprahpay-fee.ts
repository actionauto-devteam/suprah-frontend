/**
 * Suprah's fee on a dealership's card payments (2026-12-11): a percentage
 * plus an optional fixed amount per payment, for example 2.9% + $0.30. Set by
 * super admins in Admin, SuprahPay; the server checks it again and works out
 * each payout with the same rule as feeOnPayment below.
 */

/** The largest fixed fee per payment, in dollars (the server's limit too). */
export const FEE_FIXED_MAX = 100;

const cents = (n: number) => Math.round(n * 100) / 100;
const hasAtMostTwoDecimals = (n: number) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6;
const dollars = (n: number) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** A fixed fee as a number, or 0 when it's missing or out of range (an older server sends none). */
export function fixedFeeOf(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= FEE_FIXED_MAX ? value : 0;
}

/** "2.9% + $0.30", "2.9%", "$0.30", or "0%" when there's no fee. */
export function describeSuprahFee(percent: number, fixed?: number | null): string {
  const rate = Number.isFinite(percent) && percent > 0 ? percent : 0;
  const amount = fixedFeeOf(fixed);
  if (amount > 0 && rate > 0) return `${rate}% + ${dollars(amount)}`;
  if (amount > 0) return dollars(amount);
  return `${rate}%`;
}

/**
 * Suprah's fee on one payment and what the dealership gets: the percentage
 * plus the fixed amount, never more than the payment, so a payment refunded
 * in full has no fee.
 */
export function feeOnPayment(amount: number, percent: number, fixed?: number | null): { fee: number; share: number } {
  const kept = Number.isFinite(amount) && amount > 0 ? cents(amount) : 0;
  const rate = Math.min(100, Math.max(0, Number.isFinite(percent) ? percent : 0));
  const fee = cents(Math.min(kept, cents((kept * rate) / 100) + fixedFeeOf(fixed)));
  return { fee, share: cents(kept - fee) };
}

/**
 * What a super admin typed in the fixed fee box: dollars and cents from $0 to
 * $100 ("0.30", "$0.30" or "" for none), or null when it isn't one.
 */
export function fixedFeeInput(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return 0;
  const raw = trimmed.replace(/^\$\s*/, "");
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(raw)) return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > FEE_FIXED_MAX || !hasAtMostTwoDecimals(value)) return null;
  return value;
}
