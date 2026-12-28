// Pure native-iOS APNs registration and tap routing. No Capacitor, DOM, or
// network imports — the hook and the API client apply this plan.

import { dealDeskNotificationPath } from "./deal-desk/mentions";

export const MAIN_NATIVE_PUSH_REGISTER_PATH = "/api/push/native/register";
export const CRM_NATIVE_PUSH_REGISTER_PATH = "/api/crm/push/native/register";
export const NATIVE_IOS_BUNDLE_ID = "com.suprahai.app";
export const SUPRASPACE_PUSH_HOSTNAME = "space.suprah-app.com";
export const NATIVE_PUSH_TOKEN_KEY = "suprah_native_push_token";
export const NATIVE_PUSH_SYNC_KEY = "suprah_native_push_sync";
export const NATIVE_PUSH_RESYNC_EVENT = "suprah:native-push-resync";

const APP_HOSTS = ["www.suprah-app.com", "suprah-app.com", SUPRASPACE_PUSH_HOSTNAME];
const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
const APNS_TOKEN = /^[0-9a-fA-F]{32,}$/;
const LEAD_ID = /^[a-f0-9]{24}$/i;

export type NativePushPermission =
  | "prompt"
  | "prompt-with-rationale"
  | "granted"
  | "denied"
  | "unknown";

export type NativePushAppSource = "main" | "supraspace";
export type ApnsEnvironment = "production" | "sandbox";

export interface NativePushRegisterBody {
  token: string;
  platform: "ios";
  environment?: ApnsEnvironment;
  appSource?: NativePushAppSource;
  bundleId?: string;
}

export interface NativePushRequestPlan {
  method: "POST" | "DELETE";
  target: "main" | "crm";
  path: string;
  body: NativePushRegisterBody | { token: string };
  auth: "session" | "crm-bearer";
  crmToken?: string;
}

export interface NativePushSyncState {
  token: string;
  main: boolean;
  crmFingerprint: string | null;
}

export interface NativePushStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type NativePushNavigation =
  | { action: "route"; path: string }
  | { action: "assign"; href: string }
  | { action: "ignore" };

export function isNativeIosCapacitor(
  runtime: { isNativePlatform?: boolean; platform?: string } | null | undefined,
): boolean {
  return !!runtime?.isNativePlatform && runtime.platform === "ios";
}

export function normalizeNativePushPermission(value: unknown): NativePushPermission {
  if (
    value === "prompt"
    || value === "prompt-with-rationale"
    || value === "granted"
    || value === "denied"
  ) {
    return value;
  }
  return "unknown";
}

export function shouldAutoRegisterNativePush(permission: string): boolean {
  return permission === "granted";
}

export function readApnsEnvironment(value: unknown): ApnsEnvironment | undefined {
  return value === "production" || value === "sandbox" ? value : undefined;
}

export function nativePushAppSource(hostname: string | null | undefined): NativePushAppSource {
  return hostname === SUPRASPACE_PUSH_HOSTNAME ? "supraspace" : "main";
}

export function normalizeApnsToken(token: unknown): string | null {
  if (typeof token !== "string") return null;
  const trimmed = token.trim();
  return APNS_TOKEN.test(trimmed) ? trimmed : null;
}

export function normalizeCrmToken(token: string | null | undefined): string | null {
  if (typeof token !== "string") return null;
  const trimmed = token.trim();
  return trimmed ? trimmed : null;
}

