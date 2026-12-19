"use client";

/**
 * Public pre-qualified cars. Same canvas and card language as /status/[token].
 * Search stays on the page; the rest of the filters live in a sheet so cars
 * show above the fold.
 */
import * as React from "react";
import Image from "next/image";
import { useParams } from "next/navigation";
import { Car, Loader2, SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  greetingFor,
  loadPublicTurnCars,
  pickPublicTurnCar,
  pickThanks,
  publicCarTitle,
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

        {screen.kind !== "ready" && (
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
          </section>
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
      </div>
    </div>
  );
}

function activeChips(filters: PublicTurnCarFilters): { key: keyof PublicTurnCarFilters; label: string }[] {
  const chips: { key: keyof PublicTurnCarFilters; label: string }[] = [];
  if (filters.bodyType) chips.push({ key: "bodyType", label: filters.bodyType });
  if (filters.make) chips.push({ key: "make", label: filters.make });
  if (filters.maxPayment) chips.push({ key: "maxPayment", label: `Up to $${filters.maxPayment}/mo` });
  if (filters.maxDown) chips.push({ key: "maxDown", label: `Down to $${filters.maxDown}` });
  if (filters.maxMiles) chips.push({ key: "maxMiles", label: `Under ${filters.maxMiles} mi` });
  if (filters.minYear) chips.push({ key: "minYear", label: `${filters.minYear}+` });
  if (filters.noCoSigner) chips.push({ key: "noCoSigner", label: "No co-signer" });
  return chips;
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
  const [sheet, setSheet] = React.useState(false);
  const chips = activeChips(filters);

  if (picked) {
    return (
      <section className="rounded-2xl border bg-card p-5 text-card-foreground shadow-sm sm:p-6">
        <div className="space-y-4 py-6 text-center">
          {view.dealershipName && <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{view.dealershipName}</p>}
          <h1 className="text-2xl font-semibold tracking-tight">{pickThanks(view.dealershipName)}</h1>
          <p className="text-sm text-muted-foreground">{view.disclaimer}</p>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border bg-card p-4 text-card-foreground shadow-sm">
        {view.dealershipName && (
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{view.dealershipName}</p>
        )}
        <h1 className="mt-1 text-xl font-semibold tracking-tight">{greetingFor(view.customerFirstName)}</h1>
        {updated && <p className="mt-1 text-sm text-muted-foreground">{updated}</p>}

        <div className="mt-3 flex gap-2">
          <input
            value={filters.q || ""}
            onChange={(e) => onFilters({ ...filters, q: e.target.value, page: 1 })}
            placeholder="Search year, make, model…"
            className="h-11 min-w-0 flex-1 rounded-xl border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
          />
          <button
            type="button"
            onClick={() => setSheet(true)}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border bg-background px-3 text-sm font-semibold hover:bg-muted"
          >
            <SlidersHorizontal className="size-4" />
            Filters
            {chips.length > 0 && <span className="rounded-md bg-primary px-1.5 text-[11px] text-primary-foreground">{chips.length}</span>}
          </button>
        </div>

        <div className="mt-2 flex items-center gap-2">
          <select
            aria-label="Sort"
            value={filters.sort || "best_fit"}
            onChange={(e) => onFilters({ ...filters, sort: e.target.value, page: 1 })}
            className="h-9 min-w-0 flex-1 rounded-xl border bg-background px-3 text-sm"
          >
            <option value="best_fit">Best fit</option>
            <option value="payment_asc">Lowest payment</option>
            <option value="down_asc">Lowest down</option>
            <option value="price_asc">Lowest price</option>
            <option value="miles_asc">Lowest miles</option>
            <option value="year_desc">Newest year</option>
          </select>
        </div>

        {chips.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {chips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => onFilters({ ...filters, [chip.key]: chip.key === "noCoSigner" ? false : "", page: 1 })}
                className="inline-flex h-7 items-center gap-1 rounded-lg bg-foreground/10 px-2 text-xs font-medium"
              >
                {chip.label}
                <X className="size-3" />
              </button>
            ))}
          </div>
        )}
      </section>

      {pickError && <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-50">{pickError}</p>}

      <ul className="space-y-3">
        {view.cars.map((car) => (
          <li key={car.vehicleId} className="overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-sm">
            <CarPhoto src={car.photoUrl} />
            <div className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-semibold">{publicCarTitle(car)}</div>
                  <div className="text-xs text-muted-foreground">
                    {formatMiles(car.miles)}
                    {car.color ? ` · ${car.color}` : ""}
                  </div>
                </div>
                {car.isNew && <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">New</span>}
              </div>
              <div className="text-sm font-semibold tabular-nums">{formatMoney(car.price)}</div>
              <div>
                <div className="text-xl font-bold tabular-nums">Est. {formatMoney(car.estimatedPayment)}/mo</div>
                <div className="text-sm text-muted-foreground">{formatMoney(car.estimatedDown)} down</div>
              </div>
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
      <p className="pb-4 text-center text-xs text-muted-foreground">{view.disclaimer}</p>

      {sheet && (
        <FilterSheet
          view={view}
          filters={filters}
          onClose={() => setSheet(false)}
          onApply={(next) => {
            onFilters({ ...next, page: 1 });
            setSheet(false);
          }}
        />
      )}
    </div>
  );
}

function CarPhoto({ src }: { src?: string }) {
  const [failed, setFailed] = React.useState(false);
  if (src && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" className="h-32 w-full object-cover" onError={() => setFailed(true)} />
    );
  }
  return (
    <div className="grid h-28 place-items-center bg-muted text-muted-foreground">
      <Car className="size-6" aria-hidden />
    </div>
  );
}

function FilterSheet({
  view,
  filters,
  onClose,
  onApply,
}: {
  view: Extract<PublicTurnCarsResult, { kind: "ready" }>["view"];
  filters: PublicTurnCarFilters;
  onClose: () => void;
  onApply: (next: PublicTurnCarFilters) => void;
}) {
  const [draft, setDraft] = React.useState(filters);
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" data-testid="customer-filters-sheet">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-2xl border bg-background shadow-2xl sm:max-w-md sm:rounded-2xl">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="text-base font-semibold">Filters</h2>
          <button type="button" onClick={onClose} className="rounded-md p-1 text-muted-foreground hover:bg-muted" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>
        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <ChipGroup label="Body type" options={view.facets.bodyTypes} value={draft.bodyType || ""} onChange={(bodyType) => setDraft((f) => ({ ...f, bodyType }))} />
          <ChipGroup label="Make" options={view.facets.makes} value={draft.make || ""} onChange={(make) => setDraft((f) => ({ ...f, make }))} />
          <div className="grid grid-cols-2 gap-2">
            <SheetField label="Max payment" value={draft.maxPayment ?? ""} onChange={(maxPayment) => setDraft((f) => ({ ...f, maxPayment }))} />
            <SheetField label="Max down" value={draft.maxDown ?? ""} onChange={(maxDown) => setDraft((f) => ({ ...f, maxDown }))} />
            <SheetField label="Max miles" value={draft.maxMiles ?? ""} onChange={(maxMiles) => setDraft((f) => ({ ...f, maxMiles }))} />
            <SheetField label="Min year" value={draft.minYear ?? ""} onChange={(minYear) => setDraft((f) => ({ ...f, minYear }))} />
          </div>
          <button
            type="button"
            aria-pressed={!!draft.noCoSigner}
            onClick={() => setDraft((f) => ({ ...f, noCoSigner: !f.noCoSigner }))}
            className={cn("h-9 rounded-lg px-3 text-sm font-medium", draft.noCoSigner ? "bg-foreground/10" : "border text-muted-foreground")}
          >
            No co-signer
          </button>
        </div>
        <div className="flex gap-2 border-t px-5 py-3">
          <button type="button" onClick={() => onApply({ sort: filters.sort, q: filters.q })} className="h-11 flex-1 rounded-xl border text-sm font-semibold">
            Clear
          </button>
          <button type="button" onClick={() => onApply(draft)} className="h-11 flex-1 rounded-xl bg-primary text-sm font-semibold text-primary-foreground">
            Show cars
          </button>
        </div>
      </div>
    </div>
  );
}

function ChipGroup({ label, options, value, onChange }: { label: string; options: string[]; value: string; onChange: (v: string) => void }) {
  if (!options.length) return null;
  return (
    <div>
      <div className="mb-2 text-xs font-medium text-muted-foreground">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(value === option ? "" : option)}
            className={cn("h-8 rounded-lg px-2.5 text-xs font-medium", value === option ? "bg-foreground/10" : "border text-muted-foreground")}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

function SheetField({ label, value, onChange }: { label: string; value: string | number; onChange: (v: string) => void }) {
  return (
    <label className="text-xs text-muted-foreground">
      {label}
      <input
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm text-foreground"
      />
    </label>
  );
}
