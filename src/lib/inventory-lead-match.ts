export type VehicleLeadMatch = "vehicleId" | "vin" | "stock" | "search";

export interface VehicleLead {
  id: string;
  firstName: string;
  lastName: string;
  source: string;
  status: string;
  assignedTo: string | null;
  salesperson: string;
  phone?: string;
  createdAt: string | null;
  lastContactAt: string | null;
  match: VehicleLeadMatch;
}

export interface VehicleLeadsResponse {
  vehicleId: string;
  stockNumber: string | null;
  vin: string | null;
  leadCount: number;
  newestLeadAt: string | null;
  page: number;
  limit: number;
  total: number;
  leads: VehicleLead[];
}

export interface VehicleLeadSummary {
  vehicleId: string;
  leadCount: number;
  newestLeadAt: string | null;
}

export const LEAD_SUMMARY_CHUNK_SIZE = 50;
export const VEHICLE_LEADS_MAX_LIMIT = 100;

export interface LeadMatchVehicle {
  id: string;
  vin?: string | null;
  stockNumber?: string | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim();
}

function leadId(raw: Record<string, unknown>): string {
  return text(raw.id || raw._id);
}

function assignedToOf(raw: Record<string, unknown>): string | null {
  const assigned = raw.assignedTo;
  if (!assigned) return null;
  if (typeof assigned === "string") return assigned.trim() || null;
  const assignedObj = asRecord(assigned);
  return assignedObj ? text(assignedObj.id || assignedObj._id) || null : String(assigned);
}

function salespersonOf(raw: Record<string, unknown>): string {
  const named = text(raw.salesperson);
  if (named) return named;
  const assigned = raw.assignedTo;
  if (typeof assigned === "string" && assigned && !/^[a-f0-9]{24}$/i.test(assigned)) return assigned;
  const assignedObj = asRecord(assigned);
  if (assignedObj) return text(assignedObj.name || assignedObj.fullName || assignedObj.email) || "Assigned";
  if (assigned) return "Assigned";
  return "Unassigned";
}

function lastContactOf(raw: Record<string, unknown>): string | null {
  const followUp = asRecord(raw.followUp);
  return (
    text(raw.lastContactAt) ||
    text(followUp?.lastActivityAt) ||
    text(followUp?.lastCustomerActivityAt) ||
    text(followUp?.lastRepResponseAt) ||
    text(raw.updatedAt) ||
    text(raw.createdAt) ||
    null
  );
}

function matchOf(raw: Record<string, unknown>, fallback: VehicleLeadMatch): VehicleLeadMatch {
  const value = text(raw.match);
  if (value === "vehicleId" || value === "vin" || value === "stock" || value === "search") return value;
  return fallback;
}

export function normalizeVehicleLead(raw: unknown, match: VehicleLeadMatch = "search"): VehicleLead | null {
  const row = asRecord(raw);
  if (!row) return null;
  const id = leadId(row);
  if (!id) return null;
  return {
    id,
    firstName: text(row.firstName) || "Unknown",
    lastName: text(row.lastName),
    source: text(row.source) || "Unknown",
    status: text(row.status) || "New",
    assignedTo: assignedToOf(row),
    salesperson: salespersonOf(row),
    phone: text(row.phone) || undefined,
    createdAt: text(row.createdAt) || null,
    lastContactAt: lastContactOf(row),
    match: matchOf(row, match),
  };
}

export function chunkIds(ids: string[], size = LEAD_SUMMARY_CHUNK_SIZE): string[][] {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += size) chunks.push(unique.slice(i, i + size));
  return chunks;
}

export function summariesWithMissingAsZero(
  requestedIds: string[],
  summaries: VehicleLeadSummary[],
): VehicleLeadSummary[] {
  const byId = new Map(summaries.map((row) => [row.vehicleId, row]));
  return requestedIds.map((vehicleId) => byId.get(vehicleId) || { vehicleId, leadCount: 0, newestLeadAt: null });
}

export function parseVehicleLeadsResponse(payload: unknown, vehicle: LeadMatchVehicle): VehicleLeadsResponse {
  const root = asRecord(payload);
  const data = asRecord(root?.data) || root || {};
  const leads = (Array.isArray(data.leads) ? data.leads : [])
    .map((row) => normalizeVehicleLead(row, leadMatchesVehicle(row, vehicle) || "search"))
    .filter((row): row is VehicleLead => Boolean(row));
  return {
    vehicleId: text(data.vehicleId) || vehicle.id,
    stockNumber: text(data.stockNumber) || vehicle.stockNumber || null,
    vin: text(data.vin) || vehicle.vin || null,
    leadCount: Math.max(0, Number(data.leadCount ?? leads.length) || 0),
    newestLeadAt: text(data.newestLeadAt) || newestLeadAt(leads),
    page: Math.max(1, Number(data.page ?? 1) || 1),
    limit: Math.max(1, Number(data.limit ?? leads.length) || 1),
    total: Math.max(0, Number(data.total ?? leads.length) || 0),
    leads,
  };
}

export function parseLeadSummaries(payload: unknown): VehicleLeadSummary[] {
  const root = asRecord(payload);
  const data = asRecord(root?.data) || root;
  const rows = Array.isArray(data?.summaries) ? data.summaries : [];
  return rows
    .map((row) => {
      const item = asRecord(row);
      if (!item) return null;
      const vehicleId = text(item.vehicleId);
      if (!vehicleId) return null;
      return {
        vehicleId,
        leadCount: Math.max(0, Number(item.leadCount ?? 0) || 0),
        newestLeadAt: text(item.newestLeadAt) || null,
      } satisfies VehicleLeadSummary;
    })
    .filter((row): row is VehicleLeadSummary => Boolean(row));
}

export function leadMatchesVehicle(lead: unknown, vehicle: LeadMatchVehicle): VehicleLead["match"] | null {
  const row = asRecord(lead);
  if (!row) return null;
  const vehicleId = text(row.vehicleId && typeof row.vehicleId === "object" ? (row.vehicleId as { _id?: unknown })._id : row.vehicleId);
  if (vehicleId && vehicleId === vehicle.id) return "vehicleId";

  const interest = asRecord(row.vehicle);
  const leadVin = text(interest?.vin).toUpperCase();
  const vehicleVin = text(vehicle.vin).toUpperCase();
  if (leadVin && vehicleVin && leadVin === vehicleVin) return "vin";

  const leadStock = text(interest?.stock || interest?.stockNumber).toUpperCase();
  const vehicleStock = text(vehicle.stockNumber).toUpperCase();
  if (leadStock && vehicleStock && leadStock === vehicleStock && vehicleStock !== "N/A") return "stock";
  return null;
}

export function newestLeadAt(leads: VehicleLead[]): string | null {
  let newest: string | null = null;
  let newestMs = 0;
  for (const lead of leads) {
    const stamp = lead.createdAt || lead.lastContactAt;
    const ms = stamp ? Date.parse(stamp) : Number.NaN;
    if (Number.isFinite(ms) && ms >= newestMs) {
      newestMs = ms;
      newest = stamp;
    }
  }
  return newest;
}

export function isMissingEndpoint(error: unknown): boolean {
  const status = (error as { response?: { status?: number }; status?: number } | null)?.response?.status
    ?? (error as { status?: number } | null)?.status;
  return status === 404 || status === 405;
}
