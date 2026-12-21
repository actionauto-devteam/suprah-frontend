"use client"

import * as React from "react"
import { CheckCircle2, CircleHelp, UserX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { FOLLOW_UP_DAYS } from "@/lib/appointment-follow-up"
import { RESULT_LABEL, type VisitResult } from "@/lib/appointment-messages"

const CHOICES: Array<{ value: VisitResult; label: string; icon: typeof CheckCircle2 }> = [
  { value: "completed", label: RESULT_LABEL.completed, icon: CheckCircle2 },
  { value: "no-show", label: RESULT_LABEL["no-show"], icon: UserX },
  { value: "", label: "Not sure yet", icon: CircleHelp },
]

/** The Schedule form asks this when the time picked for a customer's visit has already passed (2026-12-19). */
export function VisitResultField({
  value,
  onChange,
  notes,
  onNotesChange,
  over,
  old,
}: {
  value: VisitResult
  onChange: (value: VisitResult) => void
  notes: string
  onNotesChange: (notes: string) => void
  /** It's done, so no messages go to the customer. */
  over: boolean
  /** Too long ago for the Follow up list. */
  old: boolean
}) {
  const id = React.useId()
  return (
    <div role="group" aria-labelledby={`${id}-title`} className="space-y-3 rounded-lg border border-border bg-muted/30 p-3" data-testid="appointment-visit-result">
      <div className="space-y-0.5">
        <p id={`${id}-title`} className="text-sm font-semibold leading-snug">This time already passed. How did the visit go?</p>
        <p className="text-xs text-muted-foreground" data-testid="appointment-visit-result-hint">
          {value
            ? "It goes straight to History."
            : old
              ? `Follow up only lists the last ${FOLLOW_UP_DAYS} days, so this one will only show on the Calendar.`
              : "It waits in Follow up until someone marks it."}
          {over && " No messages go to the customer."}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {CHOICES.map(({ value: choice, label, icon: Icon }) => (
          <Button
            key={choice || "unsure"}
            type="button"
            size="sm"
            variant={value === choice ? "default" : "outline"}
            aria-pressed={value === choice}
            className="h-11 gap-1.5 sm:h-9"
            onClick={() => onChange(choice)}
          >
            <Icon className="size-4" />
            {label}
          </Button>
        ))}
      </div>
      {value && (
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-notes`} className="text-xs font-semibold">
            Outcome notes<span className="ml-0.5 text-destructive">*</span>
          </Label>
          <Textarea
            id={`${id}-notes`}
            rows={2}
            required
            value={notes}
            placeholder="What was the result of this appointment?"
            className="resize-none"
            onChange={(event) => onNotesChange(event.target.value)}
          />
        </div>
      )}
    </div>
  )
}
