/**
 * Test-drive agreement helpers. Pure functions so unit tests can load this
 * file without the API client. License fields stay in memory only.
 */

export const TEST_DRIVE_AGREEMENT_PUBLIC_PREFIX = "/test-drive-agreement";
export const TEST_DRIVE_ADDENDUM_PUBLIC_PREFIX = "/test-drive-agreement-addendum";
export const TEST_DRIVE_COPY_PUBLIC_PREFIX = "/test-drive-agreement-copy";
export const TEST_DRIVE_ADDENDUM_COPY_PUBLIC_PREFIX = "/test-drive-agreement-addendum-copy";
export const MAX_AGREEMENT_VEHICLES = 6;

export function isCustomerTestDrivePath(path: string | null | undefined): boolean {
  const value = String(path || "");
  return (
    value === TEST_DRIVE_AGREEMENT_PUBLIC_PREFIX ||
    value.startsWith(`${TEST_DRIVE_AGREEMENT_PUBLIC_PREFIX}/`) ||
    value.startsWith(`${TEST_DRIVE_COPY_PUBLIC_PREFIX}/`) ||
    value.startsWith(`${TEST_DRIVE_ADDENDUM_PUBLIC_PREFIX}/`) ||
    value.startsWith(`${TEST_DRIVE_ADDENDUM_COPY_PUBLIC_PREFIX}/`)
  );
}

export type TestDriveAgreementStatus = "pending_send" | "sent" | "signed" | "expired";
export type TestDriveVehicleCoverage = "unsigned" | "original" | "addendum_pending" | "addendum_signed";
export type TestDriveAddendumStatus = "pending_send" | "sent" | "signed" | "expired";

export interface TestDriveVehicle {
  year: string;
  make: string;
  model: string;
  trim: string;
  vin: string;
  stock: string;
  label: string;
  vehicleId?: string | null;
}

export interface TestDriveStore {
  id: string;
  code: string;
  name: string;
  address: string;
}

export interface TestDriveAgreementVehicle extends TestDriveVehicle {
  id: string | null;
  coverage: TestDriveVehicleCoverage;
  addendumId: string | null;
}

export interface TestDriveAddendumSummary {
  id: string;
  status: TestDriveAddendumStatus;
  vehicle: TestDriveVehicle;
  sentAt: string | null;
  signedAt: string | null;
  expiresAt: string | null;
  lastSmsError: string | null;
  signatureDataUrl: string | null;
}

export interface TestDriveBlocker {
  code: string;
  message: string;
}

export interface TestDriveAgreementSummary {
  id: string;
  status: TestDriveAgreementStatus;
  vehicle: TestDriveVehicle;
  vehicles: TestDriveAgreementVehicle[];
  store: TestDriveStore | null;
  addenda: TestDriveAddendumSummary[];
  sentAt: string | null;
  lastSentAt: string | null;
  sendCount: number;
  expiresAt: string | null;
  signedAt: string | null;
  lastSmsError: string | null;
  lastPostSignSmsError: string | null;
  disclosureVersion: string;
  licenseFrontUrl?: string | null;
  licenseBackUrl?: string | null;
}

export interface TestDriveLeadState {
  leadId: string;
  dealershipName: string;
  customerFirstName: string;
  suggestedVehicle: TestDriveVehicle | null;
  canSend: boolean;
  blockers: TestDriveBlocker[];
  disclosure: { version: string; text: string };
  latest: TestDriveAgreementSummary | null;
  agreements: TestDriveAgreementSummary[];
  stores: TestDriveStore[];
  defaultStoreId: string | null;
  salesAgentName: string;
  salesAgentLocationStatus: string;
}

export interface TestDriveSigner {
  firstName: string;
  middleName: string;
  lastName: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  dateOfBirth: string;
  licenseNumber: string;
  licenseState: string;
  licenseExpiration: string;
  insuranceCarrier: string;
}

export interface TestDriveSignedDetail extends TestDriveAgreementSummary {
  dealershipName: string;
  disclosureText: string;
  disclosureAcknowledged: boolean;
  entryMethod: "scan" | "manual" | "photo" | null;
  signer: TestDriveSigner | null;
  signatureDataUrl: string | null;
  signatureSha256: string | null;
  licenseFrontUrl: string | null;
  licenseBackUrl: string | null;
}

