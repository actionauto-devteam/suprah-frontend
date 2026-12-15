/**
 * The Inventory search, shared by the Inventory page and the appointment
 * vehicle picker (2026-12-15) so both find the same cars.
 */

interface SearchableVehicle {
  make?: string | null
  model?: string | null
  vin?: string | null
  stockNumber?: string | null
  year?: number | string | null
}

/**
 * Every typed word has to be somewhere in the year, make, model, VIN or stock
 * number, in any order: "2024 acura" finds an Acura from 2024, and part of a
 * VIN or stock number is enough.
 */
export function matchesInventorySearch(vehicle: SearchableVehicle, search: string): boolean {
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const text = [vehicle.make, vehicle.model, vehicle.vin, vehicle.stockNumber, vehicle.year?.toString()]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
  return words.every((word) => text.includes(word))
}
