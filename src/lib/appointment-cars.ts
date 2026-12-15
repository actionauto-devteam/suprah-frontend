/**
 * The cars on an appointment (2026-12-15): finding an appointment by its car,
 * and changing the cars or where one is for that visit. The server sends each
 * appointment's cars (its own first, else the one on the customer's lead), so
 * searching happens here, as you type.
 */

export interface AppointmentCar {
  /** What a place for this visit is saved under. */
  key: string
  vehicleId: string | null
  name: string
  year: string
  make: string
  model: string
  trim: string
  stockNumber: string
  vin: string
  /** Where Inventory says the car is; empty when it doesn't say. */
  inventoryLocation: string
  /** Where the car is for this visit. */
  location: string
  /** Saved on the appointment, or only on the customer's lead. */
  source: "appointment" | "lead"
}

export interface AppointmentCarDetail extends AppointmentCar {
  image: string
  price: number
}

export interface CarSearch {
  text: string
  year: string
  make: string
  model: string
}

export interface CarChoices {
  years: string[]
  makes: string[]
  models: string[]
}

type WithCars = { _id?: unknown; startTime?: unknown; cars?: AppointmentCar[] }

export const NO_CAR_SEARCH: CarSearch = { text: "", year: "", make: "", model: "" }

const text = (value: unknown): string => (typeof value === "string" || typeof value === "number" ? String(value).trim() : "")
/** "F-150" and "f150" are the same; so are "#M21704" and "m21704". */
const bare = (value: string): string => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")
const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase()

/** Words people write before the number itself, as in "STK # M21704". */
const LABELS = new Set(["stk", "stock", "vin", "voi"])

function searchWords(search: string): string[] {
  const words = search.split(/\s+/).map(bare).filter(Boolean)
  const numbers = words.filter((word) => !LABELS.has(word))
  return numbers.length ? numbers : words
}

export const isCarSearchOn = (search: CarSearch): boolean =>
  Boolean(searchWords(search.text).length || search.year || search.make || search.model)

/**
 * A word is in the car's year, make, model or trim, in its stock number, or in
 * the last 6 of its VIN (4 letters or numbers at least, so "2022" doesn't find
 * a car by accident). 6 or more are looked for in the whole VIN.
 */
function carHasWord(car: AppointmentCar, word: string): boolean {
  if (bare(`${car.year}${car.make}${car.model}${car.trim}`).includes(word)) return true
  if (bare(car.stockNumber).includes(word)) return true
  const vin = bare(car.vin)
  if (word.length >= 6) return vin.includes(word)
  return word.length >= 4 && vin.slice(-6).includes(word)
}

/** One of the appointment's cars has every typed word and every choice. */
export function matchesCarSearch(cars: AppointmentCar[] | undefined, search: CarSearch): boolean {
  if (!isCarSearchOn(search)) return true
  const words = searchWords(search.text)
  return (cars ?? []).some((car) =>
    (!search.year || car.year === search.year)
    && (!search.make || same(car.make, search.make))
    && (!search.model || same(car.model, search.model))
    && words.every((word) => carHasWord(car, word)))
}

/**
 * The years, makes and models among these appointments' cars. Each list
 * follows the other two choices, and always keeps its own current choice.
 */
export function carChoices(appointments: WithCars[], search: CarSearch): CarChoices {
  const cars = appointments.flatMap((appointment) => appointment.cars ?? [])
  const list = (field: "year" | "make" | "model"): string[] => {
    const found = new Map<string, { label: string; inventory: boolean }>()
    for (const car of cars) {
      const label = car[field].trim()
      if (!label) continue
      if (field !== "year" && search.year && car.year !== search.year) continue
      if (field !== "make" && search.make && !same(car.make, search.make)) continue
      if (field !== "model" && search.model && !same(car.model, search.model)) continue
      // "toyota" typed on a lead and "Toyota" in Inventory are one choice.
      const known = found.get(label.toLowerCase())
      if (!known || (!known.inventory && car.vehicleId)) found.set(label.toLowerCase(), { label, inventory: Boolean(car.vehicleId) })
    }
    const chosen = search[field]
    // Spelled the way it was chosen, or the dropdown would show nothing.
    if (chosen) found.set(chosen.toLowerCase(), { label: chosen, inventory: true })
    return [...found.values()].map((item) => item.label).sort((a, b) => a.localeCompare(b, "en", { numeric: true, sensitivity: "base" }))
  }
  return { years: list("year").reverse(), makes: list("make"), models: list("model") }
}

