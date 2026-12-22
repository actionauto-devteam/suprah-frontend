"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "@/lib/readable-toast";
import { userErrorMessage } from "@/lib/user-error";
import { fetchVehicleLeads } from "@/lib/inventory-leads";
import type { VehicleLead } from "@/lib/inventory-lead-match";
import { vehicleTitle } from "@/lib/inventory-workbench";
import { startDealForVehicle } from "@/components/inventory/InventoryWorkDialogs";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Vehicle } from "@/types/inventory";

export function InventoryStartDealDialog({
  vehicle,
  open,
  onOpenChange,
  getToken,
  previewLeads,
}: {
  vehicle: Vehicle | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  getToken: () => Promise<string | null>;
  previewLeads?: VehicleLead[];
}) {
  const router = useRouter();
  const [leads, setLeads] = React.useState<VehicleLead[]>(previewLeads ?? []);
  const [loading, setLoading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!open || !vehicle) return;
    if (previewLeads) {
      setLeads(previewLeads);
      return;
    }
    setLoading(true);
    void getToken()
      .then(async (token) => {
        if (!token) return;
        const result = await fetchVehicleLeads(vehicle, token);
        setLeads(result.leads);
      })
      .catch(() => setLeads([]))
      .finally(() => setLoading(false));
  }, [getToken, open, previewLeads, vehicle]);

  const start = async (leadId?: string) => {
    if (!vehicle) return;
    setBusy(true);
    try {
      if (previewLeads) {
        toast.success(leadId ? "Deal started from the lead." : "Walk-in deal drafted.");
        onOpenChange(false);
        return;
      }
      const lead = leadId ? leads.find((row) => row.id === leadId) : undefined;
      const dealId = await startDealForVehicle(vehicle, leadId, lead);
      onOpenChange(false);
      router.push(`/crm/deal-desk/${dealId}`);
    } catch (error) {
      toast.error(userErrorMessage(error, "start a deal"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Start deal</DialogTitle>
          <DialogDescription>
            {vehicle ? vehicleTitle(vehicle) : "Vehicle"} · start from a lead on this car, or open a walk-in draft with the stock already filled in.
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Checking leads…
          </div>
        ) : (
          <div className="space-y-2">
            {leads.map((lead) => (
              <button
                key={lead.id}
                type="button"
                disabled={busy}
                onClick={() => void start(lead.id)}
                className="flex w-full items-center justify-between rounded-xl border border-border px-3 py-2 text-left text-sm hover:bg-muted"
              >
                <span>{lead.firstName} {lead.lastName}</span>
                <span className="text-xs text-muted-foreground">{lead.status}</span>
              </button>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => void start()} disabled={busy}>{busy ? "Starting…" : "Walk-in deal"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
