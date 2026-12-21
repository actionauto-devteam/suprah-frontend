export interface RoleHomeUser {
  role?: string;
  organizationId?: string | null;
}

export function getRoleHome(user: RoleHomeUser | null | undefined): string {
  if (!user?.role) return "/sign-in";
  switch (user.role) {
    case "customer":
      return "/customer";
    case "driver":
      return "/driver";
    case "super_admin":
      return "/admin/dashboard";
    case "admin":
      return user.organizationId ? "/" : "/org-selection";
    default:
      return "/";
  }
}

// space.suprah-app.com is a genuinely separate origin from the main app, so
// a post-login return trip there can only ever be a full absolute URL, never
// a same-origin relative path. This is the one deliberate, narrowly-scoped
// exception to the "relative path only" rule below — it's a first-party
// subdomain we control, not an open redirect: nothing else with "://" gets
// through.
const SUPRASPACE_ORIGIN = "https://space.suprah-app.com";

export function sanitizeRedirectUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  let decoded = url.trim();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {}
  // blob:, javascript:, and data: URLs are never a post-login destination.
  // A blob URL in particular replaces the app with a blank document.
  if (/^(?:blob|javascript|data):/i.test(decoded)) return null;
  if (decoded === SUPRASPACE_ORIGIN || decoded.startsWith(`${SUPRASPACE_ORIGIN}/`)) {
    return decoded;
  }
  if (!decoded.startsWith("/")) return null;
  if (decoded.startsWith("//") || decoded.startsWith("/\\")) return null;
  if (decoded.includes("://")) return null;
  if (decoded.startsWith("/sign-in") || decoded.startsWith("/sign-up")) return null;
  return decoded;
}

type BackRouter = { back: () => void; push: (href: string) => void };

export function goBackOr(router: BackRouter, fallback: string): void {
  if (typeof window === "undefined") {
    router.push(fallback);
    return;
  }
  const nav = (window as Window & { navigation?: { canGoBack?: boolean } }).navigation;
  const canGoBack = typeof nav?.canGoBack === "boolean" ? nav.canGoBack : window.history.length > 1;
  if (canGoBack) router.back();
  else router.push(fallback);
}