export interface PublicAgreementUnsigned {
  status: "sent";
  dealershipName: string;
  customerFirstName: string;
  vehicle: TestDriveVehicle;
  vehicles: TestDriveVehicle[];
  store: TestDriveStore | null;
  disclosure: { version: string; text: string };
  expiresAt: string | null;
  licensePhotosUploaded: boolean;
}

export interface PublicAgreementSigned {
  status: "signed";
  dealershipName: string;
  vehicle: TestDriveVehicle;
  vehicles: TestDriveVehicle[];
  store: TestDriveStore | null;
  signedAt: string | null;
}

export interface PublicAddendumUnsigned {
  status: "sent";
  dealershipName: string;
  customerFirstName: string;
  vehicle: TestDriveVehicle;
  store: TestDriveStore | null;
  insuranceCarrier: string;
  statement: string;
  originalSignedAt: string | null;
  expiresAt: string | null;
}

export interface PublicAddendumSigned {
  status: "signed";
  dealershipName: string;
  vehicle: TestDriveVehicle;
  signedAt: string | null;
}

export type PublicAddendum = PublicAddendumUnsigned | PublicAddendumSigned;

export interface PublicSignedCopyAddendum {
  id: string;
  vehicle: TestDriveVehicle;
  signedAt: string | null;
  signatureDataUrl: string | null;
}

export interface PublicSignedCopy {
  status: "signed";
  dealershipName: string;
  store: TestDriveStore | null;
  vehicles: TestDriveAgreementVehicle[];
  signedAt: string | null;
  disclosureText: string;
  signerName: string;
  insuranceCarrier: string;
  signatureDataUrl: string | null;
  addenda: PublicSignedCopyAddendum[];
  pdfAvailable: boolean;
}

export interface SendAgreementVehicleInput {
  vehicleId?: string;
  vehicle?: Partial<TestDriveVehicle>;
}

export type PublicAgreement = PublicAgreementUnsigned | PublicAgreementSigned;

export type PublicAgreementErrorCode = "INVALID" | "EXPIRED" | "SIGNED" | "UNAVAILABLE";

export interface CustomerAgreementForm {
  firstName: string;
  middleName: string;
  lastName: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  dateOfBirth: string;
  licenseNumber: string;
  licenseState: string;
  licenseExpiration: string;
  insuranceCarrier: string;
  disclosureAcknowledged: boolean;
  signatureDataUrl: string;
  entryMethod: "scan" | "manual";
  licenseFrontDataUrl: string;
  licenseBackDataUrl: string;
  aamvaText: string;
}

export const emptyCustomerForm = (firstName = ""): CustomerAgreementForm => ({
  firstName: firstName.trim(),
  middleName: "",
  lastName: "",
  street: "",
  city: "",
  state: "",
  postalCode: "",
  dateOfBirth: "",
  licenseNumber: "",
  licenseState: "",
  licenseExpiration: "",
  insuranceCarrier: "",
  disclosureAcknowledged: false,
  signatureDataUrl: "",
  entryMethod: "manual",
  licenseFrontDataUrl: "",
  licenseBackDataUrl: "",
  aamvaText: "",
});

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {};

const asString = (value: unknown, fallback = "") => (typeof value === "string" ? value : fallback);

const asNumber = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);

export function vehicleLabel(vehicle: Partial<TestDriveVehicle> | null | undefined): string {
  if (!vehicle) return "";
  if (vehicle.label && vehicle.label.trim()) return vehicle.label.trim();
  const name = [vehicle.year, vehicle.make, vehicle.model, vehicle.trim].map((part) => String(part || "").trim()).filter(Boolean).join(" ");
  const stock = String(vehicle.stock || "").trim();
  return [name, stock ? `#${stock}` : ""].filter(Boolean).join(" ");
}

export function normalizeVehicle(raw: unknown): TestDriveVehicle {
  const item = asRecord(raw);
  const vehicle: TestDriveVehicle = {
    year: asString(item.year),
    make: asString(item.make),
    model: asString(item.model),
    trim: asString(item.trim),
    vin: asString(item.vin),
    stock: asString(item.stock || item.stockNumber),
    label: "",
    vehicleId: asString(item.vehicleId || item.id) || null,
  };
  vehicle.label = asString(item.label) || vehicleLabel(vehicle);
  return vehicle;
}

function normalizeStatus(value: unknown): TestDriveAgreementStatus {
  if (value === "pending_send" || value === "sent" || value === "signed" || value === "expired") return value;
  return "sent";
}

