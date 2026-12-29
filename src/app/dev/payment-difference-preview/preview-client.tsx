"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { ShoppingVehicleCard } from "@/components/customer/shopping/ShoppingVehicleCard";
import { ShoppingEstimateBanner, ShoppingStepCard, RegularShopEscape } from "@/components/customer/shopping/ShoppingChrome";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ShoppingVehicle } from "@/lib/payment-difference-shopping";

const VEHICLES: ShoppingVehicle[] = [
  {
    id: "v1",
    vin: "2T3P1RFV5NW000111",
    year: 2022,
    make: "Toyota",
    model: "RAV4",
    trim: "XLE",
    color: "Silver",
    stockNumber: "A2211",
    mileage: 22100,
    transmission: "Automatic",
    fuelType: "Gas",
    location: "Ogden, UT",
    image: "/vehicle-placeholder.jpg",
    images: ["/vehicle-placeholder.jpg"],
    bodyStyle: "SUV",
    estimateAvailable: true,
    paymentDifference: 60.12,
    paymentDifferenceLabel: "+$60/mo",
  },
  {
    id: "v2",
    vin: "1HGCV1F34LA000222",
    year: 2020,
    make: "Honda",
    model: "Accord",
    trim: "Sport",
    color: "Blue",
    stockNumber: "A2208",
    mileage: 30440,
    transmission: "Automatic",
    fuelType: "Gas",
    location: "Ogden, UT",
    image: "/vehicle-placeholder.jpg",
    images: ["/vehicle-placeholder.jpg"],
    bodyStyle: "Sedan",
    estimateAvailable: true,
    paymentDifference: -25.4,
    paymentDifferenceLabel: "-$25/mo",
  },
  {
    id: "v3",
    vin: "3FADP4BJ8KM000333",
    year: 2019,
    make: "Ford",
    model: "Escape",
    trim: "SE",
    color: "White",
    stockNumber: "A2190",
    mileage: 41200,
    transmission: "Automatic",
    fuelType: "Gas",
    location: "Ogden, UT",
    image: "/vehicle-placeholder.jpg",
    images: ["/vehicle-placeholder.jpg"],
    bodyStyle: "SUV",
    estimateAvailable: true,
    paymentDifference: 0,
    paymentDifferenceLabel: "$0/mo",
  },
];

const ASSUMPTIONS = { termMonths: 72, assumedAprPercent: 7.5 };

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto min-h-screen w-full max-w-md bg-background px-3 py-4">{children}</div>;
}

function TradePreview() {
  return (
    <Frame>
      <ShoppingStepCard
        eyebrow="Shop"
        title="Which car would you trade?"
        description="Pick the car from My Garage. We'll use it to estimate how your monthly payment would change on a different vehicle."
      >
        <ShoppingEstimateBanner assumptions={ASSUMPTIONS} />
        <button type="button" className="flex w-full items-center gap-3 rounded-2xl border border-border/50 bg-card px-3 py-3 text-left">
          <img src="/vehicle-placeholder.jpg" alt="2019 Honda Civic LX" className="h-14 w-20 rounded-xl object-cover" />
          <div>
            <p className="text-sm font-bold">2019 Honda Civic LX</p>
            <p className="text-xs text-muted-foreground">41,200 mi last recorded</p>
          </div>
        </button>
        <RegularShopEscape onContinue={() => undefined} />
      </ShoppingStepCard>
    </Frame>
  );
}

function MileagePreview({ rejected }: { rejected?: boolean }) {
  return (
    <Frame>
      <ShoppingStepCard
        eyebrow="Mileage"
        title="Confirm the current mileage"
        description="Estimates need a fresh odometer reading. Enter the miles showing on the car today."
      >
        <p className="text-sm font-semibold">2019 Honda Civic LX</p>
        <div className="space-y-3 rounded-2xl border border-border/50 bg-card px-4 py-4">
          <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground">Current miles</label>
          <Input className="h-12 rounded-xl text-base" defaultValue={rejected ? "40100" : "41880"} />
          <p className="text-xs text-muted-foreground">Last known reading: 41,200 mi</p>
          {rejected && (
            <p className="text-sm text-destructive">
              The odometer reading is lower than the last known mileage. Ask the dealership to correct it if the last reading was wrong.
            </p>
          )}
          <Button className="h-11 w-full rounded-xl font-semibold">Confirm mileage</Button>
        </div>
        <RegularShopEscape onContinue={() => undefined} />
      </ShoppingStepCard>
    </Frame>
  );
}

function LoanPreview() {
  return (
    <Frame>
      <ShoppingStepCard
        eyebrow="Loan"
        title="Confirm payment and payoff"
        description="Enter the current monthly payment and remaining payoff, or mark the car paid off. These numbers stay on this estimate only."
      >
        <div className="space-y-3 rounded-2xl border border-border/50 bg-card px-4 py-4">
          <div className="rounded-xl border border-border/60 px-3 py-3 text-sm font-semibold">This car is paid off</div>
          <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground">Current monthly payment</label>
          <Input className="h-12 rounded-xl" defaultValue="312.44" />
          <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground">Remaining payoff</label>
          <Input className="h-12 rounded-xl" defaultValue="9800" />
          <Button className="h-11 w-full rounded-xl font-semibold">Save and continue</Button>
        </div>
        <RegularShopEscape onContinue={() => undefined} />
      </ShoppingStepCard>
    </Frame>
  );
}

