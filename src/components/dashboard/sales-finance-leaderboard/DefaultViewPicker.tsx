"use client"

import { PREFERRED_LANE_OPTIONS, type PreferredLane } from "@/lib/sales-finance-leaderboard"
import { cn } from "@/lib/utils"

export function DefaultViewPicker({
  value,
  saving,
  error,
  onChange,
}: {
  value: PreferredLane
  saving?: boolean
  error?: string
  onChange: (next: PreferredLane) => void
}) {
  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-bold">Default dashboard</p>
        <p className="mt-1 text-xs text-muted-foreground">You can still switch between departments anytime.</p>
      </div>
      <div className="grid gap-2">
        {PREFERRED_LANE_OPTIONS.map((option) => (
          <button
            key={option.key}
            type="button"
            disabled={saving}
            onClick={() => onChange(option.key)}
            className={cn(
              "flex h-11 items-center justify-between rounded-2xl border px-3 text-left text-sm font-semibold transition-colors",
              value === option.key
                ? "border-primary/40 bg-primary/10 text-foreground"
                : "border-border/50 bg-background/40 text-muted-foreground hover:border-primary/30 hover:text-foreground",
            )}
          >
            {option.label}
            {value === option.key ? <span className="text-[10px] font-black uppercase tracking-wide text-primary">Selected</span> : null}
          </button>
        ))}
      </div>
      {saving ? <p className="text-xs font-semibold text-muted-foreground">Saving your default…</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  )
}
