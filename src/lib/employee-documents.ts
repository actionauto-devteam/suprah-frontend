/**
 * Employee Documents helpers: response unwrapping, status labels, wizard
 * grouping, progress, and required-field checks. Pure functions so unit tests
 * can load this file without the API client.
 */

export const DOCUMENTS_API_BASE = "/api/crm/hr/documents";

export type DocumentAssignmentStatus =
  | "assigned"
  | "in_progress"
  | "submitted"
  | "completed"
  | "voided";

export type DocumentFieldType =
  | "text"
  | "textarea"
  | "checkbox"
  | "date"
  | "select"
  | "signature"
  | "ssn"
  | "email"
  | "phone"
  | "number";

export type CanonicalKey =
  | "fullName"
  | "address"
  | "city"
  | "state"
  | "zip"
  | "phone"
  | "email"
  | "dob"
  | "ssn"
  | "emergencyContactName"
  | "emergencyContactPhone"
  | "emergencyContactRelationship";

export interface DocumentField {
  id: string;
  name: string;
  label: string;
  type: DocumentFieldType;
  page: number;
  required: boolean;
  sensitive: boolean;
  canonicalKey?: CanonicalKey;
  section?: string;
  options?: string[];
  repeated?: boolean;
  policyId?: string;
}

export interface PolicySection {
  id: string;
  title: string;
  summary?: string;
  body?: string;
  page?: number;
}

export interface DocumentTemplate {
  _id: string;
  title: string;
  description?: string;
  category?: string;
  targetAudience?: string;
  requiresCountersign: boolean;
  pageCount: number;
  fieldCount: number;
  fields: DocumentField[];
  policySections: PolicySection[];
  archived?: boolean;
  builtIn?: boolean;
  createdAt?: string;
}

export type DocumentRecipientType = "employee" | "external_new_hire";

export type SmsDeliveryStatus = "sent" | "failed" | "not_sent" | string;

export interface SmsDelivery {
  status: SmsDeliveryStatus;
  lastSentAt?: string;
  sendCount?: number;
  lastError?: string;
  toPhone?: string;
}

export interface SmsSendResult {
  sent: boolean;
  status: "sent" | "failed" | "not_sent";
  toPhone?: string;
  error?: string;
}

export interface SiblingAssignment {
  id: string;
  templateName: string;
  status: DocumentAssignmentStatus;
  token: string;
}

export type PublicDocumentErrorCode = "EXPIRED" | "VOIDED" | "INVALID";

export interface DocumentAssignment {
  _id: string;
  templateId: string;
  templateTitle: string;
  employeeId: string;
  employeeName: string;
  employeeEmail: string;
  status: DocumentAssignmentStatus;
  dueDate?: string;
  note?: string;
  values: Record<string, string>;
  canonicalValues: Record<string, string>;
  requiresCountersign: boolean;
  overdue: boolean;
  signedPdfAvailable: boolean;
  submittedAt?: string;
  completedAt?: string;
  createdAt?: string;
  department?: string;
  payrollLocation?: string;
  recipientType?: DocumentRecipientType;
  recipientName?: string;
  recipientPhone?: string;
  recipientEmail?: string;
  packetGroupId?: string;
  openedAt?: string;
  smsDelivery?: SmsDelivery;
  hasPublicLink?: boolean;
  publicTokenExpiresAt?: string;
}

export interface DocumentStats {
  total: number;
  inProgress: number;
  awaitingCountersign: number;
  completed: number;
  overdue: number;
}

export interface DocumentPrefill {
  fullName?: string;
  email?: string;
  startDate?: string;
  hireDate?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  dob?: string;
  ssn?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  emergencyContactRelationship?: string;
  [key: string]: string | undefined;
}

export interface AssignmentDetail {
  assignment: DocumentAssignment;
  template: DocumentTemplate;
  prefill: DocumentPrefill;
}

export interface PublicAssignmentDetail extends AssignmentDetail {
  dealershipName: string;
  siblingAssignments: SiblingAssignment[];
}

export interface CanonicalFieldDef {
  key: CanonicalKey;
  label: string;
  type: DocumentFieldType;
  sensitive?: boolean;
  required?: boolean;
}

export const CANONICAL_FIELDS: CanonicalFieldDef[] = [
  { key: "fullName", label: "Full name", type: "text", required: true },
  { key: "address", label: "Street address", type: "text", required: true },
  { key: "city", label: "City", type: "text", required: true },
  { key: "state", label: "State", type: "text", required: true },
  { key: "zip", label: "ZIP", type: "text", required: true },
  { key: "phone", label: "Phone", type: "phone", required: true },
  { key: "email", label: "Email", type: "email", required: true },
  { key: "dob", label: "Date of birth", type: "date", required: true },
  { key: "ssn", label: "Social Security number", type: "ssn", sensitive: true, required: true },
  { key: "emergencyContactName", label: "Emergency contact name", type: "text", required: true },
  { key: "emergencyContactPhone", label: "Emergency contact phone", type: "phone", required: true },
  { key: "emergencyContactRelationship", label: "Relationship", type: "text" },
];

