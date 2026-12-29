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
  missingForDealType,
  readMissingItems,
  readIncomplete,
  showIncompleteBadge,
  showSubmitChecklist,
  missingLine,
  canOverrideSubmit,
  submitOverrideBody,
  overrideReasonReady,
  fieldTarget,
  editDealHref,
  missingFromError,
  remainingMissing,
  filledKeys,
  snapshotFromDeal,
  isPastSubmitted,
  canEditDeal,
  readSubmitOverride,
} = loadLib('deal-desk/completeness');

const { missingDealItems } = loadLib('deal-desk/missing');

const read = (rel) => fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8');

test('missing items use code, and key remains an alias', () => {
  assert.deepEqual(readMissingItems({
    missing: [
      { code: 'customer_name', label: 'Customer name' },
      { code: 'vehicle_id', label: 'Stock number or VIN' },
    ],
  }), [
    { key: 'customer_name', code: 'customer_name', label: 'Customer name' },
    { key: 'vehicle_id', code: 'vehicle_id', label: 'Stock number or VIN' },
  ]);
  assert.deepEqual(readMissingItems({
    missing: [{ key: 'salesperson', label: 'Salesperson' }],
  }), [
    { key: 'salesperson', code: 'salesperson', label: 'Salesperson' },
  ]);
  assert.equal(readMissingItems({}), null);
  assert.equal(readMissingItems(null), null);
  assert.deepEqual(readMissingItems({ missing: [] }), []);
});

test('missingItems submit-gate rows are used when missing is absent', () => {
  assert.deepEqual(readMissingItems({
    missingItems: [
      { code: 'down_payment', label: 'Down payment', blocksSubmit: true, blocksFi: false },
      { code: 'gross_monthly_income', label: 'Monthly income', blocksSubmit: false, blocksFi: true },
    ],
  }), [
    { key: 'down_payment', code: 'down_payment', label: 'Down payment' },
  ]);
  assert.equal(readMissingItems({
    missingItems: [
      { code: 'gross_monthly_income', label: 'Monthly income', blocksSubmit: false, blocksFi: true },
    ],
  })?.length, 0);
});

