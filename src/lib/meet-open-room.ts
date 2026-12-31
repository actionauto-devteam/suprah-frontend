/**
 * Open a staff meeting in its own browser tab so refreshing the main Suprah
 * app cannot drop the call or a screen share.
 *
 * The Capacitor iOS/Android apps stay in-app: a second browser tab is not
 * useful inside the WebView shell.
 */

import { isNativeApp } from "@/lib/native-app";

export function normalizeMeetCode(code: string): string {
  return code.trim().toUpperCase();
}

export function meetWindowName(code: string): string {
  return `suprah-meet-${normalizeMeetCode(code)}`;
}

/** Signed-in standalone meeting tab. Not under /meet, which is the public guest path. */
export function standaloneMeetRoomHref(code: string): string {
  return `/live-meet/${encodeURIComponent(normalizeMeetCode(code))}`;
}

export function inAppMeetRoomHref(code: string): string {
  return `/crm/suprah-meet/room/${encodeURIComponent(normalizeMeetCode(code))}`;
}

export function shouldOpenMeetInStandaloneTab(nativeApp = typeof window !== "undefined" && isNativeApp()): boolean {
  return typeof window !== "undefined" && !nativeApp;
}

export function openMeetRoom(code: string, navigate?: (href: string) => void): void {
  const clean = normalizeMeetCode(code);
  if (!clean) return;
  if (!shouldOpenMeetInStandaloneTab()) {
    navigate?.(inAppMeetRoomHref(clean));
    return;
  }
  const href = standaloneMeetRoomHref(clean);
  const opened = window.open(href, meetWindowName(clean));
  if (opened) {
    try { opened.focus(); } catch { /* some browsers block focus */ }
    return;
  }
  if (navigate) navigate(href);
  else window.location.assign(href);
}

/** Call synchronously from the click that will create a meeting. */
export function reserveMeetRoomTab(): Window | null {
  if (!shouldOpenMeetInStandaloneTab()) return null;
  try {
    return window.open("about:blank", "suprah-meet-pending");
  } catch {
    return null;
  }
}

export function finishReservedMeetRoomTab(reserved: Window | null, code: string, navigate?: (href: string) => void): void {
  const clean = normalizeMeetCode(code);
  if (!clean) {
    try { reserved?.close(); } catch { /* already closed */ }
    return;
  }
  if (!shouldOpenMeetInStandaloneTab()) {
    try { reserved?.close(); } catch { /* native stays in-app */ }
    navigate?.(inAppMeetRoomHref(clean));
    return;
  }
  const href = standaloneMeetRoomHref(clean);
  if (reserved && !reserved.closed) {
    try {
      reserved.location.replace(href);
      reserved.focus();
      return;
    } catch {
      try { reserved.close(); } catch { /* fall through */ }
    }
  }
  openMeetRoom(clean, navigate);
}
