import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

function loadLib(name) {
  const filename = fileURLToPath(new URL(`../src/lib/${name}.ts`, import.meta.url));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  new Function("exports", "require", "module", outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}

function read(rel) {
  return fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), "utf8");
}

const tda = loadLib("test-drive-agreement");

const validForm = {
  firstName: "Jordan",
  middleName: "",
  lastName: "Lee",
  street: "100 Main St",
  city: "Lehi",
  state: "UT",
  postalCode: "84043",
  dateOfBirth: "1990-04-12",
  licenseNumber: "D1234567",
  licenseState: "UT",
  licenseExpiration: "2029-04-12",
  insuranceCarrier: "Example Mutual",
  disclosureAcknowledged: true,
  signatureDataUrl: "data:image/png;base64,AAAA",
  entryMethod: "scan",
  licenseFrontDataUrl: "data:image/jpeg;base64,FRONT",
  licenseBackDataUrl: "data:image/jpeg;base64,BACK",
  aamvaText: "@\nANSI 636026080102DL00410288ZA03290015DLDAQD1234567",
};

test("staff GET unwraps suggested vehicle and blockers", () => {
  const state = tda.unwrapLeadState({
    success: true,
    data: {
      leadId: "lead1",
      dealershipName: "Wasatch Motors",
      customerFirstName: "Jordan",
      suggestedVehicle: { year: "2021", make: "Honda", model: "Accord", trim: "Sport", vin: "1HGCM82633A004352", stock: "W2101", label: "2021 Honda Accord Sport #W2101" },
      canSend: false,
      blockers: [{ code: "NO_PHONE", message: "Add a phone number." }],
      disclosure: { version: "2026.12.1", text: "1. Driver Qualifications." },
      latest: null,
      agreements: [],
    },
  });
  assert.equal(state.suggestedVehicle.label, "2021 Honda Accord Sport #W2101");
  assert.equal(state.canSend, false);
  assert.equal(tda.blockerCopy(state.blockers[0]), "Add a phone number.");
});

test("public GET keeps disclosure paragraphs and signed responses omit license data", () => {
  const unsigned = tda.unwrapPublicAgreement({
    success: true,
    data: {
      status: "sent",
      dealershipName: "Wasatch Motors",
      customerFirstName: "Jordan",
      vehicle: { year: "2021", make: "Honda", model: "Accord", label: "2021 Honda Accord" },
      disclosure: { version: "2026.12.1", text: "Line one\n\nLine two" },
    },
  });
  assert.equal(unsigned.status, "sent");
  assert.match(unsigned.disclosure.text, /\n\n/);

  const signed = tda.unwrapPublicAgreement({
    success: true,
    data: { status: "signed", dealershipName: "Wasatch Motors", vehicle: { make: "Honda", model: "Accord" }, signedAt: "2026-12-30T00:00:00.000Z" },
  });
  assert.equal(signed.status, "signed");
  assert.equal(signed.signer, undefined);
});

test("customer form requires insurance, acknowledgment, and a signature", () => {
  assert.equal(tda.validateCustomerForm(validForm, new Date("2026-12-30T00:00:00.000Z")), null);
  assert.match(tda.validateCustomerForm({ ...validForm, insuranceCarrier: "" }), /insurance/i);
  assert.match(tda.validateCustomerForm({ ...validForm, disclosureAcknowledged: false }), /agreement/i);
  assert.match(tda.validateCustomerForm({ ...validForm, signatureDataUrl: "" }), /Sign/i);
});

test("details step catches age and expiration before signing", () => {
  const now = new Date("2026-12-30T00:00:00.000Z");
  assert.equal(tda.validateCustomerDetails(validForm, now), null);
  assert.match(tda.validateCustomerDetails({ ...validForm, dateOfBirth: "2012-04-12" }, now), /18/);
  assert.match(tda.validateCustomerDetails({ ...validForm, licenseExpiration: "2026-12-01" }, now), /expired/i);
  assert.equal(tda.customerDetailErrors({ ...validForm, insuranceCarrier: "" }, now).insuranceCarrier.includes("insurance"), true);
});

test("staff signed view formats dates, address, and signed time", () => {
  assert.equal(tda.formatUsDate("1990-04-12"), "04/12/1990");
  assert.equal(tda.formatUsDate("2029-04-12"), "04/12/2029");
  assert.equal(tda.formatSignerAddress({ street: "100 Main St", city: "Lehi", state: "UT", postalCode: "84043" }), "100 Main St, Lehi, UT 84043");
  assert.match(tda.formatUsDateTime("2026-12-30T18:05:00.000Z"), /^\d{2}\/\d{2}\/\d{4} \d{1,2}:\d{2} (AM|PM)$/);
});