export type CarSearchTab = "calendar" | "upcoming" | "follow-up" | "history"

/**
 * How many appointments match on this tab and, when none do, where they are.
 * `tab` is null when several tabs are open side by side in full screen.
 */
export function carSearchResult({
  tab,
  shown,
  counts,
  canSearchTeam,
  incomplete = false,
}: {
  tab: CarSearchTab | null
  /** On the tab's list now, after its status filter; or on the calendar's dates now. */
  shown: number
  /** `older` = past ones never marked, too old for Follow up: only the Calendar has them. */
  counts: { upcoming: number; followUp: number; history: number; older: number }
  canSearchTeam: boolean
  /** Some appointments couldn't load, so there may be matches nobody can see yet. */
  incomplete?: boolean
}): string {
  if (tab && shown > 0) {
    return `${shown} ${shown === 1 ? "appointment matches" : "appointments match"}${tab === "calendar" ? " on these dates" : ""}.`
  }
  const places: Array<{ tab: CarSearchTab; count: number; name: string }> = [
    { tab: "upcoming", count: counts.upcoming, name: "in Upcoming" },
    { tab: "follow-up", count: counts.followUp, name: "in Follow up" },
    { tab: "history", count: counts.history, name: "in History" },
    { tab: "calendar", count: counts.older, name: "on the Calendar" },
  ]
  const here = places.find((place) => place.tab === tab)
  if (here && here.tab !== "calendar" && here.count > 0) return `No matches with this status. ${here.count} under All.`
  const elsewhere = places.filter((place) => place.tab !== tab && place.count > 0).map((place) => `${place.count} ${place.name}`).join(", ")
  if (elsewhere) return tab ? `No matches ${tab === "calendar" ? "on these dates" : "here"}. ${elsewhere}.` : `${elsewhere}.`
  if (tab === "calendar" && counts.older > 0) return "No matches on these dates."
  if (incomplete) return "No matches so far. Some appointments couldn't load."
  return `No appointments match.${canSearchTeam ? " To look through your team's appointments too, choose All staff above." : ""}`
}

/** An appointment card has room for this many cars. */
const CARD_CARS = 3

/** The cars to show on a card: the ones being searched for first. */
export function cardCars(cars: AppointmentCar[] | undefined, search: CarSearch): { shown: AppointmentCar[]; more: number } {
  const all = cars ?? []
  const found = isCarSearchOn(search) ? all.filter((car) => matchesCarSearch([car], search)) : []
  const ordered = [...found, ...all.filter((car) => !found.includes(car))]
  return { shown: ordered.slice(0, CARD_CARS), more: Math.max(0, ordered.length - CARD_CARS) }
}

/** "2022 Honda Civic EX · Stock #M21704 · VIN ending 123456" */
export function carLine(car: AppointmentCar): string {
  return [
    car.name,
    car.stockNumber && `Stock #${car.stockNumber}`,
    car.vin && `VIN ending ${car.vin.slice(-6)}`,
  ].filter(Boolean).join(" · ")
}

/** The soonest matching appointment still to come, else the latest one before now. */
export function nearestAppointment<T extends WithCars>(appointments: T[], now: number): T | null {
  const timeOf = (appointment: T) => Date.parse(String(appointment.startTime))
  const dated = appointments.filter((appointment) => Number.isFinite(timeOf(appointment))).sort((a, b) => timeOf(a) - timeOf(b))
  return dated.find((appointment) => timeOf(appointment) >= now) ?? dated[dated.length - 1] ?? null
}

