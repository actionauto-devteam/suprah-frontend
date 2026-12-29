"use client"

import * as React from "react"
import Link from "next/link"
import { QRCodeSVG } from "qrcode.react"
import { Button } from "@/components/ui/button"
import { useMembershipCard } from "@/hooks/api/useMembershipCard"
import { useMyMembership } from "@/hooks/api/useMembership"
import { buildMemberVerifyUrl } from "@/lib/customer-benefits"
import { activePerks, configuredOffer } from "@/lib/customer-launch"
import { PerkNotHonoredForm } from "@/components/customer/PerkNotHonoredForm"

const LAUNCH_CARD =
  "rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-950"

export default function CounterCardPage() {
  const { data: card, isLoading, isError } = useMembershipCard()
  const { data: membership } = useMyMembership()
  const offer = configuredOffer(card?.offer?.text, card?.offer?.terms)
    || configuredOffer(membership?.launch?.counterOfferText, membership?.launch?.counterOfferTerms)
  const perks = activePerks(membership?.launch?.perks).filter((perk) => perk.counterVisible !== false)
  const qrValue = card?.token ? buildMemberVerifyUrl(card.token) : ""

  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <div>
        <p className="text-[11px] font-black uppercase tracking-[0.22em] text-primary/80">Show at the counter</p>
        <h1 className="mt-1 text-2xl font-black tracking-tight">Membership card</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Hand this screen to the person at the counter. They can scan the code without signing in.
        </p>
      </div>

      <div className="rounded-3xl border border-zinc-200 bg-white p-5 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Preparing your card…</p>
        ) : isError || !card?.token ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              We couldn&apos;t load a fresh code. Open Membership and show your card, or ask staff to look up your account.
            </p>
            <Button asChild variant="outline" className="rounded-xl">
              <Link href="/customer/membership">Back to membership</Link>
            </Button>
          </div>
        ) : (
          <>
            <p className="text-sm font-semibold">{card.dealership || "Your dealership"}</p>
            <p className="mt-1 text-2xl font-black">{card.firstName || "Member"}</p>
            <div className="mx-auto mt-4 w-fit rounded-2xl bg-white p-3 ring-1 ring-zinc-200">
              <QRCodeSVG value={qrValue} size={196} bgColor="#ffffff" fgColor="#0b1a14" level="M" />
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              This code refreshes on its own. An earlier code still works for a short time.
            </p>
          </>
        )}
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
          <p className="text-sm font-semibold">Perks to mention</p>
          <ul className="mt-2 space-y-2">
            {perks.map((perk) => (
              <li key={perk.id} className="text-sm">
                <span className="font-medium">{perk.name}</span>
                {perk.terms && <span className="block text-xs text-muted-foreground">{perk.terms}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {perks.length > 0 && <PerkNotHonoredForm perks={perks} />}
    </div>
  )
}
