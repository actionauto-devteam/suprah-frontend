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

const docs = loadLib("employee-documents");

test("unwrapTemplates reads the nested templates list and skips archived packets", () => {
  const templates = docs.unwrapTemplates({
    success: true,
    data: {
      templates: [
        { _id: "t1", title: "English New Hire", pageCount: 22, fieldCount: 80, requiresCountersign: true, category: "onboarding" },
        { _id: "t2", title: "Old packet", archived: true },
      ],
    },
  });
  assert.equal(templates.length, 1);
  assert.equal(templates[0].title, "English New Hire");
  assert.equal(templates[0].pageCount, 22);
  assert.equal(templates[0].requiresCountersign, true);
});

test("assignment query helpers send status, employee, template, and search", () => {
  assert.equal(docs.buildAssignmentsQuery({}), "/api/crm/hr/documents/assignments");
  assert.equal(
    docs.buildAssignmentsQuery({ status: "submitted", search: "Maria Santos", employeeId: "e1", templateId: "t1" }),
    "/api/crm/hr/documents/assignments?status=submitted&employeeId=e1&templateId=t1&search=Maria+Santos",
  );
  assert.equal(docs.assignmentPdfPath("a1", "signed"), "/api/crm/hr/documents/assignments/a1/pdf?kind=signed");
  assert.equal(docs.templatePdfPath("t1"), "/api/crm/hr/documents/templates/t1/pdf");
});

test("draft and submit payloads send both values and canonicalValues", () => {
  const draft = docs.buildDraftPayload({ bank: "Chase" }, { fullName: "Ada Lovelace" });
  assert.deepEqual(draft, { values: { bank: "Chase" }, canonicalValues: { fullName: "Ada Lovelace" } });
  const submit = docs.buildSubmitPayload({
    values: { bank: "Chase" },
    canonicalValues: { fullName: "Ada Lovelace" },
    signatureDataUrl: "data:image/png;base64,abc",
    signerName: "Ada Lovelace",
    consentAccepted: true,
    policiesAcknowledged: true,
  });
  assert.equal(submit.canonicalValues.fullName, "Ada Lovelace");
  assert.equal(submit.values.bank, "Chase");
  assert.equal(submit.consentAccepted, true);
});

test("employee and admin status labels match the documents workflow", () => {
  assert.equal(docs.employeeStatusLabel("assigned"), "Needs Signature");
  assert.equal(docs.employeeStatusLabel("submitted"), "Submitted — Awaiting HR");
  assert.equal(docs.adminStatusLabel("submitted"), "Awaiting Countersign");
  assert.equal(docs.normalizeStatus("awaiting_countersign"), "submitted");
  assert.equal(docs.pendingDocumentsCount([{ status: "assigned" }, { status: "completed" }, { status: "in_progress" }]), 2);
});

test("fields group by page and progress ignores signature lines", () => {
  const fields = [
    docs.normalizeField({ name: "fullName", label: "Full name", page: 1, required: true }),
    docs.normalizeField({ name: "bank", label: "Bank name", page: 2, required: true }),
    docs.normalizeField({ name: "sig", label: "Signature", type: "signature", page: 2 }),
    docs.normalizeField({ name: "city", label: "City", page: 1 }),
  ];
  const grouped = docs.groupFieldsByPage(fields);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].page, 1);
  assert.equal(grouped[0].fields.length, 2);
  const progress = docs.calculateFormProgress(fields, { fullName: "Ada", bank: "" }, {});
  assert.equal(progress.total, 3);
  assert.equal(progress.filled, 1);
  assert.equal(progress.percent, 33);
});

test("required-field validation uses canonical values for repeated personal fields", () => {
  const fields = [
    docs.normalizeField({ name: "Employee Name", label: "Employee Name", page: 1, required: true }),
    docs.normalizeField({ name: "routing", label: "Routing number", page: 4, required: true, sensitive: true }),
    docs.normalizeField({ name: "optionalNote", label: "Note", page: 4, required: false }),
  ];
  const missing = docs.validateRequiredFields(fields, { routing: "" }, { fullName: "Ada Lovelace" });
  assert.equal(missing.ok, false);
  assert.deepEqual(missing.missing.map((field) => field.name), ["routing"]);
  const filled = docs.validateRequiredFields(fields, { routing: "123456789" }, { fullName: "Ada Lovelace" });
  assert.equal(filled.ok, true);
});

test("wizard helpers keep unique questions and require one policy acknowledgment", () => {
  const fields = [
    docs.normalizeField({ name: "name_p1", label: "Full name", page: 1 }),
    docs.normalizeField({ name: "name_p8", label: "Full name", page: 8 }),
    docs.normalizeField({ name: "routing", label: "Routing number", page: 3, section: "Direct deposit" }),
    docs.normalizeField({ name: "routing_copy", label: "Routing number", page: 9 }),
    docs.normalizeField({ name: "nda", label: "I acknowledge the NDA", type: "checkbox", page: 12 }),
    docs.normalizeField({ name: "sig1", label: "Employee signature", type: "signature", page: 12 }),
  ];
  const unique = docs.uniqueFormFields(fields, []);
  assert.deepEqual(unique.map((field) => field.name), ["routing"]);
  const policies = docs.derivePolicySections({
    _id: "t1",
    title: "Packet",
    requiresCountersign: true,
    pageCount: 12,
    fieldCount: fields.length,
    fields,
    policySections: [],
  });
  assert.equal(policies.length, 1);
  assert.equal(docs.validatePoliciesStep(false, policies).ok, false);
  assert.equal(docs.validatePoliciesStep(true, policies).ok, true);
  assert.equal(docs.validateCanonicalStep({ fullName: "Ada" }).ok, false);
  assert.equal(docs.wizardProgressPercent(2), 50);
});

