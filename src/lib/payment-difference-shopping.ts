/**
 * Payment-difference shopping helpers. Customer copy never mentions MMR or
 * sticker price. Figures are estimates pending inspection.
 */

export const SHOPPING_STATES = [
  "feature_off",
  "settings_incomplete",
  "no_trade_vehicle",
  "mileage_required",
  "loan_inputs_required",
  "valuation_pending",
  "valuation_held",
  "ready",
] as const;

export type ShoppingState = (typeof SHOPPING_STATES)[number];

export const REGULAR_SHOP_STORAGE_KEY = "suprah-regular-shop";

export type ShoppingTradeVehicle = {
  id: string;
  vin: string;
  year: string;
  make: string;
  model: string;
  trim: string;
  lastKnownMileage: number;
};

export type ShoppingMileage = {
  confirmedMiles: number;
  confirmedAt: string;
  confirmedByRole: "customer" | "staff";
  expiresAt: string | null;
  implausibleJump: boolean;
  fresh: boolean;
};

export type ShoppingLoan = {
  currentMonthlyPayment: number;
  payoffAmount: number;
  paidOff: boolean;
  source: string;
  paymentEstimated: boolean;
  payoffEstimated: boolean;
};

export type ShoppingAssumptions = {
  termMonths: number;
  assumedAprPercent: number;
};

export type ShoppingStatus = {
  state: ShoppingState;
  featureEnabled: boolean;
  estimatePendingInspection: true;
  tradeVehicle: ShoppingTradeVehicle | null;
  mileage: ShoppingMileage | null;
  loan: ShoppingLoan | null;
  assumptions: ShoppingAssumptions | null;
};

export type ShoppingVehicle = {
  id: string;
  vin: string;
  year: number | string;
  make: string;
  model: string;
  trim: string;
  color: string;
  stockNumber: string;
  mileage: number;
  transmission: string;
  fuelType: string;
  location: string;
  image: string;
  images: string[];
  bodyStyle: string;
  estimateAvailable: boolean;
  paymentDifference: number | null;
  paymentDifferenceLabel?: string;
};

