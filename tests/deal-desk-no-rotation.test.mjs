import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (rel) => fs.readFileSync(fileURLToPath(new URL('../src/' + rel, import.meta.url)), 'utf8');

test('Deal Desk settings no longer offer automatic rotation', () => {
  const settings = read('components/deal-desk/SettingsView.tsx');
  assert.doesNotMatch(settings, /Automatic rotation/);
  assert.doesNotMatch(settings, /Time to accept/);
  assert.doesNotMatch(settings, /Escalate after/);
  assert.match(settings, /assignmentMode: 'manual'/);
  assert.match(settings, /Approved deals wait in Ready for F&I until a Finance Manager claims them/);
});

test('queue and insights copy no longer describe an F&I rotation', () => {
  const queue = read('components/deal-desk/QueueView.tsx');
  const insights = read('components/deal-desk/InsightsView.tsx');
  const workspace = read('components/deal-desk/DealWorkspace.tsx');
  assert.doesNotMatch(queue, /F&I rotation|Off rotation|in the rotation/i);
  assert.doesNotMatch(insights, /F&I rotation|passes per deal/);
  assert.doesNotMatch(workspace, /Skip the rotation|5-minute rotation|goes back into the rotation/);
  assert.match(workspace, /Ready for F&I — waiting to be claimed/);
});
