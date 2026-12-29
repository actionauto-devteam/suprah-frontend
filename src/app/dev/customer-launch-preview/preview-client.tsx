"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { QRCodeSVG } from "qrcode.react"

const SAMPLE = {
  dealer: "Sample Motors",
  customer: "Alex Rivera",
  firstName: "Alex",
  offer: "Sample Motors members get a complimentary cabin-filter check this month.",
  offerTerms: "Fictional sample offer for preview only. Not a real dealership promotion.",
  qrValue: "https://example.invalid/member/sample-alex-rivera-fictional-token",
}

const CARD = "rounded-2xl border border-zinc-200 bg-white shadow-sm"

export function CustomerLaunchPreviewClient() {
  const params = useSearchParams()
  const screen = params.get("screen") || "membership"

  return (
    <main className="mx-auto min-h-screen max-w-md bg-zinc-50 px-4 py-6 text-zinc-950">
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-700">
        Sample data · not production
      </p>
      {screen === "refer" && <ReferPreview />}
      {screen === "counter" && <CounterPreview />}
      {screen === "verify" && <VerifyPreview />}
      {screen === "staff" && <StaffPreview />}
      {screen === "membership" && <MembershipPreview />}
    </main>
  )
}

function MembershipPreview() {
  return (
    <div className="mt-4 space-y-4">
      <div>
        <p className="text-[11px] font-black uppercase tracking-[0.22em] text-emerald-700">{SAMPLE.dealer} membership</p>
        <h1 className="mt-1 text-2xl font-black">Your membership</h1>
        <p className="mt-1 text-sm text-zinc-600">{SAMPLE.firstName}, here&apos;s where you stand and the perks that come with it.</p>
      </div>
      <div className="rounded-3xl border border-emerald-200 bg-linear-to-br from-white via-emerald-50 to-emerald-100 p-5 shadow-xl">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">Your status</p>
        <p className="mt-1 text-3xl font-black">Cruiser</p>
        <p className="mt-2 text-sm text-zinc-600">1,240 lifetime points · 260 to Sport</p>
      </div>
      <div className={`${CARD} p-4`}>
        <p className="text-sm font-semibold">Today&apos;s offer</p>
        <p className="mt-2 text-sm">{SAMPLE.offer}</p>
        <p className="mt-2 text-xs leading-5 text-zinc-500">{SAMPLE.offerTerms}</p>
      </div>
      <div className={`${CARD} p-4`}>
        <p className="text-sm font-black uppercase tracking-wide">Partner perks</p>
        <div className="mt-3 rounded-xl border border-zinc-200 p-3">
          <p className="text-sm font-semibold">Partner oil-change access</p>
          <p className="text-xs text-zinc-500">Jiffy Lube</p>
          <p className="mt-1 text-sm text-zinc-600">Show your membership card at participating locations.</p>
        </div>
      </div>
      <button type="button" className="h-11 w-full rounded-xl bg-emerald-700 text-sm font-bold text-white">
        Show at the counter
      </button>
    </div>
  )
}

function ReferPreview() {
  return (
    <div className="mt-4 space-y-4">
      <h1 className="text-2xl font-black">Refer a Friend</h1>
      <p className="text-sm text-zinc-600">
        {`Share ${SAMPLE.dealer} with friends. We'll keep track of who you send our way.`}
      </p>
      <div className="rounded-3xl border border-emerald-200 bg-linear-to-br from-white via-emerald-50 to-emerald-100 p-5 shadow-xl">
        <p className="text-xs font-medium uppercase tracking-widest text-zinc-500">Available balance</p>
        <p className="mt-2 text-4xl font-black">$75.00</p>
        <p className="mt-3 text-sm text-zinc-600">
          This sample balance is from earlier rewards and can still be withdrawn.
        </p>
        <button type="button" className="mt-4 h-11 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white">
          Withdraw Funds
        </button>
      </div>
      <div className={`${CARD} p-4`}>
        <p className="text-sm font-bold">Your unique referral code</p>
        <p className="mt-2 font-mono text-lg font-bold text-emerald-700">SAMPLE75</p>
      </div>
    </div>
  )
}

function CounterPreview() {
  return (
    <div className="mt-4 space-y-4">
      <p className="text-[11px] font-black uppercase tracking-[0.22em] text-emerald-700">Show at the counter</p>
      <h1 className="text-2xl font-black">Membership card</h1>
      <p className="text-sm text-zinc-600">Hand this screen to the person at the counter. They can scan the code without signing in.</p>
      <div className="rounded-3xl border border-zinc-200 bg-white p-5 text-center shadow-sm">
        <p className="text-sm font-semibold">{SAMPLE.dealer}</p>
        <p className="mt-1 text-2xl font-black">{SAMPLE.firstName}</p>
        <div className="mx-auto mt-4 w-fit rounded-2xl bg-white p-3 ring-1 ring-zinc-200">
          <QRCodeSVG value={SAMPLE.qrValue} size={196} bgColor="#ffffff" fgColor="#0b1a14" level="M" />
        </div>
        <p className="mt-3 text-xs text-zinc-500">This code refreshes on its own. An earlier code still works for a short time.</p>
      </div>
      <div className={`${CARD} p-4`}>
        <p className="text-sm font-semibold">Today&apos;s offer</p>
        <p className="mt-2 text-sm">{SAMPLE.offer}</p>
        <p className="mt-2 text-xs leading-5 text-zinc-500">{SAMPLE.offerTerms}</p>
      </div>
    </div>
  )
}

function VerifyPreview() {
  return (
    <div className="mt-4 space-y-4 rounded-3xl bg-[#050807] p-5 text-white">
      <p className="text-[10px] font-black uppercase tracking-[0.28em] text-emerald-300">Counter verification</p>
      <h1 className="text-2xl font-black">Membership check</h1>
      <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
        <p className="inline-flex rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-100">Verified member</p>
        <p className="mt-4 text-3xl font-black">{SAMPLE.firstName}</p>
        <p className="mt-1 text-sm text-white/70">{SAMPLE.dealer}</p>
        <div className="mt-5 rounded-2xl bg-white/5 p-4">
          <p className="text-[10px] font-black uppercase tracking-[0.22em] text-white/45">Today&apos;s offer</p>
          <p className="mt-2 text-base font-semibold">{SAMPLE.offer}</p>
          <p className="mt-2 text-sm leading-6 text-white/70">{SAMPLE.offerTerms}</p>
        </div>
      </div>
    </div>
  )
}

function StaffPreview() {
  return (
    <div className="mt-4 space-y-4">
      <h1 className="text-xl font-bold">Loyalty and perks</h1>
      <p className="text-sm text-zinc-600">Sample Motors admin view with fictional figures.</p>
      <div className={`${CARD} p-4`}>
        <p className="text-sm font-bold">Impact summary</p>
        <p className="mt-2 text-sm">Customers with a wallet balance: 3</p>
        <p className="text-sm">Total wallet balance: $225.00</p>
        <p className="text-sm">Pending withdrawals: 1 · $40.00</p>
      </div>
      <div className={`${CARD} p-4`}>
        <p className="text-sm font-bold">Not-honored reports</p>
        <p className="mt-2 text-sm">Sample Lube American Fork</p>
        <p className="text-xs text-zinc-500">Alex Rivera reported a perk was declined.</p>
      </div>
    </div>
  )
}