function normalizeAddendumStatus(value: unknown): TestDriveAddendumStatus {
  if (value === "pending_send" || value === "sent" || value === "signed" || value === "expired") return value;
  return "sent";
}

function normalizeCoverage(value: unknown, fallback: TestDriveVehicleCoverage): TestDriveVehicleCoverage {
  if (value === "unsigned" || value === "original" || value === "addendum_pending" || value === "addendum_signed") return value;
  if (value === "covered" || value === "signed") return "original";
  if (value === "pending") return "addendum_pending";
  return fallback;
}

export function normalizeStore(raw: unknown): TestDriveStore | null {
  const item = asRecord(raw);
  const id = asString(item.id || item._id || item.locationId || item.storeId || item.code);
  const name = asString(item.name || item.label);
  const street = asString(item.streetAddress);
  const city = asString(item.city);
  const region = [asString(item.state).toUpperCase(), asString(item.zip || item.postalCode)].filter(Boolean).join(" ");
  const composed = [street, city, region].filter(Boolean).join(", ");
  const address = asString(item.fullAddress || item.address) || composed;
  const code = asString(item.code || item.storeCode);
  if (!id && !name && !code) return null;
  return {
    id: id || code || name,
    code: code || id,
    name: name || code || id,
    address,
  };
}

export function storeAddressText(store: Pick<TestDriveStore, "name" | "address"> | null | undefined): string {
  if (!store) return "";
  return [store.name, store.address].map((part) => String(part || "").trim()).filter(Boolean).join(", ");
}

function sameVehicle(a: TestDriveVehicle, b: TestDriveVehicle): boolean {
  if (a.vehicleId && b.vehicleId && a.vehicleId === b.vehicleId) return true;
  if (a.vin && b.vin && a.vin === b.vin) return true;
  if (a.stock && b.stock && a.stock === b.stock) return true;
  return vehicleLabel(a).toLowerCase() === vehicleLabel(b).toLowerCase() && Boolean(vehicleLabel(a));
}

export function vehiclesFromAgreement(raw: unknown, fallbackVehicle: TestDriveVehicle, signed: boolean): TestDriveAgreementVehicle[] {
  const item = asRecord(raw);
  const rows = Array.isArray(item.vehicles) ? item.vehicles : [];
  const addenda = Array.isArray(item.addenda) ? item.addenda : Array.isArray(item.addendums) ? item.addendums : [];
  const fallbackCoverage: TestDriveVehicleCoverage = signed ? "original" : "unsigned";
  const source = rows.length > 0 ? rows : [fallbackVehicle];
  return source.map((row) => {
    const vehicle = normalizeVehicle(row);
    const record = asRecord(row);
    const addendum = addenda.map(normalizeAddendum).find((entry) => entry && sameVehicle(entry.vehicle, vehicle));
    const inferred: TestDriveVehicleCoverage = addendum
      ? addendum.status === "signed"
        ? "addendum_signed"
        : "addendum_pending"
      : fallbackCoverage;
    return {
      ...vehicle,
      id: asString(record.id || record._id || vehicle.vehicleId) || null,
      coverage: normalizeCoverage(record.coverage || record.signatureStatus, inferred),
      addendumId: asString(record.addendumId) || addendum?.id || null,
    };
  });
}

export function publicVehicles(raw: unknown, fallbackVehicle: TestDriveVehicle): TestDriveVehicle[] {
  const item = asRecord(raw);
  const rows = Array.isArray(item.vehicles) ? item.vehicles.map(normalizeVehicle).filter((vehicle) => vehicleLabel(vehicle)) : [];
  if (rows.length > 0) return rows;
  return vehicleLabel(fallbackVehicle) ? [fallbackVehicle] : [];
}

export function vehiclesLabel(vehicles: Array<Partial<TestDriveVehicle>> | null | undefined): string {
  const labels = (vehicles || []).map((vehicle) => vehicleLabel(vehicle)).filter(Boolean);
  return labels.join(", ");
}

export function coverageLabel(coverage: TestDriveVehicleCoverage | null | undefined): string {
  if (coverage === "original") return "Covered by original signature";
  if (coverage === "addendum_pending") return "Addendum pending";
  if (coverage === "addendum_signed") return "Addendum signed";
  return "On this agreement";
}

export function defaultAddendumStatement(insuranceCarrier = ""): string {
  const carrier = insuranceCarrier.trim();
  const insurance = carrier
    ? `Your same information, including insurance carrier ${carrier}, applies to this vehicle.`
    : "Your same information, including your insurance carrier, applies to this vehicle.";
  return `The same terms as your signed test drive agreement apply to this vehicle. ${insurance}`;
}

