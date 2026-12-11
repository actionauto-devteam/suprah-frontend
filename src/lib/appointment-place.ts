/**
 * Where a customer appointment happens (2026-12-11). The Schedule form offers
 * the dealership's stores (their address comes from Online booking), a Suprah
 * Meet room made when the appointment is saved, or a typed address.
 */

export type AppointmentStore = { code: string; name: string; address: string }
export type AppointmentLocations = { stores: AppointmentStore[]; meetRooms: boolean }

export const NO_LOCATION = "none"
export const OTHER_LOCATION = "other"
export const MEET_ROOM = "meet"
const STORE_PREFIX = "store:"

export const storeChoice = (code: string) => `${STORE_PREFIX}${code}`

export function storeCodeOf(choice: string): string | null {
  return choice.startsWith(STORE_PREFIX) ? choice.slice(STORE_PREFIX.length) || null : null
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "")

/** Reads the server's answer, dropping anything that is not a usable store. */
export function readAppointmentLocations(body: unknown): AppointmentLocations {
  const data = (body as { data?: { stores?: unknown; meetRooms?: unknown } } | null)?.data
  const stores = Array.isArray(data?.stores) ? data.stores : []
  const seen = new Set<string>()
  const usable: AppointmentStore[] = []
  for (const item of stores) {
    const store = item as Record<string, unknown> | null
    const code = text(store?.code)
    if (!code || seen.has(code)) continue
    seen.add(code)
    usable.push({ code, name: text(store?.name) || code, address: text(store?.address) })
  }
  return { stores: usable, meetRooms: data?.meetRooms === true }
}

/** The address line the customer is sent, the same way the server writes it. */
export function storeAddressText(store: Pick<AppointmentStore, "name" | "address">): string {
  return [store.name, store.address].map(text).filter(Boolean).join(", ")
}

/**
 * The place fields for the create request. The server fills in a store's
 * address and the room link; a typed address is marked so the customer's
 * texts send it instead of guessing the store.
 */
export function placePayload(
  choice: string,
  typedLocation: string,
): { location?: string; locationTyped?: true; storeCode?: string; generateMeetingRoom?: true } {
  if (choice === MEET_ROOM) return { generateMeetingRoom: true }
  const storeCode = storeCodeOf(choice)
  if (storeCode) return { storeCode }
  if (choice === OTHER_LOCATION) {
    const location = text(typedLocation)
    return location ? { location, locationTyped: true } : {}
  }
  return {}
}

/** Saved forms from before the dropdown only had a typed location. */
export function draftLocationChoice(choice: unknown, location: unknown): string {
  if (typeof choice === "string" && choice) return choice
  return text(location) ? OTHER_LOCATION : NO_LOCATION
}
