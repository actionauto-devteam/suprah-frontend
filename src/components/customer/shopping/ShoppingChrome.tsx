"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { assumptionsCopy, estimateDisclaimer, type ShoppingAssumptions, type ShoppingStatus } from "@/lib/payment-difference-shopping";
import { cn } from "@/lib/utils";

export function ShoppingEstimateBanner({
  assumptions,
  loanNote,
}: {
  assumptions: ShoppingAssumptions | null;
  loanNote?: string | null;
}) {
  const lines = assumptionsCopy(assumptions);
  return (
    <div className="rounded-2xl border border-amber-500/25 bg-amber-500/8 px-3.5 py-3 text-left">
      <p className="text-xs font-semibold leading-relaxed text-foreground">{estimateDisclaimer()}</p>
      {lines.length > 0 && (
        <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
          Assumptions: {lines.join(" · ")}
        </p>
      )}
      {loanNote && <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{loanNote}</p>}
    </div>
  );
}

export function RegularShopEscape({
  onContinue,
  label = "Browse the regular Shop",
}: {
  onContinue: () => void;
  label?: string;
}) {
  return (
    <Button type="button" variant="ghost" className="h-10 w-full rounded-xl text-sm font-semibold" onClick={onContinue}>
      {label}
    </Button>
  );
}

export function ShoppingStepCard({
  eyebrow,
  title,
  description,
  children,
  className,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mx-auto w-full max-w-lg space-y-4", className)}>
      <div className="relative overflow-hidden rounded-2xl border border-border/40 bg-card px-4 py-4 sm:px-5">
        <div className="absolute top-0 left-0 right-0 h-0.5 bg-linear-to-r from-primary via-emerald-400 to-primary/0" />
        <p className="text-[11px] font-black uppercase tracking-[0.22em] text-primary/80">{eyebrow}</p>
        <h1 className="mt-1.5 text-2xl font-black tracking-tight text-foreground">{title}</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}

export function loanAssumptionNote(status: ShoppingStatus): string | null {
  if (!status.loan) return null;
  if (status.loan.paidOff) return "Estimates treat this trade as paid off, with no current monthly payment.";
  if (status.loan.payoffEstimated) {
    return "The remaining payoff used here is an estimate, not a lender quote.";
  }
  if (status.loan.paymentEstimated) {
    return "The current monthly payment used here is an estimate from dealership records.";
  }
  return null;
}