export const ADMIN_STATUS_FILTERS = [
  { id: "all", label: "All" },
  { id: "assigned", label: "Assigned" },
  { id: "in_progress", label: "In Progress" },
  { id: "submitted", label: "Awaiting Countersign" },
  { id: "completed", label: "Completed" },
  { id: "voided", label: "Voided" },
] as const;

export const WIZARD_STEPS = [
  { id: 1, key: "info", label: "Your Info" },
  { id: 2, key: "details", label: "Pay, Tax & Forms" },
  { id: 3, key: "policies", label: "Policies" },
  { id: 4, key: "sign", label: "Review & Sign" },
] as const;

const CANONICAL_ALIASES: Record<CanonicalKey, string[]> = {
  fullName: ["fullname", "full_name", "employee_name", "employeename", "name", "legalname", "legal_name"],
  address: ["address", "street", "streetaddress", "street_address", "address1", "homeaddress", "home_address"],
  city: ["city"],
  state: ["state", "province"],
  zip: ["zip", "zipcode", "zip_code", "postal", "postalcode", "postal_code"],
  phone: ["phone", "phonenumber", "phone_number", "mobile", "cellphone", "cell"],
  email: ["email", "emailaddress", "email_address"],
  dob: ["dob", "dateofbirth", "date_of_birth", "birthdate", "birth_date"],
  ssn: ["ssn", "socialsecurity", "social_security", "socialsecuritynumber", "social_security_number"],
  emergencyContactName: ["emergencycontactname", "emergency_contact_name", "emergencyname", "emergency_name"],
  emergencyContactPhone: ["emergencycontactphone", "emergency_contact_phone", "emergencyphone", "emergency_phone"],
  emergencyContactRelationship: [
    "emergencycontactrelationship",
    "emergency_contact_relationship",
    "emergencyrelationship",
    "relationship",
  ],
};

export function documentsAuthConfig(token: string) {
  return { headers: { Authorization: `Bearer ${token}` }, _skipAuthRefresh: true as const };
}

export function unwrapApiData<T = unknown>(payload: unknown): T {
  if (payload && typeof payload === "object" && "data" in (payload as Record<string, unknown>)) {
    const data = (payload as { data: unknown }).data;
    if (data !== undefined) return data as T;
  }
  return payload as T;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return fallback;
}

function asBool(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === 1 || value === "1") return true;
  if (value === "false" || value === 0 || value === "0") return false;
  return fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export function normalizeStatus(raw: unknown): DocumentAssignmentStatus {
  const value = asString(raw).toLowerCase().replace(/[\s-]+/g, "_");
  if (value === "inprogress" || value === "in_progress" || value === "draft") return "in_progress";
  if (
    value === "submitted" ||
    value === "awaiting_countersign" ||
    value === "awaitingcountersign" ||
    value === "pending_countersign"
  ) {
    return "submitted";
  }
  if (value === "completed" || value === "complete" || value === "signed") return "completed";
  if (value === "voided" || value === "void" || value === "cancelled" || value === "canceled") return "voided";
  return "assigned";
}

export function employeeStatusLabel(status: DocumentAssignmentStatus): string {
  if (status === "assigned") return "Needs Signature";
  if (status === "in_progress") return "In Progress";
  if (status === "submitted") return "Submitted — Awaiting HR";
  if (status === "completed") return "Completed";
  return "Voided";
}

export function adminStatusLabel(status: DocumentAssignmentStatus): string {
  if (status === "assigned") return "Assigned";
  if (status === "in_progress") return "In Progress";
  if (status === "submitted") return "Awaiting Countersign";
  if (status === "completed") return "Completed";
  return "Voided";
}

export function isPendingEmployeeStatus(status: DocumentAssignmentStatus): boolean {
  return status === "assigned" || status === "in_progress";
}

export function pendingDocumentsCount(assignments: Array<{ status?: unknown }>): number {
  return assignments.filter((item) => isPendingEmployeeStatus(normalizeStatus(item.status))).length;
}

export function isOverdue(dueDate: unknown, status: DocumentAssignmentStatus, now = new Date()): boolean {
  if (!dueDate || status === "completed" || status === "voided") return false;
  const due = new Date(String(dueDate));
  if (Number.isNaN(due.getTime())) return false;
  return due.getTime() < now.getTime();
}

