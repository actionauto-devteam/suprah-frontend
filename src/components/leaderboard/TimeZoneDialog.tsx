"use client"

import * as React from "react"
import { Check, Loader2, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { foldText, zoneLongName, zoneOffsetLabel, zoneOptionLabel, zoneOptions } from "@/lib/leaderboard-board"

export function TimeZoneDialog({
  open,
  onOpenChange,
  value,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  value: string
  onSave: (timeZone: string) => Promise<void>
}) {
  const [picked, setPicked] = React.useState(value)
  const [query, setQuery] = React.useState("")
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState("")

  const wasOpen = React.useRef(false)

  React.useEffect(() => {
    if (open && !wasOpen.current) {
      setPicked(value)
      setQuery("")
      setError("")
    }
    wasOpen.current = open
  }, [open, value])

  const options = React.useMemo(() => {
    if (!open) return []
    const now = new Date()
    return zoneOptions().map((zone) => {
      const label = zoneOptionLabel(zone, now)
      return { zone, label, search: foldText(`${label} ${zone.replace(/_/g, " ")}`) }
    })
  }, [open])

  const needle = foldText(query)
  const shown = needle ? options.filter((option) => option.search.includes(needle)) : options

  const save = async () => {
    setSaving(true)
    setError("")
    try {
      await onSave(picked)
      onOpenChange(false)
    } catch (caught) {
      const message = (caught as { response?: { data?: { message?: unknown } } })?.response?.data?.message
      setError(typeof message === "string" && message ? message : "Couldn't save the time zone. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md" data-testid="leaderboard-zone-dialog">
        <DialogHeader>
          <DialogTitle>Change Time Zone</DialogTitle>
          <DialogDescription>Pick the time zone the Leaderboard uses for everyone. It sets when each day starts and ends.</DialogDescription>
        </DialogHeader>
        <div className="min-w-0 space-y-2">
          <div className="rounded-lg border border-border bg-muted/30 px-3 py-2" data-testid="leaderboard-zone-picked">
            <p className="truncate text-sm font-semibold text-foreground">{zoneOptionLabel(picked)}</p>
            <p className="truncate text-xs text-muted-foreground">
              {zoneLongName(picked)} ({zoneOffsetLabel(picked)})
            </p>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search time zones"
              aria-label="Search time zones"
              className="h-11 w-full rounded-md border border-border bg-background pl-9 pr-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-9"
              data-testid="leaderboard-zone-search"
            />
          </div>
          <div role="listbox" aria-label="Time zones" className="max-h-64 overflow-y-auto rounded-md border border-border" data-testid="leaderboard-zone-list">
            {shown.map((option) => {
              const selected = option.zone === picked
              return (
                <button
                  key={option.zone}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => setPicked(option.zone)}
                  className={cn(
                    "flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left text-sm text-foreground sm:min-h-9",
                    selected ? "bg-[color-mix(in_oklab,var(--card),#0ea5e9_14%)] font-semibold" : "hover:bg-muted/50",
                  )}
                  data-zone={option.zone}
                >
                  <span className="truncate">{option.label}</span>
                  {selected ? <Check className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" /> : null}
                </button>
              )
            })}
            {!shown.length ? <p className="px-3 py-4 text-sm text-muted-foreground">No time zones match your search.</p> : null}
          </div>
          {error ? (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          ) : null}
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" className="max-sm:h-11" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" className="max-sm:h-11" onClick={() => void save()} disabled={saving || picked === value} data-testid="leaderboard-zone-save">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
