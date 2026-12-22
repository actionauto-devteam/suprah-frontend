import type { AxiosRequestConfig } from "axios";
import { apiClient } from "@/lib/api-client";
import {
  DOCUMENTS_API_BASE,
  assignmentPdfPath,
  buildAssignmentsQuery,
  buildDraftPayload,
  buildSubmitPayload,
  documentsAuthConfig,
  templatePdfPath,
  unwrapAssignment,
  unwrapAssignmentDetail,
  unwrapAssignments,
  unwrapStats,
  unwrapTemplate,
  unwrapTemplates,
  type AssignmentDetail,
  type DocumentAssignment,
  type DocumentStats,
  type DocumentTemplate,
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

export async function createDocumentAssignments(
  token: string,
  body: {
    templateId: string;
    employeeIds?: string[];
    department?: string;
    payrollLocation?: string;
    dueDate?: string;
    note?: string;
  },
): Promise<{ assignments: DocumentAssignment[]; createdCount: number }> {
  const res = await apiClient.post(`${DOCUMENTS_API_BASE}/assignments`, body, auth(token));
  const data = res.data?.data || res.data || {};
  const assignments = unwrapAssignments(res.data);
  return { assignments, createdCount: Number(data.createdCount ?? assignments.length) };
}

export async function countersignDocumentAssignment(
  token: string,
  id: string,
  body: { signatureDataUrl: string; signerName?: string; note?: string },
): Promise<DocumentAssignment | null> {
  const res = await apiClient.post(`${DOCUMENTS_API_BASE}/assignments/${id}/countersign`, body, auth(token));
  return unwrapAssignment(res.data);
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
