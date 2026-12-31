import { apiClient } from "@/lib/api-client";
import {
  publicAddendumCopyPath,
  publicAddendumPath,
  publicAgreementErrorCode,
  publicAgreementPath,
  publicCopyPath,
  staffAgreementLocationsPath,
  staffAgreementPath,
  unwrapLeadLocations,
  unwrapLeadState,
  unwrapLicenseImages,
  unwrapPublicAddendum,
  unwrapPublicAgreement,
  unwrapSendResult,
  unwrapSignedDetail,
  type PublicAddendum,
  type PublicAgreement,
  type PublicAgreementErrorCode,
  type SendAgreementVehicleInput,
  type TestDriveLeadState,
  type TestDriveSignedDetail,
  type TestDriveStore,
  type TestDriveVehicle,
} from "@/lib/test-drive-agreement";

export class PublicTestDriveAgreementError extends Error {
  code: PublicAgreementErrorCode;
  status: number;
  constructor(code: PublicAgreementErrorCode, message: string, status: number) {
    super(message);
    this.name = "PublicTestDriveAgreementError";
    this.code = code;
    this.status = status;
  }
}

export class TestDriveAgreementUnavailableError extends Error {
  constructor() {
    super("Test drive agreements are not available yet.");
    this.name = "TestDriveAgreementUnavailableError";
  }
}

function isMissingEndpoint(error: unknown): boolean {
  const status = (error as { response?: { status?: number } } | null)?.response?.status;
  return status === 404 || status === 501 || status === 405;
}

let availabilityProbe: Promise<boolean> | null = null;

function endpointLooksMissing(error: unknown): boolean {
  const status = (error as { response?: { status?: number; data?: unknown } } | null)?.response?.status;
  const data = (error as { response?: { data?: unknown } } | null)?.response?.data;
  if (status === 501 || status === 405) return true;
  if (status !== 404) return false;
  if (typeof data === "string" && /cannot get/i.test(data)) return true;
  if (data && typeof data === "object") {
    const message = String((data as { message?: unknown }).message || "");
    if (/lead not found|agreement not found|signed agreement not found/i.test(message)) return false;
    if (/cannot get/i.test(message)) return true;
  }
  return true;
}

export async function probeTestDriveAgreementAvailable(): Promise<boolean> {
  if (!availabilityProbe) {
    availabilityProbe = apiClient
      .get(staffAgreementPath("000000000000000000000000"))
      .then(() => true)
      .catch((error) => {
        const status = (error as { response?: { status?: number } } | null)?.response?.status;
        if (status === 401 || status === 403) return true;
        if (endpointLooksMissing(error)) return false;
        return Boolean(status);
      });
  }
  return availabilityProbe;
}

export async function fetchLeadTestDriveAgreement(leadId: string): Promise<TestDriveLeadState> {
  try {
    const res = await apiClient.get(staffAgreementPath(leadId));
    const state = unwrapLeadState(res.data);
    if (!state) throw new Error("The agreement status could not be read.");
    return state;
  } catch (error) {
    if (isMissingEndpoint(error) && endpointLooksMissing(error)) throw new TestDriveAgreementUnavailableError();
    throw error;
  }
}

export async function sendLeadTestDriveAgreement(
  leadId: string,
  body: {
    vehicleId?: string;
    vehicle?: Partial<TestDriveVehicle>;
    vehicleIds?: string[];
    vehicles?: SendAgreementVehicleInput[];
    locationId?: string;
    clientRequestId?: string;
  },
) {
  const res = await apiClient.post(staffAgreementPath(leadId, "/send"), body);
  return unwrapSendResult(res.data);
}

export async function fetchTestDriveLocations(leadId: string): Promise<{
  stores: TestDriveStore[];
  defaultStoreId: string | null;
}> {
  const res = await apiClient.get(staffAgreementLocationsPath(leadId));
  const parsed = unwrapLeadLocations(res.data);
  return { stores: parsed.stores, defaultStoreId: parsed.defaultStoreId };
}

