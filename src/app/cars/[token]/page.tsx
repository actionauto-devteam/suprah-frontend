"use client";

/**
 * Public pre-qualified cars. Outside the dashboard, with no account redirect.
 * Matches the customer status page: zinc canvas, card, dealership header.
 */
import * as React from "react";
import Image from "next/image";
import { useParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  greetingFor,
  loadPublicTurnCars,
  pickPublicTurnCar,
  pickThanks,
  publicCarTitle,
  publicPaymentLine,
  updatedLabel,
  type PublicTurnCar,
  type PublicTurnCarFilters,
  type PublicTurnCarsResult,
} from "@/lib/deal-desk/turnCarsPublic";
import { formatMiles, formatMoney } from "@/lib/deal-desk/turnCars";

type Screen = { kind: "loading" } | PublicTurnCarsResult;

function tokenFrom(params: { token?: string | string[] } | null): string {
  const value = params?.token;
  return Array.isArray(value) ? value[0] || "" : value || "";
}

export default function CustomerTurnCarsPage() {
  const params = useParams<{ token: string }>();
  const token = tokenFrom(params);
  const [screen, setScreen] = React.useState<Screen>({ kind: "loading" });
  const [filters, setFilters] = React.useState<PublicTurnCarFilters>({ sort: "best_fit" });
  const [attempt, setAttempt] = React.useState(0);
  const [picked, setPicked] = React.useState<string | null>(null);
  const [pickBusy, setPickBusy] = React.useState<string | null>(null);
  const [pickError, setPickError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setScreen({ kind: "loading" });
    loadPublicTurnCars(token, filters).then((result) => {
      if (!cancelled) setScreen(result);
    });
    return () => {
      cancelled = true;
    };
  }, [token, filters, attempt]);

  React.useEffect(() => {
    if (screen.kind === "ready" && screen.view.dealershipName) {
      document.title = `${screen.view.dealershipName} · Cars you’re pre-qualified for`;
    } else if (screen.kind === "expired") {
      document.title = "Link expired";
    }
  }, [screen]);

  const pick = async (car: PublicTurnCar) => {
    setPickBusy(car.vehicleId);
    setPickError(null);
    const result = await pickPublicTurnCar(token, car.vehicleId);
    setPickBusy(null);
    if (!result.ok) {
      setPickError(result.message);
      return;
    }
    setPicked(car.vehicleId);
  };

  return (
    <div className="flex min-h-dvh overflow-y-auto bg-zinc-100 px-4 py-6 dark:bg-zinc-950 sm:py-10">
      <div className="mx-auto w-full max-w-md">
        <header className="mb-4 flex items-center justify-between gap-3 px-1">
          <Image src="/favicon.png" alt="Suprah" width={112} height={56} priority className="h-12 w-24 object-contain invert dark:invert-0" />
        </header>

        <section className="rounded-2xl border bg-card p-5 text-card-foreground shadow-sm sm:p-6">
          {screen.kind === "loading" && (
            <div role="status" className="flex flex-col items-center gap-3 py-12 text-sm text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
              Loading cars…
            </div>
          )}

          {screen.kind === "expired" && (
            <div className="space-y-4 py-4 text-center">
              <h1 className="text-xl font-semibold tracking-tight">{screen.message}</h1>
              <p className="text-sm text-muted-foreground">Ask the dealership to send a new link.</p>
            </div>
          )}

          {screen.kind === "unavailable" && (
            <div className="space-y-4 py-4 text-center">
              <h1 className="text-xl font-semibold tracking-tight">We couldn’t open this page</h1>
              <p className="text-sm leading-relaxed text-muted-foreground">{screen.message}</p>
              <button
                type="button"
                onClick={() => setAttempt((n) => n + 1)}
                className="inline-flex h-12 w-full items-center justify-center rounded-xl border bg-background px-4 text-sm font-semibold hover:bg-muted"
              >
                Try again
              </button>
            </div>
          )}

          {screen.kind === "ready" && (
            <ReadyView
              view={screen.view}
              filters={filters}
              onFilters={setFilters}
              picked={picked}
              pickBusy={pickBusy}
              pickError={pickError}
              onPick={pick}
            />
          )}
        </section>
      </div>
    </div>
  );
}

