"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Handshake, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { dealDeskApi } from "@/lib/deal-desk/api";
import { DealDeskError } from "@/lib/deal-desk/http";
import { parseVehicleUnavailable } from "@/lib/deal-desk/vehicleSold";
import { missingFromError, missingLine } from "@/lib/deal-desk/completeness";
import { dealIdFromStartError, shouldSubmitStartedDeal, startedDealHref } from "@/lib/deal-desk/salespersonClaim";
import {
  salespersonIdFromLead,
  startFromLeadBody,
  type LeadRepFields,
} from "@/lib/deal-desk/leadSalesperson";
import { apiClient } from "@/lib/api-client";

/**
 * One click creates the deal from this lead and sends it to the desk.
 *
 * POST {API}/api/crm/deal-desk/deals/from-lead/<leadId> — same base URL and
 * prefix as every other Deal Desk call, with the lead's id. A 404 with no
 * server message means that route is not on the API yet.
 *
 * The salesperson is the lead's assignedTo / salesRep / onlineRep. The
 * signed-in user is never sent as a default.
 */
export function StartDealButton({
  leadId,
  assignedTo,
  salesRep,
  onlineRep,
}: { leadId: string } & LeadRepFields) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);

  const start = async () => {
    if (busy) return;
    const id = leadId.trim();
    if (!id || id === "undefined" || id === "[object Object]") {
      toast.error("This lead doesn't have an id, so a deal can't be started.");
      return;
    }
    setBusy(true);
    try {
      let salespersonId = salespersonIdFromLead({ assignedTo, salesRep, onlineRep });
      if (!salespersonId) {
        try {
          const response = await apiClient.get(`/api/leads/${id}`);
          const fresh = response.data?.data ?? response.data;
          salespersonId = salespersonIdFromLead(fresh);
        } catch {
          salespersonId = "";
        }
      }
      const started = await dealDeskApi.startFromLead(id, startFromLeadBody(salespersonId));
      let deal = started.deal;
      const href = startedDealHref(deal);
      if (!href) {
        toast.error("The desk didn't return a deal to open.");
        setBusy(false);
        return;
      }
      if (shouldSubmitStartedDeal(deal)) {
        try {
          deal = (await dealDeskApi.submit(deal.id)).deal;
        } catch (submitError) {
          const missing = missingFromError(submitError);
          const message = missing?.length
            ? missingLine(missing)
            : submitError instanceof Error && submitError.message ? submitError.message : "Couldn't submit the deal.";
          toast.error(message);
          router.push(started.permissions?.edit ? `/crm/deal-desk/new?edit=${deal.id}` : href);
          return;
        }
        toast.success(`Deal #${deal.dealNumber} is on the desk`);
      } else if (started.reused) {
        toast.info(`Deal #${deal.dealNumber} is already on the desk`);
      } else {
        toast.success(`Deal #${deal.dealNumber} is on the desk`);
      }
      router.push(startedDealHref(deal) || href);
    } catch (error) {
      const existingId = error instanceof DealDeskError ? dealIdFromStartError(error) : null;
      if (existingId) {
        toast.info("Opening the deal already on the desk for this lead");
        router.push(`/crm/deal-desk/${existingId}`);
        return;
      }
      const missingRoute = error instanceof DealDeskError && error.status === 404 && /^request failed \(404\)$/i.test(error.message);
      const sold = parseVehicleUnavailable(error);
      const alt = sold?.alternatives[0];
      toast.error(
        missingRoute
          ? "Start Deal isn't on the server yet, so this lead couldn't be sent to the desk."
          : sold
            ? `${sold.message}${alt ? ` Try ${[alt.year, alt.make, alt.model].filter(Boolean).join(" ")}${alt.stockNumber ? ` (${alt.stockNumber})` : ""}.` : ""}`
            : error instanceof Error && error.message
              ? error.message
              : "Couldn't start the deal. Try again.",
      );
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
