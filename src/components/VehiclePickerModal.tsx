"use client";

import * as React from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertCircle, Check, Car, Info } from "lucide-react";

import { InventoryFilters } from "@/components/inventory-filters";
import { InventoryPagination } from "@/components/inventory-pagination";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import type { Vehicle } from "@/types/inventory";
import { apiClient } from "@/lib/api-client";
import { matchesInventorySearch } from "@/lib/inventory-search";
import { userErrorMessage } from "@/lib/user-error";
import { useAuth } from "@/providers/AuthProvider";

const CARS_PER_PAGE = 12;

interface VehiclePickerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSelectedVehicles: Vehicle[];
  onConfirmSelection: (vehicles: Vehicle[]) => void;
}

const createVehicleFilters = () => ({
  search: "",
  make: undefined as string | undefined,
  model: undefined as string | undefined,
  status: "all",
  year: undefined as number | undefined,
  minPrice: undefined as number | undefined,
  maxPrice: undefined as number | undefined,
  minMileage: undefined as number | undefined,
  maxMileage: undefined as number | undefined,
  bodyStyle: undefined as string | undefined,
  location: undefined as string | undefined,
  sortBy: "make",
  sortOrder: "asc",
});

// ---
const STYLES = `
.vpm-container {
  --brand-success: #10b981;
  --card-border-color: #e2e8f0;
  --card-shadow-hover: 0 20px 25px -5px rgba(0, 0, 0, 0.08), 0 10px 10px -6px rgba(0, 0, 0, 0.04);
}

.dark .vpm-container {
  --card-border-color: #1f2937;
}

.vpm-vehicle-grid {
  display: grid;
  /* auto-fill: one or two matches keep a normal card size instead of stretching across the window. */
  grid-template-columns: repeat(auto-fill, minmax(min(480px, 100%), 1fr));
  gap: 16px;
  width: 100%;
}

.vpm-h-gallery-card {
  background: white;
  border: 1.5px solid var(--card-border-color);
  border-radius: 16px;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  gap: 16px;
  width: 100%;
  min-height: 125px;
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  text-align: left;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.01);
}

.dark .vpm-h-gallery-card {
  background: #111827;
}

@media (max-width: 540px) {
  .vpm-h-gallery-card {
    gap: 12px;
    padding: 10px;
  }
}

.vpm-h-gallery-card:hover {
  border-color: #94a3b8;
  box-shadow: var(--card-shadow-hover);
  transform: translateY(-1px);
}

.vpm-h-gallery-card.is-selected {
  border-color: var(--brand-success);
  background: rgba(16, 185, 129, 0.02);
  box-shadow: 0 0 0 2px var(--brand-success);
}

.vpm-thumb-wrapper-frame {
  /* Was a fixed 130x100px regardless of card width — on the wider cards this grid can
     produce, that read as an oversized, disproportionate thumbnail next to the vehicle
     details. Scaling with the card via clamp() (with sane min/max bounds) plus a fixed
     aspect-ratio keeps it proportionate at any modal/card width instead of a rigid box. */
  width: clamp(84px, 20%, 130px);
  aspect-ratio: 4 / 3;
  max-height: 100px;
  border-radius: 10px;
  overflow: hidden;
  background: #f8fafc;
  border: 1px solid var(--card-border-color);
  position: relative;
  flex-shrink: 0;
}

.dark .vpm-thumb-wrapper-frame { background: #070b14; }

@media (max-width: 540px) {
  .vpm-thumb-wrapper-frame {
    width: clamp(72px, 26%, 95px);
    max-height: 95px;
  }
}

.vpm-thumb-wrapper-frame img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0.95;
}

/* Design Overlays */
.vpm-pending-label {
  position: absolute;
  top: 8px;
  left: 8px;
  background: rgba(239, 68, 68, 0.95);
  color: white;
  font-weight: 800;
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  padding: 2px 6px;
  border-radius: 4px;
  z-index: 10;
}

.vpm-location-overlay-text {
  position: absolute;
  bottom: 18px;
  left: 0;
  right: 0;
  text-align: center;
  color: white;
  font-weight: 700;
  font-size: 11px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  z-index: 10;
  background: linear-gradient(to top, rgba(0,0,0,0.7), transparent);
  padding: 6px 0 2px;
}

.vpm-split-marketing-tags {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 8px;
  z-index: 10;
  color: #e2e8f0;
  background: rgba(15, 23, 42, 0.92);
  font-weight: 700;
  font-size: 8px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  border-top: 1px solid rgba(255,255,255,0.1);
}

.vpm-details-data-pane {
  min-width: 0;
  flex-grow: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
  min-height: 100px;
}

@media (max-width: 540px) {
  .vpm-details-data-pane {
    min-height: 95px;
  }
}

.vpm-headline-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.vpm-vehicle-heading {
  font-size: 14px;
  font-weight: 700;
  color: #0f172a;
  line-height: 1.2;
}
.dark .vpm-vehicle-heading { color: #f8fafc; }

.vpm-vehicle-sub-trim {
  font-size: 11.5px;
  font-weight: 600;
  color: #475569;
  margin-top: 1px;
}
.dark .vpm-vehicle-sub-trim { color: #94a3b8; }

.vpm-pricing-wrapper-block {
  display: flex;
  align-items: center;
  gap: 2px;
  justify-content: flex-end;
  color: #1e3a8a;
}
.dark .vpm-pricing-wrapper-block { color: #38bdf8; }

.vpm-price-value-text {
  font-size: 15px;
  font-weight: 800;
  font-family: var(--mono);
}

.vpm-specs-dense-grid {
  font-size: 11.5px;
  font-weight: 500;
  color: #64748b;
  border-top: 1px dashed #e2e8f0;
  padding-top: 6px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 4px;
}
.dark .vpm-specs-dense-grid { border-color: #374151; color: #94a3b8; }
`;