export async function addUnsignedAgreementVehicle(
  leadId: string,
  body: { vehicleId?: string; vehicle?: Partial<TestDriveVehicle> },
) {
  const res = await apiClient.post(staffAgreementPath(leadId, "/vehicles"), body);
  return unwrapSendResult(res.data);
}

export async function removeUnsignedAgreementVehicle(
  leadId: string,
  body: { vehicleId?: string; vin?: string; stock?: string; index?: number },
) {
  const res = await apiClient.post(staffAgreementPath(leadId, "/vehicles/remove"), body);
  return unwrapSendResult(res.data);
}

export async function updateUnsignedAgreementLocation(leadId: string, locationId: string) {
  const res = await apiClient.patch(staffAgreementPath(leadId, "/location"), { locationId });
  return unwrapSendResult(res.data);
}

export async function addSignedAgreementVehicle(
  leadId: string,
  body: { vehicleId?: string; vehicle?: Partial<TestDriveVehicle>; clientRequestId?: string },
) {
  const res = await apiClient.post(staffAgreementPath(leadId, "/addendum"), body);
  return unwrapSendResult(res.data);
}

export async function downloadTestDriveAddendumPdf(leadId: string, agreementId: string, addendumId: string): Promise<Blob> {
  const res = await apiClient.get(
    staffAgreementPath(leadId, `/${encodeURIComponent(agreementId)}/addendums/${encodeURIComponent(addendumId)}/pdf`),
    { responseType: "blob" },
  );
  return res.data as Blob;
}

export async function resendLeadTestDriveAgreement(leadId: string, clientRequestId?: string) {
  const res = await apiClient.post(staffAgreementPath(leadId, "/resend"), clientRequestId ? { clientRequestId } : {});
  return unwrapSendResult(res.data);
}

export async function fetchSignedTestDriveAgreement(leadId: string, agreementId: string): Promise<TestDriveSignedDetail> {
  const res = await apiClient.get(staffAgreementPath(leadId, `/${encodeURIComponent(agreementId)}`));
  const detail = unwrapSignedDetail(res.data);
  if (!detail) throw new Error("The signed agreement could not be opened.");
  return detail;
}

export async function downloadTestDriveAgreementPdf(leadId: string, agreementId: string): Promise<Blob> {
  const res = await apiClient.get(staffAgreementPath(leadId, `/${encodeURIComponent(agreementId)}/pdf`), {
    responseType: "blob",
  });
  return res.data as Blob;
}

async function readPublicError(response: Response): Promise<PublicTestDriveAgreementError> {
  const payload = await response.json().catch(() => ({}));
  const code = publicAgreementErrorCode(response.status, payload);
  const record = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const message =
    (typeof record.message === "string" && record.message) ||
    (typeof record.error === "string" && record.error) ||
    (code === "EXPIRED"
      ? "This signing link has expired."
      : code === "SIGNED"
        ? "This test drive agreement has already been signed."
        : code === "INVALID"
          ? "This signing link is invalid."
          : "This agreement could not be opened.");
  return new PublicTestDriveAgreementError(code, message, response.status);
}

export async function getPublicTestDriveAgreement(token: string): Promise<PublicAgreement> {
  const response = await fetch(publicAgreementPath(token), { cache: "no-store" });
  if (!response.ok) throw await readPublicError(response);
  const payload = await response.json().catch(() => null);
  const detail = unwrapPublicAgreement(payload);
  if (!detail) throw new PublicTestDriveAgreementError("INVALID", "This signing link is invalid.", response.status);
  return detail;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) throw new PublicTestDriveAgreementError("UNAVAILABLE", "Take the license photos again.", 400);
  const bytes = Uint8Array.from(atob(match[2]), (char) => char.charCodeAt(0));
  return new Blob([bytes], { type: match[1] });
}

