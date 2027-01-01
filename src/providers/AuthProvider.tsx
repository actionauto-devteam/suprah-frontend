"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api-client";
import { setSocketTokenProvider } from "@/lib/socket.client";
import { toast } from "sonner";
import { UpdateProfileRequest } from "@/types/user";
import { sanitizeRedirectUrl } from "@/lib/navigation";
import { userErrorMessage } from "@/lib/user-error";
import { setNativePushSyncPaused, unregisterStoredNativePush } from "@/lib/native-push-client";
import { NATIVE_PUSH_RESYNC_EVENT } from "@/lib/native-push";
import {
  AUTH_SYNC_STORAGE_KEY,
  adoptRemoteAccessToken,
  captureSessionSnapshot,
  clearPersistedSession,
  extractAccessToken,
  extractRefreshToken,
  isJwtExpired,
  newerSharedAccessToken,
  persistAuthenticatedSession,
  persistRefreshResultIfCurrent,
  readPersistedAccessToken,
  readSessionGeneration,
  readWindowAccessToken,
  shouldClearSessionOnRefreshError,
  signInRedirectUrl,
  syncAccessTokenToIndexedDB,
  withCrossTabRefreshLock,
  writeWindowAccessToken,
  type SessionSnapshot,
} from "@/lib/auth-session";

// --- TYPES & INTERFACES (Action Auto Security) ---
export interface AuthUser {
  _id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  firstName?: string;
  lastName?: string;
  avatar?: string;
  avatarUrl?: string;
  role: string;
  organizationId?: string;
  organizationRole?: string;
  isActive: boolean;
  isApproved: boolean;
  onboardingCompleted: boolean;
  theme?: "light" | "dark";
}

