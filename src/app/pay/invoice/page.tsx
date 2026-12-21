"use client";

/**
 * SuprahPay pay link (2026-12-09): a customer opens the link from the invoice
 * email or text and pays by card on Stripe's page, without a Suprah account.
 * Once it's paid, the same link shows the receipt, to email or print (2026-12-16).
 *
 * The link's secret sits after "#" in the address, so browsers never send it
 * to any server or put it in a web address that gets logged. This page reads
 * it, keeps it for this browser tab only (so the page still works when Stripe
 * sends the customer back), takes it out of the address bar, and sends it to
 * the server in the body of each request. The server checks it every time and
 * answers with only what's needed to pay: never the customer's details.
 */

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Clock, Loader2, Lock, RotateCcw, ShieldCheck, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/suprahpay-money";
import type { SavedInvoiceLine } from "@/lib/invoice-lines";
import type { ReceiptCard } from "@/lib/pay-receipt";
import { EmailReceipt } from "@/components/pay/EmailReceipt";
import { InvoiceItems, InvoiceReceipt } from "@/components/pay/InvoiceReceipt";

type PayLinkState = "due" | "paid" | "cancelled" | "refunded" | "expired";

/** What the server sends for a pay link: only what's needed to pay, or the receipt once it's paid. */
interface PayLinkView {
  state: PayLinkState;
  dealershipName: string;
  invoiceNumber?: string;
  description?: string;
  lineItems?: SavedInvoiceLine[];
  subtotal?: number;
  taxRate?: number;
  taxAmount?: number;
  amount?: number;
  currency?: string;
  dueDate?: string;
  customerNote?: string;
  paidAt?: string;
  card?: ReceiptCard;
  refundedAmount?: number;
  /** Stripe already has an email for the receipt; which one is never sent here. */
  receiptEmailed?: boolean;
  linkExpiresAt?: string;
}

type Screen =
  | { kind: "loading" }
  | { kind: "no-link" }
  | { kind: "not-working"; message: string }
  // Back from Stripe after paying, but the dealership sent a newer link meanwhile.
  | { kind: "paid-link-replaced" }
  | { kind: "trouble"; message: string }
  | { kind: "invoice"; view: PayLinkView };

// Straight to the server (not through the website), so each visitor's own
// connection counts toward the server's limit on tries.
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const PAGE_PATH = "/pay/invoice";
const SAVED_LINK_KEY = "suprahpay-pay-link";
const SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const STORE_TIME_ZONE = "America/Denver";
const CONFIRM_TRIES = 4;
const CONFIRM_WAIT_MS = 2500;

const NOT_WORKING =
  "This payment link isn't working. It may have been replaced by a newer one: use the latest link the dealership sent you, or ask them to send the invoice again.";
const NO_CONNECTION = "We couldn't reach SuprahPay. Check your internet connection and try again.";
const SERVER_TROUBLE = "We couldn't load your invoice right now. Please try again in a moment.";
const PAGE_NOT_OPENED = "The payment page couldn't be opened. Please try again in a moment.";
const RECEIPT_NOT_SENT = "We couldn't send your receipt just now. Please try again in a moment, or print it instead.";

// ─── The link ───────────────────────────────────────────────────────────────

/**
 * The link's secret, from the address the customer opened or, when Stripe
 * sends them back, from this browser tab. Once it's kept for the tab, the
 * address bar shows just the page, so the secret isn't on screen or copied
 * with the address. Null when there's no link to open.
 */
function takeLinkSecret(): string | null {
  const fromAddress = window.location.hash.slice(1);
  if (SECRET_PATTERN.test(fromAddress)) {
    let kept = false;
    try {
      sessionStorage.setItem(SAVED_LINK_KEY, fromAddress);
      kept = true;
    } catch {
      // Storage is blocked (some private windows): the address keeps the secret instead.
    }
    if (kept) window.history.replaceState(window.history.state, "", PAGE_PATH);
    return fromAddress;
  }
  try {
    const saved = sessionStorage.getItem(SAVED_LINK_KEY);
    return saved && SECRET_PATTERN.test(saved) ? saved : null;
  } catch {
    return null;
  }
}

