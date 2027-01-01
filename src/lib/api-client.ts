import axios, { AxiosInstance, AxiosResponse, AxiosRequestConfig } from "axios";
import {
  AUTH_SYNC_STORAGE_KEY,
  captureSessionSnapshot,
  createSingleFlight,
  extractAccessToken,
  extractRefreshToken,
  freshSiblingAccessToken,
  isCrmAccessToken,
  isJwtExpired,
  newerSharedAccessToken,
  persistRefreshResultIfCurrent,
  readBearerToken,
  readPersistedAccessToken,
  readPersistedRefreshToken,
  readSessionGeneration,
  readWindowAccessToken,
  refreshWithUnauthorizedRetry,
  shouldClearSessionOnRefreshError,
  shouldSkipMainAuthRefresh,
  withCrossTabRefreshLock,
  writeWindowAccessToken,
} from "@/lib/auth-session";
import {
  isCrmAuthEndpoint,
  recoverCrmToken,
  redirectToSignInIfNeeded,
  readStoredCrmToken,
} from "@/lib/crm-token";
import { isNativeApp } from "@/lib/native-app";
import { isBackgroundAiRequest, isGatedAiRequestUrl } from "@/lib/app-safety";
import { ensureMobileAiConsent, handleAiConsentRequired } from "@/lib/app-safety-runtime";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const refreshFlight = createSingleFlight<AxiosResponse>();

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: any) => void;
}> = [];

function processQueue(error: any, token: string | null = null) {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(token!);
    }
  });
  failedQueue = [];
}

function currentAccessToken(): string | null {
  return readWindowAccessToken();
}

function adoptAccessToken(token: string | null) {
  writeWindowAccessToken(token);
}

// ── Cross-tab auth coordination ───────────────────────────────────────────
// The access token lives only in window.__AUTH_TOKEN__ (in-memory), so each
// tab used to refresh independently. With refresh-token rotation on the
// backend, tabs racing each other's refreshes could invalidate one another.
// The backend now has a reuse grace window that makes the race harmless,
// and this channel reduces the race happening at all: whichever tab
// refreshes first broadcasts the new token so the others adopt it instead
// of firing their own refresh.
const authChannel: BroadcastChannel | null =
  typeof window !== "undefined" && "BroadcastChannel" in window
    ? new BroadcastChannel("suprah-auth")
    : null;

authChannel?.addEventListener("message", (event: MessageEvent) => {
  if (event.data?.type === "token" && typeof window !== "undefined") {
    adoptAccessToken(event.data.token);
  }
  if (event.data?.type === "logout" && typeof window !== "undefined") {
    adoptAccessToken(null);
  }
});

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === AUTH_SYNC_STORAGE_KEY || event.key === "suprah_access_token") {
      const latest = readPersistedAccessToken();
      (window as any).__AUTH_TOKEN__ = latest;
    }
  });
}

function broadcastToken(token: string) {
  try {
    authChannel?.postMessage({ type: "token", token });
  } catch {
    // BroadcastChannel failures must never break the auth flow.
  }
}

function broadcastLogout() {
  try {
    authChannel?.postMessage({ type: "logout" });
  } catch {
    // Ignore.
  }
}

let lastDegradedDispatch = 0;
let lastNetworkWarning = 0;

const NETWORK_WARNING_THROTTLE_MS = 15_000;

function warnNetworkUnavailable(attemptedUrl: string) {
  const now = Date.now();
  if (now - lastNetworkWarning < NETWORK_WARNING_THROTTLE_MS) return;

  lastNetworkWarning = now;
  console.warn(
    `[apiClient] Backend temporarily unreachable: ${attemptedUrl || API_URL}`
  );
}

function notifyServiceDegraded(message?: string) {
  if (typeof window === "undefined") return;
  const now = Date.now();
  if (now - lastDegradedDispatch < 15_000) return;
  lastDegradedDispatch = now;
  window.dispatchEvent(
    new CustomEvent("system:degraded", { detail: { message } })
  );
}

let lastAccessNoticeKey = "";
let lastAccessNoticeAt = 0;

const ACCESS_NOTICE_THROTTLE_MS = 3_000;

function getSecurityArea(requestUrl: string): string | null {
  const path = requestUrl.split("?")[0];

  if (
    path.startsWith("/api/loads") ||
    path.startsWith("/api/quotes")
  ) {
    return "Transportation";
  }

  if (path.startsWith("/api/driver-profile")) {
    return "Driver Portal";
  }

  if (path.startsWith("/api/driver-tracking")) {
    if (
      /^\/api\/driver-tracking\/(dashboard-stats|my-loads|my-requests|available-loads)(?:\/|$)/.test(
        path
      ) ||
      /^\/api\/driver-tracking\/loads(?:\/|$)/.test(path)
    ) {
      return "Driver Portal";
    }

    return "Driver Tracker";
  }

  return null;
}

function isProtectedDetailRead(requestUrl: string): boolean {
  const path = requestUrl.split("?")[0].replace(/\/+$/, "");

  return (
    /^\/api\/loads\/[^/]+$/.test(path) ||
    /^\/api\/quotes\/[^/]+$/.test(path) ||
    /^\/api\/driver-tracking\/loads\/[^/]+$/.test(path)
  );
}

function accessNoticeMessage(
  status: number,
  requestUrl: string,
  responseData: any
): { title: string; message: string } | null {
  const area = getSecurityArea(requestUrl);
  if (!area) return null;

  const backendMessage = String(
    responseData?.message ??
      responseData?.error?.message ??
      ""
  ).trim();

  if (status === 403) {
    const safeBackendMessage =
      backendMessage &&
      !/^forbidden$/i.test(backendMessage) &&
      !/stack|mongo|mongoose|objectid|database|token/i.test(backendMessage)
        ? backendMessage
        : "";

    return {
      title: "Access restricted",
      message:
        safeBackendMessage ||
        `Your account does not have permission to access this ${area} feature.`,
    };
  }

  if (status === 404 && isProtectedDetailRead(requestUrl)) {
    return {
      title: "Item unavailable",
      message:
        backendMessage &&
        /access|unavailable|not found/i.test(backendMessage)
          ? backendMessage
          : "This item is unavailable or your account does not have access to it.",
    };
  }

  return null;
}

