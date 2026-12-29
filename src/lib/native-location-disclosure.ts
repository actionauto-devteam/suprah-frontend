import { isNativeApp } from "@/lib/native-app";

/** Per-user, per-device record that the native background-location disclosure was accepted. */
export const NATIVE_LOCATION_DISCLOSURE_STORAGE_PREFIX =
  "suprah-native-bg-location-disclosure";

export const NATIVE_LOCATION_DISCLOSURE_DECLINED =
  "Location sharing stays off until you accept the location notice.";

export type NativeLocationPlatform = "ios" | "android" | "web";

type DisclosureListener = (open: boolean) => void;

let currentUserId: string | null = null;
let pendingUserId: string | null = null;
let pending: Promise<boolean> | null = null;
let resolvePending: ((accepted: boolean) => void) | null = null;
const listeners = new Set<DisclosureListener>();

export function nativeLocationDisclosureStorageKey(userId: string): string {
  return `${NATIVE_LOCATION_DISCLOSURE_STORAGE_PREFIX}:${userId}`;
}

export function setNativeLocationDisclosureUser(userId: string | null): void {
  currentUserId = userId && userId.trim() ? userId.trim() : null;
}

export function nativeLocationPlatform(
  userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent,
): NativeLocationPlatform {
  if (userAgent.includes("SuprahAndroidApp")) return "android";
  if (userAgent.includes("SuprahiOSApp")) return "ios";
  if (typeof window !== "undefined") {
    const cap = (
      window as unknown as {
        Capacitor?: { getPlatform?: () => string; isNativePlatform?: () => boolean };
      }
    ).Capacitor;
    if (cap?.isNativePlatform?.()) {
      return cap.getPlatform?.() === "android" ? "android" : "ios";
    }
  }
  return "web";
}

export function hasNativeLocationDisclosure(userId: string | null | undefined): boolean {
  if (!userId || typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(nativeLocationDisclosureStorageKey(userId)) === "accepted";
  } catch {
    return false;
  }
}

export function rememberNativeLocationDisclosure(userId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(nativeLocationDisclosureStorageKey(userId), "accepted");
  } catch {
    /* private mode */
  }
}

export function subscribeNativeLocationDisclosure(listener: DisclosureListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify(open: boolean) {
  listeners.forEach((listener) => listener(open));
}

/**
 * Native apps must show the prominent disclosure and get an affirmative Accept
 * before background location sharing starts. The website is unchanged.
 */
export function requestNativeLocationDisclosure(
  userId: string | null | undefined = currentUserId,
): Promise<boolean> {
  if (!isNativeApp()) return Promise.resolve(true);
  const id = userId && userId.trim() ? userId.trim() : currentUserId;
  if (id && hasNativeLocationDisclosure(id)) return Promise.resolve(true);
  if (pending) return pending;

  pendingUserId = id;
  pending = new Promise<boolean>((resolve) => {
    resolvePending = resolve;
  });
  notify(true);
  return pending;
}

export function resolveNativeLocationDisclosure(accepted: boolean): void {
  if (accepted) {
    const id = pendingUserId || currentUserId;
    if (id) rememberNativeLocationDisclosure(id);
  }
  notify(false);
  resolvePending?.(accepted);
  resolvePending = null;
  pending = null;
  pendingUserId = null;
}

export const NATIVE_LOCATION_DISCLOSURE_TITLE = "Location sharing";

export function nativeLocationDisclosureParagraphs(): string[] {
  return [
    "Suprah AI collects location data to enable TimeProof clock-in and shift sharing, employee location sharing, and driver dispatch even when the app is closed or not in use.",
    "This uses precise location for TimeProof check-in, live employee location sharing, and driver dispatch while you are on duty or have an accepted load.",
    "Who can see it: signed-in members of your organization can see current employee locations while sharing is on; organization admins and you can see employee location history; the dispatcher responsible for an accepted load and organization admins can see a driver's live location and trip history; and the customer receiving a vehicle can see the driver's location from pickup until delivery.",
    "Accept continues to your phone's location permission. Not now leaves location sharing off.",
  ];
}
