import { CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react"
import { offerFromUnknown } from "@/lib/customer-launch"

type MemberBenefitsPageProps = {
  params: Promise<{ memberId: string }>
}

type VerifyState =
  | { status: "valid"; firstName: string; dealership: string; offer: { text: string; terms: string } | null }
  | { status: "invalid" }
  | { status: "unavailable" }

async function loadVerification(token: string): Promise<VerifyState> {
  if (!token) return { status: "invalid" }
  const base = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/$/, "")
  try {
    const res = await fetch(`${base}/api/public/members/${encodeURIComponent(token)}`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    })
    if (res.status === 404 || res.status === 405 || res.status === 501) return { status: "unavailable" }
    if (!res.ok) return { status: "invalid" }
    const payload = await res.json().catch(() => null)
    const data = payload?.data ?? payload
    if (!data?.valid) return { status: "invalid" }
    return {
      status: "valid",
      firstName: data.firstName || "Member",
      dealership: data.dealership || "Dealership",
      offer: offerFromUnknown(data.offer),
    }
  } catch {
    return { status: "unavailable" }
  }
}

export default async function MemberBenefitsPage({ params }: MemberBenefitsPageProps) {
  const { memberId } = await params
  const result = await loadVerification(String(memberId || ""))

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
          {result.status === "unavailable" && (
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

          {result.status === "invalid" && (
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

          {result.status === "valid" && (
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-100">
                <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                Verified member
              </div>
              <p className="mt-4 text-3xl font-black">{result.firstName}</p>
              <p className="mt-1 text-sm text-white/70">{result.dealership}</p>
              {result.offer ? (
                <div className="mt-5 rounded-2xl bg-white/5 p-4">
                  <p className="text-[10px] font-black uppercase tracking-[0.22em] text-white/45">Configured offer</p>
                  {result.offer.text && <p className="mt-2 text-base font-semibold">{result.offer.text}</p>}
                  {result.offer.terms && <p className="mt-2 text-sm leading-6 text-white/70">{result.offer.terms}</p>}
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
