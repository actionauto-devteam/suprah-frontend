"use client";

import * as React from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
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
import { cn, resolveImageUrl } from "@/lib/utils";
import { ShoppingEstimateBanner } from "./ShoppingChrome";

const CARD_FALLBACK = "/vehicle-placeholder.jpg";

function shoppingImageSrc(raw?: string): string {
  if (!raw || !raw.trim() || raw === CARD_FALLBACK) return CARD_FALLBACK;
  return resolveImageUrl(raw) || CARD_FALLBACK;
}

function Spec({ label, value }: { label: string; value?: string | number | null }) {
  if (value == null || value === "") return null;
  return (
    <div className="rounded-xl bg-muted/50 px-3 py-2">
      <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</dt>
      <dd className="font-semibold break-words">{value}</dd>
    </div>
  );
}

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
  const photos = (vehicle.images?.length ? vehicle.images : vehicle.image ? [vehicle.image] : []).map(shoppingImageSrc);
  const [photoIndex, setPhotoIndex] = React.useState(0);
  const [comments, setComments] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const title = vehicleTitle(vehicle);
  const lower = Boolean(vehicle.estimateAvailable && vehicle.paymentDifference != null && vehicle.paymentDifference < 0);
  const activePhoto = photos[photoIndex] || CARD_FALLBACK;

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
        <div className="flex items-center gap-2 border-b border-border/50 px-3 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-sm font-semibold hover:bg-muted"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <p className="min-w-0 flex-1 truncate text-sm font-bold">Vehicle details</p>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 pb-[calc(env(safe-area-inset-bottom)+16px)]">
          <img
            src={activePhoto}
            alt={vehicleAltText(vehicle)}
            className="aspect-[16/10] w-full rounded-2xl object-cover"
            onError={(event) => {
              (event.target as HTMLImageElement).src = CARD_FALLBACK;
            }}
          />
          {photos.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {photos.map((photo, index) => (
                <button
                  key={`${photo}-${index}`}
                  type="button"
                  onClick={() => setPhotoIndex(index)}
                  className={cn(
                    "h-14 w-20 shrink-0 overflow-hidden rounded-lg border",
                    index === photoIndex ? "border-primary" : "border-border/40",
                  )}
                  aria-label={`Photo ${index + 1}`}
                >
                  <img src={photo} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
          <div>
            <p
              className={cn(
                "text-3xl font-black tabular-nums leading-none",
                lower ? "text-emerald-600 dark:text-emerald-400" : "text-foreground",
              )}
            >
              {paymentDifferenceCaption(vehicle)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Estimated monthly payment change</p>
            <h2 className="mt-3 text-xl font-black leading-tight">{title}</h2>
          </div>
          <ShoppingEstimateBanner assumptions={assumptions} />
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <Spec label="Mileage" value={`${vehicle.mileage.toLocaleString()} mi`} />
            <Spec label="Year" value={vehicle.year} />
            <Spec label="Make" value={vehicle.make} />
            <Spec label="Model" value={vehicle.model} />
            <Spec label="Trim" value={vehicle.trim} />
            <Spec label="Body" value={vehicle.bodyStyle} />
            <Spec label="Color" value={vehicle.color} />
            <Spec label="Transmission" value={vehicle.transmission} />
            <Spec label="Fuel" value={vehicle.fuelType} />
            <Spec label="Stock #" value={vehicle.stockNumber} />
            <div className="col-span-2">
              <Spec label="Location" value={vehicle.location} />
            </div>
            <div className="col-span-2">
              <Spec label="VIN" value={vehicle.vin} />
            </div>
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