function notifyAccessRestriction(
  status: number | undefined,
  requestUrl: string,
  requestMethod: string | undefined,
  responseData: any
) {
  if (
    typeof window === "undefined" ||
    (status !== 403 && status !== 404) ||
    String(requestMethod || "get").toLowerCase() !== "get"
  ) {
    return;
  }

  const notice = accessNoticeMessage(status, requestUrl, responseData);
  if (!notice) return;

  const key = `${status}:${requestUrl.split("?")[0]}:${notice.message}`;
  const now = Date.now();

  // Background refreshes can hit the same protected endpoint more than once.
  // Show one useful notification instead of spamming the user.
  if (
    key === lastAccessNoticeKey &&
    now - lastAccessNoticeAt < ACCESS_NOTICE_THROTTLE_MS
  ) {
    return;
  }

  lastAccessNoticeKey = key;
  lastAccessNoticeAt = now;

  void import("sonner")
    .then(({ toast }) => {
      toast.error(notice.title, {
        description: notice.message,
        id: `security-access:${key}`,
        duration: 5_000,
      });
    })
    .catch(() => {
      // Notification failure must never alter the original API rejection.
    });
}

function isExpectedSupraSpaceAvailabilityError(
  status: number | undefined,
  requestUrl: string
): boolean {
  if (status !== 404 && status !== 409) return false;

  return (
    requestUrl.includes("/api/supraspace/conversations/direct") ||
    requestUrl.includes("/api/supraspace/session-token") ||
    requestUrl.includes("/api/auth/crm-sso")
  );
}

function isExpectedMailTransientResponse(
  status: number | undefined,
  requestUrl: string
): boolean {
  // 304 used to be generated by Express conditional GET handling for dynamic
  // /api/mail JSON responses. Stage 1.4.1 prevents it server-side, but keep
  // this warning-only fallback so an older backend cannot open the Next.js
  // development overlay while rolling deployments are crossing versions.
  // 504 is the new deliberate Gmail-provider hard deadline: callers already
  // catch it and preserve/reconcile their current UI state.
  return (
    requestUrl.includes("/api/mail/") &&
    (status === 304 || status === 504)
  );
}

function isExpectedMailClientTimeout(
  error: any,
  requestUrl: string
): boolean {
  if (!requestUrl.includes("/api/mail/")) return false;
  const code = String(error?.code || "").toUpperCase();
  const message = String(error?.message || "").toLowerCase();
  return (
    code === "ECONNABORTED" ||
    code === "ETIMEDOUT" ||
    message.includes("timeout") ||
    message.includes("timed out")
  );
}

function isClientTimeoutError(error: any): boolean {
  const code = String(error?.code || "").toUpperCase();
  const message = String(error?.message || "").toLowerCase();
  return (
    code === "ECONNABORTED" ||
    code === "ETIMEDOUT" ||
    message.includes("timeout") ||
    message.includes("timed out")
  );
}

function isExpectedDriverLoadCompatibilityError(
  status: number | undefined,
  responseData: any
): boolean {
  if (status !== 409) return false;

  const errors = responseData?.errors;
  return (
    Array.isArray(errors) &&
    errors.some(
      (item: any) =>
        item?.type === "driver_load_compatibility" &&
        item?.compatibility != null
    )
  );
}

function isExpectedAppointmentSchedulingConflict(
  status: number | undefined,
  requestUrl: string,
  responseData: any
): boolean {
  if (status !== 409) return false;

  // Scope this exception to the appointment-create endpoint only. This keeps
  // unrelated 409 responses (including appointment update/delete problems) on
  // the existing console.error path so unexpected regressions stay visible.
  const requestPath = requestUrl.split("?")[0].replace(/\/+$/, "");
  if (!requestPath.endsWith("/api/crm/calendar/appointments")) return false;

  const rawMessage =
    responseData?.message ??
    responseData?.error?.message ??
    "";
  const message = String(rawMessage).trim();

  return (
    /^double-booking conflict:/i.test(message) ||
    /time slot is no longer available/i.test(message) ||
    /already exists|already booked|duplicate/i.test(message) ||
    !message
  );
}

function isExpectedAppointmentPollingNotFound(
  status: number | undefined,
  requestUrl: string,
  requestConfig: any
): boolean {
  if (status !== 404 || requestConfig?._appointmentPolling !== true) {
    return false;
  }

  // Only the live details-polling endpoint can opt into this behavior. A 404
  // from any other appointment request remains on the normal error path.
  const requestPath = requestUrl.split("?")[0].replace(/\/+$/, "");
  return /^\/api\/appointments\/[^/]+$/.test(requestPath);
}

// When a request that can change data (anything but GET) last finished. Shared
// reads (lib/shared-get.ts) never reuse a request that started before it, so a
// screen refreshed after an action always gets the changed data.
let lastWriteFinishedAt = 0;
const noteFinished = (config?: { method?: string }) => {
  if (String(config?.method ?? "get").toLowerCase() !== "get") {
    lastWriteFinishedAt = Date.now();
  }
};
export const lastWriteAt = () => lastWriteFinishedAt;

class ApiClient {
  private client: AxiosInstance;
  private refreshRequest: Promise<AxiosResponse> | null = null;
  private onAuthFailure?: () => void;

