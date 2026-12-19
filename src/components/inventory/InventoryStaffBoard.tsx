"use client";

import * as React from "react";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  agingTone,
  daysOnLotOf,
  formatLeadAge,
  formatMiles,
  formatMoney,
  holdFromNotes,
  leadCountOf,
  locationLabel,
  vehicleTitle,
  vinLast8,
  workStatus,
} from "@/lib/inventory-workbench";
import type { Vehicle } from "@/types/inventory";

export interface InventoryStaffActions {
  onDetails: (vehicle: Vehicle) => void;
  onLeads: (vehicle: Vehicle) => void;
  onTransfer: (vehicle: Vehicle) => void;
  onHold: (vehicle: Vehicle) => void;
  onStartDeal: (vehicle: Vehicle) => void;
  onShare: (vehicle: Vehicle) => void;
  onCreateLoad: (vehicle: Vehicle) => void;
  onStatus?: (vehicle: Vehicle) => void;
  onVideo?: (vehicle: Vehicle) => void;
  onApply?: (vehicle: Vehicle) => void;
}

const STATUS_CLASS: Record<string, string> = {
  Ready: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  "In recon": "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  Hold: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  "In transit": "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  "Sold pending": "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  Other: "bg-muted text-muted-foreground",
};

const AGE_CLASS = {
  fresh: "text-emerald-700 dark:text-emerald-300",
  watch: "text-amber-700 dark:text-amber-300",
  stale: "text-orange-700 dark:text-orange-300",
  aged: "text-rose-700 dark:text-rose-300",
};

function LeadBadge({ vehicle, metricsReady }: { vehicle: Vehicle; metricsReady: boolean }) {
  if (!metricsReady && vehicle.leadCount == null) {
    return <span className="text-[11px] text-muted-foreground">Leads…</span>;
  }
  const count = leadCountOf(vehicle);
  if (count < 1) return <span className="text-[11px] text-muted-foreground">0 leads</span>;
  const age = formatLeadAge(vehicle.newestLeadAt);
  return (
    <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
      {count} {count === 1 ? "lead" : "leads"}
      {age ? ` · ${age}` : ""}
    </span>
  );
}

