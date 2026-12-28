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

const { missingDealItems, isCreditAppSource, creditAppReceivedVisible, creditAppMissingVisible, formatApiFailure, stageGateFailure } = loadLib('deal-desk/missing');

const later = (label) => ({ label, blocksSubmit: false, blocksFi: true });

const finance = {
  purchaseType: 'finance',
  creditApp: { grossMonthlyIncome: 0, consent: { granted: false } },
  documents: [],
};

test('a finance deal lists income, authorization, the credit app, and the license', () => {
  assert.deepEqual(missingDealItems(finance), [
    later('Monthly income'),
    later('Credit authorization'),
    later('Credit app'),
    later("Driver's license"),
  ]);
});

test('each filled field drops off the checklist', () => {
  const filled = {
    purchaseType: 'finance',
    creditApp: { grossMonthlyIncome: '4200', consentGranted: true },
    documents: [{ kind: 'credit_app' }, { kind: 'drivers_license' }],
  };
  assert.deepEqual(missingDealItems(filled), []);
  assert.deepEqual(missingDealItems({
    ...finance,
    creditApp: { grossMonthlyIncome: 3100, consent: { granted: true } },
    documents: [{ kind: 'credit-app' }],
  }), [later("Driver's license")]);
});

test('a cash deal only tracks the license', () => {
  assert.deepEqual(missingDealItems({
    fourSquare: { purchaseType: 'cash' },
    creditApp: {},
    documents: [],
  }), [later("Driver's license")]);
});

test('a server missingItems list wins, including an empty list', () => {
  assert.deepEqual(missingDealItems({ ...finance, missingItems: ['grossMonthlyIncome'] }), [
    { label: 'Monthly income', blocksSubmit: false, blocksFi: false },
  ]);
  assert.deepEqual(missingDealItems({ ...finance, missingItems: [], missing: ['Credit authorization'] }), []);
  assert.deepEqual(missingDealItems({
    ...finance,
    missing: [
      { label: 'Monthly income', missing: true },
      { key: 'drivers_license' },
      { label: 'Credit app', ok: true },
    ],
  }), [
    { label: 'Monthly income', blocksSubmit: false, blocksFi: false },
    { label: "Driver's license", blocksSubmit: false, blocksFi: false },
  ]);
});

test('structured missing items drop anything that blocks neither submit nor F&I', () => {
  assert.deepEqual(missingDealItems({
    missingItems: [
      { code: 'customer_name', label: 'Customer name', blocksSubmit: true, blocksFi: true },
      { code: 'stock_number', label: 'Stock number', blocksSubmit: false, blocksFi: false },
      { code: 'gross_monthly_income', label: 'Gross monthly income', blocksSubmit: false, blocksFi: true },
      { code: 'drivers_license', label: "Driver's license", blocksSubmit: false, blocksFi: true },
    ],
  }), [
    { label: 'Customer name', blocksSubmit: true, blocksFi: true },
    { label: 'Gross monthly income', blocksSubmit: false, blocksFi: true },
    { label: "Driver's license", blocksSubmit: false, blocksFi: true },
  ]);
});

test('a completeness {key,label} missing list does not replace the F&I checklist', () => {
  assert.equal(missingDealItems({
    purchaseType: 'finance',
    customerName: 'Ada',
    missing: [{ code: 'customer_name', label: 'Customer name' }],
  }), null);
});

test('a queue summary without credit fields or a server list does not invent gaps', () => {
  assert.equal(missingDealItems({ purchaseType: 'finance', customerName: 'Ada' }), null);
  assert.equal(missingDealItems(null), null);
});

test('the credit-app badge follows creditAppReceived, then the source', () => {
  assert.equal(creditAppReceivedVisible({ creditAppReceived: true, source: 'crm' }), true);
  assert.equal(creditAppReceivedVisible({ creditAppReceived: false, source: 'dealerscloud' }), false);
  assert.equal(creditAppReceivedVisible({ source: 'dealerscloud' }), true);
  assert.equal(creditAppReceivedVisible({ source: 'crm' }), false);
  assert.equal(creditAppReceivedVisible({}), false);
  assert.equal(creditAppReceivedVisible(null), false);
});

test('a finance deal with creditAppReceived false shows the missing credit-app label', () => {
  assert.equal(creditAppMissingVisible({ creditAppReceived: false, purchaseType: 'finance' }), true);
  assert.equal(creditAppMissingVisible({ creditAppReceived: false, fourSquare: { purchaseType: 'finance' } }), true);
  assert.equal(creditAppMissingVisible({ creditAppReceived: false }), true);
  assert.equal(creditAppMissingVisible({ creditAppReceived: false, purchaseType: 'cash' }), false);
  assert.equal(creditAppMissingVisible({ creditAppReceived: false, fourSquare: { purchaseType: 'cash' } }), false);
  assert.equal(creditAppMissingVisible({ creditAppReceived: false, purchaseType: 'purchase_contract' }), false);
  assert.equal(creditAppMissingVisible({ creditAppReceived: false, fourSquare: { purchaseType: 'purchase_contract' } }), false);
  assert.equal(creditAppMissingVisible({ creditAppReceived: true, purchaseType: 'finance' }), false);
  assert.equal(creditAppMissingVisible({ purchaseType: 'finance' }), false);
  assert.equal(creditAppMissingVisible({ creditAppReceived: null, purchaseType: 'finance' }), false);
  assert.equal(creditAppMissingVisible(null), false);
});

