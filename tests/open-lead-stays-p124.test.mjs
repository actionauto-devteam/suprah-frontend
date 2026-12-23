import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = (rel) => fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8');
const between = (text, start, end) => {
  const from = text.indexOf(start);
  assert.ok(from >= 0, `missing ${start}`);
  const to = text.indexOf(end, from + start.length);
  assert.ok(to > from, `missing ${end} after ${start}`);
  return text.slice(from, to + end.length);
};

const tab = source('components/LeadsTab.tsx');
const reply = source('components/leads/ReplySection.tsx');

test('a status picked in the reply box carries the lead it was picked on', () => {
  assert.match(reply, /onStatusChange: \(status: string, reason\?: string, leadId\?: string\) => void;/);
  assert.match(reply, /null \| \{ kind: "status"; status: string; leadId\?: string \} \| "reopen"/);
  assert.match(reply, /\? setReasonModal\(\{ kind: "status", status, leadId \}\)\s+: onStatusChange\(status, undefined, leadId\)/);
  assert.equal((reply.match(/setReasonModal\(\{ kind: "status", status: "Closed", leadId \}\)/g) || []).length, 2);
  assert.doesNotMatch(reply, /setReasonModal\(\{ kind: "status", status: "Closed" \}\)/);
  assert.doesNotMatch(reply, /: onStatusChange\(status\)\s/);
  assert.match(reply, /onStatusChange\(reasonModal\.status, reason, reasonModal\.leadId\);/);
});

test('switching to another lead closes a status reason box that was left open', () => {
  const reset = reply.match(/React\.useEffect\(\(\) => \{\s+setComposerMode\("reply"\);[\s\S]*?\}, \[leadId\]\);/);
  assert.ok(reset);
  assert.match(reset[0], /setReasonModal\(null\);/);
});

test('the status change finds its lead by id and skips it when that lead is gone', () => {
  const handler = between(tab, 'const handleStatus = async (', 'if (!leadToUpdate) return;');
  assert.match(handler, /targetLead\?: Lead \| string,/);
  assert.match(
    handler,
    /typeof targetLead === "string"\s+\? selectedLead\?\._id === targetLead\s+\? selectedLead\s+: leads\.find\(\(lead\) => lead\._id === targetLead\)\s+: targetLead \|\| selectedLead;/,
  );
  assert.match(tab, /onStatusChange=\{handleStatus\}/);
  assert.equal((tab.match(/if \(request\) void handleStatus\(request\.status, reason, request\.lead\);/g) || []).length, 2);
});

test('a link search opens its single match once, only for that search and only on fresh results', () => {
  const effect = tab.match(/React\.useEffect\(\(\) => \{\s+if \(!autoSelectOnSingleResult[\s\S]*?\}, \[leads, isLoading, isPlaceholderData, searchQuery, autoSelectOnSingleResult\]\);/);
  assert.ok(effect);
  const body = effect[0];
  assert.match(body, /if \(!autoSelectOnSingleResult \|\| isLoading \|\| isPlaceholderData\) return;/);
  assert.match(body, /if \(searchQuery !== autoSelectSearchRef\.current\) return;/);
  const cleared = body.indexOf('setAutoSelectOnSingleResult(false);');
  const oneLead = body.indexOf('if (leads.length !== 1) return;');
  const opened = body.indexOf('setSelectedLead(leads[0]);');
  assert.ok(body.indexOf('autoSelectSearchRef.current = null;') > 0);
  assert.ok(cleared > 0 && oneLead > cleared && opened > oneLead);
});

test('Customer Records, appointment and in-app links still turn on the one-time auto-open for their search', () => {
  assert.equal((tab.match(/setAutoSelectOnSingleResult\(true\);/g) || []).length, 3);
  assert.match(tab, /setSearchQuery\(decodedSearch\);\s+autoSelectSearchRef\.current = decodedSearch;\s+setAutoSelectOnSingleResult\(true\);/);
  assert.match(tab, /setSearchQuery\(pendingNav\.leadSearch\);\s+autoSelectSearchRef\.current = pendingNav\.leadSearch;\s+setAutoSelectOnSingleResult\(true\);/);
  assert.match(tab, /setSearchQuery\(linkedSearch\);\s+autoSelectSearchRef\.current = linkedSearch;\s+setAutoSelectOnSingleResult\(true\);/);
});

test('clicking a lead, typing a search or changing a filter cancels a waiting auto-open', () => {
  assert.match(tab, /const cancelAutoSelect = \(\) => \{\s+autoSelectSearchRef\.current = null;\s+setAutoSelectOnSingleResult\(false\);\s+\};/);
  assert.match(tab, /const dropPendingOpen = \(\) => \{\s+cancelAutoSelect\(\);/);
  assert.match(tab, /onSearchChange=\{\(query\) => \{\s+cancelAutoSelect\(\);\s+setSearchQuery\(query\);/);
  for (const name of ['handleRepFilter', 'handleHandledByFilter', 'handleCustomerAreaFilter', 'handleStockLetterFilter', 'handleNeedsReplyFilter']) {
    const handler = between(tab, `const ${name} = (`, '};');
    assert.match(handler, /cancelAutoSelect\(\);\s+setSelectedLead\(null\);/, name);
  }
});

test('opening a lead by id drops a slower link that is still loading', () => {
  assert.match(tab, /const openLeadById = \(leadId: string\) => \{\s+dropPendingOpen\(\);/);
  assert.match(tab, /const selectLeadFromList = \(lead: Lead \| null\) => \{\s+dropPendingOpen\(\);/);
});

test('a deleted lead only closes the conversation when it is the open one', () => {
  const handler = between(tab, 'listen("lead:delete"', '});');
  assert.match(handler, /if \(deletedId && deletedId === selectedLeadRef\.current\?\._id\) setSelectedLead\(null\);/);
  assert.doesNotMatch(handler, /\n\s+setSelectedLead\(null\);/);
});
