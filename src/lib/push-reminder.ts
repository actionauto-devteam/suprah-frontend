// December 2026 one-time reminder. Older prompts store their own permanent
// dismissals (`push_prompt_disabled`, `crm_push_prompt_disabled`) and also
// stay silent when permission is denied or iOS Safari is not installed to
// the Home Screen. This campaign intentionally ignores those keys so every
// signed-in device that is not currently subscribed is asked once.

export const PUSH_REMINDER_DISMISSAL_KEY = "push_reminder_dec_2026_dismissed";
export const PUSH_REMINDER_NAG_ID = "push-reminder-dec-2026";
// Above legacy push prompts (1) so this campaign wins the shared slot, and
// below install hints (2) so Add to Home Screen still goes first.
export const PUSH_REMINDER_NAG_PRIORITY = 1.5;
export const PUSH_REMINDER_SHOW_DELAY_MS = 600;
export const SUPRASPACE_HOSTNAME = "space.suprah-app.com";

export const LEGACY_PUSH_PROMPT_DISMISSAL_KEY = "push_prompt_disabled";
export const LEGACY_CRM_PUSH_PROMPT_DISMISSAL_KEY = "crm_push_prompt_disabled";
/** Same key and value IOSInstallHint already persists. */
export const IOS_INSTALL_HINT_DISMISSAL_KEY = "ios_install_hint_dismissed";
export const IOS_INSTALL_HINT_DISMISSAL_VALUE = "true";
/** One-time recovery for devices whose December "Not now" wrote the legacy keys. */
export const PUSH_REMINDER_NAG_RECOVERY_KEY = "push_reminder_dec_2026_nags_recovered";

export type PushReminderPermission = "default" | "granted" | "denied" | "unsupported";
export type PushReminderMode = "hidden" | "enable" | "blocked" | "ios-home-screen";
export type PushReminderSurface = "main" | "crm" | "supraspace";
export type PushSubscribeTarget = "web" | "crm";
export type NativeIosPushPermission =
  | "prompt"
  | "prompt-with-rationale"
  | "granted"
  | "denied"
  | "unknown";

export interface NativeIosPushSignals {
  permission: NativeIosPushPermission;
  registered: boolean;
  checking: boolean;
  syncing: boolean;
}

/** The iOS Settings path shown when the native app's permission is denied. */
export const NATIVE_IOS_NOTIFICATION_SETTINGS_PATH =
  "Settings → Notifications → Suprah → Allow Notifications";

export interface PushReminderSignals {
  signedIn: boolean;
  /** `null` while the dismissal store is still hydrating. */
  dismissed: boolean | null;
  isSubscribed: boolean;
  /** True until the active push hook has finished its first subscription check. */
  isLoading: boolean;
  isSupported: boolean;
  permission: PushReminderPermission;
  isIos: boolean;
  isStandalone: boolean;
  isNativeApp: boolean;
  /** Capacitor iOS only. Omit on the website and on other native shells. */
  nativeIos?: NativeIosPushSignals | null;
}

export interface PushReminderCopy {
  title: string;
  body: string;
  actionLabel: string | null;
  dismissLabel: string;
}

export function isSupraSpaceSurface(
  pathname: string | null | undefined,
  hostname: string | null | undefined,
): boolean {
  return !!pathname?.startsWith("/supraspace")
    || !!pathname?.startsWith("/crm/supra-space")
    || !!pathname?.startsWith("/crm/conversations")
    || hostname === SUPRASPACE_HOSTNAME;
}

/** CRM and SupraSpace subscribe through `useCrmWebPush`. Everywhere else uses `useWebPush`. */
export function isCrmOrSupraSpacePushContext(
  pathname: string | null | undefined,
  hostname: string | null | undefined,
): boolean {
  return !!pathname?.startsWith("/crm")
    || !!pathname?.startsWith("/supraspace")
    || hostname === SUPRASPACE_HOSTNAME;
}

export function pushReminderSurface(
  pathname: string | null | undefined,
  hostname: string | null | undefined,
): PushReminderSurface {
  if (isSupraSpaceSurface(pathname, hostname)) return "supraspace";
  if (isCrmOrSupraSpacePushContext(pathname, hostname)) return "crm";
  return "main";
}

export function pushSubscribeTarget(isCrmContext: boolean): PushSubscribeTarget {
  return isCrmContext ? "crm" : "web";
}

export function pushReminderAppName(surface: PushReminderSurface): "Suprah" | "SupraSpace" {
  return surface === "supraspace" ? "SupraSpace" : "Suprah";
}

/**
 * Legacy push prompts stay quiet until this campaign has been dismissed, so
 * the two cards cannot stack. `null` is the pre-hydration snapshot.
 */
export function legacyPushPromptSuppressed(campaignDismissed: boolean | null): boolean {
  return campaignDismissed !== true;
}

type PushNagStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

/**
 * "Not now" on this campaign used to retire the older push cards and the iOS
 * Home Screen sheet. That left unsubscribed devices with no remaining way to
 * enable notifications. The campaign still hides itself; the older prompts
 * and the install hint stay available until the device is subscribed or the
 * user dismisses those prompts on their own.
 */