/** "paid" or "left" when Stripe's page has just sent the customer back here. */
function takeStripeReturn(): "paid" | "left" | null {
  const back = new URLSearchParams(window.location.search).get("back");
  if (back !== "paid" && back !== "left") return null;
  window.history.replaceState(window.history.state, "", `${PAGE_PATH}${window.location.hash}`);
  return back;
}

/** Only ever leave for a secure (https) payment page. */
function safePaymentPage(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

type Reply<T> = { ok: true; data: T } | { ok: false; status: number; message: string };

async function askServer<T>(action: "view" | "checkout" | "email-receipt", body: Record<string, unknown>): Promise<Reply<T>> {
  try {
    const response = await fetch(`${API_URL}/api/payments/pay-link/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    const json: unknown = await response.json().catch(() => null);
    const reply = json && typeof json === "object" ? (json as { data?: unknown; message?: unknown }) : {};
    if (response.ok && reply.data && typeof reply.data === "object") return { ok: true, data: reply.data as T };
    return { ok: false, status: response.status, message: typeof reply.message === "string" ? reply.message : "" };
  } catch {
    return { ok: false, status: 0, message: "" };
  }
}

const pause = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

// ─── Words and numbers ──────────────────────────────────────────────────────

const validTime = (iso?: string) => Boolean(iso) && Number.isFinite(new Date(iso as string).getTime());

/** The due date is a calendar day (saved as that day in UTC). */
const dueDay = (iso?: string) =>
  validTime(iso)
    ? new Date(iso as string).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" })
    : "";

/** A moment (the link's end) as the day in Utah. */
const utahDay = (iso?: string) =>
  validTime(iso)
    ? new Date(iso as string).toLocaleDateString("en-US", { timeZone: STORE_TIME_ZONE, month: "long", day: "numeric", year: "numeric" })
    : "";

const dealerOf = (view: PayLinkView) => view.dealershipName?.trim() || "the dealership";

// ─── Page ───────────────────────────────────────────────────────────────────

export default function PayInvoicePage() {
  const [screen, setScreen] = React.useState<Screen>({ kind: "loading" });
  const [secret, setSecret] = React.useState<string | null>(null);
  const [returned, setReturned] = React.useState<"paid" | "left" | null>(null);
  const [checking, setChecking] = React.useState(false);
  const [paying, setPaying] = React.useState(false);
  const [payError, setPayError] = React.useState("");

  const showInvoice = React.useCallback(async (linkSecret: string, left = false, afterPaying = false): Promise<PayLinkView | null> => {
    const reply = await askServer<PayLinkView>("view", left ? { secret: linkSecret, left: true } : { secret: linkSecret });
    if (reply.ok) {
      setScreen({ kind: "invoice", view: reply.data });
      return reply.data;
    }
    if (reply.status === 0) setScreen({ kind: "trouble", message: NO_CONNECTION });
    else if (reply.status === 429) setScreen({ kind: "trouble", message: reply.message || SERVER_TROUBLE });
    else if (reply.status >= 500) setScreen({ kind: "trouble", message: SERVER_TROUBLE });
    // Stripe only sends a customer back this way once they've paid. If the
    // dealership sent a newer link while they were paying, this link no longer
    // opens the invoice (the old link must stop working), so the page thanks
    // them instead of saying the link is broken.
    else if (afterPaying) setScreen({ kind: "paid-link-replaced" });
    else setScreen({ kind: "not-working", message: reply.message || NOT_WORKING });
    return null;
  }, []);

  const start = React.useCallback(async () => {
    const linkSecret = takeLinkSecret();
    const back = takeStripeReturn();
    if (!linkSecret) {
      setScreen({ kind: "no-link" });
      return;
    }
    setSecret(linkSecret);
    setReturned(back);
    if (back === "left") {
      await showInvoice(linkSecret, true);
      return;
    }
    if (back !== "paid") {
      await showInvoice(linkSecret);
      return;
    }
    // Back from Stripe after paying: Stripe can take a few seconds to confirm,
    // so the Pay button waits while the page checks again.
    setChecking(true);
    let view = await showInvoice(linkSecret, false, true);
    for (let tries = 0; tries < CONFIRM_TRIES && view?.state === "due"; tries += 1) {
      await pause(CONFIRM_WAIT_MS);
      view = await showInvoice(linkSecret, false, true);
    }
    setChecking(false);
  }, [showInvoice]);

  React.useEffect(() => {
    void start();
  }, [start]);

  // Another invoice's link opened in this same tab: show that one instead.
  React.useEffect(() => {
    const onNewLink = () => {
      if (!SECRET_PATTERN.test(window.location.hash.slice(1))) return;
      setScreen({ kind: "loading" });
      setPayError("");
      void start();
    };
    window.addEventListener("hashchange", onNewLink);
    return () => window.removeEventListener("hashchange", onNewLink);
  }, [start]);

  // Coming back with the browser's Back button from Stripe's page: show the
  // invoice as it is now, with the Pay button ready again.
  React.useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setPaying(false);
      if (secret) void showInvoice(secret);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [secret, showInvoice]);

  const tryAgain = () => {
    setScreen({ kind: "loading" });
    if (secret) void showInvoice(secret);
    else void start();
  };

  const pay = async () => {
    if (!secret || paying || checking) return;
    setPaying(true);
    setPayError("");
    const reply = await askServer<{ url?: unknown }>("checkout", { secret });
    const page = reply.ok ? safePaymentPage(reply.data.url) : null;
    if (page) {
      // Stays "opening" while the browser goes to Stripe's page.
      window.location.assign(page);
      return;
    }
    setPaying(false);
    if (reply.ok) setPayError(PAGE_NOT_OPENED);
    else if (reply.status === 0) setPayError(NO_CONNECTION);
    else setPayError(reply.message || PAGE_NOT_OPENED);
    // Paid, cancelled, expired or replaced in the meantime: show it as it is now.
    if (!reply.ok && reply.status >= 400 && reply.status < 500 && reply.status !== 429) void showInvoice(secret);
  };

  /** Null once the receipt went out; otherwise the plain reason it didn't. */
  const emailReceipt = async (email: string): Promise<string | null> => {
    if (!secret) return RECEIPT_NOT_SENT;
    const reply = await askServer<{ sent?: boolean }>("email-receipt", { secret, email });
    if (reply.ok) return null;
    if (reply.status === 0) return NO_CONNECTION;
    return reply.message || RECEIPT_NOT_SENT;
  };

  return (
    // On paper: just the receipt, dark on white in either theme, on as many pages as it needs.
    <div className="flex h-dvh overflow-y-auto bg-zinc-100 px-4 py-8 dark:bg-zinc-950 print:block print:h-auto print:overflow-visible print:bg-white print:p-0 print:text-black print:[--border:#d4d4d8] print:[--card:#fff] print:[--foreground:#18181b] print:[--muted-foreground:#52525b]">
      <div className="m-auto w-full max-w-md space-y-4 print:max-w-none">
        <header className="flex items-center justify-between gap-3 px-1 print:hidden">
          {/* The Suprah AI logo, shown like the app's sidebar: as is on dark, inverted on light. */}
          <Image src="/favicon.png" alt="Suprah AI" width={128} height={64} priority className="h-14 w-28 object-contain invert dark:invert-0" />
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-green-600/30 bg-green-600/10 px-3 py-1 text-xs font-semibold text-green-800 dark:text-green-400">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            SuprahPay
          </span>
        </header>

        <section className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6 print:rounded-none print:border-0 print:p-0 print:shadow-none">
          {screen.kind === "loading" && (
            <div role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              Loading your invoice…
            </div>
          )}

          {screen.kind === "no-link" && (
            <Message icon={AlertCircle} tone="muted" title="Open your payment link">
              To see your invoice, open the payment link in the email or text message the dealership sent you.
            </Message>
          )}

          {screen.kind === "not-working" && (
            <Message icon={AlertCircle} tone="warn" title="This payment link isn't working">
              {screen.message}
            </Message>
          )}

          {screen.kind === "paid-link-replaced" && (
            <Message icon={CheckCircle2} tone="good" title="Thank you for your payment">
              The dealership sent you a newer payment link while you were paying, so this page can&apos;t show the invoice
              anymore. Stripe will email you a receipt for your payment. If it doesn&apos;t arrive within an hour, contact
              the dealership.
            </Message>
          )}

          {screen.kind === "trouble" && (
            <div className="space-y-4">
              <Message icon={AlertCircle} tone="warn" title="We couldn't load your invoice">
                {screen.message}
              </Message>
              <button type="button" onClick={tryAgain} className={cn(BUTTON, "border bg-background text-foreground hover:bg-muted")}>
                Try again
              </button>
            </div>
          )}

          {screen.kind === "invoice" && screen.view.state === "due" && (
            <DueInvoice
              view={screen.view}
              returned={returned}
              checking={checking}
              paying={paying}
              payError={payError}
              onPay={() => void pay()}
            />
          )}

          {screen.kind === "invoice" && screen.view.state === "paid" && <PaidInvoice view={screen.view} onEmailReceipt={emailReceipt} />}

          {screen.kind === "invoice" && screen.view.state === "cancelled" && (
            <Message icon={XCircle} tone="muted" title="This invoice was cancelled">
              {`There's nothing to pay. If you have questions, contact ${dealerOf(screen.view)}.`}
            </Message>
          )}

          {screen.kind === "invoice" && screen.view.state === "refunded" && (
            <Message icon={RotateCcw} tone="muted" title="This invoice was refunded">
              The money goes back to the card you paid with. It can take 5–10 business days to show on your card.
            </Message>
          )}

          {screen.kind === "invoice" && screen.view.state === "expired" && (
            <Message icon={Clock} tone="warn" title="This payment link has expired">
              {`For your safety, payment links stop working after 30 days. Ask ${dealerOf(screen.view)} to send the invoice again.`}
            </Message>
          )}
        </section>

        <footer className="space-y-1 px-1 text-center text-xs text-muted-foreground">
          <p>SuprahPay is Suprah AI&apos;s payment service. Card payments are handled by Stripe.</p>
          <Link href="/privacy-policy" className="underline underline-offset-2 hover:text-foreground print:hidden">
            Privacy policy
          </Link>
        </footer>
      </div>
    </div>
  );
}