export function crmTokenFingerprint(token: string | null | undefined): string | null {
  const normalized = normalizeCrmToken(token);
  if (!normalized) return null;
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${normalized.length.toString(16)}-${(hash >>> 0).toString(16)}`;
}

export function buildNativePushRegisterBody(input: {
  token: string;
  environment?: ApnsEnvironment | null;
  appSource?: NativePushAppSource | null;
  bundleId?: string | null;
}): NativePushRegisterBody {
  const body: NativePushRegisterBody = {
    token: input.token,
    platform: "ios",
  };
  if (input.environment === "production" || input.environment === "sandbox") {
    body.environment = input.environment;
  }
  if (input.appSource === "main" || input.appSource === "supraspace") {
    body.appSource = input.appSource;
  }
  if (input.bundleId) body.bundleId = input.bundleId;
  return body;
}

export function planNativePushRegistration(input: {
  token: string;
  mainSignedIn: boolean;
  crmToken: string | null;
  environment?: ApnsEnvironment | null;
  appSource: NativePushAppSource;
  bundleId: string;
  synced: NativePushSyncState | null;
}): NativePushRequestPlan[] {
  const token = normalizeApnsToken(input.token);
  if (!token) return [];
  const body = buildNativePushRegisterBody({
    token,
    environment: input.environment,
    appSource: input.appSource,
    bundleId: input.bundleId,
  });
  const crmToken = normalizeCrmToken(input.crmToken);
  const fingerprint = crmTokenFingerprint(crmToken);
  const sameToken = input.synced?.token === token;
  const requests: NativePushRequestPlan[] = [];
  if (input.mainSignedIn && !(sameToken && input.synced?.main)) {
    requests.push({
      method: "POST",
      target: "main",
      path: MAIN_NATIVE_PUSH_REGISTER_PATH,
      body,
      auth: "session",
    });
  }
  if (crmToken && !(sameToken && input.synced?.crmFingerprint === fingerprint)) {
    requests.push({
      method: "POST",
      target: "crm",
      path: CRM_NATIVE_PUSH_REGISTER_PATH,
      body,
      auth: "crm-bearer",
      crmToken,
    });
  }
  return requests;
}

export function planNativePushUnregister(input: {
  token: string | null;
  mainSignedIn: boolean;
  crmToken: string | null;
}): NativePushRequestPlan[] {
  const token = normalizeApnsToken(input.token);
  if (!token) return [];
  const requests: NativePushRequestPlan[] = [];
  if (input.mainSignedIn) {
    requests.push({
      method: "DELETE",
      target: "main",
      path: MAIN_NATIVE_PUSH_REGISTER_PATH,
      body: { token },
      auth: "session",
    });
  }
  const crmToken = normalizeCrmToken(input.crmToken);
  if (crmToken) {
    requests.push({
      method: "DELETE",
      target: "crm",
      path: CRM_NATIVE_PUSH_REGISTER_PATH,
      body: { token },
      auth: "crm-bearer",
      crmToken,
    });
  }
  return requests;
}

export function nextNativePushSyncState(input: {
  token: string;
  mainSignedIn: boolean;
  crmToken: string | null;
  previous: NativePushSyncState | null;
  succeeded: ReadonlyArray<"main" | "crm">;
}): NativePushSyncState {
  const token = normalizeApnsToken(input.token) || input.token.trim();
  const fingerprint = crmTokenFingerprint(input.crmToken);
  const same = input.previous?.token === token;
  const mainKept = same && input.previous?.main === true;
  const crmKept = same && !!fingerprint && input.previous?.crmFingerprint === fingerprint;
  return {
    token,
    main: input.mainSignedIn && (input.succeeded.includes("main") || mainKept),
    crmFingerprint: normalizeCrmToken(input.crmToken) && (input.succeeded.includes("crm") || crmKept)
      ? fingerprint
      : null,
  };
}

export function isNativePushRegistered(input: {
  token: string | null;
  mainSignedIn: boolean;
  crmToken: string | null;
  synced: NativePushSyncState | null;
}): boolean {
  const token = normalizeApnsToken(input.token);
  if (!token || !input.synced || input.synced.token !== token) return false;
  const crmToken = normalizeCrmToken(input.crmToken);
  if (!input.mainSignedIn && !crmToken) return false;
  if (input.mainSignedIn && !input.synced.main) return false;
  if (crmToken && input.synced.crmFingerprint !== crmTokenFingerprint(crmToken)) return false;
  return true;
}

export function readNativePushToken(storage: NativePushStorage): string | null {
  return normalizeApnsToken(storage.getItem(NATIVE_PUSH_TOKEN_KEY));
}

export function writeNativePushToken(storage: NativePushStorage, token: string): void {
  const normalized = normalizeApnsToken(token);
  if (!normalized) return;
  storage.setItem(NATIVE_PUSH_TOKEN_KEY, normalized);
}

export function readNativePushSync(storage: NativePushStorage): NativePushSyncState | null {
  const raw = storage.getItem(NATIVE_PUSH_SYNC_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<NativePushSyncState>;
    const token = normalizeApnsToken(parsed?.token);
    if (!token) return null;
    return {
      token,
      main: parsed.main === true,
      crmFingerprint: typeof parsed.crmFingerprint === "string" ? parsed.crmFingerprint : null,
    };
  } catch {
    return null;
  }
}

export function writeNativePushSync(storage: NativePushStorage, state: NativePushSyncState): void {
  storage.setItem(NATIVE_PUSH_SYNC_KEY, JSON.stringify(state));
}

export function clearNativePushSync(storage: NativePushStorage): void {
  storage.removeItem(NATIVE_PUSH_SYNC_KEY);
}

export function shouldOpenNativePushAction(actionId: unknown): boolean {
  return actionId !== "dismiss";
}

export function summarizeForegroundPush(
  notification: { title?: unknown; body?: unknown } | null | undefined,
): { title: string; body: string } | null {
  if (!notification || typeof notification !== "object") return null;
  const title = typeof notification.title === "string" ? notification.title : "";
  const body = typeof notification.body === "string" ? notification.body : "";
  if (!title && !body) return null;
  return { title, body };
}

function payloadFields(data: unknown): { url?: unknown; conversationId?: unknown; messageId?: unknown; dealId?: unknown } {
  if (!data || typeof data !== "object") return {};
  const record = data as Record<string, unknown>;
  const nested = record.data && typeof record.data === "object"
    ? record.data as Record<string, unknown>
    : null;
  return {
    url: record.url ?? nested?.url,
    conversationId: record.conversationId ?? nested?.conversationId,
    messageId: record.messageId ?? nested?.messageId,
    dealId: record.dealId ?? nested?.dealId,
  };
}

function safeId(value: unknown): string {
  return typeof value === "string" && SAFE_ID.test(value) ? value : "";
}

function hasUnsafeScheme(value: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:/i.test(value);
}

export function resolveNativePushNavigation(data: unknown, currentUrl: string): NativePushNavigation {
  let current: URL;
  try {
    current = new URL(currentUrl);
  } catch {
    return { action: "ignore" };
  }
  if (current.protocol !== "http:" && current.protocol !== "https:") return { action: "ignore" };

  const fields = payloadFields(data);
  const dealPath = dealDeskNotificationPath({ url: fields.url, dealId: fields.dealId });
  if (dealPath) return { action: "route", path: dealPath };
  const rawUrl = typeof fields.url === "string" ? fields.url.trim() : "";
  if (rawUrl && hasUnsafeScheme(rawUrl)) return { action: "ignore" };

  let parsed: URL | null = null;
  if (rawUrl) {
    try {
      parsed = new URL(rawUrl, current.origin);
    } catch {
      parsed = null;
    }
  }

  const leadId = parsed?.pathname === "/crm/leads" ? (parsed.searchParams.get("leadId") || "") : "";
  const isLead = LEAD_ID.test(leadId);
  const conversationId = isLead ? "" : safeId(fields.conversationId);
  const messageId = safeId(fields.messageId);

  if (conversationId) {
    const onSupraSpace = current.hostname === SUPRASPACE_PUSH_HOSTNAME;
    const params = new URLSearchParams({ conversationId });
    if (messageId) params.set("messageId", messageId);
    const path = `${onSupraSpace ? "/" : "/crm/supra-space"}?${params.toString()}`;
    return { action: "route", path };
  }

  if (!parsed || parsed.username || parsed.password) return { action: "ignore" };
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return { action: "ignore" };

  const sameOrigin = parsed.origin === current.origin;
  const knownHost = APP_HOSTS.includes(parsed.hostname);
  if (!sameOrigin && (!knownHost || parsed.protocol !== "https:")) return { action: "ignore" };
  if (sameOrigin && parsed.protocol !== current.protocol) return { action: "ignore" };

  const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
  if (!path.startsWith("/") || path.startsWith("//")) return { action: "ignore" };
  if (sameOrigin) return { action: "route", path };
  return { action: "assign", href: parsed.href };
}

export function openNativePushTarget(
  data: unknown,
  currentUrl: string,
  navigation: { push: (path: string) => void; assign: (href: string) => void },
): NativePushNavigation {
  const decision = resolveNativePushNavigation(data, currentUrl);
  if (decision.action === "route") navigation.push(decision.path);
  else if (decision.action === "assign") navigation.assign(decision.href);
  return decision;
}
