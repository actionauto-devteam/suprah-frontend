/**
 * Public customer turn-car shopping page.
 * GET /api/public/turn-cars/:token — no auth. Rates and credit fields appear
 * only when the FM turned them on and the server included them.
 */

import {
  formatDown,
  formatMiles,
  formatMoney,
  formatPayment,
  formatPaymentDown,
  formatRate,
  publicTurnCarsApiPath,
  queryString,
  vehicleTitle,
} from './turnCars';

export type PublicTurnCarSort = 'best_fit' | 'payment_asc' | 'down_asc' | 'price_asc' | 'miles_asc' | 'year_desc';

export interface PublicTurnCarFilters {
  q?: string;
  bodyType?: string;
  make?: string;
  maxPayment?: number | string | null;
  maxDown?: number | string | null;
  maxMiles?: number | string | null;
  minYear?: number | string | null;
  noCoSigner?: boolean;
  sort?: PublicTurnCarSort | string;
  page?: number;
  limit?: number;
}

export interface PublicTurnCar {
  vehicleId: string;
  photoUrl: string;
  year: number | null;
  make: string;
  model: string;
  trim: string;
  bodyType: string;
  color: string;
  miles: number | null;
  price: number | null;
  estimatedPayment: number | null;
  estimatedDown: number | null;
  isNew: boolean;
  coSignerRequired: boolean | null;
  rate?: number | null;
  termMonths?: number | null;
  bestLender?: { id: string; name: string } | null;
  ltv?: number | null;
  backendRoom?: number | null;
  stips?: string[];
  coSignerReason?: string | null;
}

export interface PublicTurnCarsView {
  dealershipName: string;
  customerFirstName: string;
  disclaimer: string;
  updatedAt: string | null;
  version: number | null;
  cars: PublicTurnCar[];
  facets: {
    bodyTypes: string[];
    makes: string[];
    minPayment: number | null;
    maxPayment: number | null;
    minDown: number | null;
    maxDown: number | null;
    totalCount: number;
    filteredCount: number;
  };
  page: number;
  limit: number;
  totalCount: number;
  filteredCount: number;
}

export type PublicTurnCarsResult =
  | { kind: 'ready'; view: PublicTurnCarsView }
  | { kind: 'expired'; message: string }
  | { kind: 'unavailable'; message: string };

const PUBLIC_SORTS = new Set(['best_fit', 'payment_asc', 'down_asc', 'price_asc', 'miles_asc', 'year_desc']);
const EXPIRED = 'This cars link is not valid.';
const UNAVAILABLE = 'We couldn’t load these cars. Open the link from your text again.';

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

function unwrap(value: unknown): Record<string, unknown> | null {
  const row = asRecord(value);
  if (!row) return null;
  const inner = asRecord(row.data);
  if (inner && (row.success != null || row.statusCode != null) && !('cars' in row) && !('dealershipName' in row)) return inner;
  return row;
}

export function publicTurnCarsQuery(filters: PublicTurnCarFilters = {}): Record<string, string> {
  const q: Record<string, string> = {};
  const keyword = text(filters.q);
  if (keyword) q.q = keyword;
  const bodyType = text(filters.bodyType);
  if (bodyType) q.bodyType = bodyType;
  const make = text(filters.make);
  if (make) q.make = make;
  const maxPayment = finite(filters.maxPayment);
  if (maxPayment != null) q.maxPayment = String(maxPayment);
  const maxDown = finite(filters.maxDown);
  if (maxDown != null) q.maxDown = String(maxDown);
  const maxMiles = finite(filters.maxMiles);
  if (maxMiles != null) q.maxMiles = String(maxMiles);
  const minYear = finite(filters.minYear);
  if (minYear != null) q.minYear = String(minYear);
  if (filters.noCoSigner) q.noCoSigner = 'true';
  const sort = text(filters.sort);
  if (PUBLIC_SORTS.has(sort) && sort !== 'best_fit') q.sort = sort;
  if (filters.page && filters.page > 1) q.page = String(filters.page);
  if (filters.limit) q.limit = String(filters.limit);
  return q;
}

export function publicTurnCarsRequestPath(token: unknown, filters: PublicTurnCarFilters = {}): string {
  return `${publicTurnCarsApiPath(token)}${queryString(publicTurnCarsQuery(filters))}`;
}

export function greetingFor(firstName: unknown): string {
  const name = text(firstName);
  return name ? `Hi ${name}, here are cars you're pre-qualified for` : 'Here are cars you’re pre-qualified for';
}

