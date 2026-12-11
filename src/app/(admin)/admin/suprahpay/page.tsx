"use client"

/**
 * Admin → SuprahPay (2026-11-21), for Suprah super admins: Suprah's fee and
 * the largest payment (decisions A5 and B3), which dealerships have SuprahPay
 * (decision A3), and the payouts to dealerships (decision A4), each on its own
 * payout schedule (Phase 3, 2026-12-01). Suprah's fee can also have a fixed
 * amount per payment (2026-12-11). Every action is checked again on the
 * server; this page only asks first.
 */
import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { CalendarClock, Loader2, RefreshCw, Send, ShieldCheck } from "lucide-react"
import { apiClient } from "@/lib/api-client"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { PageHeader } from "@/components/admin/PageHeader"
import { useAlert } from "@/components/AlertDialog"
import { formatCurrency } from "@/lib/suprahpay-money"
import { fmtDateMDT } from "@/lib/timezone"
import { PlanLimitsStartCard } from "@/components/admin/PlanLimitsStartCard"
import { PlanBuyingCard } from "@/components/admin/PlanBuyingCard"
import { InvoiceTextsCard } from "@/components/admin/InvoiceTextsCard"
import { PayoutScheduleDialog } from "@/components/admin/PayoutScheduleDialog"
import { payoutDayLabel, type PayoutScheduleView } from "@/lib/payout-schedule"
import { describeSuprahFee, feeOnPayment, fixedFeeInput, fixedFeeOf } from "@/lib/suprahpay-fee"

interface PlatformSettings {
    feePercent: number
    /** Suprah's fixed fee per payment, in dollars (2026-12-11); missing from an older server. */
    feeFixed?: number
    maxPaymentAmount: number
    stripeMaxPayment: number
}

interface DealershipRow {
    _id: string
    name: string
    tier: string | null
    suprahPayOn: boolean
    switchSet: boolean
}

interface PayoutRow {
    _id: string
    name: string
    /** Archived, but still owed money (or a payment is on hold), so it stays on the list. */
    archived?: boolean
    suprahPayOn: boolean
    payoutAccountConnected: boolean
    /** Why payouts are held until a super admin confirms the payout account (2026-11-23). */
    payoutAccountHold: PayoutAccountHold | null
    payoutAccountSetAt: string | null
    sending: boolean
    amount: number
    paymentsTotal: number
    suprahFee: number
    adjustments: number
    paymentCount: number
    heldCount: number
    /** The dealership's payout schedule and payout days (2026-12-01); missing from an older server. */
    schedule?: PayoutScheduleView
    /** Money from an earlier payout day still waiting to be sent. */
    overdue?: boolean
}

type PayoutAccountHold = "new" | "replaced" | "bank_changed"

/** What a super admin checks before confirming a payout account. */
interface PayoutAccountCheck {
    ready: boolean
    needsMoreInfo: boolean
    businessName: string | null
    bank: { id: string; bankName: string | null; last4: string | null } | null
    hold: PayoutAccountHold | null
}

const HOLD_TEXT: Record<PayoutAccountHold, string> = {
    new: "New payout account: payouts are on hold until you confirm it.",
    replaced: "Payout account replaced: payouts are on hold until you confirm the new one.",
    bank_changed: "Bank details changed in Stripe: payouts are on hold until you confirm them.",
}

interface PayoutRecord {
    _id: string
    organizationName: string
    amount: number
    paymentCount: number
    status: "sending" | "sent" | "failed"
    failureReason: string | null
    sentAt: string | null
    createdAt: string
}

interface PayoutList {
    cutoff: string
    dealerships: PayoutRow[]
    history: PayoutRecord[]
}

const dataOf = <T,>(res: { data?: { data?: unknown } }) => res?.data?.data as T

const errorText = (e: unknown, fallback: string) => {
    const message = (e as { response?: { data?: { message?: unknown } } })?.response?.data?.message
    return typeof message === "string" && message ? message : fallback
}

