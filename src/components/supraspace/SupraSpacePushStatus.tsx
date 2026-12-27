"use client";

import * as React from "react";
import { Bell, Loader2, Send } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useCrmWebPush } from "@/hooks/useCrmWebPush";
import { useCrmToken } from "@/hooks/useCrmToken";
import { detectIosBrowser, detectStandaloneDisplay } from "@/lib/push-reminder";
import {
  CRM_PUSH_STATUS_URL,
  CRM_PUSH_TEST_URL,
  formatPushRequestError,
  formatTestPushResult,
  resolveDevicePushStatusLabel,
  vapidFingerprintsMatch,
  vapidPublicKeyFingerprint,
} from "@/lib/push-status";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

export function SupraSpacePushStatus() {
  const crmToken = useCrmToken();
  const { isSupported, isSubscribed, isLoading, subscribe, refreshSubscription } = useCrmWebPush();
  const [permission, setPermission] = React.useState<string>("default");
  const [isIos, setIsIos] = React.useState(false);
  const [isStandalone, setIsStandalone] = React.useState(false);
  const [serverFingerprint, setServerFingerprint] = React.useState<string | null>(null);
  const [statusError, setStatusError] = React.useState<string | null>(null);
  const [testing, setTesting] = React.useState(false);
  const [enabling, setEnabling] = React.useState(false);
  const [testResult, setTestResult] = React.useState<string | null>(null);

  React.useEffect(() => {
    const userAgent = navigator.userAgent || "";
    const hasMsStream = typeof (window as Window & { MSStream?: unknown }).MSStream !== "undefined";
    setIsIos(detectIosBrowser(userAgent, hasMsStream));
    const displayStandalone = window.matchMedia?.("(display-mode: standalone)")?.matches ?? false;
    const navigatorStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsStandalone(detectStandaloneDisplay(displayStandalone, navigatorStandalone));
    setPermission(typeof Notification !== "undefined" ? Notification.permission : "unsupported");
  }, [isSubscribed]);

  React.useEffect(() => {
    const token = crmToken || (typeof window !== "undefined" ? localStorage.getItem("crm_token") : null);
    if (!token) return;
    let cancelled = false;
    apiClient.get(CRM_PUSH_STATUS_URL, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => {
        if (cancelled) return;
        const data = response.data?.data || response.data || {};
        setServerFingerprint(typeof data.vapidPublicKeyFingerprint === "string" ? data.vapidPublicKeyFingerprint : null);
        setStatusError(null);
      })
      .catch((error) => {
        if (cancelled) return;
        const status = (error as { response?: { status?: number } }).response?.status;
        if (status === 404) {
          setStatusError(null);
          return;
        }
        setStatusError(formatPushRequestError(error));
      });
    return () => {
      cancelled = true;
    };
  }, [crmToken, isSubscribed]);

  const label = resolveDevicePushStatusLabel({
    isSubscribed,
    permission,
    isIos,
    isStandalone,
    isSupported,
  });
  const vapidMatch = vapidFingerprintsMatch(VAPID_PUBLIC_KEY, serverFingerprint);
  const localFingerprint = vapidPublicKeyFingerprint(VAPID_PUBLIC_KEY);
  const needsEnable = label !== "Subscribed on this device"
    && label !== "Blocked in iOS/Browser Settings"
    && label !== "Add to Home Screen required on iPhone Safari";

  const enable = async () => {
    setEnabling(true);
    try {
      await subscribe();
      await refreshSubscription();
      setPermission(typeof Notification !== "undefined" ? Notification.permission : "unsupported");
    } finally {
      setEnabling(false);
    }
  };

  const sendTest = async () => {
    const token = crmToken || (typeof window !== "undefined" ? localStorage.getItem("crm_token") : null);
    setTesting(true);
    setTestResult(null);
    try {
      const response = await apiClient.post(CRM_PUSH_TEST_URL, {}, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      setTestResult(formatTestPushResult(response.data?.data || response.data));
    } catch (error) {
      const status = (error as { response?: { status?: number } }).response?.status;
      if (status === 404) {
        setTestResult("404: Test push is not available on this server yet.");
      } else {
        setTestResult(formatPushRequestError(error));
      }
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="ss4-settings-row py-3.5" style={{ borderBottom: "1px solid var(--border-1)" }}>
      <div className="flex items-start gap-3 min-w-0">
        <Bell className="h-4 w-4 shrink-0 mt-0.5" style={{ color: "var(--text-secondary)" }} />
        <div className="min-w-0 flex-1">
          <p style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>Push status</p>
          <p style={{ fontSize: 12, color: "var(--text-secondary)" }}>{isLoading ? "Checking this device…" : label}</p>
          {vapidMatch === false && (
            <p className="mt-1.5 rounded-lg px-2.5 py-1.5" style={{ fontSize: 11, color: "#f59e0b", background: "rgba(245,158,11,0.12)" }}>
              Push key mismatch: this app is using {localFingerprint}, server reports {serverFingerprint}. Notifications may fail until the keys match.
            </p>
          )}
          {statusError && (
            <p className="mt-1" style={{ fontSize: 11, color: "var(--text-tertiary)" }}>{statusError}</p>
          )}
          {label === "Add to Home Screen required on iPhone Safari" && (
            <p className="mt-1" style={{ fontSize: 11, color: "var(--text-tertiary)", lineHeight: 1.45 }}>
              Tap Share, then Add to Home Screen, and open SupraSpace from the Home Screen icon.
            </p>
          )}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {needsEnable && (
              <button
                type="button"
                disabled={enabling || isLoading}
                onClick={() => void enable()}
                className="ss4-settings-action h-8 px-3.5"
                style={{ fontSize: 12, opacity: enabling || isLoading ? 0.6 : 1 }}
              >
                {enabling ? "Working…" : isSubscribed ? "Re-sync Notifications" : "Enable / Re-sync Notifications"}
              </button>
            )}
            {label === "Subscribed on this device" && (
              <button
                type="button"
                disabled={enabling || isLoading}
                onClick={() => void enable()}
                className="ss4-settings-action h-8 px-3.5"
                style={{ fontSize: 12, opacity: enabling || isLoading ? 0.6 : 1 }}
              >
                Re-sync Notifications
              </button>
            )}
            <button
              type="button"
              disabled={testing}
              onClick={() => void sendTest()}
              className="ss4-settings-action h-8 px-3.5 inline-flex items-center gap-1.5"
              style={{ fontSize: 12, opacity: testing ? 0.6 : 1 }}
            >
              {testing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
              Send Test Push
            </button>
          </div>
          {testResult && (
            <p className="mt-1.5" style={{ fontSize: 12, color: "var(--text-secondary)" }}>{testResult}</p>
          )}
        </div>
      </div>
    </div>
  );
}
