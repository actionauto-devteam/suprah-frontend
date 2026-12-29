"use client";

import SubscriptionPlans from "@/components/expand/SubscriptionPlans";
import { useIsNativeApp } from "@/components/mobile/useIsNativeApp";

export default function SubscriptionPage() {
    const nativeApp = useIsNativeApp();
    if (nativeApp) {
        return (
            <div className="mx-auto flex min-h-full max-w-lg items-center px-4 py-16">
                <div className="w-full rounded-2xl border border-border bg-card p-6 text-center">
                    <h1 className="text-lg font-bold tracking-tight">Plan changes</h1>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        Dealership plan purchase and upgrades are managed on the Suprah AI website.
                        Open www.suprah-app.com in your phone&apos;s browser to change a plan.
                    </p>
                </div>
            </div>
        );
    }
    return <SubscriptionPlans />;
}
