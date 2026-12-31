import { apiClient } from "@/lib/api-client";
import { readStoredCrmToken } from "@/lib/crm-token";
import { isCrmAccessToken, readWindowAccessToken } from "@/lib/auth-session";
import {
  AI_CONSENT_TEXT_VERSION,
  isAppSafetyUnavailableStatus,
  unwrapApiData,
  type AiConsentState,
  type AiProviderInfo,
  type ContentReport,
  type CreateReportInput,
  type ReportListResult,
  type UserBlock,
} from "@/lib/app-safety";
import {
  mobileClientHeaders,
  setAppSafetyAvailability,
  setCachedBlocks,
  setCachedConsent,
} from "@/lib/app-safety-runtime";

function safetyAuthHeaders(): Record<string, string> {
  const headers = { ...mobileClientHeaders() };
  const main = readWindowAccessToken();
  if (main && !isCrmAccessToken(main)) {
    headers.Authorization = `Bearer ${main}`;
    return headers;
  }
  const crm = readStoredCrmToken();
  if (crm) headers.Authorization = `Bearer ${crm}`;
  return headers;
}

function statusOf(error: unknown): number | undefined {
  return (error as { response?: { status?: number } })?.response?.status;
}

function markUnavailableIfMissing(error: unknown) {
  if (isAppSafetyUnavailableStatus(statusOf(error))) {
    setAppSafetyAvailability("unavailable");
  }
}

export async function probeAppSafetyAvailability(): Promise<boolean> {
  try {
    await apiClient.get("/api/app-safety/ai-providers", {
      headers: mobileClientHeaders(),
      timeout: 8000,
    });
    setAppSafetyAvailability("available");
    return true;
  } catch (error) {
    if (isAppSafetyUnavailableStatus(statusOf(error)) || !statusOf(error)) {
      setAppSafetyAvailability("unavailable");
      return false;
    }
    // Auth or transient errors still mean the routes exist.
    setAppSafetyAvailability("available");
    return true;
  }
}

export async function fetchAiProviders(): Promise<{ providers: AiProviderInfo[]; textVersion: string }> {
  const response = await apiClient.get("/api/app-safety/ai-providers", {
    headers: mobileClientHeaders(),
  });
  const data = unwrapApiData<{ providers?: AiProviderInfo[]; textVersion?: string }>(response.data);
  return {
    providers: Array.isArray(data?.providers) ? data.providers : [],
    textVersion: data?.textVersion || AI_CONSENT_TEXT_VERSION,
  };
}

export async function fetchAiConsent(): Promise<AiConsentState> {
  try {
    const response = await apiClient.get("/api/app-safety/ai-consent", {
      headers: safetyAuthHeaders(),
    });
    const data = unwrapApiData<AiConsentState>(response.data);
    setCachedConsent(data);
    setAppSafetyAvailability("available");
    return data;
  } catch (error) {
    markUnavailableIfMissing(error);
    throw error;
  }
}

export async function grantAiConsent(textVersion = AI_CONSENT_TEXT_VERSION): Promise<AiConsentState> {
  const response = await apiClient.post(
    "/api/app-safety/ai-consent",
    { textVersion },
    { headers: safetyAuthHeaders() },
  );
  const data = unwrapApiData<AiConsentState>(response.data);
  setCachedConsent(data);
  return data;
}

export async function revokeAiConsent(): Promise<AiConsentState> {
  const response = await apiClient.delete("/api/app-safety/ai-consent", {
    headers: safetyAuthHeaders(),
  });
  const data = unwrapApiData<AiConsentState>(response.data);
  setCachedConsent(data);
  return data;
}

export async function fetchWebchatAiConsent(sessionId: string, token: string): Promise<AiConsentState> {
  const response = await apiClient.get(`/api/webchat/public/sessions/${encodeURIComponent(sessionId)}/ai-consent`, {
    params: { token },
    headers: mobileClientHeaders(),
  });
  return unwrapApiData<AiConsentState>(response.data);
}

