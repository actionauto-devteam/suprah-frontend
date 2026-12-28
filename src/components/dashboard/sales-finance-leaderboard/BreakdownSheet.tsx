"use client"

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import {
  breakdownStatus,
  financeDealsPvrCaption,
  financeGrossLabel,
  formatLaneVolume,
  formatPoints,
  formatScore,
  secondaryMetricLabel,
  type LeaderboardLane,
  type LeaderboardRepRow,
} from "@/lib/sales-finance-leaderboard"
import { StatusChip } from "./StatusChip"

export function BreakdownSheet({
  row,
  lane,
  open,
  onOpenChange,
}: {
  row: LeaderboardRepRow | null
  lane: LeaderboardLane
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{row?.name || "Point breakdown"}</SheetTitle>
          <SheetDescription>
            Exact earned bonuses, deductions, and paused items for this period.
          </SheetDescription>
        </SheetHeader>
        {row ? (
          <div className="space-y-4 px-4 pb-6">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-border/40 bg-muted/30 p-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{lane === "finance" ? "Deals & PVR" : "Sales rank"}</p>
                <p className="text-lg font-black tabular-nums">{row.salesRank ?? "—"}</p>
              </div>
              <div className="rounded-xl border border-border/40 bg-muted/30 p-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Pts rank</p>
                <p className="text-lg font-black tabular-nums">{row.performanceRank ?? "—"}</p>
              </div>
              <div className="rounded-xl border border-border/40 bg-muted/30 p-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Score</p>
                <p className="text-lg font-black tabular-nums">{formatScore(row.score)}</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              {lane === "finance"
                ? `${financeGrossLabel(row)} · ${financeDealsPvrCaption(row)}`
                : `${formatLaneVolume(lane, row.units)}${secondaryMetricLabel(lane, row) ? ` · ${secondaryMetricLabel(lane, row)}` : ""}`}
            </p>
            <div className="overflow-hidden rounded-2xl border border-border/50">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-left text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Metric</th>
                    <th className="px-3 py-2 text-right">Count</th>
                    <th className="px-3 py-2 text-right">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {row.breakdown.map((item, index) => (
                    <tr key={`${item.key}-${index}`} className="border-t border-border/40">
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium">{item.label}</span>
                          <StatusChip status={breakdownStatus(item)} />
                        </div>
                        {item.detail ? <p className="mt-0.5 text-xs text-muted-foreground">{item.detail}</p> : null}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{item.count}</td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums">{formatPoints(item.points)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
