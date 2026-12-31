"use client";

import * as React from "react";
import {
  getAppSafetyAvailability,
  getBlockedIdSet,
  getCachedConsent,
  isAiConsentPromptOpen,
  subscribeAppSafety,
  type AppSafetyAvailability,
} from "@/lib/app-safety-runtime";
import type { AiConsentState } from "@/lib/app-safety";

export function useAppSafety() {
  const [, bump] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => subscribeAppSafety(bump), []);

  const availability: AppSafetyAvailability = getAppSafetyAvailability();
  const consent: AiConsentState | null = getCachedConsent();
  const blockedIds = getBlockedIdSet();

  return {
    availability,
    available: availability === "available",
    unavailable: availability === "unavailable",
    consent,
    blockedIds,
    consentPromptOpen: isAiConsentPromptOpen(),
    isBlocked: (senderId?: string | null) => Boolean(senderId && blockedIds.has(String(senderId))),
  };
}
