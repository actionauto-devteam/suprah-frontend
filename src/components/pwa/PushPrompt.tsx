"use client";

import React, { useState, useEffect } from "react";
import { useWebPush } from "@/hooks/useWebPush";
import { usePwaNagSlot } from "@/hooks/usePwaNagSlot";
import { usePersistentPromptDismissal } from "@/hooks/usePersistentPromptDismissal";
import { Bell, X, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { motion, AnimatePresence } from "framer-motion";
import { usePathname } from "next/navigation";
import {
    isCrmOrSupraSpacePushContext,
    legacyPushPromptSuppressed,
    PUSH_REMINDER_DISMISSAL_KEY,
    recoverSupersededPushNags,
} from "@/lib/push-reminder";

// SupraSpace already registers its own SW and handles its own push
// subscription via CrmPushPrompt/useCrmWebPush() — this prompt's UI never
// shows there anyway (see isDashboard/scope checks below), so running this
// hook's SW registration + navigator.serviceWorker.ready race there too is
// pure redundant work. On a brand-new origin (the SupraSpace subdomain's
// first-ever visit, no cached SW) that race can genuinely exceed the 12s
// timeout, producing a noisy "[WebPush] Initialization error or timeout"
// console warning for a prompt that was never going to render.
const PUSH_PROMPT_DISABLED_KEY = "push_prompt_disabled";

export function PushPrompt() {
    const pathname = usePathname();
    const isSupraSpaceContext = isCrmOrSupraSpacePushContext(
        pathname,
        typeof window !== "undefined" ? window.location.hostname : null,
    );
    const { isSupported, isSubscribed, subscribe, isLoading } = useWebPush({ disabled: isSupraSpaceContext });
    const [showPrompt, setShowPrompt] = useState(false);
    const { isDismissed: isPermanentlyDismissed, dismiss: dismissPermanently, undismiss } = usePersistentPromptDismissal(PUSH_PROMPT_DISABLED_KEY);
    const { isDismissed: campaignDismissed } = usePersistentPromptDismissal(PUSH_REMINDER_DISMISSAL_KEY);
    // Lower priority than InstallPrompt/IOSInstallHint (2) — the ability to
    // add-to-home-screen is more actionable/rarer than a re-askable push
    // opt-in, so this one yields the shared slot to those first.
    // The Dec 2026 reminder sits at 1.5 and also suppresses this prompt until
    // that reminder itself is dismissed, so the two never show together.
    const slot = usePwaNagSlot("push", 1);

    useEffect(() => {
        if (legacyPushPromptSuppressed(campaignDismissed)) {
            setShowPrompt(false);
            slot.release();
            return;
        }
        if (campaignDismissed === true) {
            recoverSupersededPushNags(window.localStorage);
            if (window.localStorage.getItem(PUSH_PROMPT_DISABLED_KEY) !== "1") undismiss();
        }
        // If not supported, already subscribed, or loading, do nothing
        if (
            !isSupported ||
            isSubscribed ||
            isLoading ||
            isPermanentlyDismissed !== false ||
            Notification.permission !== "default"
        ) return;

        // Trigger logic: only show on dashboards (post-milestone entry points)
        const isDashboard = pathname?.includes('/driver') ||
            pathname?.includes('/customer') ||
            pathname?.includes('/admin');

        if (!isDashboard) return;

        // SCOPE PROTECTION: Strictly exclude CRM/SupraSpace routes as per user instruction
        if (isSupraSpaceContext) return;

        // Show prompt after a delay to ensure it feels non-intrusive
        const timer = setTimeout(() => {
            setShowPrompt(true);
            slot.request();
        }, 4000);
        return () => clearTimeout(timer);
    }, [isSupported, isSubscribed, isLoading, isPermanentlyDismissed, campaignDismissed, pathname, isSupraSpaceContext, slot.request, slot.release, undismiss]);

    useEffect(() => {
        if (isSubscribed) slot.release();
    }, [isSubscribed, slot.release]);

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

    return (
        <AnimatePresence>
            <motion.div
                initial={{ y: 100, opacity: 0, scale: 0.95 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                exit={{ y: 50, opacity: 0, scale: 0.95 }}
                className="fixed bottom-6 inset-x-6 z-45 mx-auto max-w-md md:inset-x-auto md:right-8 md:w-95"
            >
                <div className="relative overflow-hidden rounded-2xl border border-border/40 bg-card/80 p-5 shadow-2xl backdrop-blur-xl ring-1 ring-black/5 dark:ring-white/5">
                    {/* Subtle Glow Effect */}
                    <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-emerald-500/10 blur-3xl" />

                    <button
                        onClick={handleDismiss}
                        aria-label="Don't show notification prompt again"
                        className="absolute right-4 top-4 text-muted-foreground/20 hover:text-muted-foreground/60 transition-colors p-1"
                    >
                        <X className="h-4 w-4" />
                    </button>

                    <div className="flex items-start gap-4">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 shadow-inner">
                            <Bell className="h-5 w-5 text-emerald-500" />
                        </div>

                        <div className="flex-1 pr-4">
                            <h3 className="text-sm font-bold tracking-tight text-foreground">Enable Real-Time Alerts</h3>
                            <p className="mt-1 text-xs text-muted-foreground leading-normal">
                                Receive instant notifications for shipments, payouts, and team messages even when you&apos;re away.
                            </p>
                        </div>
                    </div>

                    <div className="mt-6 space-y-3">
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground/40 font-medium uppercase tracking-wider">
                                <ShieldCheck className="h-3 w-3" />
                                Standard PWA Push
                            </div>
                            <div className="flex shrink-0 gap-2">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={handleDismiss}
                                className="text-xs h-8 px-3 rounded-lg text-muted-foreground/60 hover:text-foreground hover:bg-muted/50 transition-all font-semibold"
                            >
                                Dismiss
                            </Button>
                            <Button
                                size="sm"
                                onClick={handleSubscribe}
                                className="text-xs h-8 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold shadow-lg shadow-emerald-500/20 active:scale-95 transition-all"
                            >
                                Enable
                            </Button>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={handlePermanentDismiss}
                            className="mx-auto block text-xs font-medium text-muted-foreground/60 underline-offset-4 hover:text-foreground hover:underline"
                        >
                            Don&apos;t show again
                        </button>
                    </div>
                </div>
            </motion.div>
        </AnimatePresence>
    );
}