function normalizeAddendum(raw: unknown): TestDriveAddendumSummary | null {
  const item = asRecord(raw);
  const id = asString(item.id || item._id);
  if (!id) return null;
  return {
    id,
    status: normalizeAddendumStatus(item.status),
    vehicle: normalizeVehicle(item.vehicle),
    sentAt: asString(item.sentAt) || null,
    signedAt: asString(item.signedAt) || null,
    expiresAt: asString(item.expiresAt) || null,
    lastSmsError: asString(item.lastSmsError) || null,
    signatureDataUrl: asString(item.signatureDataUrl) || null,
  };
}

export function normalizeSummary(raw: unknown): TestDriveAgreementSummary | null {
  const item = asRecord(raw);
  const id = asString(item.id || item._id);
  if (!id) return null;
  const status = normalizeStatus(item.status);
  const vehicle = normalizeVehicle(item.vehicle);
  const addendaRaw = Array.isArray(item.addenda) ? item.addenda : Array.isArray(item.addendums) ? item.addendums : [];
  const addenda = addendaRaw.map(normalizeAddendum).filter((row): row is TestDriveAddendumSummary => Boolean(row));
  return {
    id,
    status,
    vehicle,
    vehicles: vehiclesFromAgreement({ ...item, addenda }, vehicle, status === "signed"),
    store: normalizeStore(item.location || item.store),
    addenda,
    sentAt: asString(item.sentAt) || null,
    lastSentAt: asString(item.lastSentAt) || null,
    sendCount: asNumber(item.sendCount),
    expiresAt: asString(item.expiresAt) || null,
    signedAt: asString(item.signedAt) || null,
    lastSmsError: asString(item.lastSmsError) || null,
    lastPostSignSmsError: asString(item.lastPostSignSmsError) || null,
    disclosureVersion: asString(item.disclosureVersion),
    licenseFrontUrl: licensePhotoFrom(item, "front"),
    licenseBackUrl: licensePhotoFrom(item, "back"),
  };
}

export function unwrapLeadState(payload: unknown): TestDriveLeadState | null {
  const root = asRecord(payload);
  const data = asRecord(root.data && typeof root.data === "object" ? root.data : payload);
  const leadId = asString(data.leadId);
  if (!leadId) return null;
  const disclosure = asRecord(data.disclosure);
  const blockers = Array.isArray(data.blockers)
    ? data.blockers
        .map((row) => {
          const item = asRecord(row);
          const code = asString(item.code);
          const message = asString(item.message);
          return code || message ? { code, message } : null;
        })
        .filter((row): row is TestDriveBlocker => Boolean(row))
    : [];
  const agreements = Array.isArray(data.agreements)
    ? data.agreements.map(normalizeSummary).filter((row): row is TestDriveAgreementSummary => Boolean(row))
    : [];
  const locationRows = Array.isArray(data.locations) ? data.locations : Array.isArray(data.stores) ? data.stores : [];
  const stores = locationRows.map(normalizeStore).filter((row): row is TestDriveStore => Boolean(row));
  const defaultLocation = normalizeStore(data.defaultLocation);
  const salesAgent = asRecord(data.salesAgent);
  return {
    leadId,
    dealershipName: asString(data.dealershipName),
    customerFirstName: asString(data.customerFirstName),
    suggestedVehicle: data.suggestedVehicle ? normalizeVehicle(data.suggestedVehicle) : null,
    canSend: data.canSend !== false && blockers.length === 0,
    blockers,
    disclosure: { version: asString(disclosure.version), text: asString(disclosure.text) },
    latest: data.latest ? normalizeSummary(data.latest) : agreements[0] || null,
    agreements,
    stores,
    defaultStoreId: defaultLocation?.id || asString(data.defaultStoreId || data.assignedStoreId || data.defaultStoreCode) || stores[0]?.id || null,
    salesAgentName: asString(salesAgent.name),
    salesAgentLocationStatus: asString(salesAgent.locationStatus),
  };
}

