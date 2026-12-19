import type { Vehicle } from "../types/inventory";
import {
  AGING_BUCKETS,
  daysOnLotOf,
  leadCountOf,
  locationLabel,
  matchesAgingBucket,
  matchesHasLeads,
  matchesPriceChip,
  matchesWorkStatus,
  type InventoryQuickFilterState,
} from "./inventory-workbench";

export const DC_AGING_BUCKETS = [
  { id: "0-15", label: "0–15d", min: 0, max: 15 },
  { id: "16-30", label: "16–30d", min: 16, max: 30 },
  { id: "31-45", label: "31–45d", min: 31, max: 45 },
  { id: "46-60", label: "46–60d", min: 46, max: 60 },
  { id: "61-90", label: "61–90d", min: 61, max: 90 },
  { id: "91-120", label: "91–120d", min: 91, max: 120 },
  { id: "120+", label: "120d+", min: 121, max: Number.POSITIVE_INFINITY },
] as const;

export interface InventorySheetFilters extends InventoryQuickFilterState {
  stock?: string;
  vin?: string;
  make?: string;
  model?: string;
  driveTrain?: string;
  minYear?: number;
  maxYear?: number;
  minPrice?: number;
  maxPrice?: number;
  minMileage?: number;
  maxMileage?: number;
  agingMin?: number;
  addedFrom?: string;
  addedTo?: string;
  priceStaleDays?: number;
  minPhotos?: number;
  noPhotos?: boolean;
  status?: string;
}

export const INVENTORY_FILTER_KEYS = [
  "location",
  "workStatus",
  "aging",
  "priceChip",
  "bodyStyle",
  "hasLeads",
  "stock",
  "vin",
  "make",
  "model",
  "driveTrain",
  "minYear",
  "maxYear",
  "minPrice",
  "maxPrice",
  "minMileage",
  "maxMileage",
  "agingMin",
  "addedFrom",
  "addedTo",
  "priceStaleDays",
  "minPhotos",
  "noPhotos",
  "status",
] as const;

export function photoCountOf(vehicle: Pick<Vehicle, "image" | "images">): number {
  const urls = [vehicle.image, ...(vehicle.images || [])]
    .map((value) => String(value || "").trim())
    .filter((value) => value && !value.endsWith("vehicle-placeholder.jpg"));
  return new Set(urls).size;
}

export function distinctValues(vehicles: Vehicle[], read: (vehicle: Vehicle) => string | undefined | null): string[] {
  return [...new Set(vehicles.map((vehicle) => String(read(vehicle) || "").trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }),
  );
}

const FACET_ACRONYMS = new Set(["BMW", "GMC", "RAM", "MINI", "KIA", "VW", "GMC"]);

const DRIVE_ALIASES: Record<string, string> = {
  AWD: "AWD",
  "ALL WHEEL DRIVE": "AWD",
  "ALL-WHEEL DRIVE": "AWD",
  FWD: "FWD",
  "FRONT WHEEL DRIVE": "FWD",
  "FRONT-WHEEL DRIVE": "FWD",
  "4WD": "4WD",
  "4X4": "4WD",
  "4 WHEEL DRIVE": "4WD",
  "FOUR WHEEL DRIVE": "4WD",
  RWD: "RWD",
  "REAR WHEEL DRIVE": "RWD",
  "REAR-WHEEL DRIVE": "RWD",
};

export function facetKey(value?: string | null): string {
  return String(value || "").trim().replace(/\s+/g, " ").toUpperCase();
}

export function displayFacetLabel(value: string): string {
  const key = facetKey(value);
  if (!key) return "";
  if (FACET_ACRONYMS.has(key) || key.length <= 3) return key;
  return key
    .toLowerCase()
    .replace(/\b([a-z])/g, (letter) => letter.toUpperCase())
    .replace(/\bBmw\b/g, "BMW")
    .replace(/\bGmc\b/g, "GMC");
}

export function driveFacetKey(value?: string | null): string {
  const key = facetKey(value);
  return DRIVE_ALIASES[key] || key;
}

