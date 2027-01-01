/**
 * Production API traffic goes to api.suprah-app.com, which is cross-origin
 * from www.suprah-app.com. Serwist's defaultCache sends those requests
 * through a NetworkFirst "cross-origin" cache (10s timeout, 32 entries,
 * 1 hour). That intercepts every authenticated GET, can replay private
 * data, and adds a service-worker hop on the boot path that holds the
 * 2027 workspace loader.
 *
 * These requests must leave the service worker entirely so the browser
 * talks to the API directly. Same-origin pages and static assets stay on
 * the normal worker path.
 */

const LOCAL_API_HOSTS = new Set(["localhost", "127.0.0.1"]);

export function apiOriginFromEnv(apiBaseUrl: string | undefined | null): string | null {
  if (!apiBaseUrl) return null;
  try {
    return new URL(apiBaseUrl).origin;
  } catch {
    return null;
  }
}

function isApiOrSocketPath(pathname: string): boolean {
  return (
    pathname === "/api"
    || pathname.startsWith("/api/")
    || pathname === "/socket.io"
    || pathname.startsWith("/socket.io/")
  );
}

export function isBackendNetworkRequest(
  url: URL,
  apiBaseUrl?: string | null,
  pageOrigin?: string | null,
): boolean {
  const apiOrSocket = isApiOrSocketPath(url.pathname);

  // Never treat same-origin HTML, RSC, JS, CSS, images, or other assets as
  // backend traffic, even if NEXT_PUBLIC_API_URL is mis-set to the app origin.
  if (pageOrigin && url.origin === pageOrigin) {
    return apiOrSocket;
  }

  if (apiOrSocket) return true;

  const host = url.hostname.toLowerCase();
  if (host === "api.suprah-app.com") return true;

  const configuredOrigin = apiOriginFromEnv(apiBaseUrl);
  if (configuredOrigin && url.origin === configuredOrigin && configuredOrigin !== pageOrigin) {
    return true;
  }

  // Local API and the desktop tray auth helper. Do not treat the Next.js
  // app origin as backend traffic.
  if (LOCAL_API_HOSTS.has(host) && (url.port === "5000" || url.port === "18642")) {
    return true;
  }

  return false;
}
