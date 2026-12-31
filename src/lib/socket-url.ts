/**
 * Socket.IO is served by the API host (api.suprah-app.com), not by the
 * Next.js frontend. An empty URL makes the client connect to the current
 * page origin, which is why Deal Desk was opening
 * wss://www.suprah-app.com/socket.io.
 */

function stripApiSuffix(value: string): string {
  return value.replace(/\/+$/, "").replace(/\/api$/i, "");
}

function frontendHostToApi(hostname: string, protocol: string): string | null {
  const host = hostname.replace(/^www\./i, "").toLowerCase();
  if (host === "localhost" || host === "127.0.0.1") return `${protocol}//${hostname}:5000`;
  if (host === "suprah-app.com" || host.endsWith(".suprah-app.com")) {
    if (host === "api.suprah-app.com") return `${protocol}//api.suprah-app.com`;
    return `${protocol}//api.suprah-app.com`;
  }
  return null;
}

function rewriteIfFrontendOrigin(configured: string): string {
  try {
    const url = new URL(configured);
    const mapped = frontendHostToApi(url.hostname, url.protocol);
    if (mapped && url.hostname.replace(/^www\./i, "").toLowerCase() !== "api.suprah-app.com") {
      return mapped;
    }
  } catch {
    /* keep the configured value */
  }
  return configured;
}

export function resolveSocketBaseUrl(): string {
  const configured = stripApiSuffix(
    process.env.NEXT_PUBLIC_SOCKET_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      process.env.NEXT_PUBLIC_BACKEND_URL ||
      "",
  );
  if (configured) return rewriteIfFrontendOrigin(configured);

  if (typeof window === "undefined") return "http://localhost:5000";

  const { protocol, hostname } = window.location;
  const mapped = frontendHostToApi(hostname, protocol);
  if (mapped) return mapped;
  if (hostname === "localhost" || hostname === "127.0.0.1") {
    return `${protocol}//${hostname}:5000`;
  }
  return `${protocol}//api.${hostname.replace(/^www\./, "")}`;
}

export const SOCKET_CLIENT_TRANSPORTS: ("websocket" | "polling")[] = ["websocket", "polling"];
