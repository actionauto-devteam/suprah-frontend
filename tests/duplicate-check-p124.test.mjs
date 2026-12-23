import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = (rel) => fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8');

const modal = source('components/leads/AddLeadModal.tsx');
const panel = source('components/leads/LeadDetailsPanel.tsx');
const dialog = source('components/leads/MergeLeadDialog.tsx');
const tab = source('components/LeadsTab.tsx');
const intake = source('lib/api/leadIntake.ts');
const client = source('lib/api-client.ts');

test('Add Lead asks the server to check for an open card, and can add anyway', () => {
  assert.match(modal, /duplicateCheck: true,\s+\.\.\.\(addAnyway \? \{ addAnyway: true \} : \{\}\),/);
  assert.match(modal, /data\?\.code === "possible_duplicate" && Array\.isArray\(data\.matches\) && data\.matches\.length > 0/);
  assert.match(modal, /onClick=\{\(\) => void handleSubmit\(true\)\}/);
  assert.match(modal, /data-testid="add-lead-anyway"/);
  assert.match(modal, /Add as a new lead anyway/);
  assert.match(modal, /Rep: \$\{match\.assignedRepName\}/);
  assert.doesNotMatch(modal, /onClick=\{handleSubmit\}/);
});

test('Add Lead waits for the contact search before it can be pressed', () => {
  assert.match(modal, /const contactSearching = Boolean\(phoneKey \|\| emailKey\) && contactResult\?\.key !== contactKey/);
  assert.match(modal, /if \(!isValid \|\| isSubmitting \|\| contactSearching\) return/);
  assert.match(modal, /disabled=\{!isValid \|\| isSubmitting \|\| contactSearching\}/);
});

test('the possible duplicate chip opens the merge box with that card picked', () => {
  assert.match(intake, /\/api\/crm\/lead-intake\/leads\/\$\{leadId\}\/possible-duplicates/);
  assert.match(panel, /onMerge\?: \(initialOther\?: PickedLead\) => void;/);
  assert.match(panel, /onClick=\{\(\) => onMerge\(\{ _id: match\.id, name: match\.name, status: match\.status \}\)\}/);
  assert.match(panel, /data-testid="possible-duplicate-chip"/);
  assert.match(panel, /onClick=\{\(\) => onMerge\(\)\}/);
  assert.match(panel, />\s+Merge duplicate\s+</);
  assert.match(dialog, /initialOther\?: PickedLead \| null;/);
  assert.match(dialog, /else if \(initialOther && initialOther\._id !== leadId\) \{\s+setOther\(initialOther\);/);
  assert.match(tab, /setMergeInitialOther\(initialOther \|\| null\);\s+setMergeLeadOpen\(true\);/);
  assert.match(tab, /initialOther=\{mergeInitialOther\}/);
});

test('a possible duplicate answer is not logged as a crash', () => {
  assert.match(client, /status === 409 && error\.response\.data\?\.code === "possible_duplicate"/);
});
