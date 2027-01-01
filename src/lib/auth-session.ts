/**
 * Shared session helpers for persistent login.
 *
 * Access tokens live 15 minutes and refresh tokens rotate. These helpers keep
 * refresh single-flight, decide when a failure is a real sign-out, and stop
 * CRM bearer tokens from being treated as a dead main-app session.
 */

export const ACCESS_TOKEN_STORAGE_KEY = "suprah_access_token";
export const REFRESH_TOKEN_STORAGE_KEY = "suprah_refresh_token";
export const AUTH_SYNC_STORAGE_KEY = "suprah_auth_sync";
export const SESSION_GENERATION_STORAGE_KEY = "suprah_session_generation";
export const REFRESH_LOCK_STORAGE_KEY = "suprah_refresh_lock";
export const REFRESH_LOCK_NAME = "suprah-main-refresh";
export const REFRESH_LOCK_TTL_MS = 15_000;
export const REFRESH_LOCK_WAIT_MS = 12_000;
export const REFRESH_UNAUTHORIZED_RETRY_WAIT_MS = 250;

const ACCESS_TOKEN_EXPIRY_BUFFER_MS = 30_000;

type JwtPayload = {
  exp?: number;
  type?: string;
  [key: string]: unknown;
};

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

export function decodeJwtPayload(token: string | null | undefined): JwtPayload | null {
  if (!token || typeof token !== "string") return null;
  const payload = token.split(".")[1];
  if (!payload) return null;
  try {
    const padded = payload.replace(/-/g, "+").replace(/_/g, "/").padEnd(
      Math.ceil(payload.length / 4) * 4,
      "=",
    );
    const decode =
      typeof atob === "function"
        ? atob(padded)
        : Buffer.from(padded, "base64").toString("utf8");
    const parsed = JSON.parse(decode) as JwtPayload;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function isJwtExpired(
  token: string | null | undefined,
  bufferMs = ACCESS_TOKEN_EXPIRY_BUFFER_MS,
): boolean {
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== "number") return true;
  return Date.now() >= payload.exp * 1000 - bufferMs;
}

export function isCrmAccessToken(token: string | null | undefined): boolean {
  return decodeJwtPayload(token)?.type === "crm";
}

export function readBearerToken(header: unknown): string | null {
  if (typeof header !== "string") return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  if (!token || token === "null" || token === "undefined") return null;
  return token;
}

export function isDefinitiveAuthRejection(err: unknown): boolean {
  const status = (err as { response?: { status?: number } } | null)?.response?.status;
  if (status === 401 || status === 403) return true;

  const message = String(
    (err as { response?: { data?: { message?: string } }; message?: string } | null)
      ?.response?.data?.message ||
      (err as { message?: string } | null)?.message ||
      "",
  );
  return /(refresh token missing|no refresh token|missing refresh token)/i.test(message);
}

export function shouldClearSessionOnRefreshError(err: unknown): boolean {
  return isDefinitiveAuthRejection(err);
}

export function isPublicAuthEndpoint(requestUrl: string): boolean {
  return /\/api\/auth\/(login|register|register-dealership|verify-email|resend-otp|forgot-password|reset-password|passkey\/login)/.test(
    requestUrl,
  );
}

export function shouldSkipMainAuthRefresh(options: {
  skipAuthRefresh?: boolean;
  requestUrl: string;
  authorizationHeader?: unknown;
}): boolean {
  if (options.skipAuthRefresh) return true;
  if (options.requestUrl.includes("/api/auth/refresh-tokens")) return true;
  if (isPublicAuthEndpoint(options.requestUrl)) return true;
  const bearer = readBearerToken(options.authorizationHeader);
  return isCrmAccessToken(bearer);
}

/**
 * A 401 after a successful refresh is an endpoint/permission problem, not a
 * dead login. Only a 401/403 from the refresh call itself ends the session.
 */
export function shouldForceLogoutAfterUnauthorizedRetry(options: {
  refreshRejected: boolean;
}): boolean {
  return options.refreshRejected;
}

export function createSingleFlight<T>() {
  let inflight: Promise<T> | null = null;

  return {
    run(factory: () => Promise<T>): Promise<T> {
      if (inflight) return inflight;
      inflight = factory().finally(() => {
        inflight = null;
      });
      return inflight;
    },
    isRunning(): boolean {
      return inflight != null;
    },
  };
}

type RefreshLockRecord = { id: string; expiresAt: number };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readRefreshLock(storage: Storage): RefreshLockRecord | null {
  try {
    const raw = storage.getItem(REFRESH_LOCK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RefreshLockRecord;
    if (!parsed?.id || typeof parsed.expiresAt !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

async function withLocalStorageRefreshLock<T>(
  factory: () => Promise<T>,
  storage: Storage,
  now: () => number,
): Promise<T> {
  const owner = `${now()}-${Math.random().toString(16).slice(2)}`;
  const deadline = now() + REFRESH_LOCK_WAIT_MS;

  while (now() < deadline) {
    const current = readRefreshLock(storage);
    if (!current || current.expiresAt <= now()) {
      try {
        storage.setItem(
          REFRESH_LOCK_STORAGE_KEY,
          JSON.stringify({ id: owner, expiresAt: now() + REFRESH_LOCK_TTL_MS }),
        );
      } catch {
        return factory();
      }
      const won = readRefreshLock(storage);
      if (won?.id === owner) {
        try {
          return await factory();
        } finally {
          const held = readRefreshLock(storage);
          if (held?.id === owner) {
            try {
              storage.removeItem(REFRESH_LOCK_STORAGE_KEY);
            } catch {
              // Ignore unlock failures; the TTL will expire the lock.
            }
          }
        }
      }
    }
    await sleep(40);
  }

  return factory();
}

/**
 * Serialize main-session refresh across tabs on the same origin.
 * navigator.locks is preferred; localStorage is the fallback.
 */
export async function withCrossTabRefreshLock<T>(
  factory: () => Promise<T>,
  options: {
    locks?: { request: (name: string, callback: () => Promise<T>) => Promise<T> } | null;
    storage?: Storage | null;
    now?: () => number;
  } = {},
): Promise<T> {
  const locks =
    options.locks === undefined
      ? (typeof navigator !== "undefined" ? navigator.locks : null)
      : options.locks;
  if (locks?.request) {
    return locks.request(REFRESH_LOCK_NAME, factory);
  }

  const storage =
    options.storage === undefined
      ? (canUseStorage() ? localStorage : null)
      : options.storage;
  if (!storage) return factory();
  return withLocalStorageRefreshLock(factory, storage, options.now || Date.now);
}

export function freshSiblingAccessToken(
  previousToken: string | null | undefined,
  latestToken: string | null | undefined,
): string | null {
  if (!latestToken || isCrmAccessToken(latestToken) || isJwtExpired(latestToken, 30_000)) {
    return null;
  }
  // The caller already decided this tab needs a refresh. Reuse storage only
  // when another tab wrote a different, still-fresh access token.
  if (previousToken && latestToken === previousToken) return null;
  return latestToken;
}

export function refreshRequestBody(
  refreshToken: string | null | undefined,
): { refreshToken: string } | Record<string, never> {
  return refreshToken ? { refreshToken } : {};
}

/**
 * After a 401, retry with a newer stored refresh token when one appeared.
 * Otherwise send an empty body so the shared cookie can renew the session
 * without a stale localStorage token poisoning the request.
 */
export function refreshBodyForUnauthorizedRetry(
  sentRefreshToken: string | null | undefined,
  latestRefreshToken: string | null | undefined,
): { refreshToken: string } | Record<string, never> {
  if (latestRefreshToken && latestRefreshToken !== sentRefreshToken) {
    return refreshRequestBody(latestRefreshToken);
  }
  return {};
}

function refreshErrorStatus(error: unknown): number | undefined {
  return (error as { response?: { status?: number } } | null)?.response?.status;
}

/**
 * POST /refresh-tokens once, and on 401/403 retry at most once.
 * The retry is cookie-only unless storage now holds a different refresh token.
 */
export async function refreshWithUnauthorizedRetry<T>(options: {
  readRefreshToken: () => string | null;
  post: (body: { refreshToken?: string } | Record<string, never>) => Promise<T>;
  recoverSibling?: () => Promise<T | null> | T | null;
  waitMs?: number;
  sleep?: (ms: number) => Promise<void>;
}): Promise<T> {
  const sentRefreshToken = options.readRefreshToken();
  try {
    return await options.post(refreshRequestBody(sentRefreshToken));
  } catch (error) {
    const status = refreshErrorStatus(error);
    if (status !== 401 && status !== 403) throw error;

    const waitMs = options.waitMs ?? REFRESH_UNAUTHORIZED_RETRY_WAIT_MS;
    const sleep =
      options.sleep ||
      ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    await sleep(waitMs);

    const sibling = options.recoverSibling ? await options.recoverSibling() : null;
    if (sibling) return sibling;

    const latestRefreshToken = options.readRefreshToken();
    return await options.post(
      refreshBodyForUnauthorizedRetry(sentRefreshToken, latestRefreshToken),
    );
  }
}

export type SessionSnapshot = {
  accessToken: string | null;
  refreshToken: string | null;
  generation: number;
  updatedAt: number;
};

export function readSessionGeneration(): number {
  if (!canUseStorage()) return 0;
  try {
    const raw = localStorage.getItem(SESSION_GENERATION_STORAGE_KEY);
    const parsed = raw == null ? 0 : Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function bumpSessionGeneration(): number {
  const next = readSessionGeneration() + 1;
  if (!canUseStorage()) return next;
  try {
    localStorage.setItem(SESSION_GENERATION_STORAGE_KEY, String(next));
    localStorage.setItem(AUTH_SYNC_STORAGE_KEY, String(Date.now()));
  } catch {
    // Private mode / quota must never break sign-in.
  }
  return next;
}

export function readSessionUpdatedAt(): number {
  if (!canUseStorage()) return 0;
  try {
    const raw = localStorage.getItem(AUTH_SYNC_STORAGE_KEY);
    const parsed = raw == null ? 0 : Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function captureSessionSnapshot(
  usedAccessToken?: string | null,
): SessionSnapshot {
  const persistedAccess = readPersistedAccessToken();
  const memoryAccess =
    usedAccessToken !== undefined ? usedAccessToken : readWindowAccessToken();
  return {
    accessToken: memoryAccess || persistedAccess,
    refreshToken: readPersistedRefreshToken(),
    generation: readSessionGeneration(),
    updatedAt: readSessionUpdatedAt(),
  };
}

/**
 * True when shared storage now holds a login this tab did not start with:
 * a different access/refresh token, or a newer generation/timestamp.
 */
export function sharedStorageHasNewerSession(snapshot: SessionSnapshot): boolean {
  const latestAccess = readPersistedAccessToken();
  const latestRefresh = readPersistedRefreshToken();
  if (readSessionGeneration() > snapshot.generation) return true;
  if (readSessionUpdatedAt() > snapshot.updatedAt) return true;
  if (latestAccess && latestAccess !== snapshot.accessToken) return true;
  if (latestRefresh && latestRefresh !== snapshot.refreshToken) return true;
  return false;
}

export function newerSharedAccessToken(
  snapshot: SessionSnapshot,
): string | null {
  if (!sharedStorageHasNewerSession(snapshot)) return null;
  const latest = readPersistedAccessToken();
  if (!latest || isCrmAccessToken(latest)) return null;
  return latest;
}

export function isSessionGenerationCurrent(startedGeneration: number): boolean {
  return readSessionGeneration() === startedGeneration;
}

/**
 * Persist a refresh result only when this refresh started under the generation
 * that is still current. A login or logout that landed while the refresh was
 * in flight must keep its tokens.
 */
export function persistRefreshResultIfCurrent(options: {
  startedGeneration: number;
  accessToken: string | null;
  refreshToken: string | null;
}): {
  stale: boolean;
  accessToken: string | null;
  refreshToken: string | null;
} {
  if (!isSessionGenerationCurrent(options.startedGeneration)) {
    return {
      stale: true,
      accessToken: readPersistedAccessToken(),
      refreshToken: readPersistedRefreshToken(),
    };
  }
  if (options.refreshToken) persistRefreshToken(options.refreshToken);
  return {
    stale: false,
    accessToken: options.accessToken,
    refreshToken: options.refreshToken || readPersistedRefreshToken(),
  };
}

export function persistAuthenticatedSession(
  accessToken: string,
  refreshToken?: string | null,
): void {
  bumpSessionGeneration();
  if (refreshToken) persistRefreshToken(refreshToken);
  writeWindowAccessToken(accessToken);
}

export function persistAccessToken(token: string | null): void {
  if (!canUseStorage()) return;
  try {
    const next = token || null;
    const stored = localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY) || null;
    // Rewriting the same token would bump `suprah_auth_sync` and wake every
    // other tab, which is what started the cross-tab write loop.
    if (next === stored) return;
    if (next) localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, next);
    else localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    localStorage.setItem(AUTH_SYNC_STORAGE_KEY, String(Date.now()));
  } catch {
    // Private mode / quota must never break sign-in.
  }
}

export function readPersistedAccessToken(): string | null {
  if (!canUseStorage()) return null;
  try {
    return localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function persistRefreshToken(token: string | null): void {
  if (!canUseStorage()) return;
  try {
    if (token) localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export function readPersistedRefreshToken(): string | null {
  if (!canUseStorage()) return null;
  try {
    return localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function clearPersistedSession(): void {
  bumpSessionGeneration();
  persistAccessToken(null);
  persistRefreshToken(null);
}

export function extractAccessToken(payload: unknown): string | null {
  const data = payload as {
    data?: { accessToken?: string };
    accessToken?: string;
  } | null;
  return data?.data?.accessToken || data?.accessToken || null;
}

export function extractRefreshToken(payload: unknown): string | null {
  const data = payload as {
    data?: { refreshToken?: string };
    refreshToken?: string;
  } | null;
  return data?.data?.refreshToken || data?.refreshToken || null;
}

export function signInRedirectUrl(path: string, search = ""): string {
  const target = `${path || "/"}${search || ""}`;
  if (!path || path.startsWith("/sign-in") || path.startsWith("/sign-up")) {
    return "/sign-in";
  }
  return `/sign-in?redirect_url=${encodeURIComponent(target)}`;
}

export function readWindowAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  const memory = (window as unknown as { __AUTH_TOKEN__?: string | null }).__AUTH_TOKEN__;
  if (memory) return memory;
  return readPersistedAccessToken();
}

export function writeWindowAccessToken(token: string | null): void {
  if (typeof window !== "undefined") {
    (window as unknown as { __AUTH_TOKEN__?: string | null }).__AUTH_TOKEN__ = token;
  }
  persistAccessToken(token);
}

/**
 * Adopt a token another tab already persisted. Updates this tab's memory
 * only — writing localStorage again would rebroadcast `suprah_auth_sync`.
 */
export function adoptRemoteAccessToken(token: string | null): void {
  if (typeof window === "undefined") return;
  (window as unknown as { __AUTH_TOKEN__?: string | null }).__AUTH_TOKEN__ = token;
}

const AUTH_INDEXED_DB_NAME = "action-auto-auth";
const AUTH_INDEXED_DB_STORE = "tokens";

function closeAuthDb(db: IDBDatabase | null | undefined): void {
  try {
    db?.close();
  } catch {
    // Closing must never break sign-in.
  }
}

/** Mirror the access token for the service worker, then close the connection. */
export function syncAccessTokenToIndexedDB(token: string | null): void {
  if (typeof indexedDB === "undefined") return;
  try {
    const request = indexedDB.open(AUTH_INDEXED_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(AUTH_INDEXED_DB_STORE)) {
        db.createObjectStore(AUTH_INDEXED_DB_STORE);
      }
    };
    request.onerror = () => {
      try {
        closeAuthDb(request.result);
      } catch {
        // A failed open has no connection to close.
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      try {
        if (!db.objectStoreNames.contains(AUTH_INDEXED_DB_STORE)) {
          closeAuthDb(db);
          return;
        }
        const tx = db.transaction(AUTH_INDEXED_DB_STORE, "readwrite");
        const store = tx.objectStore(AUTH_INDEXED_DB_STORE);
        if (token) store.put(token, "accessToken");
        else store.delete("accessToken");
        tx.oncomplete = () => closeAuthDb(db);
        tx.onerror = () => closeAuthDb(db);
        tx.onabort = () => closeAuthDb(db);
      } catch {
        closeAuthDb(db);
      }
    };
  } catch (e) {
    console.warn("[Auth] IndexedDB sync failed", e);
  }
}
