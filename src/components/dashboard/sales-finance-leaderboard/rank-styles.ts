export const RANK_BADGE: Record<number, string> = {
  1: "border-amber-400/40 bg-amber-400/15 text-amber-700 dark:text-amber-300",
  2: "border-slate-400/40 bg-slate-400/15 text-slate-600 dark:text-slate-300",
  3: "border-orange-400/40 bg-orange-400/15 text-orange-700 dark:text-orange-300",
}

export function rankBadgeClass(rank: number | null | undefined): string {
  if (rank && RANK_BADGE[rank]) return RANK_BADGE[rank]
  return "border-border/50 bg-muted/40 text-muted-foreground"
}