export function unwrapLeadLocations(payload: unknown): { stores: TestDriveStore[]; defaultStoreId: string | null; salesAgentName: string; salesAgentLocationStatus: string } {
  const root = asRecord(payload);
  const data = asRecord(root.data && typeof root.data === "object" ? root.data : payload);
  const locationRows = Array.isArray(data.locations) ? data.locations : Array.isArray(data.stores) ? data.stores : [];
  const stores = locationRows.map(normalizeStore).filter((row): row is TestDriveStore => Boolean(row));
  const defaultLocation = normalizeStore(data.defaultLocation);
  const salesAgent = asRecord(data.salesAgent);
  return {
    stores,
    defaultStoreId: defaultLocation?.id || stores[0]?.id || null,
    salesAgentName: asString(salesAgent.name),
    salesAgentLocationStatus: asString(salesAgent.locationStatus),
  };
}

export function unwrapSendResult(payload: unknown): { agreement: TestDriveAgreementSummary | null; signingUrl: string; duplicate: boolean } {
  const root = asRecord(payload);
  const data = asRecord(root.data && typeof root.data === "object" ? root.data : payload);
  return {
    agreement: normalizeSummary(data.agreement),
    signingUrl: asString(data.signingUrl),
    duplicate: Boolean(data.duplicate),
  };
}

export function unwrapSignedDetail(payload: unknown): TestDriveSignedDetail | null {
  const root = asRecord(payload);
  const data = asRecord(root.data && typeof root.data === "object" ? root.data : payload);
  const summary = normalizeSummary(data);
  if (!summary) return null;
  const signerRaw = asRecord(data.signer);
  const signer: TestDriveSigner | null = data.signer
    ? {
        firstName: asString(signerRaw.firstName),
        middleName: asString(signerRaw.middleName),
        lastName: asString(signerRaw.lastName),
        street: asString(signerRaw.street),
        city: asString(signerRaw.city),
        state: asString(signerRaw.state),
        postalCode: asString(signerRaw.postalCode),
        dateOfBirth: asString(signerRaw.dateOfBirth),
        licenseNumber: asString(signerRaw.licenseNumber),
        licenseState: asString(signerRaw.licenseState),
        licenseExpiration: asString(signerRaw.licenseExpiration),
        insuranceCarrier: asString(signerRaw.insuranceCarrier),
      }
    : null;
  return {
    ...summary,
    dealershipName: asString(data.dealershipName),
    disclosureText: asString(data.disclosureText),
    disclosureAcknowledged: Boolean(data.disclosureAcknowledged),
    entryMethod: data.entryMethod === "scan" || data.entryMethod === "manual" || data.entryMethod === "photo" ? data.entryMethod : null,
    signer,
    signatureDataUrl: asString(data.signatureDataUrl) || null,
    signatureSha256: asString(data.signatureSha256) || null,
    licenseFrontUrl: licensePhotoFrom(data, "front"),
    licenseBackUrl: licensePhotoFrom(data, "back"),
  };
}

export function unwrapPublicAgreement(payload: unknown): PublicAgreement | null {
  const root = asRecord(payload);
  const data = asRecord(root.data && typeof root.data === "object" ? root.data : payload);
  const status = asString(data.status);
  const vehicle = normalizeVehicle(data.vehicle);
  const vehicles = publicVehicles(data, vehicle);
  const store = normalizeStore(data.location || data.store);
  const dealershipName = asString(data.dealershipName);
  if (status === "signed") {
    return { status: "signed", dealershipName, vehicle, vehicles, store, signedAt: asString(data.signedAt) || null };
  }
  if (status === "sent") {
    const disclosure = asRecord(data.disclosure);
    return {
      status: "sent",
      dealershipName,
      customerFirstName: asString(data.customerFirstName),
      vehicle,
      vehicles,
      store,
      disclosure: { version: asString(disclosure.version), text: asString(disclosure.text) },
      expiresAt: asString(data.expiresAt) || null,
      licensePhotosUploaded: Boolean(data.licensePhotosUploaded),
    };
  }
  return null;
}

export function unwrapPublicAddendum(payload: unknown): PublicAddendum | null {
  const root = asRecord(payload);
  const data = asRecord(root.data && typeof root.data === "object" ? root.data : payload);
  const status = asString(data.status);
  const vehicle = normalizeVehicle(data.vehicle);
  const dealershipName = asString(data.dealershipName);
  if (status === "signed") {
    return { status: "signed", dealershipName, vehicle, signedAt: asString(data.signedAt) || null };
  }
  if (status === "sent" || status === "pending_send") {
    const insuranceCarrier = asString(data.insuranceCarrier);
    return {
      status: "sent",
      dealershipName,
      customerFirstName: asString(data.customerFirstName),
      vehicle,
      store: normalizeStore(data.location || data.store),
      insuranceCarrier,
      statement: asString(data.statement) || defaultAddendumStatement(insuranceCarrier),
      originalSignedAt: asString(data.originalSignedAt) || null,
      expiresAt: asString(data.expiresAt) || null,
    };
  }
  return null;
}

