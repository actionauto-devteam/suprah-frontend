import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = (rel) => fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8');

const conversation = source('components/leads/ConversationView.tsx');
const modal = source('components/leads/AddLeadModal.tsx');

test('the message list is its own memoized part, so typing a reply does not redraw every message', () => {
  assert.match(conversation, /const ConversationItems = React\.memo\(function ConversationItems\(/);
  assert.match(conversation, /<ConversationItems\s+renderItems=\{renderItems\}/);
  assert.equal((conversation.match(/\{renderItems\.map\(\(item\) => \{/g) || []).length, 1);
  const listStart = conversation.indexOf('const ConversationItems = React.memo(');
  const viewStart = conversation.indexOf('export function ConversationView(');
  assert.ok(listStart > -1 && listStart < viewStart);
  assert.ok(conversation.indexOf('{renderItems.map((item) => {') < viewStart);
});

test('the list gets a retry action that keeps the same identity between keystrokes', () => {
  assert.match(conversation, /const retryLoad = React\.useCallback\(\(\) => onRetryLoadRef\.current\?\.\(\), \[\]\);/);
  assert.match(conversation, /onRetryLoad=\{retryLoad\}/);
  assert.match(conversation, /organizationName=\{organization\?\.name\}/);
});

test('Add Lead tells the rep when the new lead is now theirs', () => {
  assert.match(modal, /created\?\.assignedTo \|\| created\?\.onlineRep \? "Lead added and assigned to you" : "Lead added"/);
});