  constructor() {
    this.client = axios.create({
      baseURL: API_URL,
      headers: {
        "Content-Type": "application/json",
      },
      timeout: 30000,
      withCredentials: true,
    });

    // ── Request interceptor ──────────────────────────────────────────────
    this.client.interceptors.request.use(
      async (config) => {
        // When sending FormData, remove the default Content-Type: application/json.
        // Without this, axios's transformRequest JSON-serializes the FormData into {}
        // so the backend receives an empty JSON body instead of multipart form data.
        // Deleting the header here lets the browser set the correct
        // Content-Type: multipart/form-data; boundary=... automatically.
        if (config.data instanceof FormData) {
          delete (config.headers as any)["Content-Type"];
        }

        if (typeof window !== "undefined") {
          try {
            const existing = readBearerToken(config.headers.Authorization);
            if (!existing) {
              const token = currentAccessToken();
              if (token && !isCrmAccessToken(token)) {
                config.headers.Authorization = `Bearer ${token}`;
              }
            }
          } catch (e) {
            // Ignore
          }
        }

        if (typeof window !== "undefined") {
          const impersonatedOrgId = localStorage.getItem(
            "admin_impersonate_org_id"
          );
          if (impersonatedOrgId) {
            config.headers["x-impersonate-org-id"] = impersonatedOrgId;
          }
        }

        if (typeof window !== "undefined" && isNativeApp()) {
          config.headers["X-Suprah-Client"] = "mobile";
        }

        const requestPath = String(config.url || "");
        const requestMethod = String(config.method || "get");
        if (
          typeof window !== "undefined" &&
          isNativeApp() &&
          isGatedAiRequestUrl(requestPath) &&
          !isBackgroundAiRequest(requestPath, requestMethod) &&
          !(config as { _aiConsentRetried?: boolean })._aiConsentRetried
        ) {
          const allowed = await ensureMobileAiConsent();
          if (!allowed) {
            return Promise.reject(
              Object.assign(new Error("AI sharing was not allowed."), {
                errorType: "AI_CONSENT_DECLINED",
              }),
            );
          }
        }

        return config;
      },
      (error) => {
        console.error("[apiClient] Request setup failed:", error);
        return Promise.reject(error);
      }
    );

    // ── Response interceptor ─────────────────────────────────────────────
    this.client.interceptors.response.use(
      (response) => {
        noteFinished(response.config);
        return response;
      },
      async (error) => {
        // A failed write may still have changed something on the server.
        noteFinished(error?.config);
        if (
          axios.isCancel(error) ||
          error?.code === "ERR_CANCELED" ||
          error?.message === "canceled"
        ) {
          return Promise.reject(error);
        }

        const originalRequest = error.config;
        const requestUrl = String(originalRequest?.url || "");

        if (
          originalRequest &&
          error.response?.data?.errorType === "AI_CONSENT_REQUIRED" &&
          !(originalRequest as { _aiConsentRetried?: boolean })._aiConsentRetried
        ) {
          const method = String(originalRequest.method || "get");
          if (isBackgroundAiRequest(requestUrl, method)) {
            return Promise.reject(error);
          }
          (originalRequest as { _aiConsentRetried?: boolean })._aiConsentRetried = true;
          const allowed = await handleAiConsentRequired(error);
          if (allowed) {
            return this.client(originalRequest);
          }
          return Promise.reject(
            Object.assign(new Error("AI sharing was not allowed."), {
              errorType: "AI_CONSENT_DECLINED",
            }),
          );
        }

        const skipAuthRefresh = shouldSkipMainAuthRefresh({
          skipAuthRefresh: Boolean((originalRequest as any)?._skipAuthRefresh),
          requestUrl,
          authorizationHeader: originalRequest?.headers?.Authorization,
        });

        const isRefreshEndpoint = requestUrl.includes(
          "/api/auth/refresh-tokens"
        );

        if (error.response?.status === 401 && typeof window !== "undefined") {
          const requestToken = readBearerToken(originalRequest?.headers?.Authorization);
          if (isCrmAccessToken(requestToken) && !isCrmAuthEndpoint(requestUrl)) {
            // CRM renewal rotates the backend session hash. Recover once from
            // the latest stored token or a fresh session-token exchange, then
            // retry. Never refresh the main-app session for a CRM 401.
            if ((originalRequest as { _crmRetry?: boolean })._crmRetry) {
              redirectToSignInIfNeeded();
              return Promise.reject(error);
            }
            (originalRequest as { _crmRetry?: boolean })._crmRetry = true;
            try {
              const latest = readStoredCrmToken();
              const recovered =
                latest && latest !== requestToken
                  ? latest
                  : await recoverCrmToken(requestToken);
              if (recovered && recovered !== requestToken) {
                originalRequest.headers.Authorization = `Bearer ${recovered}`;
                return this.client(originalRequest);
              }
            } catch {
              // Fall through to the original 401.
            }
            redirectToSignInIfNeeded();
            return Promise.reject(error);
          }

          if (skipAuthRefresh || isRefreshEndpoint) {
            // CRM bearer failures and public auth endpoints must never tear
            // down the main-app session. A CRM 401 used to refresh the main
            // token, retry with the wrong credential, then force-logout.
            return Promise.reject(error);
          }

          if (originalRequest._retry) {
            // Refresh already succeeded. A remaining 401 is an endpoint or
            // permission problem, not proof that the login is dead.
            return Promise.reject(error);
          }

          originalRequest._retry = true;

          const sessionAtFailure = captureSessionSnapshot(requestToken);
          const latestToken = currentAccessToken();
          if (
            latestToken &&
            latestToken !== requestToken &&
            !isJwtExpired(latestToken) &&
            !isCrmAccessToken(latestToken)
          ) {
            originalRequest.headers.Authorization = `Bearer ${latestToken}`;
            return this.client(originalRequest);
          }

          if (isRefreshing) {
            return new Promise((resolve, reject) => {
              failedQueue.push({ resolve, reject });
            })
              .then((token) => {
                originalRequest.headers.Authorization = `Bearer ${token}`;
                return this.client(originalRequest);
              })
              .catch((err) => Promise.reject(err));
          }

          isRefreshing = true;

          try {
            const refreshResponse = await this.refreshTokens();

            const newToken = extractAccessToken(refreshResponse.data);

            if (!newToken) throw new Error("No token in refresh response");

            processQueue(null, newToken);

            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            return this.client(originalRequest);
          } catch (refreshError) {
            processQueue(refreshError, null);
            if (shouldClearSessionOnRefreshError(refreshError)) {
              // Another tab may have rotated the cookie and stored a newer
              // access token while this refresh was in flight.
              const recovered = currentAccessToken();
              if (recovered && !isJwtExpired(recovered) && recovered !== requestToken) {
                originalRequest.headers.Authorization = `Bearer ${recovered}`;
                return this.client(originalRequest);
              }
              const persisted = freshSiblingAccessToken(requestToken, readPersistedAccessToken());
              if (persisted) {
                adoptAccessToken(persisted);
                originalRequest.headers.Authorization = `Bearer ${persisted}`;
                return this.client(originalRequest);
              }
              const newerSession = newerSharedAccessToken(sessionAtFailure);
              if (newerSession) {
                adoptAccessToken(newerSession);
                originalRequest.headers.Authorization = `Bearer ${newerSession}`;
                return this.client(originalRequest);
              }
              // Let AuthProvider re-check shared storage before anyone wipes
              // it. A login in another tab can land after this refresh failed.
              if (this.onAuthFailure) {
                this.onAuthFailure();
              } else if (!newerSharedAccessToken(sessionAtFailure)) {
                adoptAccessToken(null);
                broadcastLogout();
              }
              const adoptedAfterFailure =
                currentAccessToken() || readPersistedAccessToken();
              if (
                adoptedAfterFailure &&
                adoptedAfterFailure !== requestToken &&
                !isCrmAccessToken(adoptedAfterFailure)
              ) {
                originalRequest.headers.Authorization = `Bearer ${adoptedAfterFailure}`;
                return this.client(originalRequest);
              }
              if (!readPersistedAccessToken()) {
                adoptAccessToken(null);
                broadcastLogout();
                console.error(
                  "[apiClient] Refresh token rejected. User needs to re-login."
                );
              }
            } else {
              // Network error / 429 / 5xx — NOT an auth failure.
              // Keep the session; the next 401 will retry the refresh.
              console.error(
                "[apiClient] Token refresh unreachable. Keeping session for retry."
              );
            }
            return Promise.reject(refreshError);
          } finally {
            isRefreshing = false;
          }
        }

        if (error.response?.status === 403) {
          const msg = error.response.data?.message || "";
          if (msg.includes("Suspended") && typeof window !== "undefined") {
            window.location.href = "/suspended";
          }
        }

        if (error.response) {
          notifyAccessRestriction(
            error.response.status,
            requestUrl,
            originalRequest?.method,
            error.response.data
          );
        }

        if (error.response?.status === 503 && !requestUrl.includes("/api/supraspace/gifs")) {
          notifyServiceDegraded(error.response.data?.message);
        }

        if (error.response?.status === 429 && error.response.data?.code === "TOO_MANY_REQUESTS") {
          notifyServiceDegraded(error.response.data?.message);
        }

        if (error.code === "ERR_NETWORK" || error.message === "Network Error") {
          const attemptedUrl = `${error.config?.baseURL || ""}${error.config?.url || ""}`;
          // Keep rejecting the request exactly as before, but avoid turning one
          // temporary backend outage into dozens of Next.js development overlays.
          // A single throttled warning is enough to preserve diagnostics.
          warnNetworkUnavailable(attemptedUrl);
        } else if (isExpectedMailClientTimeout(error, requestUrl)) {
          // The backend now has shorter provider deadlines, so this should be a
          // last-resort client safety net only. The caller still receives the
          // rejection and keeps its existing toast/reconciliation behavior.
          console.warn(
            `[apiClient] Suprah One Desk mail request timed out: ${requestUrl}`
          );
        } else if (isClientTimeoutError(error)) {
          // A client-side timeout has no HTTP response and is a transient
          // transport condition, not an application exception. Callers such as
          // React Query and background pollers still receive the rejected Axios
          // error and keep their existing retry/error behavior; using warn here
          // prevents Next.js dev from opening a full-screen console-error overlay.
          console.warn(
            `[apiClient] Request timed out: ${requestUrl || error.config?.url || API_URL}`
          );
        } else if (error.response) {
          const status = error.response.status;
          if (isExpectedMailTransientResponse(status, requestUrl)) {
            console.warn(
              `[apiClient] Suprah One Desk mail request temporarily unavailable (${status}):`,
              error.response.data
            );
          } else if (isExpectedSupraSpaceAvailabilityError(status, requestUrl)) {
            // This is an expected account-availability result, not an
            // application crash. Logging it as console.error causes the
            // Next.js development overlay even though the caller handles it.
            console.warn(
              `[apiClient] CRM / Suprah Space is unavailable for this account (${status}):`,
              error.response.data
            );
          } else if (
            isExpectedDriverLoadCompatibilityError(
              status,
              error.response.data
            )
          ) {
            // Driver/load compatibility uses an intentional structured 409 to
            // ask the caller to show the existing review/override dialog. Keep
            // rejecting the request so the caller can handle it, but do not log
            // it as console.error because Next.js dev treats that handled flow
            // like an application crash and opens the error overlay.
            console.warn(
              `[apiClient] Driver/load compatibility review required (${status}):`,
              error.response.data
            );
          } else if (
            isExpectedAppointmentSchedulingConflict(
              status,
              requestUrl,
              error.response.data
            )
          ) {
            // Appointment creation intentionally uses 409 for schedule conflicts.
            // The modal consumes the same rejected Axios error to explain the
            // conflict to the user. Log as a warning so development diagnostics
            // remain available without triggering the Next.js error overlay.
            console.warn(
              `[apiClient] Appointment scheduling conflict (${status}):`,
              error.response.data?.message ?? error.response.data
            );
          } else if (
            isExpectedAppointmentPollingNotFound(
              status,
              requestUrl,
              originalRequest
            )
          ) {
            // A details modal can have one polling request in flight while the
            // same appointment is being deleted. The resulting 404 is expected
            // lifecycle behavior, not an application crash. Keep rejecting so
            // the polling hook can stop itself and close the stale details view.
            console.warn(
              `[apiClient] Appointment polling stopped because the record no longer exists (${status}): ${requestUrl}`
            );
          } else if (status === 409 && error.response.data?.code === "possible_duplicate") {
            console.warn(
              `[apiClient] Possible duplicate lead (${status}): ${requestUrl}`
            );
          } else {
            console.error(
              `[apiClient] Server responded with ${status}:`,
              error.response.data
            );
          }
        } else {
          console.error("[apiClient] Error:", error.message);
        }

        return Promise.reject(error);
      }
    );
  }

