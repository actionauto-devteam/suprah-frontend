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

export interface AppointmentPlace {
  choice: string
  /** The typed address when the choice is Other address. */
  typed: string
}

/** Where a saved appointment happens, as a choice in the same list as the Schedule form (2026-12-15). */
export function savedPlace(
  appointment: { location?: unknown; storeCode?: unknown; meetingRoomCode?: unknown } | null | undefined,
  stores: AppointmentStore[],
): AppointmentPlace {
  const location = text(appointment?.location)
  if (text(appointment?.meetingRoomCode)) return { choice: MEET_ROOM, typed: "" }
  const code = text(appointment?.storeCode)
  if (code) return { choice: storeChoice(code), typed: "" }
  if (!location) return { choice: NO_LOCATION, typed: "" }
  // Online bookings save the store's address without its code.
  const store = stores.find((item) => storeAddressText(item).toLowerCase() === location.toLowerCase())
  return store ? { choice: storeChoice(store.code), typed: "" } : { choice: OTHER_LOCATION, typed: location }
}

export const placeChanged = (saved: AppointmentPlace, edited: AppointmentPlace): boolean =>
  saved.choice !== edited.choice || (edited.choice === OTHER_LOCATION && text(saved.typed) !== text(edited.typed))

/** The place fields for an edit: nothing when it's the same, so other changes never move the appointment. */
export function editPlacePayload(
  saved: AppointmentPlace,
  edited: AppointmentPlace,
): { location?: string; locationTyped?: true; storeCode?: string } {
  if (!placeChanged(saved, edited) || edited.choice === MEET_ROOM) return {}
  if (edited.choice === NO_LOCATION) return { location: "" }
  return placePayload(edited.choice, edited.typed)
}

/** How the customer hears about a new address once it's saved; null when there's no way to reach them. */
export const newAddressNote = (contact: CustomerContact) => customerNews(contact, (by) => `gets the new address ${by}`)

/** The same, for a cancelled appointment that's put back on (2026-12-22). */
export const backOnNote = (contact: CustomerContact) => customerNews(contact, (by) => `is told ${by} that it's back on`)

type CustomerContact = { phone?: unknown; email?: unknown } | null | undefined

function customerNews(contact: CustomerContact, says: (by: string) => string): string | null {
  const byText = Boolean(text(contact?.phone))
  const byEmail = Boolean(text(contact?.email))
  if (byText && byEmail) return `When you save, the customer ${says("by text and email")}. They won't get the text if they turned texts off.`
  if (byText) return `When you save, the customer ${says("by text")}, unless they turned texts off.`
  return byEmail ? `When you save, the customer ${says("by email")}.` : null
}

/** Saved forms from before the dropdown only had a typed location. */
export function draftLocationChoice(choice: unknown, location: unknown): string {
  if (typeof choice === "string" && choice) return choice
  return text(location) ? OTHER_LOCATION : NO_LOCATION
}
