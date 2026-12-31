"use client"

import * as React from "react"
import Link from "next/link"
import { BarChart3, BookOpen, Info, Settings2, Trophy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import {
  BOARD_PERIODS,
  LANE_PILLS,
  STANDINGS_CAPTION,
  boardHasActivity,
  isSalesVolumeLane,
  leaderboardDataNotes,
  financeDealsPvrBottom,
  financeContractedCaption,
  financeDealsPvrCaption,
  financeDealsPvrField,
  financeDealsPvrRank,
  financeGrossLabel,
  formatBoardPeriodRange,
  formatFinanceKpiMoney,
  formatLaneCount,
  formatLaneVolume,
  formatMoney,
  formatScore,
  formatStandingsCaption,
  formatStoreKpi,
  laneSalesMetricValue,
  laneSalesTitle,
  podiumRows,
  restOfField,
  scopeBoardToLane,
  storeLabel,
  storePills,
  type LeaderboardLane,
  type LeaderboardPeriodKey,
  type LeaderboardRepRow,
  type PerformanceLeaderboard,
  type PreferredLane,
  type ScoringWeights,
} from "@/lib/sales-finance-leaderboard"
import { useSalesFinanceLeaderboard } from "@/hooks/useSalesFinanceLeaderboard"
import { departmentFromAuthUser } from "@/lib/sales-finance-leaderboard"
import { useAuthActions } from "@/providers/AuthProvider"
import { BreakdownSheet } from "./BreakdownSheet"
import { ChampionsPodium, type PodiumMode } from "./ChampionsPodium"
import { PlaybookDrawer } from "./PlaybookDrawer"
import { RankingColumn } from "./RankingColumn"
import { SettingsDialog } from "./SettingsDialog"

function Pill({
  active,
  children,
  onClick,
}: {
  active: boolean
  children: React.ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "h-8 shrink-0 rounded-full border px-3 text-[11px] font-bold uppercase tracking-wide transition-colors",
        active
          ? "border-primary/40 bg-primary text-primary-foreground"
          : "border-border/50 bg-background/50 text-muted-foreground hover:border-primary/30 hover:text-foreground",
      )}
    >
      {children}
    </button>
  )
}

function Kpi({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl border border-border/40 bg-background/40 px-3 py-2 sm:min-w-[7.5rem]">
      <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground [overflow-wrap:anywhere]">{label}</p>
      <p className="mt-0.5 text-base font-black tabular-nums text-foreground">{value}</p>
    </div>
  )
}