  // Bootstrap and 401 recovery share one in-flight request. Use bare axios so
  // a rejected refresh cannot recursively enter this client's interceptor.
  // The same refresh is also serialized across tabs so two Deal Desk /
  // SupraSpace windows cannot rotate the cookie out from under each other.
  refreshTokens(): Promise<AxiosResponse> {
    return refreshFlight.run(() => withCrossTabRefreshLock(async () => {
      const startedGeneration = readSessionGeneration();
      const previousToken = currentAccessToken();
      const sibling = freshSiblingAccessToken(previousToken, readPersistedAccessToken());
      if (sibling) {
        adoptAccessToken(sibling);
        return {
          data: { data: { accessToken: sibling } },
        } as AxiosResponse;
      }

      const postRefresh = (
        body: { refreshToken?: string } | Record<string, never>,
      ) =>
        axios.post(`${API_URL}/api/auth/refresh-tokens`, body, {
          withCredentials: true,
          timeout: 15000,
        });

      this.refreshRequest = refreshWithUnauthorizedRetry({
        readRefreshToken: readPersistedRefreshToken,
        post: postRefresh,
        recoverSibling: () => {
          const recovered = freshSiblingAccessToken(
            previousToken,
            readPersistedAccessToken(),
          );
          if (!recovered) return null;
          adoptAccessToken(recovered);
          broadcastToken(recovered);
          return {
            data: { data: { accessToken: recovered } },
          } as AxiosResponse;
        },
      }).then((response) => {
        const token = extractAccessToken(response.data);
        const nextRefresh = extractRefreshToken(response.data);
        const applied = persistRefreshResultIfCurrent({
          startedGeneration,
          accessToken: token,
          refreshToken: nextRefresh,
        });
        if (applied.stale) {
          if (applied.accessToken && typeof window !== "undefined") {
            adoptAccessToken(applied.accessToken);
            broadcastToken(applied.accessToken);
          }
          return {
            data: {
              data: {
                accessToken: applied.accessToken,
                refreshToken: applied.refreshToken,
              },
            },
          } as AxiosResponse;
        }
        if (token && typeof window !== "undefined") {
          adoptAccessToken(token);
          broadcastToken(token);
        }
        return response;
      }).finally(() => {
        this.refreshRequest = null;
      });
      return this.refreshRequest;
    }));
  }

