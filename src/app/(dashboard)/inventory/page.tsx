"use client";

import * as React from "react";
import { usePreparedInventoryPhotos } from "@/hooks/usePreparedInventoryPhotos";
import { Archive, Car, Loader2, Package, RefreshCw } from "lucide-react";
import { CarInventoryCard, preloadInventoryVehicleImages } from "@/components/car-inventory-card";
import { PremiumVehicleCard } from "@/components/customer/PremiumVehicleCard";
import { DeferredInventoryModal } from "@/components/inventory/DeferredInventoryModal";
import { VehicleVideoDialog } from "@/components/inventory/VehicleVideoDialog";
import { VehicleShippingTag } from "@/components/inventory/VehicleShippingTag";
import { VehicleStatusControl } from "@/components/inventory/VehicleStatusControl";
import { PlanListingNotice, PlanWaitingTag, usePlanListings } from "@/components/inventory/PlanListingNotice";
import { waitingForPlan } from "@/lib/plan-features";
import { isVehicleOnTheWay } from "@/lib/vehicle-status";
import { getVehicleShipping } from "@/lib/api/vehicleShipping";
import { checkableVins, inventoryShippingStates, type VehicleShippingResult } from "@/lib/vehicle-shipping";
import { toast } from "@/lib/readable-toast";
import { Button } from "@/components/ui/button";
import type { Vehicle, ShippingQuoteFormData } from "@/types/inventory";
import { matchesInventorySearch } from "@/lib/inventory-search";
import { INVENTORY_VERSION_URL, inventoryUnchanged, inventoryVersionOf } from "@/lib/inventory-version";
import { apiClient } from "@/lib/api-client";
import { AxiosError } from "axios";
import { userErrorMessage } from "@/lib/user-error";
import { ShopInventoryFilters } from "@/components/shop-inventory-filters";
import { InventoryPagination } from "@/components/inventory-pagination";
import { useAuth } from "@/providers/AuthProvider";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useInventoryActions } from "@/hooks/useInventoryActions";
import { useOrg } from "@/hooks/useOrg";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import { useInventoryViewPreference } from "@/hooks/useInventoryViewPreference";
import { InventoryQuickFilters } from "@/components/inventory/InventoryQuickFilters";
import { facetKey, matchesInventorySheetFilters, photoCountOf, readInventoryFilters } from "@/lib/inventory-filters";
import { InventoryStaffBoard } from "@/components/inventory/InventoryStaffBoard";
import { InventorySummaryStrip } from "@/components/inventory/InventorySummaryStrip";
import { InventoryStartDealDialog } from "@/components/inventory/InventoryStartDealDialog";
import {
  InventoryHoldDialog,
  InventoryLeadsSheet,
  InventoryShareDialog,
  InventoryTransferDialog,
} from "@/components/inventory/InventoryWorkDialogs";
import { fetchVehicleLeadSummaries } from "@/lib/inventory-leads";
import {
  matchesAgingBucket,
  matchesHasLeads,
  matchesPriceChip,
  matchesWorkStatus,
} from "@/lib/inventory-workbench";

const ShippingQuoteModal = React.lazy(() => import("@/components/shipping-quote-modal").then((m) => ({ default: m.ShippingQuoteModal })));
const VehicleDetailsModal = React.lazy(() => import("@/components/vehicle-details-modal").then((m) => ({ default: m.VehicleDetailsModal })));
const VehicleInquiryModal = React.lazy(() => import("@/components/vehicle-inquiry-modal").then((m) => ({ default: m.VehicleInquiryModal })));
const FinanceApplicationModal = React.lazy(() => import("@/components/finance-application-modal").then((m) => ({ default: m.FinanceApplicationModal })));

function vehiclesFromInventoryResponse(payload: unknown): Vehicle[] {
  const responseData = (payload as { data?: unknown } | null)?.data ?? payload;
  if (Array.isArray(responseData)) return responseData as Vehicle[];
  if (Array.isArray((responseData as { vehicles?: unknown })?.vehicles)) {
    return (responseData as { vehicles: Vehicle[] }).vehicles;
  }
  if (Array.isArray((responseData as { data?: { vehicles?: unknown } })?.data?.vehicles)) {
    return (responseData as { data: { vehicles: Vehicle[] } }).data.vehicles;
  }
  return [];
}

function filterInventoryVehicles(allVehicles: Vehicle[], filters: any, debouncedSearch: string, metricsReady: boolean) {
    return allVehicles.filter((vehicle) => {
      if (!matchesInventorySearch(vehicle, debouncedSearch)) return false;

      if (filters.make && facetKey(vehicle.make) !== facetKey(filters.make)) {
        return false;
      }

      if (filters.model && facetKey(vehicle.model) !== facetKey(filters.model)) {
        return false;
      }

      if (
        filters.status &&
        filters.status !== "all" &&
        vehicle.status !== filters.status
      ) {
        return false;
      }

      if (filters.year && vehicle.year !== Number(filters.year)) return false;

      if (filters.bodyStyle && facetKey(vehicle.bodyStyle) !== facetKey(filters.bodyStyle)) {
        return false;
      }

      if (filters.location) {
        const location = vehicle.location?.toLowerCase() ?? "";
        if (!location.includes(String(filters.location).toLowerCase())) {
          return false;
        }
      }

      if (
        filters.minPrice !== undefined &&
        (vehicle.price ?? 0) < Number(filters.minPrice)
      ) {
        return false;
      }

      if (
        filters.maxPrice !== undefined &&
        (vehicle.price ?? 0) > Number(filters.maxPrice)
      ) {
        return false;
      }

      if (
        filters.minMileage !== undefined &&
        (vehicle.mileage ?? 0) < Number(filters.minMileage)
      ) {
        return false;
      }

      if (
        filters.maxMileage !== undefined &&
        (vehicle.mileage ?? 0) > Number(filters.maxMileage)
      ) {
        return false;
      }

      if (!matchesPriceUpdatedFilter(vehicle, filters.priceUpdated)) {
        return false;
      }

      if (filters.highDemand && metricsReady && (vehicle.leadCount ?? 0) < 1) {
        return false;
      }

      if (
        filters.lowPerforming &&
        metricsReady &&
        !((vehicle.leadCount ?? 0) === 0 && (vehicle.daysOnLot ?? 0) >= 30)
      ) {
        return false;
      }

      if (!matchesHasLeads(vehicle, filters.hasLeads, metricsReady)) {
        return false;
      }

      if (!matchesAgingBucket(vehicle, filters.aging)) {
        return false;
      }

      if (!matchesPriceChip(vehicle, filters.priceChip)) {
        return false;
      }

      if (!matchesWorkStatus(vehicle, filters.workStatus)) {
        return false;
      }

      if (!matchesInventorySheetFilters(vehicle, filters, metricsReady)) {
        return false;
      }

      return true;
    });
}

type InventoryView = "active" | "archived";

/** How often an open Inventory page picks up changes other staff make. */
const INVENTORY_REFRESH_MS = 2 * 60_000;

type SortOption =
  | "price-asc"
  | "price-desc"
  | "mileage-asc"
  | "mileage-desc"
  | "year-desc"
  | "createdAt-desc"
  | "year-asc"
  | "make-asc"
  | "make-desc"
  | "model-asc"
  | "model-desc"
  | "stockNumber-asc"
  | "stockNumber-desc"
  | "location-asc"
  | "location-desc"
  | "age-asc"
  | "age-desc"
  | "status-asc"
  | "status-desc"
  | "created-asc"
  | "created-desc"
  | "recent-asc"
  | "recent-desc"
  | "cost-asc"
  | "cost-desc"
  | "demand-desc"
  | "demand-asc"
  | "low-performing-desc"
  | "priceUpdated-desc"
  | "priceUpdated-asc"
  | "photos-asc"
  | "photos-desc";

const INVENTORY_SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: "stockNumber-asc", label: "Stock #" },
  { value: "stockNumber-desc", label: "Stock # reverse" },
  { value: "year-desc", label: "Year: Newest" },
  { value: "year-asc", label: "Year: Oldest" },
  { value: "make-asc", label: "Make (A-Z)" },
  { value: "make-desc", label: "Make (Z-A)" },
  { value: "location-asc", label: "Lot (A-Z)" },
  { value: "location-desc", label: "Lot (Z-A)" },
  { value: "mileage-asc", label: "Mileage: Low to High" },
  { value: "mileage-desc", label: "Mileage: High to Low" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "age-asc", label: "Newest on Lot" },
  { value: "age-desc", label: "Oldest on Lot" },
  { value: "photos-desc", label: "Most photos" },
  { value: "photos-asc", label: "Fewest photos" },
  { value: "created-desc", label: "Recently Added" },
  { value: "priceUpdated-desc", label: "Price Updated: Newest" },
  { value: "priceUpdated-asc", label: "Price Updated: Oldest" },
  { value: "demand-desc", label: "Most leads" },
  { value: "demand-asc", label: "Fewest leads" },
  { value: "low-performing-desc", label: "Low Performing" },
];