function DataNotesButton({ notes }: { notes: string[] }) {
  const notesId = React.useId()
  if (!notes.length) return null

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border/50 text-muted-foreground hover:border-primary/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Data notes"
          aria-controls={notesId}
        >
          <Info className="size-4" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        id={notesId}
        align="end"
        sideOffset={8}
        collisionPadding={12}
        aria-label="Data notes"
        className="w-[min(22rem,calc(100vw-1.5rem))] max-w-[calc(100vw-1.5rem)] p-3"
      >
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Data notes</p>
        <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-foreground">
          {notes.map((note) => (
            <li key={note} className="[overflow-wrap:anywhere]">{note}</li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

function BoardSkeleton() {
  return (
    <div className="space-y-3 p-4 sm:p-5" aria-hidden="true">
      <div className="h-8 w-2/3 animate-pulse rounded-full bg-muted/50" />
      <div className="grid gap-2 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-14 animate-pulse rounded-2xl bg-muted/40" />
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="h-64 animate-pulse rounded-2xl bg-muted/30" />
        <div className="h-64 animate-pulse rounded-2xl bg-muted/30" />
      </div>
    </div>
  )
}

export function SalesFinanceLeaderboard({
  previewBoards,
}: {
  previewBoards?: Partial<Record<LeaderboardLane, PerformanceLeaderboard>>
}) {
  const preview = Boolean(previewBoards)
  const { user } = useAuthActions()
  const live = useSalesFinanceLeaderboard(!preview, {
    department: departmentFromAuthUser(user),
    role: user?.role,
  })
  const [previewLane, setPreviewLane] = React.useState<LeaderboardLane>("sales")
  const [previewPreferredLane, setPreviewPreferredLane] = React.useState<PreferredLane>("auto")
  const [previewPreferenceError, setPreviewPreferenceError] = React.useState("")
  const lane = preview ? previewLane : live.lane
  const preferredLane = preview ? previewPreferredLane : live.preferredLane
  const period = preview ? ((previewBoards?.[lane] || previewBoards?.sales)?.period.key as LeaderboardPeriodKey) : live.period
  const store = preview ? (previewBoards?.[lane] || previewBoards?.sales)?.storeFilter || "all" : live.store
  const rawBoard = preview ? previewBoards?.[lane] || previewBoards?.sales || null : live.board
  const board = rawBoard ? scopeBoardToLane(rawBoard, lane) : null
  const loading = preview ? false : live.loading
  const error = preview ? "" : live.error

  const [mobileMode, setMobileMode] = React.useState<"sales" | "performance">("sales")
  const [podiumMode, setPodiumMode] = React.useState<PodiumMode>("performance")
  const [selected, setSelected] = React.useState<LeaderboardRepRow | null>(null)
  const [playbookOpen, setPlaybookOpen] = React.useState(false)
  const [settingsOpen, setSettingsOpen] = React.useState(false)
  const [rosterOpen, setRosterOpen] = React.useState(false)
  const [rosterMode, setRosterMode] = React.useState<"sales" | "performance">("sales")

  const pills = storePills(lane, board?.stores)
  const weights = board?.weights
  const financeSalesRows = board && lane === "finance" ? financeDealsPvrField(board) : []
  const salesRest = board
    ? (lane === "finance"
      ? financeSalesRows.slice(3)
      : (board.canViewBottom ? restOfField(board.rows, "sales", lane) : []))
    : []
  const salesBottomRows = board
    ? (lane === "finance" && board.canViewBottom
      ? financeDealsPvrBottom(financeSalesRows)
      : board.salesBottom)
    : []
  const salesLeaderValue = board
    ? (lane === "finance"
      ? (financeSalesRows[0] ? laneSalesMetricValue(lane, financeSalesRows[0]) : 0)
      : board.salesTop[0]?.units || 0)
    : 0
  const selectRow = (row: LeaderboardRepRow) => {
    if (lane === "finance" && board) {
      setSelected({ ...row, salesRank: financeDealsPvrRank(board, row.personKey) })
      return
    }
    setSelected(row)
  }

  const saveWeights = async (next: ScoringWeights) => {
    if (preview) return
    await live.saveWeights(next)
  }

  const savePreference = async (next: PreferredLane) => {
    if (preview) {
      setPreviewPreferredLane(next)
      setPreviewPreferenceError("")
      if (next === "sales" || next === "online" || next === "finance") setPreviewLane(next)
      return
    }
    try {
      await live.savePreference(next)
    } catch {
      // The hook already stores a visible preferenceError for the settings dialog.
    }
  }

  return (
    <section
      data-testid="sales-finance-leaderboard"
      className="relative min-w-0 max-w-full overflow-hidden rounded-3xl border border-border/40 bg-card/40 shadow-sm backdrop-blur-xl"
    >
      <div className="h-1 bg-linear-to-r from-emerald-500/80 via-cyan-400/45 to-amber-400/35" />
      <div className="min-w-0 max-w-full space-y-4 p-4 sm:p-5">
        <div className="flex min-w-0 max-w-full flex-col gap-3">
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-600">
              <Trophy className="size-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-black tracking-tight sm:text-lg">Sales & Finance Leaderboard</h2>
              <p className="text-[11px] font-semibold text-muted-foreground">{formatStandingsCaption(board?.standingsNote || STANDINGS_CAPTION)} · America/Denver</p>
              {board?.period.from && board.period.to ? (
                <p className="text-[11px] font-semibold text-foreground/80">
                  {formatBoardPeriodRange(board.period.from, board.period.to, board.period.key)}
                </p>
              ) : null}
            </div>
            <div className="ml-auto flex items-center gap-1.5">
              <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5" onClick={() => setPlaybookOpen(true)}>
                <BookOpen className="size-3.5" />
                Playbook
              </Button>
              <Button type="button" variant="outline" size="icon" className="size-8" onClick={() => setSettingsOpen(true)} aria-label="Leaderboard settings">
                <Settings2 className="size-3.5" />
              </Button>
              <Link href="/crm/leaderboard" className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-bold text-muted-foreground hover:text-primary">
                <BarChart3 className="size-3.5" />
                Full Board
              </Link>
            </div>
          </div>

          <div className="flex min-w-0 max-w-full gap-2 overflow-x-auto pb-1 no-scrollbar">
            {LANE_PILLS.map((pill) => (
              <Pill
                key={pill.key}
                active={lane === pill.key}
                onClick={() => (preview ? setPreviewLane(pill.key) : live.setLane(pill.key))}
              >
                {pill.label}
              </Pill>
            ))}
            {pills.length ? <span className="mx-1 hidden h-8 w-px bg-border/60 sm:block" /> : null}
            {pills.map((pill) => (
              <Pill key={pill.code} active={store === pill.code} onClick={() => !preview && live.setStore(pill.code)}>
                {pill.label}
              </Pill>
            ))}
          </div>
          <div className="flex min-w-0 max-w-full gap-2 overflow-x-auto pb-1 no-scrollbar">
            {BOARD_PERIODS.map((item) => (
              <Pill key={item.key} active={period === item.key} onClick={() => !preview && live.setPeriod(item.key)}>
                {item.label}
              </Pill>
            ))}
          </div>
        </div>

        {loading ? <BoardSkeleton /> : null}

        {!loading && error ? (
          <div className="rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-5 text-center">
            <p className="text-sm font-bold text-destructive">{error}</p>
            <Button type="button" variant="outline" className="mt-3" onClick={() => void live.reload()}>
              Retry
            </Button>
          </div>
        ) : null}

        {!loading && !error && board && !boardHasActivity(board) ? (
          <div className="rounded-2xl border border-dashed border-border/60 px-4 py-10 text-center">
            <p className="text-sm font-bold">No activity in this timeframe</p>
            <p className="mt-1 text-sm text-muted-foreground">Try another store or period. Rankings appear as deals and points post.</p>
          </div>
        ) : null}

        {!loading && !error && board && boardHasActivity(board) ? (
          <>
            <div className="flex min-w-0 max-w-full items-start gap-2 sm:items-center">
              <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-none sm:overflow-x-auto sm:pb-1 sm:no-scrollbar">
                <Kpi
                  label={lane === "finance" ? "Deals" : "Cars Sold"}
                  value={formatLaneCount(lane, board.totals.units)}
                />
                {isSalesVolumeLane(lane) && formatMoney(board.totals.revenue) ? <Kpi label="Revenue" value={formatMoney(board.totals.revenue)} /> : null}
                {lane === "finance" ? (
                  <Kpi label="Total back-end" value={formatFinanceKpiMoney(board.totals.backendTotal, board.totals.units)} />
                ) : null}
                {lane === "finance" ? (
                  <Kpi label="Avg PVR" value={formatFinanceKpiMoney(board.totals.avgBackendPerDeal, board.totals.units)} />
                ) : null}
                {board.stores.map((item) => (
                  <Kpi key={item.code} label={storeLabel(item.code, item.label)} value={formatStoreKpi(lane, item)} />
                ))}
              </div>
              <DataNotesButton notes={leaderboardDataNotes(board, lane)} />
            </div>
            {lane === "finance" && (board.totals.missingBackendCount != null || board.totals.contractedDeals != null) ? (
              <p className="text-[11px] font-semibold text-muted-foreground">
                {financeContractedCaption(board.totals.missingBackendCount, board.totals.contractedDeals ?? board.totals.units)}
              </p>
            ) : null}

            {board.dealDeskPenaltiesPaused && lane === "finance" ? (
              <p className="inline-flex rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                Deal Desk Penalties: PAUSED
              </p>
            ) : null}

            <ChampionsPodium
              lane={lane}
              mode={podiumMode}
              onModeChange={setPodiumMode}
              rows={podiumRows(board, podiumMode, lane)}
              climberLabel={board.biggestClimber
                ? `Biggest climber: ${board.biggestClimber.name}${(board.biggestClimber.rankDelta ?? board.biggestClimber.places) ? ` · up ${board.biggestClimber.rankDelta ?? board.biggestClimber.places}` : ""}`
                : undefined}
              onSelect={selectRow}
            />

            {board.canViewBottom ? (
            <>
            <div className="flex gap-2 lg:hidden">
              <Pill active={mobileMode === "sales"} onClick={() => setMobileMode("sales")}>{laneSalesTitle(lane)}</Pill>
              <Pill active={mobileMode === "performance"} onClick={() => setMobileMode("performance")}>Performance</Pill>
            </div>

            <div className="hidden gap-3 lg:grid lg:grid-cols-2">
              <RankingColumn
                title={laneSalesTitle(lane)}
                lane={lane}
                mode="sales"
                top={salesRest}
                bottom={salesBottomRows}
                canViewBottom={board.canViewBottom}
                climberKey={board.biggestClimber?.personKey}
                leaderValue={salesLeaderValue}
                fieldSize={lane === "finance" ? financeSalesRows.length : undefined}
                onSelect={selectRow}
              />
              <RankingColumn
                title="Performance"
                lane={lane}
                mode="performance"
                top={board.canViewBottom ? restOfField(board.rows, "performance") : []}
                bottom={board.performanceBottom}
                canViewBottom={board.canViewBottom}
                climberKey={board.biggestClimber?.personKey}
                leaderValue={board.performanceTop[0]?.score || 0}
                onSelect={selectRow}
              />
            </div>

            <div className="lg:hidden">
              {mobileMode === "sales" ? (
                <RankingColumn
                  title={laneSalesTitle(lane)}
                  lane={lane}
                  mode="sales"
                  top={salesRest}
                  bottom={salesBottomRows}
                  canViewBottom={board.canViewBottom}
                  climberKey={board.biggestClimber?.personKey}
                  leaderValue={salesLeaderValue}
                  fieldSize={lane === "finance" ? financeSalesRows.length : undefined}
                  onSelect={selectRow}
                />
              ) : (
                <RankingColumn
                  title="Performance"
                  lane={lane}
                  mode="performance"
                  top={board.canViewBottom ? restOfField(board.rows, "performance") : []}
                  bottom={board.performanceBottom}
                  canViewBottom={board.canViewBottom}
                  climberKey={board.biggestClimber?.personKey}
                  leaderValue={board.performanceTop[0]?.score || 0}
                  onSelect={selectRow}
                />
              )}
            </div>
            </>
            ) : null}

            {!board.canViewBottom && board.self ? (
              <button
                type="button"
                onClick={() => board.self && selectRow(board.self)}
                className="w-full rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-left"
              >
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">Your standing</p>
                <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
                  <p className="text-sm font-black">{board.self.name}</p>
                  <p className="text-sm font-black tabular-nums">
                    Sales #{(lane === "finance" ? financeDealsPvrRank(board, board.self.personKey) : board.self.salesRank) ?? "—"} · Performance #{board.self.performanceRank ?? "—"} · {formatScore(board.self.score)} · {lane === "finance" ? `${financeGrossLabel(board.self)} · ${financeDealsPvrCaption(board.self)}` : formatLaneVolume(lane, board.self.units)}
                  </p>
                </div>
              </button>
            ) : null}

            {board.canViewBottom && board.rows.length ? (
              <div>
                <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setRosterOpen((open) => !open)}>
                  {rosterOpen ? "Hide full roster" : "Show full roster"}
                </Button>
                {rosterOpen ? (
                  <div className="mt-3 overflow-hidden rounded-2xl border border-border/50">
                    <div className="flex gap-2 border-b border-border/40 p-2">
                      <Pill active={rosterMode === "sales"} onClick={() => setRosterMode("sales")}>{laneSalesTitle(lane)}</Pill>
                      <Pill active={rosterMode === "performance"} onClick={() => setRosterMode("performance")}>Performance</Pill>
                    </div>
                    <div className="divide-y divide-border/40">
                      {(rosterMode === "sales" && lane === "finance"
                        ? financeSalesRows
                        : [...board.rows].sort((a, b) => rosterMode === "sales"
                          ? (a.salesRank ?? 99) - (b.salesRank ?? 99)
                          : (a.performanceRank ?? 99) - (b.performanceRank ?? 99)))
                        .map((row, index) => (
                          <button
                            key={row.personKey}
                            type="button"
                            onClick={() => selectRow(row)}
                            className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-muted/30"
                          >
                            <span className="min-w-0 truncate text-sm font-semibold">
                              #{rosterMode === "sales" && lane === "finance" ? index + 1 : rosterMode === "sales" ? row.salesRank : row.performanceRank} {row.name}
                            </span>
                            <span className="shrink-0 text-right text-sm font-black tabular-nums">
                              {rosterMode === "performance"
                                ? formatScore(row.score)
                                : lane === "finance"
                                  ? (
                                    <>
                                      <span className="block">{financeGrossLabel(row)}</span>
                                      <span className="block text-[11px] font-semibold text-foreground/80">{financeDealsPvrCaption(row)}</span>
                                    </>
                                  )
                                  : formatLaneVolume(lane, row.units)}
                            </span>
                          </button>
                        ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </>
        ) : null}
      </div>

      <BreakdownSheet row={selected} lane={lane} open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)} />
      {weights ? (
        <PlaybookDrawer open={playbookOpen} onOpenChange={setPlaybookOpen} weights={weights} ruleMeta={board?.ruleMeta} />
      ) : null}
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        canEditWeights={Boolean(board?.canEditWeights && weights)}
        preferredLane={preferredLane}
        preferenceSaving={preview ? false : live.preferenceSaving}
        preferenceError={preview ? previewPreferenceError : live.preferenceError}
        onPreferredLaneChange={(next) => void savePreference(next)}
        weights={weights}
        onSaveWeights={saveWeights}
      />
    </section>
  )
}
