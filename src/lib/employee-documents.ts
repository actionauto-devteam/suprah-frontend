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
  | "awaiting_i9"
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
  | "firstName"
  | "lastName"
  | "middleInitial"
  | "address"
  | "streetAddress"
  | "apartment"
  | "city"
  | "state"
  | "zip"
  | "phone"
  | "email"
  | "dob"
  | "ssn"
  | "emergencyContactName"
  | "emergencyContactPhone"
  | "emergencyContactEmail"
  | "emergencyContactRelationship"
  | "bankName"
  | "routingNumber"
  | "accountNumber"
  | "signedDate"
  | "tshirtSize"
  | "startDate"
  | "keyCode";

export type DocumentFieldRole = "employee" | "manager";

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
  role?: DocumentFieldRole;
  pdfName?: string;
  hidden?: boolean;
  derived?: boolean;
  helpText?: string;
  questionnaireKey?: string;
}

export interface PolicySection {
  id: string;
  title: string;
  summary?: string;
  body?: string;
  page?: number;
}

export interface PacketPageLayout {
  page: number;
  width?: number;
  height?: number;
  kind?: "form" | "policy" | "signature" | string;
  title?: string;
}

export interface PacketLayout {
  pageCount: number;
  pages: PacketPageLayout[];
  policyPages: number[];
  formPages: number[];
  acknowledgePages: number[];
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
  packetLayout?: PacketLayout;
  readAndAcknowledge?: { policiesOnly: boolean; pages: number[] };
  taxQuestionnaire?: unknown;
  i9Questionnaire?: unknown;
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
  requiresManagerApproval?: boolean;
  approvingManagerId?: string;
  approvingManagerName?: string;
  managerApprovalSms?: SmsDelivery;
  license?: {
    entryMethod?: string;
    hasLicenseNumber?: boolean;
    licenseNumberLast4?: string;
    licenseState?: string;
    licenseExpiration?: string;
  } | null;
  approvalLabel?: string;
  onboardingChecklistId?: string;
  workLocationId?: string;
  workLocationName?: string;
  i9Section2DueDate?: string;
  managerStartDate?: string;
  startDate?: string;
  i9Section2Complete?: boolean;
}

export interface RemainingEmployerField {
  name: string;
  label: string;
  reason?: string;
}

export interface DocumentStats {
  total: number;
  inProgress: number;
  awaitingCountersign: number;
  awaitingI9Section2: number;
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
  remainingEmployerFields?: RemainingEmployerField[];
  canViewLicense?: boolean;
  managerFields?: DocumentField[];
  workLocations?: Array<{
    id: string;
    name: string;
    streetAddress: string;
    city: string;
    state: string;
    zip: string;
    address: string;
  }>;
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
  { key: "firstName", label: "First name", type: "text", required: true },
  { key: "lastName", label: "Last name", type: "text", required: true },
  { key: "middleInitial", label: "Middle initial", type: "text" },
  { key: "fullName", label: "Full name", type: "text", required: true },
  { key: "streetAddress", label: "Street address", type: "text", required: true },
  { key: "address", label: "Street address", type: "text", required: true },
  { key: "apartment", label: "Apartment or unit", type: "text" },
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
  { key: "emergencyContactEmail", label: "Emergency contact email", type: "email" },
  { key: "bankName", label: "Bank name", type: "text" },
  { key: "routingNumber", label: "Routing number", type: "text", sensitive: true },
  { key: "accountNumber", label: "Account number", type: "text", sensitive: true },
  { key: "tshirtSize", label: "T-shirt size", type: "text" },
  { key: "startDate", label: "Official start date", type: "date" },
  { key: "keyCode", label: "Preferred 5-digit key machine code", type: "text" },
  { key: "signedDate", label: "Date signed", type: "date" },
];

export const PERSONAL_INFO_FIELDS: CanonicalFieldDef[] = [
  { key: "firstName", label: "First Name", type: "text", required: true },
  { key: "middleInitial", label: "Middle Initial", type: "text" },
  { key: "lastName", label: "Last Name", type: "text", required: true },
  { key: "streetAddress", label: "Street Address", type: "text", required: true },
  { key: "apartment", label: "Apartment or Unit", type: "text" },
  { key: "city", label: "City", type: "text", required: true },
  { key: "state", label: "State", type: "text", required: true },
  { key: "zip", label: "ZIP Code", type: "text", required: true },
  { key: "phone", label: "Mobile Phone", type: "phone", required: true },
  { key: "email", label: "Personal Email", type: "email", required: true },
  { key: "dob", label: "Date of Birth", type: "date", required: true },
  { key: "ssn", label: "Social Security Number", type: "ssn", sensitive: true, required: true },
  { key: "emergencyContactName", label: "Emergency Contact Name", type: "text", required: true },
  { key: "emergencyContactRelationship", label: "Relationship", type: "text" },
  { key: "emergencyContactPhone", label: "Emergency Contact Phone", type: "phone", required: true },
  { key: "emergencyContactEmail", label: "Emergency Contact Email", type: "email" },
];

export const STEP1_CANONICAL_KEYS = new Set<CanonicalKey>(PERSONAL_INFO_FIELDS.map((field) => field.key).concat(["fullName", "address"]));

export const AUTOSAVE_DEBOUNCE_MS = 5000;

export const ADMIN_STATUS_FILTERS = [
  { id: "all", label: "All" },
  { id: "assigned", label: "Assigned" },
  { id: "in_progress", label: "In Progress" },
  { id: "submitted", label: "Awaiting Manager Approval" },
  { id: "awaiting_i9", label: "Awaiting I-9 Section 2" },
  { id: "completed", label: "Completed" },
  { id: "voided", label: "Voided" },
] as const;

export const WIZARD_STEPS = [
  { id: 1, key: "info", label: "Your Info" },
  { id: 2, key: "details", label: "Pay, Tax & Forms" },
  { id: 3, key: "policies", label: "Read Packet" },
  { id: 4, key: "sign", label: "Review & Sign" },
] as const;

const CANONICAL_KEY_SET = new Set<string>(CANONICAL_FIELDS.map((field) => field.key));

const CANONICAL_ALIASES: Record<CanonicalKey, string[]> = {
  fullName: ["fullname", "full_name", "employee_name", "employeename", "name", "legalname", "legal_name"],
  firstName: ["firstname", "first_name", "empfirstname", "emp_first_name", "givenname", "employeefirstname"],
  lastName: ["lastname", "last_name", "emplastname", "emp_last_name", "familyname", "employeelastname"],
  middleInitial: ["middleinitial", "middle_initial", "empmiddleinitial", "emp_middle_initial", "middlenameinitial", "mi"],
  address: ["address", "street", "streetaddress", "street_address", "address1", "homeaddress", "home_address", "empaddress", "emp_address"],
  streetAddress: ["streetaddress", "street_address", "address", "street", "empaddress", "emp_address", "homeaddress", "home_address"],
  apartment: ["apartment", "apt", "aptnumber", "apartmentnumber", "unit"],
  city: ["city", "empcity", "emp_city", "cityortown"],
  state: ["state", "province", "empstate", "emp_state"],
  zip: ["zip", "zipcode", "zip_code", "postal", "postalcode", "postal_code", "empzip", "emp_zip"],
  phone: ["phone", "phonenumber", "phone_number", "mobile", "cellphone", "cell", "empphone", "emp_phone", "mobilephonenumber"],
  email: ["email", "emailaddress", "email_address", "empemail", "emp_email", "personalemailaddress"],
  dob: ["dob", "dateofbirth", "date_of_birth", "birthdate", "birth_date", "empdob", "emp_dob"],
  ssn: ["ssn", "socialsecurity", "social_security", "socialsecuritynumber", "social_security_number", "empssn", "emp_ssn"],
  emergencyContactName: ["emergencycontactname", "emergency_contact_name", "emergencyname", "emergency_name", "emergcontactname", "emerg_contact_name"],
  emergencyContactPhone: ["emergencycontactphone", "emergency_contact_phone", "emergencyphone", "emergency_phone", "emergcontactphone", "emerg_contact_phone"],
  emergencyContactEmail: ["emergencycontactemail", "emergency_contact_email", "emergcontactemail", "emerg_contact_email"],
  emergencyContactRelationship: [
    "emergencycontactrelationship",
    "emergency_contact_relationship",
    "emergencyrelationship",
    "relationship",
  ],
  bankName: ["bankname", "bank_name"],
  routingNumber: ["routingnumber", "routing_number", "bankrouting", "bank_routing", "routing"],
  accountNumber: ["accountnumber", "account_number", "bankaccount", "bank_account"],
  signedDate: ["signeddate", "signed_date", "datesigned", "date_signed", "signdate", "sign_date"],
  tshirtSize: ["tshirtsize", "tshirt_size", "emp_tshirt_size", "emptshirtsize"],
  startDate: ["startdate", "start_date", "empstartdate", "emp_start_date", "officialstartdate"],
  keyCode: ["keycode", "key_code", "empkeycode", "emp_key_code"],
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
  if (
    value === "awaiting_i9" ||
    value === "awaiting_i9_section_2" ||
    value === "awaiting_i9_section2" ||
    value === "i9_section_2" ||
    value === "pending_i9"
  ) {
    return "awaiting_i9";
  }
  if (value === "completed" || value === "complete" || value === "signed") return "completed";
  if (value === "voided" || value === "void" || value === "cancelled" || value === "canceled") return "voided";
  return "assigned";
}

