"use client"

/**
 * "Not on your plan" (Phase 2a, 2026-11-27): shown instead of a staff page
 * the dealership's plan doesn't include. PlanGuard shows it only once plan
 * limits are on; while the plan is loading, or if it can't be loaded, the
 * page shows as usual (the server still checks every request).
 */
import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useIsNativeApp } from "@/components/mobile/useIsNativeApp"
import { useQuery } from "@tanstack/react-query"
import { Lock } from "lucide-react"
import { apiClient } from "@/lib/api-client"
import { Button } from "@/components/ui/button"
import {
  PLAN_FEATURE_LABELS,
  PLAN_FEATURE_MIN_PLAN,
  isLockablePage,
  lockedFeatureForPath,
  type PlanAccess,
  type PlanFeature,
} from "@/lib/plan-features"

export function PlanLockedScreen({ feature }: { feature: PlanFeature }) {
  const nativeApp = useIsNativeApp()
  return (
    <div className="flex min-h-full items-center justify-center bg-background px-4 py-16">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden="true">
          <Lock className="size-6" />
        </div>
        <div className="space-y-2">
          <h1 className="text-lg font-bold tracking-tight">Not on your plan</h1>
          <p className="text-sm leading-relaxed text-muted-foreground break-words">
            Your dealership&apos;s plan doesn&apos;t include {PLAN_FEATURE_LABELS[feature]}. It starts with {PLAN_FEATURE_MIN_PLAN[feature]}.
            {nativeApp
              ? " Contact your dealership administrator."
              : " Your dealership owner or an admin can change the plan on the Subscription page."}
          </p>
        </div>
        {nativeApp ? null : (
        <Button asChild className="min-h-11 w-full sm:w-auto">
          <Link href="/subscription">See plans</Link>
        </Button>
        )}
      </div>
    </div>
  )
}

/**
 * The same message inside a page (2026-11-30), for one tab or part a plan
 * doesn't include while the rest of the page stays open.
 */
export function PlanLockedPanel({ feature, note }: { feature: PlanFeature; note?: string }) {
  const nativeApp = useIsNativeApp()
  return (
    <div role="status" className="space-y-3 rounded-2xl border border-border bg-card p-5 text-center sm:p-6">
      <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden="true">
        <Lock className="size-5" />
      </div>
      <div className="space-y-2">
        <h2 className="text-base font-bold tracking-tight">Not on your plan</h2>
        <p className="text-sm leading-relaxed text-muted-foreground break-words">
          Your dealership&apos;s plan doesn&apos;t include {PLAN_FEATURE_LABELS[feature]}. It starts with {PLAN_FEATURE_MIN_PLAN[feature]}.
          {nativeApp
            ? " Contact your dealership administrator."
            : " Your dealership owner or an admin can change the plan on the Subscription page."}
        </p>
        {note ? <p className="text-sm text-muted-foreground break-words">{note}</p> : null}
      </div>
      {nativeApp ? null : (
      <Button asChild className="min-h-11 w-full sm:w-auto">
        <Link href="/subscription">See plans</Link>
      </Button>
      )}
    </div>
  )
}

/** Which features the dealership's plan locks (asked only on pages a plan can lock). */
export function usePlanAccess(enabled = true) {
  return useQuery({
    queryKey: ["plan-access"],
    queryFn: async () => (await apiClient.get("/api/payments/plan/access")).data?.data as PlanAccess,
    enabled,
    staleTime: 5 * 60_000,
    retry: 1,
  })
}

/** Shows "Not on your plan" instead of a page the plan doesn't include. */
export function PlanGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const lockable = isLockablePage(pathname)
  const access = usePlanAccess(lockable)
  const feature = lockable ? lockedFeatureForPath(pathname, access.data) : null
  if (feature) return <PlanLockedScreen feature={feature} />
  return <>{children}</>
}