// ─── Parts ──────────────────────────────────────────────────────────────────

const BUTTON =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-base font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-60";

function Message({
  icon: Icon,
  tone,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" }>;
  tone: "muted" | "warn" | "good";
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3 py-4 text-center">
      <Icon
        aria-hidden="true"
        className={cn(
          "mx-auto h-10 w-10",
          tone === "good" && "text-green-600",
          tone === "warn" && "text-amber-600 dark:text-amber-500",
          tone === "muted" && "text-muted-foreground",
        )}
      />
      <h1 className="text-lg font-bold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{children}</p>
    </div>
  );
}

function DueInvoice({
  view,
  returned,
  checking,
  paying,
  payError,
  onPay,
}: {
  view: PayLinkView;
  returned: "paid" | "left" | null;
  checking: boolean;
  paying: boolean;
  payError: string;
  onPay: () => void;
}) {
  const dealer = dealerOf(view);
  const total = formatCurrency(view.amount);
  const tax = view.taxAmount && view.taxAmount > 0 ? view.taxAmount : 0;
  const due = dueDay(view.dueDate);
  const linkEnds = utahDay(view.linkExpiresAt);
  const notConfirmedYet = returned === "paid" && !checking;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
          Invoice from <span className="font-semibold text-foreground">{dealer}</span>
        </p>
        <h1 className="text-3xl font-bold tracking-tight tabular-nums [overflow-wrap:anywhere]">{total}</h1>
        {(due || view.invoiceNumber) && (
          <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
            {due && <span>Due {due}</span>}
            {view.invoiceNumber && <span className="min-w-0 [overflow-wrap:anywhere]">Invoice {view.invoiceNumber}</span>}
          </p>
        )}
      </div>

      {view.description && (
        <div>
          <p className="text-xs font-semibold text-muted-foreground">What it&apos;s for</p>
          <p className="text-sm whitespace-pre-line [overflow-wrap:anywhere]">{view.description}</p>
        </div>
      )}

      <InvoiceItems lines={view.lineItems ?? []} />

      <dl className="space-y-1.5 text-sm">
        {tax > 0 && (
          <>
            <div className="flex justify-between gap-3 text-muted-foreground">
              <dt>Subtotal</dt>
              <dd className="tabular-nums">{formatCurrency(view.subtotal ?? (view.amount ?? 0) - tax)}</dd>
            </div>
            <div className="flex justify-between gap-3 text-muted-foreground">
              <dt>Tax{view.taxRate ? ` (${view.taxRate}%)` : ""}</dt>
              <dd className="tabular-nums">{formatCurrency(tax)}</dd>
            </div>
          </>
        )}
        <div className="flex justify-between gap-3 border-t pt-2 font-semibold">
          <dt>Total</dt>
          <dd className="tabular-nums">{total}</dd>
        </div>
      </dl>

      {view.customerNote && (
        <div className="rounded-xl bg-muted/50 px-3 py-2.5">
          <p className="text-xs font-semibold text-muted-foreground [overflow-wrap:anywhere]">Note from {dealer}</p>
          <p className="text-sm whitespace-pre-line [overflow-wrap:anywhere]">{view.customerNote}</p>
        </div>
      )}

      {returned === "left" && !payError && (
        <p role="status" className="rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          You left the payment page without paying. You can pay whenever you&apos;re ready.
        </p>
      )}
      {checking && (
        <p role="status" className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
          Checking your payment with Stripe…
        </p>
      )}
      {notConfirmedYet && (
        <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
          Stripe hasn&apos;t confirmed your payment yet. If you finished paying, please don&apos;t pay again: refresh this page in a minute.
        </p>
      )}
      {payError && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3 py-2 text-sm text-red-700 dark:text-red-400 [overflow-wrap:anywhere]">
          {payError}
        </p>
      )}

      <button
        type="button"
        onClick={onPay}
        disabled={paying || checking}
        className={cn(BUTTON, "bg-green-700 text-white hover:bg-green-800")}
      >
        {paying ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Lock className="h-5 w-5" aria-hidden="true" />}
        {paying ? "Opening the payment page…" : `Pay ${total}`}
      </button>

      <ul className="space-y-2 text-xs text-muted-foreground">
        <li className="flex gap-2">
          <ShieldCheck className="mt-px h-4 w-4 shrink-0 text-green-600" aria-hidden="true" />
          <span>You pay by card on Stripe&apos;s secure page. Your card details go straight to Stripe, and Suprah never stores them.</span>
        </li>
        <li className="flex gap-2">
          <CheckCircle2 className="mt-px h-4 w-4 shrink-0 text-green-600" aria-hidden="true" />
          <span>
            You don&apos;t need a Suprah account to pay.{linkEnds ? ` This link is just for you and works until ${linkEnds}.` : " This link is just for you."}
          </span>
        </li>
        <li className="flex gap-2">
          <AlertCircle className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="[overflow-wrap:anywhere]">If you weren&apos;t expecting this invoice, contact {dealer} before you pay.</span>
        </li>
      </ul>
    </div>
  );
}

function PaidInvoice({ view, onEmailReceipt }: { view: PayLinkView; onEmailReceipt: (email: string) => Promise<string | null> }) {
  return (
    <div className="space-y-4">
      <div className="print:hidden">
        <Message icon={CheckCircle2} tone="good" title="Paid. Thank you!">
          {`Your payment of ${formatCurrency(view.amount)} to ${dealerOf(view)} went through. Here's your receipt.`}
        </Message>
      </div>
      <InvoiceReceipt
        dealer={dealerOf(view)}
        invoiceNumber={view.invoiceNumber}
        description={view.description}
        lineItems={view.lineItems}
        amount={view.amount}
        subtotal={view.subtotal}
        taxRate={view.taxRate}
        taxAmount={view.taxAmount}
        refundedAmount={view.refundedAmount}
        paidAt={view.paidAt}
        card={view.card}
      >
        <EmailReceipt dealer={dealerOf(view)} emailed={view.receiptEmailed === true} onSend={onEmailReceipt} />
      </InvoiceReceipt>
      <p className="text-center text-xs text-muted-foreground print:hidden">
        To see this receipt again, open the same link from your email or text message.
      </p>
    </div>
  );
}
