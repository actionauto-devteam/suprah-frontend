"use client"

/**
 * What happened after Stripe's payment page (2026-11-27): still processing,
 * paid, or not paid, with one button back to the page the person came from.
 * Used for dealership plans, bills from Suprah and customers' invoices. The
 * status always comes from Suprah's server asking Stripe, never from the link.
 */
import * as React from "react"
import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

export type PaymentResultState = "processing" | "succeeded" | "not_paid" | "still_processing"

export function PaymentResultDialog({
  state,
  title,
  message,
  backLabel,
  onBack,
}: {
  /** Null hides the dialog. */
  state: PaymentResultState | null
  title?: string
  message: string
  backLabel: string
  onBack: () => void
}) {
  const processing = state === "processing"
  const Icon = state === "succeeded" ? CheckCircle2 : state === "not_paid" ? XCircle : state === "still_processing" ? Clock : Loader2
  const heading =
    title ??
    (state === "succeeded"
      ? "Payment successful"
      : state === "not_paid"
        ? "Not paid"
        : state === "still_processing"
          ? "Still processing"
          : "Checking your payment")

  return (
    <Dialog
      open={state !== null}
      onOpenChange={(open) => {
        // While it's being checked the dialog stays; after that, closing it is the same as the button.
        if (!open && !processing) onBack()
      }}
    >
      <DialogContent showCloseButton={!processing} className="max-w-[calc(100%-2rem)] sm:max-w-md">
        <DialogHeader className="items-center text-center sm:items-center sm:text-center pr-0">
          <div
            className={cn(
              "flex size-14 items-center justify-center rounded-full",
              state === "succeeded" && "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
              state === "not_paid" && "bg-red-500/10 text-red-600 dark:text-red-400",
              (state === "processing" || state === "still_processing") && "bg-amber-500/10 text-amber-600 dark:text-amber-400",
            )}
            aria-hidden="true"
          >
            <Icon className={cn("size-7", processing && "animate-spin")} />
          </div>
          <DialogTitle className="text-lg leading-tight wrap-break-word">{heading}</DialogTitle>
          <DialogDescription className="text-sm leading-relaxed wrap-break-word" aria-live="polite">
            {message}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="sm:justify-center">
          <Button className="min-h-11 w-full sm:w-auto" onClick={onBack} disabled={processing} autoFocus>
            {processing ? "Please wait" : backLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
