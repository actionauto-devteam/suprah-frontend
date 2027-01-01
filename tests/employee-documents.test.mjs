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
  assert.equal(docs.employeeStatusLabel("submitted"), "Submitted — Awaiting Manager Approval");
  assert.equal(docs.adminStatusLabel("submitted"), "Awaiting Manager Approval");
  assert.equal(docs.employeeStatusLabel("submitted"), "Submitted — Awaiting Manager Approval");
  assert.equal(docs.normalizeStatus("awaiting_countersign"), "submitted");
  assert.equal(docs.normalizeStatus("awaiting_i9_section2"), "awaiting_i9");
  assert.equal(docs.unwrapStats({ data: { stats: { awaiting_i9_section2: 2 }, summary: { awaitingI9Section2: 2 } } }).awaitingI9Section2, 2);
  assert.equal(docs.adminStatusLabel("awaiting_i9"), "Awaiting I-9 Section 2");
  assert.equal(docs.i9Section2DueDate("2027-01-15"), "2027-01-20");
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
  assert.equal(draft.canonicalValues.fullName, "Jordan Lee");
  assert.equal(draft.fieldValues.bank, "Chase");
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

test("custom recon packet fields map to backend canonical keys and clean labels", () => {
  const first = docs.normalizeField({ name: "emp_first_name", label: "emp first name", canonicalKey: "firstName", page: 1 });
  const address = docs.normalizeField({ name: "emp_address", label: "emp address", page: 1 });
  const emergPhone = docs.normalizeField({ name: "emerg_contact_phone", label: "emerg contact phone", canonicalKey: "phone", page: 1 });
  const dlState = docs.normalizeField({ name: "emp_dl_state", label: "emp dl state", canonicalKey: "state", page: 1 });
  const w4City = docs.normalizeField({
    name: "topmostSubform[0].Page1[0].Step1a[0].f1_04[0]",
    label: "W-4 city, state, and ZIP",
    canonicalKey: "city",
    page: 9,
  });
  const w4First = docs.normalizeField({
    name: "topmostSubform[0].Page1[0].Step1a[0].f1_01[0]",
    label: "W-4 first name and middle initial",
    canonicalKey: "firstName",
    page: 9,
    required: true,
  });
  const credits = docs.normalizeField({ name: "topmostSubform[0].Page1[0].f1_08[0]", label: "f1 08", page: 9 });
  const employer = docs.normalizeField({ name: "topmostSubform[0].Page1[0].f1_12[0]", label: "W-4 extra withholding (additional)", page: 9 });
  const i9Employer = docs.normalizeField({ name: "List B Document 1 Title", label: "List B Document 1 Title", page: 7 });
  const signature = docs.normalizeField({ name: "sig_payroll_info", label: "sig payroll info", type: "text", page: 1 });

  assert.equal(first.label, "First Name");
  assert.equal(first.canonicalKey, "firstName");
  assert.equal(address.canonicalKey, "streetAddress");
  assert.equal(emergPhone.canonicalKey, "emergencyContactPhone");
  assert.equal(dlState.canonicalKey, undefined);
  assert.equal(dlState.label, "Driver's License State");
  assert.equal(w4City.canonicalKey, undefined);
  assert.equal(w4First.canonicalKey, undefined);
  assert.equal(credits.label, "Step 3 Total Credits");
  const readableCitizen = docs.normalizeField({ name: "I-9 U.S. Citizen", label: "U.S. Citizen", type: "checkbox", page: 7 });
  assert.equal(docs.exclusiveChoiceGroup(readableCitizen), "i9-citizenship");
  const codedCitizen = docs.normalizeField({ name: "CB_1", label: "CB_1", type: "checkbox", page: 7 });
  assert.equal(docs.exclusiveChoiceGroup(codedCitizen), "i9-citizenship");
  assert.equal(employer.role, "manager");
  assert.equal(i9Employer.role, "manager");
  assert.equal(signature.type, "signature");
});

