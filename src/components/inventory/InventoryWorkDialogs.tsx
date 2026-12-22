"use client";

import * as React from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { toast } from "@/lib/readable-toast";
import { apiClient } from "@/lib/api-client";
import { userErrorMessage } from "@/lib/user-error";
import { transfersApi, type TransferBoard } from "@/lib/deal-desk/transfers";
import { dealDeskApi } from "@/lib/deal-desk/api";
import { salespersonIdFromLead, startFromLeadBody, type LeadRepFields } from "@/lib/deal-desk/leadSalesperson";
import { fetchVehicleLeads } from "@/lib/inventory-leads";
import type { VehicleLead } from "@/lib/inventory-lead-match";
import {
  formatLeadAge,
  publicVehicleUrl,
  shareMessage,
  transferRef,
  vehicleTitle,
} from "@/lib/inventory-workbench";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Vehicle } from "@/types/inventory";

function newClientRequestId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `inv-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function InventoryTransferDialog({
  vehicle,
  open,
  onOpenChange,
  previewBoard,
}: {
  vehicle: Vehicle | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  previewBoard?: TransferBoard | null;
}) {
  const [board, setBoard] = React.useState<TransferBoard | null>(previewBoard ?? null);
  const [loading, setLoading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [keys, setKeys] = React.useState("");
  const [lot, setLot] = React.useState("");
  const [location, setLocation] = React.useState("");
  const [notes, setNotes] = React.useState("");

  React.useEffect(() => {
    if (!open || !vehicle) return;
    setKeys("");
    setLot(vehicle.location?.split(",")[0]?.trim() || "");
    setNotes("");
    if (previewBoard) {
      setBoard(previewBoard);
      setLocation(previewBoard.locations[0]?.key || "");
      return;
    }
    setLoading(true);
    transfersApi
      .board()
      .then((next) => {
        setBoard(next);
        setLocation(next.locations[0]?.key || "");
      })
      .catch((error) => toast.error(userErrorMessage(error, "load the transfer line")))
      .finally(() => setLoading(false));
  }, [open, previewBoard, vehicle]);

  const submit = async () => {
    if (!vehicle || !board) return;
    const { ref, refType } = transferRef(vehicle);
    if (ref.length < 3 || keys.trim().length < 2 || !location) return;
    setBusy(true);
    try {
      if (!previewBoard) {
        await transfersApi.request({
          vehicleRef: ref,
          refType,
          vehicleLabel: vehicleTitle(vehicle),
          keySource: keys.trim(),
          vehicleLot: lot.trim() || undefined,
          locationKey: location,
          notes: notes.trim() || undefined,
        });
      }
      toast.success(`${ref} is in line for a lot tech.`);
      onOpenChange(false);
    } catch (error) {
      toast.error(userErrorMessage(error, "request this transfer"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Request transfer</DialogTitle>
          <DialogDescription>
            {vehicle ? `${vehicleTitle(vehicle)} · ${transferRef(vehicle).ref}` : "Pick a car"} goes on the lot line. Same request as Vehicle Transfers.
          </DialogDescription>
        </DialogHeader>
        {loading || !board ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading stores and key locations…
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <p className="mb-1.5 text-xs font-semibold">Where is the car now?</p>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {(board.settings.vehicleLots || []).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setLot(item)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${lot === item ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <Input value={lot} onChange={(event) => setLot(event.target.value)} placeholder="Lot or row" />
            </div>
            <div>
              <p className="mb-1.5 text-xs font-semibold">Where are the keys?</p>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {(board.settings.keySources || []).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setKeys(item)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${keys === item ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <Input value={keys} onChange={(event) => setKeys(event.target.value)} placeholder="Key box, desk, person…" />
            </div>
            <div>
              <p className="mb-1.5 text-xs font-semibold">Bring it to</p>
              <div className="grid grid-cols-2 gap-2">
                {board.locations.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setLocation(item.key)}
                    className={`rounded-xl border px-3 py-2 text-left text-sm font-semibold ${location === item.key ? "border-primary bg-primary/10" : "border-border"}`}
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            </div>
            <Input value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Note for the lot tech (optional)" />
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => void submit()} disabled={busy || keys.trim().length < 2 || !location}>
            {busy ? "Sending…" : "Put in line"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function InventoryHoldDialog({
  vehicle,
  open,
  onOpenChange,
  getToken,
  preview,
}: {
  vehicle: Vehicle | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  getToken: () => Promise<string | null>;
  preview?: boolean;
}) {
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) setName("");
  }, [open]);

  const submit = async () => {
    if (!vehicle || !name.trim()) return;
    setBusy(true);
    try {
      if (!preview) {
        const token = await getToken();
        await apiClient.reserveVehicle(vehicle.id, name.trim(), {
          headers: { Authorization: `Bearer ${token}` },
        });
      }
      toast.success(`${vehicleTitle(vehicle)} is held for ${name.trim()} for 24 hours.`);
      onOpenChange(false);
    } catch (error) {
      toast.error(userErrorMessage(error, "hold this car"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hold this car</DialogTitle>
          <DialogDescription>
            Uses the existing reserve action. The car stays Ready for Sale and a 24-hour hold note is added. Only Ready for Sale cars can be held.
          </DialogDescription>
        </DialogHeader>
        <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Customer name" />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => void submit()} disabled={busy || !name.trim()}>{busy ? "Holding…" : "Hold 24 hours"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function InventoryShareDialog({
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
  const [leads, setLeads] = React.useState<VehicleLead[]>(previewLeads ?? []);
  const [phone, setPhone] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const origin = typeof window !== "undefined" ? window.location.origin : "https://www.suprah-app.com";

  React.useEffect(() => {
    if (!open || !vehicle) return;
    setPhone("");
    if (previewLeads) {
      setLeads(previewLeads);
      return;
    }
    void getToken().then(async (token) => {
      if (!token) return;
      try {
        const result = await fetchVehicleLeads(vehicle, token);
        setLeads(result.leads);
      } catch {
        setLeads([]);
      }
    });
  }, [getToken, open, previewLeads, vehicle]);

  const copyLink = async () => {
    if (!vehicle) return;
    await navigator.clipboard.writeText(publicVehicleUrl(vehicle.id, origin));
    toast.success("Customer link copied.");
  };

  const sendText = async (toPhone: string, lead?: VehicleLead) => {
    if (!vehicle || !toPhone.trim()) return;
    setBusy(true);
    try {
      if (!previewLeads) {
        const token = await getToken();
        await apiClient.post(
          "/api/crm/communications/messages",
          {
            toPhone: toPhone.trim(),
            body: shareMessage(vehicle, origin),
            leadId: lead?.id,
            customerName: lead ? `${lead.firstName} ${lead.lastName}`.trim() : undefined,
            clientRequestId: newClientRequestId(),
          },
          { headers: { Authorization: `Bearer ${token}` } },
        );
      }
      toast.success("Car sent to the customer.");
      onOpenChange(false);
    } catch (error) {
      toast.error(userErrorMessage(error, "text this car"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Share with customer</DialogTitle>
          <DialogDescription>
            Copy the public car page, or text it through CRM communications. There is no separate inventory share endpoint.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Button variant="outline" className="w-full" onClick={() => void copyLink()}>Copy customer link</Button>
          {leads.filter((lead) => lead.phone).length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold">Text a lead on this car</p>
              {leads.filter((lead) => lead.phone).map((lead) => (
                <button
                  key={lead.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void sendText(lead.phone || "", lead)}
                  className="flex w-full items-center justify-between rounded-xl border border-border px-3 py-2 text-left text-sm hover:bg-muted"
                >
                  <span>{lead.firstName} {lead.lastName}</span>
                  <span className="text-xs text-muted-foreground">{lead.phone}</span>
                </button>
              ))}
            </div>
          ) : null}
          <div className="flex gap-2">
            <Input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Or type a phone number" />
            <Button onClick={() => void sendText(phone)} disabled={busy || phone.trim().length < 10}>Text</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function InventoryLeadsSheet({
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
  const [leads, setLeads] = React.useState<VehicleLead[]>(previewLeads ?? []);
  const [source, setSource] = React.useState<"contract" | "search">("contract");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open || !vehicle) return;
    if (previewLeads) {
      setLeads(previewLeads);
      setSource("contract");
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    void getToken()
      .then(async (token) => {
        if (!token) throw new Error("Sign in to see leads.");
        const result = await fetchVehicleLeads(vehicle, token);
        setLeads(result.leads);
        setSource(result.source);
      })
      .catch((err) => setError(userErrorMessage(err, "load leads for this car")))
      .finally(() => setLoading(false));
  }, [getToken, open, previewLeads, vehicle]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Leads on this car</DialogTitle>
          <DialogDescription>
            {vehicle ? vehicleTitle(vehicle) : "Vehicle"} · matched by inventory link, VIN, or stock.
            {source === "search" ? " Using CRM search until the dedicated leads-by-vehicle endpoint is deployed." : ""}
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading leads…
          </div>
        ) : error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : leads.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">No CRM leads are linked to this car yet.</p>
        ) : (
          <ul className="space-y-2">
            {leads.map((lead) => (
              <li key={lead.id}>
                <Link
                  href={`/crm/leads?leadId=${encodeURIComponent(lead.id)}`}
                  className="block rounded-xl border border-border bg-card px-3 py-2 hover:bg-muted"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold">{lead.firstName} {lead.lastName}</p>
                    <span className="text-[11px] font-semibold text-muted-foreground">{lead.status}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {lead.source} · {lead.salesperson} · last contact {formatLeadAge(lead.lastContactAt) || "—"}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

export async function startDealForVehicle(vehicle: Vehicle, leadId?: string, lead?: LeadRepFields | null) {
  if (leadId) {
    const result = await dealDeskApi.startFromLead(leadId, startFromLeadBody(salespersonIdFromLead(lead)));
    if (!result.deal?.id) throw new Error("The desk didn't return a deal to open.");
    return result.deal.id;
  }
  const created = await dealDeskApi.createDeal({
    vehicle: {
      vin: vehicle.vin,
      stockNumber: vehicle.stockNumber,
      year: vehicle.year,
      make: vehicle.make,
      model: vehicle.model,
      trim: vehicle.trim,
      color: vehicle.exteriorColor || vehicle.color,
      mileage: vehicle.mileage,
      price: vehicle.price,
    },
  });
  return created.deal.id;
}
