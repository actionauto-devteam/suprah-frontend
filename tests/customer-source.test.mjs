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
  resolveCustomerSource,
  dealCustomerSourceFields,
  compactKey,
} = loadLib('customerSource');

const read = (rel) => fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf8');

test('empty or missing sources resolve to nothing', () => {
  assert.equal(resolveCustomerSource(null), null);
  assert.equal(resolveCustomerSource(''), null);
  assert.equal(resolveCustomerSource('   '), null);
  assert.equal(resolveCustomerSource({}), null);
  assert.equal(resolveCustomerSource({ source: '', sourceProvider: null, leadSource: undefined }), null);
});

test('CRM buckets and marketing providers map to recognizable sources', () => {
  assert.equal(resolveCustomerSource('Website Booking')?.key, 'website');
  assert.equal(resolveCustomerSource('Website Chat')?.label, 'Website');
  assert.equal(resolveCustomerSource('Inbound Call')?.key, 'phone');
  assert.equal(resolveCustomerSource('Inbound SMS')?.key, 'sms');
  assert.equal(resolveCustomerSource('Email Inquiry')?.key, 'email');
  assert.equal(resolveCustomerSource('Manual Entry')?.key, 'manual');
  assert.equal(resolveCustomerSource('CarGurus')?.key, 'cargurus');
  assert.equal(resolveCustomerSource('Autotrader')?.key, 'autotrader');
  assert.equal(resolveCustomerSource('Cars.com')?.key, 'carscom');
  assert.equal(resolveCustomerSource('TrueCar')?.key, 'truecar');
  assert.equal(resolveCustomerSource('Facebook Marketplace')?.key, 'facebook');
  assert.equal(resolveCustomerSource('Meta')?.key, 'facebook');
  assert.equal(resolveCustomerSource('Google')?.key, 'google');
  assert.equal(resolveCustomerSource('Walk-in')?.key, 'walkin');
  assert.equal(resolveCustomerSource('Referral')?.key, 'referral');
  assert.equal(resolveCustomerSource('KSL')?.key, 'ksl');
  assert.equal(resolveCustomerSource('TikTok')?.key, 'tiktok');
});

test('a third-party provider wins over the generic CRM bucket', () => {
  const resolved = resolveCustomerSource({
    source: 'Third-Party Lead',
    sourceProvider: 'CarGurus',
  });
  assert.equal(resolved?.key, 'cargurus');
  assert.equal(resolved?.label, 'CarGurus');
  assert.match(resolved?.tooltip || '', /CarGurus/);
  assert.match(resolved?.tooltip || '', /Third-Party Lead/);
});

test('Deal Desk prefers worksheet lead source over the intake channel', () => {
  const fields = dealCustomerSourceFields({
    source: 'crm',
    worksheet: { leadSource: 'Facebook' },
  });
  const resolved = resolveCustomerSource(fields);
  assert.equal(resolved?.key, 'facebook');
  assert.equal(resolveCustomerSource(dealCustomerSourceFields({ source: 'web' }))?.key, 'website');
  assert.equal(resolveCustomerSource(dealCustomerSourceFields({ source: 'supra' }))?.key, 'supra');
  assert.equal(resolveCustomerSource(dealCustomerSourceFields({ source: 'dealerscloud' }))?.key, 'dealerscloud');
  assert.equal(resolveCustomerSource(dealCustomerSourceFields({ source: 'crm', leadSource: 'Walk-in' }))?.label, 'Walk-in');
  assert.match(
    resolveCustomerSource(dealCustomerSourceFields({ source: 'supra', worksheet: { leadSource: 'Walk-in' } }))?.tooltip || '',
    /Walk-in — Suprah/,
  );
});

test('unknown sources keep a fallback key and the raw label', () => {
  const resolved = resolveCustomerSource('OfferUp');
  assert.equal(resolved?.key, 'other');
  assert.equal(resolved?.label, 'OfferUp');
  assert.match(resolved?.tooltip || '', /OfferUp/);
  assert.equal(resolveCustomerSource('Other')?.key, 'other');
});

test('compact keys ignore punctuation and spacing', () => {
  assert.equal(compactKey('Cars.com'), 'carscom');
  assert.equal(compactKey('Walk-in'), 'walkin');
  assert.equal(compactKey('DealersCloud'), 'dealerscloud');
});

test('CRM and Deal Desk reuse the shared source icon', () => {
  const icon = read('src/components/customer-source/CustomerSourceIcon.tsx');
  const leads = read('src/components/leads/LeadsList.tsx');
  const conversation = read('src/components/leads/ConversationView.tsx');
  const details = read('src/components/conversation-workspace/ContactDetailsPanel.tsx');
  const table = read('src/components/customer-records/LeadsTableView.tsx');
  const parts = read('src/components/deal-desk/parts.tsx');
  const queue = read('src/components/deal-desk/QueueView.tsx');
  const workspace = read('src/components/deal-desk/DealWorkspace.tsx');

  assert.match(icon, /data-testid="customer-source-icon"/);
  assert.match(icon, /resolveCustomerSource/);
  assert.match(leads, /CustomerSourceIcon/);
  assert.match(leads, /sourceProvider=\{lead\?\.sourceProvider\}/);
  assert.match(conversation, /CustomerSourceIcon/);
  assert.match(details, /CustomerSourceIcon/);
  assert.match(table, /CustomerSourceIcon/);
  assert.match(parts, /CustomerSourceIcon/);
  assert.match(parts, /DealSourceBadge/);
  assert.match(queue, /DealSourceBadge/);
  assert.match(workspace, /DealSourceBadge/);
  assert.match(queue, /IncompleteBadge/);
  assert.match(workspace, /MissingChecklist/);
});