test("personal info composes W-4 combined fields and MM/DD/YYYY dates", () => {
  const fields = [
    docs.normalizeField({ name: "First Name Given Name", label: "First name", canonicalKey: "firstName", page: 7, required: true }),
    docs.normalizeField({ name: "Address Street Number and Name", label: "Street address", canonicalKey: "streetAddress", page: 7, required: true }),
    docs.normalizeField({
      name: "topmostSubform[0].Page1[0].Step1a[0].f1_01[0]",
      label: "W-4 first name and middle initial",
      canonicalKey: "firstName",
      page: 9,
      required: true,
    }),
    docs.normalizeField({
      name: "topmostSubform[0].Page1[0].Step1a[0].f1_04[0]",
      label: "W-4 city, state, and ZIP",
      canonicalKey: "city",
      page: 9,
    }),
    docs.normalizeField({ name: "Date of Birth mmddyyyy", label: "Date of birth", canonicalKey: "dob", type: "date", page: 7, required: true }),
  ];
  const canonical = docs.composeDerivedCanonicalValues({
    firstName: "Jordan",
    lastName: "Rivera",
    middleInitial: "M",
    streetAddress: "452 E Center St",
    city: "Orem",
    state: "UT",
    zip: "84057",
    dob: "1994-03-08",
  });
  assert.equal(canonical.fullName, "Jordan M Rivera");
  const merged = docs.mergeCanonicalIntoValues(fields, {}, canonical);
  assert.equal(merged["First Name Given Name"], "Jordan");
  assert.equal(merged["Address Street Number and Name"], "452 E Center St");
  assert.equal(merged["topmostSubform[0].Page1[0].Step1a[0].f1_01[0]"], "Jordan M");
  assert.equal(merged["topmostSubform[0].Page1[0].Step1a[0].f1_04[0]"], "Orem, UT 84057");
  assert.equal(merged["Date of Birth mmddyyyy"], "03/08/1994");
  const w4Street = docs.normalizeField({ name: "W-4 Street Address", label: "W-4 Street Address", canonicalKey: "streetAddress", page: 9 });
  const withApt = docs.mergeCanonicalIntoValues([w4Street], {}, { streetAddress: "452 E Center St", apartment: "2" });
  assert.equal(withApt["W-4 Street Address"], "452 E Center St, 2");
  const middleA = docs.normalizeField({ name: "Employee Middle Name Initial", label: "Employee Middle Name Initial", page: 1 });
  const middleB = docs.normalizeField({ name: "Employee Middle Initial (if any)", label: "Middle initial", page: 7 });
  assert.equal(middleA.canonicalKey, "middleInitial");
  assert.equal(middleB.canonicalKey, "middleInitial");
  const readableCitizen = docs.normalizeField({ name: "I-9 U.S. Citizen", label: "I-9: U.S. citizen", type: "checkbox", page: 7 });
  assert.equal(docs.exclusiveChoiceGroup(readableCitizen), "i9-citizenship");
  const renamedCitizen = docs.normalizeField({ name: "I-9 US Citizen", label: "I-9: U.S. citizen", type: "checkbox", page: 7 });
  assert.equal(docs.exclusiveChoiceGroup(renamedCitizen), "i9-citizenship");
  assert.equal(docs.toUsDate("2026-12-30"), "12/30/2026");
  assert.equal(docs.validateCanonicalStep(canonical).ok, false);
  assert.equal(
    docs.validateCanonicalStep({
      ...canonical,
      phone: "8015550100",
      email: "jordan@example.com",
      ssn: "123456789",
      emergencyContactName: "Alex Rivera",
      emergencyContactPhone: "8015550199",
    }).ok,
    true,
  );
});

