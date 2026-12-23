import { cn } from "@/lib/utils"
import { trackingLabel, type TrackingStatus } from "@/lib/sales-finance-leaderboard"

const TONE: Record<TrackingStatus, string> = {
  live: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  manual: "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  paused: "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  unavailable: "border-border/60 bg-muted/50 text-muted-foreground",
  pending: "border-border/60 bg-muted/50 text-muted-foreground",
}

export function StatusChip({ status }: { status: TrackingStatus }) {
  return (
    <span className={cn("inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide", TONE[status])}>
      {trackingLabel(status)}
    </span>
  )
}