export function inferCanonicalKey(name: string, label = ""): CanonicalKey | undefined {
  const candidates = [slug(name), slug(label), slug(`${name} ${label}`)].filter(Boolean);
  for (const field of CANONICAL_FIELDS) {
    const aliases = CANONICAL_ALIASES[field.key].map(slug);
    if (candidates.some((candidate) => aliases.includes(candidate))) return field.key;
  }
  return undefined;
}

export function isSensitiveField(field: Pick<DocumentField, "name" | "label" | "type" | "sensitive" | "canonicalKey">): boolean {
  if (field.sensitive || field.type === "ssn" || field.canonicalKey === "ssn") return true;
  const haystack = slug(`${field.name} ${field.label}`);
  return /(ssn|socialsecurity|routing|accountnumber|accountno|bankaccount|iban)/.test(haystack);
}

function normalizeFieldType(raw: unknown, name: string, label: string): DocumentFieldType {
  const value = asString(raw).toLowerCase();
  if (value === "checkbox" || value === "check" || value === "boolean") return "checkbox";
  if (value === "signature" || value === "sign") return "signature";
  if (value === "date") return "date";
  if (value === "select" || value === "dropdown" || value === "radio") return "select";
  if (value === "textarea" || value === "multiline") return "textarea";
  if (value === "email") return "email";
  if (value === "phone" || value === "tel") return "phone";
  if (value === "number") return "number";
  if (value === "ssn" || inferCanonicalKey(name, label) === "ssn") return "ssn";
  return "text";
}

export function normalizeField(raw: unknown, index = 0): DocumentField {
  const item = asRecord(raw);
  const name = asString(item.name || item.key || item.id || item.fieldName, `field_${index + 1}`);
  const label = asString(item.label || item.title || name);
  const canonicalKey =
    (asString(item.canonicalKey) as CanonicalKey) || inferCanonicalKey(name, label) || undefined;
  const type = normalizeFieldType(item.type || item.fieldType, name, label);
  const field: DocumentField = {
    id: asString(item.id || item._id || name),
    name,
    label,
    type,
    page: Math.max(1, asNumber(item.page || item.pageNumber, 1)),
    required: asBool(item.required, false),
    sensitive: false,
    canonicalKey: CANONICAL_FIELDS.some((entry) => entry.key === canonicalKey) ? canonicalKey : undefined,
    section: asString(item.section || item.group) || undefined,
    options: Array.isArray(item.options) ? item.options.map((option) => asString(option)).filter(Boolean) : undefined,
    repeated: asBool(item.repeated, false),
    policyId: asString(item.policyId) || undefined,
  };
  field.sensitive = isSensitiveField({ ...field, sensitive: asBool(item.sensitive, false) });
  return field;
}

export function normalizePolicySection(raw: unknown, index = 0): PolicySection {
  const item = asRecord(raw);
  return {
    id: asString(item.id || item._id || item.key, `policy_${index + 1}`),
    title: asString(item.title || item.name, `Policy ${index + 1}`),
    summary: asString(item.summary || item.description) || undefined,
    body: asString(item.body || item.text || item.content) || undefined,
    page: item.page != null ? Math.max(1, asNumber(item.page, 1)) : undefined,
  };
}

export function normalizeTemplate(raw: unknown): DocumentTemplate {
  const item = asRecord(raw);
  const fields = Array.isArray(item.fields) ? item.fields.map((field, index) => normalizeField(field, index)) : [];
  const policySections = Array.isArray(item.policySections)
    ? item.policySections.map((section, index) => normalizePolicySection(section, index))
    : [];
  return {
    _id: asString(item._id || item.id),
    title: asString(item.title || item.name, "Untitled template"),
    description: asString(item.description) || undefined,
    category: asString(item.category) || undefined,
    targetAudience: asString(item.targetAudience) || undefined,
    requiresCountersign: asBool(item.requiresCountersign, false),
    pageCount: asNumber(item.pageCount || item.pages, fields.reduce((max, field) => Math.max(max, field.page), 0)),
    fieldCount: asNumber(item.fieldCount, fields.length),
    fields,
    policySections,
    archived: asBool(item.archived, false),
    builtIn: asBool(item.builtIn || item.seeded, false),
    createdAt: asString(item.createdAt) || undefined,
  };
}

function nestedName(value: unknown): string {
  if (typeof value === "string") return value;
  const item = asRecord(value);
  return asString(item.fullName || item.name || item.title);
}

function nestedId(value: unknown): string {
  if (typeof value === "string") return value;
  const item = asRecord(value);
  return asString(item._id || item.id);
}

