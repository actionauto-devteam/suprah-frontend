/**
 * Client for Recon Onboarding Packet v2 endpoints from backend PR #146
 * (branch cursor/recon-onboarding-backend-dbf2, head 09b64184).
 * Existing document APIs stay in employee-documents.ts.
 */
import { apiClient } from "@/lib/api-client";
import {
  documentsAuthConfig,
  publicEmployeeDocumentPath,
  unwrapApiData,
  unwrapAssignment,
  unwrapAssignmentDetail,
  type AssignmentDetail,
  type DocumentAssignment,
} from "@/lib/employee-documents";

export type ApprovingManagerOption = {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  hasPhone: boolean;
};

export type DriverLicenseRecord = {
  entryMethod?: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  street?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  dateOfBirth?: string;
  licenseNumber?: string;
  licenseState?: string;
  licenseExpiration?: string;
};

export type LicenseCapturePayload = {
  entryMethod: "scan" | "manual";
  license: DriverLicenseRecord;
};

export type OnboardingChecklistItem = {
  id: string;
  label: string;
  title?: string;
  description?: string;
  checked: boolean;
  placeholder?: boolean;
  needsReview?: boolean;
  owner?: string | null;
  sectionId?: string;
};

export type OnboardingChecklist = {
  id: string;
  employeeId?: string;
  employeeName?: string;
  assignmentId?: string;
  status?: string;
  items: OnboardingChecklistItem[];
  placeholder: boolean;
};

export type ManagerApprovalDetail = AssignmentDetail & {
  dealershipName?: string;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function managerApprovalPublicPath(token: string, suffix = ""): string {
  return `/api/public/employee-documents/manager-approval/${encodeURIComponent(token)}${suffix}`;
}

export function publicTemplatePagePath(token: string, page: number): string {
  return publicEmployeeDocumentPath(token, `/pages/${page}`);
}

export function staffTemplatePagePath(templateId: string, page: number): string {
  return `/api/crm/hr/documents/templates/${encodeURIComponent(templateId)}/pages/${page}`;
}

async function readPublicJson(path: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(path, { cache: "no-store", ...init });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const record = asRecord(payload);
    throw new Error(asString(record.message || record.error) || "This request could not be completed.");
  }
  return payload;
}

