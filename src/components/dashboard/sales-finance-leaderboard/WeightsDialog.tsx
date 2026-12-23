"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Switch } from "@/components/ui/switch"
import {
  DEFAULT_WEIGHTS,
  FINANCE_WEIGHT_FIELDS,
  SALES_WEIGHT_FIELDS,
  cloneWeights,
  financeFormulaPreview,
  isValidUnworkedLeadPenalty,
  parseWeight,
  salesFormulaPreview,
  type ScoringWeights,
} from "@/lib/sales-finance-leaderboard"

export function WeightsEditor({
  open,
  weights,
  onSave,
  onSaved,
}: {
  open: boolean
  weights: ScoringWeights
  onSave: (weights: ScoringWeights) => Promise<void>
  onSaved?: () => void
}) {
  const [draft, setDraft] = React.useState(() => cloneWeights(weights))
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState("")

  React.useEffect(() => {
    if (open) {
      setDraft(cloneWeights(weights))
      setError("")
    }
  }, [open, weights])

  const save = async () => {
    if (!isValidUnworkedLeadPenalty(draft.sales.unworkedLeadPenalty)) {
      setError("Unworked lead penalty must be 0 or between -15 and -25.")
      return
    }
    setSaving(true)
    setError("")
    try {
      await onSave(draft)
      onSaved?.()
    } catch {
      setError("Couldn't save scoring weights. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-border/50 bg-muted/20 px-3 py-2.5">
          <div>
            <p className="text-sm font-bold">Deal Desk Penalties: PAUSED</p>
            <p className="text-xs text-muted-foreground">Keep front-end discount, We Owe, and close-rate penalties paused.</p>
          </div>
          <Switch
            checked={draft.dealDeskPenaltiesPaused}
            onCheckedChange={(checked) => setDraft((current) => ({ ...current, dealDeskPenaltiesPaused: checked }))}
            aria-label="Pause Deal Desk penalties"
          />
        </div>

        <section className="space-y-2">
          <h3 className="text-xs font-black uppercase tracking-[0.14em]">Sales & Online</h3>
          <p className="text-xs text-muted-foreground">{salesFormulaPreview(draft.sales)}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {SALES_WEIGHT_FIELDS.map((field) => (
              <label key={field.key} className="rounded-xl border border-border/40 p-2.5">
                <span className="text-xs font-bold">{field.label}</span>
                <input
                  type="number"
                  step="0.5"
                  value={draft.sales[field.key]}
                  onChange={(event) => setDraft((current) => ({
                    ...current,
                    sales: { ...current.sales, [field.key]: parseWeight(event.target.value, current.sales[field.key]) },
                  }))}
                  className="mt-1 h-9 w-full rounded-md border border-border bg-background px-2 text-sm tabular-nums"
                />
                <span className="mt-1 block text-[11px] text-muted-foreground">{field.hint}</span>
              </label>
            ))}
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-black uppercase tracking-[0.14em]">F&I</h3>
          <p className="text-xs text-muted-foreground">{financeFormulaPreview(draft.finance)}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {FINANCE_WEIGHT_FIELDS.map((field) => (
              <label key={field.key} className="rounded-xl border border-border/40 p-2.5">
                <span className="text-xs font-bold">{field.label}</span>
                <input
                  type="number"
                  step="0.5"
                  value={draft.finance[field.key]}
                  onChange={(event) => setDraft((current) => ({
                    ...current,
                    finance: { ...current.finance, [field.key]: parseWeight(event.target.value, current.finance[field.key]) },
                  }))}
                  className="mt-1 h-9 w-full rounded-md border border-border bg-background px-2 text-sm tabular-nums"
                />
                <span className="mt-1 block text-[11px] text-muted-foreground">{field.hint}</span>
              </label>
            ))}
          </div>
        </section>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setDraft(cloneWeights(DEFAULT_WEIGHTS))}>
            Reset to defaults
          </Button>
          <Button type="button" onClick={() => void save()} disabled={saving}>
            {saving ? "Saving…" : "Save weights"}
          </Button>
        </DialogFooter>
    </div>
  )
}

export function WeightsDialog({
  open,
  onOpenChange,
  weights,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  weights: ScoringWeights
  onSave: (weights: ScoringWeights) => Promise<void>
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Scoring weights</DialogTitle>
          <DialogDescription>
            Edit the official Sales & Online and F&I point values. Existing timezone and column settings stay unchanged.
          </DialogDescription>
        </DialogHeader>
        <WeightsEditor open={open} weights={weights} onSave={onSave} onSaved={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}