export function normalizeAssignment(raw: unknown): DocumentAssignment {
  const item = asRecord(raw);
  const template = item.template;
  const employee = item.employee || item.user;
  const status = normalizeStatus(item.status);
  const dueDate = asString(item.dueDate) || undefined;
  const values = asRecord(item.values);
  const canonicalValues = asRecord(item.canonicalValues);
  const stringMap = (source: Record<string, unknown>) => {
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(source)) out[key] = asString(value);
    return out;
  };
  return {
    _id: asString(item._id || item.id),
    templateId: asString(item.templateId) || nestedId(template),
    templateTitle: asString(item.templateTitle || item.title) || nestedName(template) || "Document",
    employeeId: asString(item.employeeId) || nestedId(employee),
    employeeName:
      asString(item.recipientName) || asString(item.employeeName) || nestedName(employee) || "Employee",
    employeeEmail:
      asString(item.recipientEmail) || asString(item.employeeEmail) || asString(asRecord(employee).email),
    status,
    dueDate,
    note: asString(item.note) || undefined,
    values: stringMap(values),
    canonicalValues: stringMap(canonicalValues),
    requiresCountersign: asBool(item.requiresCountersign, asBool(asRecord(template).requiresCountersign, false)),
    overdue: asBool(item.overdue, isOverdue(dueDate, status)),
    signedPdfAvailable: asBool(item.signedPdfAvailable, status === "submitted" || status === "completed"),
    submittedAt: asString(item.submittedAt) || undefined,
    completedAt: asString(item.completedAt) || undefined,
    createdAt: asString(item.createdAt) || undefined,
    department: asString(item.department) || undefined,
    payrollLocation: asString(item.payrollLocation) || undefined,
    recipientType: normalizeRecipientType(item.recipientType),
    recipientName: asString(item.recipientName) || undefined,
    recipientPhone: asString(item.recipientPhone || item.phone) || undefined,
    recipientEmail: asString(item.recipientEmail) || undefined,
    packetGroupId: asString(item.packetGroupId) || undefined,
    openedAt: asString(item.openedAt) || undefined,
    smsDelivery: normalizeSmsDelivery(item.smsDelivery),
    hasPublicLink: asBool(item.hasPublicLink, Boolean(item.publicTokenExpiresAt || item.recipientType === "external_new_hire")),
    publicTokenExpiresAt: asString(item.publicTokenExpiresAt) || undefined,
  };
}

export function normalizeRecipientType(raw: unknown): DocumentRecipientType | undefined {
  const value = asString(raw).toLowerCase().replace(/[\s-]+/g, "_");
  if (value === "external_new_hire" || value === "new_hire" || value === "external") return "external_new_hire";
  if (value === "employee" || value === "internal") return "employee";
  return undefined;
}

export function normalizeSmsDelivery(raw: unknown): SmsDelivery | undefined {
  const item = asRecord(raw);
  if (Object.keys(item).length === 0) return undefined;
  return {
    status: asString(item.status, "not_sent") || "not_sent",
    lastSentAt: asString(item.lastSentAt || item.sentAt) || undefined,
    sendCount: item.sendCount != null ? asNumber(item.sendCount, 0) : undefined,
    lastError: asString(item.lastError || item.error) || undefined,
    toPhone: asString(item.toPhone || item.phone) || undefined,
  };
}

export function isExternalNewHire(assignment: Pick<DocumentAssignment, "recipientType">): boolean {
  return assignment.recipientType === "external_new_hire";
}

export function assignmentRecipientName(assignment: DocumentAssignment): string {
  return assignment.recipientName || assignment.employeeName || "Recipient";
}

export function assignmentRecipientEmail(assignment: DocumentAssignment): string {
  return assignment.recipientEmail || assignment.employeeEmail || "";
}

export function assignmentRecipientPhone(assignment: DocumentAssignment): string {
  return assignment.recipientPhone || assignment.smsDelivery?.toPhone || "";
}

export function digitsOnlyPhone(value: string): string {
  return value.replace(/\D/g, "");
}

export function formatPhoneInput(value: string): string {
  const digits = digitsOnlyPhone(value);
  const national = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits.slice(0, 10);
  if (national.length === 0) return "";
  if (national.length < 4) return national;
  if (national.length < 7) return `(${national.slice(0, 3)}) ${national.slice(3)}`;
  return `(${national.slice(0, 3)}) ${national.slice(3, 6)}-${national.slice(6)}`;
}

export function formatPhoneDisplay(value?: string): string {
  if (!value) return "";
  const formatted = formatPhoneInput(value);
  return formatted || value;
}

export function isValidMobilePhone(value: string): boolean {
  const digits = digitsOnlyPhone(value);
  return digits.length === 10 || (digits.length === 11 && digits.startsWith("1"));
}

export function toSmsPhone(value: string): string {
  const digits = digitsOnlyPhone(value);
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return value.trim();
}