  async get<T = any>(
    url: string,
    config?: AxiosRequestConfig
  ): Promise<AxiosResponse<T>> {
    return this.client.get<T>(url, config);
  }

  async post<T = any>(
    url: string,
    data?: any,
    config?: AxiosRequestConfig
  ): Promise<AxiosResponse<T>> {
    return this.client.post<T>(url, data, config);
  }

  async patch<T = any>(
    url: string,
    data?: any,
    config?: AxiosRequestConfig
  ): Promise<AxiosResponse<T>> {
    return this.client.patch<T>(url, data, config);
  }

  async delete<T = any>(
    url: string,
    config?: AxiosRequestConfig
  ): Promise<AxiosResponse<T>> {
    return this.client.delete<T>(url, config);
  }

  async put<T = any>(
    url: string,
    data?: any,
    config?: AxiosRequestConfig
  ): Promise<AxiosResponse<T>> {
    return this.client.put<T>(url, data, config);
  }

  async syncPost<T = any>(
    url: string,
    data?: any,
    config?: AxiosRequestConfig
  ): Promise<AxiosResponse<T>> {
    return this.client.post<T>(url, data, {
      ...config,
      timeout: 120000,
    });
  }

  // ── Organization Methods ─────────────────────────────────────────────────
  async createOrganization(
    data: { name: string; slug: string },
    config?: AxiosRequestConfig
  ) {
    return this.post("/api/organizations", data, config);
  }

  async getOrganization(id: string, config?: AxiosRequestConfig) {
    return this.get(`/api/organizations/${id}`, config);
  }

  async updateOrganization(
    id: string,
    data: any,
    config?: AxiosRequestConfig
  ) {
    return this.patch(`/api/organizations/${id}`, data, config);
  }

  async updateOrganizationSubscription(
    id: string,
    data: { tier: string },
    config?: AxiosRequestConfig
  ) {
    return this.patch(`/api/organizations/${id}/subscription`, data, config);
  }

  async adminUpdateOrganizationSubscription(
    id: string,
    data: { tier?: string; status?: string },
    config?: AxiosRequestConfig
  ) {
    return this.put(`/api/admin/organizations/${id}/subscription`, data, config);
  }

  async getUserOrganizations(config?: AxiosRequestConfig) {
    return this.get("/api/users/me/organizations", config);
  }

  async selectOrganization(
    organizationId: string,
    config?: AxiosRequestConfig
  ) {
    return this.post("/api/users/me/select-org", { organizationId }, config);
  }

  async getMembers(id: string, config?: AxiosRequestConfig) {
    return this.get(`/api/organizations/${id}/members`, config);
  }

  async removeMember(
    orgId: string,
    userId: string,
    config?: AxiosRequestConfig
  ) {
    return this.delete(
      `/api/organizations/${orgId}/members/${userId}`,
      config
    );
  }

  // ── Invitation Methods ───────────────────────────────────────────────────
  async sendInvite(
    data: { email: string; role: string },
    config?: AxiosRequestConfig
  ) {
    return this.post("/api/invitations", data, config);
  }

