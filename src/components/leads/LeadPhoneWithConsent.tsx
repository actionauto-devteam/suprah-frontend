"use client";

import type { ReactNode } from "react";
import { SmsConsentBadge } from "@/components/sms-consent-badge";
import { useLeadSmsConsent } from "@/hooks/useLeadSmsConsent";
import { cn } from "@/lib/utils";

export function LeadPhoneWithConsent({
  leadId,
  phone,
  consent,
  className,
}: {
  leadId?: string;
  phone: ReactNode;
  consent?: unknown;
  className?: string;
}) {
  const resolved = useLeadSmsConsent(leadId, consent);
  return (
    <span className={cn("inline-flex min-w-0 flex-wrap items-center gap-2", className)}>
      <span className="min-w-0 wrap-break-word">{phone}</span>
      <SmsConsentBadge consent={resolved} />
    </span>
  );
}
