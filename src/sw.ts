import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, RuntimeCaching, SerwistGlobalConfig } from "serwist";
import { NetworkFirst, NetworkOnly, Serwist, setCacheNameDetails } from "serwist";
import { isRecordingApiUrl } from './lib/recording-network';
import { dealDeskNotificationHref } from './lib/deal-desk/mentions';
import { isBackendNetworkRequest } from './lib/sw-backend-bypass';

function isSupraSpaceEmbeddedPath(pathname: string): boolean {
  return pathname === "/crm/supra-space" || pathname.startsWith("/crm/supra-space/");
}

function remapSupraSpaceSubdomainPath(pathname: string): string {
  if (pathname === "/crm/supra-space") return "/";
  if (pathname.startsWith("/crm/supra-space/")) {
    return pathname.slice("/crm/supra-space".length) || "/";
  }
  return pathname;
}

declare global {
  interface ServiceWorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (string | PrecacheEntry)[] | undefined;
  }
}
declare const self: ServiceWorkerGlobalScope & typeof globalThis;

setCacheNameDetails({
  prefix: "actionauto-v2026-08-19",
});

// ---------------------------------------------------------------------------
// FIX: @serwist/next's built-in `defaultCache` has a broken "pages" route.
// Its matcher checks `request.headers.get("Content-Type")`, but browsers
// never set a Content-Type header on outgoing navigation requests (they send
// `Accept: text/html` instead). That means the route can never match, so
// every full-page navigation (e.g. /crm/supra-leo) falls through to
// defaultCache's generic catch-all NetworkFirst route, which has no
// networkTimeoutSeconds and no catchHandler. If that fetch fails or gets
// aborted and there's no cache entry yet, Serwist has nothing to return and
// throws an uncaught "no-response" error — which is exactly what you saw.
//
// Fix: add a route ahead of defaultCache that correctly matches real
// navigations via `request.mode === "navigate"`, with a network timeout so
// it can fall back to cache instead of hanging or throwing.
// ---------------------------------------------------------------------------

