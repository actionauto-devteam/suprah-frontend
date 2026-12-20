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
  const requireLib = (specifier) => loadLib(specifier.replace(/^@\/lib\//, '').replace(/^\.\//, ''));
  new Function('exports', 'require', 'module', outputText)(cjs.exports, requireLib, cjs);
  return cjs.exports;
}

const salesRep = loadLib('aiSalesRep');
const read = (relativePath) => fs.readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), 'utf8');

test('settings payload reads enabled, draft/live mode, and display name', () => {
  const parsed = salesRep.readSalesRepSettings({
    data: {
      salesRep: { enabled: true, mode: 'live', displayName: 'Riley' },
      envEnabled: true,
      active: true,
    },
  });
  assert.deepEqual(parsed, {
    salesRep: { enabled: true, mode: 'live', displayName: 'Riley' },
    envEnabled: true,
    active: true,
  });
  assert.equal(salesRep.readSalesRepSettings({ data: { salesRep: { enabled: false } } }).salesRep.mode, 'draft');
});

test('coaching list unwraps the nested data array from the API', () => {
  const rules = salesRep.readSalesRepCoachingList({
    data: {
      data: [
        { id: 'r1', instruction: 'Offer Saturday mornings.', status: 'active', createdByName: 'Jason' },
        { _id: 'r2', instruction: 'Deleted rule', status: 'deleted' },
      ],
    },
  });
  assert.equal(rules.length, 1);
  assert.equal(rules[0].id, 'r1');
  assert.equal(rules[0].instruction, 'Offer Saturday mornings.');
});

test('toggle users edit; others see status only while the sales rep is on', () => {
  assert.equal(salesRep.salesRepSectionView({ canToggle: true, enabled: false }), 'edit');
  assert.equal(salesRep.salesRepSectionView({ canToggle: false, enabled: true }), 'readonly');
  assert.equal(salesRep.salesRepSectionView({ canToggle: false, enabled: false }), 'hidden');
});

test('PATCH, coaching, and correction bodies match the backend fields', () => {
  assert.deepEqual(salesRep.buildSalesRepPatch({ enabled: true, mode: 'draft', displayName: '  Riley  ' }), {
    ok: true,
    body: { enabled: true, mode: 'draft', displayName: 'Riley' },
  });
  assert.equal(salesRep.buildSalesRepPatch({ displayName: '123' }).ok, false);
  assert.deepEqual(salesRep.buildSalesRepCoachingBody('  Always offer a visit.  '), {
    ok: true,
    body: { instruction: 'Always offer a visit.' },
  });
  assert.deepEqual(salesRep.buildShadowDraftCorrectionBody('Saturday at 11 works.'), {
    ok: true,
    body: { correctedText: 'Saturday at 11 works.' },
  });
});

test('the AI Agent settings page and shadow draft drawer call the sales-rep APIs', () => {
  const page = read('../src/app/(dashboard)/crm/settings/ai-agent/page.tsx');
  const panel = read('../src/components/crm/aiHub/OnlineSalesRepPanel.tsx');
  const drawer = read('../src/components/crm/aiHub/ShadowDraftDrawer.tsx');
  assert.ok(page.includes('<OnlineSalesRepPanel getToken={getHubToken} />'));
  assert.ok(panel.includes('/api/crm/ai-sales-rep'));
  assert.ok(panel.includes('/api/crm/ai-sales-rep/coaching'));
  assert.ok(panel.includes('Online sales rep'));
  assert.equal(panel.includes('Grok'), false);
  assert.ok(drawer.includes('/correct'));
  assert.ok(drawer.includes('correctedText'));
});