test("prefill fills empty canonical fields and SSN stays sensitive", () => {
  const next = docs.applyPrefill({ email: "keep@x.com" }, { fullName: "Ada Lovelace", email: "ada@x.com", startDate: "2026-01-02" });
  assert.equal(next.fullName, "Ada Lovelace");
  assert.equal(next.email, "keep@x.com");
  assert.equal(docs.isSensitiveField({ name: "ssn", label: "SSN", type: "text", sensitive: false }), true);
  assert.equal(docs.isSensitiveField({ name: "accountNumber", label: "Account number", type: "text", sensitive: false }), true);
});

test("assignment detail unwrap includes template, prefill, and stats fallback", () => {
  const detail = docs.unwrapAssignmentDetail({
    success: true,
    data: {
      assignment: { _id: "a1", status: "in_progress", templateId: "t1", employeeName: "Ada" },
      template: { _id: "t1", title: "Spanish New Hire", fields: [{ name: "ssn", label: "SSN", page: 1, required: true }] },
      prefill: { fullName: "Ada Lovelace", email: "ada@x.com", hireDate: "2026-02-01" },
    },
  });
  assert.equal(detail.template.title, "Spanish New Hire");
  assert.equal(detail.prefill.fullName, "Ada Lovelace");
  assert.equal(detail.prefill.startDate, "2026-02-01");
  const stats = docs.unwrapStats({ data: { assignments: [{ _id: "a1", status: "submitted" }, { _id: "a2", status: "completed" }] } }, [
    docs.normalizeAssignment({ _id: "a1", status: "submitted" }),
    docs.normalizeAssignment({ _id: "a2", status: "completed" }),
  ]);
  assert.equal(stats.awaitingCountersign, 1);
  assert.equal(stats.completed, 1);
});

test("new hire SMS assignments keep recipient, phone, and delivery tracking fields", () => {
  const assignment = docs.normalizeAssignment({
    _id: "a9",
    status: "assigned",
    recipientType: "external_new_hire",
    recipientName: "Jordan Lee",
    recipientPhone: "8015550199",
    recipientEmail: "jordan@example.com",
    templateTitle: "Onboarding Packet",
    openedAt: "2026-12-22T18:00:00.000Z",
    hasPublicLink: true,
    smsDelivery: { status: "failed", lastError: "Carrier rejected", toPhone: "+18015550199", sendCount: 1 },
  });
  assert.equal(assignment.employeeName, "Jordan Lee");
  assert.equal(docs.isExternalNewHire(assignment), true);
  assert.equal(docs.formatPhoneDisplay(assignment.recipientPhone), "(801) 555-0199");
  assert.equal(docs.assignmentMatchesSearch(assignment, "801555"), true);
  assert.equal(docs.assignmentMatchesSearch(assignment, "jordan@example.com"), true);
  assert.equal(assignment.smsDelivery.status, "failed");
});

test("phone helpers format US numbers and SMS preview includes the signing link", () => {
  assert.equal(docs.formatPhoneInput("8015550100"), "(801) 555-0100");
  assert.equal(docs.isValidMobilePhone("(801) 555-0100"), true);
  assert.equal(docs.toSmsPhone("(801) 555-0100"), "+18015550100");
  assert.match(docs.previewOnboardingSms({ recipientName: "Jordan Lee" }), /Jordan/);
  assert.match(docs.previewOnboardingSms({ customMessage: "Please sign {link}", signingUrl: "https://x.test/s" }), /https:\/\/x.test\/s/);
});

test("public document helpers unwrap siblings and map expired or voided links", () => {
  const detail = docs.unwrapPublicAssignmentDetail({
    data: {
      dealershipName: "Action Auto",
      assignment: { _id: "a1", status: "in_progress", templateId: "t1", recipientName: "Jordan Lee" },
      template: { _id: "t1", title: "Conduct Policy", fields: [] },
      siblingAssignments: [
        { id: "a1", templateName: "Conduct Policy", status: "in_progress", token: "tok-1" },
        { id: "a2", templateName: "Onboarding Packet", status: "assigned", token: "tok-2" },
      ],
    },
  });
  assert.equal(detail.dealershipName, "Action Auto");
  assert.equal(detail.siblingAssignments.length, 2);
  assert.deepEqual(docs.packetProgress(detail.siblingAssignments, "a1"), { current: 1, total: 2 });
  assert.equal(docs.nextIncompleteSibling(detail.siblingAssignments, "tok-1").token, "tok-2");
  assert.equal(docs.publicDocumentErrorCode(410, { code: "EXPIRED", error: "gone" }), "EXPIRED");
  assert.equal(docs.publicDocumentErrorCode(410, { code: "VOIDED", error: "voided" }), "VOIDED");
  const draft = docs.buildPublicDraftPayload({ bank: "Chase" }, { fullName: "Jordan Lee" }, { step: 2 });
  assert.equal(draft.fieldValues.fullName, "Jordan Lee");
  assert.equal(draft.step, 2);
  const submit = docs.buildPublicSubmitPayload({
    values: { bank: "Chase" },
    canonicalValues: { fullName: "Jordan Lee" },
    signatureDataUrl: "data:image/png;base64,abc",
    signerName: "Jordan Lee",
    consentAccepted: true,
    policiesAcknowledged: true,
  });
  assert.equal(submit.typedSignatureName, "Jordan Lee");
  assert.equal(submit.consentAccepted, true);
  assert.equal(docs.unwrapSmsResult({ data: { smsResult: { sent: true, status: "sent", toPhone: "+18015550100" } } }).status, "sent");
  assert.equal(docs.unwrapSigningUrl({ data: { signingUrl: "https://app.test/sign-document/abc" } }).signingUrl, "https://app.test/sign-document/abc");
});
