"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import { CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react"
import { verifyPublicMember } from "@/lib/api/customer-launch"
import { isLaunchApiMissing, offerFromUnknown } from "@/lib/customer-launch"

export default function MemberBenefitsPage() {
  const params = useParams<{ memberId: string }>()
  const token = String(params?.memberId || "")
  const [state, setState] = React.useState<"loading" | "valid" | "invalid" | "unavailable">("loading")
  const [firstName, setFirstName] = React.useState("")
  const [dealership, setDealership] = React.useState("")
  const [offer, setOffer] = React.useState<{ text: string; terms: string } | null>(null)

  React.useEffect(() => {
    let active = true
    if (!token) {
      setState("invalid")
      return
    }
    verifyPublicMember(token)
      .then((result) => {
        if (!active) return
        if (!result?.valid) {
          setState("invalid")
          return
        }
        setFirstName(result.firstName || "Member")
        setDealership(result.dealership || "Dealership")
        setOffer(offerFromUnknown(result.offer))
        setState("valid")
      })
      .catch((error) => {
        if (!active) return
        setState(isLaunchApiMissing(error) ? "unavailable" : "invalid")
      })
    return () => {
      active = false
    }
  }, [token])

  return (
    <main className="min-h-screen bg-[#050807] text-white">
      <section className="mx-auto flex min-h-screen w-full max-w-lg flex-col px-5 py-8">
        <p className="text-[10px] font-black uppercase tracking-[0.28em] text-emerald-300">
          Counter verification
        </p>
        <h1 className="mt-2 text-2xl font-black tracking-tight">Membership check</h1>
        <p className="mt-2 text-sm leading-6 text-white/70">
          Shop staff can confirm a customer card here. No login is required.
        </p>

        <div className="mt-6 rounded-3xl border border-white/10 bg-white/[0.04] p-5">
          {state === "loading" && <p className="text-sm text-white/70">Checking this card…</p>}

          {state === "unavailable" && (
            <div className="flex gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              <div>
                <p className="font-bold">Verification is not available yet</p>
                <p className="mt-1 text-sm leading-6 text-white/70">
                  Ask the customer to show the membership card in the app. Do not apply a discount from this page.
                </p>
              </div>
            </div>
          )}

          {state === "invalid" && (
            <div className="flex gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              <div>
                <p className="font-bold">This card could not be verified</p>
                <p className="mt-1 text-sm leading-6 text-white/70">
                  The code may be expired, revoked, or from an older card. Ask the customer to open a fresh membership card.
                </p>
              </div>
            </div>
          )}

          {state === "valid" && (
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-100">
                <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                Verified member
              </div>
              <p className="mt-4 text-3xl font-black">{firstName}</p>
              <p className="mt-1 text-sm text-white/70">{dealership}</p>
              {offer ? (
                <div className="mt-5 rounded-2xl bg-white/5 p-4">
                  <p className="text-[10px] font-black uppercase tracking-[0.22em] text-white/45">Configured offer</p>
                  {offer.text && <p className="mt-2 text-base font-semibold">{offer.text}</p>}
                  {offer.terms && <p className="mt-2 text-sm leading-6 text-white/70">{offer.terms}</p>}
                </div>
              ) : (
                <p className="mt-5 text-sm leading-6 text-white/70">
                  Membership is confirmed. No counter offer is configured for this dealership.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 flex gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
          <p className="text-sm leading-6 text-white/70">
            This page shows only the first name, dealership, and any offer the dealership saved. It does not publish an unconfirmed discount.
          </p>
        </div>
      </section>
    </main>
  )
}
