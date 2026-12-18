"use client";

import { useIsNativeApp } from "./useIsNativeApp";

/**
 * Hides children when running inside the native (Capacitor) iOS app.
 *
 * Wrap browser-only install and web-push UI with this — InstallPrompt,
 * PushPrompt, IOSInstallHint, CrmPushPrompt — so the native app does not
 * offer "Install this app" or a browser push dialog. PushReminder is mounted
 * outside this gate: on Capacitor iOS it asks for APNs instead.
 */
export function HideInNativeApp({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const isNative = useIsNativeApp();
  if (isNative) return null;
  return <>{children}</>;
}
