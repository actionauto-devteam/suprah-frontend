"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"

const SAMPLE = {
  dealer: "Sample Motors",
  customer: "Alex Rivera",
  firstName: "Alex",
}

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
        <h1 className="mt-1 text-2xl font-black">Your status</h1>
        <p className="mt-1 text-sm text-zinc-600">{SAMPLE.firstName}, your class and configured partner perks are shown here.</p>
      </div>
      <div className="rounded-3xl border border-emerald-200 bg-white p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">Current class</p>
        <p className="mt-1 text-3xl font-black">Cruiser</p>
        <p className="mt-2 text-sm text-zinc-600">1,240 lifetime points · 260 to Sport</p>
        <p className="mt-3 text-sm text-zinc-600">
          Vehicle and parts prices stay at the listed retail price unless your dealership turns on capped member pricing.
        </p>
      </div>
      <div className="rounded-2xl border bg-white p-4">
        <p className="text-sm font-black uppercase tracking-wide">Partner perks</p>
        <div className="mt-3 rounded-xl border p-3">
          <p className="text-sm font-semibold">Partner oil-change access</p>
          <p className="text-xs text-zinc-500">Jiffy Lube</p>
          <p className="mt-1 text-sm text-zinc-600">Show your membership card at participating locations.</p>
        </div>
      </div>
    </div>
  )
}

function ReferPreview() {
  return (
    <div className="mt-4 space-y-4">
      <h1 className="text-2xl font-black">Refer a Friend</h1>
      <p className="text-sm text-zinc-600">
        Share {SAMPLE.dealer} with friends. Referral tracking stays on. No cash reward is offered until your dealership configures one.
      </p>
      <div className="rounded-3xl border border-emerald-200 bg-white p-5">
        <p className="text-xs font-medium uppercase tracking-widest text-zinc-500">Available balance</p>
        <p className="mt-2 text-4xl font-black">$75.00</p>
        <p className="mt-3 text-sm text-zinc-600">
          This sample balance can still be withdrawn for staff review. No new cash reward is offered.
        </p>
        <button type="button" className="mt-4 h-11 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white">
          Withdraw Funds
        </button>
      </div>
      <div className="rounded-2xl border bg-white p-4">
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
      <p className="text-sm text-zinc-600">Hand this screen to staff. They can scan the code without signing in.</p>
      <div className="rounded-3xl border bg-white p-5 text-center">
        <p className="text-sm font-semibold">{SAMPLE.dealer}</p>
        <p className="mt-1 text-2xl font-black">{SAMPLE.firstName}</p>
        <div className="mx-auto mt-4 flex h-48 w-48 items-center justify-center rounded-2xl bg-zinc-100 text-xs text-zinc-500">
          Sample QR
        </div>
      </div>
      <p className="rounded-2xl border border-dashed p-4 text-sm text-zinc-600">
        Your dealership has not saved a counter offer yet. Staff can still verify that you are a member.
      </p>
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
        <p className="mt-5 text-sm leading-6 text-white/70">
          Membership is confirmed. No counter offer is configured for this dealership.
        </p>
      </div>
    </div>
  )
}

function StaffPreview() {
  return (
    <div className="mt-4 space-y-4">
      <h1 className="text-xl font-bold">Loyalty and perks</h1>
      <p className="text-sm text-zinc-600">Sample Motors admin view with fictional figures.</p>
      <div className="rounded-2xl border bg-white p-4">
        <p className="text-sm font-bold">Impact summary</p>
        <p className="mt-2 text-sm">Customers with a wallet balance: 3</p>
        <p className="text-sm">Total wallet balance: $225.00</p>
        <p className="text-sm">Pending withdrawals: 1 · $40.00</p>
      </div>
      <div className="rounded-2xl border bg-white p-4">
        <p className="text-sm font-bold">Not-honored reports</p>
        <p className="mt-2 text-sm">Sample Lube American Fork</p>
        <p className="text-xs text-zinc-500">Alex Rivera reported a perk was declined.</p>
      </div>
    </div>
  )
}
