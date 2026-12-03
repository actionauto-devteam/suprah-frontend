"use client"

import * as React from "react"
import { ArrowDown, ArrowUp, ChevronsUpDown, MapPin, Plus } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { cn, resolveImageUrl } from "@/lib/utils"
import {
  avatarColor,
  formatValue,
  initialsOf,
  totalLabel,
  unitFor,
  type BoardMetric,
  type BoardTab,
  type RankedRow,
  type SortDirection,
} from "@/lib/leaderboard-board"

const ACTIVE_COLUMN = "bg-[color-mix(in_oklab,var(--card),#0ea5e9_12%)]"
const BAND = "bg-[color-mix(in_oklab,var(--card),var(--foreground)_4%)]"
const FILLER = "bg-[color-mix(in_oklab,var(--card),var(--foreground)_3%)]"
const PIN_EDGE = "shadow-[4px_0_6px_-4px_rgba(15,23,42,0.25)]"
const RANK_CELL = "sticky left-0 z-10 w-11 min-w-11 max-w-11"
const NAME_CELL = "sticky left-11 z-10 w-[168px] min-w-[168px] max-w-[168px] sm:w-[240px] sm:min-w-[240px] sm:max-w-[240px]"

function totalParts(metric: BoardMetric, value: number | null | undefined): [string, string] {
  if (value === null || value === undefined || !Number.isFinite(value)) return ["—", ""]
  if (metric.format === "duration") return [formatValue(value, "duration"), "median"]
  if (metric.format === "rating") return [formatValue(value, "rating"), "average"]
  return [formatValue(value, metric.format), unitFor(metric, value)]
}

function NameCell({ tab, row }: { tab: BoardTab; row: RankedRow }) {
  const nameClass = "truncate text-sm font-medium text-foreground transition-colors group-hover:text-blue-600 group-data-[selected=true]:text-blue-600 dark:group-hover:text-blue-400 dark:group-data-[selected=true]:text-blue-400"
  const src = tab === "employees" ? resolveImageUrl(row.avatar) : undefined
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {tab === "locations" ? (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <MapPin className="h-4 w-4" />
        </span>
      ) : (
        <Avatar className="h-8 w-8 shrink-0 rounded-full">
          {src ? <AvatarImage src={src} alt="" className="object-cover" /> : null}
          <AvatarFallback className="rounded-full text-[11px] font-bold text-white" style={{ backgroundColor: avatarColor(row.name) }}>
            {initialsOf(row.name)}
          </AvatarFallback>
        </Avatar>
      )}
      <div className="min-w-0">
        <p className={nameClass} title={row.name} data-testid="leaderboard-row-name">{row.name}</p>
        {row.subtitle ? (
          <p className="truncate text-xs text-muted-foreground" title={row.subtitle} data-testid="leaderboard-row-subtitle">{row.subtitle}</p>
        ) : null}
      </div>
    </div>
  )
}

