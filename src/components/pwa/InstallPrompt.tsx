"use client";

import { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { usePwaNagSlot } from "@/hooks/usePwaNagSlot";
import { usePersistentPromptDismissal } from "@/hooks/usePersistentPromptDismissal";
import { X, Share, PlusSquare, Download } from "lucide-react";

const SUPRASPACE_SUBDOMAIN = "space.suprah-app.com";
const INSTALL_PROMPT_DISMISSAL_KEY = "pwa-install-prompt-dismissed";
const LEGACY_SESSION_DISMISS_KEY = "pwa-prompt-dismissed";

function readLegacySessionDismissed() {
    try {
        return sessionStorage.getItem(LEGACY_SESSION_DISMISS_KEY) === "true";
    } catch {
        return false;
    }
}

export const InstallPrompt = () => {
    const pathname = usePathname();
    const { isInstallable, isIOS, isStandalone, handleInstallClick } = usePWAInstall();
    const [isVisible, setIsVisible] = useState(false);
    const { isDismissed, dismiss: persistDismiss } = usePersistentPromptDismissal(INSTALL_PROMPT_DISMISSAL_KEY);
    const slot = usePwaNagSlot("install", 2);
    const cardRef = useRef<HTMLDivElement>(null);

    // SupraSpace has its own install affordance (its manifest/scope is
    // different from this one) — showing this banner there too would offer
    // two competing "install" actions for the same click. Covers every
    // surface SupraSpace's page.tsx is actually reached from: its own
    // subdomain (usePathname() there still reads "/" — the middleware
    // rewrite is invisible to the browser, so a hostname check is required
    // too), the main-domain path, and the dashboard-embedded routes.
    const inSupraSpace =
        pathname?.startsWith("/supraspace") ||
        pathname?.startsWith("/crm/supra-space") ||
        pathname?.startsWith("/crm/conversations") ||
        pathname?.startsWith("/book/") ||
        pathname?.startsWith("/sign-document/") ||
        pathname?.startsWith("/test-drive-agreement/") ||
        pathname?.startsWith("/test-drive-agreement-copy/") ||
        pathname?.startsWith("/test-drive-agreement-addendum/") ||
        pathname?.startsWith("/test-drive-agreement-addendum-copy/") ||
        pathname === "/dev/test-drive-agreement-preview" ||
        // A customer paying an invoice from a link, often with no account.
        pathname?.startsWith("/pay/") ||
        pathname === "/status" ||
        pathname?.startsWith("/status/") ||
        pathname === "/cars" ||
        pathname?.startsWith("/cars/") ||
        (typeof window !== "undefined" && window.location.hostname === SUPRASPACE_SUBDOMAIN);

    useEffect(() => {
        if (inSupraSpace) return;
        // A tap on X used to last only for this tab session. Honor that
        // older key, then keep the prompt down after a later visit too.
        if (readLegacySessionDismissed()) {
            persistDismiss();
            return;
        }
        if (isDismissed) return;

        // Show prompt after a short delay if it's installable and not already
        // standalone. iOS never fires beforeinstallprompt (isInstallable is
        // always false there), so it's excluded here and left entirely to
        // IOSInstallHint's dedicated bottom sheet — showing both stacked two
        // separate "install this app" UIs within seconds of each other.
        if (isInstallable && !isIOS && !isStandalone) {
            const timer = setTimeout(() => {
                setIsVisible(true);
                slot.request();
            }, 3000);
            return () => clearTimeout(timer);
        }
    }, [isInstallable, isIOS, isStandalone, inSupraSpace, isDismissed, persistDismiss, slot.request]);

    // Installing (or the browser going standalone some other way, e.g. an
    // existing home-screen shortcut) should free the slot immediately rather
    // than holding it hostage for the rest of the session.
    useEffect(() => {
        if (isStandalone) slot.release();
    }, [isStandalone, slot.release]);

    const showing = isVisible && !isDismissed && !isStandalone && !inSupraSpace && slot.isActive;

    // On phones the dock takes its own band above the bottom nav. The page
    // scroller shrinks by that height so deal content is never hidden under
    // the card. Desktop keeps the floating card and does not reserve space.
    useEffect(() => {
        const root = document.documentElement;
        const mobile = window.matchMedia("(max-width: 767px)");
        if (!showing) {
            root.removeAttribute("data-install-prompt-open");
            root.style.removeProperty("--pwa-install-prompt-height");
            return;
        }
        const update = () => {
            if (!mobile.matches) {
                root.removeAttribute("data-install-prompt-open");
                root.style.removeProperty("--pwa-install-prompt-height");
                return;
            }
            const height = cardRef.current?.getBoundingClientRect().height ?? 0;
            root.setAttribute("data-install-prompt-open", "true");
            root.style.setProperty("--pwa-install-prompt-height", `${Math.ceil(height)}px`);
        };
        update();
        const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
        if (cardRef.current && observer) observer.observe(cardRef.current);
        window.addEventListener("resize", update);
        mobile.addEventListener("change", update);
        return () => {
            observer?.disconnect();
            window.removeEventListener("resize", update);
            mobile.removeEventListener("change", update);
            root.removeAttribute("data-install-prompt-open");
            root.style.removeProperty("--pwa-install-prompt-height");
        };
    }, [showing]);

    const dismiss = () => {
        setIsVisible(false);
        persistDismiss();
        slot.release();
        try {
            sessionStorage.setItem(LEGACY_SESSION_DISMISS_KEY, "true");
        } catch {
            /* private mode can block storage */
        }
    };

    if (!showing) return null;

    return (
        <div
            ref={cardRef}
            data-testid="pwa-install-prompt"
            className="fixed inset-x-0 z-45 animate-in fade-in slide-in-from-bottom-10 duration-500 bottom-[var(--mobile-bottom-nav-offset,0px)] md:inset-x-auto md:left-1/2 md:w-[90%] md:max-w-md md:-translate-x-1/2 md:bottom-6"
        >
            <div className="relative overflow-hidden border-t border-border/10 bg-background p-4 shadow-[0_-12px_40px_rgba(0,0,0,0.35)] md:rounded-2xl md:border md:bg-background/80 md:p-6 md:shadow-2xl md:backdrop-blur-xl">
                {/* Close Button */}
                <button
                    type="button"
                    onClick={dismiss}
                    aria-label="Dismiss install prompt"
                    className="absolute right-4 top-4 text-foreground/40 hover:text-foreground transition-colors"
                >
                    <X size={20} />
                </button>

                <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/20 text-primary">
                        <Download size={24} />
                    </div>

                    <div className="flex-1">
                        <h3 className="font-semibold text-foreground text-lg">
                            Install Dashboard
                        </h3>
                        <p className="mt-1 text-sm text-foreground/60 leading-relaxed">
                            Install Suprah.AI for a faster, full-screen experience and offline access.
                        </p>

                        <div className="mt-4">
                            {isIOS ? (
                                <div className="space-y-3 rounded-lg bg-foreground/5 p-3 text-sm text-foreground/80 border border-foreground/5">
                                    <p className="flex items-center gap-2">
                                        <span className="flex h-5 w-5 items-center justify-center rounded bg-foreground/10 text-xs font-bold">1</span>
                                        Tap the Share button <Share size={16} className="text-blue-400" />
                                    </p>
                                    <p className="flex items-center gap-2">
                                        <span className="flex h-5 w-5 items-center justify-center rounded bg-background/10 text-xs font-bold">2</span>
                                        Select <span className="font-medium text-foreground">&ldquo;Add to Home Screen&rdquo;</span> <PlusSquare size={16} className="text-foreground" />
                                    </p>
                                </div>
                            ) : (
                                <button
                                    onClick={async () => {
                                        await handleInstallClick();
                                        dismiss();
                                    }}
                                    className="w-full rounded-xl bg-primary py-3 font-semibold text-primary-foreground hover:bg-primary/90 active:scale-95 transition-all shadow-lg shadow-primary/20"
                                >
                                    Install Now
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
