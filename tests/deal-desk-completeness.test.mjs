import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

function loadLib(name) {
  const filename = fileURLToPath(new URL(`../src/lib/${name}.ts`, import.meta.url));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}

const {
  readMissingItems,
  readIncomplete,
  showIncompleteBadge,
  showSubmitChecklist,
  missingLine,
  canOverrideSubmit,
  submitOverrideBody,
  fieldTarget,
  editDealHref,
  missingFromError,
  remainingMissing,
  filledKeys,
  snapshotFromDeal,
  isPastSubmitted,
} = loadLib('deal-desk/completeness');

const { missingDealItems } = loadLib('deal-desk/missing');

const read = (rel) => fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8');

test('assumed missing list is {key,label} and aliases still parse', () => {
  assert.deepEqual(readMissingItems({
    missing: [
      { key: 'customer_name', label: 'Customer name' },
      { key: 'vehicle', label: 'Vehicle' },
    ],
  }), [
    { key: 'customer_name', label: 'Customer name' },
    { key: 'vehicle', label: 'Vehicle' },
  ]);
  assert.deepEqual(readMissingItems({ missingFields: ['salesperson'] }), [
    { key: 'salesperson', label: 'Salesperson' },
  ]);
  assert.deepEqual(readMissingItems({ completeness: { missing: [{ key: 'credit_app', label: 'Credit app' }] } }), [
    { key: 'credit_app', label: 'Credit app' },
  ]);
  assert.equal(readMissingItems({}), null);
  assert.equal(readMissingItems(null), null);
  assert.deepEqual(readMissingItems({ missing: [] }), []);
});

test('F&I missingItems are not treated as the submit gate', () => {
  assert.equal(readMissingItems({
    missingItems: [
      { code: 'gross_monthly_income', label: 'Monthly income', blocksSubmit: false, blocksFi: true },
    ],
  }), null);
  assert.deepEqual(missingDealItems({
    purchaseType: 'finance',
    creditApp: { grossMonthlyIncome: 0, consent: { granted: false } },
    documents: [],
    missing: [
      { key: 'customer_name', label: 'Customer name' },
      { key: 'vehicle', label: 'Vehicle' },
    ],
  }), [
    { label: 'Monthly income', blocksSubmit: false, blocksFi: true },
    { label: 'Credit authorization', blocksSubmit: false, blocksFi: true },
    { label: 'Credit app', blocksSubmit: false, blocksFi: true },
    { label: "Driver's license", blocksSubmit: false, blocksFi: true },
  ]);
});

test('incomplete flag degrades when absent and badges only past Submitted', () => {
  assert.equal(readIncomplete({}), false);
  assert.equal(readIncomplete({ incomplete: true }), true);
  assert.equal(readIncomplete({ isIncomplete: true }), true);
  assert.equal(readIncomplete({ completeness: { incomplete: true } }), true);
  assert.equal(isPastSubmitted('submitted'), true);
  assert.equal(isPastSubmitted('needs_info'), false);
  assert.equal(isPastSubmitted('draft'), false);
  assert.equal(showIncompleteBadge({ stage: 'submitted', incomplete: true }), true);
  assert.equal(showIncompleteBadge({ stage: 'in_fi', incomplete: true }), true);
  assert.equal(showIncompleteBadge({ stage: 'needs_info', incomplete: true }), false);
  assert.equal(showIncompleteBadge({ stage: 'submitted' }), false);
  assert.equal(showSubmitChecklist({ stage: 'draft', missing: [{ key: 'vin', label: 'Vehicle' }] }), true);
  assert.equal(showSubmitChecklist({ stage: 'submitted', missing: [{ key: 'vin', label: 'Vehicle' }] }), false);
});

test('override body, roles, jump targets, and blocked submit errors', () => {
  assert.deepEqual(submitOverrideBody('  Manager OK  '), { override: { reason: 'Manager OK' } });
  assert.equal(canOverrideSubmit({ isStaff: true }), true);
  assert.equal(canOverrideSubmit({ isManager: true }), true);
  assert.equal(canOverrideSubmit({ isAdmin: true }), true);
  assert.equal(canOverrideSubmit({}), false);
  assert.deepEqual(fieldTarget('customer_name'), { step: 0, field: 'customer_name' });
  assert.deepEqual(fieldTarget('vin'), { step: 1, field: 'vehicle' });
  assert.deepEqual(fieldTarget('down_payment'), { step: 2, field: 'down_payment' });
  assert.deepEqual(fieldTarget('cash_amount', { cash: true }), { step: 1, field: 'down_payment' });
  assert.deepEqual(fieldTarget('credit_score'), { step: 3, field: 'credit_score' });
  assert.deepEqual(fieldTarget('credit_app'), { step: 4, field: 'credit_app' });
  assert.equal(editDealHref('abc', 'vehicle'), '/crm/deal-desk/new?edit=abc&focus=vehicle');
  assert.equal(missingLine([{ key: 'a', label: 'Customer name' }, { key: 'b', label: 'Vehicle' }]), 'Missing: Customer name, Vehicle');
  assert.deepEqual(missingFromError({
    payload: { missing: [{ key: 'phone', label: 'Phone or email' }] },
  }), [{ key: 'phone', label: 'Phone or email' }]);
  assert.equal(missingFromError({ message: 'Not ready to submit' }), null);
});

test('live form fill-ins drop off the checklist', () => {
  const filled = filledKeys(snapshotFromDeal({
    customer: { firstName: 'Ada', lastName: 'Lovelace', phone: '8015550100' },
    salesperson: { name: 'Sam' },
    vehicle: { stockNumber: 'A1' },
    fourSquare: { purchaseType: 'finance', downPayment: 1000 },
    creditApp: { creditScore: 720 },
    documents: [{ kind: 'credit_app' }],
  }));
  assert.deepEqual(remainingMissing([
    { key: 'customer_name', label: 'Customer name' },
    { key: 'vehicle', label: 'Vehicle' },
    { key: 'credit_app', label: 'Credit app' },
  ], filled), []);
  assert.deepEqual(remainingMissing([
    { key: 'vehicle', label: 'Vehicle' },
  ], filledKeys(snapshotFromDeal({ customerName: 'Ada' }))), [
    { key: 'vehicle', label: 'Vehicle' },
  ]);
});

test('workspace, form, queue, and badge follow the existing desk patterns', () => {
  const workspace = read('components/deal-desk/DealWorkspace.tsx');
  const form = read('components/deal-desk/DealForm.tsx');
  const queue = read('components/deal-desk/QueueView.tsx');
  const parts = read('components/deal-desk/parts.tsx');
  const api = read('lib/deal-desk/api.ts');

  assert.match(workspace, /CompletenessChecklist/);
  assert.match(workspace, /isEditableIncompleteStage\(deal\.stage\)/);
  assert.match(workspace, /IncompleteBadge/);
  assert.match(form, /CompletenessChecklist/);
  assert.match(form, /missingFromError/);
  assert.match(form, /Submit anyway/);
  assert.match(form, /submitOverrideBody/);
  assert.match(form, /data-deal-field="customer_name"|markCompleteness/);
  assert.match(form, /focus/);
  assert.match(queue, /IncompleteBadge/);
  assert.match(parts, /whitespace-normal break-words/);
  assert.match(parts, /data-testid="incomplete-badge"/);
  assert.match(parts, /data-testid="completeness-checklist"/);
  assert.match(api, /submit: \(id: string, body\?: \{ override\?: \{ reason: string \} \}\)/);
});