function WaitingPreview() {
  return (
    <Frame>
      <ShoppingStepCard
        eyebrow="Estimate"
        title="Waiting on a trade estimate"
        description="The dealership is preparing a trade estimate for your car. You can browse inventory now, or come back when the estimate is ready."
      >
        <ShoppingEstimateBanner assumptions={ASSUMPTIONS} />
        <div className="rounded-2xl border border-border/50 bg-card px-4 py-3">
          <p className="text-sm font-bold">2019 Honda Civic LX</p>
          <p className="text-xs text-muted-foreground">41,880 miles confirmed</p>
        </div>
        <Button className="h-11 w-full rounded-xl font-semibold">Browse inventory while you wait</Button>
        <Button variant="outline" className="h-11 w-full rounded-xl font-semibold">Check again</Button>
        <RegularShopEscape onContinue={() => undefined} />
      </ShoppingStepCard>
    </Frame>
  );
}

function BrowsePreview() {
  return (
    <Frame>
      <div className="space-y-3">
        <div className="rounded-2xl border border-border/40 bg-card px-3 py-3">
          <p className="text-[11px] font-black uppercase tracking-[0.25em] text-primary/80">Shop</p>
          <h1 className="mt-1 text-2xl font-black uppercase tracking-tight">
            Payment <span className="text-primary">change</span>
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            See how your estimated monthly payment would change. Figures are pending inspection.
          </p>
        </div>
        <ShoppingEstimateBanner assumptions={ASSUMPTIONS} />
        {VEHICLES.map((vehicle) => (
          <ShoppingVehicleCard key={vehicle.id} vehicle={vehicle} onOpen={() => undefined} onInterest={() => undefined} />
        ))}
      </div>
    </Frame>
  );
}

function DetailPreview() {
  const vehicle = VEHICLES[0];
  return (
    <Frame>
      <div className="space-y-4">
        <img src="/vehicle-placeholder.jpg" alt="2022 Toyota RAV4" className="aspect-[16/10] w-full rounded-2xl object-cover" />
        <div>
          <h2 className="text-xl font-black">2022 Toyota RAV4 XLE</h2>
          <p className="mt-2 text-2xl font-black text-primary">+$60/mo</p>
          <p className="text-xs text-muted-foreground">Estimated monthly payment change</p>
        </div>
        <ShoppingEstimateBanner assumptions={ASSUMPTIONS} />
        <Button className="h-11 w-full rounded-xl font-semibold">I'm interested</Button>
      </div>
    </Frame>
  );
}

function StaffPreview() {
  return (
    <div className="mx-auto min-h-screen w-full max-w-md space-y-3 bg-background px-3 py-4">
      <h1 className="text-xl font-black">Payment-difference shopping</h1>
      <p className="text-sm text-muted-foreground">Fictional dealership settings for review.</p>
      <div className="flex items-center justify-between rounded-2xl border border-border/50 bg-card px-4 py-3">
        <div>
          <p className="text-sm font-bold">Feature on</p>
          <p className="text-xs text-muted-foreground">Required settings are saved.</p>
        </div>
        <span className="rounded-full bg-primary/15 px-2 py-1 text-xs font-bold text-primary">On</span>
      </div>
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-border/50 bg-card p-3 text-sm">
        <div><p className="text-[11px] text-muted-foreground">Term</p><p className="font-bold">72 months</p></div>
        <div><p className="text-[11px] text-muted-foreground">Assumed APR</p><p className="font-bold">7.5%</p></div>
        <div><p className="text-[11px] text-muted-foreground">Doc fee</p><p className="font-bold">$399</p></div>
        <div><p className="text-[11px] text-muted-foreground">Tax</p><p className="font-bold">7.45%</p></div>
      </div>
      <div className="rounded-2xl border border-amber-500/25 bg-amber-500/8 px-3 py-3 text-xs leading-relaxed">
        Customers waiting for a valuation are not listed by the current API. Search by name if you already know who to update.
      </div>
      <div className="rounded-2xl border border-border/50 bg-card p-3">
        <p className="text-sm font-bold">Held trade value $12,450</p>
        <p className="text-xs text-muted-foreground">Mileage basis 41,880 · as of 2026-12-28 · review</p>
        <div className="mt-2 flex gap-2">
          <Button size="sm" className="rounded-xl">Approve</Button>
          <Button size="sm" variant="outline" className="rounded-xl">Reject</Button>
        </div>
      </div>
      <div className="rounded-2xl border border-border/50 bg-card p-3">
        <p className="text-sm font-bold">+$60/mo</p>
        <p className="text-xs text-muted-foreground">I'd like to see this one Saturday.</p>
      </div>
    </div>
  );
}

export function PaymentDifferencePreviewClient() {
  return (
    <React.Suspense fallback={<div className="p-6 text-sm">Loading preview</div>}>
      <PreviewBody />
    </React.Suspense>
  );
}

function PreviewBody() {
  const params = useSearchParams();
  const step = params.get("step") || "browse";
  if (step === "trade") return <TradePreview />;
  if (step === "mileage") return <MileagePreview />;
  if (step === "mileage-rejected") return <MileagePreview rejected />;
  if (step === "loan") return <LoanPreview />;
  if (step === "waiting") return <WaitingPreview />;
  if (step === "detail") return <DetailPreview />;
  if (step === "staff") return <StaffPreview />;
  return <BrowsePreview />;
}