/** Whether a day is on the calendar's screen: the month, the day, or the week from Sunday. */
export function isOnCalendar(day: Date, view: string, viewDate: Date): boolean {
  if (view === "month") return day.getFullYear() === viewDate.getFullYear() && day.getMonth() === viewDate.getMonth()
  const dayNumber = (date: Date) => Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000)
  if (view === "day") return dayNumber(day) === dayNumber(viewDate)
  return dayNumber(day) - day.getDay() === dayNumber(viewDate) - viewDate.getDay()
}

/** Reads the server's answer for one appointment's cars. */
export function readAppointmentCars(body: unknown): AppointmentCarDetail[] {
  const rows = (body as { data?: unknown } | null | undefined)?.data
  if (!Array.isArray(rows)) return []
  return rows.filter((row) => text(row?.key)).map((row) => ({
    key: text(row.key),
    vehicleId: text(row.vehicleId) || null,
    name: text(row.name) || "Vehicle",
    year: text(row.year),
    make: text(row.make),
    model: text(row.model),
    trim: text(row.trim),
    stockNumber: text(row.stockNumber),
    vin: text(row.vin),
    inventoryLocation: text(row.inventoryLocation),
    location: text(row.location),
    source: row.source === "lead" ? "lead" : "appointment",
    image: text(row.image),
    price: typeof row.price === "number" && Number.isFinite(row.price) ? row.price : 0,
  }))
}

type PickedVehicle = {
  id: string
  year?: number | string
  make?: string
  model?: string
  trim?: string
  stockNumber?: string
  vin?: string
  price?: number
  image?: string
  location?: string
}

/** Inventory writes "N/A" and "Unknown" for details it doesn't have. */
const known = (value: unknown): string => (/^(n\/a|unknown)$/i.test(text(value)) ? "" : text(value))

/** The cars after picking in Inventory: ones already there keep their place for this visit. */
export function pickedCars(current: AppointmentCarDetail[], picked: PickedVehicle[]): AppointmentCarDetail[] {
  return picked.map((vehicle) => {
    const already = current.find((car) => car.vehicleId === vehicle.id)
    if (already) return { ...already, source: "appointment" }
    const [year, make, model, trim] = [vehicle.year, vehicle.make, vehicle.model, vehicle.trim].map(known)
    const place = known(vehicle.location)
    return {
      key: vehicle.id, vehicleId: vehicle.id, name: [year, make, model, trim].filter(Boolean).join(" ") || "Vehicle",
      year, make, model, trim, stockNumber: known(vehicle.stockNumber), vin: known(vehicle.vin),
      inventoryLocation: place, location: place, source: "appointment",
      image: text(vehicle.image), price: Number(vehicle.price) || 0,
    }
  })
}

const ownIds = (cars: AppointmentCar[]): string[] =>
  cars.filter((car) => car.source === "appointment" && car.vehicleId).map((car) => String(car.vehicleId))

/** Places staff wrote that are different from Inventory's. */
const ownPlaces = (cars: AppointmentCar[]): Array<{ car: string; location: string }> =>
  cars
    .map((car) => ({ car: car.key, location: car.location.trim(), inventory: car.inventoryLocation }))
    .filter(({ location, inventory }) => location && !same(location, inventory))
    .map(({ car, location }) => ({ car, location }))

/** What to save: only what changed, so saving other details never touches the cars. */
export function carChanges(
  saved: AppointmentCar[],
  edited: AppointmentCar[],
): { vehicleIds?: string[]; carLocations?: Array<{ car: string; location: string }> } {
  const sorted = (values: string[]) => [...values].sort().join("|")
  const carsChanged = sorted(ownIds(saved)) !== sorted(ownIds(edited))
  const placesChanged = JSON.stringify(ownPlaces(saved)) !== JSON.stringify(ownPlaces(edited))
  return {
    ...(carsChanged ? { vehicleIds: ownIds(edited) } : {}),
    ...(placesChanged ? { carLocations: ownPlaces(edited) } : {}),
  }
}
