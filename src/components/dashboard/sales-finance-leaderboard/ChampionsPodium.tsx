"use client"

import { Crown } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { cn, resolveImageUrl } from "@/lib/utils"
import {
  FINANCE_DEALS_PVR_RANKING_CAPTION,
  financeBackEndGross,
  financeDealCount,
  financeGrossLabel,
  financePvrLabel,
  formatLaneVolume,
  formatScore,
  isUnassignedStore,
  laneSalesTitle,
  secondaryMetricLabel,
  shareOfLeader,
  storeLabel,
  topBreakdownBadges,
  type LeaderboardLane,
  type LeaderboardRepRow,
} from "@/lib/sales-finance-leaderboard"

export type PodiumMode = "sales" | "performance"

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("")
}

function championEyebrow(lane: LeaderboardLane, mode: PodiumMode): string {
  if (mode === "performance") return "Top Producer"
  if (lane === "finance") return "F&I Champion"
  if (lane === "online") return "Online Champion"
  return "Sales Champion"
}

function isFinanceDealsPvr(lane: LeaderboardLane, mode: PodiumMode): boolean {
  return lane === "finance" && mode === "sales"
}

function heroMetric(lane: LeaderboardLane, mode: PodiumMode, row: LeaderboardRepRow): string {
  if (mode === "performance") return formatScore(row.score)
  if (isFinanceDealsPvr(lane, mode)) return financeGrossLabel(row)
  return formatLaneVolume(lane, row.units)
}

function secondaryMetric(lane: LeaderboardLane, mode: PodiumMode, row: LeaderboardRepRow): string | null {
  return mode === "performance" ? formatLaneVolume(lane, row.units) : secondaryMetricLabel(lane, row)
}

const PLACE_STYLE = {
  1: {
    card: "border-amber-400/35 bg-amber-400/[0.07]",
    ring: "ring-amber-300/70",
    badge: "border-amber-400/50 bg-amber-400/20 text-amber-200",
    plinth: "from-amber-400/50 via-amber-300/20 to-transparent",
    avatar: "size-16 sm:size-20",
    name: "text-base sm:text-lg",
    metric: "text-2xl sm:text-3xl",
  },
  2: {
    card: "border-slate-300/30 bg-slate-300/[0.06]",
    ring: "ring-slate-300/55",
    badge: "border-slate-300/45 bg-slate-300/15 text-slate-200",
    plinth: "from-slate-300/40 via-slate-300/15 to-transparent",
    avatar: "size-12 sm:size-14",
    name: "text-sm sm:text-base",
    metric: "text-xl sm:text-2xl",
  },
  3: {
    card: "border-orange-400/30 bg-orange-400/[0.06]",
    ring: "ring-orange-300/50",
    badge: "border-orange-400/45 bg-orange-400/15 text-orange-200",
    plinth: "from-orange-400/40 via-orange-300/15 to-transparent",
    avatar: "size-12 sm:size-14",
    name: "text-sm sm:text-base",
    metric: "text-xl sm:text-2xl",
  },
} as const

