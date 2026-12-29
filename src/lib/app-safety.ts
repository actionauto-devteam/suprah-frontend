/**
 * App safety client: AI consent, content reports, and user blocking.
 * Matches backend PR actionauto-devteam/suprah-backend#100.
 */

export const AI_CONSENT_TEXT_VERSION = "2026-12-29";

export const APP_SAFETY_ERROR = {
  AI_CONSENT_REQUIRED: "AI_CONSENT_REQUIRED",
  USER_BLOCKED: "USER_BLOCKED",
  REPORT_DUPLICATE: "REPORT_DUPLICATE",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  VALIDATION: "VALIDATION",
  RATE_LIMITED: "RATE_LIMITED",
} as const;

export const REPORT_SURFACES = [
  "supraspace",
  "dispatch_chat",
  "dispatch_channel",
  "shipment_chat",
  "support_chat",
  "webchat",
  "shop_assistant",
  "supra_leo",
] as const;

export type ReportSurface = (typeof REPORT_SURFACES)[number];

export const REPORT_REASONS = [
  "spam",
  "harassment",
  "hate",
  "sexual",
  "violence",
  "self_harm",
  "scam",
  "ai_inaccurate",
  "ai_harmful",
  "other",
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  spam: "Spam",
  harassment: "Harassment",
  hate: "Hate",
  sexual: "Sexual content",
  violence: "Violence",
  self_harm: "Self-harm",
  scam: "Scam or fraud",
  ai_inaccurate: "Inaccurate AI reply",
  ai_harmful: "Harmful AI reply",
  other: "Something else",
};

export const REPORT_SURFACE_LABELS: Record<ReportSurface, string> = {
  supraspace: "SupraSpace",
  dispatch_chat: "Dispatch chat",
  dispatch_channel: "Dispatch channel",
  shipment_chat: "Shipment chat",
  support_chat: "Support chat",
  webchat: "Website chat",
  shop_assistant: "Shop assistant",
  supra_leo: "SupraLeo",
};

export const FALLBACK_AI_PROVIDERS: AiProviderInfo[] = [
  {
    id: "gemini",
    name: "Google Gemini",
    kind: "model_api",
    usedFor: ["SupraLeo assistant", "Shop assistant", "Website chat and SMS AI replies", "Lead drafts, summaries, and coaching"],
  },
  {
    id: "openai",
    name: "OpenAI",
    kind: "model_api",
    usedFor: ["Deal Desk analysis when OpenAI is configured"],
  },
  {
    id: "anthropic",
    name: "Anthropic",
    kind: "model_api",
    usedFor: ["SupraLeo fallback replies", "Deal Desk analysis", "Suprah Meet summaries when Anthropic is selected"],
  },
  {
    id: "grok_webhook",
    name: "Grok agent connected by the dealership",
    kind: "webhook",
    usedFor: ["SupraSpace channel messages sent to the Grok agent the dealership connects"],
  },
  {
    id: "groq",
    name: "Groq",
    kind: "model_api",
    usedFor: ["SupraLeo fallback and transcription", "Customer shop AI when that route is enabled"],
  },
  {
    id: "aws_bedrock",
    name: "AWS Bedrock",
    kind: "cloud_model",
    usedFor: ["Suprah Meet AI summaries"],
  },
];

export interface AiProviderInfo {
  id: string;
  name: string;
  kind?: string;
  usedFor?: string[];
}

export interface AiConsentState {
  granted: boolean;
  status: "granted" | "revoked" | "unknown" | string;
  textVersion: string;
  grantedAt: string | null;
  revokedAt: string | null;
  providers: AiProviderInfo[];
  enforcement?: {
    mobileUserInitiatedAiRequiresConsent?: boolean;
    desktopAndAutomatedFlowsUngated?: boolean;
  };
}

export interface UserBlock {
  id: string;
  blockedActorId: string;
  blockedUserId: string | null;
  blockedCrmUserId: string | null;
  label: string | null;
  createdAt: string;
}

export interface ContentReport {
  id: string;
  organizationId?: string;
  surface: ReportSurface | string;
  conversationId: string | null;
  messageId: string;
  targetKind: "user_message" | "ai_reply" | string;
  reason: ReportReason | string;
  details: string | null;
  status: "open" | "resolved" | "dismissed" | string;
  reporterRole?: string;
  reportedUserId?: string | null;
  reportedCrmUserId?: string | null;
  reportedLabel?: string | null;
  messageSnapshot?: {
    body?: string;
    senderId?: string | null;
    senderName?: string | null;
    createdAt?: string | null;
    isAi?: boolean;
  };
  resolution?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
}

export interface ReportListResult {
  results: ContentReport[];
  pagination: { total: number; page: number; limit: number; totalPages: number };
}

export interface CreateReportInput {
  surface: ReportSurface;
  conversationId?: string;
  messageId: string;
  reason: ReportReason;
  details?: string;
  targetKind?: "user_message" | "ai_reply";
  /** Reply text for an unsaved AI message. Max 4000 characters. */
  content?: string;
}