const OFFLINE_DOCUMENT = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>You're offline · Suprah</title></head>
<body style="font-family:system-ui,sans-serif;background:#0a0a0a;color:#fafafa;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center">
<main><h1>You're offline</h1><p>Reconnect to load this page. Previously opened screens may still be available.</p>
<p><a href="/" style="color:#34d399">Retry</a></p></main></body></html>`;

async function offlineNavigationResponse(): Promise<Response> {
  const cached = await caches.match("/offline");
  if (cached) return cached;
  return new Response(OFFLINE_DOCUMENT, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

const navigationFix: RuntimeCaching[] = [
  {
    matcher: ({ request, url: { pathname }, sameOrigin }) =>
      request.mode === "navigate" &&
      sameOrigin &&
      !pathname.startsWith("/api/"),
    handler: new NetworkFirst({
      cacheName: "pages",
      networkTimeoutSeconds: 8,
      plugins: [
        {
          handlerDidError: async () => offlineNavigationResponse(),
        },
      ],
    }),
  },
];

// SupraSpace conversations, search results, attachment metadata and auth
// responses are user-specific. Serwist's default Next.js cache includes a
// NetworkFirst `/api/*` route, whose offline fallback can otherwise replay a
// prior account's data after logout or an account switch. The page keeps a
// deliberately user-keyed, bounded conversation snapshot in IndexedDB for its
// own offline shell; the service worker must never cache authenticated APIs.
function isPrivateMediaUrl(url: URL, depth = 0): boolean {
  if (isRecordingApiUrl(url)) return true;
  const hasSignedParameter = ["X-Amz-Signature", "X-Amz-Algorithm", "X-Amz-Credential", "signature", "token", "expires"]
    .some((key) => url.searchParams.has(key));
  if (hasSignedParameter || url.hostname.endsWith(".r2.cloudflarestorage.com")) return true;
  const optimizedSource = url.searchParams.get("url");
  if (!optimizedSource || depth >= 1) return false;
  try {
    return isPrivateMediaUrl(new URL(optimizedSource), depth + 1);
  } catch {
    return false;
  }
}

const privateDataBypass: RuntimeCaching[] = [
  {
    // Same-origin `/api/*` AND cross-origin API hosts (api.suprah-app.com).
    // The fetch listener below also refuses to intercept these requests so
    // they never enter defaultCache's cross-origin NetworkFirst route.
    matcher: ({ url }) => isBackendNetworkRequest(url, process.env.NEXT_PUBLIC_API_URL, self.location.origin),
    handler: new NetworkOnly(),
  },
  {
    // Meeting tabs must always load the live room. A cached shell or the
    // workspace reload fallback must not replace an in-progress call.
    matcher: ({ request, sameOrigin, url: { pathname } }) =>
      sameOrigin && request.mode === "navigate" && pathname.startsWith("/live-meet"),
    handler: new NetworkOnly(),
  },
  {
    matcher: ({ request, sameOrigin, url: { pathname } }) => (
      sameOrigin
      && request.headers.get("RSC") === "1"
      && (pathname.startsWith("/supraspace") || pathname.startsWith("/crm/supra-space"))
    ),
    handler: new NetworkOnly(),
  },
  {
    matcher: ({ request, url }) => {
      if (request.method !== "GET") return false;
      return isPrivateMediaUrl(url);
    },
    handler: new NetworkOnly(),
  },
];

// Map providers (Google Maps scripts, tiles and place data; Mapbox tiles and
// geocoding) go straight to the network and are never stored here. Google's
// and Mapbox's terms limit storing their map content, and hundreds of tiles
// would only churn defaultCache's 32-entry cross-origin cache. Google web fonts
// keep their existing cache.
function isMapProviderRequest(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  if (host === "fonts.googleapis.com" || host === "fonts.gstatic.com") return false;
  return (
    host.endsWith(".googleapis.com")
    || host.endsWith(".gstatic.com")
    || host.endsWith(".ggpht.com")
    || host === "mapbox.com"
    || host.endsWith(".mapbox.com")
  );
}

const mapProviderBypass: RuntimeCaching[] = [
  {
    matcher: ({ url }) => isMapProviderRequest(url),
    handler: new NetworkOnly(),
  },
];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  // Was `true` (new SW takes over the instant it finishes installing), which
  // forced every open tab to hard-reload with zero warning on every deploy —
  // including mid-edit in Project Management. `false` leaves the new worker
  // in "waiting" until every open tab referencing the old one is closed, so
  // a deploy never yanks the page out from under whatever the user is doing.
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: true,
  // Our fix is placed BEFORE defaultCache so it wins the match for real
  // navigations; defaultCache's (broken) pages route becomes unreachable
  // dead code, harmlessly. Cross-origin API calls are excluded by
  // privateDataBypass and by the fetch listener that skips interception.
  runtimeCaching: [...privateDataBypass, ...mapProviderBypass, ...navigationFix, ...defaultCache],
  fallbacks: {
    entries: [
      {
        url: "/offline",
        matcher({ request }) {
          return request.destination === "document";
        },
      },
    ],
  },
});

const SS4_SHARE_TARGET_PATHS = new Set(["/share-target", "/supraspace/share-target", "/crm/supra-space/share-target"]);
const SS4_SHARE_TARGET_CACHE = "ss4-share-target";
const SS4_SHARE_TARGET_PREFIX = "/__ss4-share-target";
const SS4_SHARE_TARGET_MAX_AGE_MS = 30 * 60 * 1000;
const SS4_CLEAR_PRIVATE_DATA_MESSAGE = "SUPRASPACE_CLEAR_PRIVATE_DATA";

function ss4ShareTargetCacheUrl(path: string): string {
  return new URL(path, self.location.origin).href;
}

async function deleteSS4ShareTarget(cache: Cache, id: string): Promise<void> {
  if (!id) return;
  const prefix = ss4ShareTargetCacheUrl(`${SS4_SHARE_TARGET_PREFIX}/${id}/`);
  const keys = await cache.keys();
  await Promise.all(keys.map((key) => key.url.startsWith(prefix) ? cache.delete(key) : Promise.resolve(false)));
}

async function clearSupraSpacePrivateData(): Promise<void> {
  await purgeRecordingCaches();
  const cacheNames = await caches.keys();
  // These are the only default Serwist caches that could have contained
  // authenticated API or signed media before the bypass above. Leave the
  // application shell, fonts and static chunks intact.
  await Promise.all(cacheNames.map((name) => (
    /(?:^|-)(?:apis|next-image|static-image-assets|static-video-assets|cross-origin)(?:-|$)/.test(name)
      || name === SS4_SHARE_TARGET_CACHE
      ? caches.delete(name)
      : Promise.resolve(false)
  )));
  await new Promise<void>((resolve) => {
    try {
      const request = indexedDB.deleteDatabase("suprah-space-cache");
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function purgeRecordingCaches(): Promise<void> {
  for (const name of await caches.keys()) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      if (isRecordingApiUrl(new URL(request.url))) await cache.delete(request);
    }
  }
}

self.addEventListener('activate', (event) => {
  (event as Event & { waitUntil(promise: Promise<unknown>): void }).waitUntil(purgeRecordingCaches());
});

async function handleSS4ShareTargetPost(request: Request): Promise<Response> {
  const shareId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const manifest: {
    createdAt: number;
    title?: string;
    text?: string;
    url?: string;
    files: Array<{ index: number; name: string; type: string; size: number; lastModified: number; path: string }>;
  } = {
    createdAt: Date.now(),
    files: [],
  };

  try {
    const formData = await request.formData();
    const cache = await caches.open(SS4_SHARE_TARGET_CACHE);
    const existingKeys = await cache.keys();
    const existingIds = new Set(existingKeys
      .map((key) => new URL(key.url).pathname.match(/^\/__ss4-share-target\/([^/]+)\/manifest$/)?.[1])
      .filter((id): id is string => Boolean(id)));
    await Promise.all(Array.from(existingIds).map(async (id) => {
      const manifestResponse = await cache.match(ss4ShareTargetCacheUrl(`${SS4_SHARE_TARGET_PREFIX}/${id}/manifest`));
      if (!manifestResponse) return deleteSS4ShareTarget(cache, id);
      try {
        const previous = await manifestResponse.clone().json() as { createdAt?: number };
        if (!previous.createdAt || Date.now() - previous.createdAt > SS4_SHARE_TARGET_MAX_AGE_MS) {
          await deleteSS4ShareTarget(cache, id);
        }
      } catch {
        await deleteSS4ShareTarget(cache, id);
      }
    }));
    const files: File[] = [];

    formData.forEach((value, key) => {
      if (typeof value === "string") {
        if (key === "title" && value) manifest.title = value;
        if (key === "text" && value) manifest.text = value;
        if (key === "url" && value) manifest.url = value;
        return;
      }
      if (value.size > 0) files.push(value);
    });

    await Promise.all(files.map(async (file, index) => {
      const fileName = file.name || `shared-media-${index + 1}`;
      const fileType = file.type || "application/octet-stream";
      const path = `${SS4_SHARE_TARGET_PREFIX}/${shareId}/${index}`;
      await cache.put(ss4ShareTargetCacheUrl(path), new Response(file, {
        headers: {
          "Content-Type": fileType,
          "Cache-Control": "no-store",
        },
      }));
      manifest.files.push({
        index,
        name: fileName,
        type: fileType,
        size: file.size,
        lastModified: file.lastModified || Date.now(),
        path,
      });
    }));

    await cache.put(ss4ShareTargetCacheUrl(`${SS4_SHARE_TARGET_PREFIX}/${shareId}/manifest`), new Response(JSON.stringify(manifest), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    }));
  } catch {
  }

  const isSupraSpaceSubdomain = self.location.origin === "https://space.suprah-app.com";
  const params = new URLSearchParams({ shareTargetId: shareId });
  const base = isSupraSpaceSubdomain ? "/" : "/crm/supra-space";
  return Response.redirect(new URL(`${base}?${params.toString()}`, self.location.origin).href, 303);
}

async function handleSS4ShareTargetCacheRequest(request: Request, url: URL): Promise<Response> {
  const cache = await caches.open(SS4_SHARE_TARGET_CACHE);
  if (request.method === "DELETE") {
    const id = url.pathname.split("/")[2] || "";
    await deleteSS4ShareTarget(cache, id);
    return new Response(null, { status: 204 });
  }
  const id = url.pathname.split("/")[2] || "";
  if (id) {
    const manifestResponse = await cache.match(ss4ShareTargetCacheUrl(`${SS4_SHARE_TARGET_PREFIX}/${id}/manifest`));
    if (!manifestResponse) return new Response("Not found", { status: 404 });
    try {
      const manifest = await manifestResponse.clone().json() as { createdAt?: number };
      if (!manifest.createdAt || Date.now() - manifest.createdAt > SS4_SHARE_TARGET_MAX_AGE_MS) {
        await deleteSS4ShareTarget(cache, id);
        return new Response("Not found", { status: 404 });
      }
    } catch {
      await deleteSS4ShareTarget(cache, id);
      return new Response("Not found", { status: 404 });
    }
  }
  const cached = await cache.match(request);
  return cached || new Response("Not found", { status: 404 });
}

self.addEventListener("fetch", (event: any) => {
  const request = event.request as Request;
  const url = new URL(request.url);
  // Leave API, Socket.IO, and the configured backend host to the browser.
  // Registering this before serwist.addEventListeners() and calling
  // stopImmediatePropagation() keeps those requests out of defaultCache.
  if (isBackendNetworkRequest(url, process.env.NEXT_PUBLIC_API_URL, self.location.origin)) {
    event.stopImmediatePropagation();
    return;
  }
  if (request.method === "POST" && SS4_SHARE_TARGET_PATHS.has(url.pathname)) {
    event.respondWith(handleSS4ShareTargetPost(request));
    return;
  }
  if ((request.method === "GET" || request.method === "DELETE") && url.pathname.startsWith(`${SS4_SHARE_TARGET_PREFIX}/`)) {
    event.respondWith(handleSS4ShareTargetCacheRequest(request, url));
  }
});

if (typeof serwist.setCatchHandler === "function") {
  serwist.setCatchHandler(async ({ request }) => {
    if (request.mode === "navigate" || request.destination === "document") {
      return offlineNavigationResponse();
    }
    return new Response("", { status: 504, statusText: "Offline" });
  });
}

serwist.addEventListeners();

self.addEventListener("message", (event) => {
  if (event.data?.type === SS4_CLEAR_PRIVATE_DATA_MESSAGE) {
    const extendableEvent = event as MessageEvent & { waitUntil?: (promise: Promise<unknown>) => void };
    const cleanup = clearSupraSpacePrivateData();
    if (extendableEvent.waitUntil) extendableEvent.waitUntil(cleanup);
  }
});

// --- CUSTOM WEB PUSH LISTENERS ---
// (unchanged from your original — carried over verbatim)

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || self.location.origin
).replace(/\/$/, "");
const DEFAULT_NOTIFICATION_ICON = self.location.origin === "https://space.suprah-app.com" ? "/supra-space/icon-192.png" : "/icon-192x192.png";
const SUPRASPACE_NOTIFICATION_ICON = "/supra-space/icon-192.png";
const SUMMARY_NOTIFICATION_TAG = "notification-summary";
const DEVICE_NOTIFICATION_BURST_MS = 5000;
const deviceNotificationQueues = new Map<string, Promise<void>>();

type DeviceNotificationOptions = NotificationOptions & { renotify?: boolean; [key: string]: unknown };

function queueDeviceNotification(tag: string | undefined, show: () => Promise<void>): Promise<void> {
  if (!tag) return show();
  const previous = deviceNotificationQueues.get(tag) ?? Promise.resolve();
  const pending = previous.catch(() => {}).then(show);
  deviceNotificationQueues.set(tag, pending);
  return pending.finally(() => {
    if (deviceNotificationQueues.get(tag) === pending) deviceNotificationQueues.delete(tag);
  });
}

async function presentDeviceNotification(title: string, options: DeviceNotificationOptions, repeatAlerts = false): Promise<void> {
  const registration = (self as unknown as { registration: ServiceWorkerRegistration }).registration;
  const now = Date.now();
  const existing: { data?: { _suprahShownAt?: number }; timestamp?: number }[] =
    options.tag && options.renotify && !repeatAlerts
      ? await registration.getNotifications({ tag: options.tag }).catch(() => []) : [];
  const recent = existing.some(notification => {
    const shownAt = notification.data?._suprahShownAt ?? notification.timestamp;
    return typeof shownAt === "number" && shownAt <= now && now - shownAt < DEVICE_NOTIFICATION_BURST_MS;
  });
  await registration.showNotification(title, {
    ...options,
    requireInteraction: false,
    renotify: !!options.renotify && !recent,
    data: { ...options.data, _suprahShownAt: now },
  } as NotificationOptions);
}

function showDeviceNotification(title: string, options: DeviceNotificationOptions, repeatAlerts = false): Promise<void> {
  return queueDeviceNotification(options.tag, () => presentDeviceNotification(title, options, repeatAlerts));
}

function getSafeNotificationAsset(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try {
    const asset = new URL(value, self.location.origin);
    return asset.origin === self.location.origin ? asset.href : undefined;
  } catch {
    return undefined;
  }
}

function getDesktopNotificationAsset(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try {
    const asset = new URL(value);
    return asset.protocol === "https:" ? asset.href : undefined;
  } catch {
    return undefined;
  }
}

function supportsRichNotificationIcons(): boolean {
  return !/(?:Android|iPad|iPhone|iPod|Mobile)/i.test(self.navigator.userAgent || "");
}

function getLeadLinkId(url: unknown): string {
  if (typeof url !== "string" || !url) return "";
  try {
    const parsed = new URL(url, self.location.origin);
    if (parsed.pathname !== "/crm/leads") return "";
    return (parsed.searchParams.get("leadId") || "").trim();
  } catch {
    return "";
  }
}

function getNotificationIcon(data: { icon?: unknown; data?: { conversationId?: unknown; url?: unknown } } | null | undefined): string {
  return getSafeNotificationAsset(data?.icon)
    || (supportsRichNotificationIcons() && getDesktopNotificationAsset(data?.icon))
    || (data?.data?.conversationId && !getLeadLinkId(data?.data?.url) ? SUPRASPACE_NOTIFICATION_ICON : DEFAULT_NOTIFICATION_ICON);
}

function cleanPushNotificationText(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = typeof value === "string" ? value : String(value);
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/\{\{\s*\/?\s*(?:color|font|size)(?:\s*:\s*[^{}\n]+)?\s*\}\}/gi, "")
    .replace(/\{\s*(?:color|font|size)\s*:\s*[^{}\n]+\s*\}|\{\s*\/\s*(?:color|font|size)\s*\}/gi, "")
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1")
    .replace(/\*\*([\s\S]*?)\*\*/g, "$1")
    .replace(/__([^_\n]+)__/g, "$1")
    .replace(/~~([^~\n]+)~~/g, "$1")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/(^|[^\w*])_([^_\n]+)_(?!\w)/g, "$1$2")
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1$2")
    .replace(/\*{2,}/g, "")
    .replace(/_{2,}/g, "")
    .replace(/~{2,}/g, "")
    .split("\n")
    .map((line) => line.replace(/\s{2,}/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

function cleanPushNotificationPayload(payload: any): any {
  if (!payload || typeof payload !== "object") return payload;
  const title = cleanPushNotificationText(payload.title);
  const body = cleanPushNotificationText(payload.body);
  return {
    ...payload,
    ...(payload.title !== undefined ? { title: title || "New notification" } : {}),
    ...(payload.body !== undefined ? { body } : {}),
  };
}

/**
 * True when at least one tab has the app open AND in the foreground. This is
 * the signal for "the user is actively looking at the system right now" —
 * per-push spam there is fine (the user asked for that). It's false both
 * when no tab is open at all AND when a tab exists but is backgrounded/
 * minimized, which is exactly the "just turned my PC/browser on" case: the
 * push service flushes its whole offline backlog in one burst, and each one
 * used to fire its own showNotification() call, so closing one just revealed
 * the next queued toast underneath it.
 */
async function isAppActive(): Promise<boolean> {
  const clientList = await (self as any).clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  return clientList.some((c: any) => c.frameType !== "nested" && (c.focused || c.visibilityState === "visible"));
}

/**
 * Folds a push into a single running tray notification instead of stacking a
 * new one, while the app is closed/backgrounded. Reads the previous count off
 * the still-showing notification's own `data` (no extra storage needed) — and
 * because it reuses one `tag`, there is only ever ONE of these in the tray at
 * a time. It self-resets
 * next burst because clicking (or dismissing) closes it, so the next push
 * finds nothing under this tag and starts back at 1.
 */
/** Deal mention pushes: data.url and/or data.dealId open that exact deal. */
function dealDeskPushHref(payload: any): string | null {
  const inner = payload?.data && typeof payload.data === "object" ? payload.data : payload;
  if (!inner || typeof inner !== "object") return null;
  return dealDeskNotificationHref({ url: inner.url, dealId: inner.dealId }, self.location.origin);
}

async function showBurstSummary(data: any): Promise<void> {
  return queueDeviceNotification(SUMMARY_NOTIFICATION_TAG, async () => {
    const existing = await (self as any).registration.getNotifications({
      tag: SUMMARY_NOTIFICATION_TAG,
    });
    const count = (existing[0]?.data?.count || 0) + 1;
    const title = cleanPushNotificationText(data.title);
    const body = cleanPushNotificationText(data.body);
    const latest = title && body ? `${title}: ${body}` : (title || body || "New activity");

    await presentDeviceNotification(
      `You have ${count} new notification${count === 1 ? "" : "s"}`,
      {
        body: count === 1 ? latest : `Latest: ${latest}`,
        icon: getNotificationIcon(data),
        badge: DEFAULT_NOTIFICATION_ICON,
        tag: SUMMARY_NOTIFICATION_TAG,
        renotify: true,
        vibrate: [100, 50, 100],
        // Tapping this collapsed summary should open the most recent thing it
        // summarizes, not a generic page with no way back to it — carry the
        // latest push's own conversationId/messageId through so
        // notificationclick's URL-resolution logic (below) can use them same
        // as it would for a non-collapsed push.
        data: {
          url: dealDeskPushHref(data) || data.data?.url || "/notifications",
          dealId: data.data?.dealId,
          conversationId: data.data?.conversationId,
          messageId: data.data?.messageId,
          count,
        },
      },
    );
  });
}

/**
 * Reads a token this SW itself has no other way to obtain — AuthProvider
 * mirrors the main-site accessToken into IndexedDB on every change (see
 * providers/AuthProvider.tsx), and useCrmToken.ts does the same for the CRM
 * SSO token under a separate key, specifically so background SW code (this
 * function, plus handleBackgroundAction below) can authenticate a fetch
 * without any page/tab open.
 */
function getStoredToken(key: string): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open("action-auto-auth", 1);
      request.onsuccess = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("tokens")) return resolve(null);
        const tx = db.transaction("tokens", "readonly");
        const store = tx.objectStore("tokens");
        const getReq = store.get(key);
        getReq.onsuccess = () => resolve(getReq.result || null);
        getReq.onerror = () => resolve(null);
      };
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

