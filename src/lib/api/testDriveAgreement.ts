import { apiClient } from "@/lib/api-client";
import {
  publicAgreementErrorCode,
  publicAgreementPath,
  staffAgreementPath,
  unwrapLeadState,
  unwrapPublicAgreement,
  unwrapSendResult,
  unwrapSignedDetail,
  type PublicAgreement,
  type PublicAgreementErrorCode,
  type TestDriveLeadState,
  type TestDriveSignedDetail,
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

export async function fetchLeadTestDriveAgreement(leadId: string): Promise<TestDriveLeadState> {
  try {
    const res = await apiClient.get(staffAgreementPath(leadId));
    const state = unwrapLeadState(res.data);
    if (!state) throw new Error("The agreement status could not be read.");
    return state;
  } catch (error) {
    if (isMissingEndpoint(error)) throw new TestDriveAgreementUnavailableError();
    throw error;
  }
}

export async function sendLeadTestDriveAgreement(
  leadId: string,
  body: { vehicleId?: string; vehicle?: Partial<TestDriveVehicle>; clientRequestId?: string },
) {
  const res = await apiClient.post(staffAgreementPath(leadId, "/send"), body);
  return unwrapSendResult(res.data);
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
