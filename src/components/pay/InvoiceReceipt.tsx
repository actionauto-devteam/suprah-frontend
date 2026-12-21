"use client";

import * as React from "react";
import { Printer } from "lucide-react";
import { cn } from "@/lib/utils";
import { invoiceMoney, isDiscountLine, savedLineDetail, type SavedInvoiceLine } from "@/lib/invoice-lines";
import {
  receiptPaidAt,
  receiptPaidWith,
  receiptTitle,
  receiptTotals,
  type PaidAmounts,
  type ReceiptCard,
} from "@/lib/pay-receipt";

/** The items on an invoice, the same before and after paying. */
export function InvoiceItems({ lines }: { lines: SavedInvoiceLine[] }) {
  if (lines.length === 0) return null;
  const discount = "text-green-700 dark:text-green-500 print:text-green-800!";
  return (
    <ul className="divide-y rounded-xl border" aria-label="What's on this invoice">
      {lines.map((line, index) => (
        <li key={index} className="flex justify-between gap-3 px-3 py-2.5 text-sm print:break-inside-avoid">
          <div className="min-w-0">
            <p className={cn("[overflow-wrap:anywhere]", isDiscountLine(line) && discount)}>{line.label}</p>
            <p className="text-xs text-muted-foreground">{savedLineDetail(line)}</p>
          </div>
          <span className={cn("shrink-0 tabular-nums", isDiscountLine(line) && discount)}>
            {invoiceMoney(line.lineTotal)}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * A paid invoice's receipt (2026-12-15), with a link to print it. No customer
 * name: anyone with the link can open it. `children` shows between the two.
 */
export function InvoiceReceipt({
  dealer,
  invoiceNumber,
  description,
  lineItems,
  paidAt,
  card,
  children,
  ...amounts
}: {
  dealer: string;
  invoiceNumber?: string;
  description?: string;
  lineItems?: SavedInvoiceLine[];
  paidAt?: string;
  card?: ReceiptCard;
  children?: React.ReactNode;
} & PaidAmounts) {
  const lines = lineItems ?? [];
  const facts = [
    { label: "Invoice", value: invoiceNumber ?? "" },
    { label: "Paid on", value: receiptPaidAt(paidAt) },
    { label: "Paid with", value: receiptPaidWith(card) },
  ].filter((fact) => fact.value);
  const totals = receiptTotals(amounts);

  // A printed copy, or one saved from the print window, takes the page's title as its name.
  const title = receiptTitle(invoiceNumber);
  React.useEffect(() => {
    let before: string | null = null;
    const onPrint = () => {
      before ??= document.title;
      document.title = title;
    };
    const afterPrint = () => {
      if (before !== null) document.title = before;
      before = null;
    };
    window.addEventListener("beforeprint", onPrint);
    window.addEventListener("afterprint", afterPrint);
    return () => {
      window.removeEventListener("beforeprint", onPrint);
      window.removeEventListener("afterprint", afterPrint);
      afterPrint();
    };
  }, [title]);

  return (
    <div className="space-y-4">
      {/* The app prints sideways for the calendar; a receipt prints upright. */}
      <style>{"@page { size: portrait; margin: 0.6in; }"}</style>
      <article aria-labelledby="receipt-title" className="space-y-4 rounded-xl border bg-muted/30 p-4 print:border-0 print:bg-transparent print:p-0">
        <div>
          <h2 id="receipt-title" className="text-base font-bold tracking-tight print:text-2xl">Receipt</h2>
          <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{dealer}</p>
        </div>

        {facts.length > 0 && (
          <dl className="space-y-1.5 text-sm">
            {facts.map((fact) => (
              <div key={fact.label} className="flex justify-between gap-3">
                <dt className="shrink-0 text-muted-foreground">{fact.label}</dt>
                <dd className="min-w-0 text-right [overflow-wrap:anywhere]">{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {description && (
          <div>
            <p className="text-xs font-semibold text-muted-foreground">What it&apos;s for</p>
            <p className="whitespace-pre-line text-sm [overflow-wrap:anywhere]">{description}</p>
          </div>
        )}

        <InvoiceItems lines={lines} />

        <dl className="space-y-1.5 text-sm print:break-inside-avoid">
          {totals.map((total) => (
            <div
              key={total.label}
              className={cn("flex justify-between gap-3", total.strong ? "border-t pt-2 font-semibold" : "text-muted-foreground")}
            >
              <dt>{total.label}</dt>
              <dd className="tabular-nums">{invoiceMoney(total.amount)}</dd>
            </div>
          ))}
        </dl>
      </article>

      {children}

      <div className="text-center print:hidden">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
        >
          <Printer className="h-4 w-4" aria-hidden="true" />
          Print receipt
        </button>
      </div>
    </div>
  );
}
