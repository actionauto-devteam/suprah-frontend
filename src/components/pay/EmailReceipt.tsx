"use client";

import * as React from "react";
import { CheckCircle2, Loader2, Mail } from "lucide-react";
import { cn } from "@/lib/utils";
import { receiptEmailProblem } from "@/lib/pay-receipt";

const BUTTON =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-base font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-60";
const GREEN = "bg-green-700 text-white hover:bg-green-800";
const QUIET =
  "inline-flex min-h-11 items-center justify-center rounded-lg px-3 text-sm font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600";

/**
 * After paying (2026-12-16): the customer gives an email and Stripe sends the
 * receipt to it. The email box opens in the button's place. Anyone with the
 * link can open this page, so it never shows an email it already has.
 */
export function EmailReceipt({
  dealer,
  emailed,
  onSend,
}: {
  dealer: string;
  /** Stripe already has an email for this receipt, so it was sent once. */
  emailed: boolean;
  /** Sends it; null when it went out, otherwise why it didn't. */
  onSend: (email: string) => Promise<string | null>;
}) {
  const [open, setOpen] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [problem, setProblem] = React.useState("");
  const [sentTo, setSentTo] = React.useState("");
  const input = React.useRef<HTMLInputElement>(null);
  const opener = React.useRef<HTMLButtonElement>(null);
  const result = React.useRef<HTMLDivElement>(null);
  const moveFocus = React.useRef(false);

  // The button pressed is gone after each step, so the keyboard and screen readers move on with it.
  React.useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (sentTo ? result.current : open ? input.current : opener.current)?.focus();
  }, [open, sentTo]);

  const show = (next: boolean) => {
    moveFocus.current = true;
    setProblem("");
    setSentTo("");
    setEmail("");
    setOpen(next);
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending) return;
    const typed = email.trim();
    const wrong = receiptEmailProblem(typed);
    if (wrong) {
      setProblem(wrong);
      input.current?.focus();
      return;
    }
    setSending(true);
    setProblem("");
    const failed = await onSend(typed);
    setSending(false);
    if (failed) {
      setProblem(failed);
      return;
    }
    moveFocus.current = true;
    setSentTo(typed);
  };

  if (sentTo) {
    return (
      <div className="space-y-1 text-center print:hidden">
        <div
          ref={result}
          tabIndex={-1}
          role="status"
          className="flex gap-2.5 rounded-xl border border-green-600/30 bg-green-600/10 px-4 py-3 text-left text-sm focus:outline-none"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-700 dark:text-green-500" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-semibold [overflow-wrap:anywhere]">{`Receipt sent to ${sentTo}`}</p>
            <p className="text-muted-foreground">It can take a few minutes. If you don&apos;t see it, check your spam folder.</p>
          </div>
        </div>
        <button type="button" onClick={() => show(true)} className={QUIET}>
          Use a different email
        </button>
      </div>
    );
  }

  if (!open) {
    return (
      <div className="space-y-3 text-center print:hidden">
        <div>
          <h2 className="text-base font-semibold">{emailed ? "Didn't get your receipt email?" : "Want your receipt by email?"}</h2>
          <p className="text-sm text-muted-foreground">
            {emailed
              ? "Check your spam folder first, or have it sent to another email."
              : "Add your email and we'll send it to you right away."}
          </p>
        </div>
        <button ref={opener} type="button" onClick={() => show(true)} className={cn(BUTTON, GREEN)}>
          <Mail className="h-5 w-5" aria-hidden="true" />
          {emailed ? "Send to another email" : "Email my receipt"}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void send(event)} noValidate className="space-y-3 print:hidden">
      <div className="space-y-1.5">
        <label htmlFor="receipt-email" className="block text-sm font-semibold">
          Your email
        </label>
        <input
          ref={input}
          id="receipt-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setProblem("");
          }}
          placeholder="name@example.com"
          readOnly={sending}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? "receipt-email-problem receipt-email-use" : "receipt-email-use"}
          className="h-12 w-full min-w-0 rounded-xl border bg-background px-4 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600 aria-invalid:border-red-600"
        />
        {problem && (
          <p id="receipt-email-problem" role="alert" className="text-sm text-red-700 [overflow-wrap:anywhere] dark:text-red-400">
            {problem}
          </p>
        )}
        <p id="receipt-email-use" className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
          {`We'll only use it for this payment's receipts. ${dealer} can see it too.`}
        </p>
      </div>
      <button type="submit" disabled={sending} className={cn(BUTTON, GREEN)}>
        {sending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Mail className="h-5 w-5" aria-hidden="true" />}
        {sending ? "Sending…" : "Send my receipt"}
      </button>
      <div className="text-center">
        <button type="button" onClick={() => show(false)} disabled={sending} className={QUIET}>
          Not now
        </button>
      </div>
    </form>
  );
}
