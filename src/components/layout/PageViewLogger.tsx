"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useAuth } from "@/providers/AuthProvider";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

function currentToken(): string | null {
  if (typeof window === "undefined") return null;
  const mainToken = (window as unknown as { __AUTH_TOKEN__?: unknown }).__AUTH_TOKEN__;
  if (typeof mainToken === "string" && mainToken) return mainToken;
  try {
    return localStorage.getItem("crm_token");
  } catch {
    return null;
  }
}

export function PageViewLogger() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isLoaded, isSignedIn } = useAuth();
  const lastSent = useRef<string | null>(null);
  const search = searchParams?.toString() || "";

  useEffect(() => {
    if (!isLoaded || !pathname || pathname.startsWith("/embed")) return;
    // The token in /status/<token> is the customer's secret. Don't log it.
    if (pathname === "/status" || pathname.startsWith("/status/")) return;
    if (pathname === "/cars" || pathname.startsWith("/cars/")) return;
    // The token in /sign-document/<token> is the new hire's secret. Don't log it.
    if (pathname.startsWith("/sign-document/")) return;
    // The token in /test-drive-agreement/<token> is the customer's secret. Don't log it.
    if (pathname.startsWith("/test-drive-agreement/") || pathname.startsWith("/test-drive-agreement-copy/") || pathname.startsWith("/test-drive-agreement-addendum/") || pathname.startsWith("/test-drive-agreement-addendum-copy/")) return;
    const page = `${pathname}${search ? `?${search}` : ""}`;
    if (lastSent.current === page) return;
    const token = currentToken();
    if (!token && !isSignedIn) return;
    lastSent.current = page;
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
      const impersonatedOrgId = localStorage.getItem("admin_impersonate_org_id");
      if (impersonatedOrgId) headers["x-impersonate-org-id"] = impersonatedOrgId;
    } catch {
    }
    void fetch(`${API_URL}/api/user-activity/page-view`, {
      method: "POST",
      headers,
      body: JSON.stringify({ page }),
      credentials: "include",
      keepalive: true,
    }).catch(() => undefined);
  }, [pathname, search, isLoaded, isSignedIn]);

  return null;
}
