import { apiClient } from "@/lib/api-client";
import {
  clearNativePushSync,
  isNativePushRegistered,
  nativePushAppSource,
  NATIVE_IOS_BUNDLE_ID,
  nextNativePushSyncState,
  planNativePushRegistration,
  planNativePushUnregister,
  readApnsEnvironment,
  readNativePushSync,
  readNativePushToken,
  writeNativePushSync,
  writeNativePushToken,
  type ApnsEnvironment,
  type NativePushAppSource,
  type NativePushStorage,
} from "@/lib/native-push";

// Bumped on sign-out so an in-flight registration cannot rewrite the sync
// record after the server token has been deleted. Paused until the session
// is actually cleared, so a CRM-token reset during sign-out cannot POST the
// device token back onto the account that is leaving.
let epoch = 0;
let paused = false;

export function setNativePushSyncPaused(next: boolean): void {
  if (next) epoch += 1;
  paused = next;
}

export function bumpNativePushEpoch(): number {
  epoch += 1;
  return epoch;
}

export function nativePushEpoch(): number {
  return epoch;
}

function browserStorage(): NativePushStorage | null {
  if (typeof window === "undefined") return null;
  return window.localStorage;
}

function crmBearer(token: string) {
  return { headers: { Authorization: `Bearer ${token}` } };
}

export async function syncNativePushRegistration(input: {
  token: string;
  mainSignedIn: boolean;
  crmToken: string | null;
  environment?: ApnsEnvironment;
  appSource?: NativePushAppSource;
  bundleId?: string;
  storage?: NativePushStorage;
}): Promise<boolean> {
  const storage = input.storage ?? browserStorage();
  if (!storage || paused) return false;
  const seen = nativePushEpoch();
  const previous = readNativePushSync(storage);
  const appSource = input.appSource
    ?? (typeof window === "undefined" ? "main" : nativePushAppSource(window.location.hostname));
  const environment = input.environment
    ?? (typeof window === "undefined"
      ? undefined
      : readApnsEnvironment(window.__SUPRAH_APNS_ENVIRONMENT__));
  const requests = planNativePushRegistration({
    token: input.token,
    mainSignedIn: input.mainSignedIn,
    crmToken: input.crmToken,
    environment,
    appSource,
    bundleId: input.bundleId || NATIVE_IOS_BUNDLE_ID,
    synced: previous,
  });
  const succeeded: Array<"main" | "crm"> = [];
  await Promise.all(requests.map(async (request) => {
    if (paused || seen !== nativePushEpoch()) return;
    try {
      if (request.auth === "crm-bearer" && request.crmToken) {
        await apiClient.post(request.path, request.body, crmBearer(request.crmToken));
      } else {
        await apiClient.post(request.path, request.body);
      }
      // Sign-out may have deleted this token while the POST was in flight.
      if (paused || seen !== nativePushEpoch()) {
        await removeNativePushRequest(request);
        return;
      }
      succeeded.push(request.target);
    } catch (error) {
      console.warn("[NativePush] Registration failed", request.path, error);
    }
  }));
  if (paused || seen !== nativePushEpoch()) return false;
  const next = nextNativePushSyncState({
    token: input.token,
    mainSignedIn: input.mainSignedIn,
    crmToken: input.crmToken,
    previous,
    succeeded,
  });
  writeNativePushToken(storage, input.token);
  writeNativePushSync(storage, next);
  return isNativePushRegistered({
    token: input.token,
    mainSignedIn: input.mainSignedIn,
    crmToken: input.crmToken,
    synced: next,
  });
}

async function removeNativePushRequest(request: {
  path: string;
  body: unknown;
  auth: "session" | "crm-bearer";
  crmToken?: string;
}): Promise<void> {
  try {
    if (request.auth === "crm-bearer" && request.crmToken) {
      await apiClient.delete(request.path, {
        data: request.body,
        ...crmBearer(request.crmToken),
      });
    } else {
      await apiClient.delete(request.path, { data: request.body });
    }
  } catch (error) {
    console.warn("[NativePush] Unregister failed", request.path, error);
  }
}

export async function unregisterStoredNativePush(options?: {
  mainSignedIn?: boolean;
  storage?: NativePushStorage;
}): Promise<void> {
  const storage = options?.storage ?? browserStorage();
  if (!storage) return;
  const seen = bumpNativePushEpoch();
  const token = readNativePushToken(storage);
  const crmToken = storage.getItem("crm_token");
  const requests = planNativePushUnregister({
    token,
    mainSignedIn: options?.mainSignedIn ?? true,
    crmToken,
  });
  await Promise.all(requests.map((request) => removeNativePushRequest(request)));
  if (seen === nativePushEpoch()) clearNativePushSync(storage);
}