export function dismissSupersededPushNags(
  storage: { setItem(key: string, value: string): void },
  dismissLegacyPush: () => void,
  dismissLegacyCrm: () => void,
): void {
  // Keep the old signature so existing callers stay valid. Do not write the
  // legacy dismissal keys: unsubscribed devices still need a way to enable.
  void storage;
  void dismissLegacyPush;
  void dismissLegacyCrm;
}

/**
 * Devices that already dismissed the December reminder still have the legacy
 * keys written by the old campaign. Clear those keys once so CrmPushPrompt
 * and the iOS install hint can appear again while the device is unsubscribed.
 */
export function recoverSupersededPushNags(storage: PushNagStorage): boolean {
  try {
    if (storage.getItem(PUSH_REMINDER_DISMISSAL_KEY) !== "1") return false;
    if (storage.getItem(PUSH_REMINDER_NAG_RECOVERY_KEY) === "1") return false;
    storage.removeItem(LEGACY_PUSH_PROMPT_DISMISSAL_KEY);
    storage.removeItem(LEGACY_CRM_PUSH_PROMPT_DISMISSAL_KEY);
    storage.removeItem(IOS_INSTALL_HINT_DISMISSAL_KEY);
    storage.setItem(PUSH_REMINDER_NAG_RECOVERY_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

export function crmPushPromptPermissionAllowsAsk(
  permission: string | null | undefined,
): boolean {
  return permission === "default" || permission === "granted";
}

/** Matches the iOS check used by IOSInstallHint / usePWAInstall (MSStream excludes old IE). */
export function detectIosBrowser(userAgent: string, hasMsStream = false): boolean {
  if (hasMsStream) return false;
  return /iPad|iPhone|iPod/.test(userAgent);
}

export function detectStandaloneDisplay(
  displayModeStandalone: boolean,
  navigatorStandalone = false,
): boolean {
  return displayModeStandalone || navigatorStandalone === true;
}

export function resolvePushReminderMode(signals: PushReminderSignals): PushReminderMode {
  if (signals.nativeIos) return resolveNativeIosPushReminderMode(signals);
  if (!signals.signedIn || signals.isNativeApp) return "hidden";
  if (signals.dismissed !== false) return "hidden";
  if (signals.isSubscribed || signals.isLoading) return "hidden";
  // iOS Safari cannot subscribe until the site is a Home Screen app (16.4+),
  // so this wins over a denied or missing Notification permission.
  if (signals.isIos && !signals.isStandalone) return "ios-home-screen";
  if (signals.permission === "denied") return "blocked";
  if (
    signals.isSupported
    && (signals.permission === "default" || signals.permission === "granted")
  ) {
    return "enable";
  }
  return "hidden";
}

export function resolveNativeIosPushReminderMode(signals: PushReminderSignals): PushReminderMode {
  const native = signals.nativeIos;
  if (!native || !signals.signedIn || signals.dismissed !== false) return "hidden";
  if (native.checking) return "hidden";
  if (native.permission === "granted" && (native.registered || native.syncing)) return "hidden";
  if (native.permission === "denied") return "blocked";
  if (
    native.permission === "prompt"
    || native.permission === "prompt-with-rationale"
    || (native.permission === "granted" && !native.registered)
  ) {
    return "enable";
  }
  return "hidden";
}

export interface PushReminderCopyOptions {
  nativeIos?: boolean;
}

export function pushReminderCopy(
  mode: Exclude<PushReminderMode, "hidden">,
  surface: PushReminderSurface,
  options: PushReminderCopyOptions = {},
): PushReminderCopy {
  const appName = pushReminderAppName(surface);
  if (mode === "enable") {
    const body = surface === "supraspace"
      ? "Get notified when you receive messages or mentions — even when SupraSpace is closed."
      : surface === "crm"
        ? "Get notified on this device when you receive messages or are mentioned — even when the app is closed."
        : "Get instant alerts for shipments, payouts, and messages — even when you're away.";
    return {
      title: "Turn on notifications",
      body,
      actionLabel: "Turn On Notifications",
      dismissLabel: "Not now",
    };
  }
  if (mode === "blocked") {
    if (options.nativeIos) {
      return {
        title: "Notifications are blocked",
        body: `Notifications are turned off for the Suprah app. Open ${NATIVE_IOS_NOTIFICATION_SETTINGS_PATH}. The app is listed as Suprah AI. Then come back.`,
        actionLabel: null,
        dismissLabel: "Dismiss",
      };
    }
    return {
      title: "Notifications are blocked",
      body: "Notifications are currently blocked in your browser or device settings. To turn them on for this site, open the lock or site-settings icon in the address bar (or Settings → Notifications on your device), set notifications to Allow, then refresh.",
      actionLabel: null,
      dismissLabel: "Dismiss",
    };
  }
  return {
    title: "Turn on notifications",
    body: `Tap Share, then Add to Home Screen in Safari (iOS 16.4 or later). Open ${appName} from your Home Screen to turn on notifications.`,
    actionLabel: null,
    dismissLabel: "Dismiss",
  };
}
