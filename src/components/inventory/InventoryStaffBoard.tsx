"use client";

import * as React from "react";
import { ArrowLeftRight, Handshake, MessageSquare, MoreHorizontal, User } from "lucide-react";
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
  isHotLead,
  leadCountOf,
  locationLabel,
  vehicleTitle,
  vinLast8,
  workStatus,
} from "@/lib/inventory-workbench";
import { inventoryGlass } from "@/components/inventory/inventory-surface";
import { VehiclePhotoPlaceholder } from "@/components/inventory/VehiclePhotoPlaceholder";
import { resolveImageUrl } from "@/lib/utils";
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
  Ready: "border-emerald-500/40 bg-emerald-950/80 text-emerald-200",
  "In recon": "border-amber-500/40 bg-amber-950/80 text-amber-200",
  Hold: "border-violet-500/40 bg-violet-950/80 text-violet-200",
  "In transit": "border-sky-500/40 bg-sky-950/80 text-sky-200",
  "Sold pending": "border-rose-500/40 bg-rose-950/80 text-rose-200",
  Other: "border-border bg-background/90 text-muted-foreground",
};

const AGE_CLASS = {
  fresh: "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  watch: "border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300",
  stale: "border-orange-500/30 bg-orange-500/12 text-orange-700 dark:text-orange-300",
  aged: "border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-300",
};

const PHOTO_AGE_CLASS = {
  fresh: "border-emerald-400/50 bg-emerald-950/80 text-emerald-100",
  watch: "border-amber-400/50 bg-amber-950/80 text-amber-100",
  stale: "border-orange-400/50 bg-orange-950/80 text-orange-100",
  aged: "border-rose-400/50 bg-rose-950/80 text-rose-100",
};

function stop(event: React.SyntheticEvent) {
  event.stopPropagation();
}

function LeadPill({
  vehicle,
  metricsReady,
  onClick,
}: {
  vehicle: Vehicle;
  metricsReady: boolean;
  onClick: () => void;
}) {
  const count = leadCountOf(vehicle);
  const [age, setAge] = React.useState<string | null>(null);
  const [hot, setHot] = React.useState(false);
  React.useEffect(() => {
    setAge(formatLeadAge(vehicle.newestLeadAt));
    setHot(count > 0 && isHotLead(vehicle.newestLeadAt));
  }, [count, vehicle.newestLeadAt]);
  if (!metricsReady && vehicle.leadCount == null) {
    return <span className="text-[11px] text-muted-foreground">Leads…</span>;
  }
  return (
    <button
      type="button"
      onClick={(event) => {
        stop(event);
        onClick();
      }}
      className={cn(
        "inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold",
        hot
          ? "border-primary/30 bg-primary/15 text-primary shadow-sm shadow-primary/20"
          : count > 0
            ? "border-border bg-foreground/5 text-foreground"
            : "border-border text-muted-foreground",
      )}
    >
      <User className="size-3" />
      {count} {count === 1 ? "lead" : "leads"}
      {age ? ` · ${age}` : ""}
    </button>
  );
}

