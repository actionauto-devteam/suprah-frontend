"use client"

import { cn } from "@/lib/utils"
import {
  PERIOD_CHOICES,
  duplicatesHiddenNote,
  type AppointmentCounts,
  type AppointmentPeriodChoice,
} from "@/lib/appointment-pay-period"

export function PayPeriodSwitcher({
  value,
  onChange,
  label,
}: {
  value: AppointmentPeriodChoice
  onChange: (choice: AppointmentPeriodChoice) => void
  label: string
}) {
  return (
    <div className="flex min-w-0 max-w-full flex-col gap-1.5">
      <div
        role="tablist"
        aria-label="Pay period"
        className="flex max-w-full flex-wrap gap-0.5 rounded-lg border bg-muted/40 p-0.5"
      >
        {PERIOD_CHOICES.map((option) => (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={value === option.id}
            onClick={() => onChange(option.id)}
            className={cn(
              "rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
              value === option.id
                ? "bg-card text-foreground shadow-sm ring-1 ring-border/50"
                : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{label}</p>
    </div>
  )
}

export function PayPeriodSummary({
  counts,
}: {
  counts: AppointmentCounts | null
}) {
  if (!counts) return null
  const pills = [
    { key: "open", label: "Open", value: counts.open },
    { key: "completed", label: "Completed", value: counts.completed },
    { key: "cancelled", label: "Cancelled", value: counts.cancelled },
    { key: "noShow", label: "No-show", value: counts.noShow },
  ].filter((pill) => typeof pill.value === "number")
  const hidden = duplicatesHiddenNote(counts)
  if (!pills.length && !hidden) return null
  return (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
      {pills.map((pill) => (
        <span
          key={pill.key}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border/60 bg-card px-2.5 py-1 text-[11px] font-semibold tabular-nums text-foreground"
        >
          {pill.label}
          <span className="rounded-full bg-muted px-1.5 text-[10px] leading-4">{pill.value}</span>
        </span>
      ))}
      {hidden && (
        <span className="text-[11px] text-muted-foreground [overflow-wrap:anywhere]">{hidden}</span>
      )}
    </div>
  )
}