test("signer form hides employer fields and treats I-9 and W-4 choices as exclusive", () => {
  const fields = [
    docs.normalizeField({ name: "CB_1", label: "I-9: U.S. citizen", type: "checkbox", page: 7 }),
    docs.normalizeField({ name: "CB_2", label: "I-9: Noncitizen national", type: "checkbox", page: 7 }),
    docs.normalizeField({ name: "hr_manager_name", label: "hr manager name", role: "manager", page: 5 }),
    docs.normalizeField({ name: "emp_dl_number", label: "emp dl number", page: 1 }),
  ];
  const visible = docs.signerFormFields(fields);
  assert.deepEqual(visible.map((field) => field.name), ["CB_1", "CB_2", "emp_dl_number"]);
  const next = docs.applyExclusiveChoice(fields, { CB_2: "true" }, fields[0], true);
  assert.equal(next.CB_1, "true");
  assert.equal(next.CB_2, "");
  const unique = docs.uniqueFormFields(fields, []);
  assert.equal(unique.some((field) => field.name === "hr_manager_name"), false);
  assert.equal(docs.inferSection(fields[3]), "Driver license");
  assert.equal(docs.inferSection(docs.normalizeField({ name: "Pay by Physical Check", label: "Pay by Physical Check", type: "checkbox", page: 1 })), "Pay method");
  assert.equal(docs.inferSection(docs.normalizeField({ name: "Pay by Direct Deposit", label: "Pay by Direct Deposit", type: "checkbox", page: 1 })), "Pay method");
  assert.equal(docs.inferSection(docs.normalizeField({ name: "Preferred 5-Digit Key Machine Code", label: "Preferred 5-Digit Key Machine Code", page: 1 })), "Job details");
  assert.equal(docs.inferSection(docs.normalizeField({ name: "Employee Other Last Names Used (if any)", label: "Other last names used", page: 7 })), "Work authorization (I-9)");
  const emergency = docs.normalizeField({ name: "Emergency Contact Name and Relationship", label: "Emergency Contact Name and Relationship", canonicalKey: "emergencyContactName", page: 1 });
  assert.equal(
    docs.mergeCanonicalIntoValues([emergency], {}, { emergencyContactName: "Alex Hale", emergencyContactRelationship: "Spouse" })["Emergency Contact Name and Relationship"],
    "Alex Hale, Spouse",
  );
  assert.equal(docs.toTitleCaseLabel("Pay by Direct Deposit"), "Pay by Direct Deposit");
  assert.equal(docs.toTitleCaseLabel("I-9 Employer List A Document 1 Title"), "I-9 Employer List A Document 1 Title");
  const otherLast = docs.normalizeField({
    name: "Employee Other Last Names Used (if any)",
    label: "Other last names used",
    page: 7,
  });
  assert.equal(otherLast.canonicalKey, undefined);
  assert.equal(otherLast.label, "Other Last Names Used (If Any)");
  const filing = docs.normalizeField({
    name: "topmostSubform[0].Page1[0].c1_1[0]",
    label: "W-4 filing status: Single or married filing separately",
    type: "checkbox",
    page: 9,
  });
  const packet = docs.normalizeTemplate({
    _id: "recon",
    title: "Recon",
    pageCount: 10,
    fields: [filing, otherLast],
    policySections: [],
  });
  const filingVisible = docs.uniqueFormFields(packet.fields, docs.derivePolicySections(packet));
  assert.equal(filingVisible.some((field) => field.name === filing.name), true);
  assert.equal(docs.isEmployerOrManagerField(docs.normalizeField({ name: "Document Number 0 (if any)", label: "Document Number 0 (if any)", page: 7 })), true);
  const lprNumber = docs.normalizeField({
    name: "3 A lawful permanent resident Enter USCIS or ANumber",
    label: "3 A lawful permanent resident Enter USCIS or ANumber",
    page: 7,
  });
  assert.equal(docs.exclusiveChoiceGroup(lprNumber), undefined);
});