function compareText(a?: string, b?: string) {
  const left = a?.trim();
  const right = b?.trim();
  if (!left && !right) return 0;
  if (!left) return 1;
  if (!right) return -1;
  return left.localeCompare(right, undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

function compareNumber(a?: number, b?: number) {
  const left = Number.isFinite(a) ? a! : undefined;
  const right = Number.isFinite(b) ? b! : undefined;
  if (left === undefined && right === undefined) return 0;
  if (left === undefined) return 1;
  if (right === undefined) return -1;
  return left - right;
}

function compareDate(a?: string, b?: string) {
  const left = a ? Date.parse(a) : Number.NaN;
  const right = b ? Date.parse(b) : Number.NaN;
  const validLeft = Number.isFinite(left);
  const validRight = Number.isFinite(right);
  if (!validLeft && !validRight) return 0;
  if (!validLeft) return 1;
  if (!validRight) return -1;
  return left - right;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function priceUpdateAgeDays(vehicle: Vehicle) {
  if (!vehicle.priceUpdatedAt) return Number.POSITIVE_INFINITY;

  const updatedAt = Date.parse(vehicle.priceUpdatedAt);
  if (!Number.isFinite(updatedAt)) return Number.POSITIVE_INFINITY;

  return Math.max(0, Math.floor((Date.now() - updatedAt) / DAY_MS));
}

function matchesPriceUpdatedFilter(vehicle: Vehicle, filterValue?: string) {
  if (!filterValue || filterValue === "all") return true;

  const ageDays = priceUpdateAgeDays(vehicle);
  if (!Number.isFinite(ageDays)) return false;

  switch (filterValue) {
    case "today":
      return ageDays < 1;
    case "last7":
      return ageDays <= 7;
    case "last14":
      return ageDays <= 14;
    case "last30":
      return ageDays <= 30;
    case "stale30":
      return ageDays >= 30;
    case "stale60":
      return ageDays >= 60;
    case "stale90":
      return ageDays >= 90;
    default:
      return true;
  }
}

function stableVehicleTieBreak(a: Vehicle, b: Vehicle) {
  return (
    compareText(a.make, b.make) ||
    compareText(a.model, b.model) ||
    compareText(a.stockNumber, b.stockNumber) ||
    compareText(a.id, b.id)
  );
}

function sortInventoryVehicles(
  items: Vehicle[],
  sortBy: string,
  sortOrder: string,
) {
  const direction = sortOrder === "asc" ? 1 : -1;

  return [...items].sort((a, b) => {
    let result = 0;

    switch (sortBy) {
      case "price":
        result = compareNumber(a.price, b.price);
        break;
      case "mileage":
        result = compareNumber(a.mileage, b.mileage);
        break;
      case "year":
        result = compareNumber(a.year, b.year);
        break;
      case "make":
        result = compareText(a.make, b.make) || compareText(a.model, b.model);
        break;
      case "model":
        result = compareText(a.model, b.model);
        break;
      case "stockNumber":
        result = compareText(a.stockNumber, b.stockNumber);
        break;
      case "location":
        result = compareText(a.location, b.location);
        break;
      case "age":
        // "Newest on Lot" / "Oldest on Lot" is based on Suprah's existing
        // daysOnLot operational field. DealersCloud does not provide a
        // vehicle-age column in the current feed, so do not mix meanings.
        result = compareNumber(a.daysOnLot, b.daysOnLot);
        break;
      case "status":
        result = compareText(a.status, b.status);
        break;
      case "cost":
        result = compareNumber(a.cost, b.cost);
        break;
      case "created":
      case "createdAt":
      case "recent":
        result = compareDate(a.dateAdded, b.dateAdded);
        break;
      case "priceUpdated":
        result = compareDate(a.priceUpdatedAt, b.priceUpdatedAt);
        break;
      case "photos":
        result = compareNumber(photoCountOf(a), photoCountOf(b));
        break;
      case "demand":
        result = compareNumber(a.leadCount ?? 0, b.leadCount ?? 0);
        break;
      case "low-performing": {
        // Match the backend definition: oldest vehicles first, then the fewest
        // inquiries. This is intentionally independent from sortOrder.
        const daysResult = compareNumber(b.daysOnLot, a.daysOnLot);
        if (daysResult !== 0) return daysResult;
        const leadResult = compareNumber(a.leadCount ?? 0, b.leadCount ?? 0);
        return leadResult || stableVehicleTieBreak(a, b);
      }
      default:
        result = compareText(a.make, b.make) || compareText(a.model, b.model);
        break;
    }

    return result === 0
      ? stableVehicleTieBreak(a, b)
      : result * direction;
  });
}


function InventoryInitialLoadingState() {
  const [takingLonger, setTakingLonger] = React.useState(false);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setTakingLonger(true), 3500);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      className="space-y-3 sm:space-y-4"
      role="status"
      aria-live="polite"
      aria-label="Loading inventory"
    >
      <div className="flex items-start gap-3 rounded-2xl border border-primary/15 bg-primary/5 px-3 py-3 sm:px-4">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-background/70">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-black text-foreground">
            {takingLonger ? "Still preparing inventory" : "Preparing inventory"}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            {takingLonger
              ? "The latest vehicle sync is taking a little longer than usual. Results will appear automatically when ready."
              : "Fetching the latest vehicle records. Vehicle details will appear as soon as they are ready."}
          </p>
        </div>
      </div>

      {/* Mobile: use compact result-shaped placeholders so loading does not
          consume an entire screen with one oversized empty card. */}
      <div className="space-y-2 md:hidden" aria-hidden="true">
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="flex min-h-25 overflow-hidden rounded-2xl border border-border/50 bg-card"
          >
            <div className="w-28 shrink-0 animate-pulse bg-muted/70 dark:bg-zinc-900" />
            <div className="flex min-w-0 flex-1 flex-col justify-center gap-2 px-3 py-3">
              <div className="h-3.5 w-3/4 animate-pulse rounded-md bg-muted" />
              <div className="h-3 w-1/2 animate-pulse rounded-md bg-muted/70" />
              <div className="flex gap-2 pt-1">
                <div className="h-7 w-20 animate-pulse rounded-lg bg-muted/55" />
                <div className="h-7 w-16 animate-pulse rounded-lg bg-muted/55" />
              </div>
            </div>
            <div className="flex w-20 shrink-0 items-center justify-center px-2">
              <div className="h-4 w-14 animate-pulse rounded-md bg-muted/70" />
            </div>
          </div>
        ))}
      </div>

      {/* Desktop/tablet: preserve the card-shaped first-row preview. */}
      <div className="hidden gap-4 md:grid md:grid-cols-[repeat(auto-fill,minmax(max(17rem,calc((100%_-_4.5rem)/4_-_1px)),1fr))] sm:gap-6" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="overflow-hidden rounded-2xl border border-border/50 bg-card"
          >
            <div className="aspect-16/10 animate-pulse bg-muted/70 dark:bg-zinc-900" />
            <div className="space-y-3 p-4">
              <div className="h-4 w-2/3 animate-pulse rounded-md bg-muted" />
              <div className="h-3 w-1/2 animate-pulse rounded-md bg-muted/70" />
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="h-9 animate-pulse rounded-xl bg-muted/55" />
                <div className="h-9 animate-pulse rounded-xl bg-muted/55" />
                <div className="h-9 animate-pulse rounded-xl bg-muted/55" />
              </div>
              <div className="h-12 animate-pulse rounded-xl bg-muted/65" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function InventoryContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { getToken } = useAuth();
  const { isCustomer, userRole } = useOrg();
  const isStaff = !isCustomer;
  const showCost = userRole === "admin" || userRole === "super_admin";
  const isMobile = useIsMobile();
  // Staff only (2026-11-28): the cars the dealership's plan doesn't show customers yet.
  const planListings = usePlanListings(!isCustomer);
  const cappedListings = isCustomer ? null : planListings.data ?? null;

  // Keep the complete filtered inventory in memory. Sorting and pagination are
  // derived locally, so choosing a sort option never performs a second request
  // and never replaces the grid with another server response.
  const [allVehicles, setAllVehicles] = React.useState<Vehicle[]>([]);
  const [isInitialLoading, setIsInitialLoading] = React.useState(true);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [pendingInventoryView, setPendingInventoryView] = React.useState<InventoryView | null>(null);
  const requestSequenceRef = React.useRef(0);
  const viewSwitchSequenceRef = React.useRef(0);
  React.useEffect(() => () => { viewSwitchSequenceRef.current += 1; }, []);
  const requestControllerRef = React.useRef<AbortController | null>(null);
  const hasLoadedOnceRef = React.useRef(false);
  // Preserve each dataset independently. This prevents the Active ↔ Archive/Sold
  // switch from blanking the vehicle area while a different dataset is fetched.
  const inventoryViewCacheRef = React.useRef<Record<InventoryView, Vehicle[] | null>>({
    active: null,
    archived: null,
  });
  // The "has anything changed?" stamp each downloaded list came with, and the
  // one for the cars on screen in each view (see inventory-version).
  const downloadedVersionsRef = React.useRef(new WeakMap<Vehicle[], string>());
  const shownVersionRef = React.useRef<Record<InventoryView, string | null>>({
    active: null,
    archived: null,
  });
  const inventoryViewRequestRef = React.useRef<
    Record<InventoryView, Promise<Vehicle[]> | null>
  >({ active: null, archived: null });
  const skipNextInventoryViewFetchRef = React.useRef<InventoryView | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [shippingRates, setShippingRates] = React.useState<Record<string, number>>({});
  const [viewMode, setViewMode] = useInventoryViewPreference("grid", {
    scope: isCustomer ? "shop" : "staff",
  });

  // Active inventory vs Archive/Sold. Archived vehicles are the ones no
  // longer present in the latest confirmed FTP upload — kept with full
  // history and browsable through this dedicated view.
  const [inventoryView, setInventoryView] = React.useState<InventoryView>(
    searchParams.get("view") === "archived" ? "archived" : "active",
  );

  const {
    selectedVehicle,
    openModals,
    setDetailsOpen,
    setInquiryOpen,
    setFinanceOpen,
    setShippingOpen,
    setVideoOpen,
    handleVehicleClick,
    handleCheckAvailability,
    handleApplyNow,
    handleVideo,
    handleGetQuote,
  } = useInventoryActions();

  const [page, setPage] = React.useState(Number(searchParams.get("page")) || 1);
  const [limit, setLimit] = React.useState(Number(searchParams.get("limit")) || (isCustomer ? 12 : 24));
  const resultsTopRef = React.useRef<HTMLDivElement | null>(null);

  const [filters, setFilters] = React.useState<any>({
    search: searchParams.get("search") || "",
    make: searchParams.get("make") || undefined,
    model: searchParams.get("model") || undefined,
    status: searchParams.get("status") || "all",
    year: searchParams.get("year") ? Number(searchParams.get("year")) : undefined,
    priceUpdated: searchParams.get("priceUpdated") || "all",
    highDemand: searchParams.get("highDemand") === "true" ? true : undefined,
    lowPerforming: searchParams.get("lowPerforming") === "true" ? true : undefined,
    ...readInventoryFilters(searchParams),
    sortBy: searchParams.get("sortBy") || "make",
    sortOrder: searchParams.get("sortOrder") || "asc",
  });

  const [debouncedSearch, setDebouncedSearch] = React.useState(filters.search);
  const [metricsReady, setMetricsReady] = React.useState(false);
  const [leadSummariesReady, setLeadSummariesReady] = React.useState(false);
  const [leadSummaryEpoch, setLeadSummaryEpoch] = React.useState(0);
  const leadSummariesAvailableRef = React.useRef(false);
  const leadSummariesStatusRef = React.useRef<"pending" | "available" | "missing">("pending");
  const metricsCountsRef = React.useRef<Map<string, number> | null>(null);
  const metricsRequestRef = React.useRef<
    Promise<Map<string, number> | null> | null
  >(null);
  const sortRequestRef = React.useRef(0);
  const [pendingSortValue, setPendingSortValue] =
    React.useState<SortOption | null>(null);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(filters.search), 250);
    return () => window.clearTimeout(timer);
  }, [filters.search]);

  const fetchVehicleDataset = React.useCallback(
    async (view: InventoryView, signal?: AbortSignal): Promise<Vehicle[]> => {
      const token = await getToken();
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      const response = await apiClient.get("/api/vehicles", {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          // Load one complete dataset without the expensive lead-count lookup.
          // Normal filtering, sorting, and pagination remain local.
          all: "true",
          sortBy: "make",
          sortOrder: "asc",
          ...(view === "archived" ? { archived: "true" } : {}),
        },
        signal,
        timeout: 15000,
      });

      const vehicles = vehiclesFromInventoryResponse(response.data);
      const responseData = response.data?.data ?? response.data;
      const version = inventoryVersionOf(responseData);
      if (version) downloadedVersionsRef.current.set(vehicles, version);
      return vehicles;
    },
    [getToken],
  );

  // First paint: one page of cards, without waiting for the full `all=true`
  // download. The complete dataset still loads next so local filter/sort stay
  // correct.
  const fetchVehiclePreview = React.useCallback(
    async (view: InventoryView, pageSize: number, signal?: AbortSignal): Promise<Vehicle[]> => {
      const token = await getToken();
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      const response = await apiClient.get("/api/vehicles", {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          page: "1",
          limit: String(Math.max(1, pageSize)),
          sortBy: "make",
          sortOrder: "asc",
          ...(view === "archived" ? { archived: "true" } : {}),
        },
        signal,
        timeout: 15000,
      });
      return vehiclesFromInventoryResponse(response.data);
    },
    [getToken],
  );

  // The current stamp for a view, or null when it can't be read.
  const fetchInventoryVersion = React.useCallback(
    async (view: InventoryView): Promise<string | null> => {
      try {
        const token = await getToken();
        const response = await apiClient.get(INVENTORY_VERSION_URL, {
          headers: { Authorization: `Bearer ${token}` },
          params: view === "archived" ? { archived: "true" } : {},
          timeout: 10000,
        });
        return inventoryVersionOf(response.data?.data ?? response.data);
      } catch {
        return null;
      }
    },
    [getToken],
  );

  const requestVehicleDataset = React.useCallback(
    (view: InventoryView) => {
      const cached = inventoryViewCacheRef.current[view];
      if (cached) return Promise.resolve(cached);

      const existing = inventoryViewRequestRef.current[view];
      if (existing) return existing;

      const task = fetchVehicleDataset(view)
        .then((vehicles) => {
          inventoryViewCacheRef.current[view] = vehicles;
          return vehicles;
        })
        .finally(() => {
          inventoryViewRequestRef.current[view] = null;
        });

      inventoryViewRequestRef.current[view] = task;
      return task;
    },
    [fetchVehicleDataset],
  );

  const fetchVehicles = React.useCallback(
    async (showInitialLoader = false) => {
      const requestSequence = ++requestSequenceRef.current;
      requestControllerRef.current?.abort();

      const controller = new AbortController();
      requestControllerRef.current = controller;

      if (showInitialLoader && !hasLoadedOnceRef.current) {
        setIsInitialLoading(true);
      } else {
        setIsRefreshing(true);
      }
      setError(null);

      try {
        if (showInitialLoader && !hasLoadedOnceRef.current) {
          try {
            const preview = await fetchVehiclePreview(inventoryView, limit, controller.signal);
            if (requestSequence === requestSequenceRef.current && preview.length > 0) {
              setAllVehicles(preview);
              setIsInitialLoading(false);
            }
          } catch (previewError) {
            const axiosPreview = previewError as AxiosError;
            if (axiosPreview.code === "ERR_CANCELED" || controller.signal.aborted) return;
          }
        }

        const vehiclesFromResponse = await fetchVehicleDataset(
          inventoryView,
          controller.signal,
        );

        if (requestSequence !== requestSequenceRef.current) return;

        inventoryViewCacheRef.current[inventoryView] = vehiclesFromResponse;
        shownVersionRef.current[inventoryView] =
          downloadedVersionsRef.current.get(vehiclesFromResponse) ?? null;
        setAllVehicles(vehiclesFromResponse);
        if (isStaff) {
          setLeadSummariesReady(false);
          leadSummariesAvailableRef.current = false;
          leadSummariesStatusRef.current = "pending";
          metricsCountsRef.current = null;
          setLeadSummaryEpoch((value) => value + 1);
        }
        hasLoadedOnceRef.current = true;
      } catch (err) {
        const axiosError = err as AxiosError;

        if (
          axiosError.code === "ERR_CANCELED" ||
          controller.signal.aborted ||
          requestSequence !== requestSequenceRef.current
        ) {
          return;
        }

        console.error("[Inventory] Error fetching vehicles:", err);
        // The server's own message when there is one; otherwise plain words
        // instead of technical text such as "Network Error".
        setError(userErrorMessage(err, "load your inventory"));
      } finally {
        if (requestSequence === requestSequenceRef.current) {
          setIsInitialLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [fetchVehicleDataset, fetchVehiclePreview, inventoryView, isStaff, limit],
  );

  // Demand metrics are the only expensive part of the backend inventory query.
  // Fetch them separately and merge only `leadCount` into the existing vehicle
  // objects. This keeps the first render and every normal filter/sort action
  // independent from that lookup.
  const fetchDemandMetrics = React.useCallback(async () => {
    if (metricsReady) return null;
    if (metricsRequestRef.current) return metricsRequestRef.current;

    const task = (async (): Promise<Map<string, number> | null> => {
      try {
        const token = await getToken();
        const response = await apiClient.get("/api/vehicles", {
          headers: { Authorization: `Bearer ${token}` },
          params: {
            all: "true",
            includeMetrics: "true",
            metricsOnly: "true",
            sortBy: "make",
            sortOrder: "asc",
          },
          timeout: 20000,
        });

        const responseData = response.data?.data ?? response.data;
        const metricVehicles: Vehicle[] = Array.isArray(responseData?.vehicles)
          ? responseData.vehicles
          : [];

        const counts = new Map(
          metricVehicles.map((vehicle) => [vehicle.id, vehicle.leadCount ?? 0]),
        );
        metricsCountsRef.current = counts;

        // Staff counts stay hidden until lead-summaries settles. The VIN-only
        // metrics count is applied only after that endpoint 404s.
        if (!isStaff || leadSummariesStatusRef.current === "missing") {
          setAllVehicles((current) =>
            current.map((vehicle) => {
              if (leadSummariesAvailableRef.current) return vehicle;
              const leadCount = counts.get(vehicle.id);
              if (leadCount === undefined || vehicle.leadCount === leadCount) {
                return vehicle;
              }
              return { ...vehicle, leadCount };
            }),
          );
        }
        setMetricsReady(true);
        if (isStaff && leadSummariesStatusRef.current === "missing") setLeadSummariesReady(true);
        return counts;
      } catch (err) {
        console.warn("[Inventory] Demand metrics prefetch failed:", err);
        return null;
      } finally {
        metricsRequestRef.current = null;
      }
    })();

    metricsRequestRef.current = task;
    return task;
  }, [getToken, isStaff, metricsReady]);

  React.useEffect(() => {
    // A view switch that already fetched or restored its target dataset should
    // not immediately trigger the same request a second time.
    if (skipNextInventoryViewFetchRef.current === inventoryView) {
      skipNextInventoryViewFetchRef.current = null;
      return;
    }

    void fetchVehicles(!hasLoadedOnceRef.current);
    return () => requestControllerRef.current?.abort();
  }, [fetchVehicles, inventoryView]);

  // Changes other staff make (a car sold, a new price, a new car) show without
  // a reload: a quiet refresh when this page comes back into view and every
  // two minutes while it's open. Filters, sorting and the page stay as they
  // are, and lead counts already loaded are kept.
  const quietRefreshRef = React.useRef(false);
  const refreshQuietly = React.useCallback(async () => {
    if (quietRefreshRef.current || !hasLoadedOnceRef.current || document.visibilityState !== "visible") return;
    quietRefreshRef.current = true;
    const sequence = requestSequenceRef.current;
    try {
      // Nothing added, removed or changed since the cars on screen: skip the
      // full download. The other view is fetched again when it's opened.
      const shown = shownVersionRef.current[inventoryView];
      if (shown) {
        const latest = await fetchInventoryVersion(inventoryView);
        if (sequence !== requestSequenceRef.current) return;
        if (inventoryUnchanged(shown, latest)) {
          for (const view of Object.keys(inventoryViewCacheRef.current) as InventoryView[]) {
            if (view !== inventoryView) inventoryViewCacheRef.current[view] = null;
          }
          return;
        }
      }

      const fresh = await fetchVehicleDataset(inventoryView);
      // The staff member changed view or reloaded meanwhile: theirs wins.
      if (sequence !== requestSequenceRef.current) return;
      shownVersionRef.current[inventoryView] = downloadedVersionsRef.current.get(fresh) ?? null;
      setAllVehicles((current) => {
        const leadCounts = new Map(current.map((vehicle) => [vehicle.id, vehicle.leadCount]));
        return fresh.map((vehicle) =>
          vehicle.leadCount === undefined && leadCounts.get(vehicle.id) !== undefined
            ? { ...vehicle, leadCount: leadCounts.get(vehicle.id) }
            : vehicle,
        );
      });
      // The other view (active or archived) is fetched again when it's opened.
      for (const view of Object.keys(inventoryViewCacheRef.current) as InventoryView[]) {
        if (view !== inventoryView) inventoryViewCacheRef.current[view] = null;
      }
    } catch {
      // Keep what's on screen; the next refresh tries again.
    } finally {
      quietRefreshRef.current = false;
    }
  }, [fetchInventoryVersion, fetchVehicleDataset, inventoryView]);

  React.useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshQuietly();
    };
    const timer = window.setInterval(() => void refreshQuietly(), INVENTORY_REFRESH_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refreshQuietly]);

  // Keep the currently rendered dataset warm, including later lead-count merges.
  React.useEffect(() => {
    if (!hasLoadedOnceRef.current || isInitialLoading) return;
    inventoryViewCacheRef.current[inventoryView] = allVehicles;
  }, [allVehicles, inventoryView, isInitialLoading]);

  // Prewarm the opposite dataset after the page becomes usable. In normal use,
  // the first Active ↔ Archive/Sold switch is therefore an immediate atomic swap
  // instead of a blank loading panel.
  React.useEffect(() => {
    if (!hasLoadedOnceRef.current || isInitialLoading) return;

    const oppositeView: InventoryView =
      inventoryView === "active" ? "archived" : "active";
    if (inventoryViewCacheRef.current[oppositeView]) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void requestVehicleDataset(oppositeView)
        .then((vehicles) => {
          if (!cancelled) inventoryViewCacheRef.current[oppositeView] = vehicles;
        })
        .catch(() => {
          // Background prewarming is optional; never disturb the visible view.
        });
    }, 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [allVehicles.length, inventoryView, isInitialLoading, requestVehicleDataset]);

  // Do not make demand metrics part of the critical page load. Warm them after
  // the inventory is already usable so "Most Inquiries" remains ready later.
  React.useEffect(() => {
    if (!hasLoadedOnceRef.current || metricsReady) return;
    // Demand metrics only apply to the active inventory view.
    if (inventoryView === "archived") return;

    let cancelled = false;
    const start = () => {
      if (!cancelled) void fetchDemandMetrics();
    };

    let idleId: number | undefined;
    const timeoutId = window.setTimeout(() => {
      if ("requestIdleCallback" in window) {
        idleId = (window as any).requestIdleCallback(start, { timeout: 2500 });
      } else {
        start();
      }
    }, isStaff ? 400 : 6000);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      if (idleId !== undefined && "cancelIdleCallback" in window) {
        (window as any).cancelIdleCallback(idleId);
      }
    };
  }, [allVehicles.length, fetchDemandMetrics, metricsReady, inventoryView, isStaff]);

  const filteredVehicles = React.useMemo(() => {
    return filterInventoryVehicles(allVehicles, filters, debouncedSearch, isStaff ? leadSummariesReady : metricsReady);
  }, [
    allVehicles,
    debouncedSearch,
    filters.make,
    filters.model,
    filters.status,
    filters.year,
    filters.bodyStyle,
    filters.location,
    filters.minPrice,
    filters.maxPrice,
    filters.minMileage,
    filters.maxMileage,
    filters.priceUpdated,
    filters.highDemand,
    filters.lowPerforming,
    filters.hasLeads,
    filters.aging,
    filters.priceChip,
    filters.workStatus,
    metricsReady,
    leadSummariesReady,
    isStaff,
  ]);

  const sortedVehicles = React.useMemo(
    () =>
      sortInventoryVehicles(
        filteredVehicles,
        filters.sortBy,
        filters.sortOrder,
      ),
    [filteredVehicles, filters.sortBy, filters.sortOrder],
  );

  const total = sortedVehicles.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const hasActiveResultFilters = React.useMemo(
    () =>
      Boolean(
        debouncedSearch.trim() ||
          filters.make ||
          filters.model ||
          (filters.status && filters.status !== "all") ||
          filters.year ||
          filters.minPrice !== undefined ||
          filters.maxPrice !== undefined ||
          filters.minMileage !== undefined ||
          filters.maxMileage !== undefined ||
          filters.bodyStyle ||
          filters.location ||
          (filters.priceUpdated && filters.priceUpdated !== "all") ||
          filters.highDemand ||
          filters.lowPerforming ||
          filters.hasLeads ||
          filters.aging ||
          filters.priceChip ||
          filters.workStatus,
      ),
    [
      debouncedSearch,
      filters.make,
      filters.model,
      filters.status,
      filters.year,
      filters.minPrice,
      filters.maxPrice,
      filters.minMileage,
      filters.maxMileage,
      filters.bodyStyle,
      filters.location,
      filters.priceUpdated,
      filters.highDemand,
      filters.lowPerforming,
      filters.hasLeads,
      filters.aging,
      filters.priceChip,
      filters.workStatus,
    ],
  );

  const noResultsDueToFilters =
    allVehicles.length > 0 && filteredVehicles.length === 0;

  const inventoryCountLabel = isInitialLoading
    ? "Loading inventory…"
    : hasActiveResultFilters
      ? `${total.toLocaleString()} ${total === 1 ? "match" : "matches"}`
      : inventoryView === "archived"
        ? `${total.toLocaleString()} archived`
        : `${total.toLocaleString()} ${total === 1 ? "vehicle" : "vehicles"}`;
  const visibleVehicles = React.useMemo(() => {
    const start = (page - 1) * limit;
    return sortedVehicles.slice(start, start + limit);
  }, [sortedVehicles, page, limit]);

  const preparedPhotos = usePreparedInventoryPhotos(visibleVehicles, `${inventoryView}:${viewMode}`);

  // Staff see which cars on this page are already on a live load or have a
  // shipping quote waiting, so nobody ships the same car twice. A failed
  // lookup just shows no tags.
  const [shippingResult, setShippingResult] = React.useState<VehicleShippingResult | null>(null);
  const shippingLookupKey = isCustomer
    ? "[]"
    : JSON.stringify(visibleVehicles.map((vehicle) => ({ id: vehicle.id, vin: vehicle.vin ?? "" })));
  React.useEffect(() => {
    const cars = JSON.parse(shippingLookupKey) as Array<{ id: string; vin: string }>;
    if (cars.length === 0) {
      setShippingResult(null);
      return;
    }
    const controller = new AbortController();
    getVehicleShipping(
      { vehicleIds: cars.map((car) => car.id), vins: checkableVins(cars.map((car) => car.vin)), quotes: true },
      { signal: controller.signal },
    )
      .then(setShippingResult)
      .catch((err) => {
        if (controller.signal.aborted) return;
        console.warn("Could not check which inventory cars are already being shipped", err);
        setShippingResult(null);
      });
    return () => controller.abort();
  }, [shippingLookupKey]);
  const shippingStates = React.useMemo(
    () => inventoryShippingStates(shippingResult, visibleVehicles),
    [shippingResult, visibleVehicles],
  );
  const leadSummaryIds = React.useMemo(
    () => allVehicles.map((vehicle) => vehicle.id).join(","),
    [allVehicles],
  );
  React.useEffect(() => {
    if (!isStaff || !leadSummaryIds) return;
    let cancelled = false;
    const ids = leadSummaryIds.split(",");
    void getToken().then(async (token) => {
      if (!token || cancelled) return;
      try {
        const summaries = await fetchVehicleLeadSummaries(ids, token);
        if (cancelled) return;
        if (!summaries.proposedAvailable) {
          // 404 only: keep the VIN-only metrics count as the fallback.
          leadSummariesAvailableRef.current = false;
          leadSummariesStatusRef.current = "missing";
          const counts = metricsCountsRef.current;
          if (counts) {
            setAllVehicles((current) =>
              current.map((vehicle) => {
                const leadCount = counts.get(vehicle.id);
                if (leadCount === undefined || vehicle.leadCount === leadCount) return vehicle;
                return { ...vehicle, leadCount };
              }),
            );
            setLeadSummariesReady(true);
          }
          return;
        }
        leadSummariesAvailableRef.current = true;
        leadSummariesStatusRef.current = "available";
        const byId = new Map(summaries.summaries.map((row) => [row.vehicleId, row]));
        setAllVehicles((current) =>
          current.map((vehicle) => {
            const summary = byId.get(vehicle.id);
            if (!summary) return { ...vehicle, leadCount: 0, newestLeadAt: null };
            return { ...vehicle, leadCount: summary.leadCount, newestLeadAt: summary.newestLeadAt };
          }),
        );
        setLeadSummariesReady(true);
        setMetricsReady(true);
      } catch {
        // A failed summaries request is not a 404, so do not switch to the VIN-only count.
      }
    });
    return () => {
      cancelled = true;
    };
  }, [getToken, inventoryView, isStaff, leadSummaryIds, leadSummaryEpoch]);

  const waitingIds = React.useMemo(
    () =>
      new Set(
        inventoryView === "active"
          ? visibleVehicles.filter((vehicle) => waitingForPlan(vehicle, cappedListings)).map((vehicle) => vehicle.id)
          : [],
      ),
    [cappedListings, inventoryView, visibleVehicles],
  );
  const withShippingTag = (vehicleId: string, card: React.ReactElement) => {
    const state = shippingStates.get(vehicleId);
    const waiting = waitingIds.has(vehicleId);
    if (!state && !waiting) return card;
    return (
      <div key={vehicleId} className="flex h-full min-w-0 flex-col gap-1.5">
        <div className="min-h-0 flex-1">{card}</div>
        {state ? <VehicleShippingTag state={state} /> : null}
        {waiting ? <PlanWaitingTag /> : null}
      </div>
    );
  };

  React.useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  // Keep filters/sort/page shareable without invoking a Next.js navigation.
  React.useEffect(() => {
    const params = new URLSearchParams();
    params.set("page", page.toString());
    params.set("limit", limit.toString());
    if (inventoryView === "archived") params.set("view", "archived");

    Object.keys(filters).forEach((key) => {
      const value = filters[key];
      if (value !== undefined && value !== "" && value !== "all") {
        params.set(key, String(value));
      }
    });

    const nextUrl = `${pathname}?${params.toString()}`;
    window.history.replaceState(window.history.state, "", nextUrl);
  }, [
    pathname,
    page,
    limit,
    inventoryView,
    filters,
  ]);

  const handleFilterChange = React.useCallback(
    (key: string, value: any) => {
      sortRequestRef.current += 1;
      setPendingSortValue(null);
      if (
        (key === "highDemand" || key === "lowPerforming" || key === "hasLeads" || value === "demand-desc") &&
        value &&
        !metricsReady
      ) {
        void fetchDemandMetrics();
      }

      setFilters((prev: any) => ({ ...prev, [key]: value }));
      setPage(1);
    },
    [fetchDemandMetrics, metricsReady],
  );

  const handleClearFilters = React.useCallback(() => {
    sortRequestRef.current += 1;
    setPendingSortValue(null);
    setFilters({
      search: "",
      make: undefined,
      model: undefined,
      status: "all",
      year: undefined,
      minPrice: undefined,
      maxPrice: undefined,
      minMileage: undefined,
      maxMileage: undefined,
      bodyStyle: undefined,
      location: undefined,
      priceUpdated: "all",
      highDemand: undefined,
      lowPerforming: undefined,
      hasLeads: undefined,
      aging: undefined,
      priceChip: undefined,
      workStatus: undefined,
      stock: undefined,
      vin: undefined,
      driveTrain: undefined,
      minYear: undefined,
      maxYear: undefined,
      agingMin: undefined,
      addedFrom: undefined,
      addedTo: undefined,
      priceStaleDays: undefined,
      minPhotos: undefined,
      noPhotos: undefined,
      sortBy: "make",
      sortOrder: "asc",
    });
    setPage(1);
  }, []);

  const handleViewChange = React.useCallback(
    (view: InventoryView) => {
      if (view === inventoryView || pendingInventoryView) return;
      const sequence = ++viewSwitchSequenceRef.current;
      sortRequestRef.current += 1;
      setPendingSortValue(null);
      // A refresh of the old view must not overwrite the destination dataset.
      requestSequenceRef.current += 1;
      requestControllerRef.current?.abort();
      setIsRefreshing(false);
      setPendingInventoryView(view);
      setError(null);

      void requestVehicleDataset(view)
        .then(async (vehicles) => {
          const matching = filterInventoryVehicles(vehicles, filters, debouncedSearch, false);
          const sorted = sortInventoryVehicles(matching, filters.sortBy, filters.sortOrder);
          await preloadInventoryVehicleImages(sorted.slice(0, Math.min(limit, 4)), 220);
          if (sequence !== viewSwitchSequenceRef.current) return;
          skipNextInventoryViewFetchRef.current = view;
          // A list downloaded for this switch has its own stamp; a list kept
          // from earlier keeps the stamp it was shown with.
          shownVersionRef.current[view] =
            downloadedVersionsRef.current.get(vehicles) ?? shownVersionRef.current[view];
          setAllVehicles(vehicles);
          if (isStaff) {
            setLeadSummariesReady(false);
            leadSummariesAvailableRef.current = false;
            leadSummariesStatusRef.current = "pending";
            metricsCountsRef.current = null;
            setLeadSummaryEpoch((value) => value + 1);
          }
          hasLoadedOnceRef.current = true;
          // Commit page, heading and data together, never reset the old list first.
          setPage(1);
          setMetricsReady(false);
          setLeadSummariesReady(false);
          leadSummariesAvailableRef.current = false;
          leadSummariesStatusRef.current = "pending";
          metricsCountsRef.current = null;
          setIsInitialLoading(false);
          setInventoryView(view);
        })
        .catch((err) => {
          if (sequence !== viewSwitchSequenceRef.current) return;
          setError(userErrorMessage(err, "switch the inventory view"));
        })
        .finally(() => {
          if (sequence === viewSwitchSequenceRef.current) setPendingInventoryView(null);
        });
    },
    [inventoryView, pendingInventoryView, requestVehicleDataset, filters, debouncedSearch, limit, isStaff],
  );

  const handleSortChange = React.useCallback(
    async (value: string) => {
      let sortBy = "createdAt";
      let sortOrder = "desc";
      let requiresMetrics = false;

      switch (value as SortOption) {
        case "price-asc": sortBy = "price"; sortOrder = "asc"; break;
        case "price-desc": sortBy = "price"; sortOrder = "desc"; break;
        case "mileage-asc": sortBy = "mileage"; sortOrder = "asc"; break;
        case "mileage-desc": sortBy = "mileage"; sortOrder = "desc"; break;
        case "year-desc": sortBy = "year"; sortOrder = "desc"; break;
        case "createdAt-desc": sortBy = "createdAt"; sortOrder = "desc"; break;
        case "year-asc": sortBy = "year"; sortOrder = "asc"; break;
        case "make-asc": sortBy = "make"; sortOrder = "asc"; break;
        case "make-desc": sortBy = "make"; sortOrder = "desc"; break;
        case "model-asc": sortBy = "model"; sortOrder = "asc"; break;
        case "model-desc": sortBy = "model"; sortOrder = "desc"; break;
        case "stockNumber-asc": sortBy = "stockNumber"; sortOrder = "asc"; break;
        case "stockNumber-desc": sortBy = "stockNumber"; sortOrder = "desc"; break;
        case "location-asc": sortBy = "location"; sortOrder = "asc"; break;
        case "location-desc": sortBy = "location"; sortOrder = "desc"; break;
        case "age-asc": sortBy = "age"; sortOrder = "asc"; break;
        case "age-desc": sortBy = "age"; sortOrder = "desc"; break;
        case "status-asc": sortBy = "status"; sortOrder = "asc"; break;
        case "status-desc": sortBy = "status"; sortOrder = "desc"; break;
        case "created-asc": sortBy = "created"; sortOrder = "asc"; break;
        case "created-desc": sortBy = "created"; sortOrder = "desc"; break;
        case "recent-asc": sortBy = "recent"; sortOrder = "asc"; break;
        case "recent-desc": sortBy = "recent"; sortOrder = "desc"; break;
        case "priceUpdated-desc": sortBy = "priceUpdated"; sortOrder = "desc"; break;
        case "priceUpdated-asc": sortBy = "priceUpdated"; sortOrder = "asc"; break;
        case "photos-asc": sortBy = "photos"; sortOrder = "asc"; break;
        case "photos-desc": sortBy = "photos"; sortOrder = "desc"; break;
        case "cost-asc": sortBy = "cost"; sortOrder = "asc"; break;
        case "cost-desc": sortBy = "cost"; sortOrder = "desc"; break;
        case "demand-asc":
          sortBy = "demand";
          sortOrder = "asc";
          requiresMetrics = true;
          break;
        case "demand-desc":
          sortBy = "demand";
          sortOrder = "desc";
          requiresMetrics = true;
          break;
        case "low-performing-desc":
          sortBy = "low-performing";
          sortOrder = "desc";
          requiresMetrics = true;
          break;
      }

      const requestId = ++sortRequestRef.current;
      setPendingSortValue(value as SortOption);

      try {
        // Demand-based sorts must not render once with zero/incomplete counts
        // and then reorder a second time when the metrics request finishes.
        if (requiresMetrics && !metricsReady) {
          await fetchDemandMetrics();
          if (requestId !== sortRequestRef.current) return;

        }

        // The shared result hook prepares photos once, for filters and sorts alike.
        if (requestId !== sortRequestRef.current) return;

        React.startTransition(() => {
          setFilters((prev: any) => ({ ...prev, sortBy, sortOrder }));
          setPage(1);
        });
      } finally {
        if (requestId === sortRequestRef.current) {
          setPendingSortValue(null);
        }
      }
    },
    [
      fetchDemandMetrics,
      metricsReady,
    ],
  );

  const currentSortValue = React.useMemo(() => {
    const value = `${filters.sortBy}-${filters.sortOrder}`;
    return [...INVENTORY_SORT_OPTIONS, { value: "cost-asc" }, { value: "cost-desc" }].some((option) => option.value === value)
      ? (value as SortOption)
      : "make-asc";
  }, [filters.sortBy, filters.sortOrder]);

  const displayedSortValue = pendingSortValue ?? currentSortValue;

  const handleCalculateQuote = async (formData: ShippingQuoteFormData) => {
    try {
      const token = await getToken();
      const response = await apiClient.post(
        "/api/quotes",
        {
          ...formData,
          toZip: formData.zipCode,
          toAddress: formData.fullAddress,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      const data = response.data?.data || response.data;
      if (formData.vehicleId) {
        setShippingRates((prev) => ({
          ...prev,
          [formData.vehicleId!]: data.rate,
        }));
      }

      const rate = Number(data?.rate);
      toast.success(
        Number.isFinite(rate)
          ? `Quote created. Estimated shipping: $${Math.round(rate).toLocaleString("en-US")}. You'll find it under Quotes in Transportation.`
          : "Quote created. You'll find it under Quotes in Transportation.",
      );
      setShippingOpen(false);
    } catch (error) {
      // The server says what to fix, for example a ZIP code it can't find.
      // The quote window shows it and keeps what was typed.
      throw new Error(userErrorMessage(error, "create this quote"));
    }
  };

  const handleCreateLoad = React.useCallback((vehicle: Vehicle) => {
    const params = new URLSearchParams();
    params.set("vin", vehicle.vin || "");
    params.set("make", vehicle.make || "");
    params.set("model", vehicle.model || "");
    params.set("year", vehicle.year?.toString() || "");
    params.set("location", vehicle.location || "");
    params.set("stockNumber", vehicle.stockNumber || "");

    router.push(`/transportation/create-load?${params.toString()}`);
  }, [router]);

  const [workVehicle, setWorkVehicle] = React.useState<Vehicle | null>(null);
  const [transferOpen, setTransferOpen] = React.useState(false);
  const [holdOpen, setHoldOpen] = React.useState(false);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [leadsOpen, setLeadsOpen] = React.useState(false);
  const [dealOpen, setDealOpen] = React.useState(false);

  const openWork = React.useCallback((vehicle: Vehicle, setter: (open: boolean) => void) => {
    setWorkVehicle(vehicle);
    setter(true);
  }, []);

  const staffActions = React.useMemo(
    () => ({
      onDetails: handleVehicleClick,
      onLeads: (vehicle: Vehicle) => openWork(vehicle, setLeadsOpen),
      onTransfer: (vehicle: Vehicle) => openWork(vehicle, setTransferOpen),
      onHold: (vehicle: Vehicle) => openWork(vehicle, setHoldOpen),
      onStartDeal: (vehicle: Vehicle) => openWork(vehicle, setDealOpen),
      onShare: (vehicle: Vehicle) => openWork(vehicle, setShareOpen),
      onCreateLoad: handleCreateLoad,
      onStatus: handleVehicleClick,
      onVideo: handleVideo,
      onApply: handleApplyNow,
    }),
    [handleApplyNow, handleCreateLoad, handleVehicleClick, handleVideo, openWork],
  );

  const handlePageChange = React.useCallback((nextPage: number) => {
    setPage(nextPage);
    window.requestAnimationFrame(() => {
      resultsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);

  const handleLimitChange = React.useCallback((nextLimit: number) => {
    setLimit(nextLimit);
    setPage(1);
    window.requestAnimationFrame(() => {
      resultsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);

  if (error && !hasLoadedOnceRef.current) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6 sm:p-8">
        <div className="text-center max-w-md">
          <div className="bg-destructive/10 border border-destructive/20 rounded-2xl p-6">
            <h2 className="text-lg sm:text-xl font-semibold text-destructive mb-2">
              Error Loading Inventory
            </h2>
            <p className="text-sm text-destructive/80 mb-4">{error}</p>
            <button
              onClick={() => fetchVehicles(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-destructive text-destructive-foreground rounded-xl hover:bg-destructive/90 transition-colors"
            >
              <RefreshCw className="h-4 w-4" /> Retry Loading
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-full w-full max-w-8xl flex-col gap-3 sm:gap-5 px-3 sm:px-4 py-3 sm:py-6">
      {/* ─── Header ──────────────────────────────────────────────── */}
      <div className="shrink-0">
        <div className="relative overflow-hidden rounded-2xl border border-border/40 bg-card dark:bg-zinc-900/60">
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-linear-to-r from-primary via-emerald-400 to-primary/0" />
          <div className="absolute -top-10 -right-10 h-52 w-52 rounded-full bg-primary/6 blur-3xl pointer-events-none" />

          <div className="relative px-3 py-2 sm:px-6 sm:py-5">
            <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-4">
              <div className="min-w-0 space-y-1.5 sm:space-y-2">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-60" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
                  </span>
                  <span className="text-[11px] font-black uppercase tracking-[0.25em] text-primary/80">
                    Dealership
                  </span>
                </div>

                <div>
                  <h1 className="text-lg xs:text-xl sm:text-3xl lg:text-4xl font-black tracking-tight leading-none text-foreground uppercase">
                    {inventoryView === "archived" ? (
                      <>Archive <span className="text-primary">/ Sold</span></>
                    ) : (
                      <>All <span className="text-primary">Inventory</span></>
                    )}
                  </h1>
                  <p className="hidden md:block text-xs text-muted-foreground mt-1.5 font-medium">
                    {inventoryView === "archived"
                      ? "Vehicles no longer in the latest FTP upload — full history preserved"
                      : "Manage and review every vehicle on the lot"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-bold text-foreground tabular-nums">
                    {inventoryCountLabel}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Active ↔ Archive/Sold segmented toggle */}
                <div className="flex items-center rounded-xl border border-border/50 bg-muted/60 p-0.5">
                  <button
                    onClick={() => handleViewChange("active")}
                    disabled={pendingInventoryView !== null}
                    className={cn(
                      "flex items-center gap-1.5 rounded-[10px] px-3 py-1 text-xs font-semibold transition-all disabled:cursor-wait disabled:opacity-70",
                      inventoryView === "active"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {pendingInventoryView === "active" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Car className="h-3.5 w-3.5" />
                    )}
                    <span className="hidden sm:inline">Active</span>
                  </button>
                  <button
                    onClick={() => handleViewChange("archived")}
                    disabled={pendingInventoryView !== null}
                    className={cn(
                      "flex items-center gap-1.5 rounded-[10px] px-3 py-1 text-xs font-semibold transition-all disabled:cursor-wait disabled:opacity-70",
                      inventoryView === "archived"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {pendingInventoryView === "archived" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Archive className="h-3.5 w-3.5" />
                    )}
                    <span className="hidden sm:inline">Archive / Sold</span>
                  </button>
                </div>

                <button
                  onClick={() => fetchVehicles(false)}
                  disabled={isInitialLoading || isRefreshing || pendingInventoryView !== null}
                  className={cn(
                    "flex items-center gap-1.5 rounded-xl border border-border/50 bg-muted/60 hover:bg-muted px-3 py-1.5 text-xs font-medium transition-all shrink-0",
                    "text-foreground disabled:opacity-50 disabled:cursor-not-allowed",
                  )}
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", (isInitialLoading || isRefreshing) && "animate-spin")} />
                  <span className="hidden sm:inline">{isRefreshing ? "Refreshing…" : "Refresh"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Filters ─────────────────────────────────────────────── */}
      <div ref={resultsTopRef} className="shrink-0 scroll-mt-3">
        {/* Match Transportation mobile section boundaries:
            the line is page-level, full-width, and backed by a contrasting
            card surface instead of relying only on child-control borders. */}
        {isStaff ? (
          <div className="space-y-2">
            {inventoryView === "active" ? (
              <InventorySummaryStrip
                vehicles={allVehicles}
                metricsReady={leadSummariesReady}
                active={filters}
                onSelect={(next) => {
                  handleFilterChange("aging", next.aging);
                  handleFilterChange("hasLeads", next.hasLeads);
                  handleFilterChange("workStatus", next.workStatus);
                }}
              />
            ) : null}
            <InventoryQuickFilters
              vehicles={allVehicles}
              filters={filters}
              metricsReady={leadSummariesReady}
              onChange={(key, value) => handleFilterChange(key, value)}
              search={filters.search}
              onSearchChange={(value) => handleFilterChange("search", value)}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              sortValue={displayedSortValue}
              onSortChange={handleSortChange}
              sortOptions={showCost ? [...INVENTORY_SORT_OPTIONS, { value: "cost-asc", label: "Cost: Low to High" }, { value: "cost-desc", label: "Cost: High to Low" }] : INVENTORY_SORT_OPTIONS}
              resultCount={total}
              onClear={handleClearFilters}
              showCost={showCost}
            />
          </div>
        ) : (
          <div className="-mx-3 border-y border-border bg-card/70 px-3 py-3 md:mx-0 md:border-0 md:bg-transparent md:p-0">
            <ShopInventoryFilters
              filters={filters}
              onFilterChange={handleFilterChange}
              onClearFilters={handleClearFilters}
              apiPath="/api/vehicles/filters"
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              currentSortValue={displayedSortValue}
              onSortChange={handleSortChange}
              sortOptions={INVENTORY_SORT_OPTIONS}
              resultCount={total}
              isSorting={pendingSortValue !== null}
            />
          </div>
        )}
      </div>

      {cappedListings && inventoryView === "active" ? <PlanListingNotice capped={cappedListings} /> : null}

      <div className="min-h-0 text-xs text-muted-foreground empty:hidden" role="status" aria-live="polite">
        {error && !isInitialLoading ? error : pendingInventoryView
          ? "Loading selected inventory; current vehicles remain visible…"
          : preparedPhotos.pending ? "Updating vehicles; showing previous results…" : null}
      </div>

      {/* ─── Vehicle Grid / List ──────────────────────────────────── */}
      <div className="flex-1 min-h-0" aria-busy={preparedPhotos.pending || pendingInventoryView !== null} inert={preparedPhotos.pending || undefined}>
        {isInitialLoading ? (
          <InventoryInitialLoadingState />
        ) : visibleVehicles.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 sm:py-24 gap-4 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
              {inventoryView === "archived" ? (
                <Archive className="h-7 w-7 text-muted-foreground/30" />
              ) : (
                <Package className="h-7 w-7 text-muted-foreground/30" />
              )}
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-foreground">
                {noResultsDueToFilters
                  ? inventoryView === "archived"
                    ? "No archived vehicles match these filters"
                    : "No vehicles match these filters"
                  : inventoryView === "archived"
                    ? "No archived vehicles yet"
                    : "No vehicles available"}
              </h2>
              <p className="text-sm text-muted-foreground max-w-sm">
                {noResultsDueToFilters
                  ? `${allVehicles.length.toLocaleString()} ${
                      inventoryView === "archived" ? "archived" : "active"
                    } ${
                      allVehicles.length === 1 ? "vehicle is" : "vehicles are"
                    } available in this view. Adjust or clear the filters to see more results.`
                  : inventoryView === "archived"
                    ? "Vehicles removed from the latest FTP upload will appear here automatically."
                    : "No active inventory records are available right now."}
              </p>
            </div>
            {noResultsDueToFilters && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleClearFilters}
                className="gap-1.5 rounded-xl"
              >
                Clear Filters
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-6 sm:space-y-8">
            {isStaff ? (
              <InventoryStaffBoard
                vehicles={preparedPhotos.vehicles}
                actions={staffActions}
                metricsReady={leadSummariesReady}
                showCost={showCost}
                layout={viewMode === "list" ? "list" : "cards"}
                shippingOnTheWay={
                  new Set(
                    [...shippingStates.entries()]
                      .filter(([, state]) => isVehicleOnTheWay(state))
                      .map(([id]) => id),
                  )
                }
              />
            ) : (
            <div
              className={cn(
                "items-stretch",
                viewMode === "grid"
                  ? // Up to four cards per row, each at least 17rem wide: fewer
                    // when the space beside the sidebar can't fit four at 17rem,
                    // so text is never squeezed (2026-11-17). Each column is also
                    // at least a quarter of the row after the three 1.5rem gaps,
                    // so a fifth card never fits; the 1px absorbs rounding
                    // (2026-11-18).
                    "grid grid-cols-1 md:grid-cols-[repeat(auto-fill,minmax(max(17rem,calc((100%_-_4.5rem)/4_-_1px)),1fr))] gap-4 sm:gap-6"
                  : "flex flex-col gap-2.5",
              )}
            >
              {preparedPhotos.vehicles.map((vehicle, vehicleIndex) => {
                if (viewMode === "grid") {
                  if (isMobile) {
                    return withShippingTag(
                      vehicle.id,
                      <CarInventoryCard
                        imagePriority={vehicleIndex < 4}
                        key={vehicle.id}
                        vehicle={vehicle}
                        viewMode="grid"
                        shippingPrice={shippingRates[vehicle.id]}
                        onGetQuote={handleGetQuote}
                        onVehicleClick={handleVehicleClick}
                        onCheckAvailability={handleCheckAvailability}
                        onApplyNow={handleApplyNow}
                        onVideo={handleVideo}
                        onCreateLoad={!isCustomer ? handleCreateLoad : undefined}
                        showInventoryMeta
                        mobileOptimized
                      />
                    );
                  }

                  // Computers and tablets: the card (8 rows) and its shipping
                  // tag (a 9th row) share the grid's rows, so the same details
                  // line up across every card in a row (subgrid, 2026-11-17).
                  const shippingState = shippingStates.get(vehicle.id);
                  return (
                    <div key={vehicle.id} className="row-span-9 grid min-w-0 grid-rows-subgrid gap-0">
                      <PremiumVehicleCard
                        vehicle={vehicle}
                        shippingPrice={shippingRates[vehicle.id]}
                        onGetQuote={handleGetQuote}
                        onVehicleClick={handleVehicleClick}
                        onCheckAvailability={handleCheckAvailability}
                        onApplyNow={handleApplyNow}
                        onVideo={handleVideo}
                        onCreateLoad={!isCustomer ? handleCreateLoad : undefined}
                        showInventoryMeta
                        imagePriority={vehicleIndex < 4}
                      />
                      <div className="min-w-0 pt-1.5 empty:hidden">
                        {shippingState ? <VehicleShippingTag state={shippingState} /> : null}
                        {waitingIds.has(vehicle.id) ? <PlanWaitingTag className={shippingState ? "mt-1.5" : undefined} /> : null}
                      </div>
                    </div>
                  );
                }

                return withShippingTag(
                  vehicle.id,
                  <CarInventoryCard
                    imagePriority={vehicleIndex < 4}
                    key={vehicle.id}
                    vehicle={vehicle}
                    viewMode="list"
                    shippingPrice={shippingRates[vehicle.id]}
                    onGetQuote={handleGetQuote}
                    onVehicleClick={handleVehicleClick}
                    onCheckAvailability={handleCheckAvailability}
                    onApplyNow={handleApplyNow}
                    onVideo={handleVideo}
                    showInventoryMeta
                    mobileOptimized
                  />
                );
              })}
            </div>
            )}

            <InventoryPagination
              currentPage={page}
              totalPages={totalPages}
              onPageChange={handlePageChange}
              limit={limit}
              onLimitChange={handleLimitChange}
              totalCount={total}
            />
          </div>
        )}
      </div>

      {/* The Video button's window: plays the car's video, or says there isn't one yet (2026-11-13). */}
      <VehicleVideoDialog open={openModals.video} onOpenChange={setVideoOpen} vehicle={selectedVehicle} />

      <DeferredInventoryModal open={openModals.shipping} onClose={() => setShippingOpen(false)}>
        <ShippingQuoteModal
          open={openModals.shipping}
          onOpenChange={setShippingOpen}
          vehicles={visibleVehicles}
          defaultVehicle={selectedVehicle}
          onCalculate={handleCalculateQuote}
        />
      </DeferredInventoryModal>

      <DeferredInventoryModal open={openModals.details} onClose={() => setDetailsOpen(false)}>
        <VehicleDetailsModal
          isOpen={openModals.details}
          onClose={() => setDetailsOpen(false)}
          vehicle={selectedVehicle}
          onQuoteClick={() => setShippingOpen(true)}
          onInquiryClick={handleCheckAvailability}
          onApplyNow={handleApplyNow}
          onCreateLoad={handleCreateLoad}
          staffActions={
            // Archived cars stay off the marketplace whatever their status, so no change here.
            !isCustomer && selectedVehicle && inventoryView !== "archived" ? (
              <VehicleStatusControl
                key={selectedVehicle.id}
                vehicle={selectedVehicle}
                onTheWay={isVehicleOnTheWay(shippingStates.get(selectedVehicle.id))}
                // Matches the buttons around it: the phone grid, then the
                // full-width buttons of the side panel on wide screens.
                className="min-h-10 h-auto whitespace-normal px-2 py-2 text-xs font-semibold lg:h-11 lg:min-h-0 lg:w-full lg:gap-2 lg:px-4 lg:text-sm"
                onChanged={(status) => {
                  // Shows the new status in the open window, then refreshes the list.
                  handleVehicleClick({ ...selectedVehicle, status });
                  void fetchVehicles(false);
                }}
                onStale={(status) => {
                  // Someone else changed it meanwhile: show what it is now.
                  handleVehicleClick({ ...selectedVehicle, status });
                  void fetchVehicles(false);
                }}
              />
            ) : undefined
          }
          shippingQuote={
            selectedVehicle ? shippingRates[selectedVehicle.id] : null
          }
          mobilePresentation="inspector"
        />
      </DeferredInventoryModal>

      <DeferredInventoryModal open={openModals.inquiry} onClose={() => setInquiryOpen(false)}>
        <VehicleInquiryModal
          isOpen={openModals.inquiry}
          onClose={() => setInquiryOpen(false)}
          vehicle={selectedVehicle}
        />
      </DeferredInventoryModal>

      <InventoryTransferDialog vehicle={workVehicle} open={transferOpen} onOpenChange={setTransferOpen} />
      <InventoryHoldDialog vehicle={workVehicle} open={holdOpen} onOpenChange={setHoldOpen} getToken={getToken} />
      <InventoryShareDialog vehicle={workVehicle} open={shareOpen} onOpenChange={setShareOpen} getToken={getToken} />
      <InventoryLeadsSheet vehicle={workVehicle} open={leadsOpen} onOpenChange={setLeadsOpen} getToken={getToken} />
      <InventoryStartDealDialog vehicle={workVehicle} open={dealOpen} onOpenChange={setDealOpen} getToken={getToken} />

      <DeferredInventoryModal open={openModals.finance} onClose={() => setFinanceOpen(false)}>
        <FinanceApplicationModal
          isOpen={openModals.finance}
          onClose={() => setFinanceOpen(false)}
          vehicle={selectedVehicle}
        />
      </DeferredInventoryModal>
    </div>
  );
}

export default function InventoryPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center gap-3 p-8 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          Loading inventory...
        </div>
      }
    >
      <InventoryContent />
    </React.Suspense>
  );
}