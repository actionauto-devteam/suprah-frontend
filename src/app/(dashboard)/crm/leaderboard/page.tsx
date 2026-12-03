"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, Loader2, Lock, MapPin, MoreVertical, Search, Trophy, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { apiClient } from "@/lib/api-client"
import { cn } from "@/lib/utils"
import { LeaderboardTable } from "@/components/leaderboard/LeaderboardTable"
import { ColumnSettingsDialog } from "@/components/leaderboard/ColumnSettingsDialog"
import { TimeZoneDialog } from "@/components/leaderboard/TimeZoneDialog"
import { CustomRange, PeriodPicker, customRangeError, shiftDate } from "@/components/leaderboard/PeriodPicker"
import {
  DEFAULT_PERIOD,
  UNKNOWN_LOCATION_ID,
  boardFileName,
  buildBoardCsv,
  defaultDirection,
  isLiveBoard,
  matchesSearch,
  rankRows,
  showingLabel,
  todayInZone,
  zoneLine,
  type BoardMetric,
  type BoardResponse,
  type BoardSettings,
  type BoardTab,
  type RankedRow,
  type SortDirection,
} from "@/lib/leaderboard-board"

type Access = { canView: boolean; canEditSettings: boolean }

const DEFAULT_ZONE = "America/Denver"
const REFRESH_MS = 60000
const TABS: Array<{ key: BoardTab; label: string; icon: typeof Trophy }> = [
  { key: "employees", label: "Employees", icon: Trophy },
  { key: "locations", label: "Locations", icon: MapPin },
]

function messageOf(error: unknown, fallback: string): string {
  const message = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message
  return typeof message === "string" && message ? message : fallback
}