export function isUnsavedAiMessageId(messageId: string | null | undefined): boolean {
  const id = String(messageId || "").trim();
  return !id || id.startsWith("assistant-") || id.startsWith("hist-") || id.startsWith("client-") || id.startsWith("user-");
}

export function clientReportMessageId(messageId: string | null | undefined): string {
  const id = String(messageId || "").trim();
  if (id.startsWith("client-")) return id;
  if (id) return `client-${id}`;
  return `client-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isAiConsentDeclinedError(error: unknown): boolean {
  return readErrorType(error) === "AI_CONSENT_DECLINED" ||
    /ai sharing was not allowed/i.test(String((error as { message?: string } | null)?.message || ""));
}

export function isBackgroundAiRequest(url: string | undefined | null, method?: string | null): boolean {
  const verb = String(method || "get").toLowerCase();
  if (verb === "get" || verb === "head") return true;
  return false;
}

const GATED_AI_PATHS = [
  /^\/api\/supraleo\/(chat|summarize|draft|draft-lead-reply|refine|transcribe-chunk)(?:\/|$|\?)/,
  /^\/api\/supraleo\/prepare-message\//,
  /^\/api\/supraleo\/prepare-thread-message(?:\/|$|\?)/,
  /^\/api\/shop-assistant\/chat(?:\/|$|\?)/,
  /^\/api\/leads\/[^/]+\/ai-draft(?:\/|$|\?)/,
  /^\/api\/leads\/[^/]+\/ai-summary(?:\/|$|\?)/,
  /^\/api\/crm\/deal-desk\/deals\/[^/]+\/analyze(?:\/|$|\?)/,
];

export function isGatedAiRequestUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  const path = url.replace(/^https?:\/\/[^/]+/i, "");
  return GATED_AI_PATHS.some((pattern) => pattern.test(path));
}

export function readErrorType(error: unknown): string | null {
  const err = error as {
    response?: { data?: { errorType?: string } };
    errorType?: string;
    payload?: { errorType?: string };
  } | null;
  const value =
    err?.response?.data?.errorType ||
    err?.errorType ||
    err?.payload?.errorType ||
    null;
  return typeof value === "string" && value ? value : null;
}

export function isAiConsentRequiredError(error: unknown): boolean {
  if (readErrorType(error) === APP_SAFETY_ERROR.AI_CONSENT_REQUIRED) return true;
  const err = error as { response?: { status?: number; data?: { message?: string } }; status?: number; message?: string } | null;
  const status = err?.response?.status ?? err?.status;
  const message = String(err?.response?.data?.message || err?.message || "");
  return status === 403 && /allow sharing with ai providers/i.test(message);
}

export function isUserBlockedError(error: unknown): boolean {
  if (readErrorType(error) === APP_SAFETY_ERROR.USER_BLOCKED) return true;
  const err = error as { response?: { status?: number; data?: { message?: string } }; message?: string } | null;
  const message = String(err?.response?.data?.message || err?.message || "");
  return /conversation is blocked/i.test(message);
}

export function isAppSafetyUnavailableStatus(status: number | undefined): boolean {
  return status === 404 || status === 405 || status === 501;
}

export function blockedIdSet(blocks: UserBlock[]): Set<string> {
  const ids = new Set<string>();
  for (const block of blocks) {
    for (const id of [block.blockedActorId, block.blockedUserId, block.blockedCrmUserId]) {
      if (id) ids.add(String(id));
    }
  }
  return ids;
}

export function senderIdFromUnknown(message: unknown): string | null {
  if (!message || typeof message !== "object") return null;
  const row = message as {
    senderId?: unknown;
    sender?: { _id?: unknown; id?: unknown } | string | null;
    metadata?: { customerUserId?: unknown };
  };
  const sender = row.sender;
  const value =
    row.senderId ||
    (sender && typeof sender === "object" ? sender._id || sender.id : sender) ||
    row.metadata?.customerUserId;
  return value ? String(value) : null;
}

export function isBlockedSender(senderId: string | null | undefined, blocked: Set<string>): boolean {
  return Boolean(senderId && blocked.has(String(senderId)));
}

export function filterBlockedMessages<T>(
  messages: T[],
  blocked: Set<string>,
  senderIdOf: (message: T) => string | null = (message) => senderIdFromUnknown(message),
): T[] {
  if (!blocked.size) return messages;
  return messages.filter((message) => !isBlockedSender(senderIdOf(message), blocked));
}

export function unwrapApiData<T>(payload: unknown): T {
  if (payload && typeof payload === "object" && "data" in payload) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

export function displayProviderName(provider: AiProviderInfo): string {
  if (provider.id === "grok_webhook" || /^grok webhook$/i.test(provider.name)) {
    return "Grok agent connected by the dealership";
  }
  return provider.name;
}

export function providerNames(providers: AiProviderInfo[] | undefined | null): string {
  const names = (providers && providers.length ? providers : FALLBACK_AI_PROVIDERS)
    .map((provider) => displayProviderName(provider))
    .filter(Boolean);
  if (names.length === 0) return "the AI providers listed in the privacy policy";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}