function ReadyView({
  view,
  filters,
  onFilters,
  picked,
  pickBusy,
  pickError,
  onPick,
}: {
  view: Extract<PublicTurnCarsResult, { kind: "ready" }>["view"];
  filters: PublicTurnCarFilters;
  onFilters: (next: PublicTurnCarFilters) => void;
  picked: string | null;
  pickBusy: string | null;
  pickError: string | null;
  onPick: (car: PublicTurnCar) => void;
}) {
  const updated = updatedLabel(view.updatedAt);
  if (picked) {
    return (
      <div className="space-y-4 py-6 text-center">
        {view.dealershipName && <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{view.dealershipName}</p>}
        <h1 className="text-2xl font-semibold tracking-tight">{pickThanks(view.dealershipName)}</h1>
        <p className="text-sm text-muted-foreground">{view.disclaimer}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        {view.dealershipName && (
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{view.dealershipName}</p>
        )}
        <h1 className="text-2xl font-semibold tracking-tight">{greetingFor(view.customerFirstName)}</h1>
        {updated && <p className="text-sm text-muted-foreground">{updated}</p>}
      </div>

      <input
        value={filters.q || ""}
        onChange={(e) => onFilters({ ...filters, q: e.target.value, page: 1 })}
        placeholder="Search year, make, model…"
        className="h-11 w-full rounded-xl border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
      />

      <div className="flex flex-wrap gap-2">
        {view.facets.bodyTypes.map((body) => (
          <FilterChip key={body} on={filters.bodyType === body} onClick={() => onFilters({ ...filters, bodyType: filters.bodyType === body ? "" : body, page: 1 })}>
            {body}
          </FilterChip>
        ))}
        {view.facets.makes.map((make) => (
          <FilterChip key={make} on={filters.make === make} onClick={() => onFilters({ ...filters, make: filters.make === make ? "" : make, page: 1 })}>
            {make}
          </FilterChip>
        ))}
        <FilterChip on={!!filters.noCoSigner} onClick={() => onFilters({ ...filters, noCoSigner: !filters.noCoSigner, page: 1 })}>
          No co-signer
        </FilterChip>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-muted-foreground">
          Max payment
          <input
            inputMode="decimal"
            value={filters.maxPayment ?? ""}
            onChange={(e) => onFilters({ ...filters, maxPayment: e.target.value, page: 1 })}
            className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm"
          />
        </label>
        <label className="text-xs text-muted-foreground">
          Max down
          <input
            inputMode="decimal"
            value={filters.maxDown ?? ""}
            onChange={(e) => onFilters({ ...filters, maxDown: e.target.value, page: 1 })}
            className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm"
          />
        </label>
        <label className="text-xs text-muted-foreground">
          Max miles
          <input
            inputMode="numeric"
            value={filters.maxMiles ?? ""}
            onChange={(e) => onFilters({ ...filters, maxMiles: e.target.value, page: 1 })}
            className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm"
          />
        </label>
        <label className="text-xs text-muted-foreground">
          Min year
          <input
            inputMode="numeric"
            value={filters.minYear ?? ""}
            onChange={(e) => onFilters({ ...filters, minYear: e.target.value, page: 1 })}
            className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm"
          />
        </label>
      </div>

      <label className="block text-xs text-muted-foreground">
        Sort
        <select
          value={filters.sort || "best_fit"}
          onChange={(e) => onFilters({ ...filters, sort: e.target.value, page: 1 })}
          className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm"
        >
          <option value="best_fit">Best fit</option>
          <option value="payment_asc">Lowest payment</option>
          <option value="down_asc">Lowest down</option>
          <option value="price_asc">Lowest price</option>
          <option value="miles_asc">Lowest miles</option>
          <option value="year_desc">Newest year</option>
        </select>
      </label>

      {pickError && <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm">{pickError}</p>}

      <ul className="space-y-3">
        {view.cars.map((car) => (
          <li key={car.vehicleId} className="overflow-hidden rounded-xl border bg-background">
            {car.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={car.photoUrl} alt="" className="h-40 w-full object-cover" />
            ) : (
              <div className="h-24 bg-muted" />
            )}
            <div className="space-y-2 p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{publicCarTitle(car)}</div>
                  <div className="text-xs text-muted-foreground">
                    {formatMiles(car.miles)}
                    {car.color ? ` · ${car.color}` : ""}
                  </div>
                </div>
                {car.isNew && <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">New</span>}
              </div>
              <div className="text-sm font-bold tabular-nums">{formatMoney(car.price)}</div>
              <div className="text-sm">{publicPaymentLine(car)}</div>
              {car.rate != null && <div className="text-xs text-muted-foreground">{car.rate}%{car.termMonths != null ? ` · ${car.termMonths} mo` : ""}</div>}
              {car.bestLender?.name && <div className="text-xs text-muted-foreground">{car.bestLender.name}</div>}
              {car.coSignerRequired === true && <div className="text-xs text-amber-700 dark:text-amber-300">A co-signer may be needed</div>}
              <button
                type="button"
                disabled={pickBusy === car.vehicleId}
                onClick={() => onPick(car)}
                className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
              >
                {pickBusy === car.vehicleId ? "Saving…" : "I like this one"}
              </button>
            </div>
          </li>
        ))}
      </ul>

      {!view.cars.length && <p className="py-6 text-center text-sm text-muted-foreground">No cars match those filters.</p>}

      <p className="text-center text-xs text-muted-foreground">{view.disclaimer}</p>
    </div>
  );
}

function FilterChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "h-8 rounded-lg px-2.5 text-xs font-medium transition",
        on ? "bg-foreground/10 text-foreground" : "border text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