interface AuthContextType {
  user: AuthUser | null;
  bootstrapProfile: { user: AuthUser; updatedAt: number } | null;
  accessToken: string | null;
  isLoaded: boolean;
  isSignedIn: boolean;
  authIndeterminate: boolean;
  organizationId: string | null;
  organizationRole: string | null;
  setAccessToken: (token: string | null) => void;
  setUser: (user: AuthUser | null) => void;
  getToken: () => Promise<string | null>;
  signOut: (options?: { redirectUrl?: string }) => Promise<void>;
  refreshUser: () => Promise<void>;
  signUpState: any;
  setSignUpState: (state: any) => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Module-level variable to track ongoing refresh requests across all hooks/components
let globalRefreshPromise: Promise<string | null> | null = null;

const PUBLIC_ROUTES = [
  "/sign-in",
  "/sign-up",
  "/upgrade",
  "/auth/callback",
  "/verify-email",
  "/accept-invite",
  // Driver and customer invite links (/join/<code>) are opened by people who
  // don't have an account yet, so they must not be sent to /sign-in.
  "/join/",
  // Dealership invite links: the owner creates their account on this page.
  "/dealership-setup/",
  // Reached from "Forgot password?" on the sign-in page, so always signed out.
  "/forgot-password",
  "/privacy-policy",
  // App Store / Play Store compliance pages. Must stay reachable with no
  // account so reviewers and signed-out users can open them.
  "/terms",
  "/delete-account",
  "/vehicle",
  "/embed",
  "/referral",
  "/feedback/",
  "/book/",
  // New-hire onboarding links (/sign-document/<token>) are opened from a text
  // and must work with no account and no sign-in redirect.
  "/sign-document/",
  // Manager approval links (/manager-approval/<token>) are opened from a text
  // and must work with no account and no sign-in redirect.
  "/manager-approval/",
  // Customer test-drive agreement links (/test-drive-agreement/<token>) are
  // opened from a text and must work with no account and no sign-in redirect.
  "/test-drive-agreement/",
  "/test-drive-agreement-copy/",
  "/test-drive-agreement-addendum/",
  "/test-drive-agreement-addendum-copy/",
  // SuprahPay invoice links (2026-12-09): customers pay without an account.
  // This only stops the sign-in redirect; the server checks the link's secret
  // on every request, and the page shows nothing from the signed-in account.
  "/pay/",
  "/offline",
  "/support",
  "/meet",
  // Sample TV board preview (`?demo=1`) shows no live customer data. The live
  // board still asks for a staff session before it loads appointments.
  "/crm/appointments/tv",
  // Local visual QA for the dashboard leaderboard. The page itself 404s in production.
  "/dev/leaderboard-preview",
  // Local visual QA for test drive agreement screens. The page itself 404s in production.
  "/dev/test-drive-agreement-preview",
];

const isPublicRoute = (path: string) => {
  // Customer deal-status links (/status/<token>) are opened from a text.
  // They must not be sent to /sign-in. The page itself shows no account data.
  if (path === "/status" || path.startsWith("/status/")) return true;
  // Customer pre-qualified cars links (/cars/<token>) are opened from a text.
  if (path === "/cars" || path.startsWith("/cars/")) return true;
  // New-hire onboarding links (/sign-document/<token>) are opened from a text.
  if (path === "/sign-document" || path.startsWith("/sign-document/")) return true;
  if (path === "/manager-approval" || path.startsWith("/manager-approval/")) return true;
  // Customer test-drive agreement links (/test-drive-agreement/<token>) are opened from a text.
  if (path === "/test-drive-agreement" || path.startsWith("/test-drive-agreement/")) return true;
  if (path.startsWith("/test-drive-agreement-copy/")) return true;
  if (path.startsWith("/test-drive-agreement-addendum/")) return true;
  if (path.startsWith("/test-drive-agreement-addendum-copy/")) return true;
  return PUBLIC_ROUTES.some((r) => path.startsWith(r));
};

const isMissingRefreshTokenError = (err: any) => {
  const message =
    err?.response?.data?.message ||
    err?.message ||
    err?.errors?.[0]?.longMessage ||
    "";

  return (
    typeof message === "string" &&
    /(refresh token missing|no refresh token|missing refresh token)/i.test(
      message,
    )
  );
};

/**
 * A user is only "signed out" when the SERVER definitively rejects their
 * credentials: HTTP 401 or 403, or the explicit missing-refresh-token
 * message. Everything else — 429 rate limits, 5xx server errors, network
 * failures, timeouts — is a TRANSIENT problem with the request, not with
 * the session, and must NEVER clear auth state or redirect to sign-in.
 *
 * This is the fix for the "reload the page a few times → forced logout"
 * bug: the bootstrap /users/me call was getting a 429 from the rate
 * limiter, and the old catch-all treated it as "no session".
 */
const isDefinitiveAuthRejection = (err: any): boolean => {
  const status = err?.response?.status;
  return status === 401 || status === 403 || isMissingRefreshTokenError(err);
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function adoptNewerSharedSession(
  snapshot: SessionSnapshot,
  setAccessToken: (token: string | null) => void,
): string | null {
  const latest = newerSharedAccessToken(snapshot);
  if (!latest) return null;
  adoptRemoteAccessToken(latest);
  setAccessToken(latest);
  return latest;
}

function shouldSkipSignedOutSignInRefresh(): boolean {
  if (typeof window === "undefined") return false;
  return window.location.pathname.startsWith("/sign-in");
}

/** Backoff schedule for transient bootstrap failures (429 / 5xx / network). */
const BOOTSTRAP_RETRY_DELAYS_MS = [1500, 4000, 8000];

/** How long to wait before re-attempting bootstrap after all retries fail. */
const BACKGROUND_RETRY_MS = 20_000;

/** Minimum time between role re-checks when the user returns to the tab. */
const ACCESS_RECHECK_MS = 60_000;

type AccessSnapshot = AuthUser & { dispatcherOrganizationIds?: string[] };

const idOf = (value: unknown) =>
  String((value as { _id?: unknown } | null)?._id ?? value ?? "");

/** Where each kind of account lands, matching the redirects below. */
const homePathFor = (user: Pick<AuthUser, "role" | "organizationId">) => {
  if (user.role === "customer") return "/customer";
  if (user.role === "driver") return "/driver";
  if (user.role === "super_admin") return "/admin/dashboard";
  if (user.role === "admin" && !user.organizationId) return "/org-selection";
  return "/";
};

// --- PROVIDER COMPONENT ---

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  // Share only a successfully verified /users/me response with organization
  // bootstrap. A login, logout, or impersonation that replaces `user` makes
  // this snapshot ineligible until the new profile is verified again.
  const [bootstrapProfile, setBootstrapProfile] = useState<
    { user: AuthUser; updatedAt: number } | null
  >(null);
  const [accessToken, setAccessTokenState] = useState<string | null>(null);
  const accessTokenRef = useRef<string | null>(null);
  accessTokenRef.current = accessToken;
  const [isLoaded, setIsLoaded] = useState(false);
  // True when we could not CONFIRM the session either way (rate limited,
  // server down, offline). While indeterminate, the redirection engine must
  // NOT kick the user to /sign-in — we simply don't know yet.
  const [authIndeterminate, setAuthIndeterminate] = useState(false);
  const [signUpState, setSignUpState] = useState<any>({ status: "missing" });
  const router = useRouter();

  const setAccessToken = useCallback((token: string | null) => {
    if (typeof window !== 'undefined') {
      writeWindowAccessToken(token);
      // Sync to IndexedDB for Service Worker access
      syncAccessTokenToIndexedDB(token);
    }
    accessTokenRef.current = token;
    setAccessTokenState(token);
  }, []);

  // 1. Initial Load: Check if we have a valid session (via refresh token cookie)
  const refreshUser = useCallback(async () => {
    // ── Step 1: ensure we have an access token ──────────────────────────
    let currentToken: string | null = null;
    if (typeof window !== "undefined") {
      currentToken = readWindowAccessToken();
      if (currentToken && isJwtExpired(currentToken, 120_000)) {
        currentToken = null;
      }
    }

    const sessionAtStart = captureSessionSnapshot(currentToken);

    if (!currentToken) {
      // Silent refresh via the httpOnly cookie. Deduplicated globally.
      if (globalRefreshPromise) {
        currentToken = await globalRefreshPromise;
      } else {
        globalRefreshPromise = (async () => {
          const startedGeneration = readSessionGeneration();
          try {
            const tokenRes = await apiClient.refreshTokens();
            const token = extractAccessToken(tokenRes.data);
            const nextRefresh = extractRefreshToken(tokenRes.data);
            const applied = persistRefreshResultIfCurrent({
              startedGeneration,
              accessToken: token,
              refreshToken: nextRefresh,
            });
            if (applied.stale) return applied.accessToken;
            return token || applied.accessToken || null;
          } catch (err) {
            if (shouldClearSessionOnRefreshError(err) || isDefinitiveAuthRejection(err)) {
              // Genuinely no session (no cookie / expired / revoked).
              return newerSharedAccessToken(sessionAtStart);
            }
            // Transient failure (429 / 5xx / network): rethrow so the
            // caller knows this is "unknown", not "signed out".
            throw err;
          } finally {
            globalRefreshPromise = null;
          }
        })();

        try {
          currentToken = await globalRefreshPromise;
        } catch (transientErr) {
          // Could not reach the refresh endpoint for a non-auth reason.
          // Do NOT sign the user out — mark the session as indeterminate
          // and retry in the background.
          console.warn(
            "[AuthProvider] Silent refresh transiently failed — keeping session state, will retry.",
            (transientErr as any)?.response?.status || (transientErr as any)?.message,
          );
          setAuthIndeterminate(true);
          setIsLoaded(true);
          if (typeof window !== "undefined") {
            window.setTimeout(() => refreshUser(), BACKGROUND_RETRY_MS);
          }
          return;
        }
      }

      if (currentToken) {
        setAccessToken(currentToken);
      } else {
        const adopted = adoptNewerSharedSession(sessionAtStart, setAccessToken);
        if (adopted) {
          currentToken = adopted;
        } else {
          // Definitive: no session exists. Signed out for real.
          setUser(null);
          setAccessToken(null);
          clearPersistedSession();
          setAuthIndeterminate(false);
          setIsLoaded(true);
          return;
        }
      }
    }

    // ── Step 2: load the user profile, retrying transient failures ──────
    let lastTransientError: any = null;

    for (let attempt = 0; attempt <= BOOTSTRAP_RETRY_DELAYS_MS.length; attempt++) {
      try {
        const response = await apiClient.get("/api/users/me");

        if (response.data?.success || response.data?.data) {
          let userData = response.data.data || response.data;
          if (process.env.NEXT_PUBLIC_ENABLE_DEV_TOOLS === "true" && typeof window !== "undefined") {
            const devRoleOverride = localStorage.getItem("dev_role_override");
            if (devRoleOverride) userData = { ...userData, role: devRoleOverride };
          }
          setUser(userData);
          setBootstrapProfile({ user: userData, updatedAt: Date.now() });
          setAuthIndeterminate(false);

          const token = extractAccessToken(response.data);
          if (token) {
            setAccessToken(token);
          }
        } else {
          const adopted = adoptNewerSharedSession(
            captureSessionSnapshot(accessTokenRef.current),
            setAccessToken,
          );
          if (adopted) {
            continue;
          }
          // Server answered but with no user payload — treat as signed out.
          setUser(null);
          setAccessToken(null);
          clearPersistedSession();
          setAuthIndeterminate(false);
        }
        setIsLoaded(true);
        return;
      } catch (error) {
        if (isDefinitiveAuthRejection(error)) {
          const adopted = adoptNewerSharedSession(
            captureSessionSnapshot(accessTokenRef.current),
            setAccessToken,
          );
          if (adopted) {
            continue;
          }
          // The interceptor already attempted a token refresh for this 401
          // and it was rejected — the session is genuinely dead.
          setUser(null);
          setAccessToken(null);
          clearPersistedSession();
          setAuthIndeterminate(false);
          setIsLoaded(true);
          return;
        }

        // Transient (429 rate limit / 5xx / network) — back off and retry.
        lastTransientError = error;
        const delay = BOOTSTRAP_RETRY_DELAYS_MS[attempt];
        if (delay !== undefined) {
          console.warn(
            `[AuthProvider] /users/me transiently failed (attempt ${attempt + 1}), retrying in ${delay}ms`,
            (error as any)?.response?.status || (error as any)?.message,
          );
          await sleep(delay);
        }
      }
    }

    // All retries exhausted on a TRANSIENT error. We hold a valid access
    // token but couldn't load the profile. Do NOT sign out — mark
    // indeterminate, keep the token, and keep retrying in the background.
    console.error(
      "[AuthProvider] Could not load user profile after retries — keeping session, will retry in background.",
      (lastTransientError as any)?.response?.status || (lastTransientError as any)?.message,
    );
    setAuthIndeterminate(true);
    setIsLoaded(true);
    if (typeof window !== "undefined") {
      window.setTimeout(() => refreshUser(), BACKGROUND_RETRY_MS);
    }
  }, [setAccessToken]);

  // Centralized Redirection Engine
  useEffect(() => {
    if (!isLoaded) return;

    const path = window.location.pathname;
    const search = window.location.search;
    const isPublic = isPublicRoute(path);
    const hasInviteToken = search.includes("token=");

    // CASE 1: NOT SIGNED IN
    if (!user) {
      // Only force the redirect when we KNOW the user is signed out.
      // If the session is indeterminate (rate limited / server unreachable
      // during bootstrap), stay on the page — a background retry is
      // running and will resolve the state shortly. Redirecting here is
      // exactly the "forced logout on refresh spam" bug.
      if (!isPublic && !authIndeterminate) {
        router.push(signInRedirectUrl(path, search));
      }
      return;
    }

    // CASE 2: SIGNED IN - GLOBAL GUARDS

    // 1. Force Email Verification
    if (!user.emailVerified && !isPublic) {
      router.push(`/verify-email?email=${encodeURIComponent(user.email)}`);
      return;
    }

    // 2. Force Onboarding (Role Selection)
    if (!user.onboardingCompleted) {
      if (
        !isPublic &&
        !hasInviteToken &&
        path !== "/onboarding/role-selection"
      ) {
        router.push("/onboarding/role-selection");
        return;
      }
      // If they are on a public page (like /auth/callback), don't force them yet
      // This prevents loops during the initial callback dance.
      if (isPublic) return;
    }

    // 3. Prevent Logged-in users from hitting Auth pages (Sign-in/Sign-up)
    if (isPublic && (path === "/sign-in" || path === "/sign-up")) {
      const params = new URLSearchParams(search);
      const redirectUrl = sanitizeRedirectUrl(params.get("redirect_url"));

      if (redirectUrl) {
        router.push(redirectUrl);
        return;
      }

      // Default redirects based on role
      if (user.role === "customer") router.push("/customer");
      else if (user.role === "driver") router.push("/driver");
      else if (user.role === "super_admin") router.push("/admin/dashboard");
      else if (user.role === "admin" && !user.organizationId)
        router.push("/org-selection");
      else router.push("/");
      return;
    }

    // 4. Forced Org Selection for Admins
    if (
      !isPublic &&
      !hasInviteToken &&
      user.role === "admin" &&
      !user.organizationId &&
      path !== "/org-selection"
    ) {
      router.push("/org-selection");
      return;
    }

    // 5. Dashboard / Root Redirects
    if (path === "/") {
      if (user.role === "customer") router.push("/customer");
      else if (user.role === "driver") router.push("/driver");
      else if (user.role === "super_admin") router.push("/admin/dashboard");
      else if (user.role === "admin" && !user.organizationId)
        router.push("/org-selection");
    }
  }, [isLoaded, user, authIndeterminate, router]);

  // 2. Token Management
  const getToken = useCallback(async () => {
    // Helper: decode JWT and check if it's expired (with a 30-second buffer)
    const isExpired = (token: string): boolean => {
      try {
        const payload = JSON.parse(atob(token.split(".")[1]));
        return (
          typeof payload.exp === "number" &&
          Date.now() >= payload.exp * 1000 - 30_000
        );
      } catch {
        return true;
      }
    };

    // Synchronization: Check if background refresh (via api-client interceptor)
    // has updated the global window variable.
    if (typeof window !== "undefined") {
      const globalToken = readWindowAccessToken();
      // Only use it if it's still valid
      if (globalToken && !isExpired(globalToken)) {
        if (globalToken !== accessToken) {
          accessTokenRef.current = globalToken;
          setAccessTokenState(globalToken);
        }
        return globalToken;
      }
    }

    // If in-memory token is still valid, use it
    if (accessToken && !isExpired(accessToken)) return accessToken;

    // Otherwise, proactively refresh before any API call sees a 401
    if (globalRefreshPromise) {
      return globalRefreshPromise;
    }

    try {
      globalRefreshPromise = (async () => {
        try {
          const startedGeneration = readSessionGeneration();
          const sessionAtStart = captureSessionSnapshot(accessTokenRef.current);
          const response = await apiClient.refreshTokens();
          const token = extractAccessToken(response.data);
          const nextRefresh = extractRefreshToken(response.data);
          const applied = persistRefreshResultIfCurrent({
            startedGeneration,
            accessToken: token,
            refreshToken: nextRefresh,
          });
          const nextToken = applied.stale ? applied.accessToken : token;
          if (nextToken) {
            setAccessToken(nextToken);
            return nextToken;
          }
          return newerSharedAccessToken(sessionAtStart);
        } catch (e) {
          if (!isMissingRefreshTokenError(e)) {
            console.warn("[AuthProvider] Token refresh request failed");
          }
          const adopted = newerSharedAccessToken(
            captureSessionSnapshot(accessTokenRef.current),
          );
          if (adopted) {
            setAccessToken(adopted);
            return adopted;
          }
          if (shouldClearSessionOnRefreshError(e)) return null;
          // Transient failure: keep any still-present token for the next retry.
          return readWindowAccessToken();
        } finally {
          globalRefreshPromise = null;
        }
      })();

      return await globalRefreshPromise;
    } catch (e) {
      console.warn("[AuthProvider] Failed to refresh token");
    }
    return null;
  }, [accessToken, setAccessToken]);

  // Lets the shared socket refresh an expired token when it reconnects.
  useEffect(() => {
    setSocketTokenProvider(getToken);
    return () => setSocketTokenProvider(null);
  }, [getToken]);

  // Pick up role / organization changes an admin makes while this tab is open:
  // right away when the server drops the live connection (it does that on
  // access changes), and when the user comes back to the tab.
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let lastCheck = Date.now();
    let checking = false;

    const recheckAccess = async (force: boolean) => {
      const current = userRef.current as AccessSnapshot | null;
      if (!current || checking) return;
      if (!force && Date.now() - lastCheck < ACCESS_RECHECK_MS) return;
      checking = true;
      lastCheck = Date.now();
      try {
        const response = await apiClient.get("/api/users/me");
        let fresh = (response.data?.data || response.data) as AccessSnapshot | undefined;
        if (!fresh || typeof fresh !== "object" || !fresh.role) return;
        if (process.env.NEXT_PUBLIC_ENABLE_DEV_TOOLS === "true") {
          const devRoleOverride = localStorage.getItem("dev_role_override");
          if (devRoleOverride) fresh = { ...fresh, role: devRoleOverride };
        }
        if (
          fresh.role !== current.role ||
          idOf(fresh.organizationId) !== idOf(current.organizationId)
        ) {
          // A different kind of account: reload so no screen keeps the old access.
          window.location.assign(homePathFor(fresh));
          return;
        }
        if (
          fresh.organizationRole !== current.organizationRole ||
          JSON.stringify(fresh.dispatcherOrganizationIds ?? []) !==
            JSON.stringify(current.dispatcherOrganizationIds ?? [])
        ) {
          setUser(fresh);
          setBootstrapProfile({ user: fresh, updatedAt: Date.now() });
        }
      } catch {
        // The server still enforces the current role; the next signal retries.
      } finally {
        checking = false;
      }
    };

    const onAccessChanged = () => void recheckAccess(true);
    const onVisible = () => {
      if (document.visibilityState === "visible") void recheckAccess(false);
    };
    window.addEventListener("suprah:access-changed", onAccessChanged);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("suprah:access-changed", onAccessChanged);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // 3. Sign Out
  const signOut = useCallback(
    async (options?: { redirectUrl?: string }) => {
      // Drop the APNs token while the main session and crm_token are both
      // still present. The refresh event below clears crm_token immediately.
      setNativePushSyncPaused(true);
      let removedNativePush = false;
      try {
        await unregisterStoredNativePush({ mainSignedIn: true });
        removedNativePush = true;
      } catch {
        removedNativePush = false;
      }
      // Also clears crm_token (localStorage) + its IndexedDB mirror via
      // useCrmToken.ts's listener — otherwise a stale CRM SSO token would
      // sit in IndexedDB (readable by the service worker) after logout.
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("supraspace:refresh-crm-token"));
        // A dedicated SupraSpace PWA may hold its own user-keyed offline
        // snapshot and transient shared media. Ask its worker to remove only
        // that private data when the account signs out, while preserving the
        // application shell needed for the next sign-in.
        window.dispatchEvent(new Event("suprah:clear-private-cache"));
        if ("serviceWorker" in navigator) {
          void navigator.serviceWorker.getRegistrations().then((registrations) => {
            registrations.forEach((registration) => {
              registration.active?.postMessage({ type: "SUPRASPACE_CLEAR_PRIVATE_DATA" });
            });
          }).catch(() => {});
        }
      }
      try {
        await withCrossTabRefreshLock(async () => {
          await apiClient.post("/api/auth/logout", undefined, {
            _skipAuthRefresh: true,
          } as any);
          setUser(null);
          setAccessToken(null);
          clearPersistedSession();
          setAuthIndeterminate(false);
        });
      } catch (error) {
        setNativePushSyncPaused(false);
        if (removedNativePush && typeof window !== "undefined") {
          window.dispatchEvent(new Event(NATIVE_PUSH_RESYNC_EVENT));
        }
        toast.error('Could not finish signing out. Check your connection and try again.');
        throw error;
      }
      setNativePushSyncPaused(false);
      router.push(options?.redirectUrl || "/sign-in");
    },
    [router, setAccessToken],
  );

  const value = useMemo(
    () => ({
      user,
      bootstrapProfile: !authIndeterminate && bootstrapProfile?.user === user
        ? bootstrapProfile
        : null,
      accessToken,
      isLoaded,
      isSignedIn: !!user,
      authIndeterminate,
      organizationId: user?.organizationId || null,
      organizationRole: user?.organizationRole || null,
      setAccessToken,
      setUser,
      getToken,
      signOut,
      refreshUser,
      signUpState,
      setSignUpState,
    }),
    [
      user,
      bootstrapProfile,
      accessToken,
      isLoaded,
      authIndeterminate,
      getToken,
      signOut,
      refreshUser,
      signUpState,
      setSignUpState,
    ],
  );

  useEffect(() => {
    refreshUser();

    // Register API failure listener.
    // The api-client only invokes this on a DEFINITIVE 401/403 rejection of
    // the refresh token itself, so acting on it here is always correct.
    apiClient.setOnAuthFailure(() => {
      const adopted = adoptNewerSharedSession(
        captureSessionSnapshot(accessTokenRef.current),
        setAccessToken,
      );
      if (adopted) {
        void refreshUser();
        return;
      }
      setUser(null);
      setAccessToken(null);
      clearPersistedSession();
      setAuthIndeterminate(false);
      const path = window.location.pathname;
      if (!isPublicRoute(path)) {
        router.push(signInRedirectUrl(path, window.location.search));
      }
    });

    const refreshIfNeeded = () => {
      if (!userRef.current && shouldSkipSignedOutSignInRefresh()) {
        return;
      }
      const token = readWindowAccessToken();
      if (!token || isJwtExpired(token, 120_000)) {
        void refreshUser();
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshIfNeeded();
    };
    const onOnline = () => refreshIfNeeded();
    const onStorage = (event: StorageEvent) => {
      if (event.key !== AUTH_SYNC_STORAGE_KEY) return;
      const latest = readPersistedAccessToken();
      // Another tab already wrote this value. Adopting it must not write
      // `suprah_auth_sync` again or the two tabs ping-pong forever.
      if (latest === accessTokenRef.current) return;
      adoptRemoteAccessToken(latest);
      accessTokenRef.current = latest;
      setAccessTokenState(latest);
      if (!latest) setUser(null);
    };
    window.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    window.addEventListener("storage", onStorage);
    const intervalId = window.setInterval(refreshIfNeeded, 10 * 60 * 1000);

    return () => {
      window.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("storage", onStorage);
      window.clearInterval(intervalId);
    };
  }, [refreshUser, setAccessToken, router]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// --- SHADOW HOOKS (Compatibility Layer) ---

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");

  return {
    isLoaded: context.isLoaded,
    isSignedIn: context.isSignedIn,
    authIndeterminate: context.authIndeterminate,
    bootstrapProfile: context.bootstrapProfile,
    userId: context.user?._id || null,
    orgId: context.organizationId,
    orgRole: context.organizationRole,
    getToken: context.getToken,
    signOut: context.signOut,
    refreshUser: context.refreshUser,
  };
}

export function useUser() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useUser must be used within an AuthProvider");

  // Standardized User object structure
  const userProxy = context.user
    ? {
      id: context.user._id,
      primaryEmailAddress: { emailAddress: context.user.email },
      emailAddresses: [{ emailAddress: context.user.email }],
      fullName: context.user.name,
      firstName:
        context.user.firstName || context.user.name?.split(" ")[0] || "",
      lastName:
        context.user.lastName ||
        context.user.name?.split(" ").slice(1).join(" ") ||
        "",
      imageUrl:
        context.user.avatar ||
        context.user.avatarUrl ||
        "/placeholder-avatar.png",
      role: context.user.role,
      onboardingCompleted: context.user.onboardingCompleted,
      theme: context.user.theme,
      publicMetadata: {},
      unsafeMetadata: {},
      update: async (data: UpdateProfileRequest) => {
        const res = await apiClient.patch("/api/users/me", data);
        context.refreshUser();
        return res.data;
      },
    }
    : null;

  return {
    isLoaded: context.isLoaded,
    isSignedIn: context.isSignedIn,
    user: userProxy,
  };
}

