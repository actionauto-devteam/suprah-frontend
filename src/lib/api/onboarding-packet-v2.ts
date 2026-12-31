/**
 * Isolated client for Recon Onboarding Packet v2 endpoints that are not on
 * current main. Existing document APIs stay in employee-documents.ts.
 *
 * Assumed contract (backend PR not published yet):
 * - POST /api/crm/hr/documents/assignments accepts approvingManagerId,
 *   requireManagerApproval, requiresCountersign, and authorizedReviewerIds.
 * - GET/POST /api/public/employee-documents/manager-approval/:token
 * - GET /api/crm/hr/employee-files/:employeeId
 * - GET/PATCH /api/crm/hr/onboarding-checklists/:employeeId
 * - Public/staff draft extras may include driverLicense.
 */
import { apiClient } from "@/lib/api-client";
import {
  documentsAuthConfig,
  unwrapApiData,
  unwrapAssignmentDetail,
  type AssignmentDetail,
  type DocumentAssignment,
} from "@/lib/employee-documents";
import { unwrapAssignment } from "@/lib/employee-documents";

export type DriverLicenseRecord = {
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
  source?: string;
  scannedAt?: string;
};

export type EmployeeFileRecord = {
  employeeId: string;
  driverLicense: DriverLicenseRecord | null;
  completedPackets: Array<{
    assignmentId: string;
    title: string;
    completedAt?: string;
    signedPdfAvailable: boolean;
  }>;
};

export type OnboardingChecklistItem = {
  id: string;
  label: string;
  checked: boolean;
  placeholder?: boolean;
};

export type OnboardingChecklist = {
  employeeId: string;
  startedAt?: string;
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

export async function createAssignmentsWithApproval(
  token: string,
  body: Record<string, unknown>,
): Promise<unknown> {
  const res = await apiClient.post("/api/crm/hr/documents/assignments", body, documentsAuthConfig(token));
  return res.data;
}

export async function getEmployeeFile(token: string, employeeId: string): Promise<EmployeeFileRecord | null> {
  try {
    const res = await apiClient.get(`/api/crm/hr/employee-files/${encodeURIComponent(employeeId)}`, documentsAuthConfig(token));
    const data = asRecord(unwrapApiData(res.data));
    const license = asRecord(data.driverLicense || data.license);
    const packets = Array.isArray(data.completedPackets) ? data.completedPackets : Array.isArray(data.packets) ? data.packets : [];
    return {
      employeeId,
      driverLicense: Object.keys(license).length
        ? {
            firstName: asString(license.firstName) || undefined,
            middleName: asString(license.middleName) || undefined,
            lastName: asString(license.lastName) || undefined,
            street: asString(license.street) || undefined,
            city: asString(license.city) || undefined,
            state: asString(license.state) || undefined,
            postalCode: asString(license.postalCode || license.zip) || undefined,
            dateOfBirth: asString(license.dateOfBirth || license.dob) || undefined,
            licenseNumber: asString(license.licenseNumber) || undefined,
            licenseState: asString(license.licenseState) || undefined,
            licenseExpiration: asString(license.licenseExpiration) || undefined,
            source: asString(license.source) || undefined,
            scannedAt: asString(license.scannedAt) || undefined,
          }
        : null,
      completedPackets: packets.map((item) => {
        const row = asRecord(item);
        return {
          assignmentId: asString(row.assignmentId || row._id || row.id),
          title: asString(row.title || row.templateTitle) || "Onboarding packet",
          completedAt: asString(row.completedAt) || undefined,
          signedPdfAvailable: row.signedPdfAvailable !== false,
        };
      }).filter((item) => item.assignmentId),
    };
  } catch {
    return null;
  }
}

export async function getOnboardingChecklist(token: string, employeeId: string): Promise<OnboardingChecklist | null> {
  try {
    const res = await apiClient.get(
      `/api/crm/hr/onboarding-checklists/${encodeURIComponent(employeeId)}`,
      documentsAuthConfig(token),
    );
    return unwrapChecklist(res.data, employeeId);
  } catch {
    return null;
  }
}

export async function updateOnboardingChecklistItem(
  token: string,
  employeeId: string,
  itemId: string,
  checked: boolean,
): Promise<OnboardingChecklist | null> {
  try {
    const res = await apiClient.patch(
      `/api/crm/hr/onboarding-checklists/${encodeURIComponent(employeeId)}`,
      { itemId, checked },
      documentsAuthConfig(token),
    );
    return unwrapChecklist(res.data, employeeId);
  } catch {
    return null;
  }
}

function unwrapChecklist(payload: unknown, employeeId: string): OnboardingChecklist {
  const data = asRecord(unwrapApiData(payload));
  const rawItems = Array.isArray(data.items) ? data.items : Array.isArray(data.checklist) ? data.checklist : [];
  return {
    employeeId,
    startedAt: asString(data.startedAt) || undefined,
    placeholder: data.placeholder === true || rawItems.length === 0,
    items: rawItems.map((item, index) => {
      const row = asRecord(item);
      return {
        id: asString(row.id || row._id) || `item-${index + 1}`,
        label: asString(row.label || row.title) || `Checklist item ${index + 1}`,
        checked: row.checked === true || row.done === true,
        placeholder: row.placeholder === true,
      };
    }),
  };
}

async function readPublicJson(path: string): Promise<unknown> {
  const response = await fetch(path, { cache: "no-store" });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const record = asRecord(payload);
    throw new Error(asString(record.message || record.error) || "This manager approval link could not be opened.");
  }
  return payload;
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
  body: { signatureDataUrl: string; signerName?: string; note?: string; values?: Record<string, string> },
): Promise<DocumentAssignment | null> {
  const response = await fetch(managerApprovalPublicPath(token), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const record = asRecord(payload);
    throw new Error(asString(record.message || record.error) || "Manager approval could not be saved.");
  }
  return unwrapAssignment(payload);
}

export async function fetchPublicManagerApprovalPdf(token: string): Promise<Blob> {
  const response = await fetch(managerApprovalPublicPath(token, "/pdf"), { cache: "no-store" });
  if (!response.ok) throw new Error("The signed packet PDF is not available yet.");
  return response.blob();
}