// Writes into the same IndexedDB store getStoredToken reads from — reuses it
// as a generic key-value store rather than opening a second database, purely
// so renewPushSubscription (below) has somewhere to remember when it last
// ran without needing `localStorage` (not available in a service worker).
function setStoredValue(key: string, value: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open("action-auto-auth", 1);
      request.onsuccess = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("tokens")) return resolve();
        const tx = db.transaction("tokens", "readwrite");
        const store = tx.objectStore("tokens");
        const putReq = store.put(value, key);
        putReq.onsuccess = () => resolve();
        putReq.onerror = () => resolve();
      };
      request.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

// Re-subscribes and re-POSTs to the backend, shared by pushsubscriptionchange
// (fired when the browser itself rotates/invalidates the subscription — see
// that handler below) and the periodic self-heal check inside the push event
// handler. The periodic path exists because the OBVIOUS place to self-heal —
// useCrmWebPush.ts's mount-time check — only ever runs if the person opens
// the app, but the whole reason they'd open it is because push notified
// them... which is exactly what's broken when this needs to run. A push
// event, in contrast, wakes this service worker on every single delivery
// ATTEMPT regardless of whether display ultimately succeeds, so checking
// staleness here doesn't depend on the broken channel to trigger its own fix.
const PUSH_RESUBSCRIBE_INTERVAL_MS = 3 * 24 * 60 * 60 * 1000;
const SW_LAST_VERIFIED_KEY = "swPushLastVerified";

