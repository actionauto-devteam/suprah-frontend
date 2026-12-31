"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { CrmSettingsNav } from "@/components/crm/settings/CrmSettingsNav"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { apiClient } from "@/lib/api-client"
import {
  createLoyaltyPerk,
  getLoyaltyImpact,
  getLoyaltySettings,
  listLoyaltyCostRecords,
  listLoyaltyPerks,
  listPerkHonorReports,
  patchLoyaltyPerk,
  patchLoyaltySettings,
  recordPerkRedemption,
  type LoyaltyCostRecord,
  type LoyaltyImpact,
  type LoyaltySettings,
  type PerkHonorReport,
} from "@/lib/api/loyalty-admin"
import { isLaunchApiMissing, type LaunchPerk } from "@/lib/customer-launch"
import { userErrorMessage } from "@/lib/user-error"

function moneyInput(value: number | null | undefined) {
  return value == null ? "" : String(value)
}

function parseMoney(value: string): number | null {
  if (!value.trim()) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export default function CrmLoyaltySettingsPage() {
  const router = useRouter()
  const [role, setRole] = React.useState<string | undefined>()
  const [token, setToken] = React.useState("")
  const [loading, setLoading] = React.useState(true)
  const [unavailable, setUnavailable] = React.useState(false)
  const [settings, setSettings] = React.useState<LoyaltySettings | null>(null)
  const [perks, setPerks] = React.useState<LaunchPerk[]>([])
  const [reports, setReports] = React.useState<PerkHonorReport[]>([])
  const [costs, setCosts] = React.useState<LoyaltyCostRecord[]>([])
  const [impact, setImpact] = React.useState<LoyaltyImpact | null>(null)
  const [saving, setSaving] = React.useState(false)
  const [perkName, setPerkName] = React.useState("")
  const [perkFunding, setPerkFunding] = React.useState<"partner" | "dealer">("partner")
  const [perkPartner, setPerkPartner] = React.useState("")
  const [perkDescription, setPerkDescription] = React.useState("")
  const [perkTerms, setPerkTerms] = React.useState("")
  const [redeemPerkId, setRedeemPerkId] = React.useState("")
  const [redeemCustomer, setRedeemCustomer] = React.useState("")
  const [redeemMargin, setRedeemMargin] = React.useState("")

  const load = React.useCallback(async (crmToken: string) => {
    const [nextSettings, nextPerks, nextReports, nextCosts, nextImpact] = await Promise.all([
      getLoyaltySettings(crmToken),
      listLoyaltyPerks(crmToken),
      listPerkHonorReports(crmToken),
      listLoyaltyCostRecords(crmToken, { page: 1, limit: 50 }),
      getLoyaltyImpact(crmToken),
    ])
    setSettings(nextSettings)
    setPerks(nextPerks)
    setReports(nextReports)
    setCosts(nextCosts.records ?? [])
    setImpact(nextImpact)
  }, [])

  React.useEffect(() => {
    const crmToken = localStorage.getItem("crm_token")
    if (!crmToken) {
      router.replace("/crm")
      return
    }
    setToken(crmToken)
    apiClient
      .get("/api/crm/me", { headers: { Authorization: `Bearer ${crmToken}` }, _skipAuthRefresh: true } as never)
      .then((res) => {
        const nextRole = res.data?.data?.user?.role || res.data?.data?.role || res.data?.role
        setRole(nextRole)
        if (nextRole && nextRole !== "admin") router.replace("/crm/settings")
      })
      .catch(() => setRole(undefined))

    load(crmToken)
      .catch((error) => {
        if (isLaunchApiMissing(error)) setUnavailable(true)
        else toast.error(userErrorMessage(error, "load loyalty settings"))
      })
      .finally(() => setLoading(false))
  }, [load, router])

  const saveSettings = async () => {
    if (!settings || !token) return
    setSaving(true)
    try {
      const saved = await patchLoyaltySettings(token, settings)
      setSettings(saved)
      toast.success("Loyalty settings saved")
    } catch (error) {
      toast.error(userErrorMessage(error, "save loyalty settings"))
    } finally {
      setSaving(false)
    }
  }

  const addPerk = async () => {
    if (!token || !perkName.trim()) return
    try {
      await createLoyaltyPerk(token, {
        name: perkName.trim(),
        description: perkDescription.trim(),
        terms: perkTerms.trim(),
        funding: perkFunding,
        partnerName: perkPartner.trim(),
        counterVisible: true,
      })
      setPerkName("")
      setPerkDescription("")
      setPerkTerms("")
      setPerkPartner("")
      await load(token)
      toast.success("Perk created. It stays inactive until you activate it.")
    } catch (error) {
      toast.error(userErrorMessage(error, "create this perk"))
    }
  }

  const togglePerk = async (perk: LaunchPerk, active: boolean) => {
    if (!token) return
    try {
      await patchLoyaltyPerk(token, perk.id, { active })
      await load(token)
    } catch (error) {
      toast.error(userErrorMessage(error, "update this perk"))
    }
  }

  const savePerkCaps = async (perk: LaunchPerk, patch: Record<string, unknown>) => {
    if (!token) return
    try {
      await patchLoyaltyPerk(token, perk.id, patch)
      await load(token)
      toast.success("Perk saved")
    } catch (error) {
      toast.error(userErrorMessage(error, "save this perk"))
    }
  }

  const redeem = async () => {
    if (!token || !redeemPerkId || !redeemCustomer.trim()) return
    try {
      await recordPerkRedemption(token, redeemPerkId, {
        customerUserId: redeemCustomer.trim(),
        saleMargin: redeemMargin.trim() ? Number(redeemMargin) : undefined,
      })
      setRedeemCustomer("")
      setRedeemMargin("")
      await load(token)
      toast.success("Redemption recorded")
    } catch (error) {
      toast.error(userErrorMessage(error, "record this redemption"))
    }
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-4 p-4 lg:grid-cols-12">
      <div className="lg:col-span-3">
        <CrmSettingsNav role={role} />
      </div>
      <div className="space-y-4 lg:col-span-9">
        <div>
          <h1 className="text-lg font-bold">Loyalty and perks</h1>
          <p className="text-sm text-muted-foreground">
            Configure partner perks, rewards, and caps. Dealer-funded amounts stay off until you enter a cost and a cap.
          </p>
        </div>

        {loading ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : unavailable ? (
          <div className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
            Loyalty configuration is not available on this server yet. Existing payout tools stay unchanged until the launch backend is deployed.
          </div>
        ) : settings ? (
          <>
            <section className="space-y-4 rounded-2xl border border-border bg-card p-4">
              <h2 className="text-sm font-bold">Rewards and caps</h2>
              <ToggleRow
                label="Capped member pricing"
                checked={settings.memberPricingEnabled}
                onCheckedChange={(checked) => setSettings({ ...settings, memberPricingEnabled: checked })}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Member pricing cap per customer" value={moneyInput(settings.memberPricingCapPerCustomer)} onChange={(value) => setSettings({ ...settings, memberPricingCapPerCustomer: parseMoney(value) })} />
                <Field label="Member pricing max share of margin (0-1)" value={moneyInput(settings.memberPricingMaxShareOfMargin)} onChange={(value) => setSettings({ ...settings, memberPricingMaxShareOfMargin: parseMoney(value) })} />
              </div>
              <ToggleRow
                label="Referral reward"
                checked={settings.referralRewardEnabled}
                onCheckedChange={(checked) => setSettings({ ...settings, referralRewardEnabled: checked })}
              />
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Referral reward amount" value={moneyInput(settings.referralRewardAmount)} onChange={(value) => setSettings({ ...settings, referralRewardAmount: parseMoney(value) })} />
                <Field label="Referral cap per customer" value={moneyInput(settings.referralRewardCapPerCustomer)} onChange={(value) => setSettings({ ...settings, referralRewardCapPerCustomer: parseMoney(value) })} />
                <Field label="Referral max share of margin (0-1)" value={moneyInput(settings.referralRewardMaxShareOfMargin)} onChange={(value) => setSettings({ ...settings, referralRewardMaxShareOfMargin: parseMoney(value) })} />
              </div>
              <ToggleRow
                label="Automatic cash referral payouts"
                checked={settings.automaticCashReferralPayouts}
                onCheckedChange={(checked) => setSettings({ ...settings, automaticCashReferralPayouts: checked })}
              />
              <ToggleRow
                label="Cash withdrawals"
                checked={settings.cashWithdrawalsEnabled}
                onCheckedChange={(checked) => setSettings({ ...settings, cashWithdrawalsEnabled: checked })}
              />
              <div className="space-y-1.5">
                <Label htmlFor="counter-offer">Counter offer text</Label>
                <Input id="counter-offer" value={settings.counterOfferText} onChange={(event) => setSettings({ ...settings, counterOfferText: event.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="counter-terms">Counter offer terms</Label>
                <textarea
                  id="counter-terms"
                  value={settings.counterOfferTerms}
                  onChange={(event) => setSettings({ ...settings, counterOfferTerms: event.target.value })}
                  rows={3}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <Button onClick={saveSettings} disabled={saving} className="rounded-xl">
                {saving ? "Saving…" : "Save settings"}
              </Button>
            </section>

            <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
              <h2 className="text-sm font-bold">Perks</h2>
              <div className="grid gap-2 sm:grid-cols-2">
                <Input placeholder="Perk name" value={perkName} onChange={(event) => setPerkName(event.target.value)} />
                <select
                  value={perkFunding}
                  onChange={(event) => setPerkFunding(event.target.value as "partner" | "dealer")}
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="partner">Partner-funded</option>
                  <option value="dealer">Dealer-funded</option>
                </select>
                <Input placeholder="Partner name" value={perkPartner} onChange={(event) => setPerkPartner(event.target.value)} />
                <Input placeholder="Short description" value={perkDescription} onChange={(event) => setPerkDescription(event.target.value)} />
              </div>
              <textarea
                value={perkTerms}
                onChange={(event) => setPerkTerms(event.target.value)}
                rows={2}
                placeholder="Terms shown to customers and staff"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
              <Button onClick={addPerk} variant="outline" className="rounded-xl">Create perk</Button>
              <div className="space-y-3">
                {perks.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No perks yet. Customers will see a clear empty state until one is activated.</p>
                ) : perks.map((perk) => (
                  <PerkEditor key={perk.id} perk={perk} onToggle={togglePerk} onSave={savePerkCaps} />
                ))}
              </div>
            </section>

            <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
              <h2 className="text-sm font-bold">Record a dealer-funded redemption</h2>
              <div className="grid gap-2 sm:grid-cols-3">
                <select
                  value={redeemPerkId}
                  onChange={(event) => setRedeemPerkId(event.target.value)}
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Choose perk</option>
                  {perks.filter((perk) => perk.active && perk.funding === "dealer").map((perk) => (
                    <option key={perk.id} value={perk.id}>{perk.name}</option>
                  ))}
                </select>
                <Input placeholder="Customer user id" value={redeemCustomer} onChange={(event) => setRedeemCustomer(event.target.value)} />
                <Input placeholder="Sale margin (optional)" value={redeemMargin} onChange={(event) => setRedeemMargin(event.target.value)} />
              </div>
              <Button onClick={redeem} variant="outline" className="rounded-xl">Record redemption</Button>
            </section>

            <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
              <h2 className="text-sm font-bold">Not-honored reports</h2>
              {reports.length === 0 ? (
                <p className="text-sm text-muted-foreground">No perk reports yet.</p>
              ) : reports.map((report) => (
                <div key={report._id} className="rounded-xl border border-border/70 p-3 text-sm">
                  <p className="font-semibold">{report.locationName}</p>
                  <p className="text-xs text-muted-foreground">{report.status || "open"} · {report.createdAt ? new Date(report.createdAt).toLocaleString() : ""}</p>
                  {report.details && <p className="mt-1 text-muted-foreground">{report.details}</p>}
                </div>
              ))}
            </section>

            <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
              <h2 className="text-sm font-bold">Reward costs</h2>
              {costs.length === 0 ? (
                <p className="text-sm text-muted-foreground">No dealer-funded costs recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="py-2 pr-3">Kind</th>
                        <th className="py-2 pr-3">Amount</th>
                        <th className="py-2 pr-3">Customer</th>
                        <th className="py-2">When</th>
                      </tr>
                    </thead>
                    <tbody>
                      {costs.map((row, index) => (
                        <tr key={row._id || `${row.sourceId}-${index}`} className="border-t border-border/60">
                          <td className="py-2 pr-3">{row.kind}</td>
                          <td className="py-2 pr-3">${Number(row.amount || 0).toFixed(2)}</td>
                          <td className="py-2 pr-3 font-mono text-xs">{row.customerUserId}</td>
                          <td className="py-2 text-xs text-muted-foreground">{row.occurredAt ? new Date(row.occurredAt).toLocaleString() : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
              <h2 className="text-sm font-bold">Impact summary</h2>
              {impact?.currentUsers ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Stat label="Customers with a wallet balance" value={String(impact.currentUsers.customersWithWalletBalance ?? 0)} />
                  <Stat label="Total wallet balance" value={`$${Number(impact.currentUsers.totalWalletBalance ?? 0).toFixed(2)}`} />
                  <Stat label="Pending withdrawals" value={`${impact.currentUsers.pendingWithdrawalCount ?? 0} · $${Number(impact.currentUsers.pendingWithdrawalAmount ?? 0).toFixed(2)}`} />
                  <Stat label="Completed referral rewards" value={`${impact.currentUsers.completedReferralRewardCount ?? 0} · $${Number(impact.currentUsers.completedReferralRewardAmount ?? 0).toFixed(2)}`} />
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Impact numbers are not available yet.</p>
              )}
              {impact?.notes?.length ? (
                <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                  {impact.notes.map((note) => <li key={note}>{note}</li>)}
                </ul>
              ) : null}
            </section>
          </>
        ) : null}
      </div>
    </div>
  )
}

function ToggleRow({
  label,
  checked,
  onCheckedChange,
}: {
  label: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Label>{label}</Label>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border/70 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-bold">{value}</p>
    </div>
  )
}

function PerkEditor({
  perk,
  onToggle,
  onSave,
}: {
  perk: LaunchPerk
  onToggle: (perk: LaunchPerk, active: boolean) => void
  onSave: (perk: LaunchPerk, patch: Record<string, unknown>) => void
}) {
  const [costAmount, setCostAmount] = React.useState(moneyInput(perk.costAmount))
  const [cap, setCap] = React.useState(moneyInput(perk.capPerCustomer))
  const [share, setShare] = React.useState(moneyInput(perk.maxShareOfMargin))

  return (
    <div className="space-y-2 rounded-xl border border-border/70 p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{perk.name}</p>
          <p className="text-xs text-muted-foreground">{perk.funding}{perk.partnerName ? ` · ${perk.partnerName}` : ""}</p>
        </div>
        <Switch checked={perk.active} onCheckedChange={(checked) => onToggle(perk, checked)} />
      </div>
      {perk.funding === "dealer" && (
        <div className="grid gap-2 sm:grid-cols-3">
          <Input placeholder="Cost" value={costAmount} onChange={(event) => setCostAmount(event.target.value)} />
          <Input placeholder="Cap per customer" value={cap} onChange={(event) => setCap(event.target.value)} />
          <Input placeholder="Share of margin" value={share} onChange={(event) => setShare(event.target.value)} />
        </div>
      )}
      {perk.funding === "dealer" && (
        <Button
          size="sm"
          variant="outline"
          className="rounded-xl"
          onClick={() => onSave(perk, {
            costAmount: parseMoney(costAmount),
            capPerCustomer: parseMoney(cap),
            maxShareOfMargin: parseMoney(share),
          })}
        >
          Save cost and caps
        </Button>
      )}
    </div>
  )
}