export function previewOnboardingSms(input: {
  recipientName?: string;
  customMessage?: string;
  signingUrl?: string;
}): string {
  const link = input.signingUrl || "https://suprah.app/sign-document/…";
  const custom = input.customMessage?.trim();
  if (custom) {
    if (custom.includes("{link}")) return custom.replaceAll("{link}", link);
    if (/https?:\/\//i.test(custom)) return custom;
    return `${custom} ${link}`;
  }
  const first = (input.recipientName || "").trim().split(/\s+/)[0] || "there";
  return `Hi ${first}, please complete and sign your onboarding documents: ${link}`;
}

export function unwrapSmsResult(payload: unknown): SmsSendResult {
  const data = asRecord(unwrapApiData(payload));
  const raw = asRecord(data.smsResult ?? data);
  const statusRaw = asString(raw.status).toLowerCase();
  const status: SmsSendResult["status"] =
    statusRaw === "sent" || raw.sent === true ? "sent" : statusRaw === "failed" ? "failed" : "not_sent";
  return {
    sent: asBool(raw.sent, status === "sent"),
    status,
    toPhone: asString(raw.toPhone) || undefined,
    error: asString(raw.error || raw.lastError) || undefined,
  };
}

export function unwrapSigningUrl(payload: unknown): { signingUrl: string; expiresAt?: string } {
  const data = asRecord(unwrapApiData(payload));
  return {
    signingUrl: asString(data.signingUrl || data.url),
    expiresAt: asString(data.expiresAt || data.publicTokenExpiresAt) || undefined,
  };
}

export function publicEmployeeDocumentPath(token: string, suffix = ""): string {
  return `/api/public/employee-documents/${encodeURIComponent(token)}${suffix}`;
}

export function normalizeSiblingAssignment(raw: unknown): SiblingAssignment | null {
  const item = asRecord(raw);
  const id = asString(item.id || item._id);
  const token = asString(item.token);
  if (!id && !token) return null;
  return {
    id: id || token,
    templateName: asString(item.templateName || item.templateTitle || item.title, "Document"),
    status: normalizeStatus(item.status),
    token,
  };
}

export function unwrapSiblingAssignments(payload: unknown): SiblingAssignment[] {
  const data = unwrapApiData<unknown>(payload);
  const record = asRecord(data);
  const list = Array.isArray(record.siblingAssignments)
    ? record.siblingAssignments
    : Array.isArray(data)
      ? data
      : [];
  return list.map(normalizeSiblingAssignment).filter((item): item is SiblingAssignment => Boolean(item));
}

export function unwrapPublicAssignmentDetail(payload: unknown): PublicAssignmentDetail | null {
  const detail = unwrapAssignmentDetail(payload);
  if (!detail) return null;
  const data = asRecord(unwrapApiData(payload));
  return {
    ...detail,
    dealershipName: asString(data.dealershipName || data.dealership, "Your dealership"),
    siblingAssignments: unwrapSiblingAssignments(payload),
  };
}

export function publicDocumentErrorCode(status: number, payload: unknown): PublicDocumentErrorCode {
  const record = asRecord(payload);
  const nested = asRecord(record.data);
  const code = asString(record.code || nested.code).toUpperCase();
  if (code === "EXPIRED" || status === 410 && /expir/i.test(asString(record.error || record.message || nested.error))) {
    return "EXPIRED";
  }
  if (code === "VOIDED" || /void/i.test(asString(record.error || record.message || nested.error))) return "VOIDED";
  if (status === 410) return "EXPIRED";
  return "INVALID";
}

export function packetProgress(siblings: SiblingAssignment[], currentId?: string): { current: number; total: number } {
  const total = Math.max(siblings.length, 1);
  if (siblings.length === 0) return { current: 1, total: 1 };
  const index = siblings.findIndex((item) => item.id === currentId);
  return { current: index >= 0 ? index + 1 : 1, total };
}

export function nextIncompleteSibling(
  siblings: SiblingAssignment[],
  currentToken: string,
): SiblingAssignment | null {
  return (
    siblings.find(
      (item) =>
        item.token &&
        item.token !== currentToken &&
        item.status !== "completed" &&
        item.status !== "submitted" &&
        item.status !== "voided",
    ) || null
  );
}

export function buildPublicDraftPayload(
  values: Record<string, string>,
  canonicalValues: Record<string, string>,
  extras: Record<string, unknown> = {},
) {
  return {
    fieldValues: { ...values, ...canonicalValues, ...asStringMap(extras) },
    step: extras.step,
  };
}

export function buildPublicSubmitPayload(input: {
  values: Record<string, string>;
  canonicalValues: Record<string, string>;
  signatureDataUrl: string;
  signerName: string;
  consentAccepted: boolean;
  policiesAcknowledged?: boolean;
}) {
  return {
    fieldValues: {
      ...input.values,
      ...input.canonicalValues,
      policiesAcknowledged: input.policiesAcknowledged ? "true" : "",
    },
    signatureDataUrl: input.signatureDataUrl,
    typedSignatureName: input.signerName,
    consentAccepted: true as const,
  };
}

function asStringMap(source: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    if (key === "step") continue;
    if (typeof value === "string") out[key] = value;
    else if (typeof value === "boolean") out[key] = value ? "true" : "";
  }
  return out;
}

