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

const keys = loadLib('externalRepApiKeys');
const read = (relativePath) => fs.readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), 'utf8');

test('lists public key fields and reads the one-time secret', () => {
  const rows = keys.readExternalRepApiKeys({
    data: {
      keys: [{ id: 'k1', name: 'Anna', keyPrefix: 'srk_abc', createdAt: '2026-12-30T00:00:00.000Z', revokedAt: null }],
    },
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'Anna');
  assert.equal(keys.externalRepKeyStatus(rows[0]), 'Active');
  assert.equal(keys.readCreatedExternalRepApiKey({ data: { key: 'srk_secret_once' } }), 'srk_secret_once');
});

test('the settings card calls the key routes and shows the secret only once', () => {
  const card = read('../src/components/crm/settings/GrokSalesRepApiKeysCard.tsx');
  const page = read('../src/app/(dashboard)/crm/settings/integrations/page.tsx');
  assert.match(page, /GrokSalesRepApiKeysCard/);
  assert.match(card, /\/api\/integrations\/external-rep\/keys/);
  assert.match(card, /scopes: allowCalls \? \["rep:messages", "rep:calls"\] : \["rep:messages"\]/);
  assert.match(card, /useState\(false\)/);
  assert.match(card, /useState\("Anna"\)/);
  assert.match(card, /Copy this now; it won&apos;t be shown again\./);
  assert.match(card, /statusOf\(err\) === 403/);
  assert.match(card, /revoke/);
  assert.doesNotMatch(card, /localStorage|sessionStorage|console\.(log|info|debug)/);
});
