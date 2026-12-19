import type { Vehicle } from "../types/inventory";

export const AGING_BUCKETS = [
  { id: "0-14", label: "0–14d", min: 0, max: 14 },
  { id: "15-30", label: "15–30d", min: 15, max: 30 },
  { id: "31-60", label: "31–60d", min: 31, max: 60 },
  { id: "61-90", label: "61–90d", min: 61, max: 90 },
  { id: "90+", label: "90d+", min: 91, max: Number.POSITIVE_INFINITY },
] as const;

export type AgingBucketId = (typeof AGING_BUCKETS)[number]["id"];

export const PRICE_CHIPS = [
  { id: "under-10", label: "Under $10k", min: 0, max: 9999 },
  { id: "10-20", label: "$10–20k", min: 10000, max: 19999 },
  { id: "20-30", label: "$20–30k", min: 20000, max: 29999 },
  { id: "30-plus", label: "$30k+", min: 30000, max: Number.POSITIVE_INFINITY },
] as const;

export type PriceChipId = (typeof PRICE_CHIPS)[number]["id"];

export type WorkStatus =
  | "Ready"
  | "In recon"
  | "Hold"
  | "In transit"
  | "Sold pending"
  | "Other";

export interface HoldInfo {
  customerName: string;
  until: string;
}

const HOLD_NOTE = /^Reserved for (.+) until (\S+)/i;

export function vinLast8(vin?: string | null): string {
  const clean = String(vin || "").replace(/\s+/g, "").toUpperCase();
  return clean ? clean.slice(-8) : "—";
}

export function vehicleTitle(vehicle: Pick<Vehicle, "year" | "make" | "model" | "trim">): string {
  return [vehicle.year, vehicle.make, vehicle.model, vehicle.trim].filter(Boolean).join(" ");
}

export function daysOnLotOf(vehicle: Pick<Vehicle, "daysOnLot" | "ageDays">): number {
  const days = Number(vehicle.daysOnLot ?? vehicle.ageDays ?? 0);
  return Number.isFinite(days) ? Math.max(0, Math.floor(days)) : 0;
}

export function agingBucket(days: number): AgingBucketId {
  const value = Number.isFinite(days) ? Math.max(0, Math.floor(days)) : 0;
  for (const bucket of AGING_BUCKETS) {
    if (value >= bucket.min && value <= bucket.max) return bucket.id;
  }
  return "90+";
}

export function agingTone(days: number): "fresh" | "watch" | "stale" | "aged" {
  const value = daysOnLotOf({ daysOnLot: days });
  if (value <= 30) return "fresh";
  if (value <= 60) return "watch";
  if (value <= 90) return "stale";
  return "aged";
}

export function matchesAgingBucket(vehicle: Vehicle, bucketId?: string | null): boolean {
  if (!bucketId || bucketId === "all") return true;
  const days = daysOnLotOf(vehicle);
  const dc = [
    { id: "0-15", min: 0, max: 15 },
    { id: "16-30", min: 16, max: 30 },
    { id: "31-45", min: 31, max: 45 },
    { id: "46-60", min: 46, max: 60 },
    { id: "61-90", min: 61, max: 90 },
    { id: "91-120", min: 91, max: 120 },
    { id: "120+", min: 121, max: Number.POSITIVE_INFINITY },
  ].find((bucket) => bucket.id === bucketId);
  if (dc) return days >= dc.min && days <= dc.max;
  return agingBucket(days) === bucketId;
}

export function matchesPriceChip(vehicle: Vehicle, chipId?: string | null): boolean {
  if (!chipId || chipId === "all") return true;
  const chip = PRICE_CHIPS.find((item) => item.id === chipId);
  if (!chip) return true;
  const price = Number(vehicle.price ?? 0);
  return price >= chip.min && price <= chip.max;
}

export function holdFromNotes(vehicle: Pick<Vehicle, "notes">, now = Date.now()): HoldInfo | null {
  const notes = Array.isArray(vehicle.notes) ? vehicle.notes : [];
  for (let i = notes.length - 1; i >= 0; i -= 1) {
    const text = String(notes[i]?.text || "");
    const match = text.match(HOLD_NOTE);
    if (!match) continue;
    const untilMs = Date.parse(match[2]);
    if (!Number.isFinite(untilMs) || untilMs <= now) continue;
    return { customerName: match[1].trim(), until: new Date(untilMs).toISOString() };
  }
  return null;
}

export function workStatus(
  vehicle: Vehicle,
  options?: { onTheWay?: boolean; now?: number },
): WorkStatus {
  if (options?.onTheWay || vehicle.status === "In Transit") return "In transit";
  if (holdFromNotes(vehicle, options?.now)) return "Hold";
  if (vehicle.status === "Ready for Sale") return "Ready";
  if (vehicle.status === "In Recon") return "In recon";
  if (vehicle.status === "Sold") return "Sold pending";
  return "Other";
}

export function matchesWorkStatus(vehicle: Vehicle, status?: string | null, onTheWay = false): boolean {
  if (!status || status === "all") return true;
  return workStatus(vehicle, { onTheWay }) === status;
}

