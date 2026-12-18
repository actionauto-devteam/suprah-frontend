"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

export interface RemovedVehicle {
  id: string
  name: string
  stockNumber?: string
}

export interface VehicleRemoval {
  removed: RemovedVehicle[]
  /** New ones picked at the same time; they're added whichever button is pressed. */
  added: RemovedVehicle[]
  onKeep: () => void
  onRemove: () => void
}

const nameWithStock = (vehicle: RemovedVehicle) => [vehicle.name, vehicle.stockNumber && `Stock #${vehicle.stockNumber}`].filter(Boolean).join(" – ")

/** Asks before a vehicle is taken off an appointment, with the X or by changing it in the vehicle window (2026-12-19). */
export function RemoveVehicleDialog({ request, onClose }: { request: VehicleRemoval | null; onClose: () => void }) {
  // Keeps its words while it fades out.
  const [shown, setShown] = React.useState(request)
  if (request && request !== shown) setShown(request)
  const removed = shown?.removed ?? []
  const added = shown?.added ?? []
  const one = removed.length === 1
  const keep = () => { request?.onKeep(); onClose() }

  return (
    <Dialog open={Boolean(request)} onOpenChange={(open) => { if (!open) keep() }}>
      <DialogContent overlayClassName="z-310" className="z-320 w-[calc(100vw-2rem)] max-w-md" data-testid="remove-vehicle-dialog">
        <DialogHeader className="text-left">
          <DialogTitle>{one ? "Remove this vehicle?" : `Remove these ${removed.length} vehicles?`}</DialogTitle>
          <DialogDescription>
            {one ? "It" : "They"} will be taken off this appointment. Inventory stays the same.
          </DialogDescription>
        </DialogHeader>
        <ul className="space-y-2">
          {removed.map((vehicle) => (
            <li key={vehicle.id} className="rounded-lg border bg-muted/30 px-3 py-2.5 text-sm [overflow-wrap:anywhere]">
              <span className="block font-semibold">{vehicle.name}</span>
              {vehicle.stockNumber && <span className="block text-xs text-muted-foreground">Stock #{vehicle.stockNumber}</span>}
            </li>
          ))}
        </ul>
        {added.length > 0 && (
          <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
            Either way, {added.map(nameWithStock).join(", ")} {added.length === 1 ? "is" : "are"} added.
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={keep}>
            {one ? "Keep vehicle" : "Keep vehicles"}
          </Button>
          <Button type="button" variant="destructive" className="h-11 sm:h-9" onClick={() => { request?.onRemove(); onClose() }}>
            Remove
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