// Mirrors useCrmWebPush.ts's getDeviceHint() naming exactly, using what's
// actually available in SW scope (navigator.userAgent; no matchMedia here).
// isSupraSpaceOrigin doubles as the "standalone" signal — that subdomain has
// no other embedded browsing context, so a live push subscription on it can
// only belong to the installed dedicated app.
function getSwDeviceHint(isSupraSpaceOrigin: boolean): string {
  const ua = (self as any).navigator?.userAgent || "";
  if (/iPad|iPhone|iPod/i.test(ua)) return isSupraSpaceOrigin ? "ios-pwa-mobile" : "ios-mobile";
  if (/Android/i.test(ua)) return isSupraSpaceOrigin ? "android-pwa-mobile" : "android-mobile";
  if (/Mobile/i.test(ua)) return isSupraSpaceOrigin ? "pwa-mobile" : "mobile";
  return isSupraSpaceOrigin ? "desktop-pwa" : "desktop";
}

async function renewPushSubscription(existingSubscription?: any, applicationServerKeyHint?: any): Promise<void> {
  try {
    const applicationServerKey = existingSubscription?.options?.applicationServerKey ?? applicationServerKeyHint;
    const subscription =
      existingSubscription ??
      (await (self as any).registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      }));

    // A SW-initiated resubscribe (browser-rotated subscription — iOS does
    // this periodically on its own — or the periodic self-heal below) used
    // to always POST deviceHint:"unknown" and no appSource at all. The
    // backend defaults a missing appSource to 'main' (crmTimeproof.controller
    // .ts's subscribeCrmPush), which silently downgraded an installed
    // SupraSpace app's subscription back to a main-app one on every
    // rotation — letting unrelated main-app notifications reach a
    // SupraSpace-only device, and breaking the "unknown" deviceHint's match
    // against the backend's own-device double-notify exclusion logic (which
    // keys off the hint containing "mobile"). Both values are derivable in
    // SW scope the same way openOrFocusNotificationTarget above resolves
    // origin.
    const isSupraSpaceOrigin = self.location.origin === "https://space.suprah-app.com";
    const appSource = isSupraSpaceOrigin ? "supraspace" : "main";
    const deviceHint = getSwDeviceHint(isSupraSpaceOrigin);
    const body = JSON.stringify({ subscription, deviceHint, appSource });
    const [accessToken, crmAccessToken] = await Promise.all([
      getStoredToken("accessToken"),
      getStoredToken("crmAccessToken"),
    ]);

    const registrations = await Promise.allSettled([
      accessToken
        ? fetch(`${API_BASE_URL}/api/push/subscribe`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
          body,
        })
        : Promise.resolve(),
      crmAccessToken
        ? fetch(`${API_BASE_URL}/api/crm/timeproof/push/subscribe`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${crmAccessToken}` },
          body,
        })
        : Promise.resolve(),
    ]);
    if ((accessToken || crmAccessToken) && registrations.every(result =>
      result.status === 'fulfilled' && (!result.value || result.value.ok))) {
      await setStoredValue(SW_LAST_VERIFIED_KEY, String(Date.now()));
    }
  } catch (err) {
    console.error("[SW] Failed to renew push subscription:", err);
  }
}

async function maybeSelfHealPushSubscription(): Promise<void> {
  try {
    const lastVerified = Number((await getStoredToken(SW_LAST_VERIFIED_KEY)) || 0);
    if (Date.now() - lastVerified < PUSH_RESUBSCRIBE_INTERVAL_MS) return;
    const subscription = await (self as any).registration.pushManager.getSubscription();
    if (!subscription) return; // nothing to renew — a dead/missing subscription here is the foreground prompt's job, not this
    await renewPushSubscription(subscription);
  } catch (err) {
    console.error("[SW] Self-heal check failed:", err);
  }
}

self.addEventListener("push", (event: any) => {
  // Runs independently of whatever happens below (display success/failure,
  // parse errors, burst-collapse, etc.) — a separate event.waitUntil() call
  // is valid and keeps this fully decoupled from the display branches. See
  // maybeSelfHealPushSubscription's own comment for why this specifically
  // needs to live here rather than only in the foreground hook.
  event.waitUntil(maybeSelfHealPushSubscription());

  // Every push received MUST result in a shown notification — browsers
  // track "silent" pushes per-origin and will eventually revoke push
  // permission for sites that receive pushes without displaying one. Both
  // branches below (malformed/missing payload) now fall through to a
  // generic notification instead of silently doing nothing, and the whole
  // handler is wrapped in event.waitUntil so the SW can't be killed
  // mid-flight — both matter most precisely when no tab is open to notice.
  event.waitUntil(
    (async () => {
      const fallback = { title: "New notification", body: "You have a new notification. Open the app to view it." };

      if (!event.data) {
        if (!(await isAppActive())) return void (await showBurstSummary(fallback));
        await showDeviceNotification(fallback.title, {
          body: fallback.body,
          icon: DEFAULT_NOTIFICATION_ICON,
          badge: DEFAULT_NOTIFICATION_ICON,
        });
        return;
      }

      let data: any;
      try {
        data = cleanPushNotificationPayload(event.data.json());
      } catch (err) {
        console.error("[SW] Push payload parse error:", err);
        if (!(await isAppActive())) return void (await showBurstSummary(fallback));
        await showDeviceNotification(fallback.title, {
          body: fallback.body,
          icon: DEFAULT_NOTIFICATION_ICON,
          badge: DEFAULT_NOTIFICATION_ICON,
        });
        return;
      }

      // 1. HANDLE SILENT SYNC (DISMISSAL)
      if (data.isSyncAction && data.action === "dismiss") {
        const registration = (self as unknown as { registration: ServiceWorkerRegistration }).registration;
        const notifications = await registration.getNotifications({ tag: data.tag });
        notifications.forEach(notification => notification.close());
        // Compatibility with pushes queued by older servers. Every delivered
        // push must remain visible, including read synchronization messages.
        await showDeviceNotification("Notifications updated", {
          body: "Your read notifications have been cleared.",
          icon: DEFAULT_NOTIFICATION_ICON, tag: "notification-read-sync",
          silent: true, data: { url: "/notifications" },
        });
        return;
      }

      // 2. BURST COLLAPSE — app closed/backgrounded and this isn't a
      // safety-critical Shift Alert (those keep their dedicated sound and
      // always surface standalone) or a SupraSpace message. Everything else
      // folds into one running summary tray notification so reconnecting
      // after being away shows "You have N notifications" instead of a wall
      // of individual toasts.
      //
      // SupraSpace is exempt: pushToConversationMembers already collapses a
      // burst of messages in the SAME conversation into one updating
      // notification on its own (tag: conversationId, body progressively
      // "N new messages"). Routing it through this GLOBAL collapse too meant
      // whichever pushes arrived while backgrounded landed under the generic
      // summary tag instead, splitting into a SECOND tray entry alongside
      // the per-conversation one the moment foreground state flipped
      // mid-burst — the exact "two notifications, same conversation" report.
      //
      // Detected via data.data.conversationId, not a `source` field — the
      // backend deliberately never sends `source` for SupraSpace pushes (see
      // pushToConversationMembers), since normalizePushPayload would have
      // prepended it onto the title as redundant "SupraSpace •" noise on an
      // app whose OS-level notification header already reads "SupraSpace".
      // conversationId is the one thing every SupraSpace push always carries
      // that nothing else does.
      const leadLinkId = getLeadLinkId(data.data?.url);
      const dealHref = dealDeskPushHref(data);
      // A deal mention can carry a conversation id; the deal link still wins,
      // and the push stays its own notification so the click opens that deal.
      const isSupraSpaceMessage = !!data.data?.conversationId && !leadLinkId && !dealHref;
      const isDirectDispatchMessage =
        data.data?.pushPresentation === "direct_message";
      const appActive = await isAppActive();
      const legacySoundProfile = data.data?.playSound ? "urgent" : "none";
      const soundProfile = String(data.data?.soundProfile || legacySoundProfile);
      const priority = String(data.data?.priority || "");
      const needsImmediateAttention =
        soundProfile === "message" ||
        soundProfile === "attention" ||
        soundProfile === "urgent";

      // Quick Attention, urgent alerts, SupraSpace messages, and exact private
      // Driver ↔ Dispatcher messages must remain individually visible. All
      // other ordinary notification traffic keeps the existing background
      // burst summary so reconnecting users are not flooded.
      const isIncomingCall = String(data.tag || "").startsWith("incoming-call-");
      if (
        !needsImmediateAttention &&
        !isSupraSpaceMessage &&
        !isDirectDispatchMessage &&
        !isIncomingCall &&
        !leadLinkId &&
        !dealHref &&
        !appActive
      ) {
        await showBurstSummary(data);
        return;
      }

      // 3. STANDARD NOTIFICATION DISPLAY
      const vibrationPattern =
        soundProfile === "urgent"
          ? [250, 100, 250, 100, 350]
          : soundProfile === "attention"
            ? [180, 80, 180]
            : soundProfile === "message"
              ? [90, 50, 90]
              : priority === "normal"
                ? undefined
                : [100, 50, 100];

      const notificationTag = leadLinkId && !isIncomingCall && !String(data.tag || "").includes(leadLinkId)
        ? `lead-${leadLinkId}`
        : data.tag;

      const options = {
        body: data.body,
        icon: getNotificationIcon(data),
        image: getSafeNotificationAsset(data.image),
        badge: DEFAULT_NOTIFICATION_ICON,
        tag: notificationTag,
        data: {
          url: dealHref || data.data?.url || "/",
          dealId: data.data?.dealId,
          conversationId: data.data?.conversationId,
          messageId: data.data?.messageId,
          threadId: data.data?.threadId,
          driverId: data.data?.driverId,
          dispatcherId: data.data?.dispatcherId,
          pushPresentation: data.data?.pushPresentation,
          notificationId: data.data?.notificationId,
          driverRequestId: data.data?.driverRequestId,
          alertId: data.data?.alertId,
          alertType: data.data?.alertType,
          priority: data.data?.priority,
          soundProfile: data.data?.soundProfile,
          callId: data.data?.callId,
          callRevision: data.data?.callRevision,
        },
        actions: data.actions || (isIncomingCall ? data.callActions : undefined) || [],
        ...(vibrationPattern ? { vibrate: vibrationPattern } : {}),
        ...(
          priority === "normal" ||
          (isDirectDispatchMessage && appActive)
            ? { silent: true }
            : {}
        ),
        renotify: !!notificationTag,
      };

      // Custom audio files can only be played by an open client. When the app
      // is already foregrounded, NotificationContext handles the socket event
      // and plays the sound there; avoid posting a second play request. When a
      // client is open but backgrounded, ask it to play the appropriate custom
      // file while the OS notification still provides its own fallback sound.
      const notifyClients = !appActive && needsImmediateAttention
        ? (self as any).clients
            .matchAll({ type: "window", includeUncontrolled: true })
            .then((clientList: any[]) => {
              const messageType =
                soundProfile === "attention" || soundProfile === "message"
                  ? "PLAY_ATTENTION_ALERT_SOUND"
                  : "PLAY_SHIFT_ALERT_SOUND";
              clientList.filter((client) => client.frameType !== "nested").forEach((client) =>
                client.postMessage({
                  type: messageType,
                  soundFile: data.data?.soundFile,
                }),
              );
            })
        : Promise.resolve();

      try {
        await Promise.all([
          showDeviceNotification(data.title, options, needsImmediateAttention),
          notifyClients,
        ]);
      } catch (err) {
        console.error("[SW] showNotification failed, falling back:", err);
        await showDeviceNotification(data.title || "New notification", {
          body: data.body || "You have a new notification.",
          icon: DEFAULT_NOTIFICATION_ICON,
          badge: DEFAULT_NOTIFICATION_ICON,
          ...(notificationTag ? { tag: notificationTag } : {}),
          data: options.data,
        });
      }
    })(),
  );
});

// Fires when the browser rotates or invalidates the existing push
// subscription server-side (key rotation, expiry, capacity limits) — without
// this handler, push silently and permanently dies for that device: the
// backend keeps sending to a dead endpoint, local UI still shows
// "subscribed", and nothing visibly changes until the user manually
// disables/re-enables notifications. Re-subscribes with the same key and
// re-registers with whichever backend(s) this device was actually enrolled
// with (main-site User and/or CrmUser use separate subscribe endpoints/JWTs
// — see useWebPush.ts vs useCrmWebPush.ts).
self.addEventListener("pushsubscriptionchange", (event: any) => {
  const applicationServerKey =
    event.oldSubscription?.options?.applicationServerKey
    ?? event.newSubscription?.options?.applicationServerKey;
  event.waitUntil(renewPushSubscription(event.newSubscription, applicationServerKey));
});

// Focuses an already-open window on the target conversation, navigating it
// there first if needed, or opens a new one — shared by a plain notification
// click and by an action click that turned out to have nothing to actually
// do in the background (see the 'reply' fallback in notificationclick).
function openOrFocusNotificationTarget(notificationData: any) {
  // SupraSpace messages: build the target path from this SW's own origin at
  // click time rather than trusting the path baked into the push payload at
  // send time. The backend has no way to know, when a message is sent,
  // whether a given push subscription belongs to a device that installed
  // the dedicated SupraSpace subdomain app (where the conversation lives at
  // "/") or one still using the main-domain embedded view (where it's at
  // "/crm/supra-space") — see proxy.ts. Resolving it here, against whichever
  // origin is actually running this worker, is the only place that's known.
  let urlToOpen: URL;
  let fallbackUrl: URL;
  try {
    fallbackUrl = new URL(notificationData.url || "/", self.location.origin);
    if (fallbackUrl.protocol === "blob:" || fallbackUrl.protocol === "javascript:" || fallbackUrl.protocol === "data:") {
      fallbackUrl = new URL("/", self.location.origin);
    }
  } catch {
    fallbackUrl = new URL("/", self.location.origin);
  }
  const isLeadLink = /^[a-f0-9]{24}$/i.test(getLeadLinkId(fallbackUrl.href));
  const conversationId = isLeadLink ? null : notificationData.conversationId || fallbackUrl.searchParams.get("conversationId") || fallbackUrl.searchParams.get("convId");
  const messageId = notificationData.messageId || fallbackUrl.searchParams.get("messageId");
  const dealHref = dealDeskPushHref(notificationData);
  if (dealHref) {
    urlToOpen = new URL(dealHref);
  } else if (conversationId) {
    const isSupraSpaceSubdomain = self.location.origin === "https://space.suprah-app.com";
    const params = new URLSearchParams({ conversationId });
    if (messageId) params.set("messageId", messageId);
    const base = isSupraSpaceSubdomain ? "/" : "/crm/supra-space";
    urlToOpen = new URL(`${base}?${params.toString()}`, self.location.origin);
  } else {
    urlToOpen = fallbackUrl;
  }
  if (
    self.location.origin === "https://space.suprah-app.com"
    && isSupraSpaceEmbeddedPath(urlToOpen.pathname)
  ) {
    urlToOpen = new URL(
      `${remapSupraSpaceSubdomainPath(urlToOpen.pathname)}${urlToOpen.search}${urlToOpen.hash}`,
      self.location.origin,
    );
  }
  const targetHref = urlToOpen.href;
  const targetPathname = urlToOpen.pathname;

  return (self as any).clients
    .matchAll({ type: "window", includeUncontrolled: true })
    .then((clientList: any) => {
      const windows = (clientList as NavigableWindow[]).filter((client) => client.frameType !== "nested") as typeof clientList;
      const clientsApi = (self as unknown as { clients: { openWindow?: (url: string) => Promise<unknown> } }).clients;
      const openNewWindow = () => clientsApi.openWindow?.(targetHref);
      for (const client of windows) {
        const clientUrl = new URL(client.url);
        if (client.url === targetHref && "focus" in client) {
          return client.focus();
        }
        if (!isLeadLink && clientUrl.pathname === targetPathname && "focus" in client) {
          if ("navigate" in client) {
            return client.navigate(targetHref).then((navigatedClient: any) =>
              navigatedClient?.focus ? navigatedClient.focus() : client.focus(),
            );
          }
          return client.focus();
        }
      }
      if (!isLeadLink) return openNewWindow();
      const crmClients = (windows as NavigableWindow[]).filter((client) => {
        try {
          const clientUrl = new URL(client.url);
          return clientUrl.origin === self.location.origin
            && clientUrl.pathname.startsWith("/crm")
            && "focus" in client;
        } catch {
          return false;
        }
      });
      const onLeads = (client: NavigableWindow) => {
        try {
          return new URL(client.url).pathname === "/crm/leads";
        } catch {
          return false;
        }
      };
      const crmClient = crmClients.find((client) => onLeads(client) && client.focused)
        || crmClients.find((client) => onLeads(client) && client.visibilityState === "visible")
        || crmClients.find((client) => onLeads(client))
        || crmClients.find((client) => client.focused)
        || crmClients.find((client) => client.visibilityState === "visible")
        || crmClients[0];
      if (!crmClient) return openNewWindow();
      return askWindowToOpenLead(crmClient, targetHref).then((answer) => {
        if (answer === "opened") return crmClient.focus?.();
        if (answer === "busy" || !crmClient.navigate) return openNewWindow();
        return Promise.resolve()
          .then(() => crmClient.navigate?.(targetHref))
          .catch(() => null)
          .then((navigatedClient) => {
            if (!navigatedClient) return openNewWindow();
            return navigatedClient.focus ? navigatedClient.focus() : crmClient.focus?.();
          });
      });
    });
}

function askWindowToOpenLead(client: NavigableWindow, href: string): Promise<"opened" | "busy" | "none"> {
  return new Promise((resolve) => {
    let settled = false;
    const channel = new MessageChannel();
    const finish = (answer: "opened" | "busy" | "none") => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      channel.port1.close();
      resolve(answer);
    };
    const timer = setTimeout(() => finish("none"), 700);
    channel.port1.onmessage = (event) => finish(event.data?.ok === true ? "opened" : "busy");
    try {
      client.postMessage?.({ type: "SUPRAH_OPEN_LEAD_LINK", url: href }, [channel.port2]);
    } catch {
      finish("none");
    }
  });
}

type NavigableWindow = { url: string; frameType?: string; focused?: boolean; visibilityState?: string; focus?: () => Promise<unknown>; navigate?: (url: string) => Promise<NavigableWindow | null>; postMessage?: (message: unknown, transfer: Transferable[]) => void };

type CallWindow = { url: string; frameType?: string; focus?: () => Promise<unknown>; postMessage?: (message: unknown) => void };

function crmWindows(): Promise<CallWindow[]> {
  const scope = self as unknown as { clients: { matchAll: (options: Record<string, unknown>) => Promise<ReadonlyArray<CallWindow>> } };
  return scope.clients
    .matchAll({ type: "window", includeUncontrolled: true })
    .then((clientList) => clientList.filter((client) => {
      try {
        return client.frameType !== "nested" && new URL(client.url).pathname.startsWith("/crm");
      } catch {
        return false;
      }
    }));
}

function callNotificationUrl(notificationData: Record<string, unknown>, answer: boolean): string {
  try {
    const url = new URL(String(notificationData.url || "/crm/leads"), self.location.origin);
    if (url.protocol === "blob:" || url.protocol === "javascript:" || url.protocol === "data:") return "/crm/leads";
    if (answer) url.searchParams.set("answer", "1");
    return `${url.pathname}${url.search}`;
  } catch {
    return "/crm/leads";
  }
}

function openCallFromNotification(notificationData: Record<string, unknown>, answer: boolean) {
  const callId = typeof notificationData.callId === "string" ? notificationData.callId : "";
  return crmWindows().then((windows) => {
    const target = windows.find((client) => client.focus);
    if (target?.focus) {
      if (callId) target.postMessage?.({ type: "SUPRAH_INCOMING_CALL", callId, answer });
      return target.focus();
    }
    return openOrFocusNotificationTarget({ ...notificationData, url: callNotificationUrl(notificationData, answer) });
  });
}

function declineCallFromNotification(notificationData: Record<string, unknown>) {
  const callId = typeof notificationData.callId === "string" ? notificationData.callId : "";
  if (!callId) return Promise.resolve();
  const revision = Number.isInteger(notificationData.callRevision) ? notificationData.callRevision : undefined;
  return crmWindows().then((windows) => {
    windows.forEach((client) => client.postMessage?.({ type: "SUPRAH_INCOMING_CALL_DECLINE", callId, ...(revision !== undefined ? { revision } : {}) }));
  });
}

self.addEventListener("notificationclick", (event: any) => {
  event.notification.close();
  const notificationData = event.notification?.data || {};
  if (String(event.notification?.tag || "").startsWith("incoming-call-")) {
    event.waitUntil(event.action === "decline"
      ? declineCallFromNotification(notificationData)
      : openCallFromNotification(notificationData, event.action === "answer"));
    return;
  }

  if (event.action) {
    // event.reply only exists on browsers that support inline notification
    // replies (the 'reply' action's type: 'text' — see
    // pushToConversationMembers) and only when the user actually typed one;
    // undefined everywhere else, including when 'reply' rendered as a plain
    // button there — handleBackgroundAction returns false in that case
    // (nothing to do in the background), and this falls through to the
    // normal "open the conversation" behavior instead of doing nothing.
    event.waitUntil(
      handleBackgroundAction(event.action, notificationData, event.reply).then((handled: boolean) => {
        if (!handled) return openOrFocusNotificationTarget(notificationData);
      }),
    );
    return;
  }

  event.waitUntil(openOrFocusNotificationTarget(notificationData));
});

// SupraSpace's own "Mark as Read" / "Reply" actions — CRM-authenticated
// (crmAccessToken, not the main-site accessToken the actions below use),
// so handled entirely separately. Both reuse existing REST endpoints rather
// than needing new ones: GET .../messages already marks everything read as
// a side effect (see getMessages), and POST .../messages is the same one
// the app itself sends through.
async function handleSupraSpaceBackgroundAction(action: "mark_read" | "reply", data: any, replyText?: string): Promise<boolean> {
  if (!data?.conversationId || getLeadLinkId(data?.url)) return false;

  const token = await getStoredToken("crmAccessToken");
  if (!token) return true; // recognized action, nothing we can do without a session

  try {
    if (action === "mark_read") {
      await fetch(`${API_BASE_URL}/api/supraspace/conversations/${data.conversationId}/messages?limit=1`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return true;
    }
    // "reply" without typed text means the browser rendered it as a plain
    // button (no inline text-reply support) — fall through to the normal
    // click behavior (open the conversation) instead of silently no-oping.
    if (!replyText?.trim()) return false;
    await fetch(`${API_BASE_URL}/api/supraspace/conversations/${data.conversationId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ content: replyText.trim() }),
    });
    return true;
  } catch (err) {
    console.error(`[SW] SupraSpace ${action} failed:`, err);
    return true;
  }
}

