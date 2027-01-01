import type { AxiosRequestConfig } from "axios";
import { apiClient } from "@/lib/api-client";
import {
  DOCUMENTS_API_BASE,
  assignmentPdfPath,
  buildAssignmentsQuery,
  buildDraftPayload,
  buildPublicDraftPayload,
  buildPublicSubmitPayload,
  buildSubmitPayload,
  documentsAuthConfig,
  publicDocumentErrorCode,
  publicEmployeeDocumentPath,
  templatePdfPath,
  unwrapAssignment,
  unwrapAssignmentDetail,
  unwrapAssignments,
  unwrapPublicAssignmentDetail,
  unwrapSiblingAssignments,
  unwrapSigningUrl,
  unwrapSmsResult,
  unwrapStats,
  unwrapTemplate,
  unwrapTemplates,
  type AssignmentDetail,
  type DocumentAssignment,
  type DocumentStats,
  type DocumentTemplate,
  type PublicAssignmentDetail,
  type PublicDocumentErrorCode,
  type SiblingAssignment,
  type SmsSendResult,
} from "@/lib/employee-documents";

type CrmConfig = AxiosRequestConfig & { _skipAuthRefresh?: boolean };

function auth(token: string, extra: CrmConfig = {}): CrmConfig {
  return { ...documentsAuthConfig(token), ...extra, headers: { ...documentsAuthConfig(token).headers, ...extra.headers } };
}

export async function listDocumentTemplates(token: string): Promise<DocumentTemplate[]> {
  const res = await apiClient.get(`${DOCUMENTS_API_BASE}/templates`, auth(token));
  return unwrapTemplates(res.data);
}

export async function uploadDocumentTemplate(
  token: string,
  input: {
    file: File;
    title: string;
    description?: string;
    category?: string;
    requiresCountersign: boolean;
    targetAudience?: string;
  },
): Promise<DocumentTemplate | null> {
  const form = new FormData();
  form.append("file", input.file);
  form.append("title", input.title);
  if (input.description) form.append("description", input.description);
  if (input.category) form.append("category", input.category);
  form.append("requiresCountersign", String(input.requiresCountersign));
  if (input.targetAudience) form.append("targetAudience", input.targetAudience);
  const res = await apiClient.post(`${DOCUMENTS_API_BASE}/templates`, form, auth(token));
  return unwrapTemplate(res.data);
}

export async function updateDocumentTemplate(
  token: string,
  id: string,
  patch: Record<string, unknown>,
): Promise<DocumentTemplate | null> {
  const res = await apiClient.patch(`${DOCUMENTS_API_BASE}/templates/${id}`, patch, auth(token));
  return unwrapTemplate(res.data);
}

export async function archiveDocumentTemplate(token: string, id: string): Promise<void> {
  await apiClient.delete(`${DOCUMENTS_API_BASE}/templates/${id}`, auth(token));
}

export async function listDocumentAssignments(
  token: string,
  filters: { status?: string; employeeId?: string; templateId?: string; search?: string } = {},
): Promise<{ assignments: DocumentAssignment[]; stats: DocumentStats }> {
  const res = await apiClient.get(buildAssignmentsQuery(filters), auth(token));
  const assignments = unwrapAssignments(res.data);
  return { assignments, stats: unwrapStats(res.data, assignments) };
}

export type CreateEmployeeAssignmentsBody = {
  templateId: string;
  employeeIds?: string[];
  department?: string;
  payrollLocation?: string;
  dueDate?: string;
  note?: string;
  sendSms?: boolean;
  sendEmail?: boolean;
  recipientPhone?: string;
  recipientEmail?: string;
  customSmsMessage?: string;
  customEmailMessage?: string;
  requireCountersign?: boolean;
  requiresCountersign?: boolean;
  approvingManagerId?: string;
  approvingManagerPhone?: string;
  authorizedReviewerIds?: string[];
};