function ActionButtons({ vehicle, actions }: { vehicle: Vehicle; actions: InventoryStaffActions }) {
  const hold = holdFromNotes(vehicle);
  const mobileBtn = "h-10 min-h-10 min-w-0 flex-1 shrink gap-1 px-1.5 text-[11px] max-[379px]:px-0 lg:flex-none lg:shrink-0 lg:px-2.5 lg:text-xs";
  const label = "max-[379px]:sr-only";
  return (
    <div className="flex w-full min-w-0 flex-nowrap items-center gap-1 lg:w-auto lg:gap-1.5" onClick={stop} onKeyDown={stop}>
      <Button className={cn(mobileBtn, "shadow-lg shadow-primary/30")} aria-label="Transfer" onClick={() => actions.onTransfer(vehicle)}>
        <ArrowLeftRight className="size-3.5" />
        <span className={label}>Transfer</span>
      </Button>
      <Button variant="ghost" className={mobileBtn} aria-label="Deal" onClick={() => actions.onStartDeal(vehicle)}>
        <Handshake className="size-3.5" />
        <span className={label}>Deal</span>
      </Button>
      <Button variant="ghost" className={mobileBtn} aria-label="Share" onClick={() => actions.onShare(vehicle)}>
        <MessageSquare className="size-3.5" />
        <span className={label}>Share</span>
      </Button>
      <Button variant="secondary" className={mobileBtn} aria-label="Leads" onClick={() => actions.onLeads(vehicle)}>
        <User className="size-3.5" />
        <span className={label}>Leads</span>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-10 w-10 shrink-0 p-0" aria-label="More actions">
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem disabled={vehicle.status !== "Ready for Sale"} onClick={() => actions.onHold(vehicle)}>
            {hold ? "Held" : "Hold"}
          </DropdownMenuItem>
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

function leadBadgeLabel(count: number, ready: boolean) {
  if (!ready) return "Leads…";
  if (count < 1) return "0 leads";
  return `${count} ${count === 1 ? "lead" : "leads"}`;
}

function PhotoLeadBadge({
  vehicle,
  metricsReady,
  onClick,
}: {
  vehicle: Vehicle;
  metricsReady: boolean;
  onClick: () => void;
}) {
  const count = leadCountOf(vehicle);
  const [hot, setHot] = React.useState(false);
  React.useEffect(() => {
    setHot(count > 0 && isHotLead(vehicle.newestLeadAt));
  }, [count, vehicle.newestLeadAt]);
  const empty = metricsReady && count < 1;
  return (
    <button
      type="button"
      onClick={(event) => {
        stop(event);
        onClick();
      }}
      className={cn(
        "absolute bottom-2 left-2 z-10 inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-black shadow-md",
        hot
          ? "border-primary/40 bg-primary text-primary-foreground shadow-primary/30"
          : empty
            ? "border-white/10 bg-black/40 text-white/55"
            : "border-white/25 bg-black/70 text-white",
      )}
    >
      <User className="size-3.5" />
      {leadBadgeLabel(count, metricsReady)}
    </button>
  );
}

function VehiclePhoto({
  vehicle,
  priority,
  onOpen,
  status,
  days,
  metricsReady,
  onLeads,
}: {
  vehicle: Vehicle;
  priority?: boolean;
  onOpen: () => void;
  status: string;
  days: number;
  metricsReady: boolean;
  onLeads: () => void;
}) {
  const src = resolveImageUrl(vehicle.image) || vehicle.images?.map((image) => resolveImageUrl(image)).find(Boolean);
  const [failed, setFailed] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  const imgRef = React.useRef<HTMLImageElement | null>(null);
  const showPhoto = Boolean(src) && !failed;

  React.useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);

  React.useEffect(() => {
    const image = imgRef.current;
    if (image?.complete && image.naturalWidth > 0) setLoaded(true);
  }, [src, showPhoto]);

  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-t-2xl bg-muted">
      <button type="button" onClick={onOpen} className="absolute inset-0" aria-label={`Open details for ${vehicleTitle(vehicle)}`}>
        {!showPhoto || !loaded ? <VehiclePhotoPlaceholder loading={showPhoto && !loaded} /> : null}
        {showPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={imgRef}
            src={src}
            alt=""
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className={cn("absolute inset-0 h-full w-full object-cover", loaded ? "opacity-100" : "opacity-0")}
          />
        ) : null}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-linear-to-t from-black/75 to-transparent" />
        <span className="absolute bottom-2 right-2 text-lg font-black tabular-nums text-white drop-shadow">{formatMoney(vehicle.price)}</span>
      </button>
      <span className={cn("pointer-events-none absolute left-2 top-2 z-10 rounded-full border px-2 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-md", STATUS_CLASS[status])}>
        {status}
      </span>
      <span className={cn("pointer-events-none absolute right-2 top-2 z-10 rounded-full border px-2 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-md", PHOTO_AGE_CLASS[agingTone(days)])}>
        {days}d
      </span>
      <PhotoLeadBadge vehicle={vehicle} metricsReady={metricsReady} onClick={onLeads} />
    </div>
  );
}

