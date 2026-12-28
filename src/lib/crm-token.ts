/**
 * Shared CRM session token (`crm_token`).
 *
 * Backend CRM renewal rotates the stored session hash, so the previous JWT
 * stops working immediately. Every holder — React state, Deal Desk fetch,
 * sockets, other tabs — has to adopt the renewed token together. Renewal
 * itself only runs when the current token is near expiry.
 */

import {
  decodeJwtPayload,
  isCrmAccessToken,
  readWindowAccessToken,
  signInRedirectUrl,
} from "@/lib/auth-session";

export const CRM_TOKEN_STORAGE_KEY = "crm_token";
export const CRM_TOKEN_SYNC_KEY = "crm_token_sync";
export const CRM_TOKEN_CHANGED_EVENT = "crm-token:changed";
export const CRM_TOKEN_CHANNEL = "suprah-crm-token";
export const CRM_TOKEN_REFRESH_INTERVAL_MS = 10 * 60 * 60 * 1000;
export const CRM_TOKEN_NEAR_EXPIRY_MS = 2 * 60 * 60 * 1000;

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

type CrmTokenListener = (token: string | null) => void;

const listeners = new Set<CrmTokenListener>();

let memoryToken: string | null | undefined;
let refreshInflight: Promise<string | null> | null = null;
let recoverInflight: Promise<string | null> | null = null;
let redirectingToSignIn = false;
let channel: BroadcastChannel | null = null;
let watchingStorage = false;

function canUseDom(): boolean {
  return typeof window !== "undefined";
}

function apiBase(): string {
  return API_URL.replace(/\/+$/, "");
}

function notify(token: string | null) {
  listeners.forEach((listener) => {
    try {
      listener(token);
    } catch {
      // A subscriber must never break token adoption.
    }
  });
  if (!canUseDom()) return;
  try {
    window.dispatchEvent(
      new CustomEvent(CRM_TOKEN_CHANGED_EVENT, { detail: { token } }),
    );
  } catch {
    // Ignore.
  }
}

function syncCrmTokenToIndexedDB(token: string | null) {
  if (!canUseDom() || !("indexedDB" in window)) return;
  try {
    const request = indexedDB.open("action-auto-auth", 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("tokens")) {
        db.createObjectStore("tokens");
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("tokens")) return;
      const tx = db.transaction("tokens", "readwrite");
      const store = tx.objectStore("tokens");
      if (token) store.put(token, "crmAccessToken");
      else store.delete("crmAccessToken");
    };
  } catch {
    // Service-worker mirroring must never break the page session.
  }
}

function broadcast(token: string | null) {
  try {
    getChannel()?.postMessage({ type: "crm-token", token });
  } catch {
    // BroadcastChannel failures must never break the auth flow.
  }
}

function getChannel(): BroadcastChannel | null {
  if (!canUseDom() || !("BroadcastChannel" in window)) return null;
  if (!channel) {
    channel = new BroadcastChannel(CRM_TOKEN_CHANNEL);
    channel.addEventListener("message", (event: MessageEvent) => {
      if (event.data?.type !== "crm-token") return;
      const token =
        typeof event.data.token === "string" && event.data.token
          ? event.data.token
          : null;
      adoptCrmToken(token, { persist: true, broadcast: false });
    });
    try {
      (channel as BroadcastChannel & { unref?: () => void }).unref?.();
    } catch {
      // Browsers do not need unref; Node tests should still be able to exit.
    }
  }
  return channel;
}

function watchStorage() {
  if (!canUseDom() || watchingStorage) return;
  watchingStorage = true;
  getChannel();
  window.addEventListener("storage", (event) => {
    if (event.key !== CRM_TOKEN_STORAGE_KEY && event.key !== CRM_TOKEN_SYNC_KEY) {
      return;
    }
    const stored = readLocalStorageCrmToken();
    adoptCrmToken(stored, { persist: false, broadcast: false });
  });
}

function readLocalStorageCrmToken(): string | null {
  if (!canUseDom()) return null;
  try {
    const raw = window.localStorage.getItem(CRM_TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const token = raw.startsWith('"') ? JSON.parse(raw) : raw;
    return typeof token === "string" && token.trim() ? token.trim() : null;
  } catch {
    return null;
  }
}

export function readStoredCrmToken(): string | null {
  if (memoryToken !== undefined) return memoryToken;
  memoryToken = readLocalStorageCrmToken();
  return memoryToken;
}

export function isUsableCrmToken(
  token: string | null | undefined,
  bufferMs = 60_000,
): boolean {
  if (!token || !isCrmAccessToken(token)) return false;
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== "number") return false;
  return payload.exp * 1000 > Date.now() + bufferMs;
}

export function isCrmTokenNearExpiry(
  token: string | null | undefined,
  bufferMs = CRM_TOKEN_NEAR_EXPIRY_MS,
): boolean {
  if (!token || !isCrmAccessToken(token)) return true;
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== "number") return true;
  return payload.exp * 1000 <= Date.now() + bufferMs;
}