export type CreateNewHireAssignmentsBody = {
  recipientType: "external_new_hire";
  recipientName: string;
  recipientPhone: string;
  recipientEmail?: string;
  templateIds: string[];
  dueDate?: string;
  requireCountersign?: boolean;
  requiresCountersign?: boolean;
  approvingManagerId?: string;
  approvingManagerPhone?: string;
  authorizedReviewerIds?: string[];
  sendSms: boolean;
  sendEmail?: boolean;
  customSmsMessage?: string;
  customEmailMessage?: string;
  expiresInDays?: number;
};

export async function createDocumentAssignments(
  token: string,
  body: CreateEmployeeAssignmentsBody | CreateNewHireAssignmentsBody,
): Promise<{
  assignment: DocumentAssignment | null;
  assignments: DocumentAssignment[];
  createdCount: number;
  signingUrl?: string;
  smsResult: SmsSendResult;
  emailResult: EmailSendResult;
}> {
  const res = await apiClient.post(`${DOCUMENTS_API_BASE}/assignments`, body, auth(token));
  const data = res.data?.data || res.data || {};
  const assignments = unwrapAssignments(res.data);
  const assignment = unwrapAssignment(res.data) || assignments[0] || null;
  const signing = unwrapSigningUrl(res.data);
  return {
    assignment,
    assignments,
    createdCount: Number(data.createdCount ?? assignments.length),
    signingUrl: signing.signingUrl || undefined,
    smsResult: unwrapSmsResult(res.data),
    emailResult: unwrapEmailResult(res.data),
  };
}

export async function sendAssignmentSms(
  token: string,
  id: string,
  body: { phone?: string; customMessage?: string; regenerateToken?: boolean } = {},
): Promise<{ assignment: DocumentAssignment | null; signingUrl?: string; smsResult: SmsSendResult }> {
  const res = await apiClient.post(`${DOCUMENTS_API_BASE}/assignments/${id}/send-sms`, body, auth(token));
  const signing = unwrapSigningUrl(res.data);
  return {
    assignment: unwrapAssignment(res.data),
    signingUrl: signing.signingUrl || undefined,
    smsResult: unwrapSmsResult(res.data),
  };
}

export type EmailSendResult = {
  sent: boolean;
  status: "sent" | "failed" | "not_sent";
  toEmail?: string;
  error?: string;
};

export function unwrapEmailResult(payload: unknown): EmailSendResult {
  const data = payload && typeof payload === "object" ? ((payload as { data?: unknown }).data ?? payload) : {};
  const record = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  const raw = record.emailResult && typeof record.emailResult === "object" ? (record.emailResult as Record<string, unknown>) : record;
  const statusRaw = String(raw.status || "").toLowerCase();
  const status: EmailSendResult["status"] =
    statusRaw === "sent" || raw.sent === true ? "sent" : statusRaw === "failed" ? "failed" : "not_sent";
  return {
    sent: raw.sent === true || status === "sent",
    status,
    toEmail: typeof raw.toEmail === "string" ? raw.toEmail : undefined,
    error: typeof raw.error === "string" ? raw.error : undefined,
  };
}

export async function sendAssignmentEmail(
  token: string,
  id: string,
  body: { email?: string; customMessage?: string } = {},
): Promise<{ assignment: DocumentAssignment | null; signingUrl?: string; emailResult: EmailSendResult }> {
  const res = await apiClient.post(`${DOCUMENTS_API_BASE}/assignments/${id}/send-email`, body, auth(token));
  const signing = unwrapSigningUrl(res.data);
  return {
    assignment: unwrapAssignment(res.data),
    signingUrl: signing.signingUrl || undefined,
    emailResult: unwrapEmailResult(res.data),
  };
}

export function emailSendFailureMessage(error: unknown): string {
  const status = typeof error === "object" && error && "response" in error
    ? Number((error as { response?: { status?: number } }).response?.status)
    : 0;
  const message = typeof error === "object" && error && "response" in error
    ? String((error as { response?: { data?: { message?: string; error?: string } } }).response?.data?.message
      || (error as { response?: { data?: { error?: string } } }).response?.data?.error
      || "")
    : "";
  if (status === 503) return message || "Email is not configured for this dealership. Copy the link or open it in your mail app.";
  if (status === 429) return message || "Please wait before emailing this signing link again.";
  if (status === 400) return message || "Add a valid email address before sending.";
  return message || "The email could not be sent. Copy the link or open it in your mail app.";
}

