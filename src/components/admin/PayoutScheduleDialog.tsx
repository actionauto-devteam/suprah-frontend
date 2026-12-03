"use client"

/**
 * Admin → SuprahPay: a dealership's payout schedule (Phase 3, 2026-12-01).
 * Weekly or every two weeks on a weekday, or monthly on a date from the 1st to
 * the 28th. The server checks the choice again and tells the dealership.
 */
import * as React from "react"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { apiClient } from "@/lib/api-client"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  PAYOUT_FREQUENCIES,
  PAYOUT_WEEKDAYS,
  ordinalDay,
  payoutDayLabel,
  type PayoutFrequency,
  type PayoutScheduleView,
} from "@/lib/payout-schedule"

const MONTH_DAYS = Array.from({ length: 28 }, (_, i) => i + 1)

const errorText = (e: unknown, fallback: string) => {
  const message = (e as { response?: { data?: { message?: unknown } } })?.response?.data?.message
  return typeof message === "string" && message ? message : fallback
}

export function PayoutScheduleDialog({
  dealership,
  onClose,
  onSaved,
}: {
  /** The dealership being changed; null keeps the dialog closed. */
  dealership: { _id: string; name: string; schedule: PayoutScheduleView } | null
  onClose: () => void
  onSaved: () => void
}) {
  const [frequency, setFrequency] = React.useState<PayoutFrequency>("weekly")
  const [weekday, setWeekday] = React.useState(1)
  const [monthDay, setMonthDay] = React.useState(1)
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!dealership) return
    setFrequency(dealership.schedule.frequency)
    setWeekday(dealership.schedule.weekday)
    setMonthDay(dealership.schedule.monthDay)
    setError(null)
  }, [dealership])

  const save = async () => {
    if (!dealership) return
    setSaving(true)
    setError(null)
    try {
      const body = frequency === "monthly" ? { frequency, monthDay } : { frequency, weekday }
      const res = await apiClient.put(`/api/admin/suprahpay/payouts/${encodeURIComponent(dealership._id)}/schedule`, body)
      const saved = (res?.data?.data ?? null) as PayoutScheduleView | null
      const next = saved ? (saved.payoutDayToday ? saved.lastPayoutDay : saved.nextPayoutDay) : ""
      toast.success(`Payout schedule saved for ${dealership.name}`, {
        description: saved ? `${saved.label}. Next payout day: ${payoutDayLabel(next)}.` : undefined,
      })
      onSaved()
      onClose()
    } catch (e) {
      setError(errorText(e, "The schedule wasn't saved. Please try again."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={!!dealership} onOpenChange={(open) => { if (!open && !saving) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Payout schedule</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            When Suprah pays {dealership?.name ?? "this dealership"}. Payout days follow Utah time, and the dealership&apos;s admins are told about the change.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="payout-frequency">How often</Label>
            <Select value={frequency} onValueChange={(value) => setFrequency(value as PayoutFrequency)}>
              <SelectTrigger id="payout-frequency" className="h-11 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAYOUT_FREQUENCIES.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {frequency === "monthly" ? (
            <div className="space-y-1.5">
              <Label htmlFor="payout-month-day">Date each month</Label>
              <Select value={String(monthDay)} onValueChange={(value) => setMonthDay(Number(value))}>
                <SelectTrigger id="payout-month-day" className="h-11 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {MONTH_DAYS.map((day) => (
                    <SelectItem key={day} value={String(day)}>The {ordinalDay(day)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">From the 1st to the 28th, so every month has the date.</p>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="payout-weekday">Day of the week</Label>
              <Select value={String(weekday)} onValueChange={(value) => setWeekday(Number(value))}>
                <SelectTrigger id="payout-weekday" className="h-11 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYOUT_WEEKDAYS.map((day, index) => (
                    <SelectItem key={day} value={String(index + 1)}>{day}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {frequency === "biweekly" && (
                <p className="text-xs text-muted-foreground">
                  The first payout day is the next {PAYOUT_WEEKDAYS[weekday - 1]} (today, if today is one), then every two weeks.
                </p>
              )}
            </div>
          )}

          <p className="text-xs text-muted-foreground">
            Each payout covers card payments paid before its payout day. Send appears on that day and stays until the payout is sent.
          </p>
          {error && <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">{error}</p>}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" className="h-11" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button className="h-11 gap-1.5" onClick={save} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save schedule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