  async validateInvite(token: string, config?: AxiosRequestConfig) {
    return this.get(`/api/invitations/validate/${token}`, config);
  }

  async acceptInvite(token: string, config?: AxiosRequestConfig) {
    return this.post("/api/invitations/accept", { token }, config);
  }

  // ── Driver Request Methods ───────────────────────────────────────────────
  async createDriverRequest(
    data?: Record<string, unknown>,
    config?: AxiosRequestConfig
  ) {
    return this.post("/api/driver-requests", data, config);
  }

  async getDriverRequestStatus(config?: AxiosRequestConfig) {
    return this.get("/api/driver-requests/my-status", config);
  }

  async getDriverRequests(
    params?: { status?: string },
    config?: AxiosRequestConfig
  ) {
    return this.get("/api/driver-requests", { ...config, params });
  }

  async getDriverRequestByDriver(userId: string, config?: AxiosRequestConfig) {
    return this.get(`/api/driver-requests/by-driver/${userId}`, config);
  }

  async approveDriverRequest(id: string, config?: AxiosRequestConfig) {
    return this.patch(`/api/driver-requests/${id}/approve`, {}, config);
  }

  async rejectDriverRequest(id: string, config?: AxiosRequestConfig) {
    return this.patch(`/api/driver-requests/${id}/reject`, {}, config);
  }

  // ── Dashboard Methods ────────────────────────────────────────────────────
  async getDashboardMetrics(
    params: { period?: string; month?: string },
    config?: AxiosRequestConfig
  ) {
    return this.get("/api/dashboard/metrics", { ...config, params });
  }

  async getLeaderboard(
    params: { page?: number; limit?: number },
    config?: AxiosRequestConfig
  ) {
    return this.get("/api/dashboard/leaderboard", { ...config, params });
  }

  // ── Team Pulse Methods ───────────────────────────────────────────────────
  async getTeamMembers(config?: AxiosRequestConfig) {
    return this.get("/api/team-pulse/members", config);
  }

  async getTeamAbsences(
    params: { year?: number; month?: number; status?: string },
    config?: AxiosRequestConfig
  ) {
    return this.get("/api/team-pulse/absences", { ...config, params });
  }

  async createAbsence(
    data: { date: string; type: string; note?: string },
    config?: AxiosRequestConfig
  ) {
    return this.post("/api/team-pulse/absences", data, config);
  }

  async updateAbsence(
    id: string,
    data: { title?: string; note?: string; otherText?: string },
    config?: AxiosRequestConfig
  ) {
    return this.patch(`/api/team-pulse/absences/${id}`, data, config);
  }

  async deleteAbsence(id: string, config?: AxiosRequestConfig) {
    return this.delete(`/api/team-pulse/absences/${id}`, config);
  }

  async getBoardNotes(config?: AxiosRequestConfig) {
    return this.get("/api/team-pulse/board", config);
  }

  async createBoardNote(
    data: {
      content: string;
      color?: string;
      title?: string;
      durationDays?: number | null;
      announcementType?: string;
      emoji?: string;
    },
    config?: AxiosRequestConfig
  ) {
    return this.post("/api/team-pulse/board", data, config);
  }

  async deleteBoardNote(id: string, config?: AxiosRequestConfig) {
    return this.delete(`/api/team-pulse/board/${id}`, config);
  }

  async updateBoardNote(
    id: string,
    data: {
      title?: string;
      content?: string;
      color?: string;
      emoji?: string;
    },
    config?: AxiosRequestConfig
  ) {
    return this.patch(`/api/team-pulse/board/${id}`, data, config);
  }

  async togglePinBoardNote(id: string, config?: AxiosRequestConfig) {
    return this.patch(`/api/team-pulse/board/${id}/pin`, {}, config);
  }

  async reorderBoardNotes(
    orderedIds: string[],
    config?: AxiosRequestConfig
  ) {
    return this.patch(
      "/api/team-pulse/board/reorder",
      { orderedIds },
      config
    );
  }

  async ackBoardNote(id: string, config?: AxiosRequestConfig) {
    return this.patch(`/api/team-pulse/board/${id}/ack`, {}, config);
  }

  async getBoardNoteReactions(id: string, config?: AxiosRequestConfig) {
    return this.get(`/api/team-pulse/board/${id}/reactions`, config);
  }

  async toggleBoardNoteReaction(id: string, reaction: string, config?: AxiosRequestConfig) {
    return this.post(`/api/team-pulse/board/${id}/reactions`, { reaction }, config);
  }

  async uploadBoardNoteAttachments(id: string, formData: FormData, config?: AxiosRequestConfig) {
    return this.post(`/api/team-pulse/board/${id}/attachments`, formData, {
      ...config,
      headers: { ...(config?.headers || {}), 'Content-Type': 'multipart/form-data' },
    });
  }

  async approveAbsence(id: string, config?: AxiosRequestConfig) {
    return this.patch(`/api/team-pulse/absences/${id}/approve`, {}, config);
  }

  async rejectAbsence(id: string, data: { reason?: string }, config?: AxiosRequestConfig) {
    return this.patch(`/api/team-pulse/absences/${id}/reject`, data, config);
  }

  async uploadAbsenceProof(id: string, formData: FormData, config?: AxiosRequestConfig) {
    return this.post(`/api/team-pulse/absences/${id}/proof`, formData, {
      ...config,
      headers: { ...(config?.headers || {}), 'Content-Type': 'multipart/form-data' },
    });
  }

  async getPendingAbsences(config?: AxiosRequestConfig) {
    return this.get('/api/team-pulse/absences?status=pending', config);
  }

  async getTeamLeaderboard(period: string, config?: AxiosRequestConfig) {
    return this.get('/api/team-pulse/leaderboard', { ...config, params: { period } });
  }

  async getTeamPerformance(period: string, config?: AxiosRequestConfig) {
    return this.get('/api/team-pulse/performance', { ...config, params: { period } });
  }

