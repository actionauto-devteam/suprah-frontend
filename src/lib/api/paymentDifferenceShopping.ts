import { apiClient } from "@/lib/api-client";
import {
  staffListFromEnvelope,
  toPriceSafeVehicle,
  type ShoppingInventory,
  type ShoppingStatus,
  type ShoppingVehicle,
} from "@/lib/payment-difference-shopping";

const auth = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });

function unwrap<T>(response: { data?: { data?: T } | T }): T {
  const body = response.data as { data?: T } | T | undefined;
  if (body && typeof body === "object" && "data" in (body as object) && (body as { data?: T }).data !== undefined) {
    return (body as { data: T }).data;
  }
  return body as T;
}

export async function fetchShoppingStatus(token: string): Promise<ShoppingStatus> {
  const response = await apiClient.get("/api/customer/shopping/status", {
    ...auth(token),
    timeout: 8000,
  });
  return unwrap<ShoppingStatus>(response);
}

export async function selectShoppingTradeVehicle(token: string, ownedVehicleId: string): Promise<ShoppingStatus> {
  const response = await apiClient.put(
    "/api/customer/shopping/trade-vehicle",
    { ownedVehicleId },
    auth(token),
  );
  return unwrap<ShoppingStatus>(response);
}

export async function confirmShoppingMileage(token: string, miles: number): Promise<ShoppingStatus> {
  const response = await apiClient.post("/api/customer/shopping/mileage", { miles }, auth(token));
  return unwrap<ShoppingStatus>(response);
}

export async function saveShoppingLoan(
  token: string,
  body: { paidOff: true } | { paidOff: false; currentMonthlyPayment: number; payoffAmount: number },
): Promise<ShoppingStatus> {
  const response = await apiClient.put("/api/customer/shopping/loan", body, auth(token));
  return unwrap<ShoppingStatus>(response);
}

export async function fetchShoppingInventory(
  token: string,
  params: Record<string, string>,
): Promise<ShoppingInventory> {
  const response = await apiClient.get("/api/customer/shopping/inventory", {
    ...auth(token),
    params,
    timeout: 15000,
  });
  const data = unwrap<ShoppingInventory & { vehicles?: unknown[] }>(response);
  const vehicles = Array.isArray(data.vehicles)
    ? data.vehicles.map((item) => toPriceSafeVehicle(item as Record<string, unknown>))
    : [];
  return {
    state: data.state,
    estimatePendingInspection: true,
    hideStickerPrice: true,
    vehicles,
    total: data.total ?? vehicles.length,
    pagination: data.pagination ?? {
      page: Number(params.page) || 1,
      limit: Number(params.limit) || 12,
      total: data.total ?? vehicles.length,
      totalPages: 1,
    },
  };
}

export async function fetchShoppingVehicle(token: string, vehicleId: string): Promise<ShoppingVehicle> {
  const response = await apiClient.get(`/api/customer/shopping/inventory/${vehicleId}`, auth(token));
  const data = unwrap<{ vehicle?: Record<string, unknown> } & Record<string, unknown>>(response);
  return toPriceSafeVehicle((data.vehicle ?? data) as Record<string, unknown>);
}

export async function expressShoppingInterest(
  token: string,
  vehicleId: string,
  comments?: string,
): Promise<{ id: string; leadSubmitted: boolean; message: string }> {
  const response = await apiClient.post(
    `/api/customer/shopping/inventory/${vehicleId}/interest`,
    comments?.trim() ? { comments: comments.trim() } : {},
    auth(token),
  );
  return unwrap(response);
}

export type ShoppingSettingsView = {
  enabled: boolean;
  readyToEnable: boolean;
  missingRequired: string[];
  standardTermMonths: number | null;
  assumedAprPercent: number | null;
  docFee: number | null;
  otherFees: number | null;
  taxRatePercent: number | null;
  taxTradeCredit: boolean | null;
  valuationMaxAgeDays: number | null;
  mileageConfirmationMaxAgeDays: number | null;
  mileageToleranceMiles: number | null;
  maxImplausibleJumpMiles: number | null;
  maxSwingPercent: number | null;
  assistantValuationSource: "carketa" | "manheim" | null;
};

export type StaffPerson = {
  userId: string;
  name: string;
  email: string;
};

export type StaffTradeVehicle = {
  ownedVehicleId: string;
  year: string;
  make: string;
  model: string;
  trim: string;
  vin: string;
};

export type StaffListing = {
  vehicleId: string;
  year: string;
  make: string;
  model: string;
  trim: string;
  stockNumber: string;
};

export type ShoppingQueueCustomer = {
  userId: string;
  name: string;
  email: string;
  state: string;
  tradeVehicle: StaffTradeVehicle | null;
  mileage: { miles: number; confirmedAt: string } | null;
  valuation: { value: number; source: string; asOf: string } | null;
  reason: string | null;
  requestedAt: string | null;
};