export function updatedLabel(iso: unknown): string | null {
  const when = text(iso);
  if (!when) return null;
  const d = new Date(when);
  if (Number.isNaN(d.getTime())) return null;
  return `Updated ${d.toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

export function publicCarTitle(car: PublicTurnCar): string {
  return vehicleTitle(car);
}

export function publicPaymentLine(car: PublicTurnCar): string {
  return formatPaymentDown(car.estimatedPayment, car.estimatedDown);
}

function readPublicCar(value: unknown): PublicTurnCar | null {
  const row = asRecord(value);
  if (!row) return null;
  const vehicleId = text(row.vehicleId || row.id);
  if (!vehicleId) return null;
  const car: PublicTurnCar = {
    vehicleId,
    photoUrl: text(row.photoUrl),
    year: finite(row.year),
    make: text(row.make),
    model: text(row.model),
    trim: text(row.trim),
    bodyType: text(row.bodyType),
    color: text(row.color),
    miles: finite(row.miles),
    price: finite(row.price),
    estimatedPayment: finite(row.estimatedPayment ?? row.payment),
    estimatedDown: finite(row.estimatedDown ?? row.downNeeded),
    isNew: row.isNew === true,
    coSignerRequired: row.coSignerRequired === true ? true : row.coSignerRequired === false ? false : null,
  };
  if (row.rate != null) car.rate = finite(row.rate);
  if (row.termMonths != null) car.termMonths = finite(row.termMonths);
  const lender = asRecord(row.bestLender);
  if (lender) car.bestLender = { id: text(lender.id), name: text(lender.name) || 'Lender' };
  if (row.ltv != null) car.ltv = finite(row.ltv);
  if (row.backendRoom != null) car.backendRoom = finite(row.backendRoom);
  if (Array.isArray(row.stips)) car.stips = row.stips.map(text).filter(Boolean);
  if (row.coSignerReason != null) car.coSignerReason = text(row.coSignerReason) || null;
  return car;
}

export function readPublicTurnCars(status: number, body: unknown): PublicTurnCarsResult {
  const envelope = asRecord(body);
  const code = finite(envelope?.statusCode) ?? status;
  if (status === 404 || code === 404) {
    const message = text(envelope?.message) || EXPIRED;
    return { kind: 'expired', message };
  }
  if (status < 200 || status >= 300 || envelope?.success === false) return { kind: 'unavailable', message: UNAVAILABLE };
  const row = unwrap(body);
  if (!row) return { kind: 'unavailable', message: UNAVAILABLE };
  const facets = asRecord(row.facets) || {};
  const cars = Array.isArray(row.cars) ? row.cars.map(readPublicCar).filter((car): car is PublicTurnCar => !!car) : [];
  return {
    kind: 'ready',
    view: {
      dealershipName: text(row.dealershipName),
      customerFirstName: text(row.customerFirstName),
      disclaimer: text(row.disclaimer) || 'Estimates are subject to final lender approval.',
      updatedAt: text(row.updatedAt) || null,
      version: finite(row.version),
      cars,
      facets: {
        bodyTypes: Array.isArray(facets.bodyTypes) ? facets.bodyTypes.map(text).filter(Boolean) : [],
        makes: Array.isArray(facets.makes) ? facets.makes.map(text).filter(Boolean) : [],
        minPayment: finite(facets.minPayment),
        maxPayment: finite(facets.maxPayment),
        minDown: finite(facets.minDown),
        maxDown: finite(facets.maxDown),
        totalCount: finite(facets.totalCount) ?? finite(row.totalCount) ?? cars.length,
        filteredCount: finite(facets.filteredCount) ?? finite(row.filteredCount) ?? cars.length,
      },
      page: finite(row.page) ?? 1,
      limit: finite(row.limit) ?? 24,
      totalCount: finite(row.totalCount) ?? cars.length,
      filteredCount: finite(row.filteredCount) ?? cars.length,
    },
  };
}

export async function loadPublicTurnCars(
  token: string,
  filters: PublicTurnCarFilters = {},
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<PublicTurnCarsResult> {
  const clean = text(token);
  if (!clean || clean.length > 512) return { kind: 'expired', message: EXPIRED };
  try {
    const res = await fetchImpl(publicTurnCarsRequestPath(clean, filters), {
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
      headers: { Accept: 'application/json' },
    });
    const body = await res.json().catch(() => null);
    return readPublicTurnCars(res.status, body);
  } catch {
    return { kind: 'unavailable', message: 'We couldn’t load these cars. Check your connection and try the link again.' };
  }
}

export async function pickPublicTurnCar(
  token: string,
  vehicleId: string,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const clean = text(token);
  const id = text(vehicleId);
  if (!clean || !id) return { ok: false, message: 'That car isn’t on this list.' };
  try {
    const res = await fetchImpl(`${publicTurnCarsApiPath(clean)}/pick`, {
      method: 'POST',
      cache: 'no-store',
      credentials: 'omit',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ vehicleId: id }),
    });
    const body = await res.json().catch(() => null);
    if (res.status === 404) return { ok: false, message: text(asRecord(body)?.message) || EXPIRED };
    if (!res.ok) return { ok: false, message: text(asRecord(body)?.message) || 'Couldn’t save that pick. Try again.' };
    return { ok: true };
  } catch {
    return { ok: false, message: 'Couldn’t save that pick. Check your connection and try again.' };
  }
}

export function pickThanks(dealershipName: unknown): string {
  const dealer = text(dealershipName) || 'The dealership';
  return `Thanks! ${dealer} will reach out.`;
}

export { formatDown, formatMiles, formatMoney, formatPayment, formatRate };
