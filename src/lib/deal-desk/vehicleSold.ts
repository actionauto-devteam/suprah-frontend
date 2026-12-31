/**
 * Sold-vehicle guard helpers. Pure so node tests can load this file.
 *
 * A deal is flagged when its stock/VIN sold on another deal or left
 * inventory. The banner, queue badge, and 409 handlers all read from here.
 */

export interface VehicleSoldFlag {
  stockNumber: string | null;
  vin: string | null;
  soldOnDealId: string | null;
  soldOnDealNumber: number | null;
  source: string;
  at: string;
  resolvedAt: string | null;
}

export interface VehicleAlternative {
  vehicleId: string;
  stockNumber: string;
  vin: string;
  year: number | null;
  make: string;
  model: string;
  trim: string;
  bodyType: string;
  miles: number | null;
  price: number | null;
  bookValue: number | null;
  photoUrl: string;
  bestLender: { id: string; name: string } | null;
  rate: number | null;
  termMonths: number | null;
  payment: number | null;
  ltv: number | null;
  closeness: number | null;
}

export interface VehicleUnavailableConflict {
  message: string;
  code: string;
  source: string;
  soldOnDealId: string | null;
  soldOnDealNumber: number | null;
  alternatives: VehicleAlternative[];
  canOverride: boolean;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value != null && (typeof value === 'number' || typeof value === 'boolean') ? String(value) : '';
}

function finite(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const n = Number(value.replace(/[$,\s]/g, ''));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function iso(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  const s = text(value);
  return s || null;
}

export function readVehicleSold(value: unknown): VehicleSoldFlag | null {
  const row = asRecord(value);
  if (!row) return null;
  const at = iso(row.at);
  if (!at) return null;
  return {
    stockNumber: text(row.stockNumber) || null,
    vin: text(row.vin) || null,
    soldOnDealId: text(row.soldOnDealId) || null,
    soldOnDealNumber: finite(row.soldOnDealNumber),
    source: text(row.source) || 'deal',
    at,
    resolvedAt: iso(row.resolvedAt),
  };
}

/** Unresolved flag only. A resolved flag is treated as gone. */
export function unresolvedVehicleSold(deal: unknown): VehicleSoldFlag | null {
  const row = asRecord(deal);
  const flag = readVehicleSold(row?.vehicleSold);
  if (!flag || flag.resolvedAt) return null;
  return flag;
}

export function isVehicleSold(deal: unknown): boolean {
  return unresolvedVehicleSold(deal) != null;
}

export function vehicleSoldBannerText(deal: unknown): string | null {
  const flag = unresolvedVehicleSold(deal);
  if (!flag) return null;
  const stock = flag.stockNumber || 'this unit';
  if (flag.soldOnDealNumber != null) return `Stock ${stock} sold on Deal #${flag.soldOnDealNumber}`;
  if (flag.source === 'dealerscloud') return `Stock ${stock} is sold in DealersCloud`;
  return `Stock ${stock} is sold or no longer in inventory`;
}

export function vehicleSoldBadgeLabel(deal: unknown): string | null {
  const flag = unresolvedVehicleSold(deal);
  if (!flag) return null;
  return 'Vehicle sold';
}

export function vehicleSoldQueueQuery(on: boolean): { vehicleSold?: 'true' } {
  return on ? { vehicleSold: 'true' } : {};
}

function lenderOf(value: unknown): { id: string; name: string } | null {
  const row = asRecord(value);
  if (!row) return null;
  const name = text(row.name);
  const id = text(row.id);
  if (!name && !id) return null;
  return { id, name: name || 'Lender' };
}

export function readVehicleAlternative(value: unknown): VehicleAlternative | null {
  const row = asRecord(value);
  if (!row) return null;
  const vehicleId = text(row.vehicleId || row.id);
  const stockNumber = text(row.stockNumber);
  if (!vehicleId && !stockNumber) return null;
  return {
    vehicleId,
    stockNumber,
    vin: text(row.vin),
    year: finite(row.year),
    make: text(row.make),
    model: text(row.model),
    trim: text(row.trim),
    bodyType: text(row.bodyType || row.bodyStyle),
    miles: finite(row.miles ?? row.mileage),
    price: finite(row.price),
    bookValue: finite(row.bookValue),
    photoUrl: text(row.photoUrl),
    bestLender: lenderOf(row.bestLender),
    rate: finite(row.rate),
    termMonths: finite(row.termMonths ?? row.term),
    payment: finite(row.payment),
    ltv: finite(row.ltv),
    closeness: finite(row.closeness),
  };
}

export function readVehicleAlternatives(value: unknown): VehicleAlternative[] {
  if (!Array.isArray(value)) return [];
  const out: VehicleAlternative[] = [];
  for (const item of value) {
    const row = readVehicleAlternative(item);
    if (row) out.push(row);
  }
  return out;
}

export function alternativeVehicleLine(row: VehicleAlternative): string {
  return [row.year, row.make, row.model, row.trim].filter(Boolean).join(' ') || row.stockNumber || 'Vehicle';
}

export function formatMoney(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0, minimumFractionDigits: 0 });
}