export default function LeaderboardPage() {
  const router = useRouter()
  const [token, setToken] = React.useState("")
  const [access, setAccess] = React.useState<Access | null>(null)
  const [settings, setSettings] = React.useState<BoardSettings | null>(null)
  const [settingsError, setSettingsError] = React.useState("")
  const [tab, setTab] = React.useState<BoardTab>("employees")
  const [period, setPeriod] = React.useState(DEFAULT_PERIOD)
  const [range, setRange] = React.useState({ from: "", to: "" })
  const [board, setBoard] = React.useState<BoardResponse | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [loadError, setLoadError] = React.useState("")
  const [search, setSearch] = React.useState("")
  const [sort, setSort] = React.useState<{ key: string; direction: SortDirection } | null>(null)
  const [columnsOpen, setColumnsOpen] = React.useState(false)
  const [zoneOpen, setZoneOpen] = React.useState(false)
  const requestRef = React.useRef(0)
  const checkedBoard = React.useRef<BoardResponse | null>(null)

  React.useEffect(() => {
    const saved = localStorage.getItem("crm_token")
    if (!saved) {
      router.replace("/crm")
      return
    }
    const headers = { Authorization: `Bearer ${saved}` }
    apiClient
      .get("/api/crm/me", { headers })
      .then(async () => {
        setToken(saved)
        try {
          const res = await apiClient.get("/api/analytics/access", { headers })
          const data = res.data?.data || {}
          setAccess({ canView: Boolean(data.canView), canEditSettings: Boolean(data.canEditSettings) })
        } catch {
          setAccess({ canView: false, canEditSettings: false })
        }
      })
      .catch(() => router.replace("/crm"))
  }, [router])

  const headers = React.useMemo(() => ({ Authorization: `Bearer ${token}` }), [token])
  const canView = Boolean(access?.canView)
  const canEdit = Boolean(access?.canEditSettings)

  const loadSettings = React.useCallback(async () => {
    if (!token || !canView) return
    try {
      const res = await apiClient.get("/api/analytics/leaderboard/settings", { headers })
      const next: BoardSettings | null = res.data?.data || null
      setSettings((previous) => (previous && next && JSON.stringify(previous) === JSON.stringify(next) ? previous : next))
      setSettingsError("")
    } catch (error) {
      setSettingsError(messageOf(error, "Couldn't load the Leaderboard settings. Please try again."))
    }
  }, [token, canView, headers])

  React.useEffect(() => {
    void loadSettings()
  }, [loadSettings])

  const timezone = board?.period.timezone || settings?.timezone || DEFAULT_ZONE
  const today = todayInZone(timezone)
  const rangeError = period === "custom" ? customRangeError(range.from, range.to, today) : ""

  const fetchBoard = React.useCallback(
    async (quiet = false) => {
      if (!token || !canView || !settings || rangeError) return
      const id = ++requestRef.current
      if (!quiet) setLoading(true)
      try {
        const params: Record<string, string> = { period }
        if (period === "custom") {
          params.from = range.from
          params.to = range.to
        }
        const res = await apiClient.get(`/api/analytics/leaderboard/${tab}`, { headers, params })
        if (id !== requestRef.current) return
        setBoard(res.data?.data || null)
        setLoadError("")
      } catch (error) {
        if (id !== requestRef.current || quiet) return
        setBoard(null)
        setLoadError(messageOf(error, "Couldn't load the Leaderboard. Please try again."))
      } finally {
        if (id === requestRef.current) setLoading(false)
      }
    },
    [token, canView, settings, rangeError, period, range.from, range.to, tab, headers],
  )

  React.useEffect(() => {
    void fetchBoard()
  }, [fetchBoard])

  React.useEffect(() => {
    if (!board || !settings || checkedBoard.current === board) return
    checkedBoard.current = board
    const saved = settings.columns[board.tab] || []
    if (board.period.timezone !== settings.timezone || board.metrics.join(",") !== saved.join(",")) void loadSettings()
  }, [board, settings, loadSettings])

  const catalog = React.useMemo(() => new Map((settings?.catalog || []).map((metric) => [metric.key, metric])), [settings])
  const current = board && board.tab === tab && !rangeError ? board : null
  const live = Boolean(current && isLiveBoard(current.period))
  React.useEffect(() => {
    if (!live) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void fetchBoard(true)
    }, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [live, fetchBoard])
  const metrics = React.useMemo(
    () => (current?.metrics || []).map((key) => catalog.get(key)).filter((metric): metric is BoardMetric => Boolean(metric)),
    [current, catalog],
  )
  const sortKey = sort && metrics.some((metric) => metric.key === sort.key) ? sort.key : metrics[0]?.key || ""
  const sortDirection: SortDirection = sort && sort.key === sortKey ? sort.direction : metrics[0] ? defaultDirection(metrics[0]) : "desc"

  const ranked = React.useMemo(
    () => (current && sortKey ? rankRows(current.rows, sortKey, sortDirection) : []),
    [current, sortKey, sortDirection],
  )
  const shownRows = React.useMemo(() => ranked.filter((row) => matchesSearch(row, search)), [ranked, search])
  const unknownRow = React.useMemo<RankedRow | null>(() => {
    if (tab !== "locations" || !current?.unknown) return null
    const row: RankedRow = {
      id: UNKNOWN_LOCATION_ID,
      name: "Unknown Location",
      subtitle: "Leads with no store on file",
      avatar: "",
      former: false,
      values: current.unknown.values,
      rank: null,
    }
    return matchesSearch(row, search) ? row : null
  }, [tab, current, search])

  const onSort = (key: string) => {
    const metric = metrics.find((item) => item.key === key)
    if (!metric) return
    setSort(key === sortKey ? { key, direction: sortDirection === "desc" ? "asc" : "desc" } : { key, direction: defaultDirection(metric) })
  }

  const changeTab = (next: BoardTab) => {
    if (next === tab) return
    setTab(next)
    setSort(null)
    setSearch("")
  }

  const changePeriod = (next: string) => {
    if (next === "custom" && (!range.from || !range.to)) setRange({ from: shiftDate(today, -6), to: today })
    setPeriod(next)
  }

  const openColumns = () => {
    void loadSettings().then(() => setColumnsOpen(true))
  }

  const openZone = () => {
    void loadSettings().then(() => setZoneOpen(true))
  }

  const saveSettings = async (body: { columns?: Partial<Record<BoardTab, string[]>>; timezone?: string }) => {
    const res = await apiClient.put("/api/analytics/leaderboard/settings", body, { headers })
    setSettings(res.data?.data || null)
  }

  const exportCsv = () => {
    if (!current) return
    const csv = buildBoardCsv({ tab, metrics, rows: unknownRow ? [...shownRows, unknownRow] : shownRows, totals: current.totals })
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
    const link = document.createElement("a")
    link.href = url
    link.download = boardFileName(tab, current.period)
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  if (!access) {
    return (
      <div className="flex min-h-full items-center justify-center bg-background py-24">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading the Leaderboard" />
      </div>
    )
  }

  const searchedFor = search.trim()

  return (
    <div className="min-h-full w-full bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex w-full max-w-[1600px] items-center gap-2 px-4 py-2 sm:px-6">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-11 w-11 sm:h-9 sm:w-9"
            onClick={() => router.push("/crm/dashboard")}
            aria-label="Back to dashboard"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-base font-semibold text-foreground">Leaderboard</h1>
        </div>
      </header>

      {!canView ? (
        <main className="mx-auto w-full max-w-[1600px] px-4 py-16 sm:px-6">
          <div className="mx-auto max-w-sm rounded-2xl border border-border bg-card p-6 text-center" data-testid="leaderboard-no-access">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-muted">
              <Lock className="h-5 w-5 text-muted-foreground" />
            </div>
            <p className="text-sm font-bold text-foreground">The Leaderboard is for managers and admins.</p>
            <p className="mt-1 text-xs text-muted-foreground">Ask your manager if you need to see the team numbers.</p>
            <Button type="button" variant="outline" className="mt-4 h-11 sm:h-9" onClick={() => router.push("/crm/dashboard")}>
              Back to dashboard
            </Button>
          </div>
        </main>
      ) : (
        <main className="mx-auto w-full max-w-[1600px] px-4 pb-10 sm:px-6">
          <div className="flex flex-wrap items-end gap-x-6 border-b border-border">
            <div role="tablist" aria-label="Leaderboard tabs" className="flex gap-5">
              {TABS.map(({ key, label, icon: Icon }) => {
                const active = key === tab
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => changeTab(key)}
                    className={cn(
                      "inline-flex min-h-11 items-center gap-1.5 border-b-2 px-0.5 pt-2 text-sm font-semibold transition-colors",
                      active ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                    )}
                    data-testid={`leaderboard-tab-${key}`}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </button>
                )
              })}
            </div>
            <p className="flex min-h-11 flex-wrap items-center gap-x-1 text-sm text-muted-foreground" data-testid="leaderboard-zone-line">
              <span>{zoneLine(timezone)}</span>
              {canEdit ? (
                <button
                  type="button"
                  onClick={openZone}
                  className="inline-flex min-h-11 items-center px-1 font-medium text-blue-600 underline underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                  data-testid="leaderboard-zone-change"
                >
                  Change
                </button>
              ) : null}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 py-4">
            <div className="relative w-full sm:w-[268px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search"
                aria-label={tab === "locations" ? "Search locations" : "Search employees"}
                className="h-11 w-full rounded-full border border-border bg-card pl-9 pr-11 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-9"
                data-testid="leaderboard-search"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground sm:h-8 sm:w-8"
                  data-testid="leaderboard-search-clear"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>
            <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:flex-1">
              <p className="min-w-0 truncate text-sm text-muted-foreground" data-testid="leaderboard-showing">
                {current ? showingLabel(tab, shownRows.length) : ""}
              </p>
              <div className="ml-auto flex shrink-0 items-center gap-2">
                <PeriodPicker value={period} onChange={changePeriod} title={current?.period.label} />
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="icon" className="h-11 w-11 bg-card sm:h-9 sm:w-9" aria-label="More options" data-testid="leaderboard-menu">
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-[180px]">
                    {canEdit ? (
                      <DropdownMenuItem className="min-h-11 sm:min-h-8" onSelect={openColumns} data-testid="leaderboard-menu-columns">
                        Column Settings
                      </DropdownMenuItem>
                    ) : null}
                    <DropdownMenuItem className="min-h-11 sm:min-h-8" disabled={!current} onSelect={exportCsv} data-testid="leaderboard-menu-export">
                      Export as a CSV
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </div>

          {period === "custom" ? (
            <div className="pb-3">
              <CustomRange from={range.from} to={range.to} max={today} error={rangeError} onChange={setRange} />
            </div>
          ) : null}

          {settingsError || loadError ? (
            <p role="alert" className="mb-3 rounded-lg border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-600 dark:text-red-400" data-testid="leaderboard-error">
              {settingsError || loadError}
            </p>
          ) : null}

          {current ? (
            <div className={cn("transition-opacity", loading && "opacity-60")} aria-busy={loading}>
              <LeaderboardTable
                tab={tab}
                metrics={metrics}
                rows={shownRows}
                unknown={unknownRow}
                totals={current.totals}
                sortKey={sortKey}
                sortDirection={sortDirection}
                onSort={onSort}
                canAddMetric={canEdit}
                onAddMetric={openColumns}
              />
              {!shownRows.length && !unknownRow ? (
                <p className="mt-3 rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground" data-testid="leaderboard-empty">
                  {searchedFor
                    ? `No ${tab === "locations" ? "locations" : "employees"} match “${searchedFor}”.`
                    : tab === "locations"
                      ? "No active stores yet."
                      : "No team members to show yet."}
                </p>
              ) : null}
            </div>
          ) : loading || (!settings && !settingsError) ? (
            <div className="flex justify-center rounded-lg border border-border bg-card py-16" data-testid="leaderboard-loading">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading the Leaderboard" />
            </div>
          ) : null}
        </main>
      )}

      {settings && canEdit ? (
        <>
          <ColumnSettingsDialog
            open={columnsOpen}
            onOpenChange={setColumnsOpen}
            catalog={settings.catalog}
            columns={settings.columns}
            onApply={(columns) => saveSettings({ columns })}
          />
          <TimeZoneDialog open={zoneOpen} onOpenChange={setZoneOpen} value={settings.timezone} onSave={(timeZone) => saveSettings({ timezone: timeZone })} />
        </>
      ) : null}
    </div>
  )
}