function PodiumCard({
  row,
  place,
  lane,
  mode,
  featured,
  leaderGross,
  onSelect,
}: {
  row: LeaderboardRepRow
  place: 1 | 2 | 3
  lane: LeaderboardLane
  mode: PodiumMode
  featured?: boolean
  leaderGross?: number
  onSelect: (row: LeaderboardRepRow) => void
}) {
  const style = PLACE_STYLE[place]
  const tags = mode === "performance" ? topBreakdownBadges(row, 3) : []
  const financeScale = isFinanceDealsPvr(lane, mode)
  const scaleShare = financeScale ? shareOfLeader(financeBackEndGross(row), leaderGross ?? financeBackEndGross(row)) : 100

  return (
    <button
      type="button"
      onClick={() => onSelect(row)}
      className={cn(
        "relative flex w-full min-w-0 max-w-full flex-col items-center rounded-3xl border px-3 pb-3 pt-4 text-center transition-colors",
        "hover:bg-background/50 motion-reduce:transition-none",
        style.card,
        featured ? "md:-mt-2 md:min-h-[22rem] md:pb-5 md:pt-6" : place === 2 ? "md:mt-8 md:min-h-[18.5rem]" : "md:mt-12 md:min-h-[17rem]",
      )}
    >
      {place === 1 ? (
        <span className="pointer-events-none absolute inset-x-8 top-0 h-24 rounded-full bg-[radial-gradient(circle_at_50%_0%,rgba(251,191,36,0.16),transparent_70%)] motion-reduce:hidden" />
      ) : null}
      {place === 1 ? <Crown className="relative mb-1 size-5 text-amber-300" aria-hidden="true" /> : <span className="mb-1 h-5" />}
      <span className={cn("relative mb-2 flex size-7 items-center justify-center rounded-full border text-[11px] font-black tabular-nums", style.badge)}>
        {place}
      </span>
      <Avatar className={cn("relative ring-2 ring-offset-2 ring-offset-background", style.avatar, style.ring)}>
        {row.avatarUrl ? <AvatarImage src={resolveImageUrl(row.avatarUrl)} alt="" /> : null}
        <AvatarFallback className="bg-primary/10 text-sm font-black text-primary">{initials(row.name)}</AvatarFallback>
      </Avatar>
      {place === 1 ? (
        <p className="relative mt-2 text-[10px] font-black uppercase tracking-[0.16em] text-amber-300">
          {championEyebrow(lane, mode)}
        </p>
      ) : (
        <p className="relative mt-2 text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
          {place === 2 ? "Second" : "Third"}
        </p>
      )}
      <p className={cn("relative mt-1 max-w-full truncate px-1 font-black text-foreground", style.name)}>{row.name}</p>
      <div className="relative mt-1.5 flex max-w-full min-w-0 flex-wrap justify-center gap-1">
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
        {tags.map((tag, index) => (
          <span key={`${tag.key}-${index}`} className="max-w-full rounded-full border border-border/50 px-1.5 py-0.5 text-[10px] font-semibold whitespace-normal text-muted-foreground">
            {tag.label}
          </span>
        ))}
      </div>
      <p className={cn("relative mt-3 font-black tabular-nums text-foreground", style.metric)}>{heroMetric(lane, mode, row)}</p>
      {mode === "performance" ? (
        <p className="relative mt-1.5 inline-flex rounded-full border border-border/50 bg-background/60 px-2 py-0.5 text-sm font-semibold tabular-nums text-foreground/90">
          {formatLaneVolume(lane, row.units)}
        </p>
      ) : financeScale ? (
        <div className="relative mt-0.5 space-y-0.5">
          <p className="text-sm font-semibold tabular-nums text-foreground/90">{financePvrLabel(row)}</p>
          <p className="text-xs font-semibold tabular-nums text-muted-foreground">{formatLaneVolume("finance", financeDealCount(row))}</p>
        </div>
      ) : secondaryMetric(lane, mode, row) ? (
        <p className="relative mt-0.5 text-sm font-semibold tabular-nums text-foreground/90">{secondaryMetric(lane, mode, row)}</p>
      ) : null}
      {financeScale ? (
        <div className={cn("relative mt-3 w-full overflow-hidden rounded-full bg-muted/50", place === 1 ? "h-2 md:h-8" : place === 2 ? "h-2 md:h-5" : "h-2 md:h-3")}>
          <div
            className={cn("h-full rounded-full bg-linear-to-r", style.plinth)}
            style={{ width: `${scaleShare}%` }}
          />
        </div>
      ) : (
        <div className={cn("relative mt-3 h-2 w-full rounded-full bg-linear-to-r", style.plinth, place === 1 ? "md:h-8" : place === 2 ? "md:h-5" : "md:h-3")} />
      )}
    </button>
  )
}

function OpenSpot({ place }: { place: 2 | 3 }) {
  return (
    <div className="flex min-h-[12rem] min-w-0 max-w-full flex-col items-center justify-center rounded-3xl border border-dashed border-border/60 bg-background/20 px-3 py-6 text-center md:mt-6">
      <p className="text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">Open podium spot</p>
      <p className="mt-1 text-xs text-muted-foreground">{place === 2 ? "Second" : "Third"} place is still open.</p>
    </div>
  )
}

