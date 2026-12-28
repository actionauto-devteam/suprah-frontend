"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { apiClient } from "@/lib/api-client";
import { toast } from "sonner";
import { useCrmToken } from "@/hooks/useCrmToken";
import { recoverDevicePush, setDevicePushDisabled } from "@/lib/web-push-subscription";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const CRM_SUBSCRIBE_URL = "/api/crm/timeproof/push/subscribe";
const CRM_STATUS_URL = "/api/crm/timeproof/push/status";

// The auto-sync below runs silently in the background (no toast, no user
// action) every time a component using this hook mounts — a single failed
// attempt (mobile network drop, app backgrounded mid-request, etc.) used to
// just get swallowed and wait for the next mount to try again, which could
// be minutes or hours away. Retrying a few times with backoff right here
// means a transient failure resolves itself within seconds instead of
// depending on the user happening to reopen/navigate the app again.
async function postWithRetry(
  url: string,
  body: unknown,
  headers: Record<string, string>,
  attempts = 3,
): Promise<boolean> {
  for (let i = 0; i < attempts; i++) {
    try {
      await apiClient.post(url, body, { headers });
      return true;
    } catch {
      if (i < attempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, 1500 * (i + 1)));
      }
    }
  }
  return false;
}

function getDeviceHint() {
  if (typeof navigator === "undefined") return "unknown";
  const ua = navigator.userAgent || "";
  const standalone =
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (/iPad|iPhone|iPod/i.test(ua)) return standalone ? "ios-pwa-mobile" : "ios-mobile";
  if (/Android/i.test(ua)) return standalone ? "android-pwa-mobile" : "android-mobile";
  if (/Mobile/i.test(ua)) return standalone ? "pwa-mobile" : "mobile";
  return standalone ? "desktop-pwa" : "desktop";
}

const SUPRASPACE_SUBDOMAIN = "space.suprah-app.com";

type UseCrmWebPushOptions = {
  /** Skip service-worker registration. Main-app routes already register via useWebPush. */
  disabled?: boolean;
};

// Which app registered this subscription — lets the dedicated SupraSpace
// app's notifications stay independent of the main Suprah AI app's
// "Messages" mute toggle (see pushToConversationMembers, backend).
function getAppSource(): "main" | "supraspace" {
  if (typeof window === "undefined") return "main";
  return window.location.hostname === SUPRASPACE_SUBDOMAIN ? "supraspace" : "main";
}

