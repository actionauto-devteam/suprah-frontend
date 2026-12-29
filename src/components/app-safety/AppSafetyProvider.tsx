"use client";

import * as React from "react";
import { useAuth } from "@/providers/AuthProvider";
import { readStoredCrmToken } from "@/lib/crm-token";
import { AiConsentDialog } from "@/components/app-safety/AiConsentDialog";
import {
  fetchAiConsent,
  grantAiConsent,
  grantShopAiConsent,
  grantWebchatAiConsent,
  listBlocks,
  probeAppSafetyAvailability,
} from "@/lib/api/app-safety";
import {
  currentAiProviders,
  getConsentTarget,
  isAiConsentPromptOpen,
  resolveAiConsentPrompt,
  setCachedConsent,
  subscribeAppSafety,
} from "@/lib/app-safety-runtime";
import { userErrorMessage } from "@/lib/user-error";

export function AppSafetyProvider({ children }: { children?: React.ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const [, bump] = React.useReducer((n: number) => n + 1, 0);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => subscribeAppSafety(bump), []);

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const available = await probeAppSafetyAvailability();
      if (cancelled || !available) return;
      const crm = typeof window !== "undefined" ? readStoredCrmToken() : null;
      if (!isSignedIn && !crm) return;
      await Promise.all([
        fetchAiConsent().catch(() => null),
        listBlocks().catch(() => []),
      ]);
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn]);

  const open = isAiConsentPromptOpen();

  const allow = async () => {
    setBusy(true);
    setError(null);
    try {
      const target = getConsentTarget();
      if (target.kind === "shop") {
        setCachedConsent(await grantShopAiConsent(target.sessionId));
      } else if (target.kind === "webchat") {
        setCachedConsent(await grantWebchatAiConsent(target.sessionId, target.token));
      } else {
        await grantAiConsent();
      }
      resolveAiConsentPrompt(true);
    } catch (err) {
      setError(userErrorMessage(err, "save AI consent"));
    } finally {
      setBusy(false);
    }
  };

  const decline = () => {
    setError(null);
    resolveAiConsentPrompt(false);
  };

  return (
    <>
      {children}
      <AiConsentDialog
        open={open}
        providers={currentAiProviders()}
        busy={busy}
        error={error}
        onAllow={() => void allow()}
        onDecline={decline}
      />
    </>
  );
}
