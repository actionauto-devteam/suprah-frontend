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

test("submit payload sends disclosure version and acknowledgment", () => {
  const payload = tda.buildSubmitPayload(validForm, "2026.12.1");
  assert.equal(payload.disclosureAcknowledged, true);
  assert.equal(payload.disclosureVersion, "2026.12.1");
  assert.equal(payload.entryMethod, "scan");
  assert.equal(payload.insuranceCarrier, "Example Mutual");
});

test("public page and staff card stay isolated from lead lists and localStorage", () => {
  const page = read("src/app/test-drive-agreement/[token]/page.tsx");
  const form = read("src/components/test-drive-agreement/PublicAgreementForm.tsx");
  const scanner = read("src/components/test-drive-agreement/CustomerLicenseScanner.tsx");
  const card = read("src/components/leads/TestDriveAgreementCard.tsx");
  const leads = read("src/components/leads/LeadsList.tsx");
  assert.match(page, /getPublicTestDriveAgreement/);
  assert.match(form, /dynamic\(\(\) => import\("@\/components\/test-drive-agreement\/CustomerLicenseScanner"\)/);
  assert.match(scanner, /decodeLicenseBarcode/);
  assert.doesNotMatch(scanner, /localStorage/);
  assert.doesNotMatch(form, /localStorage/);
  assert.match(card, /Text Test Drive Agreement/);
  assert.doesNotMatch(leads, /test-drive-agreement/);
  assert.match(read("src/lib/driverLicense/decodeLicenseBarcode.ts"), /\/vendor\/zxing-wasm-3.1.5\/zxing_reader.wasm/);
});
