"use client"

import * as React from "react"
import { Check } from "lucide-react"
import { ENTRY_TYPE_CONFIG } from "@/lib/appointmentStatus"
import { ENTRY_KINDS, hiddenKindsNote, kindName, toggleKind, type EntryKind } from "@/lib/appointment-kinds"
import { cn } from "@/lib/utils"

/**
 * Appointments page → Show (2026-12-28): one button per kind, each turned on
 * or off, in the calendar's own colours. The last kind shown stays on.
 */
export function AppointmentKindFilter({
  hidden,
  onChange,
  className,
}: {
  hidden: readonly EntryKind[]
  onChange: (hidden: EntryKind[]) => void
  className?: string
}) {
  const labelId = React.useId()
  const lastId = React.useId()
  const note = hiddenKindsNote(hidden)
  const shownCount = ENTRY_KINDS.length - hidden.length

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <div className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
        <span id={labelId} className="text-sm font-medium">Show</span>
        <div role="group" aria-labelledby={labelId} className="flex min-w-0 flex-wrap gap-2">
          {ENTRY_KINDS.map((kind) => {
            const shown = !hidden.includes(kind)
            const staysOn = shown && shownCount === 1
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={shown}
                aria-disabled={staysOn || undefined}
                aria-describedby={staysOn ? lastId : undefined}
                title={staysOn ? "At least one kind stays shown." : undefined}
                onClick={() => {
                  if (!staysOn) onChange(toggleKind(hidden, kind))
                }}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors sm:min-h-9",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  shown
                    ? ENTRY_TYPE_CONFIG[kind].badge
                    : "border-border bg-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                  staysOn && "cursor-not-allowed"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn("size-2 shrink-0 rounded-full", shown ? ENTRY_TYPE_CONFIG[kind].dot : "border border-current")}
                />
                {kindName(kind)}
                <Check aria-hidden="true" className={cn("size-3.5 shrink-0", shown ? "opacity-100" : "opacity-0")} />
              </button>
            )
          })}
        </div>
        <span id={lastId} className="sr-only">At least one kind stays shown.</span>
      </div>
      <p aria-live="polite" className={note ? "flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground" : "sr-only"}>
        {note}
        {note && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="min-h-11 rounded font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
          >
            Show all
          </button>
        )}
      </p>
    </div>
  )
}
