"use client";

import * as React from "react";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { expressShoppingInterest } from "@/lib/api/paymentDifferenceShopping";
import {
  paymentDifferenceCaption,
  vehicleAltText,
  vehicleTitle,
  type ShoppingAssumptions,
  type ShoppingVehicle,
} from "@/lib/payment-difference-shopping";
import { userErrorMessage } from "@/lib/user-error";
import { resolveImageUrl } from "@/lib/utils";
import { ShoppingEstimateBanner } from "./ShoppingChrome";

const CARD_FALLBACK = "/vehicle-placeholder.jpg";

export function ShoppingVehicleDetail({
  token,
  vehicle,
  assumptions,
  onClose,
}: {
  token: string;
  vehicle: ShoppingVehicle;
  assumptions: ShoppingAssumptions | null;
  onClose: () => void;
}) {
  const [comments, setComments] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const img =
    !vehicle.image || vehicle.image === CARD_FALLBACK
      ? CARD_FALLBACK
      : /^https?:\/\//i.test(vehicle.image)
        ? resolveImageUrl(vehicle.image) || CARD_FALLBACK
        : resolveImageUrl(vehicle.image) || CARD_FALLBACK;
  const title = vehicleTitle(vehicle);

  const sendInterest = async () => {
    setSending(true);
    setError(null);
    try {
      const result = await expressShoppingInterest(token, vehicle.id, comments);
      setMessage(result.message || "Interest sent to the dealership.");
    } catch (err) {
      setError(userErrorMessage(err, "send your interest"));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-border/50 bg-background shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-border/50 px-4 py-3">
          <p className="text-sm font-bold">Vehicle details</p>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 hover:bg-muted" aria-label="Close details">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 pb-[calc(env(safe-area-inset-bottom)+16px)]">
          <img
            src={img}
            alt={vehicleAltText(vehicle)}
            className="aspect-[16/10] w-full rounded-2xl object-cover"
            onError={(event) => {
              (event.target as HTMLImageElement).src = CARD_FALLBACK;
            }}
          />
          <div>
            <h2 className="text-xl font-black leading-tight">{title}</h2>
            <p className="mt-2 text-2xl font-black tabular-nums text-primary">{paymentDifferenceCaption(vehicle)}</p>
            <p className="text-xs text-muted-foreground">Estimated monthly payment change</p>
          </div>
          <ShoppingEstimateBanner assumptions={assumptions} />
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl bg-muted/50 px-3 py-2">
              <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">Mileage</dt>
              <dd className="font-semibold">{vehicle.mileage.toLocaleString()} mi</dd>
            </div>
            {vehicle.bodyStyle && (
              <div className="rounded-xl bg-muted/50 px-3 py-2">
                <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">Body</dt>
                <dd className="font-semibold">{vehicle.bodyStyle}</dd>
              </div>
            )}
            {vehicle.transmission && (
              <div className="rounded-xl bg-muted/50 px-3 py-2">
                <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">Transmission</dt>
                <dd className="font-semibold">{vehicle.transmission}</dd>
              </div>
            )}
            {vehicle.fuelType && (
              <div className="rounded-xl bg-muted/50 px-3 py-2">
                <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">Fuel</dt>
                <dd className="font-semibold">{vehicle.fuelType}</dd>
              </div>
            )}
            {vehicle.location && (
              <div className="rounded-xl bg-muted/50 px-3 py-2 col-span-2">
                <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">Location</dt>
                <dd className="font-semibold">{vehicle.location}</dd>
              </div>
            )}
            {vehicle.vin && (
              <div className="rounded-xl bg-muted/50 px-3 py-2 col-span-2">
                <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">VIN</dt>
                <dd className="font-semibold break-all">{vehicle.vin}</dd>
              </div>
            )}
          </dl>
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground" htmlFor="shopping-interest">
              Optional note for the dealership
            </label>
            <textarea
              id="shopping-interest"
              className="min-h-20 w-full rounded-xl border border-input bg-transparent px-3 py-2 text-sm"
              value={comments}
              onChange={(event) => setComments(event.target.value)}
              placeholder="I'd like to see this one Saturday."
            />
            {error && <p className="text-sm text-destructive">{error}</p>}
            {message && <p className="text-sm text-emerald-600 dark:text-emerald-400">{message}</p>}
            <Button className="h-11 w-full rounded-xl font-semibold" onClick={() => void sendInterest()} disabled={sending}>
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              I'm interested
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
