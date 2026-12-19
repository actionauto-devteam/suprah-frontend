"use client";

/**
 * Public deal status. Outside the dashboard, with no account redirect.
 * Renders only the customer view from `readPublicDealStatus` — never the raw payload.
 */
import * as React from "react";
import Image from "next/image";
import { useParams } from "next/navigation";
import { Check, Circle, Loader2, Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import { loadPublicDealStatus, type PublicDealStatusResult } from "@/lib/deal-desk/customerStatus";

type Screen = { kind: "loading" } | PublicDealStatusResult;

function tokenFrom(params: { token?: string | string[] } | null): string {
  const value = params?.token;
  return Array.isArray(value) ? value[0] || "" : value || "";
}

export default function CustomerDealStatusPage() {
  const params = useParams<{ token: string }>();
  const token = tokenFrom(params);
  const [screen, setScreen] = React.useState<Screen>({ kind: "loading" });
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    setScreen({ kind: "loading" });
    loadPublicDealStatus(token).then((result) => {
      if (!cancelled) setScreen(result);
    });
    return () => {
      cancelled = true;
    };
  }, [token, attempt]);

  React.useEffect(() => {
    if (screen.kind === "ready" && screen.view.dealershipName) {
      document.title = `${screen.view.dealershipName} · Your deal`;
    } else if (screen.kind === "expired") {
      document.title = "Link expired";
    }
  }, [screen]);

  return (
    <div className="flex h-dvh overflow-y-auto bg-zinc-100 px-4 py-6 dark:bg-zinc-950 sm:py-10">
      <div className="m-auto w-full max-w-md">
        <header className="mb-4 flex items-center justify-between gap-3 px-1">
          <Image src="/favicon.png" alt="Suprah" width={112} height={56} priority className="h-12 w-24 object-contain invert dark:invert-0" />
        </header>

        <section className="rounded-2xl border bg-card p-5 text-card-foreground shadow-sm sm:p-6">
          {screen.kind === "loading" && (
            <div role="status" className="flex flex-col items-center gap-3 py-12 text-sm text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
              Loading your update…
            </div>
          )}

          {screen.kind === "expired" && <Expired message={screen.message} call={screen.call} />}

          {screen.kind === "unavailable" && (
            <div className="space-y-4 py-4 text-center">
              <h1 className="text-xl font-semibold tracking-tight">We couldn’t open this page</h1>
              <p className="text-sm leading-relaxed text-muted-foreground">{screen.message}</p>
              <button
                type="button"
                onClick={() => setAttempt((n) => n + 1)}
                className="inline-flex h-12 w-full items-center justify-center rounded-xl border bg-background px-4 text-sm font-semibold hover:bg-muted"
              >
                Try again
              </button>
            </div>
          )}

          {screen.kind === "ready" && <StatusView view={screen.view} />}
        </section>
      </div>
    </div>
  );
}

function Expired({ message, call }: { message: string; call: { display: string; href: string } | null }) {
  return (
    <div className="space-y-5 py-4 text-center">
      <h1 className="text-xl font-semibold tracking-tight text-balance">{message}</h1>
      {call && <CallButton href={call.href} title="Call us" detail={call.display} />}
    </div>
  );
}

function StatusView({ view }: { view: Extract<PublicDealStatusResult, { kind: "ready" }>["view"] }) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        {view.dealershipName && (
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{view.dealershipName}</p>
        )}
        <h1 className="text-2xl font-semibold tracking-tight">{view.greeting}</h1>
        {view.vehicleLine && <p className="text-base text-muted-foreground">{view.vehicleLine}</p>}
      </div>

      {view.onHold && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-50">
          Your deal is on hold. We’ll reach out when it moves again.
        </p>
      )}

      <section aria-label="Deal progress">
        <h2 className="text-sm font-semibold">Where things stand</h2>
        <ol className="mt-4">
          {view.steps.map((step, index) => (
            <li
              key={step.key}
              className="relative flex gap-3 pb-6 last:pb-0"
              aria-current={step.state === "current" ? "step" : undefined}
            >
              {index < view.steps.length - 1 && (
                <span className="absolute bottom-0 left-[11px] top-6 w-px bg-border" aria-hidden="true" />
              )}
              <span
                className={cn(
                  "relative z-10 mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border",
                  step.state === "current" && "border-primary bg-primary text-primary-foreground",
                  step.state === "done" && "border-primary bg-primary/10 text-primary",
                  step.state === "upcoming" && "border-border bg-background text-muted-foreground",
                )}
              >
                {step.state === "done" && <Check className="size-3.5" aria-hidden="true" />}
                {step.state === "current" && <span className="size-2 rounded-full bg-primary-foreground" />}
                {step.state === "upcoming" && <Circle className="size-2.5" aria-hidden="true" />}
              </span>
              <div className={cn("min-w-0 flex-1", step.state === "current" && "-mt-1 rounded-xl bg-primary/10 px-3 py-2")}>
                <p className={cn("text-sm", step.state === "current" ? "font-semibold" : step.state === "upcoming" ? "text-muted-foreground" : "font-medium")}>
                  {step.label}
                </p>
                {step.when && <p className="text-xs text-muted-foreground">{step.when}</p>}
                {step.state === "current" && <p className="text-xs font-medium text-primary">Where it is now</p>}
              </div>
            </li>
          ))}
        </ol>
      </section>

      {view.showNeeds && (
        <section aria-label="What we still need from you">
          <h2 className="text-sm font-semibold">What we still need from you</h2>
          <ul className="mt-3 space-y-2">
            {view.needs.map((need) => (
              <li key={need.key} className="flex items-start gap-3 text-sm">
                <span className="mt-0.5 size-5 shrink-0 rounded-md border border-primary/40 bg-background" aria-hidden="true" />
                <span>{need.label}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {view.nextStep && (
        <section className="rounded-xl bg-muted/50 px-3 py-3">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Next</h2>
          <p className="mt-1 text-sm leading-relaxed">{view.nextStep}</p>
        </section>
      )}

      <div className="space-y-3">
        {view.dealershipPhone && (
          <CallButton
            href={view.dealershipPhone.href}
            title={view.dealershipName ? `Call ${view.dealershipName}` : "Call us"}
            detail={view.dealershipPhone.display}
          />
        )}
        {view.financeManager && <p className="text-center text-sm text-muted-foreground">{view.financeManager}</p>}
      </div>
    </div>
  );
}

function CallButton({ href, title, detail }: { href: string; title: string; detail: string }) {
  return (
    <a
      href={href}
      className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-xl bg-primary px-4 py-3 text-primary-foreground shadow-sm shadow-primary/25 hover:bg-primary/90"
    >
      <span className="inline-flex items-center gap-2 text-base font-semibold">
        <Phone className="size-5" aria-hidden="true" />
        {title}
      </span>
      <span className="text-sm font-medium text-primary-foreground/90">{detail}</span>
    </a>
  );
}
