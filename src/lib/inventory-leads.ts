import { apiClient } from "@/lib/api-client";
import type { Vehicle } from "@/types/inventory";
import {
  VEHICLE_LEADS_MAX_LIMIT,
  chunkIds,
  isMissingEndpoint,
  leadMatchesVehicle,
  newestLeadAt,
  normalizeVehicleLead,
  parseLeadSummaries,
  parseVehicleLeadsResponse,
  summariesWithMissingAsZero,
  type VehicleLead,
  type VehicleLeadSummary,
  type VehicleLeadsResponse,
} from "@/lib/inventory-lead-match";

export {
  chunkIds,
  isMissingEndpoint,
  leadMatchesVehicle,
  newestLeadAt,
  normalizeVehicleLead,
  parseLeadSummaries,
  parseVehicleLeadsResponse,
  summariesWithMissingAsZero,
  type VehicleLead,
  type VehicleLeadSummary,
  type VehicleLeadsResponse,
};

export const VEHICLE_LEADS_PATH = (vehicleId: string) => `/api/vehicles/${vehicleId}/leads`;
export const VEHICLE_LEAD_SUMMARIES_PATH = "/api/vehicles/lead-summaries";

export interface VehicleLeadsResult extends VehicleLeadsResponse {
  source: "contract" | "search";
  proposedAvailable: boolean;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim();
}

function unwrapLeads(payload: unknown): unknown[] {
  const root = asRecord(payload);
  const data = asRecord(root?.data) || root;
  if (Array.isArray(data?.leads)) return data.leads;
  if (Array.isArray(root?.leads)) return root.leads;
  if (Array.isArray(payload)) return payload;
  return [];
}

async function searchLeads(query: string, token: string): Promise<unknown[]> {
  if (!query) return [];
  const response = await apiClient.get("/api/leads", {
    headers: { Authorization: `Bearer ${token}` },
    params: { search: query, limit: 50, sortBy: "newest" },
  });
  return unwrapLeads(response.data);
}

export async function fetchVehicleLeads(
  vehicle: Pick<Vehicle, "id" | "vin" | "stockNumber">,
  token: string,
  options?: { page?: number; limit?: number; status?: string; includeClosed?: boolean },
): Promise<VehicleLeadsResult> {
  const limit = Math.min(VEHICLE_LEADS_MAX_LIMIT, Math.max(1, options?.limit ?? 50));
  try {
    const response = await apiClient.get(VEHICLE_LEADS_PATH(vehicle.id), {
      headers: { Authorization: `Bearer ${token}` },
      params: {
        page: options?.page ?? 1,
        limit,
        ...(options?.status ? { status: options.status } : {}),
        ...(options?.includeClosed ? { includeClosed: true } : {}),
      },
    });
    return { ...parseVehicleLeadsResponse(response.data, vehicle), source: "contract", proposedAvailable: true };
  } catch (error) {
    if (!isMissingEndpoint(error)) throw error;
  }

  const seen = new Map<string, VehicleLead>();
  const queries = [text(vehicle.vin), text(vehicle.stockNumber)].filter((value) => value && value !== "N/A");
  for (const query of queries) {
    const rows = await searchLeads(query, token);
    for (const row of rows) {
      const match = leadMatchesVehicle(row, vehicle);
      if (!match) continue;
      const lead = normalizeVehicleLead(row, match);
      if (lead) seen.set(lead.id, lead);
    }
  }

  const leads = [...seen.values()];
  return {
    vehicleId: vehicle.id,
    stockNumber: vehicle.stockNumber || null,
    vin: vehicle.vin || null,
    leadCount: leads.length,
    newestLeadAt: newestLeadAt(leads),
    page: 1,
    limit,
    total: leads.length,
    leads,
    source: "search",
    proposedAvailable: false,
  };
}

export async function fetchVehicleLeadSummaries(
  vehicleIds: string[],
  token: string,
): Promise<{ summaries: VehicleLeadSummary[]; proposedAvailable: boolean }> {
  const requested = [...new Set(vehicleIds.map((id) => id.trim()).filter(Boolean))];
  if (requested.length === 0) return { summaries: [], proposedAvailable: true };

  const collected: VehicleLeadSummary[] = [];
  try {
    for (const ids of chunkIds(requested)) {
      const response = await apiClient.get(VEHICLE_LEAD_SUMMARIES_PATH, {
        headers: { Authorization: `Bearer ${token}` },
        params: { ids: ids.join(",") },
      });
      collected.push(...parseLeadSummaries(response.data));
    }
    return { summaries: summariesWithMissingAsZero(requested, collected), proposedAvailable: true };
  } catch (error) {
    if (isMissingEndpoint(error)) return { summaries: [], proposedAvailable: false };
    throw error;
  }
}
