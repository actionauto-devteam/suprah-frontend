"use client";

import * as React from "react";
import Link from "next/link";
import { Car, Check, Gauge, Loader2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchOwnedVehicles, type OwnedVehicle } from "@/lib/api/vehicles";
import {
  confirmShoppingMileage,
  saveShoppingLoan,
  selectShoppingTradeVehicle,
} from "@/lib/api/paymentDifferenceShopping";
import {
  garageVehicleLabel,
  parseMileageInput,
  type ShoppingStatus,
} from "@/lib/payment-difference-shopping";
import { userErrorMessage } from "@/lib/user-error";
import { cn, resolveImageUrl } from "@/lib/utils";
import { RegularShopEscape, ShoppingEstimateBanner, ShoppingStepCard } from "./ShoppingChrome";

const CARD_FALLBACK = "/vehicle-placeholder.jpg";

function vehicleId(vehicle: OwnedVehicle) {
  return vehicle.id || vehicle._id;
}

export function TradeVehicleStep({
  token,
  status,
  onStatus,
  onRegularShop,
}: {
  token: string;
  status: ShoppingStatus;
  onStatus: (status: ShoppingStatus) => void;
  onRegularShop: () => void;
}) {
  const [vehicles, setVehicles] = React.useState<OwnedVehicle[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchOwnedVehicles()
      .then((rows) => {
        if (!cancelled) setVehicles((rows ?? []).filter((row) => row.status === "ACTIVE"));
      })
      .catch((err) => {
        if (!cancelled) setError(userErrorMessage(err, "load your garage"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const choose = async (id: string) => {
    setSavingId(id);
    setError(null);
    try {
      onStatus(await selectShoppingTradeVehicle(token, id));
    } catch (err) {
      setError(userErrorMessage(err, "save your trade vehicle"));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <ShoppingStepCard
      eyebrow="Shop"
      title="Which car would you trade?"
      description="Pick the car from My Garage. We'll use it to estimate how your monthly payment would change on a different vehicle."
    >
      <ShoppingEstimateBanner assumptions={status.assumptions} />
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-border/50 bg-card px-4 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading My Garage
        </div>
      ) : vehicles.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-border/50 bg-card px-4 py-5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            There is no active car in My Garage yet. Add one there, or continue to the regular Shop.
          </p>
          <Button asChild className="h-11 w-full rounded-xl font-semibold">
            <Link href="/customer">Open My Garage</Link>
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          {vehicles.map((vehicle) => {
            const id = vehicleId(vehicle);
            const img = resolveImageUrl(vehicle.images?.[0]) || CARD_FALLBACK;
            return (
              <button
                key={id}
                type="button"
                onClick={() => void choose(id)}
                disabled={Boolean(savingId)}
                className="flex w-full items-center gap-3 rounded-2xl border border-border/50 bg-card px-3 py-3 text-left transition-colors hover:border-primary/40 hover:bg-primary/5 disabled:opacity-60"
              >
                <img
                  src={img}
                  alt={garageVehicleLabel(vehicle)}
                  className="h-14 w-20 rounded-xl object-cover border border-border/30"
                  onError={(event) => {
                    (event.target as HTMLImageElement).src = CARD_FALLBACK;
                  }}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-foreground">{garageVehicleLabel(vehicle)}</p>
                  <p className="text-xs text-muted-foreground">
                    {vehicle.currentMileage ? `${vehicle.currentMileage.toLocaleString()} mi last recorded` : "Mileage not recorded"}
                  </p>
                </div>
                {savingId === id ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : <Car className="h-4 w-4 text-muted-foreground" />}
              </button>
            );
          })}
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <RegularShopEscape onContinue={onRegularShop} />
    </ShoppingStepCard>
  );
}

export function MileageStep({
  token,
  status,
  onStatus,
  onRegularShop,
}: {
  token: string;
  status: ShoppingStatus;
  onStatus: (status: ShoppingStatus) => void;
  onRegularShop: () => void;
}) {
  const lastKnown = status.tradeVehicle?.lastKnownMileage ?? 0;
  const [miles, setMiles] = React.useState(lastKnown ? String(lastKnown) : "");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pendingJump, setPendingJump] = React.useState<number | null>(null);
  const [heldStatus, setHeldStatus] = React.useState<ShoppingStatus | null>(null);
  const [jumpConfirmed, setJumpConfirmed] = React.useState(false);

  const submit = async (value: number, confirmingJump = false) => {
    setSaving(true);
    setError(null);
    try {
      const next = await confirmShoppingMileage(token, value);
      if (next.mileage?.implausibleJump && !confirmingJump && !jumpConfirmed) {
        setPendingJump(value);
        setHeldStatus(next);
        return;
      }
      setPendingJump(null);
      setHeldStatus(null);
      setJumpConfirmed(true);
      onStatus(next);
    } catch (err) {
      setError(userErrorMessage(err, "confirm mileage"));
    } finally {
      setSaving(false);
    }
  };

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = parseMileageInput(miles);
    if (parsed == null) {
      setError("Enter the current odometer reading as a whole number of miles.");
      return;
    }
    void submit(parsed);
  };

  if (pendingJump != null) {
    const confirmed = pendingJump;
    return (
      <ShoppingStepCard
        eyebrow="Mileage"
        title="Please confirm this reading"
        description="This odometer reading is much higher than the last one on file. Confirm it is correct, or enter the reading again."
      >
        <div className="rounded-2xl border border-border/50 bg-card px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Reading to confirm</p>
          <p className="mt-1 text-2xl font-black tabular-nums">{confirmed?.toLocaleString()} mi</p>
          {lastKnown > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">Last known: {lastKnown.toLocaleString()} mi</p>
          )}
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button
          className="h-11 w-full rounded-xl font-semibold"
          disabled={saving || confirmed == null}
          onClick={() => void submit(confirmed, true)}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Yes, this mileage is correct
        </Button>
        <Button
          variant="outline"
          className="h-11 w-full rounded-xl font-semibold"
          onClick={() => {
            setPendingJump(null);
            setHeldStatus(null);
            setError(null);
            if (heldStatus) onStatus(heldStatus);
          }}
        >
          Enter a different reading
        </Button>
        <RegularShopEscape onContinue={onRegularShop} />
      </ShoppingStepCard>
    );
  }

  return (
    <ShoppingStepCard
      eyebrow="Mileage"
      title="Confirm the current mileage"
      description="Estimates need a fresh odometer reading. Enter the miles showing on the car today."
    >
      {status.tradeVehicle && (
        <p className="text-sm font-semibold text-foreground">{garageVehicleLabel(status.tradeVehicle)}</p>
      )}
      <form onSubmit={onSubmit} className="space-y-3 rounded-2xl border border-border/50 bg-card px-4 py-4">
        <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground" htmlFor="shopping-miles">
          Current miles
        </label>
        <div className="relative">
          <Gauge className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="shopping-miles"
            inputMode="numeric"
            className="h-12 rounded-xl pl-9 text-base"
            value={miles}
            onChange={(event) => setMiles(event.target.value)}
            placeholder="41880"
            required
          />
        </div>
        {lastKnown > 0 && (
          <p className="text-xs text-muted-foreground">Last known reading: {lastKnown.toLocaleString()} mi</p>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="h-11 w-full rounded-xl font-semibold" disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Confirm mileage
        </Button>
      </form>
      <p className="text-xs leading-relaxed text-muted-foreground">
        If the reading is lower than the last one on file, the dealership has to correct it.
      </p>
      <RegularShopEscape onContinue={onRegularShop} />
    </ShoppingStepCard>
  );
}

export function LoanStep({
  token,
  status,
  onStatus,
  onRegularShop,
}: {
  token: string;
  status: ShoppingStatus;
  onStatus: (status: ShoppingStatus) => void;
  onRegularShop: () => void;
}) {
  const [paidOff, setPaidOff] = React.useState(Boolean(status.loan?.paidOff));
  const [payment, setPayment] = React.useState(
    status.loan && !status.loan.paidOff ? String(status.loan.currentMonthlyPayment) : "",
  );
  const [payoff, setPayoff] = React.useState(
    status.loan && !status.loan.paidOff ? String(status.loan.payoffAmount) : "",
  );
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (paidOff) {
        onStatus(await saveShoppingLoan(token, { paidOff: true }));
        return;
      }
      const currentMonthlyPayment = Number(payment);
      const payoffAmount = Number(payoff);
      if (!Number.isFinite(currentMonthlyPayment) || currentMonthlyPayment < 0) {
        setError("Enter the current monthly payment.");
        return;
      }
      if (!Number.isFinite(payoffAmount) || payoffAmount < 0) {
        setError("Enter the remaining loan payoff.");
        return;
      }
      onStatus(
        await saveShoppingLoan(token, {
          paidOff: false,
          currentMonthlyPayment,
          payoffAmount,
        }),
      );
    } catch (err) {
      setError(userErrorMessage(err, "save loan details"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ShoppingStepCard
      eyebrow="Loan"
      title="Confirm payment and payoff"
      description="Enter the current monthly payment and remaining payoff, or mark the car paid off. These numbers stay on this estimate only."
    >
      {status.loan?.payoffEstimated && (
        <p className="rounded-xl border border-amber-500/25 bg-amber-500/8 px-3 py-2 text-xs leading-relaxed">
          A remaining payoff was estimated from dealership records. Confirm or replace it with the payoff from your lender if you have it.
        </p>
      )}
      <form onSubmit={submit} className="space-y-3 rounded-2xl border border-border/50 bg-card px-4 py-4">
        <button
          type="button"
          onClick={() => setPaidOff((value) => !value)}
          className={cn(
            "flex w-full items-center justify-between rounded-xl border px-3 py-3 text-left text-sm font-semibold",
            paidOff ? "border-primary bg-primary/10 text-primary" : "border-border/60",
          )}
        >
          This car is paid off
          {paidOff ? <Check className="h-4 w-4" /> : <Wallet className="h-4 w-4 text-muted-foreground" />}
        </button>
        {!paidOff && (
          <>
            <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground" htmlFor="shopping-payment">
              Current monthly payment
            </label>
            <Input
              id="shopping-payment"
              inputMode="decimal"
              className="h-12 rounded-xl text-base"
              value={payment}
              onChange={(event) => setPayment(event.target.value)}
              placeholder="312.44"
              required={!paidOff}
            />
            <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground" htmlFor="shopping-payoff">
              Remaining payoff
            </label>
            <Input
              id="shopping-payoff"
              inputMode="decimal"
              className="h-12 rounded-xl text-base"
              value={payoff}
              onChange={(event) => setPayoff(event.target.value)}
              placeholder="9800"
              required={!paidOff}
            />
          </>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="h-11 w-full rounded-xl font-semibold" disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save and continue
        </Button>
      </form>
      <RegularShopEscape onContinue={onRegularShop} />
    </ShoppingStepCard>
  );
}

export function WaitingStep({
  status,
  onBrowse,
  onRegularShop,
  onRefresh,
  refreshing,
}: {
  status: ShoppingStatus;
  onBrowse: () => void;
  onRegularShop: () => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  return (
    <ShoppingStepCard
      eyebrow="Estimate"
      title="Waiting on a trade estimate"
      description="The dealership is preparing a trade estimate for your car. You can browse inventory now, or come back when the estimate is ready."
    >
      <ShoppingEstimateBanner assumptions={status.assumptions} loanNote={status.loan?.payoffEstimated ? "The remaining payoff used later is an estimate, not a lender quote." : null} />
      {status.tradeVehicle && (
        <div className="rounded-2xl border border-border/50 bg-card px-4 py-3">
          <p className="text-sm font-bold">{garageVehicleLabel(status.tradeVehicle)}</p>
          {status.mileage && (
            <p className="text-xs text-muted-foreground">{status.mileage.confirmedMiles.toLocaleString()} miles confirmed</p>
          )}
        </div>
      )}
      <Button className="h-11 w-full rounded-xl font-semibold" onClick={onBrowse}>
        Browse inventory while you wait
      </Button>
      <Button variant="outline" className="h-11 w-full rounded-xl font-semibold" onClick={onRefresh} disabled={refreshing}>
        {refreshing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Check again
      </Button>
      <RegularShopEscape onContinue={onRegularShop} />
    </ShoppingStepCard>
  );
}
