"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { CalendarCheck, ChevronDown, Loader2, RefreshCw } from "lucide-react"
import { apiClient } from "@/lib/api-client"
import { useAuth } from "@/providers/AuthProvider"
import { fmtShortDateTimeMDT, fmtTimeMDT } from "@/lib/timezone"

type BookedCount = { key: string; name: string; count: number }

type BookedRow = {
  id: string
  customer: string
  leadId: string | null
  bookedAt: string
  startTime: string | null
  type: string
  cancelled: boolean
  lot: string
  person: string
  source: "staff" | "online" | "website"
}

type BookedToday = {
  day: string
  asOf: string
  total: number
  cancelled: number
  byLot: BookedCount[]
  byPerson: BookedCount[]
  list: BookedRow[]
  more: number
}

const REFRESH_MS = 60_000

const SOURCE_LABEL: Record<BookedRow["source"], string | null> = {
  staff: null,
  online: "Online booking",
  website: "Website",
}

function CountList({ title, rows }: { title: string; rows: BookedCount[] }) {
  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      <ul className="space-y-1">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center justify-between gap-3 rounded-lg bg-muted/40 px-2.5 py-1.5 text-sm">
            <span className="min-w-0 truncate">{row.name}</span>
            <span className="shrink-0 font-semibold tabular-nums">{row.count}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function BookedTodayCard() {
  const router = useRouter()
  const { getToken } = useAuth()
  const [allowed, setAllowed] = React.useState<boolean | null>(null)
  const [data, setData] = React.useState<BookedToday | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [failed, setFailed] = React.useState(false)
  const [showList, setShowList] = React.useState(false)
  const deniedRef = React.useRef(false)

  const load = React.useCallback(async (): Promise<void> => {
    if (deniedRef.current) return
    const token = localStorage.getItem("crm_token") || (await getToken())
    if (!token) return
    setLoading(true)
    try {
      const res = await apiClient.get("/api/crm/calendar/booked-today", {
        headers: { Authorization: `Bearer ${token}` },
      })
      setData(res.data?.data ?? null)
      setAllowed(true)
      setFailed(false)
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status
      if (status === 401 || status === 403) {
        deniedRef.current = true
        setAllowed(false)
      } else {
        setFailed(true)
      }
    } finally {
      setLoading(false)
    }
  }, [getToken])

  React.useEffect(() => {
    load()
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") load()
    }
    const timer = window.setInterval(refreshIfVisible, REFRESH_MS)
    document.addEventListener("visibilitychange", refreshIfVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", refreshIfVisible)
    }
  }, [load])

  if (!allowed) return null

  const counted = data?.total ?? 0
  const listed = data?.list.length ?? 0

  return (
    <section
      aria-label="Appointments booked today"
      className="rounded-2xl border border-border bg-card p-4 shadow-sm"
      data-testid="booked-today-card"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CalendarCheck className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">Appointments booked today</h2>
            <p className="text-xs text-muted-foreground">
              {data ? `As of ${fmtTimeMDT(data.asOf)} · booked today for any day` : "Loading…"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => load()}
          disabled={loading}
          className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-60"
          title="Refresh"
          aria-label="Refresh appointments booked today"
        >
          <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {!data ? (
        <div className="flex items-center justify-center py-6 text-sm text-muted-foreground">
          {failed ? (
            "We couldn't load this. Please try again."
          ) : (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" /> Loading…
            </>
          )}
        </div>
      ) : (
        <>
          <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-3xl font-bold tabular-nums text-foreground" data-testid="booked-today-total">{counted}</span>
            <span className="text-sm text-muted-foreground">{counted === 1 ? "appointment" : "appointments"}</span>
            {data.cancelled > 0 && (
              <span className="text-xs text-muted-foreground">
                ({data.cancelled} cancelled, not counted)
              </span>
            )}
          </p>
          {failed && <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">Couldn&apos;t refresh. Showing the last numbers.</p>}

          {counted === 0 && listed === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No appointments booked yet today.</p>
          ) : (
            <>
              {counted > 0 && (
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <CountList title="By lot" rows={data.byLot} />
                  <CountList title="By team member" rows={data.byPerson} />
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowList((value) => !value)}
                className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                aria-expanded={showList}
              >
                {showList ? "Hide the list" : `Show the list (${listed + data.more})`}
                <ChevronDown className={`size-4 transition-transform ${showList ? "rotate-180" : ""}`} />
              </button>

              {showList && (
                <ul className="mt-2 divide-y divide-border overflow-hidden rounded-xl border border-border" data-testid="booked-today-list">
                  {data.list.map((row) => {
                    const source = SOURCE_LABEL[row.source]
                    const body = (
                      <>
                        <div className="min-w-0 flex-1">
                          <p className={`truncate text-sm font-medium ${row.cancelled ? "text-muted-foreground line-through" : "text-foreground"}`}>
                            {row.customer}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {row.type}
                            {row.startTime ? ` · ${fmtShortDateTimeMDT(row.startTime)}` : ""}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <span>{row.lot}</span>
                            <span aria-hidden>·</span>
                            <span>{row.person}</span>
                            {source && (
                              <span className="rounded-full bg-sky-500/10 px-1.5 py-px text-[10px] font-semibold text-sky-700 dark:text-sky-300">{source}</span>
                            )}
                            {row.cancelled && (
                              <span className="rounded-full bg-muted px-1.5 py-px text-[10px] font-semibold text-muted-foreground">Cancelled</span>
                            )}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground" title="Booked at">
                          {fmtTimeMDT(row.bookedAt)}
                        </span>
                      </>
                    )
                    return (
                      <li key={row.id}>
                        {row.leadId ? (
                          <button
                            type="button"
                            onClick={() => router.push(`/crm/leads?leadId=${row.leadId}`)}
                            className="flex w-full items-start gap-3 px-3 py-2.5 text-left transition hover:bg-muted/50"
                          >
                            {body}
                          </button>
                        ) : (
                          <div className="flex items-start gap-3 px-3 py-2.5">{body}</div>
                        )}
                      </li>
                    )
                  })}
                  {data.more > 0 && (
                    <li className="px-3 py-2 text-xs text-muted-foreground">and {data.more} more</li>
                  )}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}
