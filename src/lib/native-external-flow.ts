import { isNativeApp } from "@/lib/native-app";

export const NATIVE_GOOGLE_SIGN_IN_HELP =
  "If you usually sign in with Google, tap Forgot Password and set a password for this email. Then sign in here with that password.";

export const NATIVE_EXTERNAL_CONNECT_MESSAGE =
  "This connection opens Google, Stripe, or another sign-in page that the Suprah AI app can't finish. Open www.suprah-app.com in your phone's browser, sign in, and connect it there.";

/** True when a top-level OAuth or hosted checkout redirect should not start in the native shell. */
export function shouldBlockNativeExternalFlow(): boolean {
  return isNativeApp();
}