test("custom packets require citizenship, filing status, and direct deposit bank details", () => {
  const template = docs.normalizeTemplate({
    _id: "custom",
    title: "Custom",
    builtIn: false,
    fields: [
      { name: "I-9 US Citizen", label: "I-9: U.S. citizen", type: "checkbox", page: 7 },
      { name: "I-9 Noncitizen National", label: "I-9: Noncitizen national", type: "checkbox", page: 7 },
      { name: "W-4 Filing Status Single or Married Filing Separately", label: "W-4 Filing Status Single or Married Filing Separately", type: "checkbox", page: 9 },
      { name: "W-4 Exempt from Withholding", label: "W-4 exempt from withholding", type: "checkbox", page: 9 },
      { name: "Pay by Direct Deposit", label: "Pay by Direct Deposit", type: "checkbox", page: 1 },
      { name: "Bank Name", label: "Bank Name", canonicalKey: "bankName", page: 1 },
      { name: "Bank Routing Number", label: "Bank Routing Number", canonicalKey: "routingNumber", page: 1 },
      { name: "Bank Account Number", label: "Bank Account Number", canonicalKey: "accountNumber", page: 1 },
    ],
  });
  const empty = docs.validateCustomPacketChoices(template, { "Pay by Direct Deposit": "true" }, {});
  assert.equal(empty.ok, false);
  assert.deepEqual(empty.missing, [
    "Citizenship or immigration status",
    "W-4 filing status",
    "Bank Name",
    "Bank Routing Number",
    "Bank Account Number",
  ]);
  const exempt = docs.validateCustomPacketChoices(
    template,
    { "I-9 US Citizen": "true", "W-4 Exempt from Withholding": "true" },
    {},
  );
  assert.equal(exempt.ok, true);
  const builtIn = docs.validateCustomPacketChoices({ ...template, builtIn: true }, {}, {});
  assert.equal(builtIn.ok, true);
});

test("custom packets without policy sections still require a full packet review", () => {
  const template = docs.normalizeTemplate({
    _id: "recon",
    title: "Recon Onboarding Packet",
    pageCount: 3,
    fields: [
      { name: "emp_first_name", label: "emp first name", page: 1 },
      { name: "sig_mvr_bg", label: "sig mvr bg", page: 2 },
    ],
    policySections: [],
  });
  const sections = docs.derivePolicySections(template);
  assert.equal(sections.length, 3);
  assert.equal(docs.validatePoliciesStep(false, sections).ok, false);
  assert.equal(docs.validatePacketReviewStep(true, [1, 2], 3, true).ok, false);
  assert.equal(docs.validatePacketReviewStep(true, [1, 2, 3], 3, true).ok, true);
  assert.match(docs.mailtoSigningLink({ email: "jordan@example.com", recipientName: "Jordan Lee", signingUrl: "https://app.test/s" }), /^mailto:/);
});