export type ShoppingInventory = {
  state: ShoppingState;
  estimatePendingInspection: true;
  hideStickerPrice: true;
  vehicles: ShoppingVehicle[];
  total: number;
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

export type ShoppingSortOption = {
  value: string;
  label: string;
  sortBy: string;
  sortOrder: string;
};

/** Sort choices that cannot reveal sticker price. */
export const SHOPPING_SORT_OPTIONS: ShoppingSortOption[] = [
  { value: "recent-desc", label: "Newest Listings", sortBy: "recent", sortOrder: "desc" },
  { value: "year-desc", label: "Year: Newest First", sortBy: "year", sortOrder: "desc" },
  { value: "year-asc", label: "Year: Oldest First", sortBy: "year", sortOrder: "asc" },
  { value: "mileage-asc", label: "Mileage: Low to High", sortBy: "mileage", sortOrder: "asc" },
  { value: "mileage-desc", label: "Mileage: High to Low", sortBy: "mileage", sortOrder: "desc" },
  { value: "make-asc", label: "Make: A to Z", sortBy: "make", sortOrder: "asc" },
  { value: "make-desc", label: "Make: Z to A", sortBy: "make", sortOrder: "desc" },
];

const PRICE_SORTS = new Set(["price", "memberPrice", "memberprice"]);
const PRICE_FILTER_KEYS = ["minPrice", "maxPrice", "priceUpdated"] as const;

export function isShoppingState(value: unknown): value is ShoppingState {
  return typeof value === "string" && (SHOPPING_STATES as readonly string[]).includes(value);
}

/** Feature is usable for the guided shopping flow. */
export function shoppingFeatureActive(status: Pick<ShoppingStatus, "state" | "featureEnabled"> | null | undefined): boolean {
  if (!status) return false;
  if (status.state === "feature_off" || status.state === "settings_incomplete") return false;
  return Boolean(status.featureEnabled) || !["feature_off", "settings_incomplete"].includes(status.state);
}

export function shouldUseRegularShop(status: ShoppingStatus | null | undefined, preferRegular: boolean): boolean {
  if (preferRegular) return true;
  if (!status) return true;
  return status.state === "feature_off" || status.state === "settings_incomplete" || !status.featureEnabled;
}

export function isWaitingForValuation(state: ShoppingState): boolean {
  return state === "valuation_pending" || state === "valuation_held";
}

export function canBrowseDifferenceInventory(state: ShoppingState): boolean {
  return state === "ready" || isWaitingForValuation(state);
}

export function vehicleTitle(vehicle: {
  year?: string | number;
  make?: string;
  model?: string;
  trim?: string;
}): string {
  return [vehicle.year, vehicle.make, vehicle.model, vehicle.trim].filter(Boolean).join(" ");
}

export function vehicleAltText(vehicle: { year?: string | number; make?: string; model?: string }): string {
  return [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(" ") || "Vehicle photo";
}

export function formatPaymentDifferenceLabel(amount: number | null | undefined): string | null {
  if (amount == null || !Number.isFinite(amount)) return null;
  const rounded = Math.round(amount);
  if (rounded > 0) return `+$${rounded}/mo`;
  if (rounded < 0) return `-$${Math.abs(rounded)}/mo`;
  return "$0/mo";
}

/** Customer-facing payment change. Lower payments read as "$25/mo less". */
export function paymentChangeHeadline(amount: number | null | undefined): string | null {
  if (amount == null || !Number.isFinite(amount)) return null;
  const rounded = Math.round(amount);
  if (rounded > 0) return `$${rounded}/mo more`;
  if (rounded < 0) return `$${Math.abs(rounded)}/mo less`;
  return "About the same";
}

export function paymentDifferenceCaption(vehicle: Pick<ShoppingVehicle, "estimateAvailable" | "paymentDifference" | "paymentDifferenceLabel">): string {
  if (!vehicle.estimateAvailable) return "Estimate pending";
  return paymentChangeHeadline(vehicle.paymentDifference) || "Estimate pending";
}

export type StaffPerson = {
  userId?: string;
  name?: string;
  email?: string;
};

export type StaffTradeVehicle = {
  ownedVehicleId?: string;
  year?: string | number;
  make?: string;
  model?: string;
  trim?: string;
  vin?: string;
};

export type StaffListing = {
  vehicleId?: string;
  year?: string | number;
  make?: string;
  model?: string;
  trim?: string;
  stockNumber?: string;
};

export function staffPersonLabel(person?: StaffPerson | null, fallbackUserId?: string): string {
  const name = person?.name?.trim();
  const email = person?.email?.trim();
  if (name && email) return `${name} · ${email}`;
  if (name) return name;
  if (email) return email;
  if (fallbackUserId || person?.userId) return "Customer name unavailable";
  return "Customer name unavailable";
}

export function staffVehicleLabel(vehicle?: StaffTradeVehicle | StaffListing | null): string {
  if (!vehicle) return "Vehicle unavailable";
  const title = [vehicle.year, vehicle.make, vehicle.model, vehicle.trim].filter(Boolean).join(" ");
  return title || "Vehicle unavailable";
}

/** Unwrap staff list payloads from the usual `{ success, data }` envelope. */
export function staffListFromEnvelope(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  const row = payload as Record<string, unknown>;
  if (Array.isArray(row.data)) return row.data;
  if (row.data && typeof row.data === "object") {
    const inner = row.data as Record<string, unknown>;
    if (Array.isArray(inner.customers)) return inner.customers;
    if (Array.isArray(inner.items)) return inner.items;
  }
  if (Array.isArray(row.customers)) return row.customers;
  if (Array.isArray(row.items)) return row.items;
  return [];
}

export function staffQueueReasonLabel(reason?: string | null): string {
  switch (reason) {
    case "new":
      return "New request";
    case "expired":
      return "Estimate expired";
    case "mileage_changed":
      return "Mileage changed";
    case "held":
      return "Waiting on review";
    case "rejected":
      return "Previous value rejected";
    default:
      return reason ? String(reason) : "Needs a valuation";
  }
}

/** Drop any price fields a payload might still carry. */
export function toPriceSafeVehicle(raw: Record<string, unknown> | ShoppingVehicle): ShoppingVehicle {
  const images = Array.isArray(raw.images) ? raw.images.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
  const image = typeof raw.image === "string" && raw.image.trim() ? raw.image : images[0] || "";
  const paymentDifference =
    typeof raw.paymentDifference === "number" && Number.isFinite(raw.paymentDifference) ? raw.paymentDifference : null;
  const estimateAvailable = Boolean(raw.estimateAvailable) && paymentDifference != null;
  return {
    id: String(raw.id ?? ""),
    vin: String(raw.vin ?? ""),
    year: (raw.year as number | string) ?? "",
    make: String(raw.make ?? ""),
    model: String(raw.model ?? ""),
    trim: String(raw.trim ?? ""),
    color: String(raw.color ?? ""),
    stockNumber: String(raw.stockNumber ?? ""),
    mileage: Number(raw.mileage) || 0,
    transmission: String(raw.transmission ?? ""),
    fuelType: String(raw.fuelType ?? ""),
    location: String(raw.location ?? ""),
    image,
    images: images.length ? images : image ? [image] : [],
    bodyStyle: String(raw.bodyStyle ?? ""),
    estimateAvailable,
    paymentDifference: estimateAvailable ? paymentDifference : null,
    paymentDifferenceLabel: estimateAvailable
      ? String(raw.paymentDifferenceLabel || formatPaymentDifferenceLabel(paymentDifference) || "")
      : undefined,
  };
}

export function shoppingQueryFromParams(params: URLSearchParams): Record<string, string> {
  const query: Record<string, string> = {};
  const page = Math.max(1, Math.floor(Number(params.get("page")) || 1));
  const limit = Math.min(100, Math.max(1, Math.floor(Number(params.get("limit")) || 12)));
  query.page = String(page);
  query.limit = String(limit);
  const search = params.get("search")?.trim();
  if (search) query.search = search;
  for (const key of ["make", "model", "bodyStyle"] as const) {
    const value = params.get(key)?.trim();
    if (value && value !== "all") query[key] = value;
  }
  const year = Number(params.get("year"));
  if (Number.isFinite(year) && year > 0) query.year = String(year);
  const sortBy = params.get("sortBy")?.trim() ?? "";
  const sortOrder = params.get("sortOrder")?.trim() ?? "";
  if (sortBy && !PRICE_SORTS.has(sortBy)) {
    query.sortBy = sortBy;
    if (sortOrder) query.sortOrder = sortOrder;
  }
  return query;
}

export function stripPriceFromShopParams(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params.toString());
  for (const key of PRICE_FILTER_KEYS) next.delete(key);
  const sortBy = next.get("sortBy");
  if (sortBy && PRICE_SORTS.has(sortBy)) {
    next.delete("sortBy");
    next.delete("sortOrder");
  }
  return next;
}

export function assumptionsCopy(assumptions: ShoppingAssumptions | null | undefined): string[] {
  if (!assumptions) return [];
  const lines = [
    `${assumptions.termMonths}-month term`,
    `${assumptions.assumedAprPercent}% assumed APR`,
    "$0 down",
  ];
  return lines;
}

export function estimateDisclaimer(): string {
  return "Estimated monthly payment change, pending inspection. This is not an offer to lend or a guaranteed payment.";
}

export function customerCopyMentionsForbiddenTerms(text: string): boolean {
  return /\bmmr\b|\bsticker\b|\bmsrp\b|manheim|carketa/i.test(text);
}

export function parseMileageInput(value: string): number | null {
  const miles = Number(String(value).replace(/[,\s]/g, ""));
  if (!Number.isFinite(miles) || miles < 0 || miles > 2_000_000) return null;
  return Math.round(miles);
}

export function garageVehicleLabel(vehicle: {
  year?: string | number;
  make?: string;
  model?: string;
  trim?: string;
}): string {
  return [vehicle.year, vehicle.make, vehicle.model, vehicle.trim].filter(Boolean).join(" ") || "Your car";
}