test("submit payload sends disclosure version and acknowledgment", () => {
  const payload = tda.buildSubmitPayload(validForm, "2026.12.1");
  assert.equal(payload.disclosureAcknowledged, true);
  assert.equal(payload.disclosureVersion, "2026.12.1");
  assert.equal(payload.entryMethod, "scan");
  assert.equal(payload.insuranceCarrier, "Example Mutual");
  assert.equal(payload.licenseFrontDataUrl, undefined);
  assert.equal(payload.licenseBackDataUrl, undefined);
  assert.equal(payload.aamvaText, validForm.aamvaText);
  assert.equal(payload.barcodeText, validForm.aamvaText);
});

test("submit requires front and back license photos", () => {
  assert.match(tda.validateCustomerForm({ ...validForm, licenseFrontDataUrl: "", licenseBackDataUrl: "" }), /front of your license/);
  assert.equal(tda.validateCustomerForm({
    ...validForm,
    licenseFrontDataUrl: "data:image/jpeg;base64,FRONT",
    licenseBackDataUrl: "data:image/jpeg;base64,BACK",
  }), null);
});

test("v2 unwrap keeps stores, multiple vehicles, and addendum coverage", () => {
  const state = tda.unwrapLeadState({
    success: true,
    data: {
      leadId: "lead1",
      dealershipName: "Wasatch Motors",
      customerFirstName: "Jordan",
      suggestedVehicle: { year: "2021", make: "Honda", model: "Accord", label: "2021 Honda Accord" },
      canSend: true,
      blockers: [],
      disclosure: { version: "2026.12.1", text: "Terms" },
      locations: [
        { id: "orem", code: "orem", name: "Orem", fullAddress: "100 Example Blvd, Orem, UT 84057" },
        { id: "lehi", code: "lehi", name: "Lehi", fullAddress: "200 Sample Rd, Lehi, UT 84043" },
      ],
      defaultLocation: { id: "orem", code: "orem", name: "Orem", fullAddress: "100 Example Blvd, Orem, UT 84057" },
      latest: {
        id: "agr-1",
        status: "signed",
        vehicle: { year: "2021", make: "Honda", model: "Accord", label: "2021 Honda Accord" },
        vehicles: [
          { year: "2021", make: "Honda", model: "Accord", label: "2021 Honda Accord", coverage: "original" },
          { year: "2020", make: "Toyota", model: "RAV4", label: "2020 Toyota RAV4", coverage: "addendum_pending", addendumId: "add-1" },
        ],
        location: { id: "orem", name: "Orem", fullAddress: "100 Example Blvd, Orem, UT 84057" },
        addendums: [{ id: "add-1", status: "sent", vehicle: { make: "Toyota", model: "RAV4", label: "2020 Toyota RAV4" } }],
      },
      agreements: [],
    },
  });
  assert.equal(state.defaultStoreId, "orem");
  assert.equal(state.stores[1].address.includes("Lehi"), true);
  assert.equal(state.latest.vehicles.length, 2);
  assert.equal(tda.coverageLabel(state.latest.vehicles[1].coverage), "Addendum pending");
  assert.equal(tda.pickDefaultStore(state.stores, "lehi").name, "Lehi");
});

test("public agreement lists every vehicle and addendum statement names insurance", () => {
  const unsigned = tda.unwrapPublicAgreement({
    data: {
      status: "sent",
      dealershipName: "Wasatch Motors",
      customerFirstName: "Jordan",
      vehicle: { make: "Honda", model: "Accord", label: "2021 Honda Accord" },
      vehicles: [
        { make: "Honda", model: "Accord", label: "2021 Honda Accord" },
        { make: "Honda", model: "Civic", label: "2022 Honda Civic" },
      ],
      location: { name: "Orem", fullAddress: "100 Example Blvd" },
      disclosure: { version: "2026.12.1", text: "Terms" },
    },
  });
  assert.equal(unsigned.vehicles.length, 2);
  assert.equal(tda.vehiclesLabel(unsigned.vehicles), "2021 Honda Accord, 2022 Honda Civic");

  const addendum = tda.unwrapPublicAddendum({
    data: {
      status: "sent",
      dealershipName: "Wasatch Motors",
      vehicle: { make: "Toyota", model: "RAV4", label: "2020 Toyota RAV4" },
      insuranceCarrier: "Example Mutual",
    },
  });
  assert.match(addendum.statement, /same terms/i);
  assert.match(addendum.statement, /Example Mutual/);
});