export function LeaderboardTable({
  tab,
  metrics,
  rows,
  unknown,
  totals,
  sortKey,
  sortDirection,
  onSort,
  canAddMetric,
  onAddMetric,
}: {
  tab: BoardTab
  metrics: BoardMetric[]
  rows: RankedRow[]
  unknown: RankedRow | null
  totals: Record<string, number | null>
  sortKey: string
  sortDirection: SortDirection
  onSort: (key: string) => void
  canAddMetric: boolean
  onAddMetric: () => void
}) {
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const shown = unknown ? [...rows, unknown] : rows

  return (
    <div className="max-w-full overflow-x-auto rounded-lg border border-border bg-card" data-testid="leaderboard-table-wrap">
      <table className="w-full border-separate border-spacing-0 text-sm" data-testid="leaderboard-table">
        <caption className="sr-only">{tab === "locations" ? "Locations ranked by the selected metric" : "Employees ranked by the selected metric"}</caption>
        <thead>
          <tr>
            <th scope="col" className={cn(RANK_CELL, "z-20 border-b border-border bg-card px-3 py-3 text-left align-top text-xs font-semibold text-foreground")}>
              <div className="flex min-h-11 items-center">Rank</div>
            </th>
            <th scope="col" className={cn(NAME_CELL, PIN_EDGE, "z-20 border-b border-border bg-card px-3 py-3 text-left align-top text-xs font-semibold text-foreground")}>
              <div className="flex min-h-11 items-center">{tab === "locations" ? "Location" : "Name"}</div>
              <div className="text-right text-[11px] font-normal text-muted-foreground">Totals:</div>
            </th>
            {metrics.map((metric) => {
              const active = metric.key === sortKey
              const [value, unit] = totalParts(metric, totals[metric.key])
              return (
                <th
                  key={metric.key}
                  scope="col"
                  aria-sort={active ? (sortDirection === "desc" ? "descending" : "ascending") : "none"}
                  className={cn("min-w-[132px] border-b border-border px-3 py-3 text-left align-top", active && ACTIVE_COLUMN)}
                  data-testid={`leaderboard-col-${metric.key}`}
                  data-active={active ? "true" : "false"}
                >
                  <button
                    type="button"
                    onClick={() => onSort(metric.key)}
                    title={metric.hint || `Sort by ${metric.label}`}
                    className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded text-left text-xs font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    data-testid={`leaderboard-sort-${metric.key}`}
                  >
                    {metric.label}
                    {active ? (
                      sortDirection === "desc" ? <ArrowDown className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" /> : <ArrowUp className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                    ) : (
                      <ChevronsUpDown className="h-3.5 w-3.5 text-muted-foreground" />
                    )}
                  </button>
                  <div className="whitespace-nowrap text-[11px] text-muted-foreground" title={totalLabel(metric, totals[metric.key])} data-testid={`leaderboard-total-${metric.key}`}>
                    <span className="font-bold text-foreground">{value}</span>
                    {unit ? ` ${unit}` : ""}
                  </div>
                </th>
              )
            })}
            <th
              scope="col"
              aria-hidden={canAddMetric ? undefined : true}
              className={cn("w-full min-w-[136px] border-b border-border px-3 py-3 text-left align-top", FILLER)}
            >
              {canAddMetric ? (
                <button
                  type="button"
                  onClick={onAddMetric}
                  className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded px-1 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  data-testid="leaderboard-add-metric"
                >
                  <Plus className="h-4 w-4" />
                  Add Metric
                </button>
              ) : null}
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map((row, index) => {
            const selected = selectedId === row.id
            return (
              <tr
                key={row.id}
                data-selected={selected ? "true" : "false"}
                onClick={() => setSelectedId(selected ? null : row.id)}
                className={cn("group cursor-pointer", index % 2 ? BAND : "bg-card")}
                data-testid="leaderboard-row"
                data-row-id={row.id}
              >
                <td
                  className={cn(
                    RANK_CELL,
                    "border-b border-border/60 bg-inherit px-3 py-3 font-medium tabular-nums text-foreground shadow-[inset_3px_0_0_transparent] transition-shadow group-hover:shadow-[inset_3px_0_0_#2563eb] group-data-[selected=true]:shadow-[inset_3px_0_0_#2563eb]",
                  )}
                  data-testid="leaderboard-rank"
                >
                  {row.rank ?? "—"}
                </td>
                <td className={cn(NAME_CELL, PIN_EDGE, "border-b border-border/60 bg-inherit px-3 py-2.5")}>
                  <NameCell tab={tab} row={row} />
                </td>
                {metrics.map((metric) => (
                  <td
                    key={metric.key}
                    className={cn("border-b border-border/60 px-3 py-3 font-semibold tabular-nums text-foreground", metric.key === sortKey && ACTIVE_COLUMN)}
                    data-testid={`leaderboard-cell-${metric.key}`}
                  >
                    {formatValue(row.values[metric.key], metric.format)}
                  </td>
                ))}
                <td className={cn("border-b border-border/60", FILLER)} />
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
