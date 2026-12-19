"use client";

import * as React from "react";
import Link from "next/link";
import { useAuth } from "@/providers/AuthProvider";
import { apiClient } from "@/lib/api-client";
import { BalanceCard } from "@/components/billing/BalanceCard";
import { SuprahPaySettingsPanel } from "@/components/billing/SuprahPaySettingsPanel";
import { SuprahBillsCard } from "@/components/billing/SuprahBillsCard";
import {
  useDealershipPayouts,
  usePayoutAccount,
  useRefreshSuprahPay,
  useSuprahPaySettings,
} from "@/hooks/useSuprahPay";
import { Payment, PaymentStats } from "@/types/billing";
import {
  T, FONT, numeric, GlobalStyle, Wordmark, Card, SectionLabel,
  Skeleton, StatusBadge, StatCard, IconBadge,
} from "@/components/billing/ui";
import {
  Activity, ArrowRight, CreditCard, Users, AlertCircle, Wallet,
  TrendingUp, Clock, Receipt, Banknote, Sparkles,
} from "lucide-react";
import { formatCurrency } from "@/lib/suprahpay-money";
import { payoutDayLabel } from "@/lib/payout-schedule";
import { disputeLabel, isPartlyRefunded } from "@/lib/payment-refunds";
import { toast } from "sonner";
import { useSuprahPayLiveRefresh } from "@/hooks/useSuprahPayLiveRefresh";

// 2026-11-21: the dealership business wallet (Wise, Send, Receive) is not part
// of the launch (decision A1); its code stays in components/billing for later.
// Suprah keeps card payments and pays each dealership on its payout schedule (decision A4, Phase 3 2026-12-01).

function TxRow({ payment, hidden }: { payment: Payment; hidden: boolean }) {
  const credit = payment.status === "succeeded";
  return (
    <div style={{ display: "grid", gridTemplateColumns: "auto 1fr auto", alignItems: "center",
      gap: 12, padding: "12px 8px", borderBottom: `1px solid ${T.border}` }}>
      <div style={{ width: 38, height: 38, borderRadius: 11, background: credit ? T.successBg : T.surfaceAlt,
        display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontFamily: FONT,
        fontWeight: 700, fontSize: 14, color: credit ? T.success : T.textSub }}>
        {(payment.customerName?.[0] ?? "?").toUpperCase()}
      </div>
      <div style={{ minWidth: 0 }}>
        <p style={{ fontSize: 13.5, fontWeight: 600, color: T.text, margin: 0,
          overflowWrap: "anywhere" }}>{payment.customerName}</p>
        <p style={{ fontSize: 12, color: T.textMute, margin: "2px 0 0", overflowWrap: "anywhere" }}>
          {payment.invoiceNumber ? `#${payment.invoiceNumber}` : payment.description}
        </p>
      </div>
      <div style={{ textAlign: "right" }}>
        <p style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: 0, ...numeric }}>
          {hidden ? "$ •••••" : formatCurrency(payment.amount)}
        </p>
        <div style={{ marginTop: 4 }}>
          {/* Disputed, Dispute lost and Partly refunded show here too (2026-12-02). */}
          <StatusBadge status={payment.status} partlyRefunded={isPartlyRefunded(payment)} dispute={disputeLabel(payment)} />
        </div>
      </div>
    </div>
  );
}

/* ── Nav card (unchanged) ─────────────────────────────────────────────────── */
function NavCard({ href, icon, title, desc, badge, color, bg }: {
  href: string; icon: React.ElementType; title: string; desc: string;
  badge?: number; color: string; bg: string;
}) {
  return (
    <Link href={href} style={{ textDecoration: "none" }}>
      <Card pad="16px 18px" style={{ display: "flex", alignItems: "center", gap: 14, cursor: "pointer" }}>
        <IconBadge icon={icon} color={color} bg={bg} size={40} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 14, fontWeight: 600, color: T.text, margin: 0 }}>{title}</p>
          <p style={{ fontSize: 12, color: T.textSub, margin: "3px 0 0", lineHeight: 1.4 }}>{desc}</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          {badge !== undefined && badge > 0 && (
            <span style={{ fontSize: 11, fontWeight: 700, background: T.warningBg, color: T.warning,
              borderRadius: 8, padding: "2px 8px", ...numeric }}>{badge}</span>
          )}
          <ArrowRight style={{ width: 14, height: 14, color: T.textMute }} />
        </div>
      </Card>
    </Link>
  );
}

