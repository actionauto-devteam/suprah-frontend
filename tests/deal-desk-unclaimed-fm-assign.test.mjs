import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (rel) => fs.readFileSync(fileURLToPath(new URL('../src/' + rel, import.meta.url)), 'utf8');

test('the FM picker lists active finance managers and the unclaimed deal page offers Assign FM', () => {
  const workspace = read('components/deal-desk/DealWorkspace.tsx');
  assert.match(workspace, /p\.canBeFinanceManager \|\| p\.isFinanceManager/);
  assert.match(workspace, /perms\.assignFm\) main\.push\(\{ key: 'assign', label: deal\.financeManager \? 'Change FM…' : 'Assign FM…'/);
  assert.match(workspace, /assign: perms\.assignFm \? 'fm' : null/);
  assert.match(workspace, /dealDeskApi\.assign\(deal\.id, role, pick/);
});

test('people records can mark finance-manager eligibility from Deal Desk settings', () => {
  const types = read('lib/deal-desk/types.ts');
  assert.match(types, /canBeFinanceManager\?: boolean/);
  assert.match(types, /isFinanceManager\?: boolean/);
});