export function VehiclePickerModal({
  open,
  onOpenChange,
  initialSelectedVehicles,
  onConfirmSelection,
}: VehiclePickerModalProps) {
  const { getToken } = useAuth();

  const [vehicleFilters, setVehicleFilters] = React.useState(createVehicleFilters);
  const [vehiclePage, setVehiclePage] = React.useState(1);
  const [selectedVehicles, setSelectedVehicles] = React.useState<Vehicle[]>([]);

  React.useEffect(() => {
    const id = "vpm-horizontal-matrix-maximized";
    if (!document.getElementById(id)) {
      const el = document.createElement("style");
      el.id = id;
      el.textContent = STYLES;
      document.head.appendChild(el);
    }
  }, []);

  React.useEffect(() => {
    if (open) {
      setSelectedVehicles(initialSelectedVehicles || []);
      setVehicleFilters(createVehicleFilters());
      setVehiclePage(1);
    }
  }, [open, initialSelectedVehicles]);

  // The server applies the filters and sends every matching car once, like the
  // Inventory page. Typing then searches those cars here, so part of a name,
  // VIN or stock number is enough and nothing reloads while typing (2026-12-15).
  const { search, ...serverFilters } = vehicleFilters;
  const {
    data: cars = [],
    isLoading,
    isFetching,
    isPlaceholderData,
    error,
    refetch,
  } = useQuery({
    queryKey: ["vehicle-picker", serverFilters],
    queryFn: async ({ signal }): Promise<Vehicle[]> => {
      const token = await getToken();
      const params = Object.fromEntries(
        Object.entries(serverFilters).filter(([, value]) => value !== undefined && value !== "" && value !== "all"),
      );
      const response = await apiClient.get("/api/vehicles", {
        headers: { Authorization: `Bearer ${token}` },
        params: { ...params, all: "true" },
        signal,
      });
      const data = response.data?.data || response.data;
      return Array.isArray(data?.vehicles) ? data.vehicles : [];
    },
    enabled: open,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    retry: 1,
  });

  const deferredSearch = React.useDeferredValue(search);
  const matches = React.useMemo(() => cars.filter((car) => matchesInventorySearch(car, deferredSearch)), [cars, deferredSearch]);
  const vehicleTotal = matches.length;
  const vehicleTotalPages = Math.max(1, Math.ceil(vehicleTotal / CARS_PER_PAGE));
  const currentPage = Math.min(vehiclePage, vehicleTotalPages);
  const vehicles = matches.slice((currentPage - 1) * CARS_PER_PAGE, currentPage * CARS_PER_PAGE);

  // A new search or filter starts from the first page.
  const changeFilters = (change: Partial<ReturnType<typeof createVehicleFilters>>) => {
    setVehicleFilters((current) => ({ ...current, ...change }));
    setVehiclePage(1);
  };

  const toggleVehicleSelection = (vehicle: Vehicle) => {
    setSelectedVehicles((prev) => {
      const isAlreadySelected = prev.some((v) => v.id === vehicle.id);
      if (isAlreadySelected) return prev.filter((v) => v.id !== vehicle.id);
      return [...prev, vehicle];
    });
  };

  const handleSaveSelection = () => {
    onConfirmSelection(selectedVehicles);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* The sm: width is needed too: without it the window stays at the small default size (2026-12-15). */}
      <DialogContent
        overlayClassName="z-240"
        className="vpm-container max-w-[98vw] sm:max-w-450 w-[98vw] h-[95vh] overflow-hidden p-0 gap-0 z-250 flex flex-col rounded-3xl border-none shadow-2xl bg-white dark:bg-gray-950"
      >

        {/* Modal Header */}
        <DialogHeader className="px-4 sm:px-8 py-4 sm:py-6 pr-14 sm:pr-16 border-b bg-white dark:bg-gray-900/50 backdrop-blur-xl shrink-0 flex flex-row flex-wrap items-center justify-between gap-x-6 gap-y-3 text-left">
          <div className="space-y-1 flex-1 basis-60 min-w-0">
            <DialogTitle className="text-xl sm:text-2xl font-bold leading-tight tracking-tight text-gray-900 dark:text-white [overflow-wrap:anywhere]">
              Select Inventory Assets
            </DialogTitle>
            <DialogDescription className="text-sm text-gray-500 dark:text-gray-400">
              Browse the inventory below and select vehicles to attach to this appointment.
            </DialogDescription>
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <Badge variant="secondary" className="px-3.5 py-1.5 text-xs rounded-full font-bold">
              {selectedVehicles.length} Selected
            </Badge>
            <Button
              size="sm"
              className="bg-green-500 hover:bg-green-600 text-white font-bold px-6 py-5 rounded-xl shadow-md transition-all"
              onClick={handleSaveSelection}
            >
              Confirm Selection
            </Button>
          </div>
        </DialogHeader>

        {/* Outer Content Body Area */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-8 modal-scrollbar bg-gray-50/50 dark:bg-black/10 flex flex-col gap-4 sm:gap-6 justify-start">
          <div className="w-full bg-white dark:bg-gray-900 p-3 sm:p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800 shrink-0">
            <InventoryFilters
              filters={vehicleFilters}
              onFilterChange={(k, v) => changeFilters({ [k]: v })}
              onBulkFilterChange={changeFilters}
              onClearFilters={() => changeFilters({ ...createVehicleFilters(), search })}
            />
          </div>

          {error && (
            <Alert variant="destructive" className="rounded-xl py-3 border-2 shrink-0">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="font-semibold text-xs">
                {userErrorMessage(error, "load your inventory")}
                <Button type="button" variant="outline" size="sm" className="mt-2 h-11 sm:h-8" disabled={isFetching} onClick={() => void refetch()}>
                  {isFetching ? "Trying again…" : "Try again"}
                </Button>
              </AlertDescription>
            </Alert>
          )}

          <div className="flex-1 w-full pt-2">
            {isLoading || isPlaceholderData ? (
              <div className="vpm-vehicle-grid" role="status" aria-label="Loading cars">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="vpm-h-gallery-card bg-muted/20 animate-pulse border-dashed" />
                ))}
              </div>
            ) : vehicles.length > 0 ? (
              <div className="vpm-vehicle-grid">
                {vehicles.map((vehicle) => {
                  const isSelected = selectedVehicles.some((v) => v.id === vehicle.id);
                  const isPending = vehicle.status?.toLowerCase() === 'pending' || vehicle.status?.toLowerCase() === 'sale pending';

                  const calculatedMonthlyEstimate = vehicle.price ? Math.round((vehicle.price * 0.018) + 45) : 345;

                  return (
                    <div
                      key={vehicle.id}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      onClick={() => toggleVehicleSelection(vehicle)}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter" && event.key !== " ") return;
                        event.preventDefault();
                        toggleVehicleSelection(vehicle);
                      }}
                      className={`vpm-h-gallery-card group cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-500 ${isSelected ? "is-selected" : ""}`}
                    >
                      {/* Thumbnail Image frame */}
                      <div className="vpm-thumb-wrapper-frame">
                        {vehicle.image ? (
                          <img src={vehicle.image} alt="" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-gray-300 bg-gray-100 dark:bg-gray-900">
                            <Car className="h-4 w-4 stroke-[1.5]" />
                          </div>
                        )}

                        {isSelected && (
                          <div className="absolute top-2 right-2 bg-emerald-500 text-white p-0.5 rounded-full shadow-lg z-20">
                            <Check className="h-3 w-3 stroke-[3.5]" />
                          </div>
                        )}

                        {isPending && <div className="vpm-pending-label">Sale Pending</div>}

                        <div className="vpm-location-overlay-text">
                          {vehicle.location || "OREM"}
                        </div>

                        <div className="vpm-split-marketing-tags">
                          <div>Home Delivery</div>
                          <div>Online Financing</div>
                        </div>
                      </div>

                      {/* Info Pane Details */}
                      <div className="vpm-details-data-pane">
                        <div className="vpm-headline-row">
                          <div className="min-w-0">
                            <div className="vpm-vehicle-heading [overflow-wrap:anywhere]">
                              {vehicle.year} {vehicle.make} {vehicle.model}
                            </div>
                            <div className="vpm-vehicle-sub-trim [overflow-wrap:anywhere]">
                              {vehicle.trim || "A-SPEC"}
                            </div>
                          </div>

                          <div className="vpm-pricing-wrapper-block shrink-0">
                            <span className="vpm-price-value-text">${calculatedMonthlyEstimate}</span>
                            <span className="text-[11px] font-bold text-slate-400">/mo</span>
                            <Info size={12} className="text-slate-400 ml-0.5" />
                          </div>
                        </div>

                        <div className="vpm-specs-dense-grid">
                          <span>Mileage: {vehicle.mileage?.toLocaleString() || "0"}</span>
                          <span>|</span>
                          <span>Stock #: {vehicle.stockNumber || "M21704"}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : error ? null : (
              <div className="w-full text-center py-12 border border-dashed rounded-2xl bg-muted/10 space-y-1" role="status">
                <Car className="h-10 w-10 mx-auto opacity-20 text-muted-foreground" />
                <p className="text-sm font-medium text-gray-500 dark:text-gray-400">No cars match your search and filters.</p>
              </div>
            )}
          </div>
        </div>

        {/* Modal Pagination Footer Controls Row */}
        <div className="px-4 sm:px-8 py-3 sm:py-5 border-t bg-card flex flex-col sm:flex-row gap-3 sm:gap-4 justify-between items-center shrink-0">
          <div className="w-full min-w-0 sm:w-auto">
            {vehicleTotal > 0 && (
              <InventoryPagination
                currentPage={currentPage}
                totalPages={vehicleTotalPages}
                onPageChange={setVehiclePage}
                limit={CARS_PER_PAGE}
                totalCount={vehicleTotal}
              />
            )}
          </div>
          <Button variant="outline" size="sm" className="hidden sm:inline-flex text-xs h-8 px-5 rounded-xl" onClick={() => onOpenChange(false)}>
            Close View
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}