/* ── Inner dashboard (lives inside LinkedAccountProvider) ─────────────────── */
function BillingDashboardInner() {
  const { getToken } = useAuth();
  const settingsQuery = useSuprahPaySettings();
  const settings = settingsQuery.data;
  const payoutsQuery = useDealershipPayouts();
  const payouts = payoutsQuery.data;
  const accountQuery = usePayoutAccount();
  const refreshSuprahPay = useRefreshSuprahPay();

  const [stats, setStats] = React.useState<PaymentStats | null>(null);
  const [recentPayments, setRecentPayments] = React.useState<Payment[]>([]);
  const [allPayments, setAllPayments] = React.useState<Payment[]>([]);
  const [pendingCount, setPendingCount] = React.useState(0);
  const [statsError, setStatsError] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(true);
  const [hidden] = React.useState(false);


  const extractPayments = React.useCallback((payload: unknown): Payment[] => {
    if (Array.isArray(payload)) return payload as Payment[];
    const body = (payload ?? {}) as { data?: unknown; payments?: unknown };
    const data = body.data as { payments?: unknown } | unknown[] | undefined;
    if (Array.isArray(data)) return data as Payment[];
    if (data && Array.isArray(data.payments)) return data.payments as Payment[];
    if (Array.isArray(body.payments)) return body.payments as Payment[];
    return [];
  }, []);

  const normalizeStats = React.useCallback((raw: unknown): PaymentStats | null => {
    if (!raw || typeof raw !== "object") return null;
    const stats = raw as Partial<Record<keyof PaymentStats, unknown>>;
    if (stats.byStatus && typeof stats.byStatus === "object") {
      return {
        byStatus: stats.byStatus as PaymentStats["byStatus"],
        totalCount: Number(stats.totalCount ?? 0),
        totalRevenue: Number(stats.totalRevenue ?? 0),
        pendingAmount: Number(stats.pendingAmount ?? 0),
      };
    }
    return null;
  }, []);

  const load = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const token = await getToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const [paymentsRes, statsRes, pendingRes] = await Promise.allSettled([
        apiClient.get("/api/payments", { headers, params: { limit: "6" } }),
        apiClient.get("/api/payments/stats", { headers }),
        apiClient.get("/api/payments/pending", { headers }),
      ]);

      const loaded = paymentsRes.status === "fulfilled" ? extractPayments(paymentsRes.value.data) : [];
      const loadedPending = pendingRes.status === "fulfilled" ? extractPayments(pendingRes.value.data) : [];

      const uniq = new Map<string, Payment>();
      [...loaded, ...loadedPending].forEach((p) => { if (p?._id) uniq.set(p._id, p); });
      const merged = Array.from(uniq.values()).sort(
        (a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
      );

      setAllPayments(merged);
      setRecentPayments(merged.slice(0, 6));

      // Totals come only from the server (2026-11-23). Working them out from the
      // few payments loaded here used to show wrong totals as if they were real.
      const freshStats = statsRes.status === "fulfilled" ? normalizeStats(statsRes.value.data?.data) : null;
      setStats(freshStats);
      setStatsError(!freshStats);

      // Every invoice still waiting for payment: the server's Awaiting payment list.
      setPendingCount(pendingRes.status === "fulfilled" ? loadedPending.length : 0);
    } catch (e) {
      console.error(e);
      setStatsError(true);
    } finally {
      setIsLoading(false);
    }
  }, [extractPayments, getToken, normalizeStats]);

  React.useEffect(() => { load(); }, [load]);
  // Paid, refunded, disputed or cancelled elsewhere: reload by itself (2026-12-02).
  useSuprahPayLiveRefresh(load);

  // Back from Stripe's payout account setup: refresh and say what happened.
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const back = params.get("payoutAccount");
    if (!back) return;
    refreshSuprahPay();
    if (back === "done") toast.success("Payout account details sent to Stripe", { description: "Stripe may take a moment to check them." });
    params.delete("payoutAccount");
    const rest = params.toString();
    window.history.replaceState({}, "", window.location.pathname + (rest ? `?${rest}` : ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const thisWeek = payouts?.thisWeek;
  // The dealership's payout days (2026-12-01): weekly on Mondays unless Suprah set another schedule.
  const payoutSchedule = payouts?.schedule;
  const scheduleWords = payoutSchedule
    ? `${payoutSchedule.label.charAt(0).toLowerCase()}${payoutSchedule.label.slice(1)}`
    : "on your payout days";
  // Ready only once Suprah has confirmed a new or replaced account (2026-11-23).
  const accountReady = !!accountQuery.data?.ready && !accountQuery.data?.awaitingConfirmation;
  const balanceNote = !payouts
    ? undefined
    : payouts.payoutAccountConnected
      ? `Card payments, less Suprah's fee and any refunds. Suprah sends it to your payout account ${scheduleWords} once it's approved.`
      : `Card payments, less Suprah's fee and any refunds. Set up your payout account below so Suprah can send it to your bank ${scheduleWords}.`;
  const payoutLine = !thisWeek
    ? null
    : thisWeek.amount > 0
      ? `Ready for your next payout: ${formatCurrency(thisWeek.amount)}${thisWeek.heldCount ? ` · ${thisWeek.heldCount} on hold for a card dispute` : ""}`
      : payoutSchedule
        ? `Next payout day: ${payoutDayLabel(payoutSchedule.nextPayoutDay)}${thisWeek.heldCount ? ` · ${thisWeek.heldCount} on hold for a card dispute` : ""}`
        : `Next payout: ${formatCurrency(thisWeek.amount)}${thisWeek.heldCount ? ` · ${thisWeek.heldCount} on hold for a card dispute` : ""}`;

  const failed = stats?.byStatus?.failed;
  // Every invoice still waiting for payment (not paid, failed, or payment
  // started), the same invoices the pending amount adds up (2026-11-23).
  const awaitingCount =
    (stats?.byStatus?.pending?.count ?? 0) + (failed?.count ?? 0) + (stats?.byStatus?.processing?.count ?? 0);
  const hasAnyData = (stats?.totalCount ?? 0) > 0 || allPayments.length > 0 || pendingCount > 0;

  // Totals that couldn't be loaded show "—", never a made-up number.
  const metric = (value: string) => (statsError ? "—" : value);
  const metrics = [
    { label: "Total received", value: metric(formatCurrency(stats?.totalRevenue ?? 0)),
      hint: statsError ? "couldn't load" : `${stats?.byStatus?.succeeded?.count ?? 0} settled`, icon: TrendingUp, color: T.success, bg: T.successBg },
    { label: "Pending amount", value: metric(formatCurrency(stats?.pendingAmount ?? 0)),
      hint: statsError ? "couldn't load" : `${awaitingCount} invoices`, icon: Clock, color: T.warning, bg: T.warningBg },
    { label: "Transactions", value: metric(String(stats?.totalCount ?? 0)),
      hint: statsError ? "couldn't load" : "all time", icon: Receipt, color: T.info, bg: T.infoBg },
    { label: "Failed", value: metric(String(failed?.count ?? 0)),
      hint: statsError ? "couldn't load" : "need review", icon: AlertCircle, color: T.danger, bg: T.dangerBg },
  ];

  return (
    <>
      <GlobalStyle />
      <div style={{ background: T.bg, minHeight: "100%", fontFamily: FONT }}>
        <div style={{ maxWidth: 1180, margin: "0 auto", padding: "20px 16px 64px" }}>
          {/* Header */}
          <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between",
            marginBottom: 24, gap: 16, flexWrap: "wrap", animation: "spy-fade-up 0.35s ease both" }}>
            <div>
              <Wordmark size={26} />
              <p style={{ fontSize: 13, color: T.textSub, margin: "6px 0 0" }}>Payment dashboard</p>
            </div>
            <Link href="/billing/payments" style={{ display: "inline-flex", alignItems: "center", gap: 8,
              fontSize: 13, fontWeight: 600, color: T.brand, textDecoration: "none", padding: "9px 16px",
              borderRadius: 12, background: T.brandSoft, border: `1px solid ${T.brandBorder}` }}>
              <Activity style={{ width: 14, height: 14 }} /> All payments
              <ArrowRight style={{ width: 13, height: 13 }} />
            </Link>
          </header>

          {settings && !settings.enabled && (
            <Card pad="16px 18px" style={{ marginBottom: 18, borderColor: T.brandBorder, background: T.brandSofter }}>
              <p role="status" style={{ fontSize: 15, fontWeight: 700, color: T.text, margin: 0 }}>SuprahPay is coming soon for your dealership</p>
              <p style={{ fontSize: 13, color: T.textSub, margin: "4px 0 0", lineHeight: 1.5 }}>
                Payment requests and card payments open once Suprah turns SuprahPay on for you. Ask your Suprah contact if you&apos;d like it sooner.
              </p>
            </Card>
          )}

          {statsError && !isLoading && (
            <Card pad="14px 18px" style={{ marginBottom: 18, borderColor: T.danger, background: T.dangerBg }}>
              <p role="status" style={{ fontSize: 13.5, fontWeight: 600, color: T.text, margin: 0, lineHeight: 1.5 }}>
                The payment totals couldn&apos;t be loaded, so they show &ldquo;—&rdquo;. Refresh the page to try again.
              </p>
            </Card>
          )}

          {/* Hero balance + metrics */}
          <div className="spy-hero-grid" style={{ display: "grid",
            gridTemplateColumns: "minmax(0, 1.05fr) minmax(0, 1fr)", gap: 18, marginBottom: 18,
            alignItems: "stretch", animation: "spy-fade-up 0.35s ease 0.04s both" }}>
            <BalanceCard
              balance={payouts?.balance.amount ?? 0}
              isLoading={isLoading || payoutsQuery.isLoading}
              stats={stats}
              balanceNote={payoutsQuery.isError ? "The balance couldn't be loaded. Refresh to try again." : balanceNote}
              footerLeft={payoutLine}
              footerRight={
                accountQuery.data
                  ? accountReady
                    ? "Payout account ready"
                    : accountQuery.data.ready && accountQuery.data.awaitingConfirmation
                      ? "Payout account: Suprah is checking it"
                      : accountQuery.data.connected ? "Payout account not finished" : "No payout account yet"
                  : null
              }
            />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {metrics.map((m) => (
                <StatCard key={m.label} label={m.label} value={m.value} hint={m.hint}
                  icon={m.icon} color={m.color} bg={m.bg} loading={isLoading} />
              ))}
            </div>
          </div>

          {/* Recent activity */}
          <section style={{ marginBottom: 18, animation: "spy-fade-up 0.35s ease 0.08s both" }}>
            <Card pad={0}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: "16px 20px", borderBottom: `1px solid ${T.border}` }}>
                <p style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: 0 }}>Recent activity</p>
                <Link href="/billing/payments" style={{ fontSize: 13, fontWeight: 600, color: T.brand, textDecoration: "none" }}>
                  View all →
                </Link>
              </div>
              <div style={{ padding: "6px 12px" }}>
                {isLoading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 12,
                      padding: "12px 8px", borderBottom: `1px solid ${T.border}` }}>
                      <Skeleton w={38} h={38} r={11} />
                      <div style={{ flex: 1 }}>
                        <Skeleton w="45%" h={12} />
                        <div style={{ marginTop: 6 }}><Skeleton w="28%" h={10} /></div>
                      </div>
                    </div>
                  ))
                ) : recentPayments.length === 0 ? (
                  <div style={{ padding: "40px 20px", textAlign: "center" }}>
                    <Wallet style={{ width: 28, height: 28, color: T.textMute, margin: "0 auto 10px", display: "block" }} />
                    <p style={{ fontSize: 13.5, color: T.textSub, fontWeight: 600, margin: 0 }}>
                      {hasAnyData ? "Syncing recent records…" : "No transactions yet"}
                    </p>
                  </div>
                ) : (
                  recentPayments.map((p) => <TxRow key={p._id} payment={p} hidden={hidden} />)
                )}
              </div>
            </Card>
          </section>

          {/* Bills from Suprah: the driver's pay on the dealership's own loads (2026-11-25) */}
          {settings?.enabled && (
            <section style={{ marginBottom: 18 }}>
              <React.Suspense fallback={null}>
                <SuprahBillsCard canPay={!!settings.canManagePayments} />
              </React.Suspense>
            </section>
          )}

          {settings?.canManagePayments && (
            <section style={{ marginBottom: 18 }}>
              <SectionLabel>Grok access</SectionLabel>
              <NavCard href="/billing/grok" icon={Sparkles} title="Grok"
                desc="Choose who can turn Grok on in a channel, and set the webhook." color={T.violet} bg={T.violetBg} />
            </section>
          )}

          {/* SuprahPay settings and payout account */}
          {settings && (
            <section style={{ marginBottom: 18, animation: "spy-fade-up 0.35s ease 0.10s both" }}>
              <SuprahPaySettingsPanel settings={settings} payoutAccount={accountQuery.data} onSaved={refreshSuprahPay} />
            </section>
          )}

          {/* Payouts from Suprah */}
          {payouts && payouts.history.length > 0 && (
            <section style={{ marginBottom: 24, animation: "spy-fade-up 0.35s ease 0.11s both" }}>
              <SectionLabel>Payouts from Suprah</SectionLabel>
              <Card pad="4px 16px">
                <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                  {payouts.history.slice(0, 8).map((p) => (
                    <li key={p._id} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "4px 12px",
                      padding: "12px 0", borderBottom: `1px solid ${T.border}` }}>
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 13.5, fontWeight: 600, color: T.text }}>
                          {p.status === "sent" ? "Sent" : p.status === "sending" ? "Being sent" : "Not sent"}
                          {" · "}{new Date(p.sentAt ?? p.createdAt).toLocaleDateString()}
                        </span>
                        <span style={{ display: "block", fontSize: 12, color: T.textSub }}>
                          {p.paymentCount} card payment{p.paymentCount === 1 ? "" : "s"} · Suprah&apos;s fee {formatCurrency(p.suprahFee)}
                          {p.adjustments ? ` · refunds and disputes ${formatCurrency(p.adjustments)}` : ""}
                        </span>
                      </span>
                      <span style={{ fontSize: 14, fontWeight: 700, color: p.status === "failed" ? T.textMute : T.text, ...numeric }}>
                        {formatCurrency(p.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          )}

          {/* Quick access (unchanged) */}
          <section style={{ animation: "spy-fade-up 0.35s ease 0.12s both" }}>
            <SectionLabel>Quick access</SectionLabel>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
              <NavCard href="/billing/payments" icon={CreditCard} title="Payments"
                desc="Invoices & billing history" color={T.brand} bg={T.brandSoft} />
              <NavCard href="/billing/driver-payouts" icon={Users} title="Driver payouts"
                desc="Manage driver payments" color={T.success} bg={T.successBg} />
              <NavCard href="/billing/awaiting-payment" icon={Banknote} title="Awaiting payment"
                desc="Outstanding invoices" badge={pendingCount} color={T.warning} bg={T.warningBg} />
              <NavCard href="/billing/my-payments" icon={Wallet} title="My payments"
                desc="Personal invoices" color={T.info} bg={T.infoBg} />
            </div>
          </section>

          <footer style={{ marginTop: 36, paddingTop: 20, borderTop: `1px solid ${T.border}`, textAlign: "center" }}>
            <p style={{ fontSize: 12.5, color: T.textMute, margin: 0 }}>
              © {new Date().getFullYear()} SuprahPay. All rights reserved.
            </p>
          </footer>
        </div>
      </div>

      <style>{`@media (max-width: 820px){.spy-hero-grid{grid-template-columns:1fr !important;}}`}</style>

    </>
  );
}

export default function BillingDashboard() {
  return <BillingDashboardInner />;
}