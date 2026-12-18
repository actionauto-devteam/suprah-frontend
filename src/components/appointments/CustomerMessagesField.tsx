"use client"

import * as React from "react"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"

/**
 * Turns every automatic message to the customer about one appointment on or
 * off (2026-12-19). The Schedule form puts its booked-text choice inside.
 */
export function CustomerMessagesField({
  on,
  onChange,
  children,
}: {
  on: boolean
  onChange: (on: boolean) => void
  children?: React.ReactNode
}) {
  const id = React.useId()
  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3" data-testid="appointment-customer-messages">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <Label htmlFor={id} className="cursor-pointer text-sm font-semibold leading-snug">
            Automatic messages to the customer
          </Label>
          <p id={`${id}-hint`} className="text-xs text-muted-foreground" data-testid="appointment-customer-messages-hint">
            {on
              ? "On. The booked text and email, reminders, and news about changes go out on their own."
              : "Off. Nothing goes out on its own: no booked text or email, reminders, news about changes, rebooking texts or review requests."}
          </p>
        </div>
        {/* The space around the small switch can be tapped too. */}
        <label htmlFor={id} className="-m-2 flex min-h-11 shrink-0 cursor-pointer items-center p-2">
          <Switch id={id} checked={on} onCheckedChange={onChange} aria-describedby={`${id}-hint`} />
        </label>
      </div>
      {children}
    </div>
  )
}
