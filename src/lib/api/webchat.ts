import { apiClient } from "../api-client";

export interface WebChatVisitorMessage {
  _id: string;
  fromVisitor: boolean;
  body: string;
  createdAt: string;
  agentName?: string;
}

export interface StartWebChatPayload {
  vehicleId?: string;
  orgKey?: string;
  name: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  vehicleInterest?: string;
  location?: string;
  message: string;
  pageUrl?: string;
  clientRequestId?: string;
  continueByText?: boolean;
  smsConsent?: boolean;
  consentTextVersion?: string;
}

export interface StartWebChatResult {
  sessionId: string;
  token: string;
  messages: WebChatVisitorMessage[];
  continuedByText?: boolean;
  textedTo?: string | null;
  textNotice?: string | null;
}

export const startWebChat = async (
  payload: StartWebChatPayload,
): Promise<StartWebChatResult> => {
  const res = await apiClient.post("/api/webchat/public/sessions", payload, { timeout: 45000 });
  return res.data.data;
};

export interface SendWebChatResult {
  message: WebChatVisitorMessage;
  session?: { sessionId: string; token: string };
}

export const sendWebChatMessage = async (
  sessionId: string,
  token: string,
  message: string,
): Promise<SendWebChatResult> => {
  const res = await apiClient.post(`/api/webchat/public/sessions/${sessionId}/messages`, {
    token,
    message,
  });
  return res.data.data;
};

export interface SyncResult {
  messages: WebChatVisitorMessage[];
  staffTyping: boolean;
  continuedByText: boolean;
  textedTo: string | null;
}

export const syncWebChat = async (
  sessionId: string,
  token: string,
  after?: string,
): Promise<SyncResult> => {
  const res = await apiClient.post(`/api/webchat/public/sessions/${sessionId}/sync`, {
    token,
    after,
  });
  return {
    messages: res.data.data.messages || [],
    staffTyping: Boolean(res.data.data.staffTyping),
    continuedByText: Boolean(res.data.data.continuedByText),
    textedTo: res.data.data.textedTo || null,
  };
};

export interface WebChatConfig {
  enabled: boolean;
  greeting: string;
  withinHours: boolean;
  textMode?: boolean;
  color?: string;
  dealershipName?: string;
  locations?: string[];
  smsConsentText?: string;
  smsConsentTextVersion?: string;
}

export const getWebchatConfig = async (
  vehicleId?: string,
  orgKey?: string,
): Promise<WebChatConfig> => {
  const res = await apiClient.get("/api/webchat/public/config", {
    params: { vehicleId, orgKey },
  });
  const data = res.data.data;
  return {
    enabled: data?.enabled !== false,
    greeting: data?.greeting || "",
    withinHours: data?.withinHours !== false,
    textMode: data?.textMode === true,
    color: typeof data?.color === "string" && /^#[0-9a-f]{6}$/i.test(data.color) ? data.color : "",
    dealershipName: data?.dealershipName || "",
    locations: Array.isArray(data?.locations)
      ? data.locations.filter((item: unknown): item is string => typeof item === "string" && item.trim().length > 0)
      : [],
    smsConsentText: typeof data?.smsConsentText === "string" ? data.smsConsentText : "",
    smsConsentTextVersion: typeof data?.smsConsentTextVersion === "string" ? data.smsConsentTextVersion : "",
  };
};