/**
 * Handles background actions (Approve/Reject/SupraSpace Mark as Read/Reply)
 * triggered from notifications. Returns true when the action was fully
 * handled here (caller should NOT also open the app), false when there was
 * nothing to do in the background (caller should fall back to the normal
 * "open the conversation" click behavior).
 */
async function handleBackgroundAction(action: string, data: any, replyText?: string): Promise<boolean> {
  if (action === "mark_read" || action === "reply") {
    return handleSupraSpaceBackgroundAction(action, data, replyText);
  }

  try {
    const token = await getStoredToken("accessToken");
    if (!token) throw new Error("No auth token found in SW");

    // Driver Dispatch Alert response actions
    if (
      (action === "acknowledge" || action === "on-my-way" || action === "unable") &&
      data?.alertId
    ) {
      const response =
        action === "on-my-way"
          ? "on_my_way"
          : action === "unable"
            ? "unable"
            : "acknowledged";
      const result = await fetch(
        `${API_BASE_URL}/api/driver-tracking/alerts/${data.alertId}/respond`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ response }),
        },
      );

      if (!result.ok) throw new Error(`HTTP ${result.status}`);

      await showDeviceNotification("Dispatch Response Sent", {
        body:
          response === "on_my_way"
            ? "Your status was sent as On My Way."
            : response === "unable"
              ? "Dispatch was told that you are unable to respond right now."
              : "The dispatch alert was acknowledged.",
        icon: DEFAULT_NOTIFICATION_ICON,
        tag: `driver-alert-response:${data.alertId}`,
      });
      return true;
    }

    // Existing driver-request approval/rejection actions
    const requestId = data?.driverRequestId;
    if (!requestId) return false;

    await showDeviceNotification("Processing Request", {
      body: `Your request to ${action} this driver is being processed...`,
      icon: DEFAULT_NOTIFICATION_ICON,
    });

    const endpoint =
      action === "approve"
        ? `${API_BASE_URL}/api/driver-requests/${requestId}/approve`
        : `${API_BASE_URL}/api/driver-requests/${requestId}/reject`;

    const response = await fetch(endpoint, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    await showDeviceNotification("Success", {
      body: `Driver request has been successfully ${action}ed.`,
      icon: DEFAULT_NOTIFICATION_ICON,
    });
    return true;
  } catch (err) {
    console.error("[SW] Background action failed:", err);
    await showDeviceNotification("Action Failed", {
      body: "Could not process the request in the background. Please open the app.",
      icon: DEFAULT_NOTIFICATION_ICON,
    });
    return true;
  }
}