export function adoptCrmToken(
  token: string | null,
  options: { persist?: boolean; broadcast?: boolean } = {},
): string | null {
  const persist = options.persist !== false;
  const shouldBroadcast = options.broadcast !== false;
  const next = token && token.trim() ? token.trim() : null;
  const current = memoryToken !== undefined ? memoryToken : readLocalStorageCrmToken();
  memoryToken = next;

  if (persist && canUseDom()) {
    try {
      if (next) window.localStorage.setItem(CRM_TOKEN_STORAGE_KEY, next);
      else window.localStorage.removeItem(CRM_TOKEN_STORAGE_KEY);
      window.localStorage.setItem(CRM_TOKEN_SYNC_KEY, String(Date.now()));
    } catch {
      // Private mode / quota must never break sign-in.
    }
  }

  syncCrmTokenToIndexedDB(next);

  if (current !== next) {
    notify(next);
    if (shouldBroadcast) broadcast(next);
  }

  return next;
}

export function writeCrmToken(token: string | null): string | null {
  watchStorage();
  return adoptCrmToken(token, { persist: true, broadcast: true });
}

export function clearCrmToken(): void {
  writeCrmToken(null);
}

export function subscribeCrmToken(listener: CrmTokenListener): () => void {
  watchStorage();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function postJson(
  path: string,
  token: string,
): Promise<{ ok: boolean; status: number; token: string | null }> {
  const response = await fetch(`${apiBase()}${path}`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: "{}",
  });
  let payload: { data?: { token?: string }; token?: string } | null = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  return {
    ok: response.ok,
    status: response.status,
    token: payload?.data?.token || payload?.token || null,
  };
}

async function getJson(
  path: string,
  token: string,
): Promise<{ ok: boolean; status: number; token: string | null }> {
  const response = await fetch(`${apiBase()}${path}`, {
    method: "GET",
    credentials: "include",
    headers: { Authorization: `Bearer ${token}` },
  });
  let payload: { data?: { token?: string }; token?: string } | null = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  return {
    ok: response.ok,
    status: response.status,
    token: payload?.data?.token || payload?.token || null,
  };
}

export async function refreshCrmTokenIfNeeded(options?: {
  force?: boolean;
}): Promise<string | null> {
  watchStorage();
  const current = readStoredCrmToken();
  if (!current) return null;
  if (!isCrmAccessToken(current)) return current;
  if (!options?.force && !isCrmTokenNearExpiry(current)) return current;
  if (!isUsableCrmToken(current, 0)) return current;

  if (refreshInflight) return refreshInflight;
  refreshInflight = (async () => {
    try {
      const latest = readStoredCrmToken() || current;
      if (!options?.force && !isCrmTokenNearExpiry(latest)) return latest;
      const result = await postJson("/api/crm/token-refresh", latest);
      if (result.ok && result.token) {
        return writeCrmToken(result.token);
      }
      return readStoredCrmToken();
    } catch {
      return readStoredCrmToken();
    } finally {
      refreshInflight = null;
    }
  })();
  return refreshInflight;
}

export async function recoverCrmToken(
  failedToken?: string | null,
): Promise<string | null> {
  watchStorage();
  const stored = readStoredCrmToken();
  if (
    stored &&
    stored !== failedToken &&
    isUsableCrmToken(stored)
  ) {
    adoptCrmToken(stored, { persist: false, broadcast: false });
    return stored;
  }

  if (recoverInflight) return recoverInflight;
  recoverInflight = (async () => {
    const mainToken = readWindowAccessToken();
    if (!mainToken) return null;
    try {
      const session = await postJson("/api/supraspace/session-token", mainToken);
      if (session.ok && session.token) return writeCrmToken(session.token);
    } catch {
      // Fall through to the older SSO exchange.
    }
    try {
      const sso = await getJson("/api/auth/crm-sso", mainToken);
      if (sso.ok && sso.token) return writeCrmToken(sso.token);
    } catch {
      // Recovery failed; callers decide whether to retry UI or sign in.
    }
    return null;
  })().finally(() => {
    recoverInflight = null;
  });
  return recoverInflight;
}

export function redirectToSignInIfNeeded(): boolean {
  if (!canUseDom() || redirectingToSignIn) return false;
  if (readWindowAccessToken()) return false;
  redirectingToSignIn = true;
  const path = window.location.pathname || "/";
  const search = window.location.search || "";
  window.location.assign(signInRedirectUrl(path, search));
  return true;
}

export function startCrmTokenRefreshLoop(): () => void {
  watchStorage();
  void refreshCrmTokenIfNeeded();
  const id = window.setInterval(() => {
    void refreshCrmTokenIfNeeded();
  }, CRM_TOKEN_REFRESH_INTERVAL_MS);
  return () => window.clearInterval(id);
}

export function isCrmAuthEndpoint(requestUrl: string): boolean {
  return (
    requestUrl.includes("/api/crm/token-refresh") ||
    requestUrl.includes("/api/supraspace/session-token") ||
    requestUrl.includes("/api/auth/crm-sso")
  );
}

export function resetCrmTokenStateForTests() {
  memoryToken = undefined;
  refreshInflight = null;
  recoverInflight = null;
  redirectingToSignIn = false;
  listeners.clear();
  try {
    channel?.close();
  } catch {
    // Ignore.
  }
  channel = null;
}