export function employeeStatusLabel(status: DocumentAssignmentStatus): string {
  if (status === "assigned") return "Needs Signature";
  if (status === "in_progress") return "In Progress";
  if (status === "submitted") return "Submitted — Awaiting Manager Approval";
  if (status === "awaiting_i9") return "Awaiting I-9 Section 2";
  if (status === "completed") return "Completed";
  return "Voided";
}

export function adminStatusLabel(status: DocumentAssignmentStatus): string {
  if (status === "assigned") return "Assigned";
  if (status === "in_progress") return "In Progress";
  if (status === "submitted") return "Awaiting Manager Approval";
  if (status === "awaiting_i9") return "Awaiting I-9 Section 2";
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
  const haystack = `${name} ${label}`.toLowerCase();
  const compact = slug(`${name} ${label}`);
  if (/(emerg|emergency)/.test(haystack) && /(email|e-mail)/.test(haystack)) return "emergencyContactEmail";
  if (/(emerg|emergency)/.test(haystack) && /(phone|tel)/.test(haystack)) return "emergencyContactPhone";
  if (/(emerg|emergency)/.test(haystack) && /(name)/.test(haystack)) return "emergencyContactName";
  if (/(emerg|emergency)/.test(haystack) && /(relation)/.test(haystack)) return "emergencyContactRelationship";
  if (/(dl.?state|license issued|issued in)/.test(haystack) || compact.includes("empdlstate")) return undefined;
  if (/(city).*(state).*(zip)|city state and zip/.test(haystack)) return undefined;
  if (/first name and middle/.test(haystack) || /f1.?01/.test(haystack)) return undefined;
  if (/middle (name )?initial/.test(haystack)) return "middleInitial";
  if (/w-4 address|street number and name/.test(haystack)) return "streetAddress";

  const candidates = [slug(name), slug(label), compact].filter(Boolean);
  const preferred: CanonicalKey[] = [
    "firstName",
    "lastName",
    "middleInitial",
    "streetAddress",
    "apartment",
    "city",
    "zip",
    "dob",
    "ssn",
    "phone",
    "email",
    "bankName",
    "routingNumber",
    "accountNumber",
    "signedDate",
    "tshirtSize",
    "startDate",
    "keyCode",
    "fullName",
    "state",
    "address",
  ];
  for (const key of preferred) {
    const aliases = CANONICAL_ALIASES[key].map(slug);
    if (candidates.some((candidate) => aliases.includes(candidate))) {
      if (key === "state" && /(dl|license|issued)/.test(haystack)) continue;
      if (key === "address" || key === "streetAddress") {
        if (/(email|e-mail)/.test(haystack)) continue;
      }
      return key === "address" ? "streetAddress" : key;
    }
  }
  return undefined;
}

export function isCanonicalKey(value: unknown): value is CanonicalKey {
  return typeof value === "string" && CANONICAL_KEY_SET.has(value);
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
  const rawLabel = asString(item.label || item.title || name);
  const pdfName = asString(item.pdfName) || name;
  const inferred = inferCanonicalKey(name, rawLabel) || inferCanonicalKey(pdfName, rawLabel);
  const backendKey = asString(item.canonicalKey);
  let canonicalKey = isCanonicalKey(backendKey) ? backendKey : inferred;
  if (canonicalKey === "address") canonicalKey = "streetAddress";
  if (canonicalKey === "city" && /(city).*(state).*(zip)|city, state, and zip/i.test(`${rawLabel} ${name} ${pdfName}`)) {
    canonicalKey = undefined;
  }
  if (canonicalKey === "firstName" && /first name and middle/i.test(rawLabel)) canonicalKey = undefined;
  if (canonicalKey === "state" && /(dl.?state|license issued|issued in)/i.test(`${name} ${rawLabel} ${pdfName}`)) {
    canonicalKey = undefined;
  }
  if (canonicalKey === "phone" && /(emerg|emergency)/i.test(`${name} ${rawLabel} ${pdfName}`)) canonicalKey = "emergencyContactPhone";
  if (canonicalKey === "email" && /(emerg|emergency)/i.test(`${name} ${rawLabel} ${pdfName}`)) canonicalKey = "emergencyContactEmail";
  const role = inferFieldRole(item.role, name, rawLabel, pdfName);
  let type = normalizeFieldType(item.type || item.fieldType, name, rawLabel);
  if (isSignatureLikeField({ name, label: rawLabel, pdfName, type })) type = "signature";
  const field: DocumentField = {
    id: asString(item.id || item._id || name),
    name,
    label: cleanFieldLabel(rawLabel, name, pdfName),
    type,
    page: Math.max(1, asNumber(item.page || item.pageNumber, 1)),
    required: asBool(item.required, false),
    sensitive: false,
    canonicalKey: role === "manager" ? undefined : canonicalKey,
    section: asString(item.section || item.group) || undefined,
    options: Array.isArray(item.options) ? item.options.map((option) => asString(option)).filter(Boolean) : undefined,
    repeated: asBool(item.repeated, false),
    policyId: asString(item.policyId) || undefined,
    role,
    pdfName,
    hidden: asBool(item.hidden, false) || undefined,
    derived: asBool(item.derived, false) || undefined,
    helpText: asString(item.helpText) || undefined,
    questionnaireKey: asString(item.questionnaireKey) || undefined,
  };
  field.sensitive = isSensitiveField({ ...field, sensitive: asBool(item.sensitive, false) });
  return field;
}

export function normalizePolicySection(raw: unknown, index = 0): PolicySection {
  const item = asRecord(raw);
  const pages = Array.isArray(item.pages) ? item.pages.map((page) => Math.max(1, asNumber(page, 1))) : [];
  return {
    id: asString(item.id || item._id || item.key, `policy_${index + 1}`),
    title: asString(item.title || item.name, `Policy ${index + 1}`),
    summary: asString(item.summary || item.description) || undefined,
    body: asString(item.body || item.text || item.content) || undefined,
    page: item.page != null ? Math.max(1, asNumber(item.page, 1)) : pages[0],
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
    packetLayout: normalizePacketLayout(item.packetLayout),
    readAndAcknowledge: normalizeReadAndAcknowledge(item.readAndAcknowledge),
    taxQuestionnaire: item.taxQuestionnaire,
    i9Questionnaire: item.i9Questionnaire,
  };
}

function pageNumbers(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map((page) => Math.max(1, asNumber(page, 0))).filter((page) => page >= 1))].sort((a, b) => a - b);
}

function normalizePacketLayout(raw: unknown): PacketLayout | undefined {
  const item = asRecord(raw);
  if (Object.keys(item).length === 0) return undefined;
  const pages = Array.isArray(item.pages)
    ? item.pages.map((page) => {
        const row = asRecord(page);
        return {
          page: Math.max(1, asNumber(row.page, 1)),
          width: row.width != null ? asNumber(row.width, 0) : undefined,
          height: row.height != null ? asNumber(row.height, 0) : undefined,
          kind: asString(row.kind) || undefined,
          title: asString(row.title) || undefined,
        };
      })
    : [];
  return {
    pageCount: asNumber(item.pageCount, pages.length),
    pages,
    policyPages: pageNumbers(item.policyPages),
    formPages: pageNumbers(item.formPages),
    acknowledgePages: pageNumbers(item.acknowledgePages),
  };
}

function normalizeReadAndAcknowledge(raw: unknown): { policiesOnly: boolean; pages: number[] } | undefined {
  const item = asRecord(raw);
  if (Object.keys(item).length === 0) return undefined;
  return {
    policiesOnly: asBool(item.policiesOnly, true),
    pages: pageNumbers(item.pages),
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
  const values = Object.keys(asRecord(item.values)).length > 0 ? asRecord(item.values) : asRecord(item.fieldValues);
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
    requiresManagerApproval: asBool(item.requiresManagerApproval, asBool(item.requiresCountersign, false)),
    approvingManagerId: asString(item.approvingManagerId) || undefined,
    approvingManagerName: asString(item.approvingManagerName) || undefined,
    managerApprovalSms: normalizeSmsDelivery(item.managerApprovalSms),
    license: normalizeLicenseSummary(item.license),
    approvalLabel: asString(item.approvalLabel) || undefined,
    onboardingChecklistId: asString(item.onboardingChecklistId) || undefined,
    workLocationId: asString(item.workLocationId) || undefined,
    workLocationName: asString(item.workLocationName || item.workLocation) || undefined,
    i9Section2DueDate: dateText(item.i9Section2DueDate || item.i9DueDate) || undefined,
    managerStartDate: dateText(item.managerStartDate || item.startDate) || undefined,
    startDate: dateText(item.startDate) || undefined,
    i9Section2Complete: item.i9Section2Complete === true,
  };
}