export function leadCountOf(vehicle: Pick<Vehicle, "leadCount">): number {
  const count = Number(vehicle.leadCount ?? 0);
  return Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
}

export function matchesHasLeads(vehicle: Vehicle, hasLeads?: boolean, metricsReady = true): boolean {
  if (!hasLeads) return true;
  if (!metricsReady) return true;
  return leadCountOf(vehicle) >= 1;
}

export function formatLeadAge(iso?: string | null, now = Date.now()): string | null {
  if (!iso) return null;
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return null;
  const minutes = Math.max(0, Math.floor((now - then) / 60000));
  if (minutes < 60) return `${Math.max(1, minutes)}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export function formatMoney(value?: number | null): string {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return "—";
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

export function formatMiles(value?: number | null): string {
  const miles = Number(value);
  if (!Number.isFinite(miles)) return "—";
  return `${Math.round(miles).toLocaleString("en-US")} mi`;
}

export function locationLabel(location?: string | null): string {
  const text = String(location || "").trim();
  if (!text) return "—";
  return text.split(",")[0]?.trim() || text;
}

export function publicVehicleUrl(vehicleId: string, origin = ""): string {
  const base = origin.replace(/\/$/, "");
  return `${base}/vehicle/${vehicleId}`;
}

export function shareMessage(vehicle: Vehicle, origin = ""): string {
  const title = vehicleTitle(vehicle) || "this vehicle";
  const stock = vehicle.stockNumber ? ` stock ${vehicle.stockNumber}` : "";
  const price = formatMoney(vehicle.price);
  return `Take a look at this ${title}${stock}${price !== "—" ? ` — ${price}` : ""}: ${publicVehicleUrl(vehicle.id, origin)}`;
}

export function transferRef(vehicle: Vehicle): { ref: string; refType: "stock" | "vin" } {
  const stock = String(vehicle.stockNumber || "").trim();
  if (stock && stock !== "N/A") return { ref: stock, refType: "stock" };
  const vin = String(vehicle.vin || "").replace(/\s+/g, "").toUpperCase();
  return { ref: vin.slice(-6) || vin, refType: "vin" };
}

export function countBy<T>(items: T[], key: (item: T) => string | null | undefined): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) {
    const value = key(item);
    if (!value) continue;
    counts[value] = (counts[value] || 0) + 1;
  }
  return counts;
}

export interface InventoryQuickFilterState {
  location?: string;
  workStatus?: string;
  aging?: string;
  priceChip?: string;
  bodyStyle?: string;
  hasLeads?: boolean;
}

export type QuickFilterGroup = "location" | "workStatus" | "aging" | "priceChip" | "bodyStyle" | "hasLeads";

export interface ActiveQuickFilterChip {
  key: QuickFilterGroup;
  label: string;
}

export function agingLabel(id?: string): string | undefined {
  return AGING_BUCKETS.find((bucket) => bucket.id === id)?.label;
}

export function priceChipLabel(id?: string): string | undefined {
  return PRICE_CHIPS.find((chip) => chip.id === id)?.label;
}

export function activeQuickFilterCount(filters: InventoryQuickFilterState): number {
  return activeQuickFilterChips(filters).length;
}

export function activeQuickFilterChips(filters: InventoryQuickFilterState): ActiveQuickFilterChip[] {
  const chips: ActiveQuickFilterChip[] = [];
  if (filters.location) chips.push({ key: "location", label: filters.location });
  if (filters.workStatus && filters.workStatus !== "all") chips.push({ key: "workStatus", label: filters.workStatus });
  if (filters.aging) chips.push({ key: "aging", label: agingLabel(filters.aging) || filters.aging });
  if (filters.priceChip) chips.push({ key: "priceChip", label: priceChipLabel(filters.priceChip) || filters.priceChip });
  if (filters.bodyStyle) chips.push({ key: "bodyStyle", label: filters.bodyStyle });
  if (filters.hasLeads) chips.push({ key: "hasLeads", label: "Has leads" });
  return chips;
}

export function isHotLead(iso?: string | null, now = Date.now()): boolean {
  if (!iso) return false;
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return false;
  return now - then <= 24 * 60 * 60 * 1000;
}

export function inventorySummary(vehicles: Vehicle[], metricsReady = true) {
  return {
    total: vehicles.length,
    aged90: vehicles.filter((vehicle) => daysOnLotOf(vehicle) >= 90).length,
    withLeads: metricsReady ? vehicles.filter((vehicle) => leadCountOf(vehicle) > 0).length : 0,
    inTransit: vehicles.filter((vehicle) => workStatus(vehicle) === "In transit").length,
  };
}

export function summaryChipLabel(group: QuickFilterGroup, filters: InventoryQuickFilterState): string {
  switch (group) {
    case "location":
      return filters.location || "Lot";
    case "workStatus":
      return filters.workStatus && filters.workStatus !== "all" ? filters.workStatus : "Status";
    case "aging":
      return filters.aging ? agingLabel(filters.aging) || "Age" : "Age";
    case "priceChip":
      return filters.priceChip ? priceChipLabel(filters.priceChip) || "Price" : "Price";
    case "bodyStyle":
      return filters.bodyStyle || "Body";
    case "hasLeads":
      return "Has leads";
  }
}