  async getDeals(config?: AxiosRequestConfig) {
    return this.get('/api/deal-board', config);
  }

  async createDeal(data: Record<string, any>, config?: AxiosRequestConfig) {
    return this.post('/api/deal-board', data, config);
  }

  async updateDeal(id: string, data: Record<string, any>, config?: AxiosRequestConfig) {
    return this.patch(`/api/deal-board/${id}`, data, config);
  }

  async moveDeal(id: string, data: { stage: string; sortOrder?: number }, config?: AxiosRequestConfig) {
    return this.patch(`/api/deal-board/${id}/move`, data, config);
  }

  async deleteDeal(id: string, config?: AxiosRequestConfig) {
    return this.delete(`/api/deal-board/${id}`, config);
  }

  async getShifts(params: { year?: number; month?: number; week?: string }, config?: AxiosRequestConfig) {
    return this.get('/api/schedules', { ...config, params });
  }

  async createShift(data: Record<string, any>, config?: AxiosRequestConfig) {
    return this.post('/api/schedules', data, config);
  }

  async updateShift(id: string, data: Record<string, any>, config?: AxiosRequestConfig) {
    return this.patch(`/api/schedules/${id}`, data, config);
  }

  async deleteShift(id: string, config?: AxiosRequestConfig) {
    return this.delete(`/api/schedules/${id}`, config);
  }

  async getTeamMemberProfile(userId: string, config?: AxiosRequestConfig) {
    return this.get(`/api/users/profile/${userId}`, config);
  }

  async updateOnlineStatus(
    data: { status: string; customStatus?: string; expiresIn?: number | null },
    config?: AxiosRequestConfig
  ) {
    return this.patch("/api/profile/online-status", data, config);
  }

  async setEmploymentLocationType(
    userId: string,
    employmentLocationType: "onsite" | "remote",
    config?: AxiosRequestConfig
  ) {
    return this.patch(`/api/team-pulse/members/${userId}/employment-location`, { employmentLocationType }, config);
  }

  // ── Locator Methods ──────────────────────────────────────────────────────

  async getMyLocatorStatus(config?: AxiosRequestConfig) {
    return this.get("/api/locator/my-status", config);
  }

  async setLocationConsent(
    data: { granted: boolean; deviceHint?: string },
    config?: AxiosRequestConfig
  ) {
    return this.post("/api/locator/consent", data, config);
  }

  async getTrayDeviceStatus(config?: AxiosRequestConfig) {
    return this.get("/api/tray-device/status", config);
  }

  async createTrayBootstrapCode(config?: AxiosRequestConfig) {
    return this.post("/api/tray-device/bootstrap", {}, config);
  }

  async switchMonitoringDevice(to: "desktop" | "mobile", config?: AxiosRequestConfig) {
    return this.post("/api/crm/timeproof/monitoring-device", { to }, config);
  }

  async getUserMonitoringDevice(userId: string, config?: AxiosRequestConfig) {
    return this.get(`/api/crm/timeproof/user/${userId}/monitoring-device`, config);
  }

  async adminSetMonitoringDevice(userId: string, to: "desktop" | "mobile", config?: AxiosRequestConfig) {
    return this.post(`/api/crm/timeproof/user/${userId}/monitoring-device`, { to }, config);
  }

  async setLocationSharingOptOut(
    data: { optOut: boolean },
    config?: AxiosRequestConfig
  ) {
    return this.post("/api/locator/sharing-preference", data, config);
  }

  async pingLocation(
    data: {
      lat: number; lng: number; heading?: number; speedMph?: number; accuracyM?: number;
      batteryLevel?: number; isCharging?: boolean; connectivity?: "online" | "offline";
      deviceType?: "mobile" | "desktop"; connectionType?: string; effectiveType?: string; downlinkMbps?: number;
    },
    config?: AxiosRequestConfig
  ) {
    return this.post("/api/locator/ping", data, config);
  }

  async pauseLocationSharing(data: { reason?: "manual" | "break" }, config?: AxiosRequestConfig) {
    return this.post("/api/locator/pause", data, config);
  }

  async resumeLocationSharing(config?: AxiosRequestConfig) {
    return this.post("/api/locator/resume", {}, config);
  }

  async reportLocationPermissionDenied(config?: AxiosRequestConfig) {
    return this.post("/api/locator/permission-denied", {}, config);
  }

  async stopLocationSharing(config?: AxiosRequestConfig) {
    return this.post("/api/locator/off-duty", {}, config);
  }

  async getActiveEmployeeLocations(config?: AxiosRequestConfig) {
    return this.get("/api/locator/active", config);
  }

  async requestLocationShare(userId: string, config?: AxiosRequestConfig) {
    return this.post(`/api/locator/request/${userId}`, {}, config);
  }

  async getPlaces(config?: AxiosRequestConfig) {
    return this.get("/api/locator/places", config);
  }

  async createPlace(
    data: { name: string; lat: number; lng: number; radiusM?: number; icon?: string; color?: string; address?: string; description?: string; isWorkSite?: boolean },
    config?: AxiosRequestConfig
  ) {
    return this.post("/api/locator/places", data, config);
  }

  async updatePlace(id: string, data: Record<string, any>, config?: AxiosRequestConfig) {
    return this.patch(`/api/locator/places/${id}`, data, config);
  }

  async deletePlace(id: string, config?: AxiosRequestConfig) {
    return this.delete(`/api/locator/places/${id}`, config);
  }

  async manualCheckIn(placeId: string, config?: AxiosRequestConfig) {
    return this.post(`/api/locator/places/${placeId}/check-in`, {}, config);
  }

  async getLocationHistory(
    userId: string,
    params: { from?: string; to?: string },
    config?: AxiosRequestConfig
  ) {
    return this.get(`/api/locator/history/${userId}`, { ...config, params });
  }

  async getTimeAtPlaceReport(
    params: { from?: string; to?: string; userId?: string; placeId?: string },
    config?: AxiosRequestConfig
  ) {
    return this.get("/api/locator/reports/time-at-place", { ...config, params });
  }