export function countedValues(
  vehicles: Vehicle[],
  read: (vehicle: Vehicle) => string | undefined | null,
  normalize: (value: string) => string = facetKey,
): Array<{ value: string; count: number; key: string }> {
  const groups = new Map<string, { count: number; labels: Map<string, number> }>();
  for (const vehicle of vehicles) {
    const raw = String(read(vehicle) || "").trim();
    if (!raw) continue;
    const key = normalize(raw);
    if (!key) continue;
    const group = groups.get(key) || { count: 0, labels: new Map<string, number>() };
    group.count += 1;
    group.labels.set(raw, (group.labels.get(raw) || 0) + 1);
    groups.set(key, group);
  }
  return [...groups.entries()]
    .map(([key, group]) => {
      const majority = [...group.labels.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || key;
      const value = normalize === driveFacetKey ? key : normalize === facetKey ? displayFacetLabel(majority) : majority;
      return { value, count: group.count, key };
    })
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, undefined, { sensitivity: "base" }));
}

function includesText(value: string | undefined, query?: string) {
  if (!query) return true;
  return String(value || "").toLowerCase().includes(query.trim().toLowerCase());
}

function inRange(value: number | undefined, min?: number, max?: number) {
  const amount = Number(value ?? 0);
  if (min !== undefined && amount < min) return false;
  if (max !== undefined && amount > max) return false;
  return true;
}

function matchesDcAging(vehicle: Vehicle, bucketId?: string) {
  if (!bucketId) return true;
  const dc = DC_AGING_BUCKETS.find((bucket) => bucket.id === bucketId);
  if (dc) {
    const days = daysOnLotOf(vehicle);
    return days >= dc.min && days <= dc.max;
  }
  return matchesAgingBucket(vehicle, bucketId);
}

function priceAgeDays(vehicle: Vehicle, now = Date.now()) {
  if (!vehicle.priceUpdatedAt) return Number.POSITIVE_INFINITY;
  const then = Date.parse(vehicle.priceUpdatedAt);
  if (!Number.isFinite(then)) return Number.POSITIVE_INFINITY;
  return Math.max(0, Math.floor((now - then) / 86400000));
}

export function matchesInventorySheetFilters(
  vehicle: Vehicle,
  filters: InventorySheetFilters,
  metricsReady = true,
  now = Date.now(),
): boolean {
  if (!includesText(vehicle.stockNumber, filters.stock)) return false;
  if (!includesText(vehicle.vin, filters.vin)) return false;
  if (filters.make && facetKey(vehicle.make) !== facetKey(filters.make)) return false;
  if (filters.model && facetKey(vehicle.model) !== facetKey(filters.model)) return false;
  if (filters.driveTrain && driveFacetKey(vehicle.driveTrain) !== driveFacetKey(filters.driveTrain)) return false;
  if (filters.bodyStyle && facetKey(vehicle.bodyStyle) !== facetKey(filters.bodyStyle)) return false;
  if (filters.location && locationLabel(vehicle.location) !== filters.location && !String(vehicle.location || "").toLowerCase().includes(filters.location.toLowerCase())) {
    return false;
  }
  if (filters.status && filters.status !== "all" && vehicle.status !== filters.status) return false;
  if (!matchesWorkStatus(vehicle, filters.workStatus)) return false;
  if (!matchesDcAging(vehicle, filters.aging)) return false;
  if (filters.agingMin !== undefined && daysOnLotOf(vehicle) < filters.agingMin) return false;
  if (!matchesPriceChip(vehicle, filters.priceChip)) return false;
  if (!matchesHasLeads(vehicle, filters.hasLeads, metricsReady)) return false;
  if (!inRange(vehicle.year, filters.minYear, filters.maxYear)) return false;
  if (!inRange(vehicle.price, filters.minPrice, filters.maxPrice)) return false;
  if (!inRange(vehicle.mileage, filters.minMileage, filters.maxMileage)) return false;
  if (filters.addedFrom || filters.addedTo) {
    const added = vehicle.dateAdded ? Date.parse(vehicle.dateAdded) : Number.NaN;
    if (!Number.isFinite(added)) return false;
    if (filters.addedFrom && added < Date.parse(filters.addedFrom)) return false;
    if (filters.addedTo && added > Date.parse(`${filters.addedTo}T23:59:59.999Z`)) return false;
  }
  if (filters.priceStaleDays !== undefined && priceAgeDays(vehicle, now) < filters.priceStaleDays) return false;
  const photos = photoCountOf(vehicle);
  if (filters.noPhotos && photos > 0) return false;
  if (filters.minPhotos !== undefined && photos < filters.minPhotos) return false;
  return true;
}