export function formatPayment(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return `${formatMoney(value)}/mo`;
}

export function formatRate(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return `${value}%`;
}

function payloadOf(error: unknown): Record<string, unknown> | null {
  if (!error || typeof error !== 'object') return null;
  const err = error as { payload?: unknown; body?: unknown };
  return asRecord(err.payload) || asRecord(err.body) || asRecord(error);
}

function errorsOf(payload: Record<string, unknown> | null): Record<string, unknown>[] {
  if (!payload) return [];
  const inner = asRecord(payload.data);
  const list = Array.isArray(payload.errors) ? payload.errors : Array.isArray(inner?.errors) ? inner!.errors : [];
  return list.map(asRecord).filter((row): row is Record<string, unknown> => !!row);
}

/**
 * 409 from create / save / start-from-lead when the unit is sold.
 * Approve and start-F&I send the same status with a message and no alternatives.
 */
export function parseVehicleUnavailable(error: unknown, opts?: { isManager?: boolean }): VehicleUnavailableConflict | null {
  if (!error || typeof error !== 'object') return null;
  const status = finite((error as { status?: unknown }).status);
  const payload = payloadOf(error);
  const message = text((error as { message?: unknown }).message) || text(payload?.message);
  const rows = errorsOf(payload);
  const first = rows[0] || null;
  const code = text(first?.code);
  const soldHint = /sold on Deal|sold or unavailable|sold or no longer/i.test(message);
  if (status !== 409 && !soldHint && code !== 'VEHICLE_UNAVAILABLE') return null;
  if (status != null && status !== 409 && status !== 0) return null;
  if (!soldHint && code !== 'VEHICLE_UNAVAILABLE' && status !== 409) return null;
  if (status === 409 && !soldHint && code !== 'VEHICLE_UNAVAILABLE' && !/reassign/i.test(message)) return null;
  return {
    message: message || 'This vehicle is sold or unavailable.',
    code: code || (soldHint ? 'VEHICLE_UNAVAILABLE' : ''),
    source: text(first?.source),
    soldOnDealId: text(first?.soldOnDealId) || null,
    soldOnDealNumber: finite(first?.soldOnDealNumber),
    alternatives: readVehicleAlternatives(first?.alternatives),
    canOverride: !!opts?.isManager && (code === 'VEHICLE_UNAVAILABLE' || /Pick a different unit/i.test(message)),
  };
}

export function isFiBlockedBySoldVehicle(error: unknown): boolean {
  const parsed = parseVehicleUnavailable(error);
  if (!parsed) return false;
  return /before moving to F&I|Reassign a vehicle or mark/i.test(parsed.message);
}

export interface ReassignOptionsResult {
  enabled: boolean;
  priceBandPercent: number | null;
  total: number;
  page: number;
  limit: number;
  top: VehicleAlternative[];
  options: VehicleAlternative[];
}

export function parseReassignOptions(value: unknown): ReassignOptionsResult {
  const row = asRecord(value) || {};
  const inner = asRecord(row.data) && !('options' in row) && !('enabled' in row) ? asRecord(row.data)! : row;
  return {
    enabled: inner.enabled !== false,
    priceBandPercent: finite(inner.priceBandPercent),
    total: finite(inner.total) ?? 0,
    page: finite(inner.page) ?? 1,
    limit: finite(inner.limit) ?? 50,
    top: readVehicleAlternatives(inner.top),
    options: readVehicleAlternatives(inner.options),
  };
}

/** Top 3 first, then the rest, without duplicating a unit already in `top`. */
export function reassignDialogRows(result: ReassignOptionsResult, showAll: boolean): VehicleAlternative[] {
  const top = result.top.length ? result.top : result.options.slice(0, 3);
  if (!showAll) return top;
  const seen = new Set(top.map((row) => row.vehicleId || row.stockNumber));
  const rest = result.options.filter((row) => !seen.has(row.vehicleId || row.stockNumber));
  return [...top, ...rest];
}
