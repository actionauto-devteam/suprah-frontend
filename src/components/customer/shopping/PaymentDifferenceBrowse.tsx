"use client";

import * as React from "react";
import { Heart, Loader2, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InventoryPagination } from "@/components/inventory-pagination";
import { fetchShoppingInventory, fetchShoppingVehicle } from "@/lib/api/paymentDifferenceShopping";
import {
  SHOPPING_SORT_OPTIONS,
  paymentDifferenceCaption,
  shoppingQueryFromParams,
  stripPriceFromShopParams,
  vehicleAltText,
  vehicleTitle,
  type ShoppingStatus,
  type ShoppingVehicle,
} from "@/lib/payment-difference-shopping";
import { userErrorMessage } from "@/lib/user-error";
import { cn, resolveImageUrl } from "@/lib/utils";
import { useWishlist } from "@/hooks/useWishlist";
import type { Vehicle } from "@/types/inventory";
import { loanAssumptionNote, RegularShopEscape, ShoppingEstimateBanner } from "./ShoppingChrome";
import { ShoppingVehicleCard } from "./ShoppingVehicleCard";
import { ShoppingVehicleDetail } from "./ShoppingVehicleDetail";

const CARD_FALLBACK = "/vehicle-placeholder.jpg";

function asWishlistVehicle(vehicle: ShoppingVehicle): Vehicle {
  return {
    id: vehicle.id,
    stockNumber: vehicle.stockNumber,
    year: Number(vehicle.year) || 0,
    make: vehicle.make,
    model: vehicle.model,
    trim: vehicle.trim,
    price: 0,
    mileage: vehicle.mileage,
    vin: vehicle.vin,
    image: vehicle.image,
    images: vehicle.images,
    location: vehicle.location,
    bodyStyle: vehicle.bodyStyle,
    transmission: vehicle.transmission,
    fuelType: vehicle.fuelType,
  };
}