export async function grantWebchatAiConsent(sessionId: string, token: string): Promise<AiConsentState> {
  const response = await apiClient.post(
    `/api/webchat/public/sessions/${encodeURIComponent(sessionId)}/ai-consent`,
    { token, textVersion: AI_CONSENT_TEXT_VERSION },
    { headers: mobileClientHeaders() },
  );
  return unwrapApiData<AiConsentState>(response.data);
}

export async function fetchShopAiConsent(sessionId: string): Promise<AiConsentState> {
  const response = await apiClient.get("/api/shop-assistant/ai-consent", {
    headers: { ...mobileClientHeaders(), "x-shop-session-id": sessionId },
    params: { sessionId },
  });
  return unwrapApiData<AiConsentState>(response.data);
}

export async function grantShopAiConsent(sessionId: string): Promise<AiConsentState> {
  const response = await apiClient.post(
    "/api/shop-assistant/ai-consent",
    { sessionId, textVersion: AI_CONSENT_TEXT_VERSION },
    { headers: { ...mobileClientHeaders(), "x-shop-session-id": sessionId } },
  );
  return unwrapApiData<AiConsentState>(response.data);
}

export async function createContentReport(input: CreateReportInput): Promise<ContentReport> {
  const response = await apiClient.post("/api/app-safety/reports", input, {
    headers: safetyAuthHeaders(),
  });
  return unwrapApiData<ContentReport>(response.data);
}

export async function createWebchatVisitorReport(input: {
  sessionId: string;
  token: string;
  messageId: string;
  reason: string;
  details?: string;
}): Promise<ContentReport> {
  const response = await apiClient.post(
    `/api/webchat/public/sessions/${encodeURIComponent(input.sessionId)}/reports`,
    {
      token: input.token,
      messageId: input.messageId,
      reason: input.reason,
      details: input.details,
    },
    { headers: mobileClientHeaders() },
  );
  return unwrapApiData<ContentReport>(response.data);
}

export async function listAdminReports(params: {
  status?: string;
  surface?: string;
  page?: number;
  limit?: number;
}): Promise<ReportListResult> {
  const response = await apiClient.get("/api/app-safety/admin/reports", {
    params,
    headers: safetyAuthHeaders(),
  });
  const data = unwrapApiData<ReportListResult>(response.data);
  return {
    results: Array.isArray(data?.results) ? data.results : [],
    pagination: data?.pagination || { total: 0, page: 1, limit: 20, totalPages: 1 },
  };
}

export async function resolveAdminReport(
  id: string,
  input: { status: "resolved" | "dismissed"; resolution?: string },
): Promise<ContentReport> {
  const response = await apiClient.patch(`/api/app-safety/admin/reports/${encodeURIComponent(id)}`, input, {
    headers: safetyAuthHeaders(),
  });
  return unwrapApiData<ContentReport>(response.data);
}

export async function listBlocks(): Promise<UserBlock[]> {
  try {
    const response = await apiClient.get("/api/app-safety/blocks", {
      headers: safetyAuthHeaders(),
    });
    const data = unwrapApiData<{ results?: UserBlock[] }>(response.data);
    const results = Array.isArray(data?.results) ? data.results : [];
    setCachedBlocks(results);
    setAppSafetyAvailability("available");
    return results;
  } catch (error) {
    markUnavailableIfMissing(error);
    throw error;
  }
}

export async function blockUser(userId: string): Promise<UserBlock> {
  const response = await apiClient.post(
    "/api/app-safety/blocks",
    { userId },
    { headers: safetyAuthHeaders() },
  );
  return unwrapApiData<UserBlock>(response.data);
}

export async function unblockUser(userId: string): Promise<void> {
  await apiClient.delete(`/api/app-safety/blocks/${encodeURIComponent(userId)}`, {
    headers: safetyAuthHeaders(),
  });
}
