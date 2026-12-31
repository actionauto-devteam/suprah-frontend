import type {
  PublicAddendumUnsigned,
  PublicAgreementUnsigned,
  PublicSignedCopy,
  TestDriveLeadState,
  TestDriveStore,
} from "@/lib/test-drive-agreement";

const sampleLicense = (side: "FRONT" | "BACK") =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#f8fafc"/><rect x="16" y="16" width="608" height="368" fill="none" stroke="#334155" stroke-width="4"/><text x="40" y="80" font-size="28" font-family="sans-serif" fill="#0f172a">SAMPLE LICENSE ${side}</text><text x="40" y="130" font-size="20" font-family="sans-serif" fill="#475569">NOT A REAL LICENSE</text><text x="40" y="180" font-size="18" font-family="sans-serif" fill="#475569">Jordan Lee · Example only</text></svg>`,
  )}`;

export const PREVIEW_LICENSE_FRONT = sampleLicense("FRONT");
export const PREVIEW_LICENSE_BACK = sampleLicense("BACK");

export const PREVIEW_STORES: TestDriveStore[] = [
  { id: "orem", code: "orem", name: "Orem", address: "100 Example Blvd, Orem, UT 84057" },
  { id: "lehi", code: "lehi", name: "Lehi", address: "200 Sample Rd, Lehi, UT 84043" },
];

const accord = {
  year: "2021",
  make: "Honda",
  model: "Accord",
  trim: "Sport",
  vin: "1HGCM82633A004352",
  stock: "W2101",
  label: "2021 Honda Accord Sport #W2101",
  vehicleId: "veh-accord",
};

const civic = {
  year: "2022",
  make: "Honda",
  model: "Civic",
  trim: "EX",
  vin: "2HGFC2F59NH000001",
  stock: "W2208",
  label: "2022 Honda Civic EX #W2208",
  vehicleId: "veh-civic",
};

const rav4 = {
  year: "2020",
  make: "Toyota",
  model: "RAV4",
  trim: "XLE",
  vin: "JTMRWRFV0LD000001",
  stock: "W2014",
  label: "2020 Toyota RAV4 XLE #W2014",
  vehicleId: "veh-rav4",
};

export const PREVIEW_UNSIGNED_LEAD: TestDriveLeadState = {
  leadId: "preview-lead",
  dealershipName: "Wasatch Motors",
  customerFirstName: "Jordan",
  suggestedVehicle: accord,
  canSend: true,
  blockers: [],
  disclosure: { version: "2026.12.1", text: "1. Driver Qualifications.\n\nThe driver must be 18 or older." },
  stores: PREVIEW_STORES,
  defaultStoreId: "orem",
  salesAgentName: "Alex Rivera",
  salesAgentLocationStatus: "resolved",
  latest: {
    id: "agr-draft",
    status: "pending_send",
    vehicle: accord,
    vehicles: [
      { ...accord, id: "row-1", coverage: "unsigned", addendumId: null },
      { ...civic, id: "row-2", coverage: "unsigned", addendumId: null },
    ],
    store: PREVIEW_STORES[0],
    addenda: [],
    sentAt: null,
    lastSentAt: null,
    sendCount: 0,
    expiresAt: null,
    signedAt: null,
    lastSmsError: null,
    lastPostSignSmsError: null,
    disclosureVersion: "2026.12.1",
  },
  agreements: [],
};

PREVIEW_UNSIGNED_LEAD.agreements = PREVIEW_UNSIGNED_LEAD.latest ? [PREVIEW_UNSIGNED_LEAD.latest] : [];

export const PREVIEW_SIGNED_LEAD: TestDriveLeadState = {
  ...PREVIEW_UNSIGNED_LEAD,
  latest: {
    id: "agr-1",
    status: "signed",
    vehicle: accord,
    vehicles: [
      { ...accord, id: "row-1", coverage: "original", addendumId: null },
      { ...civic, id: "row-2", coverage: "original", addendumId: null },
      { ...rav4, id: "row-3", coverage: "addendum_pending", addendumId: "add-1" },
    ],
    store: PREVIEW_STORES[0],
    addenda: [
      {
        id: "add-1",
        status: "sent",
        vehicle: rav4,
        sentAt: "2026-12-30T18:00:00.000Z",
        signedAt: null,
        expiresAt: "2027-01-02T18:00:00.000Z",
        lastSmsError: null,
        signatureDataUrl: null,
      },
    ],
    sentAt: "2026-12-30T16:00:00.000Z",
    lastSentAt: "2026-12-30T16:00:00.000Z",
    sendCount: 1,
    expiresAt: "2027-01-02T16:00:00.000Z",
    signedAt: "2026-12-30T17:05:00.000Z",
    lastSmsError: null,
    lastPostSignSmsError: null,
    disclosureVersion: "2026.12.1",
    licenseFrontUrl: PREVIEW_LICENSE_FRONT,
    licenseBackUrl: PREVIEW_LICENSE_BACK,
  },
  agreements: [],
};

PREVIEW_SIGNED_LEAD.agreements = PREVIEW_SIGNED_LEAD.latest ? [PREVIEW_SIGNED_LEAD.latest] : [];

export const PREVIEW_PUBLIC_AGREEMENT: PublicAgreementUnsigned = {
  status: "sent",
  dealershipName: "Wasatch Motors",
  customerFirstName: "Jordan",
  vehicle: accord,
  vehicles: [accord, civic],
  store: PREVIEW_STORES[0],
  disclosure: { version: "2026.12.1", text: "1. Driver Qualifications.\n\nThe driver must be 18 or older and hold a current license." },
  expiresAt: "2027-01-02T16:00:00.000Z",
  licensePhotosUploaded: false,
};

export const PREVIEW_ADDENDUM: PublicAddendumUnsigned = {
  status: "sent",
  dealershipName: "Wasatch Motors",
  customerFirstName: "Jordan",
  vehicle: rav4,
  store: PREVIEW_STORES[0],
  insuranceCarrier: "Example Mutual",
  statement:
    "The same terms as your signed test drive agreement apply to this vehicle. Your same information, including insurance carrier Example Mutual, applies to this vehicle.",
  originalSignedAt: "2026-12-30T17:05:00.000Z",
  expiresAt: "2027-01-02T18:00:00.000Z",
};

export const PREVIEW_SIGNED_COPY: PublicSignedCopy = {
  status: "signed",
  dealershipName: "Wasatch Motors",
  store: PREVIEW_STORES[0],
  vehicles: [
    { ...accord, id: "row-1", coverage: "original", addendumId: null },
    { ...civic, id: "row-2", coverage: "original", addendumId: null },
    { ...rav4, id: "row-3", coverage: "addendum_signed", addendumId: "add-1" },
  ],
  signedAt: "2026-12-30T17:05:00.000Z",
  disclosureText: "1. Driver Qualifications.\n\nThe driver must be 18 or older and hold a current license.",
  signerName: "Jordan Lee",
  insuranceCarrier: "Example Mutual",
  signatureDataUrl: null,
  addenda: [
    {
      id: "add-1",
      vehicle: rav4,
      signedAt: "2026-12-30T19:10:00.000Z",
      signatureDataUrl: null,
    },
  ],
  pdfAvailable: true,
};