test('the credit-app chips stay labels on the card, queue, and workspace', () => {
  const parts = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/parts.tsx', import.meta.url)), 'utf8');
  const queue = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/QueueView.tsx', import.meta.url)), 'utf8');
  const workspace = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/DealWorkspace.tsx', import.meta.url)), 'utf8');
  assert.match(parts, /data-testid="credit-app-received"/);
  assert.match(parts, /Credit app received/);
  assert.match(parts, /data-testid="credit-app-missing"/);
  assert.match(parts, /No credit app yet/);
  assert.match(parts, /inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-amber-500\/15 px-1\.5 py-0\.5 text-\[10px\] font-semibold text-amber-800 dark:text-amber-200/);
  assert.match(parts, /flex flex-wrap items-center gap-1\.5/);
  assert.match(queue, /flex flex-wrap items-center gap-1\.5/);
  assert.match(queue, /<CreditAppReceivedBadge deal=\{deal\} \/>/);
  assert.match(queue, /<CreditAppReceivedBadge deal=\{d\} \/>/);
  assert.match(workspace, /flex flex-wrap items-center gap-2/);
  assert.match(workspace, /<CreditAppReceivedBadge deal=\{deal\} \/>/);
});

test('DealersCloud is a credit app, and a missing source is not', () => {
  assert.equal(isCreditAppSource('dealerscloud'), true);
  assert.equal(isCreditAppSource('DealersCloud'), true);
  assert.equal(isCreditAppSource('dealers-cloud'), true);
  assert.equal(isCreditAppSource('credit_app'), true);
  assert.equal(isCreditAppSource('supra'), false);
  assert.equal(isCreditAppSource(''), false);
  assert.equal(isCreditAppSource(undefined), false);
});

test('Start Deal posts the lead id to from-lead, then submits and opens the deal', () => {
  const button = fs.readFileSync(fileURLToPath(new URL('../src/components/leads/StartDealButton.tsx', import.meta.url)), 'utf8');
  const api = fs.readFileSync(fileURLToPath(new URL('../src/lib/deal-desk/api.ts', import.meta.url)), 'utf8');
  assert.match(api, /startFromLead: \(leadId: string, body\?: \{ salespersonId\?: string \}\) =>/);
  assert.match(api, /body: body\?\.salespersonId \? \{ salespersonId: body\.salespersonId \} : \{\}/);
  assert.match(button, /dealDeskApi\.startFromLead\(id, startFromLeadBody\(salespersonId\)\)/);
  assert.match(button, /salespersonIdFromLead/);
  assert.doesNotMatch(button, /boot\.actor/);
  assert.match(button, /dealDeskApi\.submit\(deal\.id\)/);
  assert.match(button, /startedDealHref\(deal\)/);
  assert.match(button, /router\.push\(startedDealHref\(deal\) \|\| href\)/);
});

test('submit stays enabled without income, a credit app, or a license', () => {
  const form = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/DealForm.tsx', import.meta.url)), 'utf8');
  assert.match(form, /function submitRequirements/);
  assert.match(form, /label: 'Customer name'/);
  assert.match(form, /label: 'Phone or email'/);
  assert.match(form, /label: 'Salesperson'/);
  assert.match(form, /onClick=\{\(\) => submit\(\)\}/);
  assert.doesNotMatch(form, /disabled=\{!ready\}/);
  assert.match(form, /submit-blocked-missing|SubmitBlockedMissing/);
  assert.doesNotMatch(form, /Gross monthly income" required/);
  assert.doesNotMatch(form, /label: 'Monthly income'/);
  assert.doesNotMatch(form, /label: 'Driver/);
});

test('a failed move into F&I shows the server sentence, not a generic title', () => {
  const parsed = formatApiFailure(400, {
    message: 'Request failed (400)',
    missingItems: ['Monthly income', 'Credit authorization'],
  });
  assert.equal(parsed.message, 'Monthly income, Credit authorization');
  const shown = stageGateFailure('approve', { message: parsed.message, details: parsed.details });
  assert.equal(shown.title, 'Monthly income, Credit authorization');
  assert.equal(stageGateFailure('startFi', { message: 'Add a driver\'s license before In F&I.' }).title, 'Add a driver\'s license before In F&I.');
  assert.equal(stageGateFailure('cancel', { message: 'Add a driver\'s license before In F&I.' }), null);
});