export async function uploadPublicLicensePhotos(
  token: string,
  photos: { frontDataUrl: string; backDataUrl: string; aamvaText?: string },
): Promise<{ stored: boolean; extracted: Record<string, string> | null; extractionSource: string }> {
  const body = new FormData();
  body.append("front", dataUrlToBlob(photos.frontDataUrl), "front.jpg");
  body.append("back", dataUrlToBlob(photos.backDataUrl), "back.jpg");
  const barcode = String(photos.aamvaText || "").trim();
  if (barcode) {
    body.append("aamvaText", barcode);
    body.append("barcodeText", barcode);
  }
  const response = await fetch(publicAgreementPath(token, "/license-photos"), {
    method: "POST",
    body,
    cache: "no-store",
  });
  if (!response.ok) throw await readPublicError(response);
  const payload = await response.json().catch(() => null);
  const data = payload && typeof payload === "object" ? ((payload as { data?: Record<string, unknown> }).data || payload) as Record<string, unknown> : {};
  if (!data.stored) throw new PublicTestDriveAgreementError("UNAVAILABLE", "The license photos could not be saved. Try again.", response.status);
  return {
    stored: true,
    extracted: data.extracted && typeof data.extracted === "object" ? data.extracted as Record<string, string> : null,
    extractionSource: typeof data.extractionSource === "string" ? data.extractionSource : "none",
  };
}

export async function fetchDealLicenseImages(dealId: string): Promise<{ licenseFrontUrl: string | null; licenseBackUrl: string | null }> {
  const res = await apiClient.get(`/api/leads/license-images/deal/${encodeURIComponent(dealId)}`);
  return unwrapLicenseImages(res.data) || { licenseFrontUrl: null, licenseBackUrl: null };
}

export async function fetchLeadLicenseImageBlob(path: string): Promise<Blob> {
  const res = await apiClient.get(path, { responseType: "blob" });
  return res.data as Blob;
}

export async function submitPublicTestDriveAgreement(token: string, body: Record<string, unknown>): Promise<PublicAgreement> {
  const response = await fetch(publicAgreementPath(token, "/submit"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!response.ok) throw await readPublicError(response);
  const payload = await response.json().catch(() => null);
  const detail = unwrapPublicAgreement(payload);
  if (!detail) throw new PublicTestDriveAgreementError("UNAVAILABLE", "The signed agreement could not be confirmed.", response.status);
  return detail;
}

export async function getPublicTestDriveAddendum(token: string): Promise<PublicAddendum> {
  const response = await fetch(publicAddendumPath(token), { cache: "no-store" });
  if (!response.ok) throw await readPublicError(response);
  const payload = await response.json().catch(() => null);
  const detail = unwrapPublicAddendum(payload);
  if (!detail) throw new PublicTestDriveAgreementError("INVALID", "This signing link is invalid.", response.status);
  return detail;
}

export async function submitPublicTestDriveAddendum(
  token: string,
  body: {
    sameTermsAcknowledged: true;
    sameInfoAcknowledged: true;
    insuranceAcknowledged: true;
    signatureDataUrl: string;
  },
): Promise<PublicAddendum> {
  const response = await fetch(publicAddendumPath(token, "/submit"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!response.ok) throw await readPublicError(response);
  const payload = await response.json().catch(() => null);
  const detail = unwrapPublicAddendum(payload);
  if (!detail) throw new PublicTestDriveAgreementError("UNAVAILABLE", "The signed addendum could not be confirmed.", response.status);
  return detail;
}

async function readPublicPdf(path: string): Promise<Blob> {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) throw await readPublicError(response);
  const type = response.headers.get("content-type") || "";
  if (type.includes("application/json")) throw await readPublicError(response);
  return response.blob();
}

export async function downloadPublicSignedCopyPdf(token: string): Promise<Blob> {
  return readPublicPdf(publicCopyPath(token));
}

export async function downloadPublicAddendumCopyPdf(token: string): Promise<Blob> {
  return readPublicPdf(publicAddendumCopyPath(token));
}
