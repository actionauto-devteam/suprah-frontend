export type PaymentLineItemKind =
  | "product"
  | "fee"
  | "charge"
  | "discount";

export interface PaymentLineItem {
  label: string;
  kind: PaymentLineItemKind;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export type PaymentStatus =
  | "pending"
  | "processing"
  | "succeeded"
  | "failed"
  | "refunded"
  | "cancelled";

export type PaymentSource =
  | "manual"
  | "aftermarket";

export interface Payment {
  _id: string;
  organizationId: string;
  orgId?: string;
  customerId: string;

  customerName: string;
  /** Missing when the invoice was sent to only a phone number (2026-12-16). */
  customerEmail?: string;
  customerPhone?: string;

  amount: number;
  subtotal?: number;
  taxRate?: number;
  taxAmount?: number;
  lineItems?: PaymentLineItem[];

  currency: string;
  description: string;
  status: PaymentStatus;

  source?: PaymentSource;
  aftermarketProductId?: string;
  inquiryId?: string;

  stripePaymentIntentId?: string;
  stripeCheckoutSessionId?: string;
  stripeCustomerId?: string;
  stripeChargeId?: string;
  paymentMethod?: string;
  receiptUrl?: string;

  quoteId?: string;
  shipmentId?: string;
  loadId?: string;
  invoiceNumber?: string;

  failureReason?: string;
  /** For the dealership's team only. */
  notes?: string;
  /** Shown to the customer on their invoice. */
  customerNote?: string;
  /** What the payment is for (2026-11-21): shipping, car_deposit, aftermarket, service, down_payment or other. */
  purpose?: string;
  paidAt?: string;
  dueDate?: string;

  /** When the invoice was last emailed/texted with its private link to pay (2026-12-09). */
  payLinkSentAt?: string;
  /** When that link stops working (30 days after it was sent). */
  payLinkExpiresAt?: string;
  /** Where the customer asked for their receipt on the pay page, after paying (2026-12-16). */
  receiptEmail?: string;

  /** Total refunded so far. A partly refunded payment stays "succeeded". */
  refundedAmount?: number;
  refundedAt?: string;

  /** A card dispute (chargeback): counts in revenue until the bank decides. */
  disputeStatus?: "open" | "won" | "lost";
  disputedAmount?: number;
  disputeReason?: string;
  disputedAt?: string;
  disputeClosedAt?: string;

  createdBy?:
    | string
    | {
        _id: string;
        name: string;
        email: string;
      };

  createdAt: string;
  updatedAt: string;
}

export interface PaymentStats {
  byStatus: Record<string, { count: number; totalAmount: number }>;
  totalCount: number;
  totalRevenue: number;
  pendingAmount: number;
  /** Money kept from paid payments in each of the last 6 months (UTC), oldest first. */
  monthlyRevenue?: Array<{ year: number; month: number; revenue: number }>;
}

export interface CreatePaymentData {
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  amount: number;
  currency?: string;
  description: string;
  quoteId?: string;
  shipmentId?: string;
  dueDate?: string;
  notes?: string;
}