export async function getAssignmentSigningLink(
  token: string,
  id: string,
): Promise<{ signingUrl: string; expiresAt?: string }> {
  const res = await apiClient.get(`${DOCUMENTS_API_BASE}/assignments/${id}/signing-link`, auth(token));
  return unwrapSigningUrl(res.data);
}

export async function countersignDocumentAssignment(
  token: string,
  id: string,
  body: {
    signatureDataUrl: string;
    signerName?: string;
    note?: string;
    values?: Record<string, string>;
    department?: string;
    startDate?: string;
    approvedDaysOff?: string;
    workLocationId?: string;
  },
): Promise<DocumentAssignment | null> {
  try {
    const res = await apiClient.post(`${DOCUMENTS_API_BASE}/assignments/${id}/approve`, body, auth(token));
    return unwrapAssignment(res.data);
  } catch (error) {
    const status = typeof error === "object" && error && "response" in error
      ? Number((error as { response?: { status?: number } }).response?.status)
      : 0;
    if (status !== 404) throw error;
    const res = await apiClient.post(`${DOCUMENTS_API_BASE}/assignments/${id}/countersign`, body, auth(token));
    return unwrapAssignment(res.data);
  }
}

export async function voidDocumentAssignment(token: string, id: string, reason?: string): Promise<DocumentAssignment | null> {
  const res = await apiClient.post(`${DOCUMENTS_API_BASE}/assignments/${id}/void`, { reason }, auth(token));
  return unwrapAssignment(res.data);
}

export async function remindDocumentAssignment(token: string, id: string): Promise<void> {
  await apiClient.post(`${DOCUMENTS_API_BASE}/assignments/${id}/remind`, {}, auth(token));
}

export async function listMyDocuments(token: string): Promise<DocumentAssignment[]> {
  const res = await apiClient.get(`${DOCUMENTS_API_BASE}/my`, auth(token));
  return unwrapAssignments(res.data);
}

export async function getDocumentAssignment(token: string, id: string): Promise<AssignmentDetail | null> {
  const res = await apiClient.get(`${DOCUMENTS_API_BASE}/assignments/${id}`, auth(token));
  return unwrapAssignmentDetail(res.data);
}

export async function saveDocumentDraft(
  token: string,
  id: string,
  values: Record<string, string>,
  canonicalValues: Record<string, string>,
  extras: Record<string, unknown> = {},
): Promise<DocumentAssignment | null> {
  const res = await apiClient.patch(
    `${DOCUMENTS_API_BASE}/assignments/${id}/draft`,
    buildDraftPayload(values, canonicalValues, extras),
    auth(token),
  );
  return unwrapAssignment(res.data);
}

export async function submitDocumentAssignment(
  token: string,
  id: string,
  input: {
    values: Record<string, string>;
    canonicalValues: Record<string, string>;
    signatureDataUrl: string;
    signerName: string;
    consentAccepted: boolean;
    policiesAcknowledged?: boolean;
    taxAnswers?: Record<string, unknown>;
  },
): Promise<DocumentAssignment | null> {
  const res = await apiClient.post(
    `${DOCUMENTS_API_BASE}/assignments/${id}/submit`,
    buildSubmitPayload(input),
    auth(token),
  );
  return unwrapAssignment(res.data);
}

export async function fetchDocumentPdfBlob(
  token: string,
  path: string,
): Promise<Blob> {
  const res = await apiClient.get(path, auth(token, { responseType: "blob" }));
  const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: "application/pdf" });
  return blob;
}

export async function fetchAssignmentPdf(token: string, id: string, kind: "template" | "signed" = "template") {
  return fetchDocumentPdfBlob(token, assignmentPdfPath(id, kind));
}

