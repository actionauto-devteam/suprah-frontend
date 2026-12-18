"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { useAuth } from "@/providers/AuthProvider";
import { useCrmToken } from "@/hooks/useCrmToken";
import { syncNativePushRegistration } from "@/lib/native-push-client";
import {
  isNativeIosCapacitor,
  isNativePushRegistered,
  NATIVE_PUSH_RESYNC_EVENT,
  normalizeApnsToken,
  normalizeNativePushPermission,
  openNativePushTarget,
  readNativePushSync,
  readNativePushToken,
  shouldAutoRegisterNativePush,
  shouldOpenNativePushAction,
  summarizeForegroundPush,
  writeNativePushToken,
  type NativePushPermission,
} from "@/lib/native-push";

export type NativePushRequestResult = "granted" | "denied" | "prompt" | "failed";

export interface NativePushController {
  active: boolean;
  permission: NativePushPermission;
  registered: boolean;
  checking: boolean;
  syncing: boolean;
  requestAndRegister: () => Promise<NativePushRequestResult>;
}

declare global {
  interface Window {
    __SUPRAH_APNS_ENVIRONMENT__?: string;
  }
}

export function useNativePush(): NativePushController {
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuth();
  const crmToken = useCrmToken();
  const routerRef = useRef(router);
  const mainRef = useRef(false);
  const crmRef = useRef<string | null>(null);
  const activeRef = useRef(false);
  const tokenRef = useRef<string | null>(null);
  const [active, setActive] = useState(false);
  const [permission, setPermission] = useState<NativePushPermission>("unknown");
  const [deviceToken, setDeviceToken] = useState<string | null>(null);
  const [registered, setRegistered] = useState(false);
  const [checking, setChecking] = useState(true);
  const [syncing, setSyncing] = useState(false);

  routerRef.current = router;
  mainRef.current = isLoaded && isSignedIn;
  crmRef.current = crmToken;
  activeRef.current = active;

  const syncCurrent = useCallback(async () => {
    const token = tokenRef.current;
    if (!token) return false;
    const mainSignedIn = mainRef.current;
    const crm = crmRef.current || (typeof window !== "undefined" ? window.localStorage.getItem("crm_token") : null);
    if (!mainSignedIn && !crm) {
      setRegistered(false);
      return false;
    }
    const ok = await syncNativePushRegistration({
      token,
      mainSignedIn,
      crmToken: crm,
    });
    setRegistered(ok);
    return ok;
  }, []);

  useEffect(() => {
    let cancelled = false;
    const handles: PluginListenerHandle[] = [];
    const track = (handle: PluginListenerHandle) => {
      if (cancelled) void handle.remove();
      else handles.push(handle);
    };

    const boot = async () => {
      const native = isNativeIosCapacitor({
        isNativePlatform: Capacitor.isNativePlatform(),
        platform: Capacitor.getPlatform(),
      });
      if (!native) {
        setActive(false);
        setChecking(false);
        return;
      }
      setActive(true);
      setChecking(true);
      const stored = readNativePushToken(window.localStorage);
      if (stored) {
        tokenRef.current = stored;
        setDeviceToken(stored);
      }
      try {
        track(await PushNotifications.addListener("registration", (token) => {
          const value = normalizeApnsToken(token?.value);
          if (!value) return;
          tokenRef.current = value;
          writeNativePushToken(window.localStorage, value);
          setDeviceToken(value);
        }));
        track(await PushNotifications.addListener("registrationError", (error) => {
          console.warn("[NativePush] APNs registration failed", error?.error || error);
          setSyncing(false);
        }));
        track(await PushNotifications.addListener("pushNotificationReceived", (notification) => {
          try {
            summarizeForegroundPush(notification);
          } catch (error) {
            console.warn("[NativePush] Ignored a foreground notification", error);
          }
        }));
        track(await PushNotifications.addListener("pushNotificationActionPerformed", (action) => {
          try {
            if (!shouldOpenNativePushAction(action?.actionId)) return;
            openNativePushTarget(action?.notification?.data, window.location.href, {
              push: (path) => routerRef.current.push(path),
              assign: (href) => window.location.assign(href),
            });
          } catch (error) {
            console.warn("[NativePush] Ignored a notification tap", error);
          }
        }));
        if (cancelled) return;
        const status = await PushNotifications.checkPermissions();
        if (cancelled) return;
        const nextPermission = normalizeNativePushPermission(status?.receive);
        setPermission(nextPermission);
        if (shouldAutoRegisterNativePush(nextPermission)) {
          setSyncing(true);
          await PushNotifications.register();
        }
      } catch (error) {
        console.warn("[NativePush] Setup failed", error);
        setSyncing(false);
      } finally {
        if (!cancelled) setChecking(false);
      }
    };

    void boot();
    return () => {
      cancelled = true;
      handles.forEach((handle) => {
        void handle.remove();
      });
    };
  }, []);

  useEffect(() => {
    if (!active || !deviceToken || permission !== "granted") return;
    let cancelled = false;
    setSyncing(true);
    void syncCurrent().finally(() => {
      if (!cancelled) setSyncing(false);
    });
    return () => {
      cancelled = true;
    };
  }, [active, deviceToken, permission, isLoaded, isSignedIn, crmToken, syncCurrent]);

  useEffect(() => {
    if (!syncing) return;
    const timer = window.setTimeout(() => setSyncing(false), 12000);
    return () => window.clearTimeout(timer);
  }, [syncing]);

  useEffect(() => {
    if (!active) return;
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      void PushNotifications.checkPermissions()
        .then(async (status) => {
          const nextPermission = normalizeNativePushPermission(status?.receive);
          setPermission(nextPermission);
          if (shouldAutoRegisterNativePush(nextPermission)) {
            await PushNotifications.register();
          }
        })
        .catch((error) => {
          console.warn("[NativePush] Permission refresh failed", error);
        });
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [active]);

  useEffect(() => {
    const onResync = () => {
      void syncCurrent();
    };
    window.addEventListener(NATIVE_PUSH_RESYNC_EVENT, onResync);
    return () => window.removeEventListener(NATIVE_PUSH_RESYNC_EVENT, onResync);
  }, [syncCurrent]);

  useEffect(() => {
    if (!active || permission !== "granted") return;
    const synced = readNativePushSync(window.localStorage);
    const crm = crmToken || window.localStorage.getItem("crm_token");
    setRegistered(isNativePushRegistered({
      token: deviceToken,
      mainSignedIn: isLoaded && isSignedIn,
      crmToken: crm,
      synced,
    }));
  }, [active, permission, deviceToken, isLoaded, isSignedIn, crmToken]);

  const requestAndRegister = useCallback(async (): Promise<NativePushRequestResult> => {
    if (!activeRef.current) return "failed";
    try {
      const status = await PushNotifications.requestPermissions();
      const nextPermission = normalizeNativePushPermission(status?.receive);
      setPermission(nextPermission);
      if (nextPermission !== "granted") {
        setSyncing(false);
        return nextPermission === "denied" ? "denied" : "prompt";
      }
      setSyncing(true);
      await PushNotifications.register();
      if (tokenRef.current) {
        try {
          await syncCurrent();
        } finally {
          setSyncing(false);
        }
      }
      return "granted";
    } catch (error) {
      console.warn("[NativePush] Could not turn on notifications", error);
      setSyncing(false);
      return "failed";
    }
  }, [syncCurrent]);

  return {
    active,
    permission,
    registered,
    checking,
    syncing,
    requestAndRegister,
  };
}