const TIER_NAMES: Record<string, string> = {
    suprah_go: "Suprah Go",
    suprah_premium: "Premium",
    suprah_premium_pro: "Premium Pro",
    suprah_premium_ultra: "Premium Ultra",
    suprah_origin: "Suprah Origin",
}

export default function AdminSuprahPayPage() {
    const queryClient = useQueryClient()
    const { confirm, AlertComponent } = useAlert()

    const settingsQuery = useQuery({
        queryKey: ["admin-suprahpay", "settings"],
        queryFn: async () => dataOf<PlatformSettings>(await apiClient.get("/api/admin/suprahpay/settings")),
    })
    const dealershipsQuery = useQuery({
        queryKey: ["admin-suprahpay", "dealerships"],
        queryFn: async () => dataOf<DealershipRow[]>(await apiClient.get("/api/admin/suprahpay/dealerships")),
    })
    const payoutsQuery = useQuery({
        queryKey: ["admin-suprahpay", "payouts"],
        queryFn: async () => dataOf<PayoutList>(await apiClient.get("/api/admin/suprahpay/payouts")),
    })
    const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-suprahpay"] })

    /* ── Suprah's fee and the largest payment ─────────────────────────────── */
    const [fee, setFee] = React.useState("")
    const [fixedFee, setFixedFee] = React.useState("")
    const [limit, setLimit] = React.useState("")
    const [settingsError, setSettingsError] = React.useState<string | null>(null)
    const [savingSettings, setSavingSettings] = React.useState(false)
    React.useEffect(() => {
        if (!settingsQuery.data) return
        setFee(String(settingsQuery.data.feePercent))
        setFixedFee(fixedFeeOf(settingsQuery.data.feeFixed).toFixed(2))
        setLimit(String(settingsQuery.data.maxPaymentAmount))
    }, [settingsQuery.data])

    const feePercentTyped = fee.trim() === "" ? Number.NaN : Number(fee.trim())
    const feeFixedTyped = fixedFeeInput(fixedFee)
    const feeTypedValid = Number.isFinite(feePercentTyped) && feePercentTyped >= 0 && feePercentTyped <= 100 && feeFixedTyped !== null
    // What the fee typed so far means on a $100 card payment.
    const feeExample = feeTypedValid ? feeOnPayment(100, feePercentTyped, feeFixedTyped) : null

    const saveSettings = async () => {
        const feePercent = feePercentTyped
        const feeFixed = feeFixedTyped
        const maxPaymentAmount = Number(limit.trim())
        if (!Number.isFinite(feePercent) || feePercent < 0 || feePercent > 100) {
            setSettingsError("Enter Suprah's fee as a percentage from 0 to 100.")
            return
        }
        if (feeFixed === null) {
            setSettingsError("Enter the fixed fee in dollars and cents, from $0 to $100, for example 0.30.")
            return
        }
        if (limit.trim() === "" || !Number.isFinite(maxPaymentAmount) || maxPaymentAmount <= 0 || maxPaymentAmount > 999_999.99) {
            setSettingsError("Enter the largest payment as an amount above $0 and up to $999,999.99.")
            return
        }
        setSettingsError(null)
        const save = async () => {
            setSavingSettings(true)
            try {
                await apiClient.put("/api/admin/suprahpay/settings", { feePercent, feeFixed, maxPaymentAmount })
                toast.success("SuprahPay settings saved", { description: "New invoices use them from now on." })
                refresh()
            } catch (e) {
                setSettingsError(errorText(e, "The settings weren't saved. Please try again."))
            } finally {
                setSavingSettings(false)
            }
        }
        // A fee change changes what dealerships are paid, so it's confirmed first.
        const saved = settingsQuery.data
        const feeChanged = !!saved && (saved.feePercent !== feePercent || fixedFeeOf(saved.feeFixed) !== feeFixed)
        if (!feeChanged) return save()
        const example = feeOnPayment(100, feePercent, feeFixed)
        await confirm(
            `Change Suprah's fee to ${describeSuprahFee(feePercent, feeFixed)}?`,
            `Invoices made from now on use the new fee; invoices already made keep theirs. On a $100.00 card payment, Suprah keeps ${formatCurrency(example.fee)} and the dealership gets ${formatCurrency(example.share)}. Let the dealerships know before their payouts change.`,
            save,
            "Change fee",
            "Cancel",
        )
    }

    /* ── SuprahPay on or off per dealership ──────────────────────────────── */
    const [switchingId, setSwitchingId] = React.useState<string | null>(null)
    const setSuprahPay = async (row: DealershipRow, enabled: boolean) => {
        const run = async () => {
            setSwitchingId(row._id)
            try {
                await apiClient.put(`/api/admin/suprahpay/dealerships/${encodeURIComponent(row._id)}`, { enabled })
                toast.success(enabled ? `SuprahPay is on for ${row.name}` : `SuprahPay is off for ${row.name}`)
                refresh()
            } catch (e) {
                toast.error("SuprahPay wasn't changed", { description: errorText(e, "Please try again.") })
            } finally {
                setSwitchingId(null)
            }
        }
        if (enabled) return run()
        await confirm(
            `Turn SuprahPay off for ${row.name}?`,
            "They won't be able to send payment requests or invoices until it's turned back on. Invoices already sent can still be paid, and what Suprah owes them is still paid out.",
            run,
            "Turn off",
            "Keep on",
        )
    }

    /* ── Payouts, each on the dealership's payout schedule (2026-12-01) ───── */
    const [scheduleRow, setScheduleRow] = React.useState<PayoutRow | null>(null)
    // Stable while the dialog is open, so a background refresh never resets the choice.
    const scheduleDealership = React.useMemo(
        () => (scheduleRow?.schedule ? { _id: scheduleRow._id, name: scheduleRow.name, schedule: scheduleRow.schedule } : null),
        [scheduleRow],
    )
    const [sendingId, setSendingId] = React.useState<string | null>(null)
    const sendPayout = async (row: PayoutRow) => {
        await confirm(
            `Send ${formatCurrency(row.amount)} to ${row.name}?`,
            `This sends what Suprah owes them for ${row.paymentCount} card payment${row.paymentCount === 1 ? "" : "s"} to their Stripe payout account. It can't be undone here.`,
            async () => {
                setSendingId(row._id)
                try {
                    await apiClient.post(`/api/admin/suprahpay/payouts/${encodeURIComponent(row._id)}/send`, { amount: row.amount })
                    toast.success(`${formatCurrency(row.amount)} sent to ${row.name}`)
                } catch (e) {
                    toast.error("The payout wasn't sent", { description: errorText(e, "Please refresh and try again.") })
                } finally {
                    setSendingId(null)
                    refresh()
                }
            },
            "Send payout",
            "Cancel",
        )
    }

    /* ── Confirming a new or replaced payout account (2026-11-23) ─────────── */
    const [confirmingId, setConfirmingId] = React.useState<string | null>(null)
    const confirmAccount = async (row: PayoutRow) => {
        setConfirmingId(row._id)
        let check: PayoutAccountCheck
        try {
            check = dataOf<PayoutAccountCheck>(
                await apiClient.get(`/api/admin/suprahpay/payouts/${encodeURIComponent(row._id)}/payout-account`),
            )
        } catch (e) {
            toast.error("The payout account couldn't be checked", { description: errorText(e, "Please try again.") })
            setConfirmingId(null)
            return
        }
        setConfirmingId(null)
        if (!check.ready) {
            toast.error(`${row.name}'s payout account isn't ready yet`, {
                description: check.needsMoreInfo
                    ? "Stripe needs more details from the dealership. Confirm it once it's ready."
                    : "Stripe is still checking the dealership's details. Confirm it once it's ready.",
            })
            return
        }
        const bank = check.bank
            ? `${check.bank.bankName ?? "a bank account"}${check.bank.last4 ? ` ending in ${check.bank.last4}` : ""}`
            : "the bank account the dealership added in Stripe (Stripe doesn't show its details to Suprah)"
        await confirm(
            `Confirm ${row.name}'s payout account?`,
            `Payouts will go to ${bank}${check.businessName ? `, for ${check.businessName}` : ""}. Check these details with the dealership (for example, call their admin) before you confirm.`,
            async () => {
                setConfirmingId(row._id)
                try {
                    await apiClient.post(
                        `/api/admin/suprahpay/payouts/${encodeURIComponent(row._id)}/confirm-account`,
                        { bankId: check.bank?.id ?? null },
                    )
                    toast.success(`${row.name}'s payout account is confirmed`, { description: "Their payouts can be sent now." })
                } catch (e) {
                    toast.error("The payout account wasn't confirmed", { description: errorText(e, "Please refresh and try again.") })
                } finally {
                    setConfirmingId(null)
                    refresh()
                }
            },
            "Confirm account",
            "Cancel",
        )
    }

    const [checkingId, setCheckingId] = React.useState<string | null>(null)
    const checkPayout = async (record: PayoutRecord) => {
        setCheckingId(record._id)
        try {
            await apiClient.post(`/api/admin/suprahpay/payouts/record/${encodeURIComponent(record._id)}/check`)
            toast.success("Stripe confirmed the payout")
        } catch (e) {
            toast.error("The payout isn't confirmed", { description: errorText(e, "Please try again.") })
        } finally {
            setCheckingId(null)
            refresh()
        }
    }

    const payouts = payoutsQuery.data

    return (
        <div className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6">
            <PageHeader
                title="SuprahPay"
                description="Suprah's fee and payment limit, which dealerships have SuprahPay, and the payouts to dealerships."
                actions={
                    <Button variant="outline" size="sm" onClick={refresh} className="gap-1.5">
                        <RefreshCw className="h-3.5 w-3.5" /> Refresh
                    </Button>
                }
            />

            {/* Payouts to dealerships, each on its own payout schedule (2026-12-01) */}
            <Card className="space-y-4 p-4 sm:p-5">
                <div>
                    <h2 className="text-base font-semibold">Payouts to dealerships</h2>
                    <p className="text-sm text-muted-foreground">
                        Each dealership is paid on its own payout day (Utah time), for card payments paid before that day, less Suprah&apos;s fee and any refunds. Send appears on the payout day and stays until the payout is sent.
                    </p>
                </div>
                {payoutsQuery.isError ? (
                    <p role="alert" className="text-sm text-destructive">The payouts couldn&apos;t be loaded. Refresh to try again.</p>
                ) : !payouts ? (
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading payouts" />
                ) : payouts.dealerships.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No dealership has SuprahPay yet.</p>
                ) : (
                    <ul className="divide-y divide-border">
                        {payouts.dealerships.map((row) => {
                            const hold = row.payoutAccountConnected ? row.payoutAccountHold : null
                            const blocked = !row.payoutAccountConnected
                                ? "No payout account yet"
                                : row.sending
                                    ? "A payout is being sent"
                                    : row.amount <= 0
                                        ? row.amount < 0
                                            ? "Refunds are more than the payments: carried to the next payout"
                                            : row.schedule
                                                ? `Nothing to send until ${payoutDayLabel(row.schedule.nextPayoutDay)}`
                                                : "Nothing to send yet"
                                        : null
                            const schedule = row.schedule
                            const dueToday = !!schedule?.payoutDayToday && row.amount > 0
                            return (
                                <li key={row._id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                                    <div className="min-w-0 flex-1 basis-56">
                                        <p className="flex flex-wrap items-center gap-2 font-medium [overflow-wrap:anywhere]">
                                            {row.name}
                                            {row.archived && <Badge variant="secondary">Archived</Badge>}
                                            {dueToday && (
                                                <Badge variant="outline" className="border-emerald-600/40 text-emerald-700 dark:text-emerald-400">Payout day today</Badge>
                                            )}
                                            {row.overdue && schedule && (
                                                <Badge variant="outline" className="border-amber-600/40 text-amber-700 dark:text-amber-400">
                                                    Waiting since {payoutDayLabel(schedule.lastPayoutDay)}
                                                </Badge>
                                            )}
                                        </p>
                                        {schedule && (
                                            <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                                                {schedule.label} · next payout day {payoutDayLabel(schedule.nextPayoutDay)}
                                            </p>
                                        )}
                                        <p className="text-xs text-muted-foreground">
                                            {row.paymentCount} payment{row.paymentCount === 1 ? "" : "s"} · Suprah&apos;s fee {formatCurrency(row.suprahFee)}
                                            {row.adjustments ? ` · refunds and disputes ${formatCurrency(row.adjustments)}` : ""}
                                            {row.heldCount ? ` · ${row.heldCount} on hold for a card dispute` : ""}
                                        </p>
                                        {hold && (
                                            <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-400 [overflow-wrap:anywhere]">
                                                {HOLD_TEXT[hold]}
                                            </p>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-3">
                                        <span className="font-mono text-base font-semibold tabular-nums">{formatCurrency(row.amount)}</span>
                                        {schedule && (
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                className="h-10 gap-1.5"
                                                onClick={() => setScheduleRow(row)}
                                                aria-label={`Change the payout schedule for ${row.name}`}
                                            >
                                                <CalendarClock className="h-3.5 w-3.5" />
                                                Schedule
                                            </Button>
                                        )}
                                        {hold ? (
                                            <Button size="sm" variant="outline" className="h-10 gap-1.5" disabled={confirmingId === row._id} onClick={() => confirmAccount(row)}>
                                                {confirmingId === row._id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                                                Confirm account
                                            </Button>
                                        ) : blocked ? (
                                            <span className="text-xs text-muted-foreground">{blocked}</span>
                                        ) : (
                                            <Button size="sm" className="h-10 gap-1.5" disabled={sendingId === row._id} onClick={() => sendPayout(row)}>
                                                {sendingId === row._id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                                                Send
                                            </Button>
                                        )}
                                    </div>
                                </li>
                            )
                        })}
                    </ul>
                )}
            </Card>

            {/* Online plan buying (2026-11-28): off until a super admin turns it on */}
            <PlanBuyingCard />

            {/* Invoice texts (2026-12-10): off until a super admin turns them on */}
            <InvoiceTextsCard />

            {/* The day plan limits start (2026-11-27) */}
            <PlanLimitsStartCard />

            {/* Suprah's fee and payment limit */}
            <Card className="space-y-4 p-4 sm:p-5">
                <div>
                    <h2 className="text-base font-semibold">Fee and payment limit</h2>
                    <p className="text-sm text-muted-foreground">Apply to every dealership. Each invoice keeps the fee from when it was made.</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="space-y-1.5">
                        <Label htmlFor="suprahpay-fee">Suprah&apos;s fee (%)</Label>
                        <Input id="suprahpay-fee" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} />
                        <p className="text-xs text-muted-foreground">Taken from what Suprah pays the dealership. Stripe charges its card fees to Suprah, so set the fee at or above Stripe&apos;s rate to cover them.</p>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="suprahpay-fee-fixed">Fixed fee per payment ($)</Label>
                        <Input
                            id="suprahpay-fee-fixed"
                            inputMode="decimal"
                            placeholder="0.00"
                            value={fixedFee}
                            onChange={(e) => setFixedFee(e.target.value)}
                        />
                        <p className="text-xs text-muted-foreground">Added to the percentage on each card payment, for example 2.9% + $0.30. A payment refunded in full has no fee.</p>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="suprahpay-limit">Largest payment ($)</Label>
                        <Input id="suprahpay-limit" inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} />
                        <p className="text-xs text-muted-foreground">The most a customer can pay online at once (Stripe&apos;s limit is $999,999.99).</p>
                    </div>
                </div>
                {feeExample && (
                    <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                        On a $100.00 card payment, Suprah keeps{" "}
                        <span className="font-medium text-foreground tabular-nums">{formatCurrency(feeExample.fee)}</span> and the dealership gets{" "}
                        <span className="font-medium text-foreground tabular-nums">{formatCurrency(feeExample.share)}</span>.
                    </p>
                )}
                {settingsError && <p role="alert" className="text-sm text-destructive">{settingsError}</p>}
                <Button onClick={saveSettings} disabled={savingSettings || !settingsQuery.data} className="gap-1.5">
                    {savingSettings && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Save
                </Button>
            </Card>

            {/* SuprahPay per dealership */}
            <Card className="space-y-4 p-4 sm:p-5">
                <div>
                    <h2 className="text-base font-semibold">Dealerships</h2>
                    <p className="text-sm text-muted-foreground">
                        Turn SuprahPay on for a dealership when it&apos;s ready. Suprah Origin dealerships have it until it&apos;s turned off.
                    </p>
                </div>
                {dealershipsQuery.isError ? (
                    <p role="alert" className="text-sm text-destructive">The dealerships couldn&apos;t be loaded. Refresh to try again.</p>
                ) : !dealershipsQuery.data ? (
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading dealerships" />
                ) : (
                    <ul className="divide-y divide-border">
                        {dealershipsQuery.data.map((row) => (
                            <li key={row._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                                <div className="min-w-0 flex-1 basis-56">
                                    <p className="font-medium [overflow-wrap:anywhere]">{row.name}</p>
                                    <p className="text-xs text-muted-foreground">
                                        {(row.tier && TIER_NAMES[row.tier]) || "No plan"}
                                        {row.switchSet ? "" : " · follows the plan"}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Badge variant={row.suprahPayOn ? "default" : "secondary"}>{row.suprahPayOn ? "On" : "Off"}</Badge>
                                    <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
                                        <Switch
                                            checked={row.suprahPayOn}
                                            disabled={switchingId === row._id}
                                            onCheckedChange={(checked) => setSuprahPay(row, checked)}
                                            aria-label={`SuprahPay for ${row.name}`}
                                        />
                                    </label>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </Card>

            {/* Recent payouts */}
            <Card className="space-y-4 p-4 sm:p-5">
                <h2 className="text-base font-semibold">Recent payouts</h2>
                {!payouts ? null : payouts.history.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No payouts yet.</p>
                ) : (
                    <ul className="divide-y divide-border">
                        {payouts.history.map((record) => (
                            <li key={record._id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                                <div className="min-w-0 flex-1 basis-56">
                                    <p className="font-medium [overflow-wrap:anywhere]">{record.organizationName || "Dealership"}</p>
                                    <p className="text-xs text-muted-foreground">
                                        {fmtDateMDT(record.sentAt ?? record.createdAt)} · {record.paymentCount} payment{record.paymentCount === 1 ? "" : "s"}
                                    </p>
                                    {record.failureReason && (
                                        <p className="mt-1 text-xs text-destructive [overflow-wrap:anywhere]">{record.failureReason}</p>
                                    )}
                                </div>
                                <div className="flex flex-wrap items-center gap-3">
                                    <span className="font-mono font-semibold tabular-nums">{formatCurrency(record.amount)}</span>
                                    <Badge variant={record.status === "sent" ? "default" : record.status === "failed" ? "destructive" : "secondary"}>
                                        {record.status === "sent" ? "Sent" : record.status === "failed" ? "Not sent" : "Sending"}
                                    </Badge>
                                    {record.status === "sending" && (
                                        <Button size="sm" variant="outline" className="h-10" disabled={checkingId === record._id} onClick={() => checkPayout(record)}>
                                            {checkingId === record._id && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Check again
                                        </Button>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </Card>

            <AlertComponent />
            <PayoutScheduleDialog dealership={scheduleDealership} onClose={() => setScheduleRow(null)} onSaved={refresh} />
        </div>
    )
}
