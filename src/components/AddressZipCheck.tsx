"use client"

/**
 * The address forms' ZIP check (2026-12-01): under the ZIP field of Create/Edit
 * Load, the quote route window and the shipping quote form. A short pause
 * after typing, it asks the server what the street address and ZIP really
 * are. It fills in the right ZIP when the ZIP is still the state's filled-in
 * one (or empty), offers it when a typed ZIP doesn't fit, or warns when the
 * ZIP belongs to another city. It never blocks saving.
 */
import * as React from "react"
import { CircleCheck, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
  addressCheckKey,
  fetchAddressCheck,
  readyToCheck,
  zipAdvice,
  type AddressCheckInput,
  type AddressCheckResult,
} from "@/lib/address-check"

const PAUSE_MS = 800

export function AddressZipCheck({
  address,
  city,
  state,
  zip,
  onUseZip,
  className,
}: AddressCheckInput & {
  /** Puts this ZIP in the form's ZIP field. */
  onUseZip: (zip: string) => void
  className?: string
}) {
  const input = React.useMemo(() => ({ address, city, state, zip }), [address, city, state, zip])
  const key = addressCheckKey(input)
  const [check, setCheck] = React.useState<{ key: string; result: AddressCheckResult | null } | null>(null)
  const [filled, setFilled] = React.useState<{ street: string; message: string } | null>(null)
  const onUseZipRef = React.useRef(onUseZip)
  React.useEffect(() => {
    onUseZipRef.current = onUseZip
  }, [onUseZip])

  React.useEffect(() => {
    if (!readyToCheck(input)) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void fetchAddressCheck(input, controller.signal).then((result) => {
        if (!controller.signal.aborted) setCheck({ key, result })
      })
    }, PAUSE_MS)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [input, key])

  const advice = check && check.key === key ? zipAdvice(input, check.result) : null
  const streetKey = [address, city, state].map((v) => String(v ?? "").trim().toLowerCase()).join("|")

  // The ZIP is still the state's filled-in one: put in the street address's real ZIP.
  const fillZip = advice?.kind === "fill" ? advice.zip : null
  const fillMessage = advice?.kind === "fill" ? advice.message : ""
  React.useEffect(() => {
    if (!fillZip) return
    setFilled({ street: streetKey, message: fillMessage })
    onUseZipRef.current(fillZip)
  }, [fillZip, fillMessage, streetKey])

  const filledNote = filled && filled.street === streetKey && !advice ? filled.message : null
  if (!advice && !filledNote) return null

  if (filledNote) {
    return (
      <p role="status" className={cn("flex items-start gap-1.5 text-xs text-muted-foreground", className)}>
        <CircleCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
        <span className="min-w-0 break-words">{filledNote}</span>
      </p>
    )
  }
  if (!advice || advice.kind === "fill") return null

  return (
    <div role="status" className={cn("flex flex-wrap items-start gap-x-2 gap-y-1.5 text-xs text-amber-700 dark:text-amber-400", className)}>
      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 basis-48 break-words">{advice.message}</span>
      {advice.kind === "mismatch" && (
        <Button type="button" variant="outline" size="sm" className="h-11 shrink-0 text-xs" onClick={() => onUseZip(advice.zip)}>
          Use {advice.zip}
        </Button>
      )}
    </div>
  )
}
