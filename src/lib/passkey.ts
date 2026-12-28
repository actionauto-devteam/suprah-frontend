import {
  browserSupportsWebAuthn,
  platformAuthenticatorIsAvailable,
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/browser";
import { apiClient } from "@/lib/api-client";
import { extractAccessToken } from "@/lib/auth-session";

export const PASSKEY_PROMPT_DISMISSED_KEY = "suprah_passkey_prompt_dismissed";

export type PasskeyRecord = {
  credentialId: string;
  deviceName?: string;
  createdAt?: string;
  lastUsedAt?: string | null;
};

export type PasskeyLoginResult = {
  user: Record<string, unknown>;
  accessToken: string;
  refreshToken?: string;
};

type ApiLike = {
  get: (url: string, config?: unknown) => Promise<{ data?: any }>;
  post: (url: string, data?: unknown, config?: unknown) => Promise<{ data?: any }>;
  delete: (url: string, config?: unknown) => Promise<{ data?: any }>;
};

type PasskeyDeps = {
  api?: ApiLike;
  startAuthentication?: typeof startAuthentication;
  startRegistration?: typeof startRegistration;
  browserSupportsWebAuthn?: typeof browserSupportsWebAuthn;
  platformAuthenticatorIsAvailable?: typeof platformAuthenticatorIsAvailable;
};

function unwrap<T>(payload: any): T {
  return (payload?.data ?? payload) as T;
}

export function isPasskeyCancellation(err: unknown): boolean {
  const name = String((err as { name?: string; code?: string } | null)?.name || "");
  const code = String((err as { code?: string } | null)?.code || "");
  const message = String((err as { message?: string } | null)?.message || "");
  return (
    name === "NotAllowedError" ||
    name === "AbortError" ||
    code === "ERROR_CEREMONY_ABORTED" ||
    /not allowed|abort|cancel/i.test(message)
  );
}

export function isPasskeyUnsupported(err: unknown): boolean {
  const status = (err as { response?: { status?: number } } | null)?.response?.status;
  return status === 404 || status === 501;
}

export function passkeysAvailable(): boolean {
  try {
    return browserSupportsWebAuthn();
  } catch {
    return false;
  }
}

export async function platformPasskeysAvailable(
  deps: PasskeyDeps = {},
): Promise<boolean> {
  const supports = deps.browserSupportsWebAuthn ?? browserSupportsWebAuthn;
  const platform = deps.platformAuthenticatorIsAvailable ?? platformAuthenticatorIsAvailable;
  try {
    if (!supports()) return false;
    return await platform();
  } catch {
    return false;
  }
}

export async function loginWithPasskey(
  email?: string,
  deps: PasskeyDeps = {},
): Promise<PasskeyLoginResult> {
  const api = deps.api ?? apiClient;
  const authenticate = deps.startAuthentication ?? startAuthentication;

  const optionsResponse = await api.post(
    "/api/auth/passkey/login/options",
    email ? { email } : {},
    { _skipAuthRefresh: true } as any,
  );
  const optionsPayload = unwrap<{
    challengeId: string;
    options: PublicKeyCredentialRequestOptionsJSON;
  }>(optionsResponse.data);

  if (!optionsPayload?.challengeId || !optionsPayload?.options) {
    throw new Error("Passkey sign-in is not available yet.");
  }

  const assertion: AuthenticationResponseJSON = await authenticate({
    optionsJSON: optionsPayload.options,
  });

  const verifyResponse = await api.post(
    "/api/auth/passkey/login/verify",
    { challengeId: optionsPayload.challengeId, response: assertion },
    { _skipAuthRefresh: true } as any,
  );
  const loginPayload = unwrap<PasskeyLoginResult & { data?: PasskeyLoginResult }>(
    verifyResponse.data,
  );
  const accessToken =
    extractAccessToken(verifyResponse.data) || loginPayload?.accessToken;
  const user = loginPayload?.user;

  if (!accessToken || !user) {
    throw new Error("Passkey sign-in did not return a session.");
  }

  return {
    user,
    accessToken,
    refreshToken: loginPayload?.refreshToken,
  };
}

export async function registerPasskey(
  deviceName?: string,
  deps: PasskeyDeps = {},
): Promise<PasskeyRecord> {
  const api = deps.api ?? apiClient;
  const register = deps.startRegistration ?? startRegistration;

  const optionsResponse = await api.post("/api/auth/passkey/register/options", {});
  const optionsPayload = unwrap<{
    challengeId: string;
    options: PublicKeyCredentialCreationOptionsJSON;
  }>(optionsResponse.data);

  if (!optionsPayload?.challengeId || !optionsPayload?.options) {
    throw new Error("Passkey enrollment is not available yet.");
  }

  const attestation: RegistrationResponseJSON = await register({
    optionsJSON: optionsPayload.options,
  });

  const verifyResponse = await api.post("/api/auth/passkey/register/verify", {
    challengeId: optionsPayload.challengeId,
    response: attestation,
    ...(deviceName ? { deviceName } : {}),
  });
  const verified = unwrap<{ passkey?: PasskeyRecord }>(verifyResponse.data);
  return verified?.passkey || { credentialId: attestation.id, deviceName };
}

export async function listPasskeys(deps: PasskeyDeps = {}): Promise<PasskeyRecord[]> {
  const api = deps.api ?? apiClient;
  const response = await api.get("/api/auth/passkey");
  const payload = unwrap<{ passkeys?: PasskeyRecord[] } | PasskeyRecord[]>(response.data);
  if (Array.isArray(payload)) return payload;
  return Array.isArray(payload?.passkeys) ? payload.passkeys : [];
}

export async function deletePasskey(
  credentialId: string,
  deps: PasskeyDeps = {},
): Promise<void> {
  const api = deps.api ?? apiClient;
  await api.delete(`/api/auth/passkey/${encodeURIComponent(credentialId)}`);
}

export function defaultPasskeyDeviceName(): string {
  if (typeof navigator === "undefined") return "This device";
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return "iPhone";
  if (/iPad/i.test(ua)) return "iPad";
  if (/Android/i.test(ua)) return "Android device";
  if (/Mac/i.test(ua)) return "Mac";
  if (/Windows/i.test(ua)) return "Windows PC";
  return "This device";
}
