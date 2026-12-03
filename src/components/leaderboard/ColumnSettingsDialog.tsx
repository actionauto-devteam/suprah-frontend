"use client"

import * as React from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { BoardMetric, BoardTab } from "@/lib/leaderboard-board"

const GROUPS: Array<BoardMetric["group"]> = ["Inbox", "Calls", "Reviews", "Payments", "Sales"]
const TABS: Array<{ key: BoardTab; label: string }> = [
  { key: "employees", label: "Employees" },
  { key: "locations", label: "Locations" },
]

export function ColumnSettingsDialog({
  open,
  onOpenChange,
  catalog,
  columns,
  onApply,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  catalog: BoardMetric[]
  columns: Record<BoardTab, string[]>
  onApply: (columns: Partial<Record<BoardTab, string[]>>) => Promise<void>
}) {
  const [draft, setDraft] = React.useState<Record<BoardTab, string[]>>(columns)
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState("")
  const ready = React.useMemo(() => catalog.filter((metric) => metric.ready), [catalog])
  const wasOpen = React.useRef(false)

  React.useEffect(() => {
    if (open && !wasOpen.current) {
      setDraft(columns)
      setError("")
    }
    wasOpen.current = open
  }, [open, columns])

  const toggle = (tab: BoardTab, key: string, on: boolean) => {
    setDraft((current) => {
      const picked = new Set(current[tab])
      if (on) picked.add(key)
      else picked.delete(key)
      return { ...current, [tab]: ready.filter((metric) => picked.has(metric.key)).map((metric) => metric.key) }
    })
  }

  const emptyTab = TABS.find((tab) => draft[tab.key].length === 0)
  const unchanged = TABS.every((tab) => draft[tab.key].join(",") === columns[tab.key].join(","))

  const apply = async () => {
    if (emptyTab) return
    setSaving(true)
    setError("")
    try {
      const changed: Partial<Record<BoardTab, string[]>> = {}
      for (const tab of TABS) if (draft[tab.key].join(",") !== columns[tab.key].join(",")) changed[tab.key] = draft[tab.key]
      await onApply(changed)
      onOpenChange(false)
    } catch (caught) {
      const message = (caught as { response?: { data?: { message?: unknown } } })?.response?.data?.message
      setError(typeof message === "string" && message ? message : "Couldn't save the columns. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent
        className="flex flex-col gap-4 sm:max-w-xl max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:max-w-full max-sm:rounded-none max-sm:p-4"
        data-testid="leaderboard-columns-dialog"
      >
        <DialogHeader>
          <DialogTitle>Column Settings</DialogTitle>
          <DialogDescription>Pick the metrics shown on each tab. This changes the Leaderboard for everyone.</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-card">
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th scope="col" className="px-3 py-2 text-left font-semibold">Metric</th>
                {TABS.map((tab) => (
                  <th key={tab.key} scope="col" className="w-24 px-2 py-2 text-center font-semibold">{tab.label}</th>
                ))}
              </tr>
            </thead>
            {GROUPS.map((group) => {
              const metrics = ready.filter((metric) => metric.group === group)
              if (!metrics.length) return null
              return (
                <tbody key={group}>
                  <tr>
                    <th scope="colgroup" colSpan={3} className="bg-muted/40 px-3 py-1.5 text-left text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                      {group}
                    </th>
                  </tr>
                  {metrics.map((metric) => (
                    <tr key={metric.key} className="border-b border-border/60 last:border-0">
                      <th scope="row" className="px-3 py-1 text-left font-medium text-foreground">
                        <span className="block">{metric.label}</span>
                        {metric.hint ? <span className="block text-xs font-normal text-muted-foreground">{metric.hint}</span> : null}
                      </th>
                      {TABS.map((tab) => (
                        <td key={tab.key} className="px-2 py-1 text-center">
                          {metric.tabs.includes(tab.key) ? (
                            <label className="inline-flex h-11 w-11 cursor-pointer items-center justify-center">
                              <Checkbox
                                checked={draft[tab.key].includes(metric.key)}
                                onCheckedChange={(value) => toggle(tab.key, metric.key, value === true)}
                                aria-label={`${metric.label} on ${tab.label}`}
                                data-testid={`column-${tab.key}-${metric.key}`}
                              />
                            </label>
                          ) : (
                            <span className="text-muted-foreground" aria-label={`Not available on ${tab.label}`} data-testid={`column-${tab.key}-${metric.key}-na`}>
                              —
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              )
            })}
          </table>
        </div>
        {emptyTab ? (
          <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400" data-testid="leaderboard-columns-empty">
            Keep at least one metric on the {emptyTab.label} tab.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
        ) : null}
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" className="max-sm:h-11" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" className="max-sm:h-11" onClick={() => void apply()} disabled={saving || Boolean(emptyTab) || unchanged} data-testid="leaderboard-columns-apply">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
