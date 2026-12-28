"use client";

import React, { useState, useEffect } from "react";
import { useCrmWebPush } from "@/hooks/useCrmWebPush";
import { usePwaNagSlot } from "@/hooks/usePwaNagSlot";
import { usePersistentPromptDismissal } from "@/hooks/usePersistentPromptDismissal";
import {
  crmPushPromptPermissionAllowsAsk,
  LEGACY_CRM_PUSH_PROMPT_DISMISSAL_KEY,
  legacyPushPromptSuppressed,
  PUSH_REMINDER_DISMISSAL_KEY,
  recoverSupersededPushNags,
} from "@/lib/push-reminder";
import { Bell, X, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { motion, AnimatePresence } from "framer-motion";

interface CrmPushPromptProps {
  role: string;
}

export function CrmPushPrompt({ role }: CrmPushPromptProps) {
  const { isSupported, isSubscribed, subscribe, isLoading, serverSubscriptionCount } = useCrmWebPush();
  const [showPrompt, setShowPrompt] = useState(false);
  const permission = typeof Notification !== "undefined" ? Notification.permission : "default";
  const { isDismissed: isPermanentlyDismissed, dismiss: dismissPermanently, undismiss } = usePersistentPromptDismissal(LEGACY_CRM_PUSH_PROMPT_DISMISSAL_KEY);
  const { isDismissed: campaignDismissed } = usePersistentPromptDismissal(PUSH_REMINDER_DISMISSAL_KEY);
  // Same shared mutex as DashboardNotifications/AutrixWelcomeGate/InstallPrompt/
  // PushPrompt/IOSInstallHint — this was previously the one nag that could
  // still double up with those on /crm/* routes since it never coordinated.
  // Priority 1 loses to the Dec 2026 reminder (1.5), and this prompt also
  // stays quiet until that reminder is dismissed.
  const slot = usePwaNagSlot("crm-push", 1);

  useEffect(() => {
    if (campaignDismissed !== true) return;
    recoverSupersededPushNags(window.localStorage);
    if (window.localStorage.getItem(LEGACY_CRM_PUSH_PROMPT_DISMISSAL_KEY) !== "1") undismiss();
  }, [campaignDismissed, undismiss]);

  const needsEnable = !isSubscribed || serverSubscriptionCount === 0;
  const grantedButUnsubscribed = permission === "granted" && needsEnable;

  useEffect(() => {
    if (legacyPushPromptSuppressed(campaignDismissed)) {
      setShowPrompt(false);
      slot.release();
      return;
    }
    if (
      !role ||
      !isSupported ||
      !needsEnable ||
      isLoading ||
      isPermanentlyDismissed !== false ||
      !crmPushPromptPermissionAllowsAsk(permission)
    ) return;

    const timer = setTimeout(() => {
      setShowPrompt(true);
      slot.request();
    }, grantedButUnsubscribed ? 1200 : 5000);
    return () => clearTimeout(timer);
  }, [
    role,
    isSupported,
    needsEnable,
    isLoading,
    isPermanentlyDismissed,
    campaignDismissed,
    permission,
    grantedButUnsubscribed,
    slot.request,
    slot.release,
  ]);

  useEffect(() => {
    if (isSubscribed && serverSubscriptionCount !== 0) slot.release();
  }, [isSubscribed, serverSubscriptionCount, slot.release]);

  const handleDismiss = () => {
    dismissPermanently();
    setShowPrompt(false);
    slot.release();
  };

  const handlePermanentDismiss = () => {
    dismissPermanently();
    setShowPrompt(false);
    slot.release();
  };

  const handleSubscribe = async () => {
    const result = await subscribe();
    if (result === "permission-rejected") dismissPermanently();
    setShowPrompt(false);
    slot.release();
  };

  if (!showPrompt || !slot.isActive) return null;

  const title = grantedButUnsubscribed ? "Finish enabling notifications" : "Enable Notifications";
  const body = grantedButUnsubscribed
    ? "This device already allowed notifications, but it is not subscribed on the server. Re-sync to start receiving alerts again."
    : "Get notified on any device when you receive messages or are mentioned — even when the app is closed.";
  const actionLabel = grantedButUnsubscribed ? "Re-sync Notifications" : "Enable";

  return (
    <AnimatePresence>
      <motion.div
        initial={{ y: -20, opacity: 0, scale: 0.95 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: -10, opacity: 0, scale: 0.95 }}
        className="fixed top-20 inset-x-6 z-45 mx-auto max-w-sm sm:left-auto sm:right-6 sm:w-90"
      >
        <div className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950/95 p-5 shadow-2xl backdrop-blur-xl ring-1 ring-white/5">
          <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-amber-500/10 blur-3xl" />

          <button
            onClick={handleDismiss}
            aria-label="Don't show notification prompt again"
            className="absolute right-4 top-4 text-zinc-600 hover:text-zinc-400 transition-colors p-1"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 border border-amber-500/20">
              <Bell className="h-5 w-5 text-amber-400" />
            </div>

            <div className="flex-1 pr-4">
              <h3 className="text-sm font-bold tracking-tight text-zinc-100">
                {title}
              </h3>
              <p className="mt-1 text-xs text-zinc-400 leading-normal">
                {body}
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 text-[10px] text-zinc-600 font-medium uppercase tracking-wider">
                <ShieldAlert className="h-3 w-3" />
                SupraSpace Push
              </div>
              <div className="flex shrink-0 gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleDismiss}
                className="text-xs h-8 px-3 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50 transition-all font-semibold"
              >
                Dismiss
              </Button>
              <Button
                size="sm"
                onClick={handleSubscribe}
                disabled={isLoading}
                className="text-xs h-8 px-4 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold shadow-lg shadow-amber-500/20 active:scale-95 transition-all"
              >
                {actionLabel}
              </Button>
              </div>
            </div>
            <button
              type="button"
              onClick={handlePermanentDismiss}
              className="mx-auto block text-xs font-medium text-zinc-500 underline-offset-4 hover:text-zinc-300 hover:underline"
            >
              Don&apos;t show again
            </button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
