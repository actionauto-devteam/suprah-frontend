/**
 * Automated-text consent for public intake forms.
 * Unchecked boxes send smsConsent: false. The checkbox is never required.
 */

export const SMS_CONSENT_TEXT_VERSION = "2026.12.1";

export const SMS_CONSENT_FALLBACK_TEXT =
  "By checking this box, I agree to receive automated text messages from Action Auto Utah about my application, documents and vehicle purchase at the number I provided. Consent is not a condition of purchase. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help.";

export type SmsConsentStatus = "granted" | "declined" | "revoked" | "unknown";

export interface SmsConsentCopy {
  text: string;
  version: string;
}

export interface SmsConsentPayload {
  smsConsent: boolean;
  consentTextVersion: string;
}

export interface SmsConsentBadge {
  status: SmsConsentStatus;
  at?: string | null;
  source?: string | null;
}

export function resolveSmsConsentCopy(source?: {
  smsConsentText?: unknown;
  smsConsentTextVersion?: unknown;
} | null): SmsConsentCopy {
  const text = typeof source?.smsConsentText === "string" ? source.smsConsentText.trim() : "";
  const version = typeof source?.smsConsentTextVersion === "string" ? source.smsConsentTextVersion.trim() : "";
  return {
    text: text || SMS_CONSENT_FALLBACK_TEXT,
    version: version || SMS_CONSENT_TEXT_VERSION,
  };
}

export function smsConsentPayload(checked: boolean, version?: string | null): SmsConsentPayload {
  const consentTextVersion = String(version || "").trim() || SMS_CONSENT_TEXT_VERSION;
  return {
    smsConsent: checked === true,
    consentTextVersion,
  };
}

export function smsConsentBadgeLabel(status?: string | null): string {
  switch (String(status || "").trim().toLowerCase()) {
    case "granted":
      return "Texts OK";
    case "revoked":
      return "Opted out";
    case "declined":
    case "unknown":
    default:
      return "No text consent";
  }
}

export function smsConsentBadgeTone(status?: string | null): "ok" | "out" | "none" {
  switch (String(status || "").trim().toLowerCase()) {
    case "granted":
      return "ok";
    case "revoked":
      return "out";
    default:
      return "none";
  }
}

export function readSmsConsentBadge(value: unknown): SmsConsentBadge | null {
  if (!value || typeof value !== "object") return null;
  const status = String((value as { status?: unknown }).status || "").trim().toLowerCase();
  if (status !== "granted" && status !== "declined" && status !== "revoked" && status !== "unknown") {
    return null;
  }
  const at = (value as { at?: unknown }).at;
  const source = (value as { source?: unknown }).source;
  return {
    status,
    at: typeof at === "string" ? at : at instanceof Date ? at.toISOString() : null,
    source: typeof source === "string" ? source : null,
  };
}

export async function loadSmsConsentCopy(opts?: {
  vehicleId?: string;
  orgKey?: string;
}): Promise<SmsConsentCopy> {
  try {
    const params = new URLSearchParams();
    if (opts?.vehicleId) params.set("vehicleId", opts.vehicleId);
    if (opts?.orgKey) params.set("orgKey", opts.orgKey);
    const qs = params.toString();
    const res = await fetch(`/api/webchat/public/config${qs ? `?${qs}` : ""}`);
    const body = await res.json().catch(() => ({}));
    return resolveSmsConsentCopy(body?.data ?? body);
  } catch {
    return resolveSmsConsentCopy(null);
  }
}
