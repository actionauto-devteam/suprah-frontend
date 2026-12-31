import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (rel) => fs.readFileSync(fileURLToPath(new URL('../src/' + rel, import.meta.url)), 'utf8');

test('the deal More menu offers Close as duplicate and Reopen', () => {
  const workspace = read('components/deal-desk/DealWorkspace.tsx');
  assert.match(workspace, /Close as duplicate of #N/);
  assert.match(workspace, /perms\.closeAsDuplicate/);
  assert.match(workspace, /perms\.reopenDuplicate/);
  assert.match(workspace, /Merge the thread and notes into the kept deal/);
  assert.match(workspace, /lookupDeals/);
  assert.match(workspace, /Closed as duplicate of #/);
  assert.match(workspace, /was closed as a duplicate of this deal/);
});

test('admins get a Duplicates tab with the likely-duplicate finder', () => {
  const queue = read('components/deal-desk/QueueView.tsx');
  assert.match(queue, /roles\?\.isAdmin \? \[\{ value: 'duplicates'/);
  assert.match(queue, /DuplicatesAdmin/);
  assert.match(queue, /likelyDuplicates/);
  assert.match(queue, /Dry run close/);
  assert.match(queue, /suggestedKeep/);
});

test('queue matching hides closed duplicates except on the admin tab', () => {
  const hooks = read('lib/deal-desk/hooks.ts');
  assert.match(hooks, /f\.scope === 'duplicates'/);
  assert.match(hooks, /if \(d\.duplicateOf\) return false/);
});