export type HeldValuation = {
  id: string;
  userId: string;
  ownedVehicleId: string;
  source: string;
  grade: number;
  value: number;
  asOf: string;
  mileageBasis: number;
  holdReason: string | null;
  lookupId: string;
  previousValue: number | null;
  customer: StaffPerson | null;
  tradeVehicle: StaffTradeVehicle | null;
};

export type ShoppingInterestRow = {
  id: string;
  userId: string;
  vehicleId: string;
  comments: string;
  paymentDifference: number | null;
  currentMonthlyPayment: number | null;
  estimatedNewPayment: number | null;
  termMonths: number | null;
  payoffEstimated: boolean;
  paymentEstimated: boolean;
  valuationSource: string | null;
  valuationGrade: number | null;
  mileageConfirmed: number | null;
  leadSubmitted: boolean;
  createdAt: string;
  customer: StaffPerson | null;
  tradeVehicle: StaffTradeVehicle | null;
  listing: StaffListing | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function asPerson(value: unknown, fallbackUserId?: string): StaffPerson | null {
  const row = asRecord(value);
  const userId = String(row?.userId ?? fallbackUserId ?? "");
  const name = typeof row?.name === "string" ? row.name : "";
  const email = typeof row?.email === "string" ? row.email : "";
  if (!userId && !name && !email) return null;
  return { userId, name, email };
}

function asTradeVehicle(value: unknown, fallbackOwnedVehicleId?: string): StaffTradeVehicle | null {
  const row = asRecord(value);
  if (!row && !fallbackOwnedVehicleId) return null;
  return {
    ownedVehicleId: String(row?.ownedVehicleId ?? fallbackOwnedVehicleId ?? ""),
    year: String(row?.year ?? ""),
    make: String(row?.make ?? ""),
    model: String(row?.model ?? ""),
    trim: String(row?.trim ?? ""),
    vin: String(row?.vin ?? ""),
  };
}

function asListing(value: unknown, fallbackVehicleId?: string): StaffListing | null {
  const row = asRecord(value);
  if (!row && !fallbackVehicleId) return null;
  return {
    vehicleId: String(row?.vehicleId ?? fallbackVehicleId ?? ""),
    year: String(row?.year ?? ""),
    make: String(row?.make ?? ""),
    model: String(row?.model ?? ""),
    trim: String(row?.trim ?? ""),
    stockNumber: String(row?.stockNumber ?? ""),
  };
}

function listFromPayload(data: unknown): unknown[] {
  return staffListFromEnvelope(data);
}

export function normalizeHeldValuation(raw: unknown): HeldValuation {
  const row = asRecord(raw) ?? {};
  const userId = String(row.userId ?? asRecord(row.customer)?.userId ?? "");
  return {
    id: String(row.id ?? ""),
    userId,
    ownedVehicleId: String(row.ownedVehicleId ?? ""),
    source: String(row.source ?? ""),
    grade: Number(row.grade) || 0,
    value: Number(row.value) || 0,
    asOf: String(row.asOf ?? ""),
    mileageBasis: Number(row.mileageBasis) || 0,
    holdReason: row.holdReason == null ? null : String(row.holdReason),
    lookupId: String(row.lookupId ?? ""),
    previousValue: typeof row.previousValue === "number" ? row.previousValue : null,
    customer: asPerson(row.customer, userId),
    tradeVehicle: asTradeVehicle(row.tradeVehicle, String(row.ownedVehicleId ?? "")),
  };
}

export function normalizeInterestRow(raw: unknown): ShoppingInterestRow {
  const row = asRecord(raw) ?? {};
  const userId = String(row.userId ?? asRecord(row.customer)?.userId ?? "");
  const vehicleId = String(row.vehicleId ?? asRecord(row.listing)?.vehicleId ?? "");
  return {
    id: String(row.id ?? ""),
    userId,
    vehicleId,
    comments: String(row.comments ?? ""),
    paymentDifference: typeof row.paymentDifference === "number" ? row.paymentDifference : null,
    currentMonthlyPayment: typeof row.currentMonthlyPayment === "number" ? row.currentMonthlyPayment : null,
    estimatedNewPayment: typeof row.estimatedNewPayment === "number" ? row.estimatedNewPayment : null,
    termMonths: typeof row.termMonths === "number" ? row.termMonths : null,
    payoffEstimated: Boolean(row.payoffEstimated),
    paymentEstimated: Boolean(row.paymentEstimated),
    valuationSource: row.valuationSource == null ? null : String(row.valuationSource),
    valuationGrade: typeof row.valuationGrade === "number" ? row.valuationGrade : null,
    mileageConfirmed: typeof row.mileageConfirmed === "number" ? row.mileageConfirmed : null,
    leadSubmitted: Boolean(row.leadSubmitted),
    createdAt: String(row.createdAt ?? ""),
    customer: asPerson(row.customer, userId),
    tradeVehicle: asTradeVehicle(row.tradeVehicle),
    listing: asListing(row.listing, vehicleId),
  };
}

export function normalizeQueueCustomer(raw: unknown): ShoppingQueueCustomer | null {
  const row = asRecord(raw);
  if (!row) return null;
  const userId = String(row.userId ?? "");
  if (!userId) return null;
  const mileage = asRecord(row.mileage);
  const valuation = asRecord(row.valuation);
  return {
    userId,
    name: typeof row.name === "string" ? row.name : "",
    email: typeof row.email === "string" ? row.email : "",
    state: String(row.state ?? ""),
    tradeVehicle: asTradeVehicle(row.tradeVehicle),
    mileage: mileage
      ? { miles: Number(mileage.miles) || 0, confirmedAt: String(mileage.confirmedAt ?? "") }
      : null,
    valuation: valuation
      ? {
          value: Number(valuation.value) || 0,
          source: String(valuation.source ?? ""),
          asOf: String(valuation.asOf ?? ""),
        }
      : null,
    reason: row.reason == null ? null : String(row.reason),
    requestedAt: row.requestedAt == null ? null : String(row.requestedAt),
  };
}

export type ShoppingApiKey = {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string | null;
  createdByName: string;
  key?: string;
};

export async function fetchShoppingSettings(token: string): Promise<ShoppingSettingsView> {
  const response = await apiClient.get("/api/shopping-estimates/settings", auth(token));
  return unwrap(response);
}

export async function saveShoppingSettings(
  token: string,
  patch: Partial<ShoppingSettingsView>,
): Promise<ShoppingSettingsView> {
  const response = await apiClient.put("/api/shopping-estimates/settings", patch, auth(token));
  return unwrap(response);
}

export async function setShoppingEnabled(token: string, enabled: boolean): Promise<ShoppingSettingsView> {
  const response = await apiClient.post("/api/shopping-estimates/settings/enabled", { enabled }, auth(token));
  return unwrap(response);
}

export async function recordStaffValuation(
  token: string,
  body: { userId: string; value: number; grade: 4; asOf: string },
) {
  const response = await apiClient.post("/api/shopping-estimates/valuations", body, auth(token));
  return unwrap(response);
}

export async function correctCustomerMileage(token: string, userId: string, miles: number) {
  const response = await apiClient.post(
    `/api/shopping-estimates/customers/${userId}/mileage`,
    { miles },
    auth(token),
  );
  return unwrap(response);
}

export async function fetchHeldValuations(token: string): Promise<HeldValuation[]> {
  const response = await apiClient.get("/api/shopping-estimates/valuations/held", auth(token));
  return listFromPayload(unwrap(response)).map(normalizeHeldValuation);
}

export async function fetchShoppingQueueCustomers(
  token: string,
  params: { scope?: "needs_valuation" | "all"; q?: string; page?: number; limit?: number } = {},
): Promise<{ customers: ShoppingQueueCustomer[]; available: boolean }> {
  try {
    const response = await apiClient.get("/api/shopping-estimates/customers", {
      ...auth(token),
      params: {
        scope: params.scope ?? "needs_valuation",
        ...(params.q?.trim() ? { q: params.q.trim() } : {}),
        page: params.page ?? 1,
        limit: params.limit ?? 100,
      },
    });
    const customers = listFromPayload(unwrap(response))
      .map(normalizeQueueCustomer)
      .filter((row): row is ShoppingQueueCustomer => Boolean(row));
    return { customers, available: true };
  } catch (error) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    if (status === 404 || status === 405) return { customers: [], available: false };
    throw error;
  }
}

