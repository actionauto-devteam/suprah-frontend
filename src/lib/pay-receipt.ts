/**
 * The receipt on the SuprahPay pay page (2026-12-15): the same words and
 * amounts on screen and on paper. It never carries the customer's name, email
 * or phone.
 */

/** The card, as the receipt may show it: its kind and last 4 digits. */
export interface ReceiptCard {
  brand: string;
  last4: string;
}

/** What a paid invoice's link brings back, as far as its amounts go. */
export interface PaidAmounts {
  amount?: number;
  subtotal?: number;
  taxRate?: number;
  taxAmount?: number;
  refundedAmount?: number;
}

export interface ReceiptTotal {
  label: string;
  amount: number;
  strong?: boolean;
}

const STORE_TIME_ZONE = "America/Denver";
const cents = (value: number) => Math.round(value * 100) / 100;

/** "December 15, 2026 at 8:04 AM MST" (Utah time), or "" without a real date. */
export function receiptPaidAt(iso?: string): string {
  const when = iso ? new Date(iso) : null;
  if (!when || !Number.isFinite(when.getTime())) return "";
  const day = when.toLocaleDateString("en-US", { timeZone: STORE_TIME_ZONE, month: "long", day: "numeric", year: "numeric" });
  const time = when.toLocaleTimeString("en-US", { timeZone: STORE_TIME_ZONE, hour: "numeric", minute: "2-digit", timeZoneName: "short" });
  return `${day} at ${time}`;
}

/** "Visa ending in 4242", or "" when Stripe didn't say. */
export function receiptPaidWith(card?: ReceiptCard): string {
  return card?.last4 ? `${card.brand || "Card"} ending in ${card.last4}` : "";
}

/** Subtotal and tax when there is tax, the total paid, and anything refunded since. */
export function receiptTotals({ amount, subtotal, taxRate, taxAmount, refundedAmount }: PaidAmounts): ReceiptTotal[] {
  const paid = amount ?? 0;
  const tax = taxAmount && taxAmount > 0 ? taxAmount : 0;
  const refunded = refundedAmount && refundedAmount > 0 ? refundedAmount : 0;
  return [
    ...(tax > 0
      ? [
          { label: "Subtotal", amount: subtotal ?? cents(paid - tax) },
          { label: `Tax${taxRate ? ` (${taxRate}%)` : ""}`, amount: tax },
        ]
      : []),
    { label: "Total paid", amount: paid, strong: true },
    ...(refunded > 0
      ? [
          { label: "Refunded", amount: -refunded },
          { label: "Total after refund", amount: cents(paid - refunded), strong: true },
        ]
      : []),
  ];
}

/** "Receipt INV-202612-0007": the page's title while it shows, so a printed copy is named too. */
export const receiptTitle = (invoiceNumber?: string) => (invoiceNumber ? `Receipt ${invoiceNumber}` : "Receipt");

const EMAIL_PATTERN = /^[^\s@<>"'(),;:\\]+@[^\s@<>"'(),;:\\]+\.[^\s@<>"'(),;:\\]+$/;

/** What's wrong with the email typed for a receipt, or null. The server checks it again. */
export function receiptEmailProblem(typed: string): string | null {
  const email = typed.trim();
  if (!email) return "Enter your email address.";
  return email.length <= 254 && EMAIL_PATTERN.test(email) ? null : "Enter your full email address, for example name@example.com.";
}
