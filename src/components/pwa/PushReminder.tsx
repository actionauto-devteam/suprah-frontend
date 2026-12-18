"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, BellOff, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/providers/AuthProvider";
import { useWebPush } from "@/hooks/useWebPush";
import { useCrmWebPush } from "@/hooks/useCrmWebPush";
import { usePwaNagSlot } from "@/hooks/usePwaNagSlot";
import { usePersistentPromptDismissal } from "@/hooks/usePersistentPromptDismissal";
import { useIsNativeApp } from "@/components/mobile/useIsNativeApp";
import { useNativePushController } from "@/components/pwa/NativePushManager";
import {
  PUSH_REMINDER_DISMISSAL_KEY,
  PUSH_REMINDER_NAG_ID,
  PUSH_REMINDER_NAG_PRIORITY,
  PUSH_REMINDER_SHOW_DELAY_MS,
  detectIosBrowser,
  detectStandaloneDisplay,
  dismissSupersededPushNags,
  isCrmOrSupraSpacePushContext,
  LEGACY_CRM_PUSH_PROMPT_DISMISSAL_KEY,
  LEGACY_PUSH_PROMPT_DISMISSAL_KEY,
  pushReminderCopy,
  pushReminderSurface,
  pushSubscribeTarget,
  resolvePushReminderMode,
  type PushReminderPermission,
} from "@/lib/push-reminder";

function readPermission(): PushReminderPermission {
  if (typeof Notification === "undefined") return "unsupported";
  const value = Notification.permission;
  if (value === "default" || value === "granted" || value === "denied") return value;
  return "unsupported";
}

/**
 * One-time December 2026 ask for every signed-in user who is not currently
 * subscribed. Mounted once from the root layout so dashboards, other
 * main-app routes, and SupraSpace share a single card. Inside the Capacitor
 * iOS app the card asks for APNs instead of web push. Only one web push hook
 * is allowed to touch the service worker, and neither runs in the native app:
 * CRM and SupraSpace use `useCrmWebPush`, everything else uses `useWebPush`.
 */
