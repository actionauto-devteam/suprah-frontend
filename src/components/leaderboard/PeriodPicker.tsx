"use client"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PERIODS } from "@/lib/leaderboard-board"

const DAY_MS = 86400000
const MAX_DAYS = 366

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS

export function shiftDate(date: string, days: number): string {
  const at = Date.parse(`${date}T12:00:00Z`)
  return Number.isFinite(at) ? new Date(at + days * DAY_MS).toISOString().slice(0, 10) : date
}

export function customRangeError(from: string, to: string, today: string): string {
  if (!from || !to || !Number.isFinite(dayNumber(from)) || !Number.isFinite(dayNumber(to))) return "Pick a start date and an end date."
  if (to > today) return "The end date can't be after today."
  if (from > to) return "Pick a start date on or before the end date."
  if (dayNumber(to) - dayNumber(from) + 1 > MAX_DAYS) return "Pick a range of one year or less."
  return ""
}

export function PeriodPicker({ value, onChange, title }: { value: string; onChange: (value: string) => void; title?: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-11! w-[150px] bg-card text-sm sm:h-9!" aria-label="Period" title={title} data-testid="leaderboard-period">
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {PERIODS.map((option) => (
          <SelectItem key={option.value} value={option.value} className="min-h-11 sm:min-h-8" data-testid={`leaderboard-period-${option.value}`}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function CustomRange({
  from,
  to,
  max,
  error,
  onChange,
}: {
  from: string
  to: string
  max: string
  error: string
  onChange: (next: { from: string; to: string }) => void
}) {
  const input = "h-11 rounded-md border border-border bg-background px-2 text-sm text-foreground sm:h-9"
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-card px-3 py-2" data-testid="leaderboard-custom-range">
      <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        From
        <input type="date" value={from} max={to || max} onChange={(event) => onChange({ from: event.target.value, to })} className={input} data-testid="leaderboard-custom-from" />
      </label>
      <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        To
        <input type="date" value={to} min={from || undefined} max={max} onChange={(event) => onChange({ from, to: event.target.value })} className={input} data-testid="leaderboard-custom-to" />
      </label>
      {error ? (
        <p role="alert" className="w-full text-xs font-medium text-red-600 dark:text-red-400" data-testid="leaderboard-custom-error">
          {error}
        </p>
      ) : null}
    </div>
  )
}