export function inventoryFilterChips(filters: InventorySheetFilters): Array<{ key: string; label: string }> {
  const chips: Array<{ key: string; label: string }> = [];
  if (filters.stock) chips.push({ key: "stock", label: `Stock ${filters.stock}` });
  if (filters.vin) chips.push({ key: "vin", label: `VIN ${filters.vin}` });
  if (filters.make) chips.push({ key: "make", label: filters.make });
  if (filters.model) chips.push({ key: "model", label: filters.model });
  if (filters.minYear || filters.maxYear) chips.push({ key: "minYear", label: `Year ${filters.minYear || "…"}–${filters.maxYear || "…"}` });
  if (filters.driveTrain) chips.push({ key: "driveTrain", label: filters.driveTrain });
  if (filters.bodyStyle) chips.push({ key: "bodyStyle", label: filters.bodyStyle });
  if (filters.location) chips.push({ key: "location", label: filters.location });
  if (filters.workStatus && filters.workStatus !== "all") chips.push({ key: "workStatus", label: filters.workStatus });
  if (filters.status && filters.status !== "all") chips.push({ key: "status", label: filters.status });
  if (filters.aging) {
    const dc = DC_AGING_BUCKETS.find((bucket) => bucket.id === filters.aging);
    const legacy = AGING_BUCKETS.find((bucket) => bucket.id === filters.aging);
    chips.push({ key: "aging", label: dc?.label || legacy?.label || filters.aging });
  }
  if (filters.agingMin !== undefined) chips.push({ key: "agingMin", label: `Age above ${filters.agingMin}` });
  if (filters.priceChip) chips.push({ key: "priceChip", label: filters.priceChip });
  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    chips.push({ key: "minPrice", label: `Price ${filters.minPrice ?? "…"}–${filters.maxPrice ?? "…"}` });
  }
  if (filters.minMileage !== undefined || filters.maxMileage !== undefined) {
    chips.push({ key: "minMileage", label: `Miles ${filters.minMileage ?? "…"}–${filters.maxMileage ?? "…"}` });
  }
  if (filters.hasLeads) chips.push({ key: "hasLeads", label: "Has leads" });
  if (filters.addedFrom || filters.addedTo) chips.push({ key: "addedFrom", label: `Added ${filters.addedFrom || "…"}–${filters.addedTo || "…"}` });
  if (filters.priceStaleDays !== undefined) chips.push({ key: "priceStaleDays", label: `Price stale ${filters.priceStaleDays}d` });
  if (filters.minPhotos !== undefined) chips.push({ key: "minPhotos", label: `Photos ≥ ${filters.minPhotos}` });
  if (filters.noPhotos) chips.push({ key: "noPhotos", label: "No photos" });
  return chips;
}

export function clearInventoryFilter(filters: InventorySheetFilters, key: string): InventorySheetFilters {
  const next = { ...filters };
  if (key === "minYear") {
    delete next.minYear;
    delete next.maxYear;
  } else if (key === "minPrice") {
    delete next.minPrice;
    delete next.maxPrice;
  } else if (key === "minMileage") {
    delete next.minMileage;
    delete next.maxMileage;
  } else if (key === "addedFrom") {
    delete next.addedFrom;
    delete next.addedTo;
  } else {
    delete (next as Record<string, unknown>)[key];
  }
  if (key === "make") delete next.model;
  return next;
}

export function readInventoryFilters(params: URLSearchParams): InventorySheetFilters {
  const number = (key: string) => {
    const raw = params.get(key);
    if (!raw) return undefined;
    const value = Number(raw);
    return Number.isFinite(value) ? value : undefined;
  };
  return {
    location: params.get("location") || undefined,
    workStatus: params.get("workStatus") || undefined,
    aging: params.get("aging") || undefined,
    priceChip: params.get("priceChip") || undefined,
    bodyStyle: params.get("bodyStyle") || undefined,
    hasLeads: params.get("hasLeads") === "true" ? true : undefined,
    stock: params.get("stock") || undefined,
    vin: params.get("vin") || undefined,
    make: params.get("make") || undefined,
    model: params.get("model") || undefined,
    driveTrain: params.get("driveTrain") || undefined,
    minYear: number("minYear"),
    maxYear: number("maxYear"),
    minPrice: number("minPrice"),
    maxPrice: number("maxPrice"),
    minMileage: number("minMileage"),
    maxMileage: number("maxMileage"),
    agingMin: number("agingMin"),
    addedFrom: params.get("addedFrom") || undefined,
    addedTo: params.get("addedTo") || undefined,
    priceStaleDays: number("priceStaleDays"),
    minPhotos: number("minPhotos"),
    noPhotos: params.get("noPhotos") === "true" ? true : undefined,
    status: params.get("status") || undefined,
  };
}

export function leadSortValue(vehicle: Vehicle) {
  return leadCountOf(vehicle);
}