export function PushReminder() {
  const pathname = usePathname();
  const { isLoaded, isSignedIn } = useAuth();
  const isNativeApp = useIsNativeApp();
  const native = useNativePushController();
  const hostname = typeof window !== "undefined" ? window.location.hostname : null;
  const isCrmContext = isCrmOrSupraSpacePushContext(pathname, hostname);
  const surface = pushReminderSurface(pathname, hostname);
  const target = pushSubscribeTarget(isCrmContext);

  const web = useWebPush({ disabled: isCrmContext || isNativeApp });
  const crm = useCrmWebPush({ disabled: !isCrmContext || isNativeApp });
  const active = target === "crm" ? crm : web;

  const { isDismissed, dismiss: dismissCampaign } = usePersistentPromptDismissal(PUSH_REMINDER_DISMISSAL_KEY);
  const { dismiss: dismissLegacyPush } = usePersistentPromptDismissal(LEGACY_PUSH_PROMPT_DISMISSAL_KEY);
  const { dismiss: dismissLegacyCrm } = usePersistentPromptDismissal(LEGACY_CRM_PUSH_PROMPT_DISMISSAL_KEY);
  const slot = usePwaNagSlot(PUSH_REMINDER_NAG_ID, PUSH_REMINDER_NAG_PRIORITY);

  const [envReady, setEnvReady] = useState(false);
  const [permission, setPermission] = useState<PushReminderPermission>("unsupported");
  const [isIos, setIsIos] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const readEnvironmentRef = useRef<() => void>(() => {});

  useEffect(() => {
    const readEnvironment = () => {
      const userAgent = navigator.userAgent || "";
      const hasMsStream = typeof (window as Window & { MSStream?: unknown }).MSStream !== "undefined";
      setIsIos(detectIosBrowser(userAgent, hasMsStream));
      const displayStandalone = window.matchMedia?.("(display-mode: standalone)")?.matches ?? false;
      const navigatorStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
      setIsStandalone(detectStandaloneDisplay(displayStandalone, navigatorStandalone));
      setPermission(readPermission());
      setEnvReady(true);
    };
    readEnvironmentRef.current = readEnvironment;
    readEnvironment();
    const onVisible = () => {
      if (document.visibilityState === "visible") readEnvironment();
    };
    window.addEventListener("focus", readEnvironment);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", readEnvironment);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const mode = resolvePushReminderMode({
    signedIn: isLoaded && isSignedIn,
    dismissed: isDismissed,
    isSubscribed: active.isSubscribed,
    isLoading: isNativeApp ? false : (!envReady || !active.hasChecked),
    isSupported: active.isSupported,
    permission,
    isIos,
    isStandalone,
    isNativeApp,
    nativeIos: isNativeApp
      ? {
          permission: native.permission,
          registered: native.registered,
          checking: !native.active || native.checking,
          syncing: native.syncing,
        }
      : null,
  });

  useEffect(() => {
    if (mode === "hidden") {
      setVisible(false);
      slot.release();
      return;
    }
    const timer = window.setTimeout(() => {
      setVisible(true);
      slot.request();
    }, PUSH_REMINDER_SHOW_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [mode, slot.request, slot.release]);

  const hide = () => {
    setVisible(false);
    slot.release();
  };

  const dismiss = () => {
    dismissSupersededPushNags(window.localStorage, dismissLegacyPush, dismissLegacyCrm);
    dismissCampaign();
    hide();
  };

  const handleEnable = async () => {
    if (pending) return;
    setPending(true);
    try {
      if (isNativeApp) {
        await native.requestAndRegister();
        return;
      }
      const subscribe = target === "crm" ? crm.subscribe : web.subscribe;
      const result = await subscribe();
      readEnvironmentRef.current();
      if (result === "subscribed") {
        dismissCampaign();
        hide();
      }
    } finally {
      setPending(false);
    }
  };

  if (!visible || !slot.isActive || mode === "hidden") return null;

  const copy = pushReminderCopy(mode, surface, { nativeIos: isNativeApp });
  const Icon = mode === "blocked" ? BellOff : mode === "ios-home-screen" ? Share : Bell;
  const iconClass = mode === "blocked"
    ? "bg-amber-500/10 text-amber-500"
    : mode === "ios-home-screen"
      ? "bg-sky-500/10 text-sky-500"
      : "bg-emerald-500/10 text-emerald-500";
  const glowClass = mode === "blocked"
    ? "bg-amber-500/10"
    : mode === "ios-home-screen"
      ? "bg-sky-500/10"
      : "bg-emerald-500/10";

  return (
    <AnimatePresence>
      <motion.section
        role="region"
        aria-labelledby="push-reminder-title"
        aria-describedby="push-reminder-body"
        aria-live="polite"
        data-push-reminder-mode={mode}
        data-push-reminder-surface={surface}
        data-push-reminder-native={isNativeApp ? "ios" : "web"}
        initial={{ y: -16, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: -8, opacity: 0, scale: 0.98 }}
        className="fixed inset-x-4 z-45 mx-auto max-w-md top-[max(4.5rem,calc(env(safe-area-inset-top)+3.5rem))]"
      >
        <div className="relative overflow-hidden rounded-2xl border border-border/50 bg-card/95 p-5 shadow-2xl backdrop-blur-xl ring-1 ring-black/5 dark:ring-white/10">
          <div className={`absolute -right-10 -top-10 h-32 w-32 rounded-full blur-3xl ${glowClass}`} />
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss notification reminder"
            className="absolute right-4 top-4 p-1 text-muted-foreground/50 transition-colors hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-start gap-4">
            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-inner ${iconClass}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div className="flex-1 pr-4">
              <h3 id="push-reminder-title" className="text-sm font-bold tracking-tight text-foreground">
                {copy.title}
              </h3>
              <p id="push-reminder-body" className="mt-1 text-xs leading-normal text-muted-foreground">
                {copy.body}
              </p>
            </div>
          </div>
          <div className="mt-5 space-y-3">
            {copy.actionLabel ? (
              <Button
                type="button"
                onClick={handleEnable}
                disabled={pending}
                className="h-10 w-full rounded-xl bg-emerald-600 text-sm font-bold text-white shadow-lg shadow-emerald-500/20 hover:bg-emerald-500 active:scale-[0.98]"
              >
                {pending ? "Turning on…" : copy.actionLabel}
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={dismiss}
                className="h-10 w-full rounded-xl text-sm font-semibold"
              >
                {copy.dismissLabel}
              </Button>
            )}
            {copy.actionLabel ? (
              <button
                type="button"
                onClick={dismiss}
                className="mx-auto block text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                {copy.dismissLabel}
              </button>
            ) : null}
          </div>
        </div>
      </motion.section>
    </AnimatePresence>
  );
}
