import { apiClient } from "@/lib/api-client";
import { STATE_ZIP_MAP } from "@/components/create-load/types";

/**
 * The address forms' ZIP check (2026-12-01). Choosing a state fills in that
 * state's capital ZIP (California: 95814, Sacramento), so a typed city could
 * keep a ZIP from somewhere else. The server looks up the typed street
 * address (its real ZIP and city) and the typed ZIP (its city). The form then
 * fills in the right ZIP when the ZIP is still the filled-in or empty one, or
 * warns when a typed ZIP doesn't fit. It never blocks saving.
 */

export type AddressCheckInput = { address: string; city: string; state: string; zip: string };

export type AddressCheckResult = {
  available: boolean;
  address: { zip: string; city: string } | null;
  zip: { city: string; state: string } | null;
};

export type ZipAdvice =
  | { kind: "fill"; zip: string; message: string }
  | { kind: "mismatch"; zip: string; message: string }
  | { kind: "warning"; message: string };

const clean = (value: unknown) => String(value ?? "").trim();
const sameText = (a: string, b: string) => a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().replace(/\s+/g, " ").toLowerCase();

/** Enough has been typed for a useful check. */
export function readyToCheck(input: AddressCheckInput): boolean {
  const state = clean(input.state).toUpperCase();
  if (!/^[A-Z]{2}$/.test(state)) return false;
  const streetReady = clean(input.address).length >= 3 && clean(input.city).length >= 2;
  return streetReady || /^\d{5}$/.test(clean(input.zip));
}

/** The key the same check is reused under. */
export function addressCheckKey(input: AddressCheckInput): string {
  return [input.address, input.city, input.state, input.zip].map((v) => clean(v).toLowerCase()).join("|");
}

export async function fetchAddressCheck(input: AddressCheckInput, signal?: AbortSignal): Promise<AddressCheckResult | null> {
  try {
    const response = await apiClient.get("/api/quote-requests/address-check", {
      params: {
        address: clean(input.address).slice(0, 200),
        city: clean(input.city).slice(0, 100),
        state: clean(input.state).toUpperCase().slice(0, 2),
        zip: clean(input.zip).slice(0, 10),
      },
      signal,
    });
    const data = response.data?.data;
    if (!data || data.available !== true) return null;
    return {
      available: true,
      address: data.address && /^\d{5}$/.test(String(data.address.zip)) ? { zip: String(data.address.zip), city: String(data.address.city ?? "") } : null,
      zip: data.zip ? { city: String(data.zip.city ?? ""), state: String(data.zip.state ?? "") } : null,
    };
  } catch {
    // A check that can't run never gets in the way of the form.
    return null;
  }
}

/** What the form should do about the ZIP, or null when it fits (or can't be told). */
export function zipAdvice(input: AddressCheckInput, check: AddressCheckResult | null): ZipAdvice | null {
  if (!check?.available) return null;
  const zip = clean(input.zip);
  const city = clean(input.city);
  const state = clean(input.state).toUpperCase();
  const capitalZip = STATE_ZIP_MAP[state] ?? "";

  if (check.address) {
    const real = check.address;
    if (real.zip === zip) return null;
    const where = real.city ? ` (${real.city})` : "";
    if (!zip || zip === capitalZip) {
      return { kind: "fill", zip: real.zip, message: `ZIP set to ${real.zip} from the street address${where}.` };
    }
    return { kind: "mismatch", zip: real.zip, message: `This street address is in ZIP ${real.zip}${where}, not ${zip}.` };
  }

  if (check.zip && /^\d{5}$/.test(zip) && city) {
    const zipCity = clean(check.zip.city);
    const zipState = clean(check.zip.state).toUpperCase();
    const cityFits = !zipCity || sameText(zipCity, city);
    const stateFits = !zipState || zipState === state;
    if (cityFits && stateFits) return null;
    const place = [zipCity, zipState].filter(Boolean).join(", ");
    return {
      kind: "warning",
      message: `ZIP ${zip} is in ${place}, not ${city}${state ? `, ${state}` : ""}. Check the city and ZIP, or pick the address on the map.`,
    };
  }
  return null;
}
