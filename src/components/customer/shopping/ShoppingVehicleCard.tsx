"use client";

import * as React from "react";
import { Gauge, Heart, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  paymentDifferenceCaption,
  vehicleAltText,
  vehicleTitle,
  type ShoppingVehicle,
} from "@/lib/payment-difference-shopping";
import { cn, resolveImageUrl } from "@/lib/utils";

const CARD_FALLBACK = "/vehicle-placeholder.jpg";

function shoppingImageSrc(raw?: string): string {
  if (!raw || !raw.trim()) return CARD_FALLBACK;
  const trimmed = raw.trim();
  if (trimmed === CARD_FALLBACK) return CARD_FALLBACK;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("data:") || trimmed.startsWith("blob:")) {
    return resolveImageUrl(trimmed) || CARD_FALLBACK;
  }
  return resolveImageUrl(trimmed) || CARD_FALLBACK;
}

export function ShoppingVehicleCard({
  vehicle,
  saved,
  onOpen,
  onToggleSave,
  onInterest,
}: {
  vehicle: ShoppingVehicle;
  saved?: boolean;
  onOpen: () => void;
  onToggleSave?: () => void;
  onInterest?: () => void;
}) {
  const img = shoppingImageSrc(vehicle.image);
  const title = vehicleTitle(vehicle);
  const difference = paymentDifferenceCaption(vehicle);

  return (
    <article className="overflow-hidden rounded-2xl border border-border/50 bg-card shadow-sm">
      <button type="button" onClick={onOpen} className="block w-full text-left">
        <div className="relative aspect-[16/10] bg-muted">
          <img
            src={img}
            alt={vehicleAltText(vehicle)}
            className="h-full w-full object-cover"
            onError={(event) => {
              (event.target as HTMLImageElement).src = CARD_FALLBACK;
            }}
          />
          <span
            className={cn(
              "absolute bottom-2 left-2 rounded-full px-2.5 py-1 text-xs font-black tabular-nums shadow-sm",
              vehicle.estimateAvailable
                ? vehicle.paymentDifference != null && vehicle.paymentDifference < 0
                  ? "bg-emerald-500 text-white"
                  : "bg-background/95 text-foreground"
                : "bg-background/90 text-muted-foreground",
            )}
          >
            {difference}
          </span>
        </div>
        <div className="space-y-1.5 px-3.5 py-3">
          <h2 className="text-sm font-black leading-snug text-foreground">{title}</h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Gauge className="h-3 w-3" />
              {vehicle.mileage.toLocaleString()} mi
            </span>
            {vehicle.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" />
                {vehicle.location}
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">Estimated change, pending inspection</p>
        </div>
      </button>
      <div className="flex items-center gap-2 border-t border-border/40 px-3 py-2.5">
        {onToggleSave && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 rounded-xl"
            onClick={onToggleSave}
            aria-label={saved ? "Remove from saved" : "Save vehicle"}
          >
            <Heart className={cn("h-4 w-4", saved && "fill-rose-500 text-rose-500")} />
          </Button>
        )}
        <Button type="button" variant="outline" size="sm" className="h-9 flex-1 rounded-xl" onClick={onOpen}>
          Details
        </Button>
        {onInterest && (
          <Button type="button" size="sm" className="h-9 flex-1 rounded-xl" onClick={onInterest}>
            I'm interested
          </Button>
        )}
      </div>
    </article>
  );
}