test("recon packet v2 hides employee job fields, computes W-4 credits, and keeps policy pages", () => {
  const tshirt = docs.normalizeField({ name: "emp_tshirt", label: "T-shirt size", page: 1 });
  const department = docs.normalizeField({ name: "emp_department", label: "Department or role", page: 1 });
  const start = docs.normalizeField({ name: "emp_start_date", label: "Official start date", page: 1 });
  const daysOff = docs.normalizeField({ name: "approved_day_off", label: "Approved day off", page: 1 });
  const children = docs.normalizeField({
    name: "topmostSubform[0].Page1[0].f1_06[0]",
    label: "Qualifying Children Amount",
    page: 9,
  });
  const others = docs.normalizeField({
    name: "topmostSubform[0].Page1[0].f1_07[0]",
    label: "Other Dependents Amount",
    page: 9,
  });
  const total = docs.normalizeField({
    name: "topmostSubform[0].Page1[0].f1_08[0]",
    label: "Step 3 Total Credits",
    page: 9,
  });
  const married = docs.normalizeField({
    name: "W-4 Filing Status Married Filing Jointly",
    label: "Married filing jointly",
    type: "checkbox",
    page: 9,
  });
  const policyAck = docs.normalizeField({
    name: "handbook_ack",
    label: "I acknowledge the handbook policy",
    type: "checkbox",
    page: 3,
  });
  const unique = docs.uniqueFormFields([tshirt, department, start, daysOff, children, policyAck], []);
  assert.equal(unique.some((field) => field.name === "emp_tshirt"), false);
  assert.equal(unique.some((field) => field.name === "emp_department"), false);
  assert.equal(docs.computeW4Credits(2, 1).childrenAmount, "4400");
  assert.equal(docs.computeW4Credits(2, 1).otherAmount, "500");
  assert.equal(docs.computeW4Credits(2, 1).totalCredits, "4900");
  const computed = docs.applyW4ComputedValues([children, others, total], {}, 2, 1);
  assert.equal(computed[children.name], "4400");
  assert.equal(computed[others.name], "500");
  assert.equal(computed[total.name], "4900");
  assert.equal(docs.filingStatusShowsDependents([married], { [married.name]: "true" }), true);
  const template = docs.normalizeTemplate({
    _id: "recon",
    title: "Recon Onboarding Packet",
    pageCount: 4,
    fields: [
      { name: "emp_first_name", label: "First name", canonicalKey: "firstName", page: 1 },
      { name: "I-9 US Citizen", label: "U.S. citizen", type: "checkbox", page: 2 },
      { name: "handbook_ack", label: "I acknowledge the handbook policy", type: "checkbox", page: 3 },
      { name: "W-4 Filing Status Single or Married Filing Separately", label: "Single or married filing separately", type: "checkbox", page: 4 },
    ],
  });
  assert.deepEqual(docs.packetPolicyPages(template), [3]);
  assert.equal(docs.validatePacketReviewStep(true, [3], 4, true, [3]).ok, true);
  assert.equal(docs.canAssignApprovingManager("manager"), false);
  assert.equal(docs.canAssignApprovingManager("manager", "HR"), true);
  assert.equal(docs.canAssignApprovingManager("admin"), true);
  assert.equal(docs.canViewEmployeeFile("hr"), false);
  assert.equal(docs.canViewEmployeeFile("manager", "Human Resources"), true);
  const fromContract = docs.normalizeTemplate({
    _id: "recon",
    title: "Recon Onboarding Packet",
    pageCount: 10,
    fields: [],
    readAndAcknowledge: { policiesOnly: true, pages: [4, 5, 6] },
  });
  assert.deepEqual(docs.packetPolicyPages(fromContract), [4, 5, 6]);
  const taxAnswers = docs.buildTaxAnswers(
    [married, children, others, total],
    docs.applyW4ComputedValues([children, others, total], { [married.name]: "true" }, 2, 1),
  );
  assert.equal(taxAnswers.filingStatus, "married");
  assert.equal(taxAnswers.qualifyingChildrenCount, 2);
  assert.equal(taxAnswers.otherDependentsCount, 1);
  assert.equal(taxAnswers.claimDependents, true);
  const scanned = docs.applyLicenseScanToPacket({}, {}, [
    docs.normalizeField({ name: "emp_dl_number", label: "Driver's license number", page: 1 }),
    docs.normalizeField({ name: "emp_dl_state", label: "Driver's License State", page: 1 }),
  ], {
    firstName: "Jordan",
    lastName: "Lee",
    middleName: "A",
    street: "100 Main St",
    city: "Orem",
    state: "UT",
    postalCode: "84057",
    dateOfBirth: "1998-04-02",
    licenseNumber: "D1234567",
    licenseState: "UT",
  });
  assert.equal(scanned.canonicalValues.firstName, "Jordan");
  assert.equal(scanned.canonicalValues.dob, "04/02/1998");
  assert.equal(scanned.values.emp_dl_number, "D1234567");
  const employerEin = docs.normalizeField({ name: "topmostSubform[0].Page1[0].f1_14[0]", label: "EIN", page: 9, role: "manager" });
  const employeeWithholding = docs.normalizeField({ name: "topmostSubform[0].Page1[0].f1_11[0]", label: "Extra Withholding", page: 9 });
  const approvalFields = docs.managerApprovalFormFields([employerEin, employeeWithholding, department]);
  assert.equal(approvalFields.some((field) => field.name === employerEin.name), true);
  assert.equal(approvalFields.some((field) => field.name === employeeWithholding.name), false);
});