export function unwrapPublicSignedCopy(payload: unknown): PublicSignedCopy | null {
  const root = asRecord(payload);
  const data = asRecord(root.data && typeof root.data === "object" ? root.data : payload);
  if (asString(data.status) && asString(data.status) !== "signed") return null;
  const dealershipName = asString(data.dealershipName);
  if (!dealershipName && !data.vehicle && !Array.isArray(data.vehicles)) return null;
  const vehicle = normalizeVehicle(data.vehicle);
  const vehicles = vehiclesFromAgreement(data, vehicle, true);
  const addenda = Array.isArray(data.addenda)
    ? data.addenda
        .map((row) => {
          const item = asRecord(row);
          const id = asString(item.id || item._id);
          if (!id) return null;
          return {
            id,
            vehicle: normalizeVehicle(item.vehicle),
            signedAt: asString(item.signedAt) || null,
            signatureDataUrl: asString(item.signatureDataUrl) || null,
          };
        })
        .filter((row): row is PublicSignedCopyAddendum => Boolean(row))
    : [];
  const signer = asRecord(data.signer);
  const signerName =
    asString(data.signerName) ||
    [asString(signer.firstName), asString(signer.middleName), asString(signer.lastName)].filter(Boolean).join(" ");
  return {
    status: "signed",
    dealershipName,
    store: normalizeStore(data.location || data.store),
    vehicles,
    signedAt: asString(data.signedAt) || null,
    disclosureText: asString(data.disclosureText || asRecord(data.disclosure).text),
    signerName,
    insuranceCarrier: asString(data.insuranceCarrier || signer.insuranceCarrier),
    signatureDataUrl: asString(data.signatureDataUrl) || null,
    addenda,
    pdfAvailable: data.pdfAvailable !== false,
  };
}

export function publicAgreementErrorCode(status: number, payload: unknown): PublicAgreementErrorCode {
  const record = asRecord(payload);
  const code = asString(record.code).toUpperCase();
  if (code === "EXPIRED" || status === 410) return "EXPIRED";
  if (code === "SIGNED" || status === 409) return "SIGNED";
  if (status === 404 || code === "INVALID") return "INVALID";
  return "UNAVAILABLE";
}

export function publicAgreementPath(token: string, suffix = ""): string {
  return `/api/public/test-drive-agreements/${encodeURIComponent(token)}${suffix}`;
}

export function publicAddendumPath(token: string, suffix = ""): string {
  return `/api/public/test-drive-agreements/addendums/${encodeURIComponent(token)}${suffix}`;
}

export function publicCopyPath(token: string): string {
  return `/api/public/test-drive-agreements/copies/${encodeURIComponent(token)}`;
}

export function publicAddendumCopyPath(token: string): string {
  return `/api/public/test-drive-agreements/addendum-copies/${encodeURIComponent(token)}`;
}

export function staffAgreementPath(leadId: string, suffix = ""): string {
  return `/api/leads/${encodeURIComponent(leadId)}/test-drive-agreement${suffix}`;
}

export function staffAgreementLocationsPath(leadId: string): string {
  return staffAgreementPath(leadId, "/locations");
}

export function blockerCopy(blocker: TestDriveBlocker): string {
  if (blocker.message) return blocker.message;
  switch (blocker.code) {
    case "NO_PHONE":
      return "This lead has no phone number, so the agreement can't be texted.";
    case "LEAD_CLOSED":
      return "This lead is closed, so a new text can't be sent.";
    case "SMS_OPTED_OUT":
      return "This customer replied STOP, so texting is turned off.";
    case "CONTACT_RESTRICTED":
      return "This customer asked not to be contacted.";
    case "CONTACT_RESTRICTION_UNAVAILABLE":
      return "Contact restrictions couldn't be checked. Try again in a moment.";
    default:
      return "This agreement can't be sent right now.";
  }
}