export function useCrmWebPush(options: UseCrmWebPushOptions = {}) {
  const { disabled = false } = options;
  const crmToken = useCrmToken();
  const [isSupported, setIsSupported] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [serverSubscriptionCount, setServerSubscriptionCount] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // False while disabled and until the first check settles. Callers that
  // mount both push hooks use this so they don't treat "not checked yet"
  // as "not subscribed".
  const [hasChecked, setHasChecked] = useState(false);
  const checking = useRef(false);

  const urlBase64ToUint8Array = (base64String: string) => {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  };

  const getServiceWorkerRegistration = useCallback(async () => {
    const hasSupport =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;

    if (!hasSupport) throw new Error("Web Push not supported");

    const existing = await navigator.serviceWorker.getRegistration();
    if (!existing) await navigator.serviceWorker.register("/sw.js");

    return Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("SW timeout")), 12000)
      ),
    ]) as Promise<ServiceWorkerRegistration>;
  }, []);

  const checkSubscription = useCallback(async () => {
    if (disabled) {
      setIsSupported(false);
      setIsSubscribed(false);
      setServerSubscriptionCount(null);
      setIsLoading(false);
      setHasChecked(false);
      return null;
    }

    const markChecked = () => {
      setHasChecked(true);
      setIsLoading(false);
    };

    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      setIsSupported(false);
      markChecked();
      return null;
    }

    try {
      setIsSupported(true);
      const registration = await getServiceWorkerRegistration();
      const subscription = await recoverDevicePush(registration, VAPID_PUBLIC_KEY);
      const token = crmToken || localStorage.getItem("crm_token");

      if (subscription) {
        if (token) {
          const saved = await postWithRetry(
            CRM_SUBSCRIBE_URL,
            { subscription, deviceHint: getDeviceHint(), appSource: getAppSource() },
            { Authorization: `Bearer ${token}` },
          );
          setIsSubscribed(saved);
        } else {
          setIsSubscribed(false);
        }
      } else {
        setIsSubscribed(false);
      }

      if (token) {
        try {
          const status = await apiClient.get(CRM_STATUS_URL, {
            headers: { Authorization: `Bearer ${token}` },
          });
          const data = status.data?.data || status.data || {};
          const hasDeviceList = Array.isArray(data.devices);
          const devices = hasDeviceList ? data.devices : [];
          const count = typeof data.subscriptionCount === "number"
            ? data.subscriptionCount
            : hasDeviceList
              ? devices.length
              : null;
          if (count !== null) setServerSubscriptionCount(count);
          if (data.subscribed === false || count === 0) {
            setIsSubscribed(false);
          }
        } catch {
          // Status is diagnostic. A missing endpoint must not undo a local subscribe.
        }
      }

      return subscription;
    } catch {
      // Ignore — push may not be available in this context
    } finally {
      markChecked();
    }
    return null;
  }, [crmToken, disabled, getServiceWorkerRegistration]);

  useEffect(() => {
    if (disabled) {
      setIsSupported(false);
      setIsSubscribed(false);
      setServerSubscriptionCount(null);
      setIsLoading(false);
      setHasChecked(false);
      return;
    }
    let lastCheck = 0;
    const refresh = () => {
      if (checking.current || document.visibilityState === 'hidden') return;
      if (Date.now() - lastCheck < 15_000) return;
      lastCheck = Date.now();
      checking.current = true;
      void checkSubscription().finally(() => { checking.current = false; });
    };
    refresh();
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [disabled, checkSubscription]);

  const subscribe = async (): Promise<"subscribed" | "permission-rejected" | "failed"> => {
    if (disabled) return "failed";
    if (!VAPID_PUBLIC_KEY) {
      toast.error("Push key is missing. Please contact support.");
      return "failed";
    }

    try {
      setIsLoading(true);

      if (Notification.permission === "denied") {
        toast.error("Notifications are blocked. Please allow them in browser settings.");
        return "permission-rejected";
      }

      if (Notification.permission === "default") {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          toast.error("Notification permission not granted.");
          return "permission-rejected";
        }
      }

      const registration = await getServiceWorkerRegistration();
      setDevicePushDisabled(false);
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });

      const token = crmToken || localStorage.getItem("crm_token");
      if (!token) {
        toast.error("CRM session is still loading. Please try again.");
        return "failed";
      }
      const saved = await postWithRetry(
        CRM_SUBSCRIBE_URL,
        { subscription, deviceHint: getDeviceHint(), appSource: getAppSource() },
        { Authorization: `Bearer ${token}` },
      );
      if (!saved) {
        toast.error("Failed to enable notifications. Please try again.");
        return "failed";
      }

      setIsSubscribed(true);
      setServerSubscriptionCount((count) => (count && count > 0 ? count : 1));
      toast.success("Device notifications enabled!");
      return "subscribed";
    } catch (error) {
      console.error("[CrmWebPush] Subscribe failed:", error);
      toast.error("Failed to enable notifications.");
      return "failed";
    } finally {
      setIsLoading(false);
    }
  };

  const unsubscribe = async () => {
    try {
      setIsLoading(true);
      setDevicePushDisabled(true);
      const registration = await getServiceWorkerRegistration();
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await subscription.unsubscribe();
        const token = crmToken || localStorage.getItem("crm_token");
        await apiClient.delete(CRM_SUBSCRIBE_URL, {
          data: { endpoint: subscription.endpoint },
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        setIsSubscribed(false);
        toast.info("Device notifications disabled.");
      }
      setIsSubscribed(false);
    } catch (error) {
      console.error("[CrmWebPush] Unsubscribe failed:", error);
      toast.error("Failed to disable notifications.");
    } finally {
      setIsLoading(false);
    }
  };

  return {
    isSupported,
    isSubscribed,
    serverSubscriptionCount,
    isLoading,
    hasChecked,
    subscribe,
    unsubscribe,
    refreshSubscription: checkSubscription,
  };
}