function dateText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  return "";
}

function normalizeLicenseSummary(raw: unknown): DocumentAssignment["license"] {
  const item = asRecord(raw);
  if (Object.keys(item).length === 0) return null;
  return {
    entryMethod: asString(item.entryMethod) || undefined,
    hasLicenseNumber: asBool(item.hasLicenseNumber, Boolean(item.licenseNumberLast4)),
    licenseNumberLast4: asString(item.licenseNumberLast4) || undefined,
    licenseState: asString(item.licenseState) || undefined,
    licenseExpiration: asString(item.licenseExpiration) || undefined,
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
  const composed = composeDerivedCanonicalValues(canonicalValues);
  return {
    fieldValues: { ...values, ...asStringMap(extras) },
    canonicalValues: composed,
    step: extras.step,
    taxAnswers: extras.taxAnswers,
  };
}

export function buildPublicSubmitPayload(input: {
  values: Record<string, string>;
  canonicalValues: Record<string, string>;
  signatureDataUrl: string;
  signerName: string;
  consentAccepted: boolean;
  policiesAcknowledged?: boolean;
  taxAnswers?: Record<string, unknown>;
}) {
  return {
    fieldValues: {
      ...input.values,
      policiesAcknowledged: input.policiesAcknowledged ? "true" : "",
    },
    canonicalValues: composeDerivedCanonicalValues(input.canonicalValues),
    signatureDataUrl: input.signatureDataUrl,
    typedSignatureName: input.signerName,
    consentAccepted: true as const,
    taxAnswers: input.taxAnswers,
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
  const summary = asRecord(data.summary);
  if (Object.keys(stats).length > 0 || Object.keys(summary).length > 0) {
    return {
      total: asNumber(stats.total ?? summary.totalAssigned ?? stats.totalAssigned, assignments.length),
      inProgress: asNumber(stats.inProgress ?? stats.in_progress ?? summary.inProgress, 0),
      awaitingCountersign: asNumber(stats.awaitingCountersign ?? stats.awaiting_countersign ?? summary.awaitingCountersign ?? stats.submitted, 0),
      awaitingI9Section2: asNumber(
        stats.awaiting_i9_section2 ?? stats.awaitingI9Section2 ?? summary.awaitingI9Section2 ?? stats.awaiting_i9_section_2,
        0,
      ),
      completed: asNumber(stats.completed ?? summary.completed, 0),
      overdue: asNumber(stats.overdue ?? summary.overdue, 0),
    };
  }
  return {
    total: assignments.length,
    inProgress: assignments.filter((item) => item.status === "in_progress").length,
    awaitingCountersign: assignments.filter((item) => item.status === "submitted").length,
    awaitingI9Section2: assignments.filter((item) => item.status === "awaiting_i9").length,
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
  if (!out.firstName && out.fullName) out.firstName = out.fullName.trim().split(/\s+/)[0];
  if (!out.lastName && out.fullName) out.lastName = out.fullName.trim().split(/\s+/).slice(1).join(" ");
  if (!out.streetAddress && out.address) out.streetAddress = out.address;
  if (!out.address && out.streetAddress) out.address = out.streetAddress;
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
  const remaining = Array.isArray(record.remainingEmployerFields) ? record.remainingEmployerFields : [];
  const managerFields = Array.isArray(record.managerFields)
    ? record.managerFields.map((field, index) => normalizeField(field, index))
    : undefined;
  return {
    assignment,
    template,
    prefill: unwrapPrefill(payload),
    remainingEmployerFields: remaining.map((field) => {
      const row = asRecord(field);
      return {
        name: asString(row.name),
        label: asString(row.label || row.name),
        reason: asString(row.reason) || undefined,
      };
    }).filter((field) => field.name),
    canViewLicense: record.canViewLicense === true,
    managerFields,
    workLocations: Array.isArray(record.workLocations)
      ? record.workLocations.map((item) => {
          const row = asRecord(item);
          const streetAddress = asString(row.streetAddress || row.street || row.address);
          return {
            id: asString(row.id),
            name: asString(row.name),
            streetAddress,
            city: asString(row.city),
            state: asString(row.state),
            zip: asString(row.zip),
            address: asString(row.address) || [streetAddress, asString(row.city), asString(row.state), asString(row.zip)].filter(Boolean).join(", "),
          };
        }).filter((item) => item.id || item.name)
      : [],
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
  const composed = composedFieldValue(field, canonicalValues);
  if (isFilledValue(composed)) return composed;
  if (field.canonicalKey && isFilledValue(canonicalValues[field.canonicalKey])) {
    return formatCanonicalForField(field, canonicalValues[field.canonicalKey]);
  }
  if (field.canonicalKey === "streetAddress" && isFilledValue(canonicalValues.address)) {
    return canonicalValues.address;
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

function choiceSelected(fields: DocumentField[], values: Record<string, string>, group: string): boolean {
  return fields.some((field) => exclusiveChoiceGroup(field) === group && values[field.name] === "true");
}

function fieldLooksLike(field: DocumentField, pattern: RegExp): boolean {
  return pattern.test(`${field.name} ${field.label} ${field.pdfName || ""}`);
}

export function validateCustomPacketChoices(
  template: Pick<DocumentTemplate, "builtIn" | "fields">,
  values: Record<string, string>,
  canonicalValues: Record<string, string> = {},
): { ok: boolean; missing: string[] } {
  if (template.builtIn) return { ok: true, missing: [] };
  const fields = template.fields.filter((field) => field.role !== "manager" && !isEmployerOrManagerField(field));
  const missing: string[] = [];
  if (fields.some((field) => exclusiveChoiceGroup(field) === "i9-citizenship") && !choiceSelected(fields, values, "i9-citizenship")) {
    missing.push("Citizenship or immigration status");
  }
  const exempt = fields.some((field) => fieldLooksLike(field, /exempt from withholding/i) && values[field.name] === "true");
  if (
    fields.some((field) => exclusiveChoiceGroup(field) === "w4-filing-status") &&
    !exempt &&
    !choiceSelected(fields, values, "w4-filing-status")
  ) {
    missing.push("W-4 filing status");
  }
  const directDeposit = fields.some(
    (field) => exclusiveChoiceGroup(field) === "pay-method" && /direct deposit/i.test(`${field.name} ${field.label}`) && values[field.name] === "true",
  );
  if (directDeposit) {
    const bankChecks: Array<[string, RegExp, CanonicalKey]> = [
      ["Bank Name", /bank name/i, "bankName"],
      ["Bank Routing Number", /routing/i, "routingNumber"],
      ["Bank Account Number", /account number/i, "accountNumber"],
    ];
    for (const [label, pattern, key] of bankChecks) {
      const present = fields.some((field) => field.canonicalKey === key || fieldLooksLike(field, pattern));
      const filled = isFilledValue(canonicalValues[key]) || fields.some((field) => (field.canonicalKey === key || fieldLooksLike(field, pattern)) && isFilledValue(values[field.name]));
      if (present && !filled) missing.push(label);
    }
  }
  return { ok: missing.length === 0, missing };
}

export function applyPrefill(
  canonicalValues: Record<string, string>,
  prefill: DocumentPrefill,
): Record<string, string> {
  const next = { ...canonicalValues };
  const mapping: Array<[CanonicalKey, string | undefined]> = [
    ["fullName", prefill.fullName],
    ["firstName", prefill.firstName],
    ["lastName", prefill.lastName],
    ["email", prefill.email],
    ["phone", prefill.phone],
    ["address", prefill.address],
    ["streetAddress", prefill.streetAddress || prefill.address],
    ["city", prefill.city],
    ["state", prefill.state],
    ["zip", prefill.zip],
    ["dob", prefill.dob],
    ["ssn", prefill.ssn],
    ["emergencyContactName", prefill.emergencyContactName],
    ["emergencyContactPhone", prefill.emergencyContactPhone],
    ["emergencyContactRelationship", prefill.emergencyContactRelationship],
    ["emergencyContactEmail", prefill.emergencyContactEmail],
  ];
  for (const [key, value] of mapping) {
    if (!isFilledValue(next[key]) && isFilledValue(value)) next[key] = String(value);
  }
  return composeDerivedCanonicalValues(next);
}

export function mergeCanonicalIntoValues(
  fields: DocumentField[],
  values: Record<string, string>,
  canonicalValues: Record<string, string>,
): Record<string, string> {
  const composed = composeDerivedCanonicalValues(canonicalValues);
  const next = { ...values };
  for (const field of fields) {
    if (field.role === "manager" || isEmployerOrManagerField(field)) continue;
    const derived = composedFieldValue(field, composed);
    if (isFilledValue(derived)) {
      next[field.name] = derived;
      continue;
    }
    if (!field.canonicalKey) continue;
    const shared = composed[field.canonicalKey] || (field.canonicalKey === "streetAddress" ? composed.address : "");
    if (isFilledValue(shared)) next[field.name] = formatCanonicalForField(field, shared);
  }
  const uscisValue = fields
    .map((field) => next[field.name])
    .find((value, index) => isFilledValue(value) && /uscis|a-?number|anumber/i.test(`${fields[index].name} ${fields[index].label}`));
  if (uscisValue) {
    for (const field of fields) {
      if (/uscis|a-?number|anumber/i.test(`${field.name} ${field.label}`) && !isFilledValue(next[field.name])) {
        next[field.name] = uscisValue;
      }
    }
  }
  return applyPdfDateFormats(fields, next);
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
  if (/(acknowledg|handbook|nda|consent)/.test(haystack)) return true;
  if (/\bpolicy\b/.test(`${field.name} ${field.label}`.toLowerCase())) return true;
  return policySections.some((section) => {
    const title = slug(section.title);
    if (!title || /^page\d+$/.test(title) || title.startsWith("page")) return false;
    return haystack.includes(title);
  });
}

export function uniqueFormFields(fields: DocumentField[], policySections: PolicySection[] = []): DocumentField[] {
  const seen = new Set<string>();
  const unique: DocumentField[] = [];
  for (const field of fields) {
    if (field.role === "manager" || isEmployerOrManagerField(field)) continue;
    if (field.hidden || field.derived) continue;
    if (isRemovedFromEmployeePacket(field) || isManagerFilledJobField(field)) continue;
    if (field.canonicalKey && STEP1_CANONICAL_KEYS.has(field.canonicalKey) && field.canonicalKey !== "signedDate") continue;
    if (isComposedField(field)) continue;
    if (isSignatureOrDateField(field) && (field.type === "signature" || field.canonicalKey === "signedDate")) continue;
    if (isPolicyField(field, policySections)) continue;
    const key = /uscis|a-?number|anumber/i.test(`${field.name} ${field.label}`)
      ? "uscisanumber"
      : slug(field.label || field.name);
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

export function inferSection(field: DocumentField): string {
  const haystack = slug(`${field.name} ${field.label} ${field.pdfName || ""}`);
  if (/(bank|routing|account|deposit|directdeposit|paymethod|physicalcheck|paycheck)/.test(haystack)) return "Pay method";
  if (/(w4|withhold|filingstatus|allowance|dependent|f1 0|f1 1|c1 1|c1 2|c1 3)/.test(haystack) || /f1_0|f1_1|c1_1|c1_2|c1_3/.test(field.name)) {
    return "Tax withholding (W-4)";
  }
  if (/(i9|citizen|alien|uscis|passport|cb1|cb2|cb3|cb4|otherlastnames|i94|admissionnumber)/.test(haystack) || /^CB_[1-4]$/.test(field.name)) {
    return "Work authorization (I-9)";
  }
  if (/(tc303|tc257|license|driver|dlnumber|dlstate)/.test(haystack)) return "Driver license";
  if (/(tshirt|keycode|keymachine|department|dayoff|start date|startdate)/.test(haystack)) return "Job details";
  return "Other details";
}

export function derivePolicySections(template: DocumentTemplate): PolicySection[] {
  if (template.policySections.length > 0) return template.policySections;
  const fromFields = template.fields.filter((field) => isPolicyField(field, []));
  if (fromFields.length > 0) {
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
  return packetReviewSections(template);
}

export function canonicalFieldsForTemplate(fields: DocumentField[]): CanonicalFieldDef[] {
  if (fields.length === 0) return PERSONAL_INFO_FIELDS;
  return PERSONAL_INFO_FIELDS;
}

export function validateCanonicalStep(
  canonicalValues: Record<string, string>,
  fields: CanonicalFieldDef[] = PERSONAL_INFO_FIELDS,
): { ok: boolean; missing: string[] } {
  const composed = composeDerivedCanonicalValues(canonicalValues);
  const missing = fields
    .filter((field) => {
      if (!field.required) return false;
      if (field.key === "streetAddress") return !isFilledValue(composed.streetAddress || composed.address);
      return !isFilledValue(composed[field.key]);
    })
    .map((field) => field.label);
  return { ok: missing.length === 0, missing };
}

export function validatePoliciesStep(acknowledged: boolean, policySections: PolicySection[]): { ok: boolean; missing: string[] } {
  if (policySections.length === 0) return { ok: true, missing: [] };
  return acknowledged ? { ok: true, missing: [] } : { ok: false, missing: ["Acknowledge all policies in this packet"] };
}

export function validatePacketReviewStep(
  acknowledged: boolean,
  viewedPages: number[],
  pageCount: number,
  pdfAvailable: boolean,
  requiredPages?: number[],
): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (pdfAvailable && pageCount > 0) {
    const viewed = new Set(viewedPages);
    const pages = requiredPages && requiredPages.length > 0
      ? requiredPages
      : Array.from({ length: pageCount }, (_, index) => index + 1);
    for (const page of pages) {
      if (!viewed.has(page)) {
        missing.push(requiredPages && requiredPages.length > 0 ? "Read every policy page" : "Read every page of the packet");
        break;
      }
    }
  }
  if (!acknowledged) missing.push("Acknowledge that you have read the policies");
  return { ok: missing.length === 0, missing };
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
  taxAnswers?: Record<string, unknown>;
}) {
  return {
    values: input.values,
    canonicalValues: input.canonicalValues,
    signatureDataUrl: input.signatureDataUrl,
    signerName: input.signerName,
    consentAccepted: input.consentAccepted,
    policiesAcknowledged: Boolean(input.policiesAcknowledged),
    taxAnswers: input.taxAnswers,
  };
}

export function todayIsoDate(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function addBusinessDays(start: Date, days: number): Date {
  const next = new Date(start.getTime());
  let added = 0;
  while (added < days) {
    next.setDate(next.getDate() + 1);
    const weekday = next.getDay();
    if (weekday !== 0 && weekday !== 6) added += 1;
  }
  return next;
}

export function i9Section2DueDate(firstDayOfEmployment: string): string {
  const iso = toIsoDateInput(firstDayOfEmployment);
  if (!iso) return "";
  const start = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(start.getTime())) return "";
  return addBusinessDays(start, 3).toISOString().slice(0, 10);
}

export function todayUsDate(now = new Date()): string {
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${mm}/${dd}/${now.getFullYear()}`;
}

export function toIsoDateInput(value: string): string {
  const text = String(value || "").trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const us = text.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (!us) return "";
  return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
}

export function toUsDate(value: string): string {
  const text = String(value || "").trim();
  if (!text) return "";
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return `${iso[2]}/${iso[3]}/${iso[1]}`;
  const us = text.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (!us) return text;
  const year = us[3].length === 2 ? `20${us[3]}` : us[3];
  return `${us[1].padStart(2, "0")}/${us[2].padStart(2, "0")}/${year}`;
}

function inferFieldRole(rawRole: unknown, name: string, label: string, pdfName: string): DocumentFieldRole {
  const role = asString(rawRole).toLowerCase();
  if (role === "manager") return "manager";
  if (isEmployerOrManagerField({ name, label, pdfName, role: "employee" })) return "manager";
  return "employee";
}

export function isEmployerOrManagerField(
  field: Pick<DocumentField, "name" | "label" | "pdfName" | "role">,
): boolean {
  if (field.role === "manager") return true;
  const haystack = `${field.name} ${field.label} ${field.pdfName || ""}`.toLowerCase();
  if (/(signature of employee|employee signature|applicant signature)/.test(haystack)) return false;
  if (
    /(^|[^a-z])(hr[_\s-]|manager|employer|authorized representative|authorised representative|company representative)/.test(
      haystack,
    )
  ) {
    return true;
  }
  if (/\b(f1_12|f1_13|f1_14)\b/.test(haystack) || /f1_1[234]/.test(field.name) || /f1_1[234]/.test(field.pdfName || "")) {
    return true;
  }
  if (
    /(list a|list b|list c|issuing authority|firstdayemployed|first day of employment|s2 todays date|cb_alt|cb alt|31800578|additional information|document title|employers business|document number|expiration date if any)/.test(
      haystack,
    )
  ) {
    if (/(uscis|i-?94|passport|work authorization|alien)/.test(haystack)) return false;
    return true;
  }
  return false;
}

export function isSignatureLikeField(
  field: Pick<DocumentField, "name" | "label" | "type"> & { pdfName?: string },
): boolean {
  if (field.type === "signature") return true;
  const haystack = `${field.name} ${field.label} ${field.pdfName || ""}`.toLowerCase();
  if (/(^|[^a-z])sig[_\s-]/.test(haystack) || /\bsignature\b/.test(haystack)) return true;
  return false;
}

export function cleanFieldLabel(label: string, name = "", pdfName = ""): string {
  const source = `${label} ${name} ${pdfName}`;
  const known: Array<[RegExp, string]> = [
    [/f1_01|first name and middle/i, "First name and middle initial"],
    [/f1_02/i, "Last name"],
    [/f1_03/i, "Home address"],
    [/f1_04|city, state, and zip/i, "City, state, and ZIP"],
    [/f1_05/i, "Social Security number"],
    [/f1_06|qualifying children amount/i, "Qualifying Children Amount"],
    [/f1_07|other dependents amount/i, "Other Dependents Amount"],
    [/f1_08|step 3 total/i, "Step 3 Total Credits"],
    [/f1_09|(?:^| )other income$/i, "Other Income"],
    [/f1_10|(?:^| )deductions$/i, "Deductions"],
    [/f1_11|(?:^| )extra withholding$/i, "Extra Withholding"],
    [/c1_1\[0\]|single or married filing separately/i, "Single or married filing separately"],
    [/c1_1\[1\]|married filing jointly/i, "Married filing jointly"],
    [/c1_1\[2\]|head of household/i, "Head of household"],
    [/c1_2|multiple jobs/i, "Multiple jobs or spouse works"],
    [/c1_3|exempt from withholding/i, "Exempt from withholding"],
    [/^CB_1$|u\.s\. citizen/i, "U.S. citizen"],
    [/^CB_2$|noncitizen national/i, "Noncitizen national"],
    [/3 a lawful permanent resident|enter uscis or anumber/i, "USCIS or A-Number for permanent resident"],
    [/^CB_3$|i-9: lawful permanent resident/i, "Lawful permanent resident"],
    [/^CB_4$|alien authorized to work/i, "Alien authorized to work"],
    [/emp_first_name|employee first name/i, "First name"],
    [/emp_last_name|employee last name/i, "Last name"],
    [/emp_middle_initial|middle initial/i, "Middle initial"],
    [/emp_dob|date of birth/i, "Date of birth"],
    [/emp_ssn|social security/i, "Social Security number"],
    [/emp_phone|mobile phone/i, "Mobile phone"],
    [/emp_address|street address/i, "Street address"],
    [/emp_city|^city$/i, "City"],
    [/emp_state|^state$/i, "State"],
    [/emp_zip|zip code/i, "ZIP code"],
    [/emp_email|personal email/i, "Personal email"],
    [/emp_dl_number|driver'?s license number/i, "Driver's license number"],
    [/emp_dl_state|license issued|driver'?s license state/i, "Driver's License State"],
    [/emerg_contact_name|emergency contact name/i, "Emergency contact name"],
    [/emerg_contact_phone|emergency contact phone/i, "Emergency contact phone"],
    [/emerg_contact_email|emergency contact email/i, "Emergency contact email"],
    [/pay_method_dd|pay by direct deposit/i, "Pay by direct deposit"],
    [/pay_method_check|physical check/i, "Pay by physical check"],
    [/bank_name|^bank name$/i, "Bank name"],
    [/bank_routing|routing number/i, "Bank routing number"],
    [/bank_account|account number/i, "Bank account number"],
    [/emp_department|department or role/i, "Department or role"],
    [/emp_start_date|official start date/i, "Official start date"],
    [/emp_tshirt|t-shirt size/i, "T-shirt size"],
    [/approved day off/i, "Approved day off"],
    [/key.?code|key machine/i, "Preferred 5-digit key machine code"],
    [/uscis or a-?number|uscis anumber|3 a lawful/i, "USCIS or A-Number"],
    [/exp date/i, "Work authorization expiration date"],
    [/i-?94|admission number/i, "Form I-94 admission number"],
    [/foreign passport/i, "Foreign passport number and country"],
    [/other last names/i, "Other Last Names Used (If Any)"],
    [/apt number|apartment/i, "Apartment number"],
  ];
  for (const [pattern, clean] of known) {
    if (pattern.test(source) || pattern.test(name) || pattern.test(pdfName) || pattern.test(label)) {
      if (/other last names/i.test(clean)) return "Other Last Names Used (If Any)";
      return toTitleCaseLabel(clean);
    }
  }
  const human = label
    .replace(/topmostSubform.*?(f\d_\d+|c\d_\d+).*$/i, "$1")
    .replace(/[_\[\].]+/g, " ")
    .replace(/\b(?:W-4\s+){2,}/gi, "W-4 ")
    .replace(/\b(?:I-9\s+){2,}/gi, "I-9 ")
    .replace(/\s+/g, " ")
    .trim();
  if (!human) return "Packet Field";
  return toTitleCaseLabel(human);
}

export function toTitleCaseLabel(value: string): string {
  const small = new Set(["a", "an", "and", "or", "of", "for", "to", "in", "on", "the", "by"]);
  const acronyms = new Set(["SSN", "ZIP", "HR", "PDF", "EIN", "USCIS", "I-9", "W-4", "ID"]);
  return value
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((word, index) => {
      const bare = word.replace(/[^A-Za-z0-9-]/g, "");
      const upper = bare.toUpperCase();
      if (/^u\.?s\.?$/i.test(bare) || /^u\.s\.$/i.test(word)) return word.replace(/u\.?s\.?/i, "U.S.");
      if (/^[abc]$/i.test(bare) && index > 0) return bare.toUpperCase();
      if (acronyms.has(upper) || upper === "I-9" || upper === "W-4") {
        return word.replace(bare, upper);
      }
      const lower = word.toLowerCase();
      if (index > 0 && small.has(lower.replace(/[^a-z]/g, ""))) return lower;
      return lower.replace(/^[a-z]/, (letter) => letter.toUpperCase()).replace(/'([a-z])/g, (_, letter: string) => `'${letter}`);
    })
    .join(" ")
    .replace(/\bSsn\b/g, "SSN")
    .replace(/\bZip\b/g, "ZIP")
    .replace(/\bUscis\b/g, "USCIS");
}

export function composeDerivedCanonicalValues(canonicalValues: Record<string, string>): Record<string, string> {
  const next = { ...canonicalValues };
  const first = (next.firstName || "").trim();
  const last = (next.lastName || "").trim();
  const middle = (next.middleInitial || "").trim();
  if (first || last) next.fullName = [first, middle, last].filter(Boolean).join(" ");
  else if (next.fullName && (!first || !last)) {
    const parts = next.fullName.trim().split(/\s+/);
    if (!next.firstName && parts[0]) next.firstName = parts[0];
    if (!next.lastName && parts.length > 1) next.lastName = parts.slice(parts.length > 2 ? 2 : 1).join(" ") || parts.slice(1).join(" ");
    if (!next.middleInitial && parts.length > 2) next.middleInitial = parts[1].replace(/\./g, "").slice(0, 1);
  }
  if (next.streetAddress && !next.address) next.address = next.streetAddress;
  if (next.address && !next.streetAddress) next.streetAddress = next.address;
  if (next.dob) next.dob = toUsDate(next.dob) || next.dob;
  if (next.startDate) next.startDate = toUsDate(next.startDate) || next.startDate;
  return next;
}

export function composedFieldValue(field: DocumentField, canonicalValues: Record<string, string>): string {
  const composed = composeDerivedCanonicalValues(canonicalValues);
  const haystack = `${field.name} ${field.label} ${field.pdfName || ""}`.toLowerCase();
  if (/f1_01|first name and middle/.test(haystack)) {
    return [composed.firstName, composed.middleInitial].filter(Boolean).join(" ").trim();
  }
  if (/f1_04|city,?\s*state,?\s*(and|&)?\s*zip|city state and zip/.test(haystack)) {
    return [composed.city, composed.state, composed.zip].filter(Boolean).join(", ").replace(/, ([A-Z]{2}), /, ", $1 ");
  }
  if (/f1_03|w-4 street address|w-4 address/.test(haystack)) {
    return [composed.streetAddress || composed.address, composed.apartment].filter(Boolean).join(", ");
  }
  if (field.canonicalKey === "streetAddress" && /(including city|full address)/i.test(field.label)) {
    return [composed.streetAddress, composed.apartment, composed.city, composed.state, composed.zip].filter(Boolean).join(", ");
  }
  if (/(emergency contact name and relationship|emerg contact name)/.test(haystack)) {
    return [composed.emergencyContactName, composed.emergencyContactRelationship].filter(Boolean).join(", ");
  }
  if (/(middle initial)/.test(haystack) && composed.middleInitial) return composed.middleInitial;
  if (/(apt number|apartment)/.test(haystack) && composed.apartment) return composed.apartment;
  return "";
}

function formatCanonicalForField(field: DocumentField, value: string): string {
  if (field.type === "date" || field.canonicalKey === "dob" || field.canonicalKey === "signedDate" || field.canonicalKey === "startDate") {
    return toUsDate(value) || value;
  }
  return value;
}

function isComposedField(field: DocumentField): boolean {
  const haystack = `${field.name} ${field.label} ${field.pdfName || ""}`.toLowerCase();
  return /f1_01|f1_04|first name and middle|city,?\s*state,?\s*(and|&)?\s*zip|city state and zip/.test(haystack);
}

export function applyPdfDateFormats(fields: DocumentField[], values: Record<string, string>): Record<string, string> {
  const next = { ...values };
  for (const field of fields) {
    const current = next[field.name];
    if (!current) continue;
    if (field.type === "date" || field.canonicalKey === "dob" || field.canonicalKey === "signedDate" || field.canonicalKey === "startDate" || /date|dob|mmdd/i.test(`${field.name} ${field.label}`)) {
      next[field.name] = toUsDate(current) || current;
    }
  }
  return next;
}

export function packetReviewSections(template: DocumentTemplate): PolicySection[] {
  const pageCount = Math.max(template.pageCount || 0, ...template.fields.map((field) => field.page), 0);
  if (pageCount <= 0) return [];
  const titles = inferPacketPageTitles(template);
  const sections: PolicySection[] = [];
  for (let page = 1; page <= pageCount; page += 1) {
    sections.push({
      id: `page_${page}`,
      title: titles[page] || `Page ${page}`,
      summary: "Read this page of the packet before you sign.",
      page,
    });
  }
  return sections;
}

function inferPacketPageTitles(template: DocumentTemplate): Record<number, string> {
  const titles: Record<number, string> = {};
  const byPage = groupFieldsByPage(template.fields);
  for (const group of byPage) {
    const haystack = group.fields.map((field) => `${field.name} ${field.label}`).join(" ").toLowerCase();
    if (/(w-4|withhold|f1_01|filing status)/.test(haystack)) titles[group.page] = `Page ${group.page}: IRS Form W-4`;
    else if (/(i-9|citizen|uscis|cb_1)/.test(haystack)) titles[group.page] = `Page ${group.page}: Form I-9`;
    else if (/(background|mvr)/.test(haystack)) titles[group.page] = `Page ${group.page}: Background check consent`;
    else if (/(deduction)/.test(haystack)) titles[group.page] = `Page ${group.page}: Payroll deduction authorization`;
    else if (/(polic)/.test(haystack)) titles[group.page] = `Page ${group.page}: Recon policies`;
    else if (/(direct deposit|bank|first name|new hire)/.test(haystack)) titles[group.page] = `Page ${group.page}: New hire information`;
    else titles[group.page] = `Page ${group.page}`;
  }
  return titles;
}

export function exclusiveChoiceGroup(field: DocumentField): string | undefined {
  const haystack = `${field.name} ${field.label} ${field.pdfName || ""}`;
  if (
    field.type === "checkbox" &&
    (/^CB_[1-4]$/i.test(field.name) ||
      /^CB_[1-4]$/i.test(field.pdfName || "") ||
      /u\.?s\.?\s*citizen|noncitizen national|lawful permanent resident|alien authorized to work/i.test(haystack))
  ) {
    if (/uscis|a-?number|expiration/i.test(haystack) && !/^CB_[1-4]$/i.test(field.name)) return undefined;
    return "i9-citizenship";
  }
  if (/c1_1\[|filing status/i.test(haystack)) return "w4-filing-status";
  if (/pay_method_|pay by direct deposit|pay by physical check/i.test(haystack)) return "pay-method";
  return undefined;
}

export function applyExclusiveChoice(
  fields: DocumentField[],
  values: Record<string, string>,
  field: DocumentField,
  checked: boolean,
): Record<string, string> {
  const next = { ...values, [field.name]: checked ? "true" : "" };
  const group = exclusiveChoiceGroup(field);
  if (!group || !checked) return next;
  for (const other of fields) {
    if (other.name !== field.name && exclusiveChoiceGroup(other) === group) next[other.name] = "";
  }
  return next;
}

export function signerFormFields(fields: DocumentField[]): DocumentField[] {
  return fields.filter(
    (field) =>
      field.role !== "manager" &&
      !isEmployerOrManagerField(field) &&
      field.type !== "signature" &&
      !field.hidden &&
      !field.derived &&
      !isRemovedFromEmployeePacket(field) &&
      !isManagerFilledJobField(field),
  );
}

export function managerFormFields(fields: DocumentField[]): DocumentField[] {
  return fields.filter((field) => field.role === "manager" || isEmployerOrManagerField(field));
}

export function managerFieldDisplayLabel(field: DocumentField, section: string): string {
  const label = toTitleCaseLabel(field.label);
  if (!/^I-9 List [ABC]/.test(section)) return label;
  return label
    .replace(/^I-9 Employer\s+/i, "")
    .replace(/^List [ABC]\s+/i, "")
    .replace(/^Document \d+\s+/i, "")
    .trim() || label;
}

export function i9ConditionalFieldVisible(field: DocumentField, fields: DocumentField[], values: Record<string, string>): boolean {
  const haystack = `${field.name} ${field.label} ${field.pdfName || ""}`.toLowerCase();
  const selected = (pattern: RegExp) =>
    fields.some((item) => exclusiveChoiceGroup(item) === "i9-citizenship" && pattern.test(`${item.name} ${item.label}`) && values[item.name] === "true");
  if (field.type !== "checkbox" && /uscis|a-?number|alien number/.test(haystack) && !/expiration|i-?94|passport/.test(haystack)) {
    return selected(/lawful permanent resident/i) || selected(/alien authorized/i);
  }
  if (field.type !== "checkbox" && /(work authorization expiration|i-?94|admission number|foreign passport)/.test(haystack)) {
    return selected(/alien authorized/i);
  }
  return true;
}

export function groupManagerFields(fields: DocumentField[]): Array<{ section: string; fields: DocumentField[] }> {
  const groups = new Map<string, DocumentField[]>();
  const order: string[] = [];
  for (const field of managerFormFields(fields).filter((item) => item.type !== "signature")) {
    const section = managerFieldSection(field);
    if (!groups.has(section)) {
      groups.set(section, []);
      order.push(section);
    }
    groups.get(section)!.push(field);
  }
  const rank = (section: string) => {
    if (section.startsWith("HR")) return 0;
    const list = section.match(/List ([ABC])/);
    if (list) {
      const doc = section.match(/Document (\d+)/);
      return 10 + (list[1].charCodeAt(0) - 65) * 10 + Number(doc?.[1] || 1);
    }
    if (section.startsWith("I-9")) return 50;
    if (section.startsWith("W-4")) return 60;
    return 70;
  };
  return order
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
    .map((section) => ({
      section,
      fields: (groups.get(section) || []).sort((a, b) => managerFieldOrder(a) - managerFieldOrder(b)),
    }));
}

function managerFieldSection(field: DocumentField): string {
  const haystack = `${field.name} ${field.label} ${field.pdfName || ""}`;
  const listDoc = haystack.match(/list\s*([abc])(?:\s*document\s*(\d+))?/i);
  if (listDoc) {
    const list = listDoc[1].toUpperCase();
    const doc = listDoc[2] || "1";
    return list === "A" ? `I-9 List A, Document ${doc}` : `I-9 List ${list}`;
  }
  if (/w-4|w4/.test(haystack.toLowerCase()) && /employer/.test(haystack.toLowerCase())) return "W-4 Employer";
  if (/i-9|employer/.test(haystack.toLowerCase())) return "I-9 Employer Certification";
  return "HR Review";
}

function managerFieldOrder(field: DocumentField): number {
  const haystack = `${field.name} ${field.label}`.toLowerCase();
  if (/title/.test(haystack)) return 1;
  if (/issuing/.test(haystack)) return 2;
  if (/number/.test(haystack)) return 3;
  if (/expir/.test(haystack)) return 4;
  return 5;
}

export function autocompleteForCanonical(key: CanonicalKey): string | undefined {
  const map: Partial<Record<CanonicalKey, string>> = {
    firstName: "given-name",
    lastName: "family-name",
    middleInitial: "additional-name",
    fullName: "name",
    streetAddress: "address-line1",
    address: "address-line1",
    apartment: "address-line2",
    city: "address-level2",
    state: "address-level1",
    zip: "postal-code",
    phone: "tel",
    email: "email",
    dob: "bday",
  };
  return map[key];
}

export function inputModeForCanonical(field: CanonicalFieldDef): ReactInputMode {
  if (field.type === "phone" || field.key === "ssn" || field.key === "zip" || field.key === "routingNumber" || field.key === "accountNumber") {
    return "numeric";
  }
  if (field.type === "email") return "email";
  return "text";
}

type ReactInputMode = "none" | "text" | "tel" | "url" | "email" | "numeric" | "decimal" | "search";

export function mailtoSigningLink(input: { email?: string; recipientName?: string; signingUrl: string; dealershipName?: string }): string {
  const first = (input.recipientName || "").trim().split(/\s+/)[0] || "there";
  const subject = encodeURIComponent("Please complete your onboarding documents");
  const body = encodeURIComponent(
    `Hi ${first},\n\nPlease fill out and sign your onboarding documents using this link:\n${input.signingUrl}\n\nThank you${input.dealershipName ? `,\n${input.dealershipName}` : ""}`,
  );
  const to = input.email ? encodeURIComponent(input.email) : "";
  return `mailto:${to}?subject=${subject}&body=${body}`;
}

export function canManageDocuments(role: string | undefined): boolean {
  return role === "admin" || role === "manager" || role === "super_admin";
}

function isHrDepartmentName(department?: string | null): boolean {
  const dept = String(department || "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
  if (!dept) return false;
  return dept === "hr" || dept === "human resources" || dept === "humanresources" || dept === "hr department" || dept.includes("human resource");
}

export function canAssignApprovingManager(
  role: string | undefined,
  department?: string | null,
  payrollAccess?: boolean,
): boolean {
  const value = (role || "").toLowerCase();
  if (value === "admin" || value === "super_admin" || value === "owner") return true;
  if (value === "manager" && (isHrDepartmentName(department) || payrollAccess === true)) return true;
  return false;
}

export function canViewEmployeeFile(
  role: string | undefined,
  department?: string | null,
  payrollAccess?: boolean,
): boolean {
  return canAssignApprovingManager(role, department, payrollAccess);
}

export function canCompleteI9Section2(input: {
  role?: string;
  department?: string | null;
  payrollAccess?: boolean;
  name?: string | null;
  userId?: string | null;
  coordinatorId?: string | null;
}): boolean {
  if (canAssignApprovingManager(input.role, input.department, input.payrollAccess)) return true;
  if (/aloiza/i.test(String(input.name || ""))) return true;
  return Boolean(input.userId && input.coordinatorId && input.userId === input.coordinatorId);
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

export const W4_CHILD_CREDIT = 2200;
export const W4_OTHER_DEPENDENT_CREDIT = 500;
export const W4_CHILDREN_COUNT_KEY = "__w4_children_count";
export const W4_OTHER_DEPENDENTS_COUNT_KEY = "__w4_other_dependents_count";
export const PACKET_THANK_YOU =
  "Thank you for signing. Welcome to Action Auto! We're excited to have you on the team!";

export const PLACEHOLDER_ONBOARDING_CHECKLIST: Array<{ id: string; label: string; placeholder: true }> = [
  { id: "placeholder-review-packet", label: "Review the completed onboarding packet", placeholder: true },
  { id: "placeholder-license-on-file", label: "Confirm the driver's license is stored in the employee file", placeholder: true },
  { id: "placeholder-i9-employer", label: "Finish the I-9 employer review", placeholder: true },
  { id: "placeholder-payroll-tax", label: "Set up payroll and tax withholding", placeholder: true },
  { id: "placeholder-systems-access", label: "Grant access to dealership systems and apps", placeholder: true },
];

function fieldHaystack(field: Pick<DocumentField, "name" | "label" | "pdfName">): string {
  return `${field.name} ${field.label} ${field.pdfName || ""}`.toLowerCase();
}

export function isRemovedFromEmployeePacket(field: DocumentField): boolean {
  return /t-?shirt/.test(fieldHaystack(field)) || field.canonicalKey === "tshirtSize";
}

export function isManagerFilledJobField(field: DocumentField): boolean {
  const haystack = fieldHaystack(field);
  if (field.canonicalKey === "startDate") return true;
  return /(department or role|emp_department|official start date|emp_start_date|approved days? off)/.test(haystack);
}

export function isW4Field(field: DocumentField): boolean {
  const haystack = fieldHaystack(field);
  return (
    exclusiveChoiceGroup(field) === "w4-filing-status" ||
    /(w-4|withhold|filing status|qualifying children|other dependents|step 3 total|other income|extra withholding|multiple jobs|exempt from withholding|f1_0[6-9]|f1_1[01]|c1_2|c1_3)/.test(
      haystack,
    ) ||
    /f1_0[6-9]|f1_1[01]|c1_1\[|c1_2|c1_3/.test(field.name)
  );
}

export function w4FieldKind(
  field: DocumentField,
):
  | "filing"
  | "childrenAmount"
  | "otherAmount"
  | "totalCredits"
  | "otherIncome"
  | "deductions"
  | "extraWithholding"
  | "multipleJobs"
  | "exempt"
  | null {
  const haystack = fieldHaystack(field);
  if (exclusiveChoiceGroup(field) === "w4-filing-status") return "filing";
  if (/f1_06|qualifying children/.test(haystack)) return "childrenAmount";
  if (/f1_07|other dependents/.test(haystack)) return "otherAmount";
  if (/f1_08|step 3 total/.test(haystack)) return "totalCredits";
  if (/f1_09|(?:^| )other income$/.test(haystack) || /other income/.test(haystack)) return "otherIncome";
  if (/f1_10|(?:^| )deductions$/.test(haystack) || (/\bdeductions\b/.test(haystack) && !/payroll deduction/.test(haystack))) {
    return "deductions";
  }
  if (/f1_11|extra withholding/.test(haystack)) return "extraWithholding";
  if (/c1_2|multiple jobs/.test(haystack)) return "multipleJobs";
  if (/c1_3|exempt from withholding/.test(haystack)) return "exempt";
  return isW4Field(field) ? "filing" : null;
}

export function filingStatusShowsDependents(fields: DocumentField[], values: Record<string, string>): boolean {
  return fields.some((field) => {
    if (exclusiveChoiceGroup(field) !== "w4-filing-status" || values[field.name] !== "true") return false;
    return /married|head of household/i.test(`${field.name} ${field.label}`);
  });
}

export function computeW4Credits(childrenCount: number, otherDependentsCount: number): {
  childrenAmount: string;
  otherAmount: string;
  totalCredits: string;
} {
  const children = Math.max(0, Math.floor(Number(childrenCount) || 0));
  const others = Math.max(0, Math.floor(Number(otherDependentsCount) || 0));
  const childrenAmount = children * W4_CHILD_CREDIT;
  const otherAmount = others * W4_OTHER_DEPENDENT_CREDIT;
  return {
    childrenAmount: childrenAmount ? String(childrenAmount) : "",
    otherAmount: otherAmount ? String(otherAmount) : "",
    totalCredits: childrenAmount + otherAmount ? String(childrenAmount + otherAmount) : "",
  };
}

export function applyW4ComputedValues(
  fields: DocumentField[],
  values: Record<string, string>,
  childrenCount: number,
  otherDependentsCount: number,
): Record<string, string> {
  const credits = computeW4Credits(childrenCount, otherDependentsCount);
  const next: Record<string, string> = {
    ...values,
    [W4_CHILDREN_COUNT_KEY]: String(Math.max(0, Math.floor(Number(childrenCount) || 0))),
    [W4_OTHER_DEPENDENTS_COUNT_KEY]: String(Math.max(0, Math.floor(Number(otherDependentsCount) || 0))),
  };
  for (const field of fields) {
    const kind = w4FieldKind(field);
    if (kind === "childrenAmount") next[field.name] = credits.childrenAmount;
    if (kind === "otherAmount") next[field.name] = credits.otherAmount;
    if (kind === "totalCredits") next[field.name] = credits.totalCredits;
  }
  return next;
}

export function readW4Counts(values: Record<string, string>, fields: DocumentField[] = []): {
  childrenCount: number;
  otherDependentsCount: number;
} {
  const storedChildren = Number(values[W4_CHILDREN_COUNT_KEY]);
  const storedOthers = Number(values[W4_OTHER_DEPENDENTS_COUNT_KEY]);
  if (Number.isFinite(storedChildren) || Number.isFinite(storedOthers)) {
    return {
      childrenCount: Number.isFinite(storedChildren) ? storedChildren : 0,
      otherDependentsCount: Number.isFinite(storedOthers) ? storedOthers : 0,
    };
  }
  const childrenAmount = fields.find((field) => w4FieldKind(field) === "childrenAmount");
  const otherAmount = fields.find((field) => w4FieldKind(field) === "otherAmount");
  const childrenDollars = Number(childrenAmount ? values[childrenAmount.name] : 0) || 0;
  const otherDollars = Number(otherAmount ? values[otherAmount.name] : 0) || 0;
  return {
    childrenCount: childrenDollars ? Math.round(childrenDollars / W4_CHILD_CREDIT) : 0,
    otherDependentsCount: otherDollars ? Math.round(otherDollars / W4_OTHER_DEPENDENT_CREDIT) : 0,
  };
}

export function isFillOutPacketPage(page: number, fields: DocumentField[]): boolean {
  return fields.some((field) => {
    if (field.page !== page) return false;
    if (field.canonicalKey && STEP1_CANONICAL_KEYS.has(field.canonicalKey)) return true;
    const haystack = fieldHaystack(field);
    return /(i-9|w-4|citizen|uscis|withhold|filing status|direct deposit|bank |routing|account number|t-?shirt|department|start date|driver.?s license|emergency contact|first name|social security)/.test(
      haystack,
    );
  });
}

export function packetPolicyPages(
  template: Pick<DocumentTemplate, "pageCount" | "fields" | "policySections" | "packetLayout" | "readAndAcknowledge">,
): number[] {
  const fromContract = template.readAndAcknowledge?.pages?.length
    ? template.readAndAcknowledge.pages
    : template.packetLayout?.acknowledgePages?.length
      ? template.packetLayout.acknowledgePages
      : template.packetLayout?.policyPages?.length
        ? template.packetLayout.policyPages
        : [];
  if (fromContract.length > 0) return [...new Set(fromContract)].sort((a, b) => a - b);
  const pageCount = Math.max(template.pageCount || 0, ...template.fields.map((field) => field.page), 0);
  if (pageCount <= 0) return [];
  const fromSections = template.policySections
    .map((section) => section.page)
    .filter((page): page is number => typeof page === "number" && page >= 1);
  if (fromSections.length > 0) {
    return [...new Set(fromSections)].filter((page) => !isFillOutPacketPage(page, template.fields)).sort((a, b) => a - b);
  }
  const policyPages: number[] = [];
  for (let page = 1; page <= pageCount; page += 1) {
    if (!isFillOutPacketPage(page, template.fields)) policyPages.push(page);
  }
  return policyPages.length > 0 ? policyPages : Array.from({ length: pageCount }, (_, index) => index + 1);
}

export function isLegallyRequiredEmployerTaxField(field: DocumentField): boolean {
  const haystack = fieldHaystack(field);
  if (/f1_1[234]/.test(haystack) || /f1_1[234]/.test(field.name) || /f1_1[234]/.test(field.pdfName || "")) return true;
  return /(employer.?s name|employer identification|\bein\b|first date of employment|first day of employment)/.test(haystack);
}

export function isEmployeeTaxField(field: DocumentField): boolean {
  return isW4Field(field) && !isLegallyRequiredEmployerTaxField(field);
}

export function managerApprovalFormFields(fields: DocumentField[]): DocumentField[] {
  return managerFormFields(fields).filter((field) => {
    if (field.type === "signature") return false;
    if (isEmployeeTaxField(field)) return false;
    return true;
  });
}

export function managerJobDetailFields(fields: DocumentField[]): DocumentField[] {
  return fields.filter((field) => isManagerFilledJobField(field) && field.type !== "signature");
}

export type LicenseScanFields = {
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

export function applyLicenseScanToPacket(
  canonicalValues: Record<string, string>,
  values: Record<string, string>,
  fields: DocumentField[],
  license: LicenseScanFields,
): { canonicalValues: Record<string, string>; values: Record<string, string> } {
  const nextCanonical = { ...canonicalValues };
  if (license.firstName) nextCanonical.firstName = license.firstName;
  if (license.lastName) nextCanonical.lastName = license.lastName;
  if (license.middleName) nextCanonical.middleInitial = license.middleName.replace(/\./g, "").slice(0, 1);
  if (license.street) {
    nextCanonical.streetAddress = license.street;
    nextCanonical.address = license.street;
  }
  if (license.city) nextCanonical.city = license.city;
  if (license.state) nextCanonical.state = license.state;
  if (license.postalCode) nextCanonical.zip = license.postalCode;
  if (license.dateOfBirth) nextCanonical.dob = license.dateOfBirth;
  const nextValues = { ...values };
  for (const field of fields) {
    const haystack = fieldHaystack(field);
    if (license.licenseNumber && /(driver.?s license number|emp_dl_number|dl number)/.test(haystack)) {
      nextValues[field.name] = license.licenseNumber;
    }
    if ((license.licenseState || license.state) && /(driver.?s license state|emp_dl_state|license issued)/.test(haystack)) {
      nextValues[field.name] = license.licenseState || license.state || "";
    }
  }
  return { canonicalValues: composeDerivedCanonicalValues(nextCanonical), values: nextValues };
}

export function employeePacketFieldsForStep2(fields: DocumentField[], policySections: PolicySection[] = []): DocumentField[] {
  return uniqueFormFields(fields, policySections).filter((field) => !isW4Field(field));
}

export type TaxAnswers = {
  filingStatus: "single" | "married" | "head_of_household" | "";
  multipleJobs: boolean;
  exemptFromWithholding: boolean;
  claimDependents: boolean;
  qualifyingChildrenCount: number;
  otherDependentsCount: number;
  hasOtherIncome: boolean;
  otherIncome: string;
  hasDeductions: boolean;
  deductions: string;
  wantsExtraWithholding: boolean;
  extraWithholding: string;
  citizenship: "citizen" | "noncitizen_national" | "permanent_resident" | "alien_authorized" | "";
  uscisNumber: string;
  workAuthorizationExpires: string;
  i94Number: string;
  foreignPassport: string;
};

export function buildTaxAnswers(
  fields: DocumentField[],
  values: Record<string, string>,
): TaxAnswers {
  const selected = (group: string, pattern: RegExp) =>
    fields.some((field) => exclusiveChoiceGroup(field) === group && pattern.test(`${field.name} ${field.label}`) && values[field.name] === "true");
  const filingStatus: TaxAnswers["filingStatus"] = selected("w4-filing-status", /married filing jointly/i)
    ? "married"
    : selected("w4-filing-status", /head of household/i)
      ? "head_of_household"
      : selected("w4-filing-status", /single|separately/i)
        ? "single"
        : "";
  const citizenship: TaxAnswers["citizenship"] = selected("i9-citizenship", /u\.?s\.? citizen/i)
    ? "citizen"
    : selected("i9-citizenship", /noncitizen national/i)
      ? "noncitizen_national"
      : selected("i9-citizenship", /permanent resident/i)
        ? "permanent_resident"
        : selected("i9-citizenship", /alien authorized/i)
          ? "alien_authorized"
          : "";
  const counts = readW4Counts(values, fields);
  const fieldValueFor = (kind: ReturnType<typeof w4FieldKind>) => {
    const field = fields.find((item) => w4FieldKind(item) === kind);
    return field ? values[field.name] || "" : "";
  };
  const textFor = (pattern: RegExp) => {
    const field = fields.find((item) => pattern.test(`${item.name} ${item.label} ${item.pdfName || ""}`));
    return field ? values[field.name] || "" : "";
  };
  const multipleJobs = fields.some((field) => w4FieldKind(field) === "multipleJobs" && values[field.name] === "true");
  const exempt = fields.some((field) => w4FieldKind(field) === "exempt" && values[field.name] === "true");
  const otherIncome = fieldValueFor("otherIncome");
  const deductions = fieldValueFor("deductions");
  const extraWithholding = fieldValueFor("extraWithholding");
  const claimDependents = !exempt && (counts.childrenCount > 0 || counts.otherDependentsCount > 0 || filingStatusShowsDependents(fields, values));
  return {
    filingStatus,
    multipleJobs,
    exemptFromWithholding: exempt,
    claimDependents,
    qualifyingChildrenCount: claimDependents ? counts.childrenCount : 0,
    otherDependentsCount: claimDependents ? counts.otherDependentsCount : 0,
    hasOtherIncome: Boolean(otherIncome),
    otherIncome,
    hasDeductions: Boolean(deductions),
    deductions,
    wantsExtraWithholding: Boolean(extraWithholding),
    extraWithholding,
    citizenship,
    uscisNumber: textFor(/uscis|a-?number/i),
    workAuthorizationExpires: textFor(/work authorization expiration|exp date/i),
    i94Number: textFor(/i-?94|admission number/i),
    foreignPassport: textFor(/foreign passport/i),
  };
}