export function unwrapTemplates(payload: unknown): DocumentTemplate[] {
  const data = unwrapApiData<unknown>(payload);
  const record = asRecord(data);
  const list = Array.isArray(data)
    ? data
    : Array.isArray(record.templates)
      ? record.templates
      : [];
  return list.map(normalizeTemplate).filter((template) => template._id && !template.archived);
}

export function unwrapTemplate(payload: unknown): DocumentTemplate | null {
  const data = unwrapApiData<unknown>(payload);
  const record = asRecord(data);
  const raw = record.template ?? data;
  const template = normalizeTemplate(raw);
  return template._id ? template : null;
}

export function unwrapAssignments(payload: unknown): DocumentAssignment[] {
  const data = unwrapApiData<unknown>(payload);
  const record = asRecord(data);
  const list = Array.isArray(data)
    ? data
    : Array.isArray(record.assignments)
      ? record.assignments
      : [];
  return list.map(normalizeAssignment).filter((assignment) => assignment._id);
}

export function unwrapStats(payload: unknown, assignments: DocumentAssignment[] = []): DocumentStats {
  const data = asRecord(unwrapApiData(payload));
  const stats = asRecord(data.stats);
  if (Object.keys(stats).length > 0) {
    return {
      total: asNumber(stats.total ?? stats.totalAssigned, assignments.length),
      inProgress: asNumber(stats.inProgress ?? stats.in_progress, 0),
      awaitingCountersign: asNumber(stats.awaitingCountersign ?? stats.submitted, 0),
      completed: asNumber(stats.completed, 0),
      overdue: asNumber(stats.overdue, 0),
    };
  }
  return {
    total: assignments.length,
    inProgress: assignments.filter((item) => item.status === "in_progress").length,
    awaitingCountersign: assignments.filter((item) => item.status === "submitted").length,
    completed: assignments.filter((item) => item.status === "completed").length,
    overdue: assignments.filter((item) => item.overdue).length,
  };
}

export function unwrapAssignment(payload: unknown): DocumentAssignment | null {
  const data = unwrapApiData<unknown>(payload);
  const record = asRecord(data);
  const assignment = normalizeAssignment(record.assignment ?? data);
  return assignment._id ? assignment : null;
}

export function unwrapPrefill(payload: unknown): DocumentPrefill {
  const data = asRecord(unwrapApiData(payload));
  const prefill = asRecord(data.prefill);
  const out: DocumentPrefill = {};
  for (const [key, value] of Object.entries(prefill)) {
    if (value != null) out[key] = asString(value);
  }
  if (!out.fullName) out.fullName = asString(prefill.name || prefill.employeeName) || undefined;
  if (!out.startDate) out.startDate = asString(prefill.hireDate) || undefined;
  return out;
}

export function unwrapAssignmentDetail(payload: unknown): AssignmentDetail | null {
  const data = unwrapApiData<unknown>(payload);
  const record = asRecord(data);
  const assignment = normalizeAssignment(record.assignment ?? data);
  if (!assignment._id) return null;
  const template = normalizeTemplate(record.template ?? assignment);
  if (!template._id) template._id = assignment.templateId;
  if (!template.title || template.title === "Untitled template") template.title = assignment.templateTitle;
  return {
    assignment,
    template,
    prefill: unwrapPrefill(payload),
  };
}

export function buildAssignmentsQuery(filters: {
  status?: string;
  employeeId?: string;
  templateId?: string;
  search?: string;
}): string {
  const params = new URLSearchParams();
  if (filters.status && filters.status !== "all") params.set("status", filters.status);
  if (filters.employeeId) params.set("employeeId", filters.employeeId);
  if (filters.templateId) params.set("templateId", filters.templateId);
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  const query = params.toString();
  return query ? `${DOCUMENTS_API_BASE}/assignments?${query}` : `${DOCUMENTS_API_BASE}/assignments`;
}

export function assignmentPdfPath(id: string, kind: "template" | "signed" = "template"): string {
  return `${DOCUMENTS_API_BASE}/assignments/${id}/pdf?kind=${kind}`;
}