export function useAuthActions() {
  const context = useContext(AuthContext);
  const router = useRouter();
  if (!context)
    throw new Error("useAuthActions must be used within an AuthProvider");

  return {
    signOut: context.signOut,
    refreshUser: context.refreshUser,
    openUserProfile: () => router.push("/profile"),
    user: context.user,
  };
}

/**
 * useSignUp - Shadow hook for multi-step registration (used in DriverAuthForm)
 */
export function useSignUp() {
  const context = useContext(AuthContext);
  if (!context)
    throw new Error("useSignUp must be used within an AuthProvider");

  const { signUpState, setSignUpState } = context;

  const signUp = {
    create: async (data: any) => {
      try {
        const response = await apiClient.post("/api/auth/register", {
          email: data.emailAddress,
          password: data.password,
          name:
            `${data.firstName || ""} ${data.lastName || ""}`.trim() ||
            data.emailAddress.split("@")[0],
          role: data.role || "customer",
          inviteToken: data.inviteToken,
          // Forward the dealership the customer selected so the backend can
          // link the new account to it (otherwise org-scoped features 403).
          organizationId: data.organizationId,
          dealershipSlug: data.dealershipSlug,
        });

        const token = extractAccessToken(response.data);
        const nextRefresh = extractRefreshToken(response.data);
        const userObj = response.data?.data?.user || response.data?.user;
        if (token) persistAuthenticatedSession(token, nextRefresh);

        if (token) {
          context?.setAccessToken(token);
          context?.setUser(userObj);
          return {
            status: "complete",
            createdSessionId: "local_session",
            targetUrl: userObj?.role === "driver" ? "/driver" : "/",
          };
        }

        const emailSent = response.data?.data?.emailSent !== false;
        setSignUpState({
          emailAddress: data.emailAddress,
          firstName: data.firstName,
          lastName: data.lastName,
          status: "needs_verification",
        });

        if (!emailSent) {
          toast.warning("Account created! We couldn't send the verification email — tap \"Resend Code\" on the next screen.");
        }

        return { status: "needs_verification" };
      } catch (e: any) {
        throw {
          errors: [
            { longMessage: userErrorMessage(e, "create your account") },
          ],
        };
      }
    },
    prepareEmailAddressVerification: async (params: any) => {
      try {
        const emailToVerify = params?.email || signUpState.emailAddress;
        await apiClient.post("/api/auth/resend-otp", { email: emailToVerify });
        return { status: "pending" };
      } catch (e: any) {
        throw {
          errors: [
            {
              longMessage: userErrorMessage(e, "send a new verification code"),
            },
          ],
        };
      }
    },
    attemptEmailAddressVerification: async (params: any) => {
      try {
        // Use provided email or fallback to state
        const emailToVerify = params.email || signUpState.emailAddress;

        const response = await apiClient.post("/api/auth/verify-email", {
          email: emailToVerify,
          otp: params.code,
        });

        const token = extractAccessToken(response.data);
        const nextRefresh = extractRefreshToken(response.data);
        const userObj = response.data?.data?.user || response.data?.user;
        if (token) persistAuthenticatedSession(token, nextRefresh);

        if (token) {
          context?.setAccessToken(token);
          context?.setUser(userObj);
          return { status: "complete", createdSessionId: "local_session" };
        }
        return { status: "failed" };
      } catch (e: any) {
        throw {
          errors: [
            { longMessage: userErrorMessage(e, "verify your email") },
          ],
        };
      }
    },
  };

  return {
    isLoaded: true,
    signUp,
    signUpState,
    setActive: async (params: any) => {
      // In our case, setActive is handled by setAccessToken and setUser in context
      // This is just to satisfy the API
      return;
    },
  };
}

