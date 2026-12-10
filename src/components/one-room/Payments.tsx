"use client";

import * as React from "react";
import Link from "next/link";
import { CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { invoiceMoney, isDiscountLine, savedLineDetail } from "@/lib/invoice-lines";
import { paymentState, subjectText, useRoomPayment, type RoomPayment, type RoomPaymentDetails, type RoomSubject } from "@/lib/one-room";
import { formatCurrency } from "@/lib/suprahpay-money";
import { fmtDateMDT } from "@/lib/timezone";
import { userErrorMessage } from "@/lib/user-error";
import { cn } from "@/lib/utils";
import { Problem } from "./Problem";

/**
 * SuprahPay payments in One Room (2026-12-08), for people with Finance access.
 * They're only looked at here: sending, cancelling and refunding stay in SuprahPay.
 */

/** Opens a payment from the side panel, an update or a message. */
export const OpenPayment = React.createContext<((paymentId: string) => void) | null>(null);

const TONES = {
  paid: "border-emerald-600/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
  waiting: "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  problem: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
  closed: "border-border bg-muted text-muted-foreground",
};

export function PaymentState({ payment }: { payment: Pick<RoomPayment, "status" | "refundedAmount" | "disputeStatus"> }) {
  const state = paymentState(payment);
  return <span className={cn("inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-semibold", TONES[state.tone])}>{state.label}</span>;
}

/** One of the customer's payments in the side panel. */
export function PaymentButton({ payment }: { payment: RoomPayment }) {
  const open = React.useContext(OpenPayment);
  return (
    <button type="button" onClick={() => open?.(payment.id)} className="block w-full rounded-lg border border-border bg-card p-3 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
      <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="font-semibold">{formatCurrency(payment.amount)}</span>
        <PaymentState payment={payment} />
      </span>
      <span className="mt-0.5 block text-sm text-muted-foreground [overflow-wrap:anywhere]">{[payment.purpose, payment.number].filter(Boolean).join(" · ")}</span>
      <span className="block text-sm text-muted-foreground">{payment.paidAt ? `Paid ${fmtDateMDT(payment.paidAt)}` : `Created ${fmtDateMDT(payment.createdAt)}`}</span>
    </button>
  );
}

/** A payment named in an update or a message. It opens when the person can see payments. */
export function PaymentLink({ subject, className, children }: { subject: RoomSubject; className?: string; children?: React.ReactNode }) {
  const open = React.useContext(OpenPayment);
  const content = children ?? subjectText(subject);
  if (!open) return <span className={className}>{content}</span>;
  return (
    <button type="button" onClick={() => open(subject.id)} className={cn("text-left underline underline-offset-2", className)}>
      {content}
    </button>
  );
}

/** The payment, to look at only. */
export function PaymentDialog({ roomId, paymentId, onClose }: { roomId: string; paymentId: string | null; onClose: () => void }) {
  const query = useRoomPayment(roomId, paymentId);
  const payment = query.data;
  return (
    <Dialog open={Boolean(paymentId)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="gap-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 text-lg">
            <CreditCard className="size-5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden />
            <span className="[overflow-wrap:anywhere]">{payment?.number ? `Invoice ${payment.number}` : "Payment"}</span>
            {payment && <PaymentState payment={payment} />}
          </DialogTitle>
          <DialogDescription className="text-[15px]">To look at only. Sending, cancelling and refunding are done in SuprahPay.</DialogDescription>
        </DialogHeader>
        {payment ? (
          <Details payment={payment} />
        ) : query.isError ? (
          <Problem message={userErrorMessage(query.error, "open this payment")} onRetry={() => void query.refetch()} />
        ) : (
          <div role="status" aria-label="Loading" className="space-y-3">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-5 w-1/2" />
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" className="h-11 md:h-9" onClick={onClose}>
            Close
          </Button>
          {paymentId && (
            <Button asChild className="h-11 md:h-9">
              <Link href={`/billing/payments?payment=${encodeURIComponent(paymentId)}`}>Open in SuprahPay</Link>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Details({ payment }: { payment: RoomPaymentDetails }) {
  const refunded = payment.status === "refunded" ? payment.refundedAmount || payment.amount : payment.refundedAmount;
  return (
    <div className="space-y-4 text-[15px]">
      <dl className="grid gap-1.5">
        {payment.purpose && <Fact label="For">{payment.purpose}</Fact>}
        {/* A request from Leads has one line with the same words. */}
        {payment.description && !(payment.lines.length === 1 && payment.lines[0].label === payment.description) && <Fact label="Description">{payment.description}</Fact>}
        <Fact label="Created">{fmtDateMDT(payment.createdAt)}</Fact>
        {payment.dueDate && !payment.paidAt && <Fact label="Due">{fmtDateMDT(payment.dueDate)}</Fact>}
        {payment.paidAt && <Fact label="Paid">{fmtDateMDT(payment.paidAt)}</Fact>}
      </dl>

      {payment.lines.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border" aria-label="Invoice lines">
          {payment.lines.map((line, index) => (
            <li key={index} className={cn("flex items-start justify-between gap-3 px-3 py-2", isDiscountLine(line) && "text-emerald-700 dark:text-emerald-400")}>
              <span className="min-w-0">
                <span className="block font-medium [overflow-wrap:anywhere]">{line.label}</span>
                <span className="block text-sm text-muted-foreground">{savedLineDetail(line)}</span>
              </span>
              <span className="shrink-0 tabular-nums">{invoiceMoney(line.lineTotal)}</span>
            </li>
          ))}
        </ul>
      )}

      <dl className="grid gap-1.5">
        {payment.subtotal !== null && payment.lines.length > 0 && <Amount label="Subtotal" value={payment.subtotal} />}
        {(payment.taxAmount > 0 || payment.taxRate > 0) && <Amount label={`Tax${payment.taxRate ? ` (${payment.taxRate}%)` : ""}`} value={payment.taxAmount} />}
        <Amount label="Total" value={payment.amount} strong />
        {refunded > 0 && <Amount label={`Refunded${payment.refundedAt ? ` on ${fmtDateMDT(payment.refundedAt)}` : ""}`} value={-refunded} />}
      </dl>

      {payment.dispute && (
        <p role="note" className={cn("rounded-lg border px-3 py-2", TONES[payment.dispute.status === "lost" ? "problem" : payment.dispute.status === "won" ? "paid" : "waiting"])}>
          {disputeText(payment.dispute)}
        </p>
      )}
    </div>
  );
}

function disputeText(dispute: NonNullable<RoomPaymentDetails["dispute"]>) {
  const amount = formatCurrency(dispute.amount);
  if (dispute.status === "lost") return `Dispute lost: ${amount} went back to the customer.`;
  if (dispute.status === "won") return `Dispute won: the bank decided for the dealership, so the ${amount} stays.`;
  return `The customer disputed ${amount} with their bank${dispute.at ? ` on ${fmtDateMDT(dispute.at)}` : ""}. The bank is reviewing it.`;
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-2">
      <dt className="text-muted-foreground">{label}:</dt>
      <dd className="min-w-0 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function Amount({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={cn("flex items-start justify-between gap-3", strong && "border-t border-border pt-1.5 font-semibold")}>
      <dt className={cn("min-w-0 [overflow-wrap:anywhere]", !strong && "text-muted-foreground")}>{label}</dt>
      <dd className="shrink-0 tabular-nums">{invoiceMoney(value)}</dd>
    </div>
  );
}
