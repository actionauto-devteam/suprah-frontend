"use client";

import * as React from "react";
import { Fingerprint, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/providers/AuthProvider";
import {
  PASSKEY_PROMPT_DISMISSED_KEY,
  defaultPasskeyDeviceName,
  isPasskeyCancellation,
  isPasskeyUnsupported,
  listPasskeys,
  platformPasskeysAvailable,
  registerPasskey,
} from "@/lib/passkey";

export function PasskeyEnrollPrompt() {
  const { isLoaded, isSignedIn, authIndeterminate } = useAuth();
  const [visible, setVisible] = React.useState(false);
  const [enrolling, setEnrolling] = React.useState(false);

  React.useEffect(() => {
    if (!isLoaded || !isSignedIn || authIndeterminate) return;
    if (typeof window === "undefined") return;
    if (window.location.pathname.startsWith("/sign-in")) return;
    if (window.location.pathname.startsWith("/sign-document/")) return;
    if (window.location.pathname.startsWith("/test-drive-agreement/") || window.location.pathname.startsWith("/test-drive-agreement-copy/") || window.location.pathname.startsWith("/test-drive-agreement-addendum/") || window.location.pathname.startsWith("/test-drive-agreement-addendum-copy/")) return;
    if (window.location.pathname === "/crm/appointments/tv") return;
    try {
      if (localStorage.getItem(PASSKEY_PROMPT_DISMISSED_KEY) === "1") return;
    } catch {
      return;
    }

    let cancelled = false;
    (async () => {
      const supported = await platformPasskeysAvailable();
      if (!supported || cancelled) return;
      try {
        const passkeys = await listPasskeys();
        if (!cancelled && passkeys.length === 0) setVisible(true);
      } catch (err) {
        if (!isPasskeyUnsupported(err) && !cancelled) {
          // Keep the prompt hidden if we cannot confirm the user has zero passkeys.
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authIndeterminate, isLoaded, isSignedIn]);

  const dismiss = () => {
    try {
      localStorage.setItem(PASSKEY_PROMPT_DISMISSED_KEY, "1");
    } catch {
      // Ignore storage failures.
    }
    setVisible(false);
  };

  const enable = async () => {
    setEnrolling(true);
    try {
      await registerPasskey(defaultPasskeyDeviceName());
      toast.success("Face ID / passkey is ready on this device.");
      dismiss();
    } catch (err) {
      if (isPasskeyCancellation(err)) return;
      if (isPasskeyUnsupported(err)) {
        dismiss();
        return;
      }
      toast.error("Could not enable Face ID / passkey on this device.");
    } finally {
      setEnrolling(false);
    }
  };

  if (!visible) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-md rounded-xl border border-border bg-card p-4 shadow-lg sm:left-auto">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 rounded-lg bg-emerald-500/10 p-2 text-emerald-600">
          <Fingerprint className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Enable Face ID / biometric sign-in?</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Use Face ID, Touch ID, or Windows Hello next time so you stay signed in faster.
          </p>
          <div className="mt-3 flex gap-2">
            <Button type="button" size="sm" onClick={() => void enable()} disabled={enrolling}>
              Enable
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={dismiss}>
              Not now
            </Button>
          </div>
        </div>
        <button
          type="button"
          onClick={dismiss}
          className="rounded-md p-1 text-muted-foreground hover:text-foreground"
          aria-label="Dismiss Face ID prompt"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
