import { isNativeApp } from "@/lib/native-app";
import { nativeLocationPlatform } from "@/lib/native-location-disclosure";
import { SUPPORT_EMAIL } from "@/lib/support-contact";

/**
 * Driver Portal location help. On the website, location is allowed in the
 * browser. In the native apps, it is allowed in the phone's Settings.
 */

const BROWSER_STEPS = `Allow location for this site in your browser settings (usually under the lock icon next to the web address). If you can't find it, contact Suprah AI support at ${SUPPORT_EMAIL}.`;

const IPHONE_STEPS = `open iPhone Settings, tap Suprah AI, then Location, and choose While Using the App. If Location isn't listed there, contact Suprah AI support at ${SUPPORT_EMAIL}.`;

const ANDROID_STEPS = `open Android Settings, tap Apps, tap Suprah AI, tap Permissions, tap Location, and choose Allow only while using the app. If Location isn't listed there, contact Suprah AI support at ${SUPPORT_EMAIL}.`;

function nativeSteps(): string {
  return nativeLocationPlatform() === "android" ? ANDROID_STEPS : IPHONE_STEPS;
}

/**
 * Why location is needed and how to allow it.
 * - retained: Dispatch kept a load with the driver after they went off duty
 * - accepted: the driver has an accepted load
 * - optional: no load needs it right now
 */
export function locationBlockedMessage(reason: "retained" | "accepted" | "optional"): string {
  if (!isNativeApp()) {
    if (reason === "retained") return `Location is blocked for this site. Dispatch kept a load with you and needs your location. ${BROWSER_STEPS}`;
    if (reason === "accepted") return `Location is blocked for this site. You have an accepted load, so Dispatch needs your location. ${BROWSER_STEPS}`;
    return `Location is blocked for this site. If you want to share your location, ${BROWSER_STEPS.charAt(0).toLowerCase()}${BROWSER_STEPS.slice(1)}`;
  }
  const steps = nativeSteps();
  if (reason === "retained") return `Location is blocked for the Suprah AI app. Dispatch kept a load with you and needs your location. To allow it, ${steps}`;
  if (reason === "accepted") return `Location is blocked for the Suprah AI app. You have an accepted load, so Dispatch needs your location. To allow it, ${steps}`;
  return `Location is blocked for the Suprah AI app. If you want to share your location, ${steps}`;
}

/** The short label on the Driver Portal map's GPS chip. */
export function locationBlockedChip(inNativeApp: boolean): string {
  if (!inNativeApp) return "Location blocked. Allow it in your browser settings.";
  return nativeLocationPlatform() === "android"
    ? "Location blocked. Allow it in Android Settings → Apps → Suprah AI."
    : "Location blocked. Allow it in iPhone Settings → Suprah AI.";
}

export function nativeLocationPermissionHint(inNativeApp: boolean): string {
  if (!inNativeApp) return "Your browser may be waiting for permission.";
  return nativeLocationPlatform() === "android"
    ? "Your phone may be asking for permission."
    : "Your iPhone may be asking for permission.";
}

export function nativeLocationSettingsSteps(inNativeApp: boolean): string[] {
  if (!inNativeApp) {
    return [
      "Open your browser site permissions or device Location settings.",
      "Allow location access for SUPRAH.",
      "Return to this page. Access will restore automatically.",
    ];
  }
  if (nativeLocationPlatform() === "android") {
    return [
      "Open Android Settings and tap Apps.",
      "Tap Suprah AI, then Permissions, then Location.",
      "Choose Allow only while using the app, then come back here.",
    ];
  }
  return [
    "Open iPhone Settings and tap Suprah AI.",
    "Tap Location and choose While Using the App.",
    "Come back to the Suprah AI app. Access will restore automatically.",
  ];
}