export function staffErrorMessage(error: unknown, fallback: string): string {
  const err = error as { response?: { status?: number; data?: { message?: unknown; data?: unknown } }; message?: string } | null;
  const status = err?.response?.status;
  const data = err?.response?.data;
  const blockers = Array.isArray(data?.data) ? (data?.data as TestDriveBlocker[]) : [];
  if (blockers[0]) return blockerCopy(blockers[0]);
  if (typeof data?.message === "string" && data.message.trim()) return data.message.trim();
  if (status === 404) return "This test drive agreement isn't available.";
  if (status === 409) return "This agreement was just sent. Wait a moment before sending it again.";
  if (typeof err?.message === "string" && err.message.trim() && !/network error/i.test(err.message)) return err.message;
  return fallback;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STATE = /^[A-Z]{2}$/;
const POSTAL = /^(\d{5}(-\d{4})?|[A-Z]\d[A-Z] ?\d[A-Z]\d)$/i;
const LICENSE = /^[A-Z0-9-]{4,30}$/i;

function parseDateOnly(value: string): Date | null {
  if (!DATE.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date;
}

function ageOn(dob: Date, now: Date): number {
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const month = now.getUTCMonth() - dob.getUTCMonth();
  if (month < 0 || (month === 0 && now.getUTCDate() < dob.getUTCDate())) age -= 1;
  return age;
}

export type CustomerDetailField =
  | "firstName"
  | "lastName"
  | "street"
  | "city"
  | "state"
  | "postalCode"
  | "dateOfBirth"
  | "licenseNumber"
  | "licenseState"
  | "licenseExpiration"
  | "insuranceCarrier";

export function customerDetailErrors(form: CustomerAgreementForm, now = new Date()): Partial<Record<CustomerDetailField, string>> {
  const errors: Partial<Record<CustomerDetailField, string>> = {};
  if (!form.firstName.trim()) errors.firstName = "Enter your first name.";
  if (!form.lastName.trim()) errors.lastName = "Enter your last name.";
  if (!form.street.trim()) errors.street = "Enter your street address.";
  if (!form.city.trim()) errors.city = "Enter your city.";
  if (!STATE.test(form.state.trim().toUpperCase())) errors.state = "Enter a two-letter state, such as UT.";
  if (!POSTAL.test(form.postalCode.trim().replace(/\s+/g, ""))) errors.postalCode = "Enter a valid ZIP code.";
  const dob = parseDateOnly(form.dateOfBirth.trim());
  if (!dob) errors.dateOfBirth = "Enter your date of birth.";
  else {
    const age = ageOn(dob, now);
    if (age < 18) errors.dateOfBirth = "The driver must be at least 18 years old.";
    else if (age > 100) errors.dateOfBirth = "Check the date of birth. The driver must be 18 or older.";
  }
  if (!LICENSE.test(form.licenseNumber.trim())) errors.licenseNumber = "Enter a valid license number.";
  if (!STATE.test(form.licenseState.trim().toUpperCase())) errors.licenseState = "Enter the two-letter issuing state.";
  const expires = parseDateOnly(form.licenseExpiration.trim());
  if (!expires) errors.licenseExpiration = "Enter the license expiration date.";
  else {
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    if (expires.getTime() < today.getTime()) errors.licenseExpiration = "This license is expired. A current license is required for the test drive.";
  }
  if (form.insuranceCarrier.trim().length < 2) errors.insuranceCarrier = "Enter your insurance carrier.";
  return errors;
}

export function validateCustomerDetails(form: CustomerAgreementForm, now = new Date()): string | null {
  const errors = customerDetailErrors(form, now);
  return Object.values(errors)[0] || null;
}

export function validateCustomerForm(form: CustomerAgreementForm, now = new Date()): string | null {
  const details = validateCustomerDetails(form, now);
  if (details) return details;
  if (!form.disclosureAcknowledged) return "Read the agreement and check the box before signing.";
  if (!form.signatureDataUrl.startsWith("data:image/png;base64,")) return "Sign with your finger in the box.";
  if (!form.licenseFrontDataUrl.startsWith("data:image/")) return "Take a photo of the front of your license.";
  if (!form.licenseBackDataUrl.startsWith("data:image/")) return "Take a photo of the back of your license.";
  return null;
}

export function formatUsDate(value: string | null | undefined): string {
  const raw = String(value || "").trim();
  const dateOnly = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (dateOnly) return `${dateOnly[2]}/${dateOnly[3]}/${dateOnly[1]}`;
  const parsed = raw ? new Date(raw) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) return raw;
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  return `${month}/${day}/${parsed.getFullYear()}`;
}

export function formatUsDateTime(value: string | null | undefined): string {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return formatUsDate(raw);
  const localDate = `${String(parsed.getMonth() + 1).padStart(2, "0")}/${String(parsed.getDate()).padStart(2, "0")}/${parsed.getFullYear()}`;
  let hours = parsed.getHours();
  const minutes = String(parsed.getMinutes()).padStart(2, "0");
  const suffix = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${localDate} ${hours}:${minutes} ${suffix}`;
}

export function formatSignerAddress(signer: Pick<TestDriveSigner, "street" | "city" | "state" | "postalCode"> | null | undefined): string {
  if (!signer) return "";
  const city = signer.city.trim();
  const region = [signer.state.trim().toUpperCase(), signer.postalCode.trim()].filter(Boolean).join(" ");
  return [signer.street.trim(), city, region].filter(Boolean).join(", ");
}

export function buildSubmitPayload(form: CustomerAgreementForm, disclosureVersion: string) {
  return {
    firstName: form.firstName.trim(),
    middleName: form.middleName.trim(),
    lastName: form.lastName.trim(),
    street: form.street.trim(),
    city: form.city.trim(),
    state: form.state.trim().toUpperCase(),
    postalCode: form.postalCode.trim().toUpperCase(),
    dateOfBirth: form.dateOfBirth.trim(),
    licenseNumber: form.licenseNumber.trim().toUpperCase(),
    licenseState: form.licenseState.trim().toUpperCase(),
    licenseExpiration: form.licenseExpiration.trim(),
    insuranceCarrier: form.insuranceCarrier.trim(),
    disclosureAcknowledged: true,
    disclosureVersion,
    signatureDataUrl: form.signatureDataUrl,
    entryMethod: form.entryMethod,
    ...(form.aamvaText.trim() ? { aamvaText: form.aamvaText, barcodeText: form.aamvaText } : {}),
  };
}

export function unwrapLicenseImages(payload: unknown): { licenseFrontUrl: string | null; licenseBackUrl: string | null } | null {
  const root = asRecord(payload);
  const data = asRecord(root.data && typeof root.data === "object" ? root.data : payload);
  const licenseFrontUrl = licensePhotoFrom(data, "front");
  const licenseBackUrl = licensePhotoFrom(data, "back");
  if (!licenseFrontUrl && !licenseBackUrl) return null;
  return { licenseFrontUrl, licenseBackUrl };
}

export function licensePhotoFrom(raw: unknown, side: "front" | "back"): string | null {
  const data = asRecord(raw);
  const photos = asRecord(data.licensePhotos || data.licenseImages || data.photos);
  const keys = side === "front"
    ? [data.licenseFrontUrl, data.licenseFrontDataUrl, data.licenseFront, data.frontPhoto, photos.front, photos.licenseFront]
    : [data.licenseBackUrl, data.licenseBackDataUrl, data.licenseBack, data.backPhoto, photos.back, photos.licenseBack];
  for (const value of keys) {
    const text = asString(value);
    if (text) return text;
  }
  return null;
}

export function statusLabel(status: TestDriveAgreementStatus | null | undefined): string {
  if (status === "signed") return "Signed";
  if (status === "expired") return "Link expired";
  if (status === "sent") return "Sent, waiting for signature";
  if (status === "pending_send") return "Not sent yet";
  return "Not sent";
}

export function pickDefaultStore(stores: TestDriveStore[], defaultStoreId: string | null | undefined): TestDriveStore | null {
  if (!stores.length) return null;
  if (defaultStoreId) {
    const match = stores.find((store) => store.id === defaultStoreId || store.code === defaultStoreId);
    if (match) return match;
  }
  return stores[0] || null;
}

export function sendVehiclesPayload(vehicles: SendAgreementVehicleInput[]): {
  vehicleId?: string;
  vehicle?: Partial<TestDriveVehicle>;
  vehicleIds?: string[];
  vehicles: SendAgreementVehicleInput[];
} {
  const first = vehicles[0];
  const vehicleIds = vehicles.map((row) => row.vehicleId).filter((id): id is string => Boolean(id));
  return {
    ...(first?.vehicleId ? { vehicleId: first.vehicleId } : {}),
    ...(first?.vehicle ? { vehicle: first.vehicle } : {}),
    ...(vehicleIds.length === vehicles.length && vehicleIds.length > 0 ? { vehicleIds } : {}),
    vehicles,
  };
}
