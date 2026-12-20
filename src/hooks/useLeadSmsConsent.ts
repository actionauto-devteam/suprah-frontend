"use client";

import * as React from "react";
import { apiClient } from "@/lib/api-client";
import { readSmsConsentBadge } from "@/lib/sms-consent";

/**
 * List GET /leads omits smsConsent. Detail GET /leads/:id always returns the
 * live badge, including { status: "unknown" } when no consent record exists.
 */
export function useLeadSmsConsent(leadId: string | undefined, consent: unknown) {
  const known = readSmsConsentBadge(consent);
  const [fetched, setFetched] = React.useState<unknown>(null);

  React.useEffect(() => {
    setFetched(null);
    if (known || !leadId) return;
    let cancelled = false;
    void apiClient
      .get(`/api/leads/${leadId}`)
      .then((response) => {
        if (cancelled) return;
        const next = response.data?.data?.smsConsent;
        if (readSmsConsentBadge(next)) setFetched(next);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [leadId, known?.status, known?.at, known?.source]);

  return known ? consent : fetched;
}
