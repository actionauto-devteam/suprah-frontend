"use client"

import * as React from "react"
import Link from "next/link"
import { CreditCard, Gift, MapPin, Sparkles, TrendingUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { MembershipCardModal } from "@/components/customer/MembershipCardModal"
import { PerkNotHonoredForm } from "@/components/customer/PerkNotHonoredForm"
import { useMyPointHistory } from "@/hooks/api/useMembership"
import { useUser } from "@/providers/AuthProvider"
import { useOrg } from "@/hooks/useOrg"
import { activePerks, configuredOffer, memberPricingPercent } from "@/lib/customer-launch"
import type { MembershipStatus } from "@/types/membership"

const LAUNCH_CARD =
  "rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-950"

export function LaunchMembershipView({ membership }: { membership: MembershipStatus }) {
  const { user } = useUser()
  const { organization } = useOrg()
  const [cardOpen, setCardOpen] = React.useState(false)
  const [historyPage, setHistoryPage] = React.useState(1)
  const { data: history, isLoading: loadingHistory } = useMyPointHistory(historyPage)

  const launch = membership.launch
  const perks = activePerks(launch?.perks)
  const offer = configuredOffer(launch?.counterOfferText, launch?.counterOfferTerms)
  const pricing = memberPricingPercent(launch)
  const dealerName = organization?.name || "Your Dealership"
  const firstName = user?.firstName || user?.fullName?.split(" ")[0] || "Member"
  const tier = membership.currentTier
  const nextTier = membership.nextTier
  const lifetime = membership.points.lifetimePoints ?? 0

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.22em] text-primary/80">
            {dealerName} membership
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight">Your membership</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {firstName}, here&apos;s where you stand and the perks that come with it.
          </p>
        </div>
        <Button onClick={() => setCardOpen(true)} variant="outline" className="gap-2 rounded-xl border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
          <CreditCard className="h-4 w-4" />
          Member card
        </Button>
      </div>

      <div className="relative overflow-hidden rounded-3xl border border-primary/20 bg-linear-to-br from-white via-primary/5 to-primary/15 p-5 shadow-xl dark:border-zinc-800 dark:bg-none dark:bg-zinc-950 dark:shadow-2xl">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Your status</p>
        <p className="mt-1 text-3xl font-black">{tier?.name ?? "Member"}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          {lifetime.toLocaleString()} lifetime points
          {nextTier ? ` · ${membership.pointsToNextTier?.toLocaleString()} to ${nextTier.name}` : " · You&apos;re at the top"}
        </p>
        {pricing > 0 && (
          <p className="mt-3 rounded-xl bg-primary/10 px-3 py-2 text-sm font-semibold text-primary">
            Members save {pricing}% on eligible vehicles and parts.
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className={`${LAUNCH_CARD} p-4`}>
          <Sparkles className="h-4 w-4 text-primary" />
          <p className="mt-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">Points</p>
          <p className="mt-1 text-xl font-black">{lifetime.toLocaleString()}</p>
        </div>
        <div className={`${LAUNCH_CARD} p-4`}>
          <TrendingUp className="h-4 w-4 text-primary" />
          <p className="mt-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">Next level</p>
          <p className="mt-1 text-xl font-black">{nextTier?.name ?? "Top level"}</p>
        </div>
      </div>

      {offer && (
        <div className={`${LAUNCH_CARD} p-4`}>
          <p className="text-sm font-semibold">Today&apos;s offer</p>
          {offer.text && <p className="mt-2 text-sm">{offer.text}</p>}
          {offer.terms && <p className="mt-2 text-xs leading-5 text-muted-foreground">{offer.terms}</p>}
        </div>
      )}

      {perks.length > 0 && (
        <div className={`${LAUNCH_CARD} p-4`}>
          <div className="flex items-center gap-2">
            <Gift className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-black uppercase tracking-wide">Partner perks</h2>
          </div>
          <ul className="mt-3 space-y-3">
            {perks.map((perk) => (
              <li key={perk.id} className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                <p className="text-sm font-semibold">{perk.name}</p>
                {perk.partnerName && (
                  <p className="mt-0.5 text-xs text-muted-foreground">{perk.partnerName}</p>
                )}
                {perk.description && <p className="mt-1 text-sm text-muted-foreground">{perk.description}</p>}
                {perk.terms && <p className="mt-1 text-xs leading-5 text-muted-foreground">{perk.terms}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        {offer && (
          <Button asChild className="rounded-xl">
            <Link href="/customer/network/counter">Show at the counter</Link>
          </Button>
        )}
        <Button asChild variant="outline" className={`rounded-xl border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950 ${offer ? "" : "sm:col-span-2"}`}>
          <Link href="/customer/network">
            <MapPin className="mr-2 h-4 w-4" />
            Find locations
          </Link>
        </Button>
      </div>

      {perks.length > 0 && <PerkNotHonoredForm perks={perks} />}

      <div>
        <h2 className="mb-3 text-sm font-black uppercase tracking-wide">Point activity</h2>
        {loadingHistory ? (
          <Skeleton className="h-24 w-full rounded-2xl" />
        ) : !history?.transactions?.length ? (
          <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-sm text-muted-foreground dark:border-zinc-700 dark:bg-zinc-950">
            No points yet. They&apos;ll show up here as you earn them.
          </p>
        ) : (
          <div className="space-y-2">
            {history.transactions.map((tx) => (
              <div key={tx._id} className={`${LAUNCH_CARD} flex items-center justify-between gap-3 p-3`}>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{tx.description}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(tx.createdAt).toLocaleDateString("en-US", { timeZone: "America/Denver" })}
                  </p>
                </div>
                <span className="text-sm font-black tabular-nums">
                  {tx.delta > 0 ? "+" : ""}
                  {tx.delta.toLocaleString()}
                </span>
              </div>
            ))}
            {history.total > historyPage * 20 && (
              <Button variant="outline" className="w-full rounded-xl" onClick={() => setHistoryPage((page) => page + 1)}>
                Load more
              </Button>
            )}
          </div>
        )}
      </div>

      <MembershipCardModal isOpen={cardOpen} onOpenChange={setCardOpen} />
    </div>
  )
}
