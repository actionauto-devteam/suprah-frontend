"use client"

import * as React from "react"
import { Loader2, MapPin, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  MEET_ROOM, NO_LOCATION, OTHER_LOCATION,
  storeAddressText, storeChoice, storeCodeOf,
  type AppointmentPlace, type AppointmentStore,
} from "@/lib/appointment-place"

/**
 * Where an appointment happens, when editing it (2026-12-15): the Schedule
 * form's list, so staff pick a store and its saved address, or type another one.
 */
export function AppointmentPlaceField({
  value,
  onChange,
  stores,
  loading,
  failed,
  onRetry,
  hasRoom,
  savedLocation,
  customerNote,
  triggerClassName,
}: {
  value: AppointmentPlace
  onChange: (value: AppointmentPlace) => void
  stores: AppointmentStore[]
  loading: boolean
  failed: boolean
  onRetry: () => void
  /** The appointment already has its own Suprah Meet room. */
  hasRoom: boolean
  /** Names a saved store that isn't in the list (or while the list loads). */
  savedLocation: string
  /** How the customer hears about a new address, once it's changed. */
  customerNote: string | null
  triggerClassName: string
}) {
  const id = React.useId()
  const code = storeCodeOf(value.choice)
  const store = code ? stores.find((item) => item.code === code) : undefined

  return (
    <div className="space-y-1.5">
      <Label htmlFor={`${id}-place`} className="text-xs font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
        <MapPin className="size-3" /> Location
      </Label>
      <Select value={value.choice} onValueChange={(choice) => onChange({ ...value, choice })}>
        <SelectTrigger id={`${id}-place`} data-testid="appointment-edit-location" className={triggerClassName}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="z-350 max-w-[calc(100vw-2rem)]">
          <SelectItem value={NO_LOCATION}>Not set</SelectItem>
          {code && !store && <SelectItem value={value.choice}>{savedLocation || code}</SelectItem>}
          {stores.map((item) => (
            <SelectItem key={item.code} value={storeChoice(item.code)}>{item.name}</SelectItem>
          ))}
          {hasRoom && <SelectItem value={MEET_ROOM}>Suprah Meet room (video call)</SelectItem>}
          <SelectItem value={OTHER_LOCATION}>Other address</SelectItem>
        </SelectContent>
      </Select>

      {value.choice === OTHER_LOCATION && (
        <div className="space-y-1.5 pt-1">
          <Label htmlFor={`${id}-address`} className="text-xs font-semibold">Address</Label>
          <Input
            id={`${id}-address`}
            data-testid="appointment-edit-address"
            value={value.typed}
            maxLength={300}
            placeholder="Street, city"
            className="h-11 text-base sm:h-9 sm:text-sm"
            onChange={(event) => onChange({ ...value, typed: event.target.value })}
          />
        </div>
      )}

      {store && (store.address ? (
        <p className="rounded-lg border bg-muted/30 px-3 py-2 text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere]">
          {storeAddressText(store)}
        </p>
      ) : (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs leading-5 text-amber-800 dark:text-amber-300 [overflow-wrap:anywhere]">
          No address is saved for {store.name} yet, so only the store name will be sent. A manager can add it in Online booking settings.
        </p>
      ))}

      {loading && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
          <Loader2 className="size-3.5 animate-spin" /> Loading your stores…
        </p>
      )}
      {failed && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground" role="status">
          <span className="min-w-0">Couldn&apos;t load your stores. You can still pick Other address and type it.</span>
          <Button type="button" variant="outline" size="sm" className="h-11 sm:h-8" onClick={onRetry}>Try again</Button>
        </div>
      )}

      {customerNote && <CustomerNote testId="appointment-place-notice">{customerNote}</CustomerNote>}
    </div>
  )
}

/** What the customer hears once this is saved. */
export function CustomerNote({ testId, children }: { testId: string; children: React.ReactNode }) {
  return (
    <p role="status" data-testid={testId} className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs leading-5 text-foreground/80">
      <Send className="mt-0.5 size-3.5 shrink-0 text-primary" />
      <span className="min-w-0">{children}</span>
    </p>
  )
}
