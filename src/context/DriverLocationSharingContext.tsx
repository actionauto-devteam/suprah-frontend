"use client";

import * as React from "react";
import { apiClient } from "@/lib/api-client";
import { sharedGet } from "@/lib/shared-get";
import { initializeSocket } from "@/lib/socket.client";
import { useAuth, useUser } from "@/providers/AuthProvider";
import type { DriverStatus } from "@/types/driver-tracking";
import { ACTIVE_LOAD_STATUSES as SHARED_ACTIVE_LOAD_STATUSES, GPS_TRACKING_LOAD_STATUSES } from "@/lib/load-status";
import { geolocation } from "@/lib/geolocation";
import { isNativeApp } from "@/lib/native-app";
import { locationBlockedMessage } from "@/lib/driver-location-messages";
import {
  NATIVE_LOCATION_DISCLOSURE_DECLINED,
  requestNativeLocationDisclosure,
} from "@/lib/native-location-disclosure";

const HEARTBEAT_INTERVAL_MS = 15_000;
// Another open tab sent a GPS update this recently: skip this tab's duplicate.
const OTHER_TAB_GPS_WINDOW_MS = 10_000;
const POSITION_SEND_THROTTLE_MS = 5_000;
const LOAD_STATE_POLL_MS = 15_000;

const STATUS_KEY_PREFIX = "driver-gps-sharing-status";
const MANUAL_ENABLED_KEY_PREFIX = "driver-gps-sharing-enabled";

const ACTIVE_LOAD_STATUSES = new Set<string>(SHARED_ACTIVE_LOAD_STATUSES);

// Assignment alone does not create a live-GPS tracking relationship.
// Exact/required GPS starts only after the driver explicitly accepts the load.
const GPS_REQUIRED_LOAD_STATUSES = new Set<string>(GPS_TRACKING_LOAD_STATUSES);

interface DriverLocationSharingContextValue {
  isSharing: boolean;
  isStarting: boolean;
  shareStatus: DriverStatus;
  setShareStatus: (status: DriverStatus) => void;
  lastShareAt: string | null;
  lastCoords: { lat: number; lng: number; recordedAt?: number; accuracy?: number } | null;
  shareError: string | null;
  hasActiveLoad: boolean;
  isLocationRequired: boolean;
  locationRequirementReason: "active_load" | "dispatch_retained_load" | null;
  isLoadPolicyResolved: boolean;
  locationPermissionState: "unknown" | "prompt" | "granted" | "denied" | "unsupported";
  isLocationAccessBlocked: boolean;
  isRecoveringLocationAccess: boolean;
  startSharing: () => void;
  stopSharing: () => Promise<void>;
}

const DriverLocationSharingContext =
  React.createContext<DriverLocationSharingContextValue | null>(null);

function storageKey(prefix: string, userId?: string | null) {
  return `${prefix}:${userId || "unknown"}`;
}

function isShareableStatus(value: string | null): value is DriverStatus {
  return (
    value === "on-route" ||
    value === "idle" ||
    value === "on-break" ||
    value === "waiting"
  );
}

