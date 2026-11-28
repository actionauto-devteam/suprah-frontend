"use client";

/**
 * The Subscription page. Since 2026-11-27 the dealership's owner and admins
 * buy, upgrade, downgrade or cancel its plan here, paid monthly by card on
 * Stripe's secure page. Picking a plan card asks first; after Stripe's page a
 * result screen says whether it was paid, with a button back here. The plan
 * only changes on what Suprah's server hears from Stripe. Until a super admin
 * turns on online plan buying (2026-11-28), the page says it isn't open yet.
 */
import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CreditCard,
  Check,
  Info,
  Loader2,
  Lock,
  RefreshCw,
  Users,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useOrg } from "@/hooks/useOrg";
import { apiClient } from "@/lib/api-client";
import { toast } from "@/lib/readable-toast";
import { userErrorMessage } from "@/lib/user-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PaymentResultDialog, type PaymentResultState } from "@/components/billing/PaymentResultDialog";
import { cn } from "@/lib/utils";
import {
  SUBSCRIPTION_TIERS,
  FEATURE_MATRIX,
  getTierDefinition,
  SubscriptionTierId,
  FeatureValue,
} from "@/data/subscriptionTiers";
import {
  PLAN_BUYING_CLOSED,
  PLAN_MANAGERS_ONLY,
  cardText,
  checkoutSessionIdFrom,
  planActionFor,
  planButtonLabel,
  planDate,
  overPlan,
  planMoney,
  usedOf,
  type PlanAction,
  type PlanPreview,
  type PlanView,
} from "@/lib/plan-billing";

const ACCENT_STYLES: Record<string, { icon: string; ring: string; badge: string; bar: string }> = {
  zinc: {
    icon: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-400",
    ring: "ring-zinc-500/20",
    badge: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-400",
    bar: "bg-zinc-400/60",
  },
  blue: {
    icon: "bg-blue-500/10 text-blue-600",
    ring: "ring-blue-500/30",
    badge: "bg-blue-500/10 text-blue-600",
    bar: "bg-linear-to-r from-blue-500 to-blue-400",
  },
  violet: {
    icon: "bg-violet-500/10 text-violet-600",
    ring: "ring-violet-500/30",
    badge: "bg-violet-500/10 text-violet-600",
    bar: "bg-linear-to-r from-violet-500 to-violet-400",
  },
  emerald: {
    icon: "bg-emerald-500/10 text-emerald-600",
    ring: "ring-emerald-500/30",
    badge: "bg-emerald-500/10 text-emerald-600",
    bar: "bg-linear-to-r from-emerald-500 to-emerald-400",
  },
  amber: {
    icon: "bg-amber-500/10 text-amber-600",
    ring: "ring-amber-500/30",
    badge: "bg-amber-500/10 text-amber-600",
    bar: "bg-linear-to-r from-amber-500 to-amber-400",
  },
};

const ACTIONABLE = new Set<PlanAction["kind"]>(["subscribe", "upgrade", "downgrade", "cancel", "keep"]);
const PLAN_QUERY_KEY = ["subscription-plan"] as const;

/** A plan's value for one feature: a tick, a dash, or a short text. Screen readers hear "Included" / "Not included". */
function renderFeatureValue(value: FeatureValue, centered: boolean) {
  if (typeof value === "boolean") {
    return value ? (
      <>
        <Check aria-hidden="true" className={cn("size-4 text-emerald-500", centered && "mx-auto")} />
        <span className="sr-only">Included</span>
      </>
    ) : (
      <>
        <span aria-hidden="true" className={cn("text-muted-foreground", centered && "mx-auto block text-center")}>
          —
        </span>
        <span className="sr-only">Not included</span>
      </>
    );
  }
  return <span className="text-xs font-semibold text-foreground/80 wrap-break-word">{value}</span>;
}

/** The address Stripe gave, only if it's a secure web address. */
function stripeUrlFrom(data: unknown): string | null {
  const url = (data as { data?: { url?: unknown } })?.data?.url;
  return typeof url === "string" && url.startsWith("https://") ? url : null;
}