test('F&I missingItems are not treated as the submit gate', () => {
  assert.deepEqual(missingDealItems({
    purchaseType: 'finance',
    creditApp: { grossMonthlyIncome: 0, consent: { granted: false } },
    documents: [],
    missing: [
      { code: 'customer_name', label: 'Customer name' },
      { code: 'vehicle_id', label: 'Stock number or VIN' },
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
  assert.equal(isPastSubmitted('submitted'), true);
  assert.equal(isPastSubmitted('needs_info'), false);
  assert.equal(isPastSubmitted('draft'), false);
  assert.equal(showIncompleteBadge({ stage: 'submitted', incomplete: true }), true);
  assert.equal(showIncompleteBadge({ stage: 'working', incomplete: true }), true);
  assert.equal(showIncompleteBadge({ stage: 'draft', incomplete: true }), false);
  assert.equal(showSubmitChecklist({ stage: 'draft', missing: [{ code: 'credit_app', label: 'Credit application' }] }), true);
  assert.equal(showSubmitChecklist({ stage: 'submitted', missing: [{ code: 'vin', label: 'Vehicle' }] }), false);
});

test('override body, submitOverride permission, jump targets, and blocked submit errors', () => {
  assert.deepEqual(submitOverrideBody('  Manager OK  '), { override: true, overrideReason: 'Manager OK' });
  assert.equal(overrideReasonReady('ab'), false);
  assert.equal(overrideReasonReady('yes'), true);
  assert.equal(canOverrideSubmit({ isStaff: true }, { permissions: { submitOverride: true }, deal: { stage: 'draft' } }), true);
  assert.equal(canOverrideSubmit({ isStaff: true }, { permissions: { submitOverride: false }, deal: { stage: 'draft' } }), false);
  assert.equal(canOverrideSubmit({ isStaff: true }, { deal: { stage: 'working' } }), false);
  assert.equal(canOverrideSubmit({}, { deal: { stage: 'draft' } }), false);
  assert.deepEqual(readSubmitOverride({ submitOverride: { reason: 'Tower', at: '2026-12-22', by: { name: 'Pat' }, missing: [] } })?.reason, 'Tower');
  assert.equal(readSubmitOverride({ submitOverride: null }), null);
  assert.deepEqual(fieldTarget('customer_contact'), { step: 0, field: 'contact' });
  assert.deepEqual(fieldTarget('vehicle_id'), { step: 1, field: 'vehicle' });
  assert.deepEqual(fieldTarget('trade_payoff'), { step: 2, field: 'trade_payoff' });
  assert.deepEqual(fieldTarget('cash_amount', { cash: true }), { step: 1, field: 'down_payment' });
  assert.equal(editDealHref('abc', 'vehicle_id'), '/crm/deal-desk/new?edit=abc&focus=vehicle_id');
  assert.equal(missingLine([{ key: 'a', code: 'a', label: 'Customer name' }, { key: 'b', code: 'b', label: 'Vehicle' }]), 'Missing: Customer name, Vehicle');
  assert.deepEqual(missingFromError({
    payload: { missing: [{ code: 'customer_contact', label: 'Customer phone or email' }] },
  }), [{ key: 'customer_contact', code: 'customer_contact', label: 'Customer phone or email' }]);
  assert.equal(missingFromError({ message: 'Not ready to submit' }), null);
});

test('owner can edit through Working / Deposit even if permissions.edit is stale', () => {
  const deal = { stage: 'working', salesperson: { id: 'rep-1' }, createdBy: { id: 'rep-1' } };
  assert.equal(canEditDeal({ permissions: { edit: true }, deal, meId: 'other' }), true);
  assert.equal(canEditDeal({ permissions: { edit: false }, deal, meId: 'rep-1' }), true);
  assert.equal(canEditDeal({ permissions: { edit: false }, deal: { ...deal, stage: 'in_fi' }, meId: 'rep-1' }), false);
  assert.equal(canEditDeal({ permissions: { edit: false }, deal, meId: 'other' }), false);
});

test('live form fill-ins drop off the checklist', () => {
  const filled = filledKeys(snapshotFromDeal({
    customer: { firstName: 'Ada', lastName: 'Lovelace', phone: '8015550100' },
    salesperson: { name: 'Sam' },
    vehicle: { stockNumber: 'A1' },
    fourSquare: { purchaseType: 'finance', downPayment: 0 },
    creditApp: { creditScore: 720 },
    documents: [{ kind: 'credit_app' }],
  }));
  assert.deepEqual(remainingMissing([
    { key: 'customer_name', code: 'customer_name', label: 'Customer name' },
    { key: 'vehicle_id', code: 'vehicle_id', label: 'Stock number or VIN' },
    { key: 'down_payment', code: 'down_payment', label: 'Down payment' },
    { key: 'credit_app', code: 'credit_app', label: 'Credit application' },
  ], filled), []);
  assert.deepEqual(remainingMissing([
    { key: 'vehicle_id', code: 'vehicle_id', label: 'Stock number or VIN' },
  ], filledKeys(snapshotFromDeal({ customerName: 'Ada' }))), [
    { key: 'vehicle_id', code: 'vehicle_id', label: 'Stock number or VIN' },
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
  assert.match(workspace, /canEditDeal/);
  assert.match(form, /CompletenessChecklist/);
  assert.match(form, /SubmitBlockedMissing/);
  assert.match(form, /submit-blocked-missing|SubmitBlockedMissing/);
  assert.match(form, /scrollIntoView\(\{ block: 'center' \}\)/);
  assert.match(form, /missingFromError/);
  assert.match(form, /Submit anyway/);
  assert.doesNotMatch(form, /disabled=\{!ready\}/);
  assert.match(form, /submitOverrideBody/);
  assert.match(form, /canEditDeal/);
  assert.match(form, /data-deal-field="customer_name"|markCompleteness/);
  assert.match(form, /focus/);
  assert.match(queue, /IncompleteBadge/);
  assert.match(parts, /whitespace-normal break-words/);
  assert.match(parts, /data-testid="incomplete-badge"/);
  assert.match(parts, /data-testid="completeness-checklist"/);
  assert.match(parts, /data-testid="submit-blocked-missing"/);
  assert.match(parts, /Not submitted\. Missing:/);
  assert.match(api, /submit: \(id: string, body\?: \{ override: true; overrideReason: string \}\)/);
});

test('switching to Cash clears finance-only submit items from the saved list', () => {
  const saved = [
    { code: 'down_payment', label: 'Down payment' },
    { code: 'credit_app', label: 'Credit application' },
    { code: 'credit_score', label: 'Credit score or tier' },
    { code: 'vehicle_id', label: 'Stock number or VIN' },
  ];
  assert.deepEqual(
    missingForDealType(saved, { purchaseType: 'cash', hasPrice: true }).map((i) => i.code),
    ['vehicle_id'],
  );
  // No price yet: a cash deal still needs a cash amount.
  assert.deepEqual(
    missingForDealType(saved, { purchaseType: 'cash', hasPrice: false }).map((i) => i.code),
    ['down_payment', 'vehicle_id'],
  );
});

test('switching to Purchase contract clears credit app and score but keeps down payment', () => {
  const saved = [
    { code: 'down_payment', label: 'Down payment' },
    { code: 'credit_app', label: 'Credit application' },
    { code: 'credit_score', label: 'Credit score or tier' },
  ];
  assert.deepEqual(
    missingForDealType(saved, { purchaseType: 'purchase_contract', hasPrice: true }).map((i) => i.code),
    ['down_payment'],
  );
});

test('finance deals keep every saved submit item', () => {
  const saved = [
    { code: 'down_payment', label: 'Down payment' },
    { code: 'credit_app', label: 'Credit application' },
    { code: 'credit_score', label: 'Credit score or tier' },
  ];
  assert.equal(missingForDealType(saved, { purchaseType: 'finance', hasPrice: true }).length, 3);
  assert.equal(missingForDealType(saved, { purchaseType: '', hasPrice: true }).length, 3);
  assert.deepEqual(missingForDealType(null, { purchaseType: 'cash' }), []);
});