export async function fetchTemplatePdf(token: string, id: string) {
  return fetchDocumentPdfBlob(token, templatePdfPath(id));
}

export class PublicDocumentError extends Error {
  code: PublicDocumentErrorCode;
  status: number;
  constructor(code: PublicDocumentErrorCode, message: string, status: number) {
    super(message);
    this.name = "PublicDocumentError";
    this.code = code;
    this.status = status;
  }
}

async function readPublicError(response: Response): Promise<PublicDocumentError> {
  const payload = await response.json().catch(() => ({}));
  const code = publicDocumentErrorCode(response.status, payload);
  const record = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const nested = record.data && typeof record.data === "object" ? (record.data as Record<string, unknown>) : {};
  const message =
    (typeof record.error === "string" && record.error) ||
    (typeof record.message === "string" && record.message) ||
    (typeof nested.error === "string" && nested.error) ||
    (code === "EXPIRED"
      ? "This signing link has expired."
      : code === "VOIDED"
        ? "This document packet was voided."
        : "This signing link is invalid.");
  return new PublicDocumentError(code, message, response.status);
}

export async function getPublicEmployeeDocument(token: string): Promise<PublicAssignmentDetail> {
  const response = await fetch(publicEmployeeDocumentPath(token), { cache: "no-store" });
  if (!response.ok) throw await readPublicError(response);
  const payload = await response.json().catch(() => null);
  const detail = unwrapPublicAssignmentDetail(payload);
  if (!detail) throw new PublicDocumentError("INVALID", "This signing link is invalid.", response.status);
  return detail;
}

export async function savePublicDocumentDraft(
  token: string,
  values: Record<string, string>,
  canonicalValues: Record<string, string>,
  extras: Record<string, unknown> = {},
): Promise<void> {
  const response = await fetch(publicEmployeeDocumentPath(token, "/draft"), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(buildPublicDraftPayload(values, canonicalValues, extras)),
  });
  if (!response.ok) throw await readPublicError(response);
}

export async function submitPublicDocument(
  token: string,
  input: {
    values: Record<string, string>;
    canonicalValues: Record<string, string>;
    signatureDataUrl: string;
    signerName: string;
    consentAccepted: boolean;
    policiesAcknowledged?: boolean;
    taxAnswers?: Record<string, unknown>;
  },
): Promise<{ assignment: DocumentAssignment | null; completed: boolean; siblingAssignments: SiblingAssignment[] }> {
  const response = await fetch(publicEmployeeDocumentPath(token, "/submit"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(buildPublicSubmitPayload(input)),
  });
  if (!response.ok) throw await readPublicError(response);
  const payload = await response.json().catch(() => null);
  const data = payload?.data || payload || {};
  return {
    assignment: unwrapAssignment(payload),
    completed: Boolean(data.completed ?? true),
    siblingAssignments: unwrapSiblingAssignments(payload),
  };
}

export async function fetchPublicDocumentPdf(token: string): Promise<Blob> {
  const response = await fetch(publicEmployeeDocumentPath(token, "/pdf"), { cache: "no-store" });
  if (!response.ok) throw await readPublicError(response);
  return response.blob();
}

export async function fetchPublicTemplatePdf(token: string): Promise<Blob> {
  const attempts = [
    publicEmployeeDocumentPath(token, "/pdf?kind=template"),
    publicEmployeeDocumentPath(token, "/template-pdf"),
  ];
  let lastError: PublicDocumentError | null = null;
  for (const path of attempts) {
    const response = await fetch(path, { cache: "no-store" });
    if (response.ok) {
      const blob = await response.blob();
      if (blob.size > 0 && (blob.type.includes("pdf") || blob.type === "application/octet-stream" || blob.type === "")) {
        return blob;
      }
    } else {
      lastError = await readPublicError(response);
    }
  }
  throw lastError || new PublicDocumentError("INVALID", "The packet PDF is not available to preview yet.", 404);
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function openBlobInNewTab(blob: Blob) {
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener,noreferrer");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
