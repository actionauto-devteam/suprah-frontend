"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { apiClient } from "@/lib/api-client";
import { toast } from "sonner";
import { recoverDevicePush, setDevicePushDisabled } from "@/lib/web-push-subscription";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
// Serwist is configured (next.config.ts) to skip generating a real /sw.js in
// dev unless this is set — matches ServiceWorkerRegistration.tsx's gating.
// Without this check, registering against the dev stub SW here means
// navigator.serviceWorker.ready never resolves, and every page load logs a
// "Service Worker timeout" warning that isn't an actual error.
const SW_ENABLED = process.env.NODE_ENV !== "development" || process.env.NEXT_PUBLIC_ENABLE_SW_DEV === "true";

type UseWebPushOptions = {
    disabled?: boolean;
};

export function useWebPush(options: UseWebPushOptions = {}) {
    const { disabled = false } = options;
    const [isSupported, setIsSupported] = useState(false);
    const [isSubscribed, setIsSubscribed] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    // Stays false while this hook is disabled or until the first subscription
    // check settles, so a second hook on the other origin can ignore a stale
    // "not subscribed" result from the hook that is not allowed to register.
    const [hasChecked, setHasChecked] = useState(false);
    const swDisabledInDev = !SW_ENABLED;
    const checking = useRef(false);

    const getServiceWorkerRegistration = useCallback(async () => {
        const hasSupport =
            typeof window !== "undefined" &&
            "serviceWorker" in navigator &&
            "PushManager" in window &&
            "Notification" in window;

        if (!hasSupport) {
            throw new Error("Web Push is not supported in this browser.");
        }
        if (!SW_ENABLED) {
            throw new Error("Service Worker is disabled in this dev environment (NEXT_PUBLIC_ENABLE_SW_DEV=true to enable).");
        }

        const existing = await navigator.serviceWorker.getRegistration();
        if (!existing) {
            await navigator.serviceWorker.register("/sw.js");
        }

        const timeoutPromise = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("Service Worker timeout")), 12000)
        );

        return Promise.race([navigator.serviceWorker.ready, timeoutPromise]) as Promise<ServiceWorkerRegistration>;
    }, []);

    // Helper to convert VAPID key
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

    const getSubscription = useCallback(async () => {
        if (disabled) {
            setIsSupported(false);
            setIsSubscribed(false);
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

            // AUTO-SYNC LOGIC: If we have a subscription locally, ensure it's synced to the backend for this session
            if (subscription) {
                try {
                    await apiClient.post("/api/push/subscribe", {
                        subscription,
                        deviceHint: navigator.userAgent.includes("Mobile") ? "mobile" : "desktop",
                    });
                    setIsSubscribed(true);
                } catch {
                    // Recheck on resume/online; a temporary auth/network failure
                    // must not destroy the browser's healthy subscription.
                    setIsSubscribed(false);
                }
            } else setIsSubscribed(false);

            return subscription;
        } catch (error) {
            // Expected in dev when the Service Worker is intentionally disabled
            // (see SW_ENABLED above) — not a real error, so don't alarm the console.
            if (SW_ENABLED) console.warn("[WebPush] Initialization error or timeout:", error);
        } finally {
            markChecked();
        }
        return null;
    }, [disabled, getServiceWorkerRegistration]);

    useEffect(() => {
        if (disabled) {
            setIsSupported(false);
            setIsSubscribed(false);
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
            void getSubscription().finally(() => { checking.current = false; });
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
    }, [disabled, getSubscription]);

    const subscribe = async (): Promise<"subscribed" | "permission-rejected" | "failed"> => {
        if (disabled) {
            return "failed";
        }

        if (swDisabledInDev) {
            toast.info("Push is disabled on localhost. It works automatically once deployed — set NEXT_PUBLIC_ENABLE_SW_DEV=true locally to test it here.");
            return "failed";
        }

        if (!VAPID_PUBLIC_KEY) {
            console.error("VAPID Public Key missing from environment variables.");
            toast.error("Push key is missing. Please contact support.");
            return "failed";
        }

        try {
            setIsLoading(true);

            if (Notification.permission === "denied") {
                toast.error("Notifications are blocked in this browser. Please allow them in site settings.");
                return "permission-rejected";
            }

            if (Notification.permission === "default") {
                const permission = await Notification.requestPermission();
                if (permission !== "granted") {
                    toast.error("Notification permission was not granted.");
                    return "permission-rejected";
                }
            }

            const registration = await getServiceWorkerRegistration();
            setDevicePushDisabled(false);
            const subscription = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
            });

            // Send to backend
            await apiClient.post("/api/push/subscribe", {
                subscription,
                deviceHint: navigator.userAgent.includes("Mobile") ? "mobile" : "desktop",
            });

            setIsSubscribed(true);
            toast.success("Notifications enabled!");
            return "subscribed";
        } catch (error) {
            console.error("Failed to subscribe to Web Push:", error);
            toast.error("Failed to enable notifications. Please check your browser settings.");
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

                // Remove from backend
                await apiClient.delete("/api/push/subscribe", {
                    data: { endpoint: subscription.endpoint },
                });

                setIsSubscribed(false);
                toast.info("Notifications disabled.");
            }
            setIsSubscribed(false);
        } catch (error) {
            console.error("Failed to unsubscribe from Web Push:", error);
            toast.error("Failed to disable notifications.");
        } finally {
            setIsLoading(false);
        }
    };

    return {
        isSupported,
        isSubscribed,
        isLoading,
        hasChecked,
        swDisabledInDev,
        subscribe,
        unsubscribe,
        refreshSubscription: getSubscription,
    };
}
