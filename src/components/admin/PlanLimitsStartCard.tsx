"use client"

/**
 * Admin, SuprahPay: the day plan limits start (Phase 2a, 2026-11-27). Until a
 * day is set, nothing is locked. Setting it tells every dealership's owner
 * and admins; clearing it switches limits off again. Super admins only (the
 * server checks).
 */
import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { CalendarClock, Loader2 } from "lucide-react"
import { apiClient } from "@/lib/api-client"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAlert } from "@/components/AlertDialog"

const errorText = (e: unknown, fallback: string) => {
  const message = (e as { response?: { data?: { message?: unknown } } })?.response?.data?.message
  return typeof message === "string" && message ? message : fallback
}

/** "2027-01-15" for a moment, in Utah time. */
function utahDay(iso: string | null | undefined): string {
  if (!iso) return ""
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(d)
  return parts
}

function longDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Denver" })
}

export function PlanLimitsStartCard() {
  const queryClient = useQueryClient()
  const { confirm, AlertComponent } = useAlert()
  const limits = useQuery({
    queryKey: ["admin-plan-limits"],
    queryFn: async () => (await apiClient.get("/api/admin/plan-limits")).data?.data as { startsAt: string | null },
  })
  const startsAt = limits.data?.startsAt ?? null
  const [day, setDay] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState(false)
  React.useEffect(() => setDay(utahDay(startsAt)), [startsAt])

  const save = async (next: string | null) => {
    setSaving(true)
    setError(null)
    try {
      await apiClient.put("/api/admin/plan-limits", { day: next })
      toast.success(next ? "Plan limits start date saved" : "Plan limits switched off", {
        description: next ? "Every dealership's owner and admins are being told." : "Nothing is locked; dealerships are being told.",
      })
      void queryClient.invalidateQueries({ queryKey: ["admin-plan-limits"] })
      void queryClient.invalidateQueries({ queryKey: ["plan-access"] })
    } catch (e) {
      setError(errorText(e, "The date wasn't saved. Please try again."))
    } finally {
      setSaving(false)
    }
  }

  const submit = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      setError("Choose the day plan limits start.")
      return
    }
    await confirm(
      `Start plan limits on ${longDay(`${day}T12:00:00Z`)}?`,
      "From that day, features a dealership's plan doesn't include are locked, and staff or locations beyond its plan can't be added (everyone already there keeps working). Every dealership's owner and admins are told now. Set each dealership's plan in Admin, Organizations first.",
      () => save(day),
      "Save the date",
      "Not now",
    )
  }

  const switchOff = async () => {
    await confirm(
      "Switch plan limits off?",
      "Nothing will be locked by plan, and every dealership's owner and admins are told. You can set a date again later.",
      () => save(null),
      "Switch off",
      "Keep the date",
    )
  }

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div>
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <CalendarClock className="h-4 w-4 text-primary" aria-hidden="true" /> Plan limits
        </h2>
        <p className="text-sm text-muted-foreground">
          The day each dealership&apos;s plan limits start: features its plan doesn&apos;t include are locked, and seats and locations are
          capped (no one already there loses access). Until a day is set, nothing is locked. Midnight Utah time.
        </p>
      </div>
      {limits.isError ? (
        <p role="alert" className="text-sm text-destructive">The plan limits date couldn&apos;t be loaded. Refresh to try again.</p>
      ) : limits.isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading plan limits" />
      ) : (
        <>
          <p className="text-sm font-medium [overflow-wrap:anywhere]">
            {startsAt
              ? new Date(startsAt).getTime() <= Date.now()
                ? `Plan limits are on (since ${longDay(startsAt)}).`
                : `Plan limits start on ${longDay(startsAt)}.`
              : "Plan limits are off."}
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="plan-limits-day">Start day</Label>
              <Input id="plan-limits-day" type="date" className="h-11 w-48" value={day} onChange={(e) => setDay(e.target.value)} />
            </div>
            <Button className="h-11" onClick={() => void submit()} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null} Save
            </Button>
            {startsAt && (
              <Button variant="outline" className="h-11" onClick={() => void switchOff()} disabled={saving}>
                Switch off
              </Button>
            )}
          </div>
          {error && <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">{error}</p>}
        </>
      )}
      <AlertComponent />
    </Card>
  )
}
