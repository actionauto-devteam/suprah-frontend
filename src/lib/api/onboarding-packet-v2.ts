/**
 * Client for Recon Onboarding Packet v2 endpoints from backend PR #146
 * (branch cursor/recon-onboarding-backend-dbf2, head db3680dd).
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
  hasLicenseNumber?: boolean;
  licenseNumberLast4?: string;
  assignmentId?: string;
  hasImage?: boolean;
};

export type EmployeeFilePacket = {
  assignmentId: string;
  templateTitle: string;
  status?: string;
  filedAt?: string;
  signedPdfAvailable: boolean;
};

export type EmployeeFileChecklistSummary = {
  id: string;
  assignmentId?: string;
  status?: string;
  department?: string;
  sections: string[];
  reviewItemCount: number;
  itemCount: number;
  doneCount: number;
};

export type EmployeeFileRecord = {
  employeeId: string;
  employeeName: string;
  department?: string;
  packets: EmployeeFilePacket[];
  license: DriverLicenseRecord | null;
  checklists: EmployeeFileChecklistSummary[];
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
  dueDate?: string;
};

export type OnboardingChecklist = {
  id: string;
  employeeId?: string;
  employeeName?: string;
  assignmentId?: string;
  coordinatorId?: string;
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

function readAutofill(payload: unknown): Record<string, string> {
  const data = asRecord(unwrapApiData(payload));
  const autofill = asRecord(data.autofill);
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(autofill)) {
    if (typeof value === "string") next[key] = value;
  }
  return next;
}

export async function savePublicLicense(token: string, body: LicenseCapturePayload): Promise<{
  autofill: Record<string, string>;
}> {
  const payload = await readPublicJson(publicEmployeeDocumentPath(token, "/license"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { autofill: readAutofill(payload) };
}

export async function saveStaffLicense(
  token: string,
  assignmentId: string,
  body: LicenseCapturePayload,
): Promise<{ autofill: Record<string, string> }> {
  const res = await apiClient.post(
    `/api/crm/hr/documents/assignments/${encodeURIComponent(assignmentId)}/license`,
    body,
    documentsAuthConfig(token),
  );
  return { autofill: readAutofill(res.data) };
}

function readLicenseRecord(raw: unknown): DriverLicenseRecord | null {
  const license = asRecord(raw);
  if (Object.keys(license).length === 0) return null;
  return {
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
    hasLicenseNumber: license.hasLicenseNumber === true,
    licenseNumberLast4: asString(license.licenseNumberLast4) || undefined,
    assignmentId: asString(license.assignmentId) || undefined,
    hasImage: license.hasImage === true,
  };
}

export async function getEmployeeFile(token: string, employeeId: string): Promise<EmployeeFileRecord | null> {
  try {
    const res = await apiClient.get(
      `/api/crm/hr/documents/employee-files/${encodeURIComponent(employeeId)}`,
      documentsAuthConfig(token),
    );
    const data = asRecord(unwrapApiData(res.data));
    const packets = Array.isArray(data.packets) ? data.packets : [];
    const checklists = Array.isArray(data.checklists) ? data.checklists : [];
    return {
      employeeId: asString(data.employeeId) || employeeId,
      employeeName: asString(data.employeeName),
      department: asString(data.department) || undefined,
      packets: packets.map((item) => {
        const row = asRecord(item);
        return {
          assignmentId: asString(row.assignmentId || row._id || row.id),
          templateTitle: asString(row.templateTitle || row.title) || "Onboarding packet",
          status: asString(row.status) || undefined,
          filedAt: asString(row.filedAt || row.completedAt) || undefined,
          signedPdfAvailable: row.signedPdfAvailable !== false,
        };
      }).filter((item) => item.assignmentId),
      license: data.license == null ? null : readLicenseRecord(data.license),
      checklists: checklists.map((item) => {
        const row = asRecord(item);
        return {
          id: asString(row.id || row._id),
          assignmentId: asString(row.assignmentId) || undefined,
          status: asString(row.status) || undefined,
          department: asString(row.department) || undefined,
          sections: Array.isArray(row.sections) ? row.sections.map((section) => asString(section)).filter(Boolean) : [],
          reviewItemCount: Number(row.reviewItemCount) || 0,
          itemCount: Number(row.itemCount) || 0,
          doneCount: Number(row.doneCount) || 0,
        };
      }).filter((item) => item.id),
    };
  } catch {
    return null;
  }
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
    coordinatorId: asString(item.coordinatorId) || undefined,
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
        dueDate: typeof row.dueDate === "string" ? row.dueDate : undefined,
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
    workLocationId?: string;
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

export type WorkLocation = {
  id: string;
  name: string;
  streetAddress: string;
  city: string;
  state: string;
  zip: string;
  address: string;
};

export type EmployerSettings = {
  ein: string;
  legalBusinessName: string;
  locations: WorkLocation[];
};

export type I9DocumentFields = {
  title: string;
  issuingAuthority: string;
  number: string;
  expiration: string;
};

export type I9Section2Draft = {
  assignment: DocumentAssignment | null;
  dueDate: string;
  startDate: string;
  workLocation: WorkLocation | null;
  legalBusinessName: string;
  suggestedListB: I9DocumentFields | null;
  documentChoiceHint: string;
};

export type I9Section2Body = {
  documentChoice: "list_a" | "list_b_c";
  listA?: I9DocumentFields;
  listB?: I9DocumentFields;
  listC?: I9DocumentFields;
  firstDayOfEmployment: string;
  examinerName: string;
  examinerTitle: string;
  signedDate: string;
  signatureDataUrl: string;
};

const EMPTY_LOCATION = (name: string): WorkLocation => ({
  id: "",
  name,
  streetAddress: "",
  city: "",
  state: "",
  zip: "",
  address: "",
});

export const DEFAULT_WORK_LOCATIONS: WorkLocation[] = [EMPTY_LOCATION("Orem"), EMPTY_LOCATION("Lehi")];

export function readWorkLocation(raw: unknown): WorkLocation {
  const row = asRecord(raw);
  const streetAddress = asString(row.streetAddress || row.street);
  const city = asString(row.city);
  const state = asString(row.state);
  const zip = asString(row.zip);
  return {
    id: asString(row.id),
    name: asString(row.name),
    streetAddress,
    city,
    state,
    zip,
    address: asString(row.address) || [streetAddress, city, state, zip].filter(Boolean).join(", "),
  };
}

function readEmployerSettings(raw: unknown): EmployerSettings {
  const data = asRecord(raw);
  const rawLocations = Array.isArray(data.locations) ? data.locations.map(readWorkLocation) : [];
  const locations = DEFAULT_WORK_LOCATIONS.map((fallback) => {
    const match = rawLocations.find((item) => item.name.toLowerCase() === fallback.name.toLowerCase());
    return match || { ...fallback };
  });
  for (const location of rawLocations) {
    if (!locations.some((item) => item.name.toLowerCase() === location.name.toLowerCase())) locations.push(location);
  }
  return {
    ein: asString(data.ein),
    legalBusinessName: asString(data.legalBusinessName),
    locations,
  };
}

export function employerSettingsSaved(settings: EmployerSettings): boolean {
  const orem = settings.locations.find((item) => item.name.toLowerCase() === "orem");
  const lehi = settings.locations.find((item) => item.name.toLowerCase() === "lehi");
  return Boolean(settings.ein.trim() && orem?.streetAddress.trim() && lehi?.streetAddress.trim());
}

export async function getEmployerSettings(token: string): Promise<EmployerSettings> {
  const res = await apiClient.get("/api/crm/hr/documents/employer-settings", documentsAuthConfig(token));
  return readEmployerSettings(unwrapApiData(res.data));
}

export async function saveEmployerSettings(token: string, settings: EmployerSettings): Promise<EmployerSettings> {
  const res = await apiClient.put(
    "/api/crm/hr/documents/employer-settings",
    {
      ein: settings.ein,
      legalBusinessName: settings.legalBusinessName,
      locations: settings.locations.map((location) => ({
        ...(location.id ? { id: location.id } : {}),
        name: location.name,
        streetAddress: location.streetAddress,
        city: location.city,
        state: location.state,
        zip: location.zip,
      })),
    },
    documentsAuthConfig(token),
  );
  return readEmployerSettings(unwrapApiData(res.data));
}

function readI9Document(raw: unknown): I9DocumentFields {
  const row = asRecord(raw);
  return {
    title: asString(row.title),
    issuingAuthority: asString(row.issuingAuthority),
    number: asString(row.number),
    expiration: asString(row.expiration),
  };
}

function dateField(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export async function getI9Section2(token: string, assignmentId: string): Promise<I9Section2Draft> {
  const res = await apiClient.get(
    `/api/crm/hr/documents/assignments/${encodeURIComponent(assignmentId)}/i9-section2`,
    documentsAuthConfig(token),
  );
  const data = asRecord(unwrapApiData(res.data));
  const suggested = data.suggestedListB == null ? null : readI9Document(data.suggestedListB);
  return {
    assignment: unwrapAssignment({ data: data.assignment }),
    dueDate: dateField(data.dueDate),
    startDate: dateField(data.startDate),
    workLocation: data.workLocation ? readWorkLocation(data.workLocation) : null,
    legalBusinessName: asString(data.legalBusinessName),
    suggestedListB: suggested && (suggested.title || suggested.number) ? suggested : null,
    documentChoiceHint: asString(data.documentChoiceHint),
  };
}

export async function submitI9Section2(
  token: string,
  assignmentId: string,
  body: I9Section2Body,
): Promise<DocumentAssignment | null> {
  const res = await apiClient.post(
    `/api/crm/hr/documents/assignments/${encodeURIComponent(assignmentId)}/i9-section2`,
    body,
    documentsAuthConfig(token),
  );
  return unwrapAssignment(res.data);
}
