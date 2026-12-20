"use client";

import { cn } from "@/lib/utils";
import {
  readSmsConsentBadge,
  smsConsentBadgeLabel,
  smsConsentBadgeTone,
} from "@/lib/sms-consent";

const TONE: Record<"ok" | "out" | "none", string> = {
  ok: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  out: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  none: "border-border bg-muted text-muted-foreground",
};

export function SmsConsentBadge({
  consent,
  className,
}: {
  consent: unknown;
  className?: string;
}) {
  const badge = readSmsConsentBadge(consent);
  if (!badge) return null;
  const tone = smsConsentBadgeTone(badge.status);
  return (
    <span
      data-testid="sms-consent-badge"
      title={smsConsentBadgeLabel(badge.status)}
      className={cn(
        "inline-flex items-center rounded-full border px-1.5 py-0.5 text-[11px] font-semibold leading-4",
        TONE[tone],
        className,
      )}
    >
      {smsConsentBadgeLabel(badge.status)}
    </span>
  );
}
