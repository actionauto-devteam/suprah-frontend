"use client";

import * as React from "react";
import {
  loadSmsConsentCopy,
  resolveSmsConsentCopy,
  type SmsConsentCopy,
} from "@/lib/sms-consent";

export function useSmsConsentCopy(opts?: {
  vehicleId?: string;
  orgKey?: string;
  enabled?: boolean;
}): SmsConsentCopy {
  const [copy, setCopy] = React.useState<SmsConsentCopy>(() => resolveSmsConsentCopy(null));
  const vehicleId = opts?.vehicleId;
  const orgKey = opts?.orgKey;
  const enabled = opts?.enabled !== false;

  React.useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void loadSmsConsentCopy({ vehicleId, orgKey }).then((next) => {
      if (!cancelled) setCopy(next);
    });
    return () => {
      cancelled = true;
    };
  }, [vehicleId, orgKey, enabled]);

  return copy;
}