function metaLine(vehicle: Vehicle, showCost?: boolean) {
  return [
    `Stock ${vehicle.stockNumber || "—"}`,
    `VIN ${vinLast8(vehicle.vin)}`,
    formatMiles(vehicle.mileage),
    locationLabel(vehicle.location),
    showCost && vehicle.cost ? `Cost ${formatMoney(vehicle.cost)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export function InventoryStaffBoard({
  vehicles,
  actions,
  metricsReady,
  showCost,
  shippingOnTheWay,
  layout = "cards",
}: {
  vehicles: Vehicle[];
  actions: InventoryStaffActions;
  metricsReady: boolean;
  showCost?: boolean;
  shippingOnTheWay?: Set<string>;
  layout?: "cards" | "list";
}) {
  if (layout === "cards") {
    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {vehicles.map((vehicle, index) => {
          const days = daysOnLotOf(vehicle);
          const status = workStatus(vehicle, { onTheWay: shippingOnTheWay?.has(vehicle.id) });
          const hold = holdFromNotes(vehicle);
          return (
            <article key={vehicle.id} className={cn(inventoryGlass, "group flex flex-col overflow-hidden transition-transform hover:-translate-y-0.5")}>
              <VehiclePhoto
                vehicle={vehicle}
                priority={index < 4}
                onOpen={() => actions.onDetails(vehicle)}
                status={status}
                days={days}
                metricsReady={metricsReady}
                onLeads={() => actions.onLeads(vehicle)}
              />
              <div className="flex flex-1 flex-col gap-2 p-3">
                <button type="button" onClick={() => actions.onDetails(vehicle)} className="min-w-0 text-left">
                  <h2 className="text-sm font-semibold leading-snug text-foreground sm:text-base">{vehicleTitle(vehicle)}</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">{metaLine(vehicle, showCost)}</p>
                </button>
                <div className="flex flex-wrap items-center gap-1.5">
                  <LeadPill vehicle={vehicle} metricsReady={metricsReady} onClick={() => actions.onLeads(vehicle)} />
                  {hold ? <span className="text-[11px] text-violet-700 dark:text-violet-300">Held for {hold.customerName}</span> : null}
                </div>
                <div className="mt-auto">
                  <ActionButtons vehicle={vehicle} actions={actions} />
                </div>
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {vehicles.map((vehicle) => {
        const days = daysOnLotOf(vehicle);
        const status = workStatus(vehicle, { onTheWay: shippingOnTheWay?.has(vehicle.id) });
        const hold = holdFromNotes(vehicle);
        return (
          <article
            key={vehicle.id}
            className={cn(inventoryGlass, "group overflow-hidden p-3 transition-transform hover:-translate-y-0.5")}
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="flex min-w-0 flex-1 gap-3">
                <button
                  type="button"
                  onClick={() => actions.onDetails(vehicle)}
                  className="relative h-[4.5rem] w-24 shrink-0 overflow-hidden rounded-xl bg-muted sm:h-20 sm:w-28"
                >
                  {vehicle.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={resolveImageUrl(vehicle.image) || vehicle.image} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-[11px] text-muted-foreground">No photo</span>
                  )}
                  <span className={cn("absolute left-1.5 top-1.5 rounded-full border px-1.5 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-md", STATUS_CLASS[status])}>
                    {status}
                  </span>
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <button type="button" onClick={() => actions.onDetails(vehicle)} className="min-w-0 flex-1 text-left">
                      <h2 className="text-sm font-semibold leading-snug text-foreground sm:text-base">{vehicleTitle(vehicle)}</h2>
                      <p className="mt-0.5 text-xs text-muted-foreground">{metaLine(vehicle, showCost)}</p>
                    </button>
                    <div className="shrink-0 text-right">
                      <div className="whitespace-nowrap text-base font-bold tabular-nums leading-none text-foreground sm:text-lg">{formatMoney(vehicle.price)}</div>
                      <span className={cn("mt-1 inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold", AGE_CLASS[agingTone(days)])}>
                        {days}d
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <LeadPill vehicle={vehicle} metricsReady={metricsReady} onClick={() => actions.onLeads(vehicle)} />
                    {hold ? <span className="text-[11px] text-violet-700 dark:text-violet-300">Held for {hold.customerName}</span> : null}
                  </div>
                </div>
              </div>
              <div className="min-w-0 w-full lg:w-auto lg:shrink-0">
                <ActionButtons vehicle={vehicle} actions={actions} />
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