export async function reviewHeldValuation(token: string, valuationId: string, decision: "approve" | "reject") {
  const response = await apiClient.post(
    `/api/shopping-estimates/valuations/${valuationId}/review`,
    { decision },
    auth(token),
  );
  return unwrap(response);
}

export async function fetchShoppingKeys(token: string): Promise<ShoppingApiKey[]> {
  const response = await apiClient.get("/api/shopping-estimates/keys", auth(token));
  const data = unwrap<ShoppingApiKey[]>(response);
  return Array.isArray(data) ? data : [];
}

export async function createShoppingKey(token: string, name: string): Promise<ShoppingApiKey> {
  const response = await apiClient.post("/api/shopping-estimates/keys", { name }, auth(token));
  return unwrap(response);
}

export async function revokeShoppingKey(token: string, keyId: string): Promise<ShoppingApiKey> {
  const response = await apiClient.delete(`/api/shopping-estimates/keys/${keyId}`, auth(token));
  return unwrap(response);
}

export async function fetchShoppingInterests(token: string): Promise<ShoppingInterestRow[]> {
  const response = await apiClient.get("/api/shopping-estimates/interests", auth(token));
  return listFromPayload(unwrap(response)).map(normalizeInterestRow);
}

export async function fetchShoppingAudit(token: string) {
  const response = await apiClient.get("/api/shopping-estimates/audit", auth(token));
  const data = unwrap<unknown[]>(response);
  return Array.isArray(data) ? data : [];
}
