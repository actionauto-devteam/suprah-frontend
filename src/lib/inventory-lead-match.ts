export interface VehicleLead {
  id: string;
  firstName: string;
  lastName: string;
  source: string;
  salesperson: string;
  lastContactAt: string | null;
  createdAt: string | null;
  status: string;
  phone?: string;
  match: "vehicleId" | "vin" | "stock" | "search";
}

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

function salespersonOf(raw: Record<string, unknown>): string {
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
    text(followUp?.lastActivityAt) ||
    text(followUp?.lastCustomerActivityAt) ||
    text(followUp?.lastRepResponseAt) ||
    text(raw.updatedAt) ||
    text(raw.createdAt) ||
    null
  );
}

export function normalizeVehicleLead(raw: unknown, match: VehicleLead["match"] = "search"): VehicleLead | null {
  const row = asRecord(raw);
  if (!row) return null;
  const id = leadId(row);
  if (!id) return null;
  return {
    id,
    firstName: text(row.firstName) || "Unknown",
    lastName: text(row.lastName),
    source: text(row.source) || "Unknown",
    salesperson: salespersonOf(row),
    lastContactAt: lastContactOf(row),
    createdAt: text(row.createdAt) || null,
    status: text(row.status) || "New",
    phone: text(row.phone) || undefined,
    match,
  };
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
