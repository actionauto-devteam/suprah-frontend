import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

function loadLib(name) {
  const filename = fileURLToPath(new URL('../src/lib/' + name + '.ts', import.meta.url));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}
const read = (rel) => fs.readFileSync(fileURLToPath(new URL('../src/' + rel, import.meta.url)), 'utf8');
const { deskOwnerShown, dealPeopleIds } = loadLib('deal-desk/deskOwner');

test('desk owner is hidden unless the setting is explicitly on', () => {
  assert.equal(deskOwnerShown(null), false);
  assert.equal(deskOwnerShown({ settings: {} }), false);
  assert.equal(deskOwnerShown({ settings: { showDeskOwner: false } }), false);
  assert.equal(deskOwnerShown({ settings: { showDeskOwner: true } }), true);
});

test('member matching ignores the desk owner while it is hidden', () => {
  const d = { salesperson: { id: 's' }, createdBy: { id: 'c' }, reviewer: { id: 'r' }, financeManager: { id: 'f' } };
  assert.deepEqual(dealPeopleIds(d, false), ['s', 'c', 'f']);
  assert.deepEqual(dealPeopleIds(d, true), ['s', 'c', 'r', 'f']);
});

test('queue cards, deal page, filters and settings follow the setting', () => {
  const q = read('components/deal-desk/QueueView.tsx');
  assert.equal((q.match(/\.\.\.\(deskOwnerShown\(boot\) \? \[(?:deal|d)\.reviewer\] : \[\]\)/g) || []).length, 2);
  const ws = read('components/deal-desk/DealWorkspace.tsx');
  assert.match(ws, /deskOwnerShown\(boot\) \? \[\{ role: 'Desk owner'/);
  assert.match(ws, /perms\.assignReviewer && deskOwnerShown\(boot\)/);
  const hooks = read('lib/deal-desk/hooks.ts');
  assert.match(hooks, /showDeskOwner \? d\.reviewer\?\.id : d\.financeManager\?\.id/);
  assert.match(read('components/deal-desk/SettingsView.tsx'), /label="Show desk owner"/);
});
