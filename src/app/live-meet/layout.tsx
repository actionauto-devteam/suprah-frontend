"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/providers/AuthProvider";
import { startCrmTokenRefreshLoop } from "@/lib/crm-token";
import { signInRedirectUrl } from "@/lib/auth-session";
import { MeetSessionProvider } from "@/components/suprah-meet/MeetSessionProvider";
import { meetWindowName } from "@/lib/meet-open-room";

/**
 * Signed-in meeting shell with no dashboard sidebar, loader, or mini window
 * owner from the main app tab. Session cookies/tokens come from the same
 * origin storage the main tab already wrote, and CRM token refresh stays in
 * sync across tabs.
 */
export default function LiveMeetLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isLoaded, isSignedIn } = useAuth();

  React.useEffect(() => startCrmTokenRefreshLoop(), []);

  React.useEffect(() => {
    const code = pathname?.split("/").filter(Boolean).at(-1);
    if (code) {
      try { window.name = meetWindowName(decodeURIComponent(code)); } catch { /* ignore */ }
    }
  }, [pathname]);

  React.useEffect(() => {
    if (!isLoaded || isSignedIn) return;
    router.replace(signInRedirectUrl(pathname || "/live-meet", typeof window === "undefined" ? "" : window.location.search));
  }, [isLoaded, isSignedIn, pathname, router]);

  if (!isLoaded || !isSignedIn) {
    return (
      <div className="grid min-h-dvh place-items-center bg-[#0a1410] text-sm text-emerald-100">
        Opening the meeting…
      </div>
    );
  }

  return (
    <div className="h-dvh overflow-hidden bg-[#0a1410]">
      <MeetSessionProvider>{children}</MeetSessionProvider>
    </div>
  );
}
