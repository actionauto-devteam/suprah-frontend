"use client";

import SubscriptionPlans from "@/components/expand/SubscriptionPlans";
import { useIsNativeApp } from "@/components/mobile/useIsNativeApp";

export const NATIVE_SUBSCRIPTION_UNAVAILABLE =
    "This page isn't available in the app. Contact your dealership administrator.";

export default function SubscriptionPage() {
    const nativeApp = useIsNativeApp();
    if (nativeApp) {
        return (
            <div className="mx-auto flex min-h-full max-w-lg items-center px-4 py-16">
                <div className="w-full rounded-2xl border border-border bg-card p-6 text-center">
                    <h1 className="text-lg font-bold tracking-tight">Subscription</h1>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {NATIVE_SUBSCRIPTION_UNAVAILABLE}
                    </p>
                </div>
            </div>
        );
    }
    return <SubscriptionPlans />;
}