export function templatePdfPath(id: string): string {
  return `${DOCUMENTS_API_BASE}/templates/${id}/pdf`;
}

export function groupFieldsByPage(fields: DocumentField[]): Array<{ page: number; fields: DocumentField[] }> {
  const pages = new Map<number, DocumentField[]>();
  for (const field of fields) {
    const page = Math.max(1, field.page || 1);
    const list = pages.get(page) ?? [];
    list.push(field);
    pages.set(page, list);
  }
  return [...pages.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([page, pageFields]) => ({ page, fields: pageFields }));
}

export function isFilledValue(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  const text = asString(value).trim();
  if (!text) return false;
  if (text === "false" || text === "off" || text === "0") return false;
  return true;
}

export function fieldValue(
  field: DocumentField,
  values: Record<string, string>,
  canonicalValues: Record<string, string>,
): string {
  if (field.canonicalKey && isFilledValue(canonicalValues[field.canonicalKey])) {
    return canonicalValues[field.canonicalKey];
  }
  return asString(values[field.name] ?? values[field.id]);
}

export function calculateFormProgress(
  fields: DocumentField[],
  values: Record<string, string>,
  canonicalValues: Record<string, string> = {},
): { filled: number; total: number; percent: number } {
  const trackable = fields.filter((field) => field.type !== "signature");
  const total = trackable.length;
  const filled = trackable.filter((field) => isFilledValue(fieldValue(field, values, canonicalValues))).length;
  return { filled, total, percent: total === 0 ? 100 : Math.round((filled / total) * 100) };
}

export function missingRequiredFields(
  fields: DocumentField[],
  values: Record<string, string>,
  canonicalValues: Record<string, string> = {},
): DocumentField[] {
  return fields.filter((field) => {
    if (!field.required || field.type === "signature") return false;
    return !isFilledValue(fieldValue(field, values, canonicalValues));
  });
}

export function validateRequiredFields(
  fields: DocumentField[],
  values: Record<string, string>,
  canonicalValues: Record<string, string> = {},
): { ok: boolean; missing: DocumentField[] } {
  const missing = missingRequiredFields(fields, values, canonicalValues);
  return { ok: missing.length === 0, missing };
}

export function applyPrefill(
  canonicalValues: Record<string, string>,
  prefill: DocumentPrefill,
): Record<string, string> {
  const next = { ...canonicalValues };
  const mapping: Array<[CanonicalKey, string | undefined]> = [
    ["fullName", prefill.fullName],
    ["email", prefill.email],
    ["phone", prefill.phone],
    ["address", prefill.address],
    ["city", prefill.city],
    ["state", prefill.state],
    ["zip", prefill.zip],
    ["dob", prefill.dob],
    ["ssn", prefill.ssn],
    ["emergencyContactName", prefill.emergencyContactName],
    ["emergencyContactPhone", prefill.emergencyContactPhone],
    ["emergencyContactRelationship", prefill.emergencyContactRelationship],
  ];
  for (const [key, value] of mapping) {
    if (!isFilledValue(next[key]) && isFilledValue(value)) next[key] = String(value);
  }
  return next;
}

export function mergeCanonicalIntoValues(
  fields: DocumentField[],
  values: Record<string, string>,
  canonicalValues: Record<string, string>,
): Record<string, string> {
  const next = { ...values };
  for (const field of fields) {
    if (!field.canonicalKey) continue;
    const shared = canonicalValues[field.canonicalKey];
    if (isFilledValue(shared)) next[field.name] = shared;
  }
  return next;
}

function isSignatureOrDateField(field: DocumentField): boolean {
  if (field.type === "signature" || field.type === "date") return true;
  const haystack = slug(`${field.name} ${field.label}`);
  return haystack.includes("signature") || haystack === "date" || haystack.endsWith("signdate") || haystack.includes("signaturedate");
}

function isPolicyField(field: DocumentField, policySections: PolicySection[]): boolean {
  if (field.policyId) return true;
  if (field.type !== "checkbox") return false;
  const haystack = slug(`${field.name} ${field.label} ${field.section || ""}`);
  if (/(acknowledg|policy|handbook|nda|consent|agree)/.test(haystack)) return true;
  return policySections.some((section) => haystack.includes(slug(section.title)));
}

export function uniqueFormFields(fields: DocumentField[], policySections: PolicySection[] = []): DocumentField[] {
  const seen = new Set<string>();
  const unique: DocumentField[] = [];
  for (const field of fields) {
    if (field.canonicalKey) continue;
    if (isSignatureOrDateField(field)) continue;
    if (isPolicyField(field, policySections)) continue;
    const key = slug(field.canonicalKey || field.label || field.name);
    if (field.repeated || seen.has(key)) continue;
    seen.add(key);
    unique.push(field);
  }
  return unique;
}

