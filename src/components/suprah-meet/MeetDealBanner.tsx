"use client";

import * as React from "react";
import { BadgeDollarSign, Car, Mail, UserRound } from "lucide-react";
import { isTeamDeal, type PublicDealContext, type TeamDealContext } from "@/lib/deal-meeting-context";

function money(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

/** Deal reference inside the meeting. Team members see the full snapshot; customers see the safe subset. */
export function MeetDealBanner({ context }: { context: TeamDealContext | PublicDealContext | null }) {
  if (!context) return null;
  const team = isTeamDeal(context);
  const vehicle = [context.vehicleLabel, team && context.stockNumber ? `Stock ${context.stockNumber}` : null].filter(Boolean).join(" · ");
  const people = team
    ? [context.salespersonName ? `Sales ${context.salespersonName}` : null, context.financeManagerName ? `Finance ${context.financeManagerName}` : null].filter(Boolean).join(" · ")
    : "";
  return (
    <div className="relative z-10 flex items-center gap-2 overflow-x-auto border-b border-emerald-400/20 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-50 md:px-4">
      <span className="shrink-0 rounded-full border border-emerald-300/40 bg-[#071410]/70 px-2 py-0.5 font-semibold tracking-wide text-emerald-200">
        Deal #{context.dealNumber ?? "—"}
      </span>
      {context.customerName && (
        <span className="inline-flex shrink-0 items-center gap-1">
          <UserRound className="size-3.5 text-emerald-300" /> {context.customerName}
        </span>
      )}
      {team && context.customerEmail && (
        <span className="inline-flex shrink-0 items-center gap-1 text-emerald-100/80">
          <Mail className="size-3.5 text-emerald-300" /> {context.customerEmail}
        </span>
      )}
      {vehicle && (
        <span className="inline-flex shrink-0 items-center gap-1 text-emerald-100/80">
          <Car className="size-3.5 text-emerald-300" /> {vehicle}
        </span>
      )}
      {context.purchaseType && (
        <span className="shrink-0 capitalize text-emerald-100/75">{context.purchaseType}</span>
      )}
      {team && context.amountFinanced != null && (
        <span className="inline-flex shrink-0 items-center gap-1 text-emerald-100/80">
          <BadgeDollarSign className="size-3.5 text-emerald-300" /> {money(context.amountFinanced)} financed
        </span>
      )}
      {team && context.stageLabel && <span className="shrink-0 text-emerald-200/70">{context.stageLabel}</span>}
      {people && <span className="shrink-0 text-emerald-200/60">{people}</span>}
    </div>
  );
}
