"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { playPingSound, playShiftAlertSound } from "@/lib/notification-sound";
import { APP_REOPEN_HIDDEN_MS, UPDATE_SETTLE_MS, autoUpdateAllowed, callBusy, lastCallIntentAt, readIncomingCallIntent } from "@/lib/incomingCallPhone";

const ENABLE_SW_DEV = process.env.NEXT_PUBLIC_ENABLE_SW_DEV === "true";

function standaloneApp(): boolean {
    return window.matchMedia?.("(display-mode: standalone)").matches === true
        || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function hasTypedText(): boolean {
    const fields = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        "textarea, input:not([type]), input[type=text], input[type=search], input[type=email], input[type=tel], input[type=url], input[type=number]",
    );
    if (Array.from(fields).some((field) => !field.disabled && !field.readOnly && field.value.trim() !== "")) return true;
    return Array.from(document.querySelectorAll<HTMLElement>("[contenteditable='true'], [contenteditable='']"))
        .some((node) => (node.textContent || "").trim() !== "");
}

function hasLiveMedia(): boolean {
    if (typeof MediaStream === "undefined") return false;
    return Array.from(document.querySelectorAll<HTMLMediaElement>("audio, video")).some((media) => {
        const stream = media.srcObject;
        return stream instanceof MediaStream && stream.getTracks().some((track) => track.readyState === "live");
    });
}

function watchForAppUpdates() {
    let registration: ServiceWorkerRegistration | null = null;
    let openedAt = Date.now();
    let hiddenAt = 0;
    let applying = false;
    let settleTimer = 0;
    let editedAt = 0;

    const onEdit = (event: Event) => {
        const target = event.target as Element | null;
        if (event.type === "change" || target?.matches?.("input[type=file]")) editedAt = Date.now();
    };
    const consider = () => {
        window.clearTimeout(settleTimer);
        settleTimer = window.setTimeout(() => {
            const waiting = registration?.waiting;
            if (!waiting || !navigator.serviceWorker.controller || applying) return;
            if (!window.location.pathname.startsWith("/crm") || window.location.pathname.startsWith("/crm/suprah-meet/room/") || registration?.active !== navigator.serviceWorker.controller) return;
            const allowed = autoUpdateAllowed({
                standalone: true,
                visible: document.visibilityState === "visible",
                openedAt,
                now: Date.now(),
                callBusy: callBusy(),
                callIntentAt: lastCallIntentAt() || (readIncomingCallIntent(window.location.search) ? Date.now() : 0),
                typing: hasTypedText(),
                editedAt,
                liveMedia: hasLiveMedia(),
            });
            if (!allowed) return;
            applying = true;
            waiting.postMessage({ type: "SKIP_WAITING" });
        }, UPDATE_SETTLE_MS);
    };
    const onControllerChange = () => {
        if (applying) window.location.reload();
    };
    const onVisibility = () => {
        if (document.visibilityState === "hidden") {
            hiddenAt = Date.now();
            return;
        }
        if (hiddenAt && Date.now() - hiddenAt >= APP_REOPEN_HIDDEN_MS) {
            openedAt = Date.now();
            void registration?.update().catch(() => undefined);
            consider();
        }
        hiddenAt = 0;
    };
    const onUpdateFound = () => {
        const installing = registration?.installing;
        installing?.addEventListener("statechange", () => {
            if (installing.state === "installed") consider();
        });
    };

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("change", onEdit, true);
    document.addEventListener("click", onEdit, true);

    return {
        use(next: ServiceWorkerRegistration) {
            registration = next;
            next.addEventListener("updatefound", onUpdateFound);
            consider();
        },
        stop() {
            window.clearTimeout(settleTimer);
            navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
            document.removeEventListener("visibilitychange", onVisibility);
            document.removeEventListener("change", onEdit, true);
            document.removeEventListener("click", onEdit, true);
            registration?.removeEventListener("updatefound", onUpdateFound);
        },
    };
}

function leadLinkTarget(url: unknown): string | null {
    if (typeof url !== "string") return null;
    try {
        const target = new URL(url, window.location.origin);
        if (target.origin !== window.location.origin || target.pathname !== "/crm/leads") return null;
        if (!/^[a-f0-9]{24}$/i.test(target.searchParams.get("leadId") || "")) return null;
        return target.pathname + target.search;
    } catch {
        return null;
    }
}

export function ServiceWorkerRegistration() {
    const router = useRouter();
    const routerRef = useRef(router);

    useEffect(() => {
        routerRef.current = router;
    }, [router]);

    useEffect(() => {
        if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

        if (process.env.NODE_ENV === "development" && !ENABLE_SW_DEV) {
            // A service worker registered during an earlier session (e.g. before
            // this flag existed, or while ENABLE_SW_DEV was briefly true) stays
            // active across dev-server restarts. Its baked-in precache manifest
            // then references hashed build filenames that no longer exist once
            // the dev server rebuilds. Development intentionally has no working
            // SW, so remove stale registrations and caches instead.
            navigator.serviceWorker.getRegistrations().then((regs) => {
                regs.forEach((r) => r.unregister());
            }).catch(() => {});
            if ("caches" in window) {
                caches.keys().then((keys) => {
                    keys.forEach((key) => caches.delete(key));
                }).catch(() => {});
            }
            return;
        }

        let cancelled = false;
        const updates = standaloneApp() && window.location.hostname !== "space.suprah-app.com" ? watchForAppUpdates() : null;

        const registerServiceWorker = async () => {
            try {
                const registration = await navigator.serviceWorker.register("/sw.js", {
                    updateViaCache: "none",
                });
                if (!cancelled) {
                    console.log("[SW] Registered:", registration.scope);
                    updates?.use(registration);
                }
            } catch (error) {
                if (!cancelled) {
                    console.warn("[SW] Registration failed:", error);
                }
            }
        };

        // Custom files can only be played by an open page/PWA client. Closed or
        // locked devices still receive the OS/browser notification sound. The
        // worker now distinguishes an attention ping from an urgent warning.
        const handleSwMessage = (event: MessageEvent) => {
            if (event.data?.type === "SUPRAH_OPEN_LEAD_LINK") {
                const target = leadLinkTarget(event.data.url);
                const port = event.ports?.[0];
                if (!target || (window.location.pathname !== "/crm/leads" && hasTypedText())) {
                    port?.postMessage({ ok: false });
                    return;
                }
                port?.postMessage({ ok: true });
                routerRef.current.push(target);
                return;
            }
            if (event.data?.type === "PLAY_ATTENTION_ALERT_SOUND") {
                playPingSound(event.data.soundFile);
                return;
            }
            if (event.data?.type === "PLAY_SHIFT_ALERT_SOUND") {
                playShiftAlertSound(event.data.soundFile);
            }
        };

        navigator.serviceWorker.addEventListener("message", handleSwMessage);
        registerServiceWorker();

        return () => {
            cancelled = true;
            updates?.stop();
            navigator.serviceWorker.removeEventListener("message", handleSwMessage);
        };
    }, []);

    return null;
}