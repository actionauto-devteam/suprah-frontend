import { apiClient } from "@/lib/api-client";
import {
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
};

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
  const data = unwrap<HeldValuation[]>(response);
  return Array.isArray(data) ? data : [];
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
  const data = unwrap<ShoppingInterestRow[]>(response);
  return Array.isArray(data) ? data : [];
}

export async function fetchShoppingAudit(token: string) {
  const response = await apiClient.get("/api/shopping-estimates/audit", auth(token));
  const data = unwrap<unknown[]>(response);
  return Array.isArray(data) ? data : [];
}
