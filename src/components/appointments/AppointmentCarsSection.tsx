"use client"

import * as React from "react"
import { Car, Loader2, MapPin, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RemoveVehicleDialog, type RemovedVehicle, type VehicleRemoval } from "@/components/appointments/RemoveVehicleDialog"
import { VehiclePickerModal } from "@/components/VehiclePickerModal"
import { usePrepareVehiclePicker } from "@/hooks/useVehiclePickerCars"
import { pickedCars, type AppointmentCarDetail } from "@/lib/appointment-cars"
import { resolveImageUrl } from "@/lib/utils"
import type { Vehicle } from "@/types/inventory"

/** What the Inventory picker needs to show a car as already chosen. */
const toPicked = (car: AppointmentCarDetail): Vehicle => ({
  id: String(car.vehicleId),
  year: Number(car.year) || 0,
  make: car.make,
  model: car.model,
  trim: car.trim,
  stockNumber: car.stockNumber,
  vin: car.vin,
  price: car.price,
  mileage: 0,
  image: car.image,
  location: car.inventoryLocation,
})

const asRemoved = (car: AppointmentCarDetail): RemovedVehicle => ({ id: car.key, name: car.name, stockNumber: car.stockNumber })

/**
 * The cars in an appointment's window (2026-12-15). When editing, staff can
 * add or change them with the Schedule form's picker, and write where a car is
 * for this visit. Inventory itself never changes here. Taking a car off asks
 * first, with the X or by changing it in the picker (2026-12-19).
 */
export function AppointmentCarsSection({
  cars,
  onChange,
  editing,
  loading,
  failed,
  onRetry,
  missing,
}: {
  cars: AppointmentCarDetail[]
  onChange: (cars: AppointmentCarDetail[]) => void
  editing: boolean
  loading: boolean
  failed: boolean
  onRetry: () => void
  /** A car was saved but is no longer in Inventory. */
  missing: boolean
}) {
  const id = React.useId()
  const [pickerOpen, setPickerOpen] = React.useState(false)
  const [removal, setRemoval] = React.useState<VehicleRemoval | null>(null)
  usePrepareVehiclePicker(editing)
  // Kept the same while the picker is open, so its choices don't start over.
  const chosen = React.useMemo(() => cars.filter((car) => car.vehicleId).map(toPicked), [cars])
  const hasOwnCar = cars.some((car) => car.source === "appointment")

  const askToRemove = (car: AppointmentCarDetail) => setRemoval({
    removed: [asRemoved(car)],
    added: [],
    onKeep: () => undefined,
    onRemove: () => onChange(cars.filter((item) => item.key !== car.key)),
  })

  const choose = (vehicles: Vehicle[]) => {
    const next = pickedCars(cars, vehicles)
    const dropped = cars.filter((car) => !next.some((item) => item.key === car.key))
    if (dropped.length === 0) { onChange(next); return }
    const added = next.filter((car) => !cars.some((item) => item.key === car.key))
    setRemoval({
      removed: dropped.map(asRemoved),
      added: added.map(asRemoved),
      onKeep: () => { if (added.length) onChange([...cars, ...added]) },
      onRemove: () => onChange(next),
    })
  }

  if (loading) {
    return (
      <p role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" />
        <span>Loading the vehicle&apos;s details…</span>
      </p>
    )
  }
  if (failed) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="min-w-0">The vehicle&apos;s details couldn&apos;t load.</span>
        <Button type="button" variant="outline" size="sm" className="h-11 sm:h-8" onClick={onRetry}>Try again</Button>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {missing && <p role="status" className="text-xs text-muted-foreground">This vehicle is no longer in the inventory.</p>}
      <ul className="space-y-2">
        {cars.map((car, index) => {
          const moved = Boolean(car.location) && car.location !== car.inventoryLocation
          const photo = resolveImageUrl(car.image)
          return (
            <li key={car.key} data-testid="appointment-car" className="rounded-lg border bg-muted/20 p-3 text-xs">
              <div className="flex gap-3">
                {photo && <img src={photo} alt="" className="h-12 w-16 shrink-0 rounded bg-muted object-cover" />}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-sm font-semibold [overflow-wrap:anywhere]">{car.name}</p>
                  {(car.stockNumber || car.vin) && (
                    <p className="text-muted-foreground [overflow-wrap:anywhere]">
                      {[car.stockNumber && `Stock #${car.stockNumber}`, car.vin && `VIN ending ${car.vin.slice(-6)}`].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  {car.price > 0 && <p className="font-bold text-primary">${car.price.toLocaleString()}</p>}
                  {car.source === "lead" && <p className="text-muted-foreground">From the customer&apos;s lead</p>}
                  {!editing && car.location && (
                    <p className="flex items-start gap-1 text-foreground/80" data-testid="appointment-car-location">
                      <MapPin className="mt-0.5 size-3 shrink-0" />
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        <span className="font-medium">{moved ? "For this visit:" : "Location:"}</span> {car.location}
                        {moved && car.inventoryLocation && <span className="text-muted-foreground"> (Inventory: {car.inventoryLocation})</span>}
                      </span>
                    </p>
                  )}
                </div>
                {editing && car.source === "appointment" && (
                  <button
                    type="button"
                    aria-label={`Remove ${car.name}`}
                    onClick={() => askToRemove(car)}
                    className="flex size-11 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring sm:size-8"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>
              {editing && (
                <div className="mt-3 space-y-1.5">
                  <Label htmlFor={`${id}-${index}`} className="text-xs font-semibold">Vehicle location for this visit</Label>
                  <Input
                    id={`${id}-${index}`}
                    data-testid="appointment-car-location-input"
                    value={car.location}
                    maxLength={200}
                    placeholder={car.inventoryLocation || "Lot, store or address"}
                    aria-describedby={`${id}-${index}-hint`}
                    className="h-11 text-base sm:h-9 sm:text-sm"
                    onChange={(event) => onChange(cars.map((item) => (item.key === car.key ? { ...item, location: event.target.value } : item)))}
                  />
                  <p id={`${id}-${index}-hint`} className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                    {car.inventoryLocation ? `Inventory says ${car.inventoryLocation}. Leave it empty to use that. ` : ""}Only your team sees this, and Inventory stays the same.
                  </p>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {editing && (
        <>
          <button
            type="button"
            data-testid="appointment-edit-cars"
            onClick={() => setPickerOpen(true)}
            className="w-full rounded-lg border border-dashed border-border bg-muted/20 px-4 py-3 text-left transition-all hover:border-primary/50 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-start gap-2.5">
                <Car className="mt-0.5 size-4 shrink-0 text-primary" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{hasOwnCar ? "Add or change vehicles" : "Add vehicles"}</span>
                  <span className="block text-xs text-muted-foreground">Browse inventory for this appointment&apos;s vehicles</span>
                </span>
              </span>
              <Badge variant="secondary" className="shrink-0 text-[10px]">Browse</Badge>
            </span>
          </button>
          <VehiclePickerModal
            open={pickerOpen}
            onOpenChange={setPickerOpen}
            initialSelectedVehicles={chosen}
            onConfirmSelection={choose}
          />
          <RemoveVehicleDialog request={removal} onClose={() => setRemoval(null)} />
        </>
      )}
    </div>
  )
}