export function DriverLocationSharingProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { getToken, isSignedIn } = useAuth();
  const { user } = useUser();
  const userId = user?.id ?? null;

  const [sharingEnabled, setSharingEnabled] = React.useState(false);
  const [manualSharingEnabled, setManualSharingEnabled] =
    React.useState(false);
  const [hasActiveLoad, setHasActiveLoad] = React.useState(false);
  const [hasGpsRequiredLoad, setHasGpsRequiredLoad] =
    React.useState(false);
  const [isLoadPolicyResolved, setIsLoadPolicyResolved] =
    React.useState(false);
  const [isSharing, setIsSharing] = React.useState(false);
  const [isStarting, setIsStarting] = React.useState(false);
  const [shareStatus, setShareStatusState] =
    React.useState<DriverStatus>("idle");
  const [lastShareAt, setLastShareAt] = React.useState<string | null>(null);
  const [lastCoords, setLastCoords] = React.useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [shareError, setShareError] = React.useState<string | null>(null);
  const [locationPermissionState, setLocationPermissionState] = React.useState<
    "unknown" | "prompt" | "granted" | "denied" | "unsupported"
  >("unknown");
  const [isRecoveringLocationAccess, setIsRecoveringLocationAccess] =
    React.useState(false);
  const [operationalStatus, setOperationalStatus] = React.useState<
    "active" | "on_leave" | "maintenance"
  >("active");
  const [emergencyReleaseActive, setEmergencyReleaseActive] =
    React.useState(false);
  const [dispatchRetainedGpsRequired, setDispatchRetainedGpsRequired] =
    React.useState(false);

  const watchIdRef = React.useRef<number | null>(null);
  const heartbeatTimerRef = React.useRef<number | null>(null);
  const lastCoordsRef = React.useRef<{ lat: number; lng: number; recordedAt?: number; accuracy?: number } | null>(null);
  const lastPositionSendRef = React.useRef(0);
  const statusRef = React.useRef<DriverStatus>(shareStatus);
  const manualSharingEnabledRef = React.useRef(false);
  const hasActiveLoadRef = React.useRef(false);
  const hasGpsRequiredLoadRef = React.useRef(false);
  const sharingEnabledRef = React.useRef(false);
  const isSharingRef = React.useRef(false);
  const locationPermissionStateRef = React.useRef<
    "unknown" | "prompt" | "granted" | "denied" | "unsupported"
  >("unknown");
  const locationOfflineSignaledRef = React.useRef(false);
  const operationalStatusRef = React.useRef<"active" | "on_leave" | "maintenance">("active");
  const emergencyReleaseActiveRef = React.useRef(false);
  const dispatchRetainedGpsRequiredRef = React.useRef(false);
  const autoReloadTimerRef = React.useRef<number | null>(null);
  const mountedRef = React.useRef(true);
  // Only the newest load-state refresh may apply its result, so a slow older
  // response can't undo a newer one (for example right after Accept).
  const loadStateSeqRef = React.useRef(0);
  // The driver's current load ids, to ignore organization events about other loads.
  const knownLoadIdsRef = React.useRef<Set<string>>(new Set());

  React.useEffect(() => {
    statusRef.current = shareStatus;
  }, [shareStatus]);

  React.useEffect(() => {
    manualSharingEnabledRef.current = manualSharingEnabled;
  }, [manualSharingEnabled]);

  React.useEffect(() => {
    hasActiveLoadRef.current = hasActiveLoad;
  }, [hasActiveLoad]);

  React.useEffect(() => {
    hasGpsRequiredLoadRef.current = hasGpsRequiredLoad;
  }, [hasGpsRequiredLoad]);

  React.useEffect(() => {
    sharingEnabledRef.current = sharingEnabled;
  }, [sharingEnabled]);

  React.useEffect(() => {
    isSharingRef.current = isSharing;
  }, [isSharing]);

  React.useEffect(() => {
    locationPermissionStateRef.current = locationPermissionState;
  }, [locationPermissionState]);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const isLocationEnforcementRequired = React.useCallback(() =>
    hasGpsRequiredLoadRef.current &&
    !emergencyReleaseActiveRef.current &&
    (operationalStatusRef.current === "active" ||
      dispatchRetainedGpsRequiredRef.current), []);

  const persistManualSharing = React.useCallback(
    (enabled: boolean) => {
      manualSharingEnabledRef.current = enabled;
      setManualSharingEnabled(enabled);

      if (typeof window !== "undefined") {
        localStorage.setItem(
          storageKey(MANUAL_ENABLED_KEY_PREFIX, userId),
          enabled ? "true" : "false",
        );
      }
    },
    [userId],
  );

  // Several open tabs would each send the same GPS updates. Tabs tell each
  // other when they send; a tab skips its own update if another tab just sent
  // one with the same activity. At least one tab (whichever is active) keeps sending.
  const otherTabSentRef = React.useRef<{ at: number; status: DriverStatus | null }>({ at: 0, status: null });
  const gpsTabChannelRef = React.useRef<BroadcastChannel | null>(null);
  React.useEffect(() => {
    if (!isSignedIn || !userId || typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(`suprah-driver-gps:${userId}`);
    channel.onmessage = (event: MessageEvent) => {
      if (event.data?.type === "sent") {
        otherTabSentRef.current = { at: Date.now(), status: event.data.status ?? null };
      }
    };
    gpsTabChannelRef.current = channel;
    return () => {
      channel.close();
      gpsTabChannelRef.current = null;
    };
  }, [isSignedIn, userId]);

  const postLocation = React.useCallback(
    async (
      coords: { lat: number; lng: number; recordedAt?: number; accuracy?: number },
      status: DriverStatus,
    ) => {
      if (!isSignedIn) return;
      if (!coords.recordedAt || Date.now() - coords.recordedAt > 60_000) {
        throw new Error("Waiting for your phone to find your location. Keep this page open with location turned on.");
      }
      const otherTab = otherTabSentRef.current;
      if (Date.now() - otherTab.at < OTHER_TAB_GPS_WINDOW_MS && otherTab.status === status) {
        return;
      }

      const token = await getToken();
      if (!token) throw new Error("Your sign-in has expired, so your location wasn't shared. Sign in again to keep sharing it with Dispatch.");

      const response = await apiClient.post(
        "/api/driver-tracking/heartbeat",
        {
          lat: coords.lat,
          lng: coords.lng,
          locationRecordedAt: new Date(coords.recordedAt).toISOString(),
          accuracy: coords.accuracy,
          status,
          // Distinguish explicit no-load Manual GPS from automatic tracking
          // required by an Accepted/Picked Up/In-Transit relationship.
          manualSharingEnabled: manualSharingEnabledRef.current,
        },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (response.data?.data?.locationAccepted === false) {
        throw new Error("Your location couldn't be saved. Refresh the page and try again.");
      }
      gpsTabChannelRef.current?.postMessage({ type: "sent", status });
    },
    [getToken, isSignedIn],
  );

  const sendHeartbeat = React.useCallback(
    async (
      coords: { lat: number; lng: number; recordedAt?: number; accuracy?: number },
      statusOverride?: DriverStatus,
    ) => {
      const nextStatus = statusOverride ?? statusRef.current;

      // Once browser/device location access has been lost, never reuse the
      // driver's last known coordinates/status. This applies with or without
      // an active load so Driver Tracker cannot keep showing a stale
      // Idle/Waiting/On Break/On Route state.
      if (
        locationOfflineSignaledRef.current &&
        nextStatus !== "offline"
      ) {
        return;
      }

      await postLocation(coords, nextStatus);

      if (!mountedRef.current) return;

      const shouldRemainEnabled =
        isLocationEnforcementRequired() ||
        manualSharingEnabledRef.current;

      setLastShareAt(new Date().toLocaleTimeString());
      setShareError(null);
      setSharingEnabled(shouldRemainEnabled);
      setIsSharing(shouldRemainEnabled);
      setIsStarting(false);
    },
    [isLocationEnforcementRequired, postLocation],
  );

  const sendOfflineHeartbeat = React.useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) return;

      const response = await apiClient.post(
        "/api/driver-tracking/location-offline",
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      );

      if (mountedRef.current) {
        setLastShareAt(new Date().toLocaleTimeString());
        setIsSharing(false);
        setIsStarting(false);
      }

      return response.data?.data;
    } catch (error: any) {
      if (mountedRef.current) {
        setShareError(
          error?.response?.data?.message ||
            error?.message ||
            "Failed to update GPS sharing state",
        );
      }
      return undefined;
    }
  }, [getToken]);

  const signalLocationPermissionOffline = React.useCallback(() => {
    if (locationOfflineSignaledRef.current) {
      return;
    }

    locationOfflineSignaledRef.current = true;
    setIsSharing(false);
    setIsStarting(false);
    setSharingEnabled(false);

    // Publish GPS-off independently from Live/Dispatch Status. The backend
    // decides whether the 10-minute monitoring policy is required. On Leave /
    // In Shop stay optional unless Dispatch explicitly kept loads assigned and
    // required GPS for those retained loads.
    void sendOfflineHeartbeat().catch(() => {
      // sendOfflineHeartbeat already exposes a user-facing error.
    });
  }, [sendOfflineHeartbeat]);

  const setShareStatus = React.useCallback(
    (status: DriverStatus) => {
      if (status === "offline") return;

      setShareStatusState(status);
      statusRef.current = status;

      if (typeof window !== "undefined") {
        localStorage.setItem(
          storageKey(STATUS_KEY_PREFIX, userId),
          status,
        );
      }

      if (lastCoordsRef.current && sharingEnabledRef.current) {
        void sendHeartbeat(lastCoordsRef.current, status).catch(
          (error: any) => {
            if (mountedRef.current) {
              setShareError(
                error?.response?.data?.message ||
                  error?.message ||
                  "Failed to update driver status",
              );
            }
          },
        );
      }
    },
    [sendHeartbeat, userId],
  );

  const applyLoadPolicy = React.useCallback(
    async (
      nextHasActiveLoad: boolean,
      nextHasGpsRequiredLoad: boolean,
      nextDispatchRetainedGpsRequired = false,
    ) => {
      const previousHasGpsRequiredLoad =
        hasGpsRequiredLoadRef.current;

      hasActiveLoadRef.current = nextHasActiveLoad;
      setHasActiveLoad(nextHasActiveLoad);

      hasGpsRequiredLoadRef.current = nextHasGpsRequiredLoad;
      setHasGpsRequiredLoad(nextHasGpsRequiredLoad);

      dispatchRetainedGpsRequiredRef.current =
        nextDispatchRetainedGpsRequired;
      setDispatchRetainedGpsRequired(nextDispatchRetainedGpsRequired);

      const operationallyActive =
        operationalStatusRef.current === "active";
      // On Leave / In Shop remain optional by default. If Dispatch explicitly
      // kept active loads assigned AND required GPS, that retained-load policy
      // becomes the only off-duty exception and uses the same proven forced-GPS
      // lifecycle as Active + active-load tracking.
      if (!operationallyActive) {
        if (nextHasGpsRequiredLoad && nextDispatchRetainedGpsRequired) {
          setShareError(null);
          setSharingEnabled(true);
          if (!isSharingRef.current) setIsStarting(true);
          return;
        }

        const shouldShareManually = manualSharingEnabledRef.current;
        setSharingEnabled(shouldShareManually);

        if (shouldShareManually) {
          if (!isSharingRef.current) setIsStarting(true);
          return;
        }

        if (isSharingRef.current || sharingEnabledRef.current) {
          await sendOfflineHeartbeat().catch(() => {});
        }

        setIsStarting(false);
        setIsSharing(false);
        return;
      }

      if (nextHasGpsRequiredLoad) {
        // GPS becomes automatic only after acceptance. "Assigned" remains an
        // active operational Load, but it does not force GPS before the driver
        // explicitly accepts it. During an emergency release, keep GPS running
        // when available but remove the blocking/forced-permission requirement.
        setShareError(null);
        setSharingEnabled(true);
        if (!isSharingRef.current) setIsStarting(true);
        return;
      }

      const shouldShareManually = manualSharingEnabledRef.current;
      setSharingEnabled(shouldShareManually);

      if (shouldShareManually) {
        if (!isSharingRef.current) setIsStarting(true);
        return;
      }

      if (
        previousHasGpsRequiredLoad ||
        isSharingRef.current ||
        sharingEnabledRef.current
      ) {
        await sendOfflineHeartbeat();
      }

      setIsStarting(false);
      setIsSharing(false);
    },
    [sendOfflineHeartbeat],
  );

  const refreshActiveLoadState = React.useCallback(async () => {
    if (!isSignedIn) return;
    const seq = ++loadStateSeqRef.current;

    try {
      const token = await getToken();
      if (!token) return;

      const [loadsResponse, profileResponse, requestResponse] = await Promise.all([
        // Only current loads are needed to decide the GPS requirement.
        apiClient.get("/api/driver-tracking/my-loads?view=active", {
          headers: { Authorization: `Bearer ${token}` },
        }),
        // Shared with the Driver Page and the work-availability check when they
        // load at the same moment (lib/shared-get.ts).
        sharedGet("/api/driver-profile", token),
        sharedGet("/api/driver-profile/status-requests/my-current", token).catch(() => null),
      ]);

      if (seq !== loadStateSeqRef.current) return;

      const data = loadsResponse.data?.data;
      const loads = Array.isArray(data)
        ? data
        : Array.isArray(data?.loads)
          ? data.loads
          : [];
      knownLoadIdsRef.current = new Set(
        loads.map((load: { _id?: unknown }) => String(load?._id ?? "")).filter(Boolean),
      );

      const nextHasActiveLoad = loads.some((load: any) =>
        ACTIVE_LOAD_STATUSES.has(String(load?.status)),
      );
      const nextHasGpsRequiredLoad = loads.some((load: any) =>
        GPS_REQUIRED_LOAD_STATUSES.has(String(load?.status)),
      );
      const nextDispatchRetainedGpsRequired = loads.some(
        (load: any) =>
          GPS_REQUIRED_LOAD_STATUSES.has(String(load?.status)) &&
          load?.dispatchGpsRequired === true,
      );

      const rawOperationalStatus = profileResponse.data?.data?.operationalStatus;
      const nextOperationalStatus =
        rawOperationalStatus === "on_leave" || rawOperationalStatus === "maintenance"
          ? rawOperationalStatus
          : "active";
      const currentRequest = requestResponse?.data?.data ?? null;
      const nextEmergencyReleaseActive = Boolean(
        currentRequest?.priority === "emergency" &&
          ["pending", "approved_awaiting_reassignment"].includes(currentRequest?.status),
      );

      operationalStatusRef.current = nextOperationalStatus;
      emergencyReleaseActiveRef.current = nextEmergencyReleaseActive;
      setOperationalStatus(nextOperationalStatus);
      setEmergencyReleaseActive(nextEmergencyReleaseActive);

      await applyLoadPolicy(
        nextHasActiveLoad,
        nextHasGpsRequiredLoad,
        nextDispatchRetainedGpsRequired,
      );

      if (mountedRef.current) setIsLoadPolicyResolved(true);
    } catch (error: any) {
      if (seq !== loadStateSeqRef.current) return;
      if (mountedRef.current && isLocationEnforcementRequired()) {
        setShareError(
          error?.response?.data?.message ||
            error?.message ||
            "Unable to verify load/status policy. Required GPS tracking remains active.",
        );
      }
    }
  }, [applyLoadPolicy, getToken, isSignedIn, isLocationEnforcementRequired]);

  const startSharing = React.useCallback(() => {
    if (!navigator.geolocation) {
      setLocationPermissionState("unsupported");
      setShareError("This device can't share its location.");
      setIsSharing(false);
      setIsStarting(false);
      return;
    }

    // Manual GPS is allowed whenever GPS is not being forced by the standard
    // Active + active-load policy. This includes On Leave and In Shop.
    if (!isLocationEnforcementRequired()) {
      persistManualSharing(true);
    }

    locationOfflineSignaledRef.current = false;
    setShareError(null);
    setIsSharing(false);
    setIsStarting(true);
    void requestNativeLocationDisclosure(userId).then((accepted) => {
      if (!accepted) {
        setIsStarting(false);
        setShareError(NATIVE_LOCATION_DISCLOSURE_DECLINED);
        return;
      }
      setSharingEnabled(true);
    });
  }, [isLocationEnforcementRequired, persistManualSharing, userId]);

  const stopSharing = React.useCallback(async () => {
    if (isLocationEnforcementRequired()) {
      setShareError(
        dispatchRetainedGpsRequiredRef.current &&
          operationalStatusRef.current !== "active"
          ? "You can't turn off location yet. Dispatch kept a load with you and needs your location until that load is finished."
          : "You can't turn off location while you have an accepted load. It turns off by itself after delivery.",
      );
      setSharingEnabled(true);
      return;
    }

    persistManualSharing(false);
    setSharingEnabled(false);
    setIsStarting(false);
    setIsSharing(false);
    await sendOfflineHeartbeat();
  }, [isLocationEnforcementRequired, persistManualSharing, sendOfflineHeartbeat]);

  // Restore the driver's operational status + their manual no-load GPS choice,
  // then let the current load state decide whether that choice can be overridden.
  React.useEffect(() => {
    if (!isSignedIn || !userId || typeof window === "undefined") return;

    const storedStatus = localStorage.getItem(
      storageKey(STATUS_KEY_PREFIX, userId),
    );
    if (isShareableStatus(storedStatus)) {
      setShareStatusState(storedStatus);
      statusRef.current = storedStatus;
    }

    const storedManual =
      localStorage.getItem(
        storageKey(MANUAL_ENABLED_KEY_PREFIX, userId),
      ) === "true";

    manualSharingEnabledRef.current = storedManual;
    setManualSharingEnabled(storedManual);

    void refreshActiveLoadState();
  }, [isSignedIn, refreshActiveLoadState, userId]);

  // React immediately to dispatcher assignment/reassignment and driver-side
  // load lifecycle changes. Polling remains as a fallback for missed sockets.
  React.useEffect(() => {
    if (!isSignedIn) return;

    let cancelled = false;
    let interval: number | null = null;
    let socket: ReturnType<typeof initializeSocket> | null = null;

    const handleLoadsUpdated = () => {
      if (!cancelled) void refreshActiveLoadState();
    };
    // Organization-wide load events: refresh only for this driver's own loads.
    // New assignments reach the driver directly as "driver:loads_updated".
    const handleOrgLoadChange = (payload?: { loadId?: unknown }) => {
      const loadId = String(payload?.loadId ?? "");
      if (loadId && knownLoadIdsRef.current.has(loadId)) handleLoadsUpdated();
    };
    // Fallback polling only while the page is visible; catch up on return.
    const pollIfVisible = () => {
      if (document.visibilityState === "visible") handleLoadsUpdated();
    };
    document.addEventListener("visibilitychange", pollIfVisible);

    const connect = async () => {
      try {
        const token = await getToken();
        if (!token || cancelled) return;

        socket = initializeSocket(token);
        socket.on("driver:loads_updated", handleLoadsUpdated);
        socket.on("load:change", handleOrgLoadChange);
        socket.on("driver:operational_status_updated", handleLoadsUpdated);
        socket.on("driver:status_request_updated", handleLoadsUpdated);

        interval = window.setInterval(
          pollIfVisible,
          LOAD_STATE_POLL_MS,
        );
      } catch {
        interval = window.setInterval(
          pollIfVisible,
          LOAD_STATE_POLL_MS,
        );
      }
    };

    void connect();

    return () => {
      cancelled = true;
      if (interval !== null) window.clearInterval(interval);
      document.removeEventListener("visibilitychange", pollIfVisible);
      socket?.off("driver:loads_updated", handleLoadsUpdated);
      socket?.off("load:change", handleOrgLoadChange);
      socket?.off("driver:operational_status_updated", handleLoadsUpdated);
      socket?.off("driver:status_request_updated", handleLoadsUpdated);
    };
  }, [getToken, isSignedIn, refreshActiveLoadState]);

  const clearLocationRecoveryReload = React.useCallback(() => {
    if (
      typeof window !== "undefined" &&
      autoReloadTimerRef.current !== null
    ) {
      window.clearTimeout(autoReloadTimerRef.current);
      autoReloadTimerRef.current = null;
    }

    if (typeof window !== "undefined") {
      sessionStorage.removeItem(
        "driver-location-permission-auto-reload",
      );
    }
  }, []);

  const scheduleLocationRecoveryReload = React.useCallback(() => {
    if (
      typeof window === "undefined" ||
      !isLocationEnforcementRequired()
    ) {
      return;
    }

    const guardKey =
      "driver-location-permission-auto-reload";

    if (sessionStorage.getItem(guardKey) === "pending") {
      return;
    }

    sessionStorage.setItem(guardKey, "pending");

    if (autoReloadTimerRef.current !== null) {
      window.clearTimeout(autoReloadTimerRef.current);
    }

    // Reload is a fallback only. Give the browser a short opportunity to
    // activate the restored permission and return a live GPS fix first.
    autoReloadTimerRef.current = window.setTimeout(() => {
      window.location.reload();
    }, 2_500);
  }, [isLocationEnforcementRequired]);

  const recoverFromRestoredLocationPermission = React.useCallback(() => {
    const wasDenied =
      locationPermissionStateRef.current === "denied";

    locationPermissionStateRef.current = "granted";
    setLocationPermissionState("granted");

    const shouldResumeSharing =
      isLocationEnforcementRequired() ||
      manualSharingEnabledRef.current;

    // Prompt -> Granted does not need special recovery. If a previously denied
    // no-load driver had manually enabled GPS, restore that live sharing too.
    if (!wasDenied || !shouldResumeSharing) {
      setIsRecoveringLocationAccess(false);
      clearLocationRecoveryReload();
      return;
    }

    setShareError(null);
    setIsRecoveringLocationAccess(true);
    setIsStarting(true);

    // First try to recover WITHOUT reloading the page.
    geolocation.getCurrentPosition(
      (position) => {
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          recordedAt: position.timestamp,
          accuracy: position.coords.accuracy,
        };

        lastCoordsRef.current = coords;
        locationOfflineSignaledRef.current = false;
        setLastCoords(coords);
        locationPermissionStateRef.current = "granted";
        setLocationPermissionState("granted");

        clearLocationRecoveryReload();

        void sendHeartbeat(coords)
          .then(() => {
            if (!mountedRef.current) return;
            setIsRecoveringLocationAccess(false);
            setIsStarting(false);
            setIsSharing(true);
            setShareError(null);
          })
          .catch((error: any) => {
            if (!mountedRef.current) return;

            setShareError(
              error?.response?.data?.message ||
                error?.message ||
                (hasGpsRequiredLoadRef.current
                  ? "GPS is reconnecting. The Driver Portal may refresh once to apply location access."
                  : "GPS could not reconnect after location access was restored."),
            );

            // Automatic reload remains an active-load enforcement fallback.
            if (isLocationEnforcementRequired()) {
              scheduleLocationRecoveryReload();
            } else {
              setIsRecoveringLocationAccess(false);
              setIsStarting(false);
            }
          });
      },
      (error) => {
        if (!mountedRef.current) return;

        setShareError(
          error.message ||
            "Location access was restored but GPS could not reconnect yet.",
        );

        // No-load manual sharing should never force a page reload.
        if (isLocationEnforcementRequired()) {
          scheduleLocationRecoveryReload();
        } else {
          setIsRecoveringLocationAccess(false);
          setIsStarting(false);
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 2_000,
      },
    );
  }, [
    clearLocationRecoveryReload,
    scheduleLocationRecoveryReload,
    sendHeartbeat,
    isLocationEnforcementRequired,
  ]);

  // After a successful non-reload recovery (or after the refreshed page
  // mounts with working location), clear the reload guard so a completely new
  // future permission incident can use the fallback again.
  React.useEffect(() => {
    if (
      !(
        hasGpsRequiredLoad &&
        operationalStatus === "active" &&
        !emergencyReleaseActive
      ) ||
      locationPermissionState !== "granted" ||
      isRecoveringLocationAccess
    ) {
      return;
    }

    clearLocationRecoveryReload();
  }, [
    clearLocationRecoveryReload,
    hasGpsRequiredLoad,
    operationalStatus,
    emergencyReleaseActive,
    isRecoveringLocationAccess,
    locationPermissionState,
  ]);

  React.useEffect(() => {
    if (!sharingEnabled || !isSignedIn) return;

    if (!navigator.geolocation) {
      setLocationPermissionState("unsupported");
      setShareError(
        isLocationEnforcementRequired()
          ? dispatchRetainedGpsRequiredRef.current &&
              operationalStatusRef.current !== "active"
            ? "This device can't share its location. Dispatch kept a load with you, so use a phone or browser with location (GPS)."
            : "This device can't share its location. You have an accepted load, so use a phone or browser with location (GPS)."
          : "This device can't share its location.",
      );
      setSharingEnabled(false);
      setIsStarting(false);
      setIsSharing(false);
      return;
    }

    let cancelled = false;

    const reportPosition = (
      position: GeolocationPosition,
      force = false,
    ) => {
      if (cancelled) return;

      if (
        locationPermissionStateRef.current === "denied" ||
        locationOfflineSignaledRef.current
      ) {
        return;
      }

      const coords = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
          recordedAt: position.timestamp,
          accuracy: position.coords.accuracy,
      };
      lastCoordsRef.current = coords;
      locationOfflineSignaledRef.current = false;

      if (mountedRef.current) {
        setLastCoords(coords);
        locationPermissionStateRef.current = "granted";
        setLocationPermissionState("granted");
        setIsRecoveringLocationAccess(false);
        clearLocationRecoveryReload();
      }

      const now = Date.now();
      if (
        !force &&
        now - lastPositionSendRef.current <
          POSITION_SEND_THROTTLE_MS
      ) {
        return;
      }
      lastPositionSendRef.current = now;

      void sendHeartbeat(coords).catch((error: any) => {
        if (!cancelled && mountedRef.current) {
          setIsSharing(false);
          setIsStarting(true);
          setShareError(
            error?.response?.data?.message ||
              error?.message ||
              "Your location couldn't be sent. Check your internet connection. We'll keep trying.",
          );
        }
      });
    };

    const handleGeoError = (
      error: GeolocationPositionError,
    ) => {
      if (cancelled || !mountedRef.current) return;

      setIsSharing(false);
      setIsStarting(false);

      if (error.code === error.PERMISSION_DENIED) {
        locationPermissionStateRef.current = "denied";
        setLocationPermissionState("denied");
        setIsRecoveringLocationAccess(false);

        signalLocationPermissionOffline();

        setShareError(
          locationBlockedMessage(
            isLocationEnforcementRequired()
              ? dispatchRetainedGpsRequiredRef.current &&
                  operationalStatusRef.current !== "active"
                ? "retained"
                : "accepted"
              : "optional",
          ),
        );
        return;
      }

      setShareError(
        error.code === error.TIMEOUT
          ? "Finding your location is taking longer than usual. Check that location (GPS) is on, and move somewhere with a clearer view of the sky. We'll keep trying."
          : error.code === error.POSITION_UNAVAILABLE
            ? "Your phone can't find your location right now. Check that location (GPS) is on in your phone's settings. We'll keep trying."
            : `We couldn't read your location. Check that location is turned on for ${isNativeApp() ? "the Suprah AI app" : "this site"}. We'll keep trying.`,
      );
    };

    const refreshWhenVisible = () => {
      if (cancelled || document.visibilityState !== "visible" || !navigator.onLine) return;

      geolocation.getCurrentPosition(
        (position) => reportPosition(position, true),
        handleGeoError,
        {
          enableHighAccuracy: true,
          maximumAge: 10_000,
          timeout: 15_000,
        },
      );
    };

    const beginSharing = () => {
      if (cancelled) return;
      geolocation.getCurrentPosition(
        (position) => reportPosition(position, true),
        handleGeoError,
        {
          enableHighAccuracy: true,
          maximumAge: 5_000,
          timeout: 15_000,
        },
      );

      watchIdRef.current =
        geolocation.watchPosition(
          (position) => reportPosition(position),
          handleGeoError,
          {
            enableHighAccuracy: true,
            maximumAge: 5_000,
            timeout: 20_000,
          },
        );

      // A heartbeat must acquire GPS; replaying lastCoords would falsely refresh map presence.
      heartbeatTimerRef.current = window.setInterval(refreshWhenVisible, HEARTBEAT_INTERVAL_MS);

      document.addEventListener(
        "visibilitychange",
        refreshWhenVisible,
      );
      window.addEventListener("focus", refreshWhenVisible);
      window.addEventListener("online", refreshWhenVisible);
    };

    let permissionStatus: PermissionStatus | null = null;
    const handlePermissionChange = () => {
      if (!permissionStatus) return;

      if (permissionStatus.state === "granted") {
        const previousPermissionState =
          locationPermissionStateRef.current;

        recoverFromRestoredLocationPermission();

        // Prompt -> Granted does not need recovery/reload logic.
        if (previousPermissionState !== "denied") {
          setShareError(null);
          setIsStarting(true);
          refreshWhenVisible();
        }
      } else if (permissionStatus.state === "denied") {
        locationPermissionStateRef.current = "denied";
        setLocationPermissionState("denied");
        setIsRecoveringLocationAccess(false);

        signalLocationPermissionOffline();

        setShareError(
          locationBlockedMessage(
            isLocationEnforcementRequired()
              ? dispatchRetainedGpsRequiredRef.current &&
                  operationalStatusRef.current !== "active"
                ? "retained"
                : "accepted"
              : "optional",
          ),
        );
      } else {
        locationPermissionStateRef.current =
          permissionStatus.state;
        setLocationPermissionState(permissionStatus.state);
      }
    };

    if ("permissions" in navigator) {
      void navigator.permissions
        .query({
          name: "geolocation" as PermissionName,
        })
        .then((permission) => {
          if (cancelled) return;
          permissionStatus = permission;
          locationPermissionStateRef.current = permission.state;
          setLocationPermissionState(permission.state);
          permission.addEventListener(
            "change",
            handlePermissionChange,
          );
        })
        .catch(() => {});
    }

    if (isNativeApp()) {
      void requestNativeLocationDisclosure(userId).then((accepted) => {
        if (cancelled) return;
        if (!accepted) {
          setShareError(NATIVE_LOCATION_DISCLOSURE_DECLINED);
          setIsStarting(false);
          setIsSharing(false);
          return;
        }
        beginSharing();
      });
    } else {
      beginSharing();
    }

    return () => {
      cancelled = true;

      document.removeEventListener(
        "visibilitychange",
        refreshWhenVisible,
      );
      window.removeEventListener("focus", refreshWhenVisible);
      window.removeEventListener("online", refreshWhenVisible);
      permissionStatus?.removeEventListener(
        "change",
        handlePermissionChange,
      );

      if (watchIdRef.current !== null) {
        geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }

      if (heartbeatTimerRef.current !== null) {
        window.clearInterval(heartbeatTimerRef.current);
        heartbeatTimerRef.current = null;
      }

      if (autoReloadTimerRef.current !== null) {
        window.clearTimeout(autoReloadTimerRef.current);
        autoReloadTimerRef.current = null;
      }
    };
  }, [
    clearLocationRecoveryReload,
    sharingEnabled,
    isSignedIn,
    recoverFromRestoredLocationPermission,
    sendHeartbeat,
    signalLocationPermissionOffline,
    isLocationEnforcementRequired,
    userId,
  ]);

  const value =
    React.useMemo<DriverLocationSharingContextValue>(
      () => ({
        isSharing,
        isStarting,
        shareStatus,
        setShareStatus,
        lastShareAt,
        lastCoords,
        shareError,
        hasActiveLoad,
        isLocationRequired:
          hasGpsRequiredLoad &&
          !emergencyReleaseActive &&
          (operationalStatus === "active" ||
            dispatchRetainedGpsRequired),
        locationRequirementReason:
          hasGpsRequiredLoad &&
          !emergencyReleaseActive &&
          operationalStatus === "active"
            ? "active_load"
            : hasGpsRequiredLoad &&
                !emergencyReleaseActive &&
                dispatchRetainedGpsRequired
              ? "dispatch_retained_load"
              : null,
        isLoadPolicyResolved,
        locationPermissionState,
        isLocationAccessBlocked:
          hasGpsRequiredLoad &&
          !emergencyReleaseActive &&
          (operationalStatus === "active" ||
            dispatchRetainedGpsRequired) &&
          (locationPermissionState !== "granted" ||
            isRecoveringLocationAccess),
        isRecoveringLocationAccess,
        startSharing,
        stopSharing,
      }),
      [
        isSharing,
        isStarting,
        shareStatus,
        setShareStatus,
        lastShareAt,
        lastCoords,
        shareError,
        hasActiveLoad,
        hasGpsRequiredLoad,
        operationalStatus,
        emergencyReleaseActive,
        dispatchRetainedGpsRequired,
        isLoadPolicyResolved,
        locationPermissionState,
        isRecoveringLocationAccess,
        startSharing,
        stopSharing,
      ],
    );

  return (
    <DriverLocationSharingContext.Provider value={value}>
      {children}
    </DriverLocationSharingContext.Provider>
  );
}

export function useDriverLocationSharing() {
  const context = React.useContext(
    DriverLocationSharingContext,
  );

  if (!context) {
    throw new Error(
      "useDriverLocationSharing must be used inside DriverLocationSharingProvider",
    );
  }

  return context;
}

export function useOptionalDriverLocationSharing() {
  return React.useContext(
    DriverLocationSharingContext,
  );
}