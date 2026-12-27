export const CRM_PUSH_STATUS_URL = "/api/crm/timeproof/push/status";
export const CRM_PUSH_TEST_URL = "/api/crm/timeproof/push/test";
export const CRM_PUSH_ORG_HEALTH_URL = "/api/crm/timeproof/push/org-health";

export type DevicePushStatusLabel =
  | "Subscribed on this device"
  | "Not subscribed"
  | "Blocked in iOS/Browser Settings"
  | "Add to Home Screen required on iPhone Safari";

export interface DevicePushStatusSignals {
  isSubscribed: boolean;
  permission: string | null | undefined;
  isIos: boolean;
  isStandalone: boolean;
  isSupported: boolean;
}

export function vapidPublicKeyFingerprint(key: string | null | undefined): string | null {
  if (!key || key.length < 14) return null;
  return `${key.slice(0, 8)}...${key.slice(-6)}`;
}

export function vapidFingerprintsMatch(
  frontendKey: string | null | undefined,
  serverFingerprint: string | null | undefined,
): boolean | null {
  const local = vapidPublicKeyFingerprint(frontendKey);
  if (!local || !serverFingerprint) return null;
  return local === serverFingerprint;
}

export function resolveDevicePushStatusLabel(signals: DevicePushStatusSignals): DevicePushStatusLabel {
  if (signals.isIos && !signals.isStandalone) {
    return "Add to Home Screen required on iPhone Safari";
  }
  if (signals.permission === "denied") {
    return "Blocked in iOS/Browser Settings";
  }
  if (signals.isSubscribed) return "Subscribed on this device";
  return "Not subscribed";
}

export function formatTestPushResult(result: {
  sent?: unknown;
  devices?: unknown;
  failed?: unknown;
} | null | undefined): string {
  const sent = typeof result?.sent === "number" ? result.sent : null;
  const devices = typeof result?.devices === "number" ? result.devices : sent;
  if (sent === null && devices === null) return "Test push returned an unexpected response.";
  const count = sent ?? devices ?? 0;
  return `Sent to ${count} device${count === 1 ? "" : "s"}`;
}

export function formatPushRequestError(error: unknown): string {
  const candidate = error as {
    response?: { status?: number; data?: { message?: unknown; error?: unknown } };
    message?: unknown;
  };
  const status = candidate.response?.status;
  const message = typeof candidate.response?.data?.message === "string"
    ? candidate.response.data.message
    : typeof candidate.response?.data?.error === "string"
      ? candidate.response.data.error
      : typeof candidate.message === "string"
        ? candidate.message
        : "Request failed";
  return status ? `${status}: ${message}` : message;
}

export interface OrgPushHealthUser {
  userId?: string;
  fullName?: string;
  username?: string;
  role?: string;
  subscriptionCount?: number;
  devices?: Array<{
    appSource?: string | null;
    deviceHint?: string | null;
  }>;
}

export interface OrgPushHealthSummary {
  activeStaffTotal: number;
  subscribed: number;
  unsubscribed: number;
  supraSpace: number;
  mainApp: number;
  native: number;
  vapidMatch: boolean | null;
  vapidPublicKeyFingerprint: string | null;
}

function deviceBucket(device: { appSource?: string | null; deviceHint?: string | null }): "supraspace" | "main" | "native" {
  const hint = String(device.deviceHint || "").toLowerCase();
  const source = String(device.appSource || "").toLowerCase();
  if (hint.includes("native") || source === "native" || source === "ios-native") return "native";
  if (source === "supraspace") return "supraspace";
  return "main";
}

export function summarizeOrgPushHealth(
  payload: {
    users?: OrgPushHealthUser[];
    summary?: Partial<OrgPushHealthSummary> | null;
    vapidPublicKeyFingerprint?: string | null;
    vapidMatch?: boolean | null;
  } | null | undefined,
  frontendVapidKey?: string | null,
): { summary: OrgPushHealthSummary; unsubscribedStaff: OrgPushHealthUser[] } {
  const users = Array.isArray(payload?.users) ? payload!.users! : [];
  const unsubscribedStaff = users.filter((user) => (user.subscriptionCount ?? user.devices?.length ?? 0) === 0);
  const computed: OrgPushHealthSummary = {
    activeStaffTotal: users.length,
    subscribed: users.length - unsubscribedStaff.length,
    unsubscribed: unsubscribedStaff.length,
    supraSpace: 0,
    mainApp: 0,
    native: 0,
    vapidMatch: null,
    vapidPublicKeyFingerprint: payload?.vapidPublicKeyFingerprint
      || payload?.summary?.vapidPublicKeyFingerprint
      || null,
  };
  for (const user of users) {
    for (const device of user.devices || []) {
      const bucket = deviceBucket(device);
      if (bucket === "native") computed.native += 1;
      else if (bucket === "supraspace") computed.supraSpace += 1;
      else computed.mainApp += 1;
    }
  }
  const incoming = payload?.summary || {};
  const summary: OrgPushHealthSummary = {
    activeStaffTotal: incoming.activeStaffTotal ?? computed.activeStaffTotal,
    subscribed: incoming.subscribed ?? computed.subscribed,
    unsubscribed: incoming.unsubscribed ?? computed.unsubscribed,
    supraSpace: incoming.supraSpace ?? computed.supraSpace,
    mainApp: incoming.mainApp ?? computed.mainApp,
    native: incoming.native ?? computed.native,
    vapidPublicKeyFingerprint: incoming.vapidPublicKeyFingerprint
      ?? computed.vapidPublicKeyFingerprint,
    vapidMatch: incoming.vapidMatch
      ?? payload?.vapidMatch
      ?? vapidFingerprintsMatch(frontendVapidKey, incoming.vapidPublicKeyFingerprint ?? computed.vapidPublicKeyFingerprint),
  };
  return { summary, unsubscribedStaff };
}
