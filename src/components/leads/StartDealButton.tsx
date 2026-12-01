"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Handshake, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { dealDeskApi } from "@/lib/deal-desk/api";

export function StartDealButton({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);

  const start = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { deal, reused, permissions } = await dealDeskApi.startFromLead(leadId);
      if (reused) toast.info(`Deal #${deal.dealNumber} is already open for this customer`);
      router.push(deal.stage === "draft" && permissions?.edit ? `/crm/deal-desk/new?edit=${deal.id}` : `/crm/deal-desk/${deal.id}`);
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : "Couldn't start the deal. Try again.");
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={start}
      disabled={busy}
      aria-busy={busy}
      className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-70 max-lg:h-11"
      data-testid="start-deal-button"
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Handshake className="h-3.5 w-3.5" />}
      {busy ? "Opening Deal Desk…" : "Start Deal"}
    </button>
  );
}
