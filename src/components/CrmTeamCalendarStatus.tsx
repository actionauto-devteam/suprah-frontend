"use client"

import * as React from "react"
import { Loader2, Users } from "lucide-react"
import { apiClient } from "@/lib/api-client"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { fmtShortDateTimeMDT } from "@/lib/timezone"

type TeamCalendarRow = {
  id: string
  name: string
  connected: boolean
  lastSyncAt: string | null
}

export function CrmTeamCalendarStatus() {
  const [allowed, setAllowed] = React.useState(false)
  const [rows, setRows] = React.useState<TeamCalendarRow[]>([])
  const [open, setOpen] = React.useState(false)
  const [loading, setLoading] = React.useState(false)
  const [failed, setFailed] = React.useState(false)

  const load = React.useCallback(async (): Promise<void> => {
    const token = typeof window !== "undefined" ? localStorage.getItem("crm_token") : null
    if (!token) { setAllowed(false); return }
    try {
      setLoading(true)
      setFailed(false)
      const res = await apiClient.get("/api/crm/calendar/team", {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = res.data?.data
      setRows(Array.isArray(data) ? data : [])
      setAllowed(true)
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status
      if (status === 401 || status === 403) {
        setAllowed(false)
      } else {
        setFailed(true)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => { load() }, [load])

  if (!allowed) return null

  const connectedCount = rows.filter((row) => row.connected).length

  const openList = () => {
    setOpen(true)
    load()
  }

  return (
    <>
      <button
        type="button"
        onClick={openList}
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-border bg-card text-[13px] font-medium text-foreground/70 transition-all duration-150 hover:border-primary/50 hover:text-foreground"
      >
        <Users className="size-3.5" />
        Team calendars
        <span className="text-muted-foreground">{connectedCount}/{rows.length}</span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md">
          <DialogHeader>
            <DialogTitle>Team calendars</DialogTitle>
            <DialogDescription>
              {connectedCount} of {rows.length} people have connected Google Calendar to Suprah.
            </DialogDescription>
          </DialogHeader>
          {loading && rows.length === 0 ? (
            <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin" /> Loading…
            </div>
          ) : failed && rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">We couldn&apos;t load the list. Please try again.</p>
          ) : rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No team members yet.</p>
          ) : (
            <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto rounded-lg border border-border">
              {rows.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{row.name}</p>
                    {row.connected && row.lastSyncAt ? (
                      <p className="text-xs text-muted-foreground">Last sync {fmtShortDateTimeMDT(row.lastSyncAt)}</p>
                    ) : null}
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${
                      row.connected
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    <span className={`size-1.5 rounded-full ${row.connected ? "bg-emerald-500" : "bg-muted-foreground/50"}`} />
                    {row.connected ? "Connected" : "Not connected"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
