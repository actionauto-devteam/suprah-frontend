import { apiClient } from "@/lib/api-client";
import { distanceMiles } from "@/lib/driver-load-compatibility";
import { placeAddressText, placePin, type LoadPlace } from "@/lib/load-navigation";

export type StopPosition = { lat: number; lng: number };

const validPosition = (value: unknown): StopPosition | null => {
  const item = value as { lat?: unknown; lng?: unknown } | null;
  const lat = Number(item?.lat);
  const lng = Number(item?.lng);
  return item && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
};

type PlaceLookupOptions = { getToken: () => Promise<string | null | undefined>; mapboxToken?: string | null };

/**
 * Where a load stop is on the map, most exact first: the pin the dispatcher
 * placed in Create Load, then the address looked up (lookupPlacePosition).
 * Null when it can't be placed.
 */
export async function resolveStopPosition(place: LoadPlace, options: PlaceLookupOptions): Promise<StopPosition | null> {
  const pin = placePin(place);
  if (pin) return pin;
  const query = placeAddressText(place);
  return query ? lookupPlacePosition(query, options) : null;
}

/**
 * The server's place service couldn't answer just now (a network problem, a
 * busy server). Callers show no pin and try again later, instead of asking
 * another map service that could put the stop somewhere else (2026-12-01).
 */
export class PlaceLookupUnavailableError extends Error {
  constructor() {
    super("The place lookup couldn't be reached.");
    this.name = "PlaceLookupUnavailableError";
  }
}

/**
 * Where a US place or address is (2026-11-12): the server's place service
 * (Amazon Location once it's switched on, Google until then). Mapbox's
 * geocoder in the browser only when the server has no place service set up,
 * so with Amazon on every lookup goes through Amazon. When the server can't be
 * reached this throws PlaceLookupUnavailableError (2026-12-01): a different
 * service could place a messy address miles from where the route goes.
 */
export async function lookupPlacePosition(query: string, options: PlaceLookupOptions): Promise<StopPosition | null> {
  const text = query.trim();
  if (!text) return null;
  let token: string | null | undefined;
  try {
    token = await options.getToken();
  } catch {
    throw new PlaceLookupUnavailableError();
  }
  if (token) {
    let data: { position?: unknown; available?: unknown } | undefined;
    try {
      const response = await apiClient.get("/api/driver-tracking/places/lookup", {
        params: { q: text.slice(0, 200) },
        headers: { Authorization: `Bearer ${token}` },
      });
      data = response.data?.data;
    } catch {
      throw new PlaceLookupUnavailableError();
    }
    const position = validPosition(data?.position);
    if (position) return position;
    // The server's service answered and found nothing: no second lookup.
    if (data?.available !== false) return null;
  }

  const mapboxToken = options.mapboxToken?.trim();
  if (mapboxToken) {
    try {
      const response = await fetch(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(text)}.json?access_token=${encodeURIComponent(mapboxToken)}&limit=1&country=US`,
      );
      const json = await response.json();
      const center = json?.features?.[0]?.center;
      if (Array.isArray(center)) return validPosition({ lng: center[0], lat: center[1] });
    } catch {
      // No position: the stop is listed under the map without a pin.
    }
  }
  return null;
}

/**
 * Wider than the continental US. A driver and a stop further apart than this
 * (a phone tested abroad, a bad address) aren't framed together or joined by
 * a line: one view would span the globe and the line would wrap the wrong way.
 */
export const MAX_STOP_LINE_MILES = 3000;

export function withinTripRange(from: StopPosition, to: StopPosition): boolean {
  return distanceMiles(from, to) <= MAX_STOP_LINE_MILES;
}

/** "20 s", "3 min", "2 h" for the GPS status chip. */
export function formatShortAge(seconds: number): string {
  const wholeSeconds = Math.max(0, Math.round(seconds));
  if (wholeSeconds < 60) return `${wholeSeconds} s`;
  const minutes = Math.round(wholeSeconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.round(wholeSeconds / 3600)} h`;
}

/** "About 12 mi away (straight line)": only when there is no road route. */
export function describeStopDistance(from: StopPosition | null | undefined, to: StopPosition | null | undefined): string | null {
  if (!from || !to) return null;
  const miles = distanceMiles(from, to);
  if (miles < 0.2) return "Less than 0.2 mi away (straight line)";
  return `About ${miles < 10 ? miles.toFixed(1) : Math.round(miles).toLocaleString("en-US")} mi away (straight line)`;
}

const METERS_PER_MILE = 1609.344;

/** "About 412 mi by road", from the best route (2026-12-01). */
export function describeRoadDistance(meters: number | null | undefined): string | null {
  if (typeof meters !== "number" || !Number.isFinite(meters) || meters < 0) return null;
  const miles = meters / METERS_PER_MILE;
  if (miles < 0.2) return "Less than 0.2 mi away by road";
  return `About ${miles < 10 ? miles.toFixed(1) : Math.round(miles).toLocaleString("en-US")} mi by road`;
}

/**
 * Where the best route puts a stop (2026-12-01). For a stop without a saved
 * map pin, the map pin goes here, so it always sits where the route line ends
 * instead of where a separate address lookup guessed.
 */
export function routedStopPosition(
  route: { route: { stops?: { pickup?: unknown; delivery?: unknown } } | null } | null | undefined,
  kind: "pickup" | "delivery",
): StopPosition | null {
  return validPosition(route?.route?.stops?.[kind]);
}