function SubscriptionPlansView() {
  const { organization, isLoaded } = useOrg();
  const router = useRouter();
  const params = useSearchParams();
  const queryClient = useQueryClient();

  const plan = useQuery({
    queryKey: [...PLAN_QUERY_KEY, organization?._id],
    queryFn: async () => (await apiClient.get("/api/payments/plan")).data?.data as PlanView,
    enabled: isLoaded && !!organization,
    staleTime: 30_000,
    retry: 1,
  });
  const view = plan.data ?? null;

  const [pending, setPending] = React.useState<PlanAction | null>(null);
  const [working, setWorking] = React.useState(false);
  const [preview, setPreview] = React.useState<{ loading: boolean; data?: PlanPreview; error?: string } | null>(null);
  const [result, setResult] = React.useState<{ state: PaymentResultState; message: string; title?: string } | null>(null);
  const [cardBusy, setCardBusy] = React.useState(false);

  const refresh = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: PLAN_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: ["org-context"] });
    void queryClient.invalidateQueries({ queryKey: ["organization"] });
    void queryClient.invalidateQueries({ queryKey: ["plan-access"] });
  }, [queryClient]);

  const currentTierId: SubscriptionTierId = (view?.tier ?? organization?.subscription?.tier ?? "suprah_go") as SubscriptionTierId;
  const currentTier = getTierDefinition(currentTierId);
  const isOnOrigin = currentTierId === "suprah_origin";
  // Seats are counted by the server, one per person (2026-11-27).
  const limits = view?.limits ?? null;
  const seatsUsed = limits ? limits.seats.used : organization?.members?.length ?? 0;
  const seatLimit = limits ? limits.seats.limit : view ? view.seatLimit : organization?.subscription?.seatLimit ?? currentTier.seatLimit;
  const priceOf = (id: SubscriptionTierId) => view?.plans.find((p) => p.id === id)?.price ?? getTierDefinition(id).price;
  const nameOf = (id: SubscriptionTierId) => getTierDefinition(id).name;

  const purchasableTiers = SUBSCRIPTION_TIERS.filter((t) => t.purchasable);
  const comparisonTiers = isOnOrigin
    ? [...purchasableTiers, getTierDefinition("suprah_origin")]
    : purchasableTiers;

  // ── Back from Stripe's page ──────────────────────────────────────────────
  React.useEffect(() => {
    const raw = params.get("plan_checkout");
    if (params.get("card") === "updated") {
      toast.success("Card saved", { description: "Stripe uses this card for your next monthly payment." });
      refresh();
      router.replace("/subscription");
      return;
    }
    if (!raw) return;
    let stopped = false;
    const notChecked = "We couldn't check the payment right now. If it went through, your plan changes on its own and your admins get a notice.";

    if (raw === "left") {
      setResult({ state: "processing", message: "Checking with Stripe." });
      void (async () => {
        try {
          const res = await apiClient.post("/api/payments/plan/checkout-leave");
          const outcome = (res.data as { data?: { result?: string } })?.data?.result;
          if (stopped) return;
          setResult(
            outcome === "succeeded"
              ? { state: "succeeded", message: "Your plan was paid a moment ago, so it's active now." }
              : { state: "not_paid", message: "You left Stripe's page without paying, so nothing was charged and your plan didn't change." },
          );
        } catch {
          if (!stopped) setResult({ state: "not_paid", message: "Nothing was charged and your plan didn't change." });
        }
      })();
      return () => {
        stopped = true;
      };
    }

    const sessionId = checkoutSessionIdFrom(raw);
    if (!sessionId) {
      router.replace("/subscription");
      return;
    }
    setResult({ state: "processing", message: "Stripe is confirming your payment. This takes a few seconds." });
    void (async () => {
      for (let attempt = 0; attempt < 15 && !stopped; attempt += 1) {
        try {
          const res = await apiClient.get(`/api/payments/plan/checkout/${encodeURIComponent(sessionId)}`);
          const data = (res.data as { data?: { result?: string; plan?: PlanView } })?.data;
          if (stopped) return;
          if (data?.result === "succeeded") {
            setResult({
              state: "succeeded",
              message: `Your dealership is now on ${data.plan?.tierName ?? "its new plan"}. It renews every month until you cancel.`,
            });
            return;
          }
          if (data?.result === "not_paid") {
            setResult({ state: "not_paid", message: "The payment didn't go through, so nothing was charged and your plan didn't change." });
            return;
          }
        } catch {
          if (!stopped) setResult({ state: "still_processing", title: "Couldn't check the payment", message: notChecked });
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
      if (!stopped) {
        setResult({
          state: "still_processing",
          message: "Stripe is still confirming your payment. Your plan changes as soon as it's confirmed, and your admins get a notice.",
        });
      }
    })();
    return () => {
      stopped = true;
    };
    // Runs when the page opens with Stripe's return link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const backToSubscription = () => {
    setResult(null);
    refresh();
    router.replace("/subscription");
  };

  // ── Picking a plan ───────────────────────────────────────────────────────
  const choose = (action: PlanAction) => {
    if (!ACTIONABLE.has(action.kind)) return;
    setPending(action);
    setPreview(null);
    if (action.kind === "upgrade") {
      setPreview({ loading: true });
      void apiClient
        .get("/api/payments/plan/preview", { params: { tier: action.tier } })
        .then((res) => setPreview({ loading: false, data: (res.data as { data?: PlanPreview })?.data }))
        .catch((error: unknown) => setPreview({ loading: false, error: userErrorMessage(error, "work out today's charge") }));
    }
  };

  const confirm = async () => {
    if (!pending) return;
    setWorking(true);
    try {
      if (pending.kind === "subscribe") {
        const res = await apiClient.post("/api/payments/plan/checkout", { tier: pending.tier });
        const url = stripeUrlFrom(res.data);
        if (!url) throw new Error("Stripe's payment page couldn't be opened. Please try again.");
        window.location.assign(url); // Stripe's own secure page
        return;
      }
      if (pending.kind === "upgrade") {
        const tierName = nameOf(pending.tier);
        setPending(null);
        setResult({ state: "processing", message: "Charging your card through Stripe." });
        try {
          await apiClient.post("/api/payments/plan/change", { tier: pending.tier });
          setResult({ state: "succeeded", message: `Your dealership is now on ${tierName}. You paid the difference for the rest of this month.` });
        } catch (error) {
          setResult({ state: "not_paid", message: userErrorMessage(error, "upgrade your plan") });
        }
        return;
      }
      if (pending.kind === "cancel") {
        await apiClient.post("/api/payments/plan/cancel");
        toast.success("Plan cancelled", { description: `You keep ${currentTier.name} until ${planDate(view?.renewsAt)}, then Suprah Go.` });
      } else if (pending.kind === "keep" || pending.kind === "downgrade") {
        // Keep the current plan, or a smaller one from the end of the paid month.
        await apiClient.post("/api/payments/plan/change", { tier: pending.tier });
        toast.success(pending.kind === "keep" ? "Plan kept" : "Plan change scheduled", {
          description:
            pending.kind === "keep"
              ? `Your dealership stays on ${currentTier.name}.`
              : `${nameOf(pending.tier)} starts on ${planDate(view?.renewsAt ?? view?.scheduledAt)}.`,
        });
      }
      setPending(null);
      refresh();
    } catch (error) {
      toast.error("Plan not changed", { description: userErrorMessage(error, "change your plan") });
      refresh();
    } finally {
      setWorking(false);
    }
  };

  const updateCard = async () => {
    setCardBusy(true);
    try {
      const url = stripeUrlFrom((await apiClient.post("/api/payments/plan/card")).data);
      if (!url) throw new Error("Stripe's card page couldn't be opened. Please try again.");
      window.location.assign(url);
    } catch (error) {
      toast.error("Card page not opened", { description: userErrorMessage(error, "open the card page") });
      setCardBusy(false);
    }
  };

  // ── What the confirm window says ─────────────────────────────────────────
  const confirmCopy = (() => {
    if (!pending) return null;
    if (pending.kind === "subscribe" && pending.samePlan) {
      const price = planMoney(priceOf(pending.tier));
      return {
        title: `Pay for ${nameOf(pending.tier)} by card?`,
        body: `Suprah set this plan for your dealership. To pay for it yourself, it's ${price} a month: you'll go to Stripe's secure page to pay by card, Apple Pay or Google Pay, and it renews every month until you cancel. If you go back without paying, nothing is charged and nothing changes.`,
        confirmLabel: "Proceed to payment",
      };
    }
    if (pending.kind === "subscribe") {
      const price = planMoney(priceOf(pending.tier));
      return {
        title: `Subscribe to ${nameOf(pending.tier)}?`,
        body: `${nameOf(pending.tier)} is ${price} a month. You'll go to Stripe's secure page to pay by card, Apple Pay or Google Pay, and it renews every month until you cancel. If you go back without paying, nothing is charged and your plan stays the same.`,
        confirmLabel: "Proceed to payment",
      };
    }
    if (pending.kind === "upgrade") {
      const monthly = planMoney(priceOf(pending.tier));
      const onCard = cardText(preview?.data?.card ?? view?.card);
      return {
        title: `Upgrade to ${nameOf(pending.tier)}?`,
        body: preview?.loading
          ? "Working out today's charge with Stripe."
          : preview?.error
            ? preview.error
            : `You'll pay ${planMoney(preview?.data?.dueNow ?? 0)} today on ${onCard} for the rest of this month, then ${monthly} a month from ${planDate(preview?.data?.renewsAt ?? view?.renewsAt)}. ${nameOf(pending.tier)} starts right away.`,
        confirmLabel: preview?.data ? `Upgrade and pay ${planMoney(preview.data.dueNow)}` : "Upgrade",
      };
    }
    if (pending.kind === "downgrade") {
      const starts = planDate(view?.renewsAt);
      return {
        title: `Switch to ${nameOf(pending.tier)}?`,
        body: `You keep ${currentTier.name} until ${starts}, since it's already paid. From then on you pay ${planMoney(priceOf(pending.tier))} a month. Nothing is charged today.`,
        confirmLabel: `Switch on ${starts}`,
      };
    }
    if (pending.kind === "cancel") {
      return {
        title: "Cancel your plan?",
        body: `You keep ${currentTier.name} until ${planDate(view?.renewsAt)}. After that your dealership moves to Suprah Go (free) and isn't charged again.`,
        confirmLabel: "Cancel plan",
      };
    }
    if (pending.kind === "keep") {
      return {
        title: `Keep ${nameOf(pending.tier)}?`,
        body: `This undoes the change waiting for ${planDate(view?.endsAt ?? view?.scheduledAt)}. Your plan keeps renewing at ${planMoney(priceOf(pending.tier))} a month.`,
        confirmLabel: `Keep ${nameOf(pending.tier)}`,
      };
    }
    return null;
  })();
  const confirmBlocked = pending?.kind === "upgrade" && (!!preview?.loading || !!preview?.error);

  // ── The "Your plan" line ─────────────────────────────────────────────────
  const statusLine = (() => {
    if (!view) return null;
    if (view.tier === "suprah_origin") return "Set by Suprah for its own dealership.";
    if (!view.billedByCard) {
      if (view.tier === "suprah_go") return "Free plan.";
      // Paying by card is offered only once online plan buying is on (2026-11-28).
      return view.buyingOpen === true ? "Set by Suprah. To pay for it yourself, pick it below and choose Pay by card." : "Set by Suprah.";
    }
    if (view.endsAt) return `Cancelled. You keep it until ${planDate(view.endsAt)}, then move to Suprah Go (free).`;
    if (view.scheduledTier) return `Switches to ${nameOf(view.scheduledTier)} on ${planDate(view.scheduledAt)}.`;
    return `Renews on ${planDate(view.renewsAt)}${view.card ? ` on ${cardText(view.card)}` : ""}.`;
  })();

  if (!isLoaded) {
    return (
      <div className="flex min-h-full items-center justify-center bg-background py-16">
        <Loader2 className="size-8 animate-spin text-primary" aria-label="Loading plans" />
      </div>
    );
  }

  // The page grows with its content and the app's main area scrolls it, on
  // phones and computers (2026-11-26: a fixed-height box with its own scroll
  // area cut the plans off with no way to scroll down).
  return (
    <div className="flex flex-col min-h-full bg-background animate-in fade-in duration-500">
      <header className="min-h-16 border-b flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 py-2.5 bg-card/50 backdrop-blur-md sticky top-0 z-10">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <CreditCard className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold tracking-tight uppercase">Subscription</h1>
            <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
              Plans &amp; Billing
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 flex-wrap min-w-0 max-w-full">
          <div className="flex items-center gap-2 min-w-0 max-w-full bg-secondary/50 px-3 py-1.5 rounded-2xl border border-secondary">
            <ShieldCheck className="size-3.5 text-primary shrink-0" aria-hidden="true" />
            <span className="text-[11px] font-black uppercase tracking-widest text-muted-foreground shrink-0">
              Plan:
            </span>
            <span className="text-xs font-black text-primary min-w-0 wrap-break-word">
              {currentTier.name}
            </span>
          </div>
          <div className="flex items-center gap-2 bg-secondary/50 px-3 py-1.5 rounded-2xl border border-secondary">
            <Users className="size-3.5 text-primary shrink-0" aria-hidden="true" />
            <span className="text-xs font-black text-primary">
              {seatsUsed} / {seatLimit ?? "∞"} seats
            </span>
          </div>
        </div>
      </header>

      {/* Sized by the width the page actually has (sidebar open or closed), not the screen. */}
      <div className="@container w-full p-4 sm:p-6 lg:p-8 xl:p-10 max-w-screen-2xl mx-auto space-y-8 lg:space-y-10">
        <div className="space-y-2">
          <h2 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tighter uppercase">
            Choose Your Plan
          </h2>
          <p className="text-sm text-muted-foreground font-medium max-w-2xl">
            Every plan unlocks more of the Suprah platform for your dealership — from Autrix AI to
            full storefront tools for your customers. Prices are per organization, billed monthly.
          </p>
        </div>

        {/* Your plan: what it is, when it renews or ends, and the owner's and admins' buttons. */}
        <Card className="overflow-hidden">
          <CardContent className="p-5 sm:p-6 space-y-3">
            {plan.isLoading ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading your plan
              </p>
            ) : plan.isError || !view ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground wrap-break-word">Your plan couldn&apos;t be loaded. Try again in a moment.</p>
                <Button variant="outline" className="min-h-11" onClick={() => void plan.refetch()}>
                  <RefreshCw className="size-4" aria-hidden="true" /> Try again
                </Button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">Your plan</p>
                    <p className="text-lg font-black tracking-tight wrap-break-word">
                      {view.tierName}
                      {view.tier !== "suprah_origin" ? ` · ${planMoney(priceOf(view.tier as SubscriptionTierId))} a month` : ""}
                    </p>
                    <p className="text-sm text-muted-foreground wrap-break-word">{statusLine}</p>
                  </div>
                  {view.canManage && view.billedByCard && (
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" className="min-h-11" onClick={() => void updateCard()} disabled={cardBusy}>
                        {cardBusy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <CreditCard className="size-4" aria-hidden="true" />}
                        Update card
                      </Button>
                      {view.endsAt || view.scheduledTier ? (
                        <Button className="min-h-11" onClick={() => choose({ kind: "keep", tier: view.tier })}>
                          Keep {view.tierName}
                        </Button>
                      ) : (
                        <Button variant="outline" className="min-h-11" onClick={() => choose({ kind: "cancel" })}>
                          Cancel plan
                        </Button>
                      )}
                    </div>
                  )}
                </div>
                {limits && (
                  <div className="grid gap-3 border-t border-border/60 pt-3 sm:grid-cols-2">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">Seats used</p>
                      <p className="text-base font-bold">{usedOf(limits.seats.used, limits.seats.limit)}</p>
                      <p className="text-xs text-muted-foreground wrap-break-word">
                        Staff, the owner and invites still waiting. Someone with both a website and a CRM account counts once; drivers and customers never count.
                      </p>
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">Locations</p>
                      <p className="text-base font-bold">{usedOf(limits.locations.used, limits.locations.limit)}</p>
                    </div>
                    {limits.leads && (
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">Active leads</p>
                        <p className="text-base font-bold">{usedOf(limits.leads.used, limits.leads.limit)}</p>
                        <p className="text-xs text-muted-foreground wrap-break-word">
                          Leads still being worked. Customers&apos; inquiries always come in; only adding a lead by hand stops at the limit.
                        </p>
                      </div>
                    )}
                    {limits.listings && (
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">Cars shown in Shop</p>
                        <p className="text-base font-bold">
                          {limits.listings.shown} of {limits.listings.ready} ready for sale
                        </p>
                        <p className="text-xs text-muted-foreground wrap-break-word">
                          {limits.listings.limit === null
                            ? "Every car ready for sale shows to customers."
                            : limits.active
                              ? `Your plan shows up to ${limits.listings.limit}: the ones listed longest. The rest wait and show as listed cars sell or are removed.`
                              : `Every car shows for now. Once plan limits start, your plan shows up to ${limits.listings.limit}: the ones listed longest, and the rest wait.`}
                        </p>
                      </div>
                    )}
                    {limits.projects && (
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">Projects</p>
                        <p className="text-base font-bold">{usedOf(limits.projects.used, limits.projects.limit)}</p>
                        <p className="text-xs text-muted-foreground wrap-break-word">Project groups in Project Management.</p>
                      </div>
                    )}
                    {limits.channels && (
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">Suprah Space channels</p>
                        <p className="text-base font-bold">{usedOf(limits.channels.used, limits.channels.limit)}</p>
                        <p className="text-xs text-muted-foreground wrap-break-word">Group chats your staff made. Direct messages aren&apos;t limited.</p>
                      </div>
                    )}
                    {overPlan(limits) && (
                      <p className="text-sm text-amber-800 dark:text-amber-300 wrap-break-word sm:col-span-2">
                        Your dealership has more than this plan allows. Everyone and everything already there keeps working, but no one new (and no new location, lead added by hand, project or channel) can be added past the limit until you remove some or upgrade.
                      </p>
                    )}
                    {limits.lockedFeatures.length > 0 && (
                      <p className="text-sm text-muted-foreground wrap-break-word sm:col-span-2">
                        Not on your plan: {limits.lockedFeatures.map((f) => f.label).join(", ")}.
                      </p>
                    )}
                  </div>
                )}
                {view.paymentFailedAt && (
                  <div role="alert" className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 wrap-break-word">
                      Your monthly payment didn&apos;t go through on {planDate(view.paymentFailedAt)}. Update your card; Stripe will try again. If it keeps failing for about two weeks, your dealership moves to Suprah Go.
                    </span>
                  </div>
                )}
                {!view.canManage && <p className="text-xs text-muted-foreground">{PLAN_MANAGERS_ONLY}</p>}
              </>
            )}
          </CardContent>
        </Card>

        {view && view.buyingOpen !== true && (
          <Card role="status" className="border-amber-500/30 bg-amber-500/5 overflow-hidden">
            <CardContent className="p-5 sm:p-6 flex items-start gap-4">
              <div className="size-11 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                <Lock className="size-5" aria-hidden="true" />
              </div>
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-black uppercase tracking-widest text-amber-600 wrap-break-word">
                  Buying plans online isn&apos;t open yet
                </p>
                <p className="text-xs sm:text-sm text-muted-foreground font-medium wrap-break-word">
                  {PLAN_BUYING_CLOSED}
                  {view.billedByCard ? " Your plan paid by card keeps renewing, and you can still cancel it or update your card." : ""}
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        <Card className="border-primary/20 bg-primary/5 overflow-hidden">
          <CardContent className="p-5 sm:p-6 flex items-start gap-4">
            <div className="size-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Info className="size-5" aria-hidden="true" />
            </div>
            <div className="space-y-1 min-w-0">
              <p className="text-sm font-black uppercase tracking-widest text-primary">{view?.buyingOpen === true ? "How plans are paid" : "How plans will be paid"}</p>
              <p className="text-xs sm:text-sm text-muted-foreground font-medium">
                Pick a plan to pay by card, Apple Pay or Google Pay on Stripe&apos;s secure page; it renews every month until
                you cancel. Upgrades start right away; smaller plans start when your paid month ends.{" "}
                {limits?.active
                  ? "Plan limits are on: features your plan doesn't include are locked, and seats, locations, leads added by hand, projects, channels and the cars shown in Shop stop at your plan's limits."
                  : limits?.startsAt
                    ? `Plan limits start on ${planDate(limits.startsAt)}: features your plan doesn't include will be locked, and seats, locations, leads added by hand, projects, channels and the cars shown in Shop will stop at your plan's limits. Everyone already on your team keeps working.`
                    : "Seat and feature limits aren't applied yet, and Suprah will tell you before they start."}
              </p>
            </div>
          </CardContent>
        </Card>

        {isOnOrigin && (
          <Card className="border-amber-500/30 bg-amber-500/5 overflow-hidden">
            <CardContent className="p-5 sm:p-6 flex items-start sm:items-center gap-4">
              <div className="size-12 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                <Sparkles className="size-6" aria-hidden="true" />
              </div>
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-black uppercase tracking-widest text-amber-600">
                  Suprah Origin — Internal Creator Tier
                </p>
                <p className="text-xs sm:text-sm text-muted-foreground font-medium">
                  ActionAutoUtah runs on the platform&apos;s own internal tier — unlimited everything,
                  plus earliest access to features in development. Assigned only by Suprah staff.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 @xl:grid-cols-2 @5xl:grid-cols-4 gap-5 lg:gap-6">
          {purchasableTiers.map((tier) => {
            const isCurrent = tier.id === currentTierId;
            const isPopular = tier.id === "suprah_premium_pro";
            const accent = ACCENT_STYLES[tier.accent] ?? ACCENT_STYLES.zinc;
            const Icon = tier.icon;
            const action = view ? planActionFor(view, tier.id) : null;
            const actionable = !!action && ACTIONABLE.has(action.kind);
            const blockedReason = action?.kind === "blocked" && action.reason !== PLAN_MANAGERS_ONLY ? action.reason : null;
            const label = action ? planButtonLabel(action, tier.shortName) : isCurrent ? "Current Plan" : "Loading";

            return (
              <Card
                key={tier.id}
                // Picking the card asks first (the button below does the same from the keyboard).
                onClick={actionable ? () => choose(action!) : undefined}
                className={cn(
                  "relative flex flex-col h-full min-w-0 overflow-hidden pt-0 transition-all duration-300",
                  isCurrent
                    ? cn("ring-2 shadow-lg", accent.ring)
                    : "hover:shadow-xl hover:-translate-y-1",
                  actionable && "cursor-pointer",
                  isPopular && !isCurrent && "border-primary/30",
                )}
              >
                <div className={cn("h-1.5 w-full shrink-0", accent.bar)} />

                <CardHeader className="pb-0 pt-5 space-y-4">
                  {/* The badges sit beside the icon and wrap under it on narrow cards, so they never cover it. */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className={cn("size-11 rounded-2xl flex items-center justify-center shrink-0", accent.icon)}>
                      <Icon className="size-5" aria-hidden="true" />
                    </div>
                    {(isPopular || isCurrent) && (
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {isPopular && (
                          <Badge className="bg-primary text-primary-foreground border-none text-[11px] font-black uppercase tracking-widest px-2.5 py-0.5 shadow-sm">
                            Most Popular
                          </Badge>
                        )}
                        {isCurrent && (
                          <Badge variant="secondary" className={cn("text-[11px] font-black uppercase tracking-widest border-none", accent.badge)}>
                            Current Plan
                          </Badge>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <CardTitle className="text-lg font-black tracking-tight leading-tight wrap-break-word">{tier.name}</CardTitle>
                    <CardDescription className="text-xs mt-1.5 leading-relaxed">
                      {tier.tagline}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-baseline gap-x-1.5">
                    <span className="text-3xl font-black tracking-tight">${priceOf(tier.id)}</span>
                    <span className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                      / mo
                    </span>
                  </div>
                </CardHeader>

                <CardContent className="flex flex-col flex-1 pt-5">
                  <ul className="space-y-2.5 flex-1">
                    {tier.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-xs leading-relaxed">
                        <Check className="size-3.5 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                        <span className="text-foreground/80 font-medium min-w-0 wrap-break-word">{item}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-5 space-y-1.5">
                    <Button
                      className="w-full h-auto min-h-11 py-2 whitespace-normal text-xs font-black uppercase tracking-widest"
                      variant={actionable && (action!.kind === "subscribe" || action!.kind === "upgrade") ? "default" : "outline"}
                      disabled={!actionable}
                      onClick={(event) => {
                        event.stopPropagation();
                        if (actionable) choose(action!);
                      }}
                    >
                      {isCurrent && !actionable ? (
                        <Check className="size-4" aria-hidden="true" />
                      ) : !actionable ? (
                        <Lock className="size-3.5" aria-hidden="true" />
                      ) : null}
                      {label}
                    </Button>
                    {blockedReason && (
                      <p className="text-[11px] text-center text-muted-foreground font-medium wrap-break-word">{blockedReason}</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-black uppercase tracking-widest text-muted-foreground">
            Full Feature Comparison
          </h3>

          {/* Wide enough: a table whose columns share the width and wrap their text (never scrolls sideways). */}
          <Card className="hidden @3xl:block overflow-hidden py-0">
            <table className="w-full table-fixed border-collapse text-sm">
              <thead>
                <tr className="bg-muted/40 border-b">
                  <th scope="col" className="w-[30%] text-left font-black uppercase tracking-widest text-[11px] text-muted-foreground p-3 lg:p-4">
                    Feature
                  </th>
                  {comparisonTiers.map((tier) => (
                    <th
                      key={tier.id}
                      scope="col"
                      className={cn(
                        "text-center font-black uppercase tracking-widest text-[11px] p-3 lg:p-4 wrap-break-word",
                        tier.id === currentTierId ? "text-primary" : "text-muted-foreground",
                      )}
                    >
                      {tier.shortName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {FEATURE_MATRIX.map((category) => (
                  <React.Fragment key={category.id}>
                    <tr className="bg-muted/20">
                      <td
                        colSpan={comparisonTiers.length + 1}
                        className="px-3 lg:px-4 py-2 text-[11px] font-black uppercase tracking-widest text-primary/80"
                      >
                        {category.name}
                      </td>
                    </tr>
                    {category.features.map((feature, idx) => (
                      <tr
                        key={feature.id}
                        className={cn(
                          "border-b border-border/40 last:border-0",
                          idx % 2 === 1 && "bg-muted/10",
                        )}
                      >
                        <th scope="row" className="p-3 lg:p-4 text-left text-xs font-semibold text-foreground/80 wrap-break-word">
                          {feature.label}
                        </th>
                        {comparisonTiers.map((tier) => (
                          <td key={tier.id} className="p-3 lg:p-4 text-center">
                            {renderFeatureValue(feature.values[tier.id], true)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </Card>

          {/* Narrow (phones, small windows): each feature lists every plan's value under it. */}
          <Card className="@3xl:hidden overflow-hidden py-0 gap-0">
            {FEATURE_MATRIX.map((category) => (
              <section key={category.id} aria-label={category.name}>
                <h4 className="bg-muted/30 px-4 py-2 text-[11px] font-black uppercase tracking-widest text-primary/80">
                  {category.name}
                </h4>
                <ul className="divide-y divide-border/40">
                  {category.features.map((feature) => (
                    <li key={feature.id} className="p-4 space-y-2.5">
                      <p className="text-xs font-semibold text-foreground wrap-break-word">{feature.label}</p>
                      <dl className="grid grid-cols-1 @lg:grid-cols-2 gap-x-6 gap-y-2">
                        {comparisonTiers.map((tier) => (
                          <div key={tier.id} className="flex items-center justify-between gap-3 min-w-0">
                            <dt
                              className={cn(
                                "text-[11px] font-black uppercase tracking-widest wrap-break-word",
                                tier.id === currentTierId ? "text-primary" : "text-muted-foreground",
                              )}
                            >
                              {tier.shortName}
                            </dt>
                            <dd className="text-right shrink-0 max-w-[60%]">
                              {renderFeatureValue(feature.values[tier.id], false)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </Card>

          <p className="text-[11px] text-muted-foreground font-medium px-1">
            Card details are entered on Stripe&apos;s secure page; Suprah never sees or stores them.
          </p>
        </div>
      </div>

      {/* Asks before anything is charged or changed. "Not now" (or Esc) closes it with nothing changed. */}
      <Dialog open={!!pending} onOpenChange={(open) => !open && !working && setPending(null)}>
        <DialogContent showCloseButton={!working} className="max-w-[calc(100%-2rem)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="leading-tight wrap-break-word">{confirmCopy?.title}</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed wrap-break-word" aria-live="polite">
              {confirmCopy?.body}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" className="min-h-11" onClick={() => setPending(null)} disabled={working}>
              {pending?.kind === "cancel" ? "Keep my plan" : "Not now"}
            </Button>
            <Button
              className="min-h-11"
              variant={pending?.kind === "cancel" ? "destructive" : "default"}
              onClick={() => void confirm()}
              disabled={working || confirmBlocked}
            >
              {working ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              {confirmCopy?.confirmLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PaymentResultDialog
        state={result?.state ?? null}
        title={result?.title}
        message={result?.message ?? ""}
        backLabel="Back to Subscription"
        onBack={backToSubscription}
      />
    </div>
  );
}

export default function SubscriptionPlans() {
  // Reading Stripe's return link needs a loading boundary (Next.js).
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-full items-center justify-center bg-background py-16">
          <Loader2 className="size-8 animate-spin text-primary" aria-label="Loading plans" />
        </div>
      }
    >
      <SubscriptionPlansView />
    </React.Suspense>
  );
}