export function ChampionsPodium({
  lane,
  mode,
  onModeChange,
  rows,
  climberLabel,
  onSelect,
}: {
  lane: LeaderboardLane
  mode: PodiumMode
  onModeChange: (mode: PodiumMode) => void
  rows: LeaderboardRepRow[]
  climberLabel?: string
  onSelect: (row: LeaderboardRepRow) => void
}) {
  const first = rows[0]
  const second = rows[1]
  const third = rows[2]
  const leaderGross = first ? financeBackEndGross(first) : 0
  const [rankingLead, rankingTie] = FINANCE_DEALS_PVR_RANKING_CAPTION.split(" · ")

  return (
    <section className="min-w-0 max-w-full rounded-3xl border border-border/40 bg-background/25 p-3 sm:p-4" data-testid="champions-podium">
      <div className={cn("flex min-w-0 max-w-full flex-wrap items-center gap-2", lane === "finance" && mode === "sales" ? "mb-1.5" : "mb-3")}>
        <h3 className="text-xs font-black uppercase tracking-[0.16em] text-foreground/80">Top Performers</h3>
        <div className="flex rounded-full border border-border/50 bg-background/40 p-0.5">
          <button
            type="button"
            onClick={() => onModeChange("performance")}
            className={cn(
              "h-7 rounded-full px-2.5 text-[10px] font-bold uppercase tracking-wide",
              mode === "performance" ? "bg-primary text-primary-foreground" : "text-muted-foreground",
            )}
          >
            Performance
          </button>
          <button
            type="button"
            onClick={() => onModeChange("sales")}
            className={cn(
              "h-7 rounded-full px-2.5 text-[10px] font-bold uppercase tracking-wide",
              mode === "sales" ? "bg-primary text-primary-foreground" : "text-muted-foreground",
            )}
          >
            {laneSalesTitle(lane)}
          </button>
        </div>
        {climberLabel ? (
          <span className="ml-auto max-w-full whitespace-normal rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
            {climberLabel}
          </span>
        ) : null}
      </div>
      {lane === "finance" && mode === "sales" ? (
        <p className="mb-3 max-w-full text-[11px] font-semibold leading-snug text-muted-foreground">
          <span className="block sm:inline">{rankingLead} ·</span>{" "}
          <span className="block sm:inline">{rankingTie}</span>
        </p>
      ) : null}

      {!first ? (
        <p className="rounded-2xl border border-dashed border-border/60 px-3 py-8 text-center text-sm text-muted-foreground">
          No ranked activity in this view.
        </p>
      ) : rows.length === 1 ? (
        <div className="mx-auto w-full min-w-0 max-w-sm">
          <PodiumCard row={first} place={1} lane={lane} mode={mode} featured leaderGross={leaderGross} onSelect={onSelect} />
        </div>
      ) : (
        <>
          <div className="min-w-0 max-w-full md:hidden">
            <PodiumCard row={first} place={1} lane={lane} mode={mode} featured leaderGross={leaderGross} onSelect={onSelect} />
            <div className="mt-3 grid min-w-0 max-w-full grid-cols-2 gap-2">
              {second ? <PodiumCard row={second} place={2} lane={lane} mode={mode} leaderGross={leaderGross} onSelect={onSelect} /> : <OpenSpot place={2} />}
              {third ? <PodiumCard row={third} place={3} lane={lane} mode={mode} leaderGross={leaderGross} onSelect={onSelect} /> : <OpenSpot place={3} />}
            </div>
          </div>
          <div className="hidden min-w-0 max-w-full items-end gap-3 md:grid md:grid-cols-3">
            {second ? <PodiumCard row={second} place={2} lane={lane} mode={mode} leaderGross={leaderGross} onSelect={onSelect} /> : <OpenSpot place={2} />}
            <PodiumCard row={first} place={1} lane={lane} mode={mode} featured leaderGross={leaderGross} onSelect={onSelect} />
            {third ? <PodiumCard row={third} place={3} lane={lane} mode={mode} leaderGross={leaderGross} onSelect={onSelect} /> : <OpenSpot place={3} />}
          </div>
        </>
      )}
    </section>
  )
}