export function groupFieldsBySection(fields: DocumentField[]): Array<{ section: string; fields: DocumentField[] }> {
  const groups = new Map<string, DocumentField[]>();
  for (const field of fields) {
    const section = field.section?.trim() || inferSection(field);
    const list = groups.get(section) ?? [];
    list.push(field);
    groups.set(section, list);
  }
  return [...groups.entries()].map(([section, sectionFields]) => ({ section, fields: sectionFields }));
}

function inferSection(field: DocumentField): string {
  const haystack = slug(`${field.name} ${field.label}`);
  if (/(bank|routing|account|deposit|directdeposit)/.test(haystack)) return "Direct deposit";
  if (/(w4|withhold|filingstatus|allowance|dependent)/.test(haystack)) return "Tax withholding";
  if (/(i9|citizen|alien|uscis|passport)/.test(haystack)) return "Work authorization";
  if (/(tc303|tc257|license|driver)/.test(haystack)) return "License & sales forms";
  return "Other details";
}

export function derivePolicySections(template: DocumentTemplate): PolicySection[] {
  if (template.policySections.length > 0) return template.policySections;
  const fromFields = template.fields.filter((field) => isPolicyField(field, []));
  if (fromFields.length === 0) return [];
  const seen = new Set<string>();
  const sections: PolicySection[] = [];
  for (const field of fromFields) {
    const title = field.section || field.label;
    const key = slug(title);
    if (seen.has(key)) continue;
    seen.add(key);
    sections.push({
      id: field.policyId || field.id,
      title,
      summary: "Please read this section in the packet PDF, then acknowledge it below.",
      page: field.page,
    });
  }
  return sections;
}

export function canonicalFieldsForTemplate(fields: DocumentField[]): CanonicalFieldDef[] {
  if (fields.length === 0) return CANONICAL_FIELDS;
  const used = new Set(fields.map((field) => field.canonicalKey).filter(Boolean));
  const matched = CANONICAL_FIELDS.filter((field) => used.has(field.key));
  return matched.length > 0 ? matched : CANONICAL_FIELDS;
}

export function validateCanonicalStep(
  canonicalValues: Record<string, string>,
  fields: CanonicalFieldDef[] = CANONICAL_FIELDS,
): { ok: boolean; missing: string[] } {
  const missing = fields.filter((field) => field.required && !isFilledValue(canonicalValues[field.key])).map((field) => field.label);
  return { ok: missing.length === 0, missing };
}

export function validatePoliciesStep(acknowledged: boolean, policySections: PolicySection[]): { ok: boolean; missing: string[] } {
  if (policySections.length === 0) return { ok: true, missing: [] };
  return acknowledged ? { ok: true, missing: [] } : { ok: false, missing: ["Acknowledge all policies in this packet"] };
}

export function validateSignStep(input: {
  signerName: string;
  signatureDataUrl: string | null;
  consentAccepted: boolean;
}): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!input.signerName.trim()) missing.push("Type your full name");
  if (!input.signatureDataUrl) missing.push("Adopt your signature");
  if (!input.consentAccepted) missing.push("Accept the electronic signature consent");
  return { ok: missing.length === 0, missing };
}

export function wizardProgressPercent(step: number, stepCount = 4): number {
  const clamped = Math.min(Math.max(step, 1), stepCount);
  return Math.round((clamped / stepCount) * 100);
}

export function buildDraftPayload(
  values: Record<string, string>,
  canonicalValues: Record<string, string>,
  extras: Record<string, unknown> = {},
) {
  return { values, canonicalValues, ...extras };
}

export function buildSubmitPayload(input: {
  values: Record<string, string>;
  canonicalValues: Record<string, string>;
  signatureDataUrl: string;
  signerName: string;
  consentAccepted: boolean;
  policiesAcknowledged?: boolean;
}) {
  return {
    values: input.values,
    canonicalValues: input.canonicalValues,
    signatureDataUrl: input.signatureDataUrl,
    signerName: input.signerName,
    consentAccepted: input.consentAccepted,
    policiesAcknowledged: Boolean(input.policiesAcknowledged),
  };
}

export function todayIsoDate(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function canManageDocuments(role: string | undefined): boolean {
  return role === "admin" || role === "manager" || role === "super_admin";
}

export function assignmentMatchesSearch(assignment: DocumentAssignment, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  return [
    assignment.employeeName,
    assignment.employeeEmail,
    assignment.templateTitle,
    assignment.recipientName,
    assignment.recipientEmail,
    assignment.recipientPhone,
    assignment.smsDelivery?.toPhone,
    formatPhoneDisplay(assignment.recipientPhone),
  ]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

export function formatDocDate(iso?: string): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
