"use client"

/**
 * Admin, SuprahPay: invoice texts (2026-12-10). Off until a super admin turns
 * it on, once the texting registration with the phone carriers covers billing
 * texts; then invoices staff send also go to the customer's phone with the
 * link to pay. While it's off, invoices go by email only. Super admins only
 * (the server checks).
 */
import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { MessageSquare, Loader2 } from "lucide-react"
import { apiClient } from "@/lib/api-client"
import { toast } from "@/lib/readable-toast"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { useAlert } from "@/components/AlertDialog"

const QUERY_KEY = ["admin-invoice-texts"]

const errorText = (e: unknown, fallback: string) => {
  const message = (e as { response?: { data?: { message?: unknown } } })?.response?.data?.message
  return typeof message === "string" && message ? message : fallback
}

export function InvoiceTextsCard() {
  const queryClient = useQueryClient()
  const { confirm, AlertComponent } = useAlert()
  const texts = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => (await apiClient.get("/api/admin/suprahpay/invoice-texts")).data?.data as { on: boolean },
  })
  const on = texts.data?.on === true
  const [saving, setSaving] = React.useState(false)

  const save = async (next: boolean) => {
    setSaving(true)
    try {
      await apiClient.put("/api/admin/suprahpay/invoice-texts", { on: next })
      toast.success(next ? "Invoice texts are on" : "Invoice texts are off", {
        description: next
          ? "Invoices staff send now also go to the customer's phone, when the invoice has a phone number."
          : "Invoices now go to customers by email only.",
      })
      queryClient.setQueryData(QUERY_KEY, { on: next })
      // Staff screens open in this browser say whether invoices are texted.
      void queryClient.invalidateQueries({ queryKey: ["suprahpay"] })
    } catch (e) {
      toast.error("Invoice texts weren't changed", { description: errorText(e, "Please try again.") })
    } finally {
      setSaving(false)
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY })
    }
  }

  const change = async (next: boolean) => {
    await confirm(
      next ? "Turn on invoice texts?" : "Turn off invoice texts?",
      next
        ? "When staff send an invoice that has a phone number, the customer will also get a text from the dealership's texting number with the link to pay. Turn this on only after the texting registration with the phone carriers covers billing texts."
        : "Invoices will go to customers by email only. Links already sent keep working.",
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
            <MessageSquare className="h-4 w-4 text-primary" aria-hidden="true" /> Invoice texts
          </h2>
          <p className="text-sm text-muted-foreground">
            Whether invoices staff send also go to the customer&apos;s phone by text, with the link to pay. Off until you turn it
            on; while it&apos;s off, invoices go by email only. Turn it on once the texting registration covers billing texts.
          </p>
        </div>
        {texts.isLoading && (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading invoice texts" />
        )}
        {texts.isSuccess && (
          <div className="flex items-center gap-2">
            <Badge variant={on ? "default" : "secondary"}>{on ? "On" : "Off"}</Badge>
            <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
              <Switch
                checked={on}
                disabled={saving}
                onCheckedChange={(checked) => void change(checked)}
                aria-label="Invoice texts"
              />
            </label>
          </div>
        )}
      </div>
      {texts.isError && (
        <p role="alert" className="text-sm text-destructive">
          Invoice texts couldn&apos;t be loaded. Refresh to try again.
        </p>
      )}
      <AlertComponent />
    </Card>
  )
}