/**
 * useSignIn - Shadow hook for standard login
 */
export function useSignIn() {
  const context = useContext(AuthContext);

  const signIn = {
    create: async (data: any) => {
      return withCrossTabRefreshLock(async () => {
        try {
          const response = await apiClient.post(
            "/api/auth/login",
            {
              email: data.identifier,
              password: data.password,
            },
            { _skipAuthRefresh: true } as any,
          );

          const token = extractAccessToken(response.data);
          const nextRefresh = extractRefreshToken(response.data);
          const userObj = response.data?.data?.user || response.data?.user;
          if (token) persistAuthenticatedSession(token, nextRefresh);

          if (token) {
            context?.setAccessToken(token);
            context?.setUser(userObj);

            let targetUrl = "/";
            if (userObj?.role === "customer") targetUrl = "/customer";
            else if (userObj?.role === "driver") targetUrl = "/driver";
            else if (userObj?.role === "super_admin")
              targetUrl = "/admin/dashboard";

            return {
              status: "complete",
              createdSessionId: "local_session",
              targetUrl,
            };
          }
          return { status: "needs_upgrade", factor: "password" };
        } catch (e: any) {
          if (e.response?.data?.message === "LEGACY_USER_UPGRADE_REQUIRED") {
            return { status: "needs_upgrade", factor: "otp" };
          }
          throw {
            errors: [
              { longMessage: userErrorMessage(e, "sign you in") },
            ],
          };
        }
      });
    },
  };

  return {
    isLoaded: true,
    signIn,
    setActive: async () => { },
  };
}
