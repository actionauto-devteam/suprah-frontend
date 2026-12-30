"use client"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { cn, resolveImageUrl } from "@/lib/utils"
import {
  financeDealsPvrCaption,
  financeGrossLabel,
  financeRetailTitle,
  formatLaneVolume,
  formatScore,
  isUnassignedStore,
  laneSalesMetricValue,
  secondaryMetricLabel,
  shareOfLeader,
  storeLabel,
  topBreakdownBadges,
  type LeaderboardLane,
  type LeaderboardRepRow,
} from "@/lib/sales-finance-leaderboard"
import { rankBadgeClass } from "./rank-styles"

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("")
}

function RepButton({
  row,
  rank,
  lane,
  mode,
  leaderValue,
  climberKey,
  attention,
  onSelect,
}: {
  row: LeaderboardRepRow
  rank: number | null
  lane: LeaderboardLane
  mode: "sales" | "performance"
  leaderValue: number
  climberKey?: string
  attention?: boolean
  onSelect: (row: LeaderboardRepRow) => void
}) {
  const financeSales = lane === "finance" && mode === "sales"
  const value = mode === "sales" ? laneSalesMetricValue(lane, row) : row.score
  const secondary = mode === "sales"
    ? (financeSales ? financeDealsPvrCaption(row) : secondaryMetricLabel(lane, row))
    : formatLaneVolume(lane, row.units)
  const badges = mode === "performance" ? topBreakdownBadges(row) : []

  return (
    <button
      type="button"
      onClick={() => onSelect(row)}
      className={cn(
        "flex w-full items-start gap-3 rounded-2xl border px-3 py-2.5 text-left transition-colors",
        attention
          ? "border-amber-500/20 bg-amber-500/[0.06] hover:bg-amber-500/[0.1]"
          : "border-border/40 bg-background/40 hover:bg-background/70",
      )}
    >
      <span className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-black tabular-nums", rankBadgeClass(rank))}>
        {rank ?? "—"}
      </span>
      <Avatar className="mt-0.5 size-8">
        {row.avatarUrl ? <AvatarImage src={resolveImageUrl(row.avatarUrl)} alt="" /> : null}
        <AvatarFallback className="bg-primary/10 text-[10px] font-black text-primary">{initials(row.name)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="min-w-0 text-sm font-bold leading-tight text-foreground [overflow-wrap:anywhere]">{row.name}</p>
          {climberKey === row.personKey ? (
            <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
              Biggest climber
            </span>
          ) : null}
        </div>
        <div className="mt-1 flex flex-wrap gap-1">
          {row.stores.map((store) => (
            <span
              key={store.code}
              className={cn(
                "max-w-full rounded-full px-1.5 py-0.5 text-[10px] font-semibold whitespace-normal",
                isUnassignedStore(store.code, store.label)
                  ? "bg-muted/40 text-muted-foreground/70"
                  : "bg-muted/60 text-muted-foreground",
              )}
            >
              {storeLabel(store.code, store.label)} {store.units}
            </span>
          ))}
          {badges.map((badge, index) => (
            <span key={`${badge.key}-${index}`} className="max-w-full rounded-full border border-border/50 px-1.5 py-0.5 text-[10px] font-semibold whitespace-normal text-muted-foreground">
              {badge.label}
            </span>
          ))}
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted/70">
          <div
            className={cn("h-full rounded-full", attention ? "bg-amber-500/70" : "bg-primary")}
            style={{ width: `${shareOfLeader(value, leaderValue)}%` }}
          />
        </div>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm font-black tabular-nums text-foreground" title={financeSales ? financeRetailTitle(row) : undefined}>
          {mode === "sales"
            ? (financeSales ? financeGrossLabel(row) : formatLaneVolume(lane, row.units))
            : formatScore(row.score)}
        </p>
        {secondary ? <p className="mt-0.5 max-w-[9.5rem] text-[11px] font-semibold tabular-nums text-foreground/80 sm:max-w-none">{secondary}</p> : null}
      </div>
    </button>
  )
}

export function RankingColumn({
  title,
  lane,
  mode,
  top,
  bottom,
  canViewBottom,
  climberKey,
  leaderValue,
  fieldSize,
  onSelect,
}: {
  title: string
  lane: LeaderboardLane
  mode: "sales" | "performance"
  top: LeaderboardRepRow[]
  bottom: LeaderboardRepRow[]
  canViewBottom: boolean
  climberKey?: string
  leaderValue?: number
  fieldSize?: number
  onSelect: (row: LeaderboardRepRow) => void
}) {
  const barLeader = leaderValue ?? (
    mode === "sales"
      ? (top[0] ? laneSalesMetricValue(lane, top[0]) : 0)
      : top[0]?.score || 0
  )

  return (
    <section className="min-w-0 rounded-2xl border border-border/40 bg-card/30 p-3 sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-xs font-black uppercase tracking-[0.16em] text-foreground/80">{title}</h3>
        <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">#4+</p>
      </div>
      {top.length ? (
        <div className="space-y-2">
          {top.map((row, index) => (
            <RepButton
              key={row.personKey}
              row={row}
              rank={mode === "sales"
                ? (lane === "finance" ? index + 4 : row.salesRank ?? index + 4)
                : row.performanceRank ?? index + 4}
              lane={lane}
              mode={mode}
              leaderValue={barLeader}
              climberKey={climberKey}
              onSelect={onSelect}
            />
          ))}
        </div>
      ) : null}
      {canViewBottom ? (
        <>
          {top.length ? <div className="my-3 h-px bg-border/50" /> : null}
          <p className="mb-2 max-w-full text-[10px] font-bold uppercase tracking-[0.12em] text-amber-700 [overflow-wrap:anywhere] dark:text-amber-300">
            Needs attention · {title}
          </p>
          <div className="space-y-2">
            {bottom.length ? bottom.map((row, index) => (
              <RepButton
                key={row.personKey}
                row={row}
                rank={mode === "sales"
                  ? (lane === "finance" && fieldSize ? fieldSize - index : row.salesRank)
                  : row.performanceRank}
                lane={lane}
                mode={mode}
                leaderValue={barLeader}
                climberKey={climberKey}
                attention
                onSelect={onSelect}
              />
            )) : (
              <p className="text-sm text-muted-foreground">No lagging reps in this period.</p>
            )}
          </div>
        </>
      ) : null}
    </section>
  )
}