test("signed copy unwrap includes addenda", () => {
  const copy = tda.unwrapPublicSignedCopy({
    data: {
      status: "signed",
      dealershipName: "Wasatch Motors",
      vehicles: [{ make: "Honda", model: "Accord", label: "2021 Honda Accord", coverage: "original" }],
      addenda: [{ id: "add-1", vehicle: { make: "Toyota", model: "RAV4", label: "2020 Toyota RAV4" }, signedAt: "2026-12-30T19:10:00.000Z" }],
      signerName: "Jordan Lee",
      insuranceCarrier: "Example Mutual",
    },
  });
  assert.equal(copy.addenda.length, 1);
  assert.equal(copy.signerName, "Jordan Lee");
});

test("public page and staff card stay isolated from lead lists and localStorage", () => {
  const page = read("src/app/test-drive-agreement/[token]/page.tsx");
  const form = read("src/components/test-drive-agreement/PublicAgreementForm.tsx");
  const photos = read("src/components/test-drive-agreement/CustomerLicensePhotos.tsx");
  const card = read("src/components/leads/TestDriveAgreementCard.tsx");
  const leads = read("src/components/leads/LeadsList.tsx");
  assert.match(page, /getPublicTestDriveAgreement/);
  assert.match(form, /CustomerLicensePhotos/);
  assert.match(photos, /capture="environment"/);
  assert.match(photos, /decodeLicensePhoto/);
  assert.doesNotMatch(form, /CustomerLicenseScanner/);
  assert.doesNotMatch(photos, /localStorage/);
  assert.doesNotMatch(form, /localStorage/);
  assert.match(card, /Text Test Drive Agreement/);
  assert.match(card, /test-drive-agreement-refresh/);
  assert.match(card, /formatUsDateTime/);
  assert.doesNotMatch(form, /tda-step-start/);
  assert.doesNotMatch(form, /max-h-\[50vh\]/);
  assert.match(form, /tda-sign-vehicle/);
  assert.match(form, /border-2 border-slate-500/);
  assert.doesNotMatch(photos, /getUserMedia/);
  assert.match(read("src/components/leads/LeadDetailsPanel.tsx"), /afterQuickActions/);
  assert.match(read("src/components/leads/AddLeadModal.tsx"), /probeTestDriveAgreementAvailable/);
  assert.match(read("src/components/leads/AddLeadModal.tsx"), /test drive store and vehicles/);
  assert.match(card, /tda-store-picker|StoreLocationPicker/);
  assert.match(card, /<Plus className="h-3.5 w-3.5" \/>\s*Add vehicle/);
  assert.doesNotMatch(card, /\+ Add vehicle[\s\S]*\+ Add vehicle/);
  assert.match(card, /<DialogTitle>\+ Add vehicle<\/DialogTitle>/);
  assert.match(read("src/components/test-drive-agreement/AgreementVehicleEditor.tsx"), /<Plus className="h-4 w-4" \/>\s*Add vehicle/);
  assert.doesNotMatch(read("src/components/test-drive-agreement/AgreementVehicleEditor.tsx"), /\+ Add vehicle/);
  assert.match(read("src/app/(dashboard)/crm/deal-desk/[id]/page.tsx"), /DealDeskLicenseViewer/);
  assert.doesNotMatch(read("src/components/deal-desk/DealWorkspace.tsx"), /DealDeskLicenseViewer/);
  assert.match(card, /addendum/);
  assert.match(read("src/app/test-drive-agreement-addendum/[token]/page.tsx"), /getPublicTestDriveAddendum/);
  assert.match(read("src/app/test-drive-agreement-copy/[token]/page.tsx"), /downloadPublicSignedCopyPdf/);
  assert.match(read("src/lib/api/testDriveAgreement.ts"), /\/addendums\//);
  assert.match(read("src/lib/api/testDriveAgreement.ts"), /locationId/);
  assert.match(read("src/lib/api/testDriveAgreement.ts"), /\/addendum/);
  assert.match(read("src/lib/api/testDriveAgreement.ts"), /\/license-photos/);
  assert.match(read("src/lib/api/testDriveAgreement.ts"), /license-images\/deal/);
  assert.match(read("src/components/test-drive-agreement/PublicAgreementForm.tsx"), /uploadPublicLicensePhotos/);
  assert.match(read("src/components/deal-desk/DealDeskLicenseViewer.tsx"), /fetchDealLicenseImages/);
  assert.match(read("src/components/test-drive-agreement/LicensePhotoPair.tsx"), /onExpired/);
  assert.match(read("src/app/test-drive-agreement/[token]/page.tsx"), /vehicles/);
  assert.doesNotMatch(read("src/components/test-drive-agreement/PublicAddendumForm.tsx"), /localStorage/);
  assert.doesNotMatch(leads, /test-drive-agreement/);
  assert.match(read("src/lib/driverLicense/decodeLicenseBarcode.ts"), /\/vendor\/zxing-wasm-3.1.5\/zxing_reader.wasm/);
});
