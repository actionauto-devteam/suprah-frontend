"use client"

import * as React from "react"
import { Car, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { NO_CAR_SEARCH, isCarSearchOn, type CarChoices, type CarSearch } from "@/lib/appointment-cars"
import { cn } from "@/lib/utils"

const ANY = "any"
// Dropdowns wrap a long model name inside their field instead of running past the edge.
const CHOICE_FIT = "w-full min-h-11 sm:min-h-9 data-[size=default]:h-auto whitespace-normal text-left [overflow-wrap:anywhere] *:data-[slot=select-value]:line-clamp-none *:data-[slot=select-value]:min-w-0"

/** In place of a tab's list when none of its appointments match. */
export function NoCarMatches() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed bg-muted/20 px-4 py-12 text-center" data-testid="appointment-car-none">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted">
        <Car className="h-5 w-5 text-muted-foreground" />
      </div>
      <div>
        <p className="text-sm font-semibold">No appointments here match your vehicle search</p>
        <p className="mt-1 text-xs text-muted-foreground">Change or clear the search above to see the others.</p>
      </div>
    </div>
  )
}

/**
 * Appointments page → find an appointment by its car (2026-12-15): its name,
 * stock number or the last 6 of its VIN, with Year, Make and Model choices.
 */
export function AppointmentCarSearch({
  value,
  onChange,
  choices,
  result,
  className,
}: {
  value: CarSearch
  onChange: (value: CarSearch) => void
  choices: CarChoices
  /** How many match, and what to try when none do. */
  result: React.ReactNode
  className?: string
}) {
  const inputId = React.useId()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const on = isCarSearchOn(value)

  const choice = (field: "year" | "make" | "model", label: string, anyLabel: string, options: string[], extra?: string) => (
    <Select value={value[field] || ANY} onValueChange={(next) => onChange({ ...value, [field]: next === ANY ? "" : next })}>
      <SelectTrigger aria-label={label} data-testid={`appointment-car-${field}`} className={cn(CHOICE_FIT, extra)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-w-[calc(100vw-2rem)]">
        <SelectItem value={ANY}>{anyLabel}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option} value={option}>{option}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )

  return (
    <div role="search" aria-label="Find by vehicle" className={cn("min-w-0 space-y-2", className)}>
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <label htmlFor={inputId} className="shrink-0 text-sm font-medium">Find by vehicle</label>
        <div className="relative min-w-0 lg:flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={inputRef}
            id={inputId}
            type="text"
            inputMode="search"
            autoComplete="off"
            maxLength={100}
            value={value.text}
            onChange={(event) => onChange({ ...value, text: event.target.value })}
            placeholder="Name, stock # or last 6 of VIN"
            data-testid="appointment-car-search"
            className={cn("h-11 pl-9 text-base sm:h-9 sm:text-sm", value.text && "pr-11")}
          />
          {value.text && (
            <button
              type="button"
              aria-label="Clear the search box"
              onClick={() => {
                onChange({ ...value, text: "" })
                inputRef.current?.focus()
              }}
              className="absolute right-0 top-0 flex h-full w-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring sm:w-9"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 lg:w-[27rem] lg:shrink-0">
          {choice("year", "Year", "Any year", choices.years)}
          {choice("make", "Make", "Any make", choices.makes)}
          {choice("model", "Model", "Any model", choices.models, "col-span-2 sm:col-span-1")}
        </div>
      </div>
      {on && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
          <div role="status" data-testid="appointment-car-result" className="min-w-0 [overflow-wrap:anywhere]">{result}</div>
          <Button type="button" variant="outline" size="sm" className="h-11 sm:h-8" onClick={() => onChange(NO_CAR_SEARCH)}>
            Clear search
          </Button>
        </div>
      )}
    </div>
  )
}
