"use client"

/**
 * Inventory (staff only), Phase 2b (2026-11-28): when the dealership's plan
 * shows customers fewer cars than it has ready for sale, a notice says so and
 * each waiting car gets a "Waiting" tag. The 50 listed longest show; the rest
 * wait and show in that order as listed cars sell or are removed. Nothing
 * shows while the plan loads or if it can't be loaded.
 */
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { EyeOff } from "lucide-react"
import { apiClient } from "@/lib/api-client"
import { cn } from "@/lib/utils"
import type { PlanListings } from "@/lib/plan-features"
import { useIsNativeApp } from "@/components/mobile/useIsNativeApp"

export function usePlanListings(enabled: boolean) {
  return useQuery({
    queryKey: ["plan-listings"],
    queryFn: async () => ((await apiClient.get("/api/payments/plan/listings")).data?.data?.capped ?? null) as PlanListings | null,
    enabled,
    staleTime: 60_000,
    retry: false,
  })
}

const cars = (n: number) => `${n} ${n === 1 ? "car" : "cars"}`

export function PlanListingNotice({ capped }: { capped: PlanListings }) {
  const nativeApp = useIsNativeApp()
  const waiting = Math.max(0, capped.ready - capped.limit)
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 sm:p-4 text-amber-900 dark:text-amber-200"
    >
      <EyeOff className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-bold wrap-break-word">
          Customers see {capped.limit} of your {cars(capped.ready)} ready for sale
        </p>
        <p className="text-sm wrap-break-word">
          Your plan shows {cars(capped.limit)} in Shop: {capped.limit === 1 ? "the one" : `the ${capped.limit}`} listed longest. The other {waiting}{" "}
          {waiting === 1 ? "waits" : "wait"} and {waiting === 1 ? "shows" : "show"} in that order as listed cars sell or are
          removed. Cars marked Waiting below aren&apos;t shown yet.{" "}
          {nativeApp ? null : (
          <Link href="/subscription" className="font-semibold underline underline-offset-2">
            See plans
          </Link>
          )}
        </p>
      </div>
    </div>
  )
}

/** Under a car customers can't see yet. */
export function PlanWaitingTag({ className }: { className?: string }) {
  const nativeApp = useIsNativeApp()
  const tag = (
    <>
      <EyeOff className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words [overflow-wrap:anywhere]">Waiting: not shown to customers yet (plan limit)</span>
    </>
  )
  if (nativeApp) {
    return (
      <div
        className={cn(
          "flex w-full min-w-0 items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium",
          "border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200",
          className,
        )}
      >
        {tag}
      </div>
    )
  }
  return (
    <Link
      href="/subscription"
      className={cn(
        "flex w-full min-w-0 items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        "border-amber-500/30 bg-amber-500/10 text-amber-900 hover:bg-amber-500/15 dark:text-amber-200",
        className,
      )}
      title="Your plan shows a limited number of cars in Shop. This car shows when a spot opens, or when you upgrade."
    >
      <EyeOff className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words [overflow-wrap:anywhere]">Waiting: not shown to customers yet (plan limit)</span>
    </Link>
  )
}