  async getDailyActivityLog(
    params: { date: string; userId?: string },
    config?: AxiosRequestConfig
  ) {
    return this.get("/api/locator/daily-activity", { ...config, params });
  }

  // ── Admin time-log correction (CRM) ─────────────────────────────────────

  async correctTimeLog(
    data: { userId: string; date: string; correctedTimeOut: string; reason: string },
    config?: AxiosRequestConfig
  ) {
    return this.patch("/api/crm/timeproof/correct-time", data, config);
  }

  // Admin-only, and only usable for departments exempt from correctTimeLog above (currently
  // just Web Dev) — see adminTimeOverride on the backend for the full rationale.
  async getAdminDayLogs(userId: string, date: string, config?: AxiosRequestConfig) {
    return this.get(`/api/crm/timeproof/admin/day-logs?userId=${userId}&date=${date}`, config);
  }

  async adminTimeOverride(
    data: {
      userId: string; date: string; action: "edit" | "delete" | "create";
      logId?: string; type?: "time-in" | "time-out" | "break-in" | "break-out"; timestamp?: string; reason: string;
    },
    config?: AxiosRequestConfig
  ) {
    return this.post("/api/crm/timeproof/admin/time-override", data, config);
  }

  async getFormerEmployees(config?: AxiosRequestConfig) {
    return this.get("/api/crm/timeproof/former-employees", config);
  }

  async deleteFormerEmployeeTimeproof(userId: string, reason: string, config?: AxiosRequestConfig) {
    return this.delete(`/api/crm/timeproof/former-employees/${userId}`, { ...config, data: { reason } });
  }

  async excludeScreenshots(
    data: { userId: string; date: string; after: string; reason: string },
    config?: AxiosRequestConfig
  ) {
    return this.post("/api/crm/timeproof/screenshots/exclude", data, config);
  }

  async getDrivingSessions(
    params: { userId?: string; from?: string; to?: string },
    config?: AxiosRequestConfig
  ) {
    return this.get("/api/locator/driving-sessions", { ...config, params });
  }

  async getDrivingSessionDetail(id: string, config?: AxiosRequestConfig) {
    return this.get(`/api/locator/driving-sessions/${id}`, config);
  }

  async respondToIncident(id: string, confirmed: boolean, config?: AxiosRequestConfig) {
    return this.post(`/api/locator/driving-sessions/${id}/incident-response`, { confirmed }, config);
  }

  async triggerSos(data: { lat: number; lng: number }, config?: AxiosRequestConfig) {
    return this.post("/api/locator/sos", data, config);
  }

  async resolveSos(id: string, data: { status: "resolved" | "false_alarm"; note?: string }, config?: AxiosRequestConfig) {
    return this.post(`/api/locator/sos/${id}/resolve`, data, config);
  }

  async getActiveSosAlerts(config?: AxiosRequestConfig) {
    return this.get("/api/locator/sos/active", config);
  }

  // ── Onboarding Methods ───────────────────────────────────────────────────

  /**
   * Step 1 — set role.
   * Returns { skipOrgSelect: true } for dealers (onboarding done),
   * or { skipOrgSelect: false } for customers (must call selectOnboardingOrg next).
   */
  async completeOnboarding(role: string, config?: AxiosRequestConfig) {
    return this.post("/api/users/me/complete-onboarding", { role }, config); // ← fixed: was /api/auth/complete-onboarding
  }

  /**
   * Step 2 — customers only.
   * Links the customer to a dealership org and flips onboardingCompleted.
   */
  async selectOnboardingOrg(
    organizationId: string,
    config?: AxiosRequestConfig
  ) {
    return this.post("/api/users/me/join-org", { organizationId }, config); // ← onboarding join: no prior membership required
  }

  /**
   * Fetch the public list of dealerships for the onboarding org picker.
   * No auth token required — this is called before onboarding is complete.
   */
  async getPublicOrganizations(config?: AxiosRequestConfig) {
    return this.get("/api/organizations/public", config);
  }

  // ── Vehicle Methods ──────────────────────────────────────────────────────
  async getVehicles(params?: any, config?: AxiosRequestConfig) {
    return this.get("/api/vehicles", { ...config, params });
  }

  async getVehicle(id: string, config?: AxiosRequestConfig) {
    return this.get(`/api/vehicles/${id}`, config);
  }

  async getPublicVehicle(id: string, config?: AxiosRequestConfig) {
    return this.get(`/api/vehicles/public/${id}`, config);
  }

  async checkVehicleAvailability(id: string, config?: AxiosRequestConfig) {
    return this.get(`/api/vehicles/${id}/availability`, config);
  }

  async reserveVehicle(
    id: string,
    customerName: string,
    config?: AxiosRequestConfig
  ) {
    return this.post(`/api/vehicles/${id}/reserve`, { customerName }, config);
  }

  // ── Customer Lead Methods ────────────────────────────────────────────────
  async submitInquiry(
    data: {
      vehicleId: string;
      comments?: string;
      firstName?: string;
      lastName?: string;
      email?: string;
      phone?: string;
      smsConsent?: boolean;
      consentTextVersion?: string;
    },
    config?: AxiosRequestConfig
  ) {
    return this.post("/api/customer/leads/inquiry", data, config);
  }

  async submitFinanceApplication(
    data: {
      vehicleId: string;
      personalInfo: any;
      employmentInfo: any;
      smsConsent?: boolean;
      consentTextVersion?: string;
    },
    config?: AxiosRequestConfig
  ) {
    return this.post("/api/customer/leads/finance", data, config);
  }

  async broadcastPush(
    data: {
      roleTarget: string;
      title: string;
      body: string;
      url?: string;
      image?: string;
      icon?: string;
    },
    config?: AxiosRequestConfig
  ) {
    return this.post("/api/admin/broadcast-push", data, config);
  }

  setOnAuthFailure(callback: () => void) {
    this.onAuthFailure = callback;
  }
}

export const apiClient = new ApiClient();