async function readPdfBlob(path: string, token?: string): Promise<Blob> {
  const response = await fetch(path, {
    cache: "no-store",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!response.ok) throw new Error("The PDF page is not available yet.");
  return response.blob();
}

export async function listApprovingManagers(token: string): Promise<ApprovingManagerOption[]> {
  const res = await apiClient.get("/api/crm/hr/documents/approving-managers", documentsAuthConfig(token));
  const data = asRecord(unwrapApiData(res.data));
  const list = Array.isArray(data.managers) ? data.managers : [];
  return list.map((item) => {
    const row = asRecord(item);
    return {
      id: asString(row.id || row._id),
      name: asString(row.name || row.fullName),
      email: asString(row.email),
      role: asString(row.role),
      department: asString(row.department),
      hasPhone: row.hasPhone === true,
    };
  }).filter((item) => item.id);
}

export async function updateApprovingManager(
  token: string,
  assignmentId: string,
  body: { approvingManagerId: string; approvingManagerPhone?: string },
): Promise<DocumentAssignment | null> {
  const res = await apiClient.patch(
    `/api/crm/hr/documents/assignments/${encodeURIComponent(assignmentId)}/approving-manager`,
    body,
    documentsAuthConfig(token),
  );
  return unwrapAssignment(res.data);
}

export async function resendManagerApprovalSms(token: string, assignmentId: string): Promise<unknown> {
  const res = await apiClient.post(
    `/api/crm/hr/documents/assignments/${encodeURIComponent(assignmentId)}/manager-approval-sms`,
    {},
    documentsAuthConfig(token),
  );
  return res.data;
}

export async function getAssignmentLicense(token: string, assignmentId: string): Promise<{
  assignmentId: string;
  employeeName?: string;
  license: DriverLicenseRecord;
  hasImage: boolean;
} | null> {
  try {
    const res = await apiClient.get(
      `/api/crm/hr/documents/assignments/${encodeURIComponent(assignmentId)}/license`,
      documentsAuthConfig(token),
    );
    const data = asRecord(unwrapApiData(res.data));
    const license = asRecord(data.license);
    if (Object.keys(license).length === 0) return null;
    return {
      assignmentId: asString(data.assignmentId) || assignmentId,
      employeeName: asString(data.employeeName) || undefined,
      license: {
        entryMethod: asString(license.entryMethod) || undefined,
        firstName: asString(license.firstName) || undefined,
        middleName: asString(license.middleName) || undefined,
        lastName: asString(license.lastName) || undefined,
        street: asString(license.street) || undefined,
        city: asString(license.city) || undefined,
        state: asString(license.state) || undefined,
        postalCode: asString(license.postalCode) || undefined,
        dateOfBirth: asString(license.dateOfBirth) || undefined,
        licenseNumber: asString(license.licenseNumber) || undefined,
        licenseState: asString(license.licenseState) || undefined,
        licenseExpiration: asString(license.licenseExpiration) || undefined,
      },
      hasImage: data.hasImage === true,
    };
  } catch {
    return null;
  }
}

export async function fetchAssignmentLicenseImage(token: string, assignmentId: string): Promise<Blob | null> {
  try {
    const res = await apiClient.get(
      `/api/crm/hr/documents/assignments/${encodeURIComponent(assignmentId)}/license-image`,
      { ...documentsAuthConfig(token), responseType: "blob" },
    );
    return res.data instanceof Blob ? res.data : new Blob([res.data]);
  } catch {
    return null;
  }
}

export async function savePublicLicense(token: string, body: LicenseCapturePayload): Promise<{
  autofill: Record<string, string>;
}> {
  const payload = await readPublicJson(publicEmployeeDocumentPath(token, "/license"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = asRecord(unwrapApiData(payload));
  const autofill = asRecord(data.autofill);
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(autofill)) {
    if (typeof value === "string") next[key] = value;
  }
  return { autofill: next };
}

export async function fetchPublicTemplatePage(token: string, page: number): Promise<Blob> {
  return readPdfBlob(publicTemplatePagePath(token, page));
}

export async function fetchStaffTemplatePage(token: string, templateId: string, page: number): Promise<Blob> {
  return readPdfBlob(staffTemplatePagePath(templateId, page), token);
}

function unwrapChecklist(raw: unknown): OnboardingChecklist | null {
  const item = asRecord(raw);
  const id = asString(item.id || item._id);
  if (!id) return null;
  const rawItems = Array.isArray(item.items) ? item.items : [];
  return {
    id,
    employeeId: asString(item.employeeId) || undefined,
    employeeName: asString(item.employeeName) || undefined,
    assignmentId: asString(item.assignmentId) || undefined,
    status: asString(item.status) || undefined,
    placeholder: false,
    items: rawItems.map((entry, index) => {
      const row = asRecord(entry);
      const title = asString(row.title || row.label) || `Checklist item ${index + 1}`;
      return {
        id: asString(row.id || row._id) || `item-${index + 1}`,
        label: title,
        title,
        description: asString(row.description) || undefined,
        checked: row.done === true || row.checked === true,
        placeholder: row.placeholder === true,
        needsReview: row.needsReview === true,
        owner: typeof row.owner === "string" ? row.owner : null,
        sectionId: asString(row.sectionId) || undefined,
      };
    }),
  };
}

export async function listOnboardingChecklists(
  token: string,
  filters: { status?: string; employeeId?: string } = {},
): Promise<OnboardingChecklist[]> {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.employeeId) params.set("employeeId", filters.employeeId);
  const query = params.toString();
  try {
    const res = await apiClient.get(
      `/api/crm/hr/onboarding-checklists${query ? `?${query}` : ""}`,
      documentsAuthConfig(token),
    );
    const data = asRecord(unwrapApiData(res.data));
    const list = Array.isArray(data.checklists) ? data.checklists : Array.isArray(data) ? data : [];
    return list.map(unwrapChecklist).filter((item): item is OnboardingChecklist => Boolean(item));
  } catch {
    return [];
  }
}

export async function getOnboardingChecklist(token: string, checklistId: string): Promise<OnboardingChecklist | null> {
  try {
    const res = await apiClient.get(
      `/api/crm/hr/onboarding-checklists/${encodeURIComponent(checklistId)}`,
      documentsAuthConfig(token),
    );
    const data = asRecord(unwrapApiData(res.data));
    return unwrapChecklist(data.checklist ?? data);
  } catch {
    return null;
  }
}

export async function updateOnboardingChecklistItem(
  token: string,
  checklistId: string,
  itemId: string,
  done: boolean,
): Promise<OnboardingChecklist | null> {
  try {
    const res = await apiClient.patch(
      `/api/crm/hr/onboarding-checklists/${encodeURIComponent(checklistId)}/items/${encodeURIComponent(itemId)}`,
      { done },
      documentsAuthConfig(token),
    );
    const data = asRecord(unwrapApiData(res.data));
    return unwrapChecklist(data.checklist ?? data);
  } catch {
    return null;
  }
}

export async function getPublicManagerApproval(token: string): Promise<ManagerApprovalDetail> {
  const payload = await readPublicJson(managerApprovalPublicPath(token));
  const detail = unwrapAssignmentDetail(payload);
  if (!detail) throw new Error("This manager approval link is invalid.");
  const data = asRecord(unwrapApiData(payload));
  return { ...detail, dealershipName: asString(data.dealershipName) || undefined };
}

export async function submitPublicManagerApproval(
  token: string,
  body: {
    signatureDataUrl: string;
    signerName?: string;
    note?: string;
    values?: Record<string, string>;
    department?: string;
    startDate?: string;
    approvedDaysOff?: string;
  },
): Promise<DocumentAssignment | null> {
  const payload = await readPublicJson(managerApprovalPublicPath(token, "/approve"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return unwrapAssignment(payload);
}

export async function fetchPublicManagerApprovalPdf(token: string, page?: number): Promise<Blob> {
  const suffix = page ? `/pdf?page=${page}` : "/pdf";
  return readPdfBlob(managerApprovalPublicPath(token, suffix));
}
