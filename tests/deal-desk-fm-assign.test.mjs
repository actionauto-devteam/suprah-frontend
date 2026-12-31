import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (rel) => fs.readFileSync(fileURLToPath(new URL('../src/' + rel, import.meta.url)), 'utf8');

test('Finance Manager Change stays available from assignFm at every stage', () => {
  const workspace = read('components/deal-desk/DealWorkspace.tsx');
  assert.match(workspace, /assign: perms\.assignFm \? 'fm' : null/);
  assert.match(workspace, /\{p \? 'Change' : 'Assign'\}/);
  assert.match(workspace, /Changes only the Finance Manager\. The stage stays the same\./);
});

test('the assign dialog can clear the FM back to unclaimed', () => {
  const workspace = read('components/deal-desk/DealWorkspace.tsx');
  assert.match(workspace, /Clear FM \(back to unclaimed\)/);
  assert.match(workspace, /dealDeskApi\.clearFm/);
  assert.match(workspace, /perms\.assignFm && deal\.financeManager/);
  const api = read('lib/deal-desk/api.ts');
  assert.match(api, /\/deals\/\$\{id\}\/clear-fm/);
});