function ActionButtons({
  vehicle,
  actions,
  compact,
}: {
  vehicle: Vehicle;
  actions: InventoryStaffActions;
  compact?: boolean;
}) {
  const hold = holdFromNotes(vehicle);
  return (
    <div className={cn("flex flex-wrap items-center gap-1", compact && "justify-end")}>
      <Button size="sm" variant="outline" className="h-8 px-2 text-[11px]" onClick={() => actions.onTransfer(vehicle)}>Transfer</Button>
      <Button size="sm" variant="outline" className="h-8 px-2 text-[11px]" onClick={() => actions.onHold(vehicle)} disabled={vehicle.status !== "Ready for Sale"}>
        {hold ? "Held" : "Hold"}
      </Button>
      <Button size="sm" variant="outline" className="h-8 px-2 text-[11px]" onClick={() => actions.onStartDeal(vehicle)}>Deal</Button>
      <Button size="sm" variant="outline" className="h-8 px-2 text-[11px]" onClick={() => actions.onShare(vehicle)}>Share</Button>
      <Button size="sm" variant="outline" className="h-8 px-2 text-[11px]" onClick={() => actions.onLeads(vehicle)}>Leads</Button>
      <Button size="sm" className="h-8 px-2 text-[11px]" onClick={() => actions.onDetails(vehicle)}>Details</Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="ghost" className="h-8 w-8 p-0" aria-label="More actions">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => actions.onCreateLoad(vehicle)}>Create managed load</DropdownMenuItem>
          {actions.onStatus ? <DropdownMenuItem onClick={() => actions.onStatus?.(vehicle)}>Change status</DropdownMenuItem> : null}
          {actions.onVideo ? <DropdownMenuItem onClick={() => actions.onVideo?.(vehicle)}>Video</DropdownMenuItem> : null}
          {actions.onApply ? <DropdownMenuItem onClick={() => actions.onApply?.(vehicle)}>Finance application</DropdownMenuItem> : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => actions.onDetails(vehicle)}>Open details</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function InventoryStaffBoard({
  vehicles,
  actions,
  metricsReady,
  showCost,
  shippingOnTheWay,
}: {
  vehicles: Vehicle[];
  actions: InventoryStaffActions;
  metricsReady: boolean;
  showCost?: boolean;
  shippingOnTheWay?: Set<string>;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border/50 bg-card dark:bg-zinc-900/50">
      <div className="hidden grid-cols-[4.5rem_minmax(12rem,1.6fr)_5.5rem_6.5rem_5.5rem_5.5rem_6.5rem_7rem_minmax(16rem,1.4fr)] gap-2 border-b border-border/50 px-3 py-2 text-[11px] font-black uppercase tracking-[0.14em] text-muted-foreground lg:grid">
        <span>Photo</span>
        <span>Vehicle</span>
        <span>Miles</span>
        <span>Price</span>
        <span>Lot</span>
        <span>Age</span>
        <span>Status</span>
        <span>Leads</span>
        <span className="text-right">Work</span>
      </div>
      <ul className="divide-y divide-border/50">
        {vehicles.map((vehicle) => {
          const days = daysOnLotOf(vehicle);
          const status = workStatus(vehicle, { onTheWay: shippingOnTheWay?.has(vehicle.id) });
          const hold = holdFromNotes(vehicle);
          return (
            <li key={vehicle.id} className="px-2 py-2 sm:px-3">
              <div className="flex gap-2 lg:grid lg:grid-cols-[4.5rem_minmax(12rem,1.6fr)_5.5rem_6.5rem_5.5rem_5.5rem_6.5rem_7rem_minmax(16rem,1.4fr)] lg:items-center lg:gap-2">
                <button type="button" onClick={() => actions.onDetails(vehicle)} className="h-14 w-16 shrink-0 overflow-hidden rounded-lg bg-muted lg:h-12 lg:w-[4.5rem]">
                  {vehicle.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={vehicle.image} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-[11px] text-muted-foreground">No photo</span>
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <button type="button" onClick={() => actions.onDetails(vehicle)} className="block w-full text-left">
                    <p className="text-sm font-semibold leading-snug text-foreground">{vehicleTitle(vehicle)}</p>
                    <p className="text-[11px] text-muted-foreground">
                      Stock {vehicle.stockNumber || "—"} · VIN {vinLast8(vehicle.vin)}
                      {showCost && vehicle.cost ? ` · Cost ${formatMoney(vehicle.cost)}` : ""}
                    </p>
                  </button>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 lg:hidden">
                    <span className="text-[11px] tabular-nums text-muted-foreground">{formatMiles(vehicle.mileage)}</span>
                    <span className="text-[11px] font-semibold tabular-nums">{formatMoney(vehicle.price)}</span>
                    <span className="text-[11px] text-muted-foreground">{locationLabel(vehicle.location)}</span>
                    <span className={cn("text-[11px] font-semibold tabular-nums", AGE_CLASS[agingTone(days)])}>{days}d</span>
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", STATUS_CLASS[status])}>{status}</span>
                    <button type="button" onClick={() => actions.onLeads(vehicle)}>
                      <LeadBadge vehicle={vehicle} metricsReady={metricsReady} />
                    </button>
                  </div>
                  {hold ? <p className="mt-0.5 text-[11px] text-violet-700 dark:text-violet-300">Held for {hold.customerName}</p> : null}
                </div>
                <span className="hidden text-xs tabular-nums lg:block">{formatMiles(vehicle.mileage)}</span>
                <span className="hidden text-xs font-semibold tabular-nums lg:block">{formatMoney(vehicle.price)}</span>
                <span className="hidden text-xs lg:block">{locationLabel(vehicle.location)}</span>
                <span className={cn("hidden text-xs font-semibold tabular-nums lg:block", AGE_CLASS[agingTone(days)])}>{days}d</span>
                <span className={cn("hidden w-fit rounded-full px-2 py-0.5 text-[11px] font-semibold lg:inline-flex", STATUS_CLASS[status])}>{status}</span>
                <button type="button" className="hidden text-left lg:block" onClick={() => actions.onLeads(vehicle)}>
                  <LeadBadge vehicle={vehicle} metricsReady={metricsReady} />
                </button>
                <div className="hidden lg:block">
                  <ActionButtons vehicle={vehicle} actions={actions} compact />
                </div>
              </div>
              <div className="mt-2 lg:hidden">
                <ActionButtons vehicle={vehicle} actions={actions} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
