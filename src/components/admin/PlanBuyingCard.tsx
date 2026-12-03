"use client"

/**
 * Admin, SuprahPay: online plan buying (2026-11-28). Off until a super admin
 * turns it on; then dealership owners and admins can buy, upgrade or
 * downgrade their plan by card on the Subscription page. Turning it off never
 * touches a plan already paid by card. Super admins only (the server checks).
 */
import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { CreditCard, Loader2 } from "lucide-react"
import { apiClient } from "@/lib/api-client"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { useAlert } from "@/components/AlertDialog"

const errorText = (e: unknown, fallback: string) => {
  const message = (e as { response?: { data?: { message?: unknown } } })?.response?.data?.message
  return typeof message === "string" && message ? message : fallback
}

export function PlanBuyingCard() {
  const queryClient = useQueryClient()
  const { confirm, AlertComponent } = useAlert()
  const buying = useQuery({
    queryKey: ["admin-plan-buying"],
    queryFn: async () => (await apiClient.get("/api/admin/plan-buying")).data?.data as { open: boolean },
  })
  const open = buying.data?.open === true
  const [saving, setSaving] = React.useState(false)

  const save = async (next: boolean) => {
    setSaving(true)
    try {
      await apiClient.put("/api/admin/plan-buying", { open: next })
      toast.success(next ? "Online plan buying is on" : "Online plan buying is off", {
        description: next
          ? "Dealership owners and admins can now buy or change their plan by card."
          : "No one can buy or change a plan by card. Plans already paid by card keep working.",
      })
      queryClient.setQueryData(["admin-plan-buying"], { open: next })
    } catch (e) {
      toast.error("Online plan buying wasn't changed", { description: errorText(e, "Please try again.") })
    } finally {
      setSaving(false)
      void queryClient.invalidateQueries({ queryKey: ["admin-plan-buying"] })
    }
  }

  const change = async (next: boolean) => {
    await confirm(
      next ? "Turn on online plan buying?" : "Turn off online plan buying?",
      next
        ? "Dealership owners and admins will be able to buy, upgrade or downgrade their plan by card on the Subscription page, and Stripe will charge their card every month. Turn this on only after Stripe payments have been tested."
        : "No one will be able to buy a plan, or upgrade or downgrade one, by card. Dealerships already paying by card keep their plan and Stripe keeps renewing it; they can still cancel it or update their card.",
      () => save(next),
      next ? "Turn on" : "Turn off",
      next ? "Keep off" : "Keep on",
    )
  }

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <CreditCard className="h-4 w-4 text-primary" aria-hidden="true" /> Online plan buying
          </h2>
          <p className="text-sm text-muted-foreground">
            Whether dealership owners and admins can buy, upgrade or downgrade their plan by card on the Subscription page.
            Off until you turn it on; while it&apos;s off, set each dealership&apos;s plan in Admin, Organizations.
          </p>
        </div>
        {buying.isLoading ? (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading online plan buying" />
        ) : buying.isError ? null : (
          <div className="flex items-center gap-2">
            <Badge variant={open ? "default" : "secondary"}>{open ? "On" : "Off"}</Badge>
            <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
              <Switch
                checked={open}
                disabled={saving}
                onCheckedChange={(checked) => void change(checked)}
                aria-label="Online plan buying"
              />
            </label>
          </div>
        )}
      </div>
      {buying.isError && (
        <p role="alert" className="text-sm text-destructive">
          Online plan buying couldn&apos;t be loaded. Refresh to try again.
        </p>
      )}
      <AlertComponent />
    </Card>
  )
}
