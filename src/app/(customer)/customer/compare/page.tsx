"use client";

import * as React from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useInventoryActions } from "@/hooks/useInventoryActions";
import { VehicleInquiryModal } from "@/components/vehicle-inquiry-modal";
import { ShippingQuoteModal } from "@/components/shipping-quote-modal";
import { FinanceApplicationModal } from "@/components/finance-application-modal";
import { Button } from "@/components/ui/button";
import { SUPPORT_EMAIL } from "@/lib/support-contact";
import { Badge } from "@/components/ui/badge";
import { cn, resolveImageUrl } from "@/lib/utils";
import { useAuth } from "@/providers/AuthProvider";
import { requestShippingQuote, shippingRequestSentMessage } from "@/lib/api/customerQuoteRequests";
import { useCustomerAccountPhone, useCustomerQuoteContact } from "@/hooks/useCustomerQuoteContact";
import { userErrorMessage } from "@/lib/user-error";
import { toast } from "sonner";
import type { Vehicle, ShippingQuoteFormData } from "@/types/inventory";
import {
  ArrowLeft,
  CheckCircle2,
  DollarSign,
  TruckIcon,
  GitCompareArrows,
} from "lucide-react";
import Link from "next/link";
import { usePaymentDifferenceShoppingMode } from "@/hooks/usePaymentDifferenceShoppingMode";
import { fetchShoppingVehicle } from "@/lib/api/paymentDifferenceShopping";
import { paymentDifferenceCaption, type ShoppingVehicle } from "@/lib/payment-difference-shopping";

const FALLBACK = "/vehicle-placeholder.jpg";

const SPEC_ROWS: Array<{ label: string; key: keyof Vehicle | string }> = [
  { label: "Make", key: "make" },
  { label: "Model", key: "model" },
  { label: "Year", key: "year" },
  { label: "Price", key: "price" },
  { label: "Mileage", key: "mileage" },
  { label: "Body Style", key: "bodyStyle" },
  { label: "Engine", key: "engine" },
  { label: "Transmission", key: "transmission" },
  { label: "Drivetrain", key: "driveTrain" },
  { label: "Fuel Type", key: "fuelType" },
  { label: "Exterior Color", key: "exteriorColor" },
  { label: "Interior Color", key: "interiorColor" },
  { label: "Stock #", key: "stockNumber" },
  { label: "VIN", key: "vin" },
  { label: "Status", key: "status" },
  { label: "Location", key: "location" },
];

function formatValue(key: string, value: any): string {
  if (value === undefined || value === null || value === "" || value === "N/A")
    return "—";
  if (key === "price") return `$${Number(value).toLocaleString()}`;
  if (key === "mileage") return `${Number(value).toLocaleString()} mi`;
  return String(value);
}

function CompareContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { getToken } = useAuth();
  const shoppingMode = usePaymentDifferenceShoppingMode();
  const hidePrice = shoppingMode.active;
  const customerContact = useCustomerQuoteContact();

  const rawIds = searchParams.get("ids") || "";
  const ids = Array.from(new Set(rawIds.split(",").filter(Boolean))).slice(0, 3);

  const { data: vehicles = [], isLoading, isError } = useQuery({
    queryKey: ["compareVehicles", ids, hidePrice, shoppingMode.ready],
    queryFn: async () => {
      const token = await getToken();
      if (hidePrice && token) {
        const results = await Promise.allSettled(ids.map((id) => fetchShoppingVehicle(token, id)));
        return results
          .filter((r): r is PromiseFulfilledResult<ShoppingVehicle> => r.status === "fulfilled")
          .map((r) => ({
            id: r.value.id,
            stockNumber: r.value.stockNumber,
            year: Number(r.value.year) || 0,
            make: r.value.make,
            model: r.value.model,
            trim: r.value.trim,
            price: 0,
            mileage: r.value.mileage,
            vin: r.value.vin,
            image: r.value.image,
            images: r.value.images,
            location: r.value.location,
            bodyStyle: r.value.bodyStyle,
            transmission: r.value.transmission,
            fuelType: r.value.fuelType,
            paymentDifferenceLabel: paymentDifferenceCaption(r.value),
          })) as Vehicle[];
      }
      const results = await Promise.allSettled(
        ids.map((id) =>
          apiClient
            .get(`/api/vehicles/${id}`, { headers: { Authorization: `Bearer ${token}` } })
            .then((r) => r.data?.data || r.data),
        ),
      );
      return results
        .filter((r): r is PromiseFulfilledResult<Vehicle> => r.status === "fulfilled")
        .map((r) => r.value as Vehicle);
    },
    enabled: ids.length > 0 && shoppingMode.ready,
  });

  const [shippingRates, setShippingRates] = React.useState<Record<string, number>>({});

  const {
    selectedVehicle,
    openModals,
    setInquiryOpen,
    setFinanceOpen,
    setShippingOpen,
    handleCheckAvailability,
    handleApplyNow,
    handleGetQuote,
  } = useInventoryActions();
  const accountPhone = useCustomerAccountPhone(openModals.shipping);

  const handleCalculateQuote = async (formData: ShippingQuoteFormData) => {
    try {
      const token = await getToken();
      const { request, message } = await requestShippingQuote(formData, token);
      if (formData.vehicleId) {
        setShippingRates((prev) => ({ ...prev, [formData.vehicleId!]: request.rate }));
      }
      toast.success(shippingRequestSentMessage(message, request.rate));
      setShippingOpen(false);
    } catch (error) {
      // The quote window shows this inside itself and keeps what the
      // customer typed (a toast would sit behind the window).
      throw new Error(userErrorMessage(error, "send your shipping quote request"));
    }
  };

  // Find lowest price and mileage for highlighting
  const lowestPrice = Math.min(...vehicles.map((v: Vehicle) => v.price).filter(Boolean));
  const lowestMileage = Math.min(...vehicles.map((v: Vehicle) => v.mileage).filter(Boolean));

  if (ids.length < 2) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-5 text-center">
        <GitCompareArrows className="h-16 w-16 text-muted-foreground/30" />
        <div>
          <h2 className="text-xl font-bold">Not enough vehicles to compare</h2>
          <p className="text-sm text-muted-foreground mt-1">Select at least 2 vehicles from the shop.</p>
        </div>
        <Link href="/customer/shop">
          <Button>Back to Shop</Button>
        </Link>
      </div>
    );
  }

  if (isLoading || !shoppingMode.ready) {
    return (
      <div className="space-y-5">
        <div className="h-8 w-48 rounded-lg bg-muted animate-pulse" />
        <div className="grid gap-4" style={{ gridTemplateColumns: `200px repeat(${ids.length}, 1fr)` }}>
          {[...Array((ids.length + 1) * 6)].map((_, i) => (
            <div key={i} className="h-10 rounded-lg bg-muted animate-pulse" />
          ))}
        </div>
      </div>
    );
  }
  // Cars that are no longer listed (sold or taken off the marketplace) drop out.
  const missingCount = Math.max(0, ids.length - vehicles.length);

  if (isError || vehicles.length < 2) {
    return (
      <div role="alert" className="flex flex-col items-center justify-center gap-4 px-4 py-24 text-center">
        <p className="max-w-md text-muted-foreground">
          {isError
            ? `We couldn't load these vehicles. Check your internet connection and try again. If it keeps happening, contact Suprah AI support at ${SUPPORT_EMAIL}.`
            : "Some of the vehicles you picked are no longer listed, so there aren't two to compare. Pick other vehicles in Shop."}
        </p>
        <Link href="/customer/shop">
          <Button variant="outline">Back to Shop</Button>
        </Link>
      </div>
    );
  }

  const colCount = vehicles.length;

  return (
    <div className="mx-auto w-full max-w-8xl space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 pb-5 border-b border-border/60">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="h-px w-6 bg-primary" />
            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary/80">
              Side by Side
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight uppercase leading-none text-foreground">
            Compare <span className="text-primary">Vehicles</span>
          </h1>
          {missingCount > 0 && (
            <p className="text-sm text-muted-foreground">
              {missingCount === 1
                ? "One vehicle you picked is no longer listed, so it isn't shown."
                : `${missingCount} vehicles you picked are no longer listed, so they aren't shown.`}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={() => router.back()} className="gap-1.5">
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </Button>
          <Link href="/customer/shop">
            <Button variant="outline" size="sm">Browse More</Button>
          </Link>
        </div>
      </div>

      {/* Comparison table. On phones each detail's label is a full-width row
          heading with the cars' values in columns below it, so nothing scrolls
          sideways (2026-11-17); larger screens keep the label column. */}
      <div>
        <div
          className="grid grid-cols-[repeat(var(--compare-cols),minmax(0,1fr))] sm:grid-cols-[180px_repeat(var(--compare-cols),minmax(0,1fr))]"
          style={{ "--compare-cols": colCount } as React.CSSProperties}
        >
          {/* ── Vehicle header row ── */}
          {/* Empty label cell */}
          <div className="hidden p-3 border-b border-border/40 sm:block" />
          {vehicles.map((vehicle: Vehicle) => (
            <div key={vehicle.id} className="min-w-0 p-2 border-b border-border/40 border-l border-l-border/20 sm:p-3">
              <div className="space-y-2">
                <div className="relative overflow-hidden rounded-xl aspect-4/3 bg-muted">
                  <img
                    src={resolveImageUrl(vehicle.image) || FALLBACK}
                    alt={`${vehicle.year} ${vehicle.make} ${vehicle.model}`}
                    className="absolute inset-0 h-full w-full object-cover"
                    onError={(e) => { (e.target as HTMLImageElement).src = FALLBACK; }}
                  />
                </div>
                <div>
                  <p className="font-bold text-sm leading-snug text-foreground break-words [overflow-wrap:anywhere] whitespace-normal">
                    {vehicle.year} {vehicle.make} {vehicle.model}
                  </p>
                  {vehicle.trim && (
                    <p className="text-xs text-muted-foreground break-words [overflow-wrap:anywhere] whitespace-normal">{vehicle.trim}</p>
                  )}
                </div>
                {vehicle.status && (
                  <Badge variant="secondary" className="text-[11px]">{vehicle.status}</Badge>
                )}
              </div>
            </div>
          ))}

          {/* ── Spec rows ── */}
          {(hidePrice
            ? [{ label: "Payment change", key: "paymentDifferenceLabel" }, ...SPEC_ROWS.filter((row) => row.key !== "price")]
            : SPEC_ROWS
          ).map((row, rowIdx) => (
            <React.Fragment key={row.key as string}>
              {/* Label cell */}
              <div
                className={cn(
                  "col-span-full px-3 py-2 text-xs font-semibold text-muted-foreground border-b border-border/30 sm:col-span-1 sm:py-2.5",
                  rowIdx % 2 === 0 ? "bg-muted/20" : "bg-transparent",
                )}
              >
                {row.label}
              </div>
              {/* Value cells */}
              {vehicles.map((vehicle: Vehicle) => {
                const rawVal = (vehicle as any)[row.key as string];
                const formatted = formatValue(row.key as string, rawVal);

                const isLowest =
                  (!hidePrice && row.key === "price" && vehicle.price === lowestPrice && lowestPrice > 0) ||
                  (row.key === "mileage" && vehicle.mileage === lowestMileage && lowestMileage > 0);

                return (
                  <div
                    key={vehicle.id}
                    className={cn(
                      "min-w-0 px-2 py-2 text-sm border-b border-border/30 border-l border-l-border/20 break-words [overflow-wrap:anywhere] sm:px-3 sm:py-2.5 whitespace-normal",
                      rowIdx % 2 === 0 ? "bg-muted/20" : "bg-transparent",
                    )}
                  >
                    <span className={cn(
                      "font-medium",
                      isLowest ? "text-primary font-bold" : "text-foreground",
                    )}>
                      {isLowest && <span className="mr-1 text-[11px] font-bold text-primary">▼</span>}
                      {formatted}
                    </span>
                  </div>
                );
              })}
            </React.Fragment>
          ))}

          {/* ── Action row ── */}
          <div className="hidden p-3 border-t border-border/40 bg-muted/10 sm:block" />
          {vehicles.map((vehicle: Vehicle) => (
            <div
              key={vehicle.id}
              className="min-w-0 p-2 border-t border-border/40 border-l border-l-border/20 bg-muted/10 space-y-2 sm:p-3"
            >
              {!hidePrice && (
              <Button
                size="sm"
                className="h-auto min-h-8 w-full gap-1.5 whitespace-normal py-1.5 text-center text-xs font-bold leading-tight"
                onClick={() => handleApplyNow(vehicle)}
              >
                <DollarSign className="h-3.5 w-3.5" /> Apply for Financing
              </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                className="h-auto min-h-8 w-full gap-1.5 whitespace-normal py-1.5 text-center text-xs leading-tight"
                onClick={() => handleCheckAvailability(vehicle)}
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-blue-500" /> Inquire
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-auto min-h-8 w-full gap-1.5 whitespace-normal py-1.5 text-center text-xs leading-tight"
                onClick={() => handleGetQuote(vehicle)}
              >
                <TruckIcon className="h-3.5 w-3.5 text-emerald-500" /> Get Quote
              </Button>
            </div>
          ))}
        </div>
      </div>

      {/* Modals */}
      <VehicleInquiryModal
        isOpen={openModals.inquiry}
        onClose={() => setInquiryOpen(false)}
        vehicle={selectedVehicle}
      />
      <FinanceApplicationModal
        isOpen={openModals.finance}
        onClose={() => setFinanceOpen(false)}
        vehicle={selectedVehicle}
      />
      <ShippingQuoteModal
        open={openModals.shipping}
        onOpenChange={setShippingOpen}
        vehicles={vehicles}
        defaultVehicle={selectedVehicle}
        initialData={customerContact}
        accountPhone={accountPhone}
        onCalculate={handleCalculateQuote}
      />
    </div>
  );
}

export default function ComparePage() {
  return (
    <React.Suspense fallback={<div className="p-8 flex items-center justify-center">Loading...</div>}>
      <CompareContent />
    </React.Suspense>
  );
}