export function PaymentDifferenceBrowse({
  token,
  status,
  onRegularShop,
  onRefreshStatus,
}: {
  token: string;
  status: ShoppingStatus;
  onRegularShop: () => void;
  onRefreshStatus: () => void;
}) {
  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [sortValue, setSortValue] = React.useState("recent-desc");
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(12);
  const [vehicles, setVehicles] = React.useState<ShoppingVehicle[]>([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [selected, setSelected] = React.useState<ShoppingVehicle | null>(null);
  const [savedOpen, setSavedOpen] = React.useState(false);
  const { savedIds, toggleSave, available: savedVehicles } = useWishlist();

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 400);
    return () => window.clearTimeout(timer);
  }, [search]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const cleaned = stripPriceFromShopParams(new URLSearchParams(window.location.search));
    if (cleaned.toString() !== window.location.search.replace(/^\?/, "")) {
      const next = cleaned.toString();
      window.history.replaceState(null, "", next ? `?${next}` : window.location.pathname);
    }
  }, []);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sort = SHOPPING_SORT_OPTIONS.find((option) => option.value === sortValue) ?? SHOPPING_SORT_OPTIONS[0];
      const params = shoppingQueryFromParams(
        new URLSearchParams({
          page: String(page),
          limit: String(limit),
          ...(debouncedSearch ? { search: debouncedSearch } : {}),
          sortBy: sort.sortBy,
          sortOrder: sort.sortOrder,
        }),
      );
      const data = await fetchShoppingInventory(token, params);
      setVehicles(data.vehicles);
      setTotal(data.total);
      setTotalPages(data.pagination.totalPages);
    } catch (err) {
      setError(userErrorMessage(err, "load vehicles"));
    } finally {
      setLoading(false);
    }
  }, [token, page, limit, debouncedSearch, sortValue]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const openVehicle = async (vehicle: ShoppingVehicle) => {
    setSelected(vehicle);
    try {
      const detail = await fetchShoppingVehicle(token, vehicle.id);
      setSelected(detail);
    } catch {
      // Keep the card payload if detail fails; it is already price-safe.
    }
  };

  return (
    <div className="mx-auto flex min-h-full w-full max-w-8xl flex-col space-y-3 sm:space-y-5">
      <div className="relative overflow-hidden rounded-2xl border border-border/40 bg-card px-3 py-3 sm:px-6 sm:py-5">
        <div className="absolute top-0 left-0 right-0 h-0.5 bg-linear-to-r from-primary via-emerald-400 to-primary/0" />
        <p className="text-[11px] font-black uppercase tracking-[0.25em] text-primary/80">Shop</p>
        <h1 className="mt-1 text-2xl font-black uppercase tracking-tight sm:text-4xl">
          Payment <span className="text-primary">change</span>
        </h1>
        <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
          See how your estimated monthly payment would change. Figures are pending inspection.
        </p>
      </div>

      <ShoppingEstimateBanner assumptions={status.assumptions} loanNote={loanAssumptionNote(status)} />

      {status.state !== "ready" && (
        <div className="rounded-2xl border border-border/50 bg-card px-3.5 py-3 text-sm">
          Trade estimate is still being prepared. Listings are shown without a payment change until it is ready.
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Search make, model, or year"
            className="h-11 rounded-xl pl-9"
          />
        </div>
        <select
          className="h-11 rounded-xl border border-input bg-background px-3 text-sm"
          value={sortValue}
          onChange={(event) => {
            setSortValue(event.target.value);
            setPage(1);
          }}
          aria-label="Sort vehicles"
        >
          {SHOPPING_SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <Button variant="outline" className="h-11 rounded-xl" onClick={() => { void load(); onRefreshStatus(); }}>
          <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          Refresh
        </Button>
      </div>

      {error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-5 text-center dark:border-red-900 dark:bg-red-950/30">
          <p className="text-sm text-red-600">{error}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      ) : loading && vehicles.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-border/50 py-16 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading vehicles
        </div>
      ) : vehicles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/60 px-4 py-16 text-center text-sm text-muted-foreground">
          No vehicles match that search.
        </div>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            <span className="font-bold text-foreground tabular-nums">{total}</span> vehicles at your dealership
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {vehicles.map((vehicle) => (
              <ShoppingVehicleCard
                key={vehicle.id}
                vehicle={vehicle}
                saved={savedIds.has(vehicle.id)}
                onOpen={() => void openVehicle(vehicle)}
                onToggleSave={() => toggleSave(asWishlistVehicle(vehicle), !savedIds.has(vehicle.id))}
                onInterest={() => void openVehicle(vehicle)}
              />
            ))}
          </div>
          <InventoryPagination
            currentPage={page}
            totalPages={totalPages}
            onPageChange={setPage}
            limit={limit}
            onLimitChange={(next) => {
              setLimit(next);
              setPage(1);
            }}
            totalCount={total}
          />
        </>
      )}

      <RegularShopEscape onContinue={onRegularShop} label="Prefer sticker prices? Open the regular Shop" />

      <button
        type="button"
        onClick={() => setSavedOpen(true)}
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+76px)] left-4 z-40 flex items-center gap-2 rounded-full border border-border/60 bg-background/90 px-4 py-3 text-sm font-semibold shadow-lg md:bottom-6"
        aria-label="View saved vehicles"
      >
        <Heart className={cn("h-5 w-5", savedVehicles.length > 0 && "fill-rose-500 text-rose-500")} />
        {savedVehicles.length > 0 && <span className="tabular-nums">{savedVehicles.length}</span>}
      </button>

      {savedOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={() => setSavedOpen(false)}>
          <div
            className="flex h-full w-80 max-w-[90vw] flex-col border-l border-border/60 bg-background"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border/50 px-4 py-4">
              <p className="text-sm font-bold">Saved</p>
              <button type="button" onClick={() => setSavedOpen(false)} className="text-sm text-muted-foreground">
                Close
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {savedVehicles.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted-foreground">No saved vehicles</p>
              ) : (
                savedVehicles.map((vehicle) => {
                  const shoppingMatch = vehicles.find((item) => item.id === vehicle.id);
                  return (
                    <button
                      key={vehicle.id}
                      type="button"
                      className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40"
                      onClick={() => {
                        setSavedOpen(false);
                        if (shoppingMatch) void openVehicle(shoppingMatch);
                      }}
                    >
                      <img
                        src={
                          !vehicle.image || vehicle.image === CARD_FALLBACK
                            ? CARD_FALLBACK
                            : resolveImageUrl(vehicle.image) || CARD_FALLBACK
                        }
                        alt={vehicleAltText(vehicle)}
                        className="h-12 w-16 rounded-lg object-cover"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold">{vehicleTitle(vehicle)}</p>
                        <p className="text-xs font-black text-primary">
                          {shoppingMatch ? paymentDifferenceCaption(shoppingMatch) : "Open in Shop for the estimate"}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {selected && (
        <ShoppingVehicleDetail
          token={token}
          vehicle={selected}
          assumptions={status.assumptions}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
