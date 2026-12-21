"use client"

import * as React from "react"
import { Check, ChevronsUpDown, Loader2, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ALL_STAFF, MY_APPOINTMENTS, nameMatches, staffChoiceLabel, type AppointmentStaffMember } from "@/lib/appointment-staff-filter"
import { cn } from "@/lib/utils"

/**
 * Appointments page → "Show appointments for" (2026-12-15): your own, the whole
 * team's customer appointments, or one team member's.
 */
export function AppointmentStaffFilter({
  value,
  onChange,
  staff,
  loading,
  failed,
  onRetry,
  className,
}: {
  value: string
  onChange: (value: string) => void
  staff: AppointmentStaffMember[]
  loading: boolean
  failed: boolean
  onRetry: () => void
  className?: string
}) {
  const [open, setOpen] = React.useState(false)
  const labelId = React.useId()
  const valueId = React.useId()
  const team = staff.filter((member) => !member.isMe)

  const option = (id: string, name: string) => (
    <CommandItem
      key={id}
      value={id}
      keywords={[name]}
      className="min-h-11 items-start py-2.5 sm:min-h-9 sm:py-2"
      onSelect={() => {
        onChange(id)
        setOpen(false)
      }}
    >
      <Check className={cn("mt-0.5 size-4 shrink-0", value === id ? "opacity-100" : "opacity-0")} />
      <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
      {value === id && <span className="sr-only">(chosen)</span>}
    </CommandItem>
  )

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2", className)}>
      <span id={labelId} className="text-sm font-medium">Show appointments for</span>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-labelledby={`${labelId} ${valueId}`}
            data-testid="appointment-staff-filter"
            className="h-auto min-h-11 w-full justify-between gap-2 whitespace-normal px-3 text-left font-medium sm:min-h-9 sm:w-auto sm:min-w-56 sm:max-w-sm"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Users className="size-4 shrink-0 text-muted-foreground" />
              <span id={valueId} className="min-w-0 [overflow-wrap:anywhere]">{staffChoiceLabel(value, staff)}</span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" collisionPadding={16} className="w-[min(20rem,calc(100vw-2rem))] p-0">
          <Command filter={(_id, search, keywords) => (nameMatches((keywords ?? []).join(" "), search) ? 1 : 0)}>
            <CommandInput placeholder="Search your team" aria-label="Search your team" className="text-base sm:text-sm" />
            <CommandList>
              {!loading && !failed && <CommandEmpty>No one on your team matches that.</CommandEmpty>}
              <CommandGroup>
                {option(MY_APPOINTMENTS, "My appointments")}
                {option(ALL_STAFF, "All staff")}
              </CommandGroup>
              {team.length > 0 && <CommandGroup heading="Your team">{team.map((member) => option(member.id, member.name))}</CommandGroup>}
            </CommandList>
            {loading && (
              <p role="status" className="flex items-center gap-2 border-t px-3 py-3 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" /> Loading your team…
              </p>
            )}
            {failed && (
              <div role="alert" className="flex flex-wrap items-center gap-2 border-t px-3 py-3 text-xs text-muted-foreground">
                <span className="min-w-0">Couldn&apos;t load your team.</span>
                <Button type="button" variant="outline" size="sm" className="h-9 sm:h-8" onClick={onRetry}>Try again</Button>
              </div>
            )}
          </Command>
        </PopoverContent>
      </Popover>
      {value !== MY_APPOINTMENTS && (
        <p className="min-w-0 text-xs text-muted-foreground sm:basis-full" data-testid="appointment-staff-note">
          {value === ALL_STAFF ? "Your own calendar, plus every customer appointment on your team." : "Customer appointments only."}{" "}
          You can open, change and cancel any of them. Only the person who booked it, the person it&apos;s assigned to, or a manager can delete it.
        </p>
      )}
    </div>
  )
}
