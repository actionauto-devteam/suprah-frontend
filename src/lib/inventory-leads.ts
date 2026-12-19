import { apiClient } from "@/lib/api-client";
import type { Vehicle } from "@/types/inventory";
import {
  isMissingEndpoint,
  leadMatchesVehicle,
  newestLeadAt,
  normalizeVehicleLead,
  type VehicleLead,
} from "@/lib/inventory-lead-match";

export {
  isMissingEndpoint,
  leadMatchesVehicle,
  newestLeadAt,
  normalizeVehicleLead,
  type VehicleLead,
};

export const VEHICLE_LEADS_PATH = (vehicleId: string) => `/api/vehicles/${vehicleId}/leads`;
export const VEHICLE_LEAD_SUMMARIES_PATH = "/api/vehicles/lead-summaries";

export interface VehicleLeadSummary {
  vehicleId: string;
  leadCount: number;
  newestLeadAt: string | null;
}

export interface VehicleLeadsResult {
  leads: VehicleLead[];
  source: "proposed" | "search";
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
): Promise<VehicleLeadsResult> {
  try {
    const response = await apiClient.get(VEHICLE_LEADS_PATH(vehicle.id), {
      headers: { Authorization: `Bearer ${token}` },
      params: { limit: 50 },
    });
    const leads = unwrapLeads(response.data)
      .map((row) => normalizeVehicleLead(row, leadMatchesVehicle(row, vehicle) || "search"))
      .filter((row): row is VehicleLead => Boolean(row));
    return { leads, source: "proposed", proposedAvailable: true };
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

  return { leads: [...seen.values()], source: "search", proposedAvailable: false };
}

export async function fetchVehicleLeadSummaries(
  vehicleIds: string[],
  token: string,
): Promise<{ summaries: VehicleLeadSummary[]; proposedAvailable: boolean }> {
  if (vehicleIds.length === 0) return { summaries: [], proposedAvailable: true };
  try {
    const response = await apiClient.get(VEHICLE_LEAD_SUMMARIES_PATH, {
      headers: { Authorization: `Bearer ${token}` },
      params: { ids: vehicleIds.join(",") },
    });
    const root = asRecord(response.data);
    const data = asRecord(root?.data) || root;
    const rows = Array.isArray(data?.summaries) ? data.summaries : Array.isArray(data) ? data : [];
    const summaries = rows
      .map((row) => {
        const item = asRecord(row);
        if (!item) return null;
        const vehicleId = text(item.vehicleId || item.id);
        if (!vehicleId) return null;
        return {
          vehicleId,
          leadCount: Math.max(0, Number(item.leadCount ?? 0) || 0),
          newestLeadAt: text(item.newestLeadAt) || null,
        } satisfies VehicleLeadSummary;
      })
      .filter((row): row is VehicleLeadSummary => Boolean(row));
    return { summaries, proposedAvailable: true };
  } catch (error) {
    if (isMissingEndpoint(error)) return { summaries: [], proposedAvailable: false };
    throw error;
  }
}
