import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (rel) =>
  fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

const button = read('components/CrmCalendarSyncButton.tsx');

// The Sync Calendar result showed in a small box hanging under the button. The
// Appointments header hides what spills out of it, so only a sliver of the box
// showed, and on phones the box ran off the left edge (2026-12-30).
test('Sync Calendar: the result is a pop-up message, not a box under the button', () => {
  assert.doesNotMatch(button, /absolute top-full/);
  assert.doesNotMatch(button, /setMessage|useState<string \| null>/);
  assert.match(button, /import \{ toast \} from "@\/lib\/readable-toast"/);
});

test('Sync Calendar: success says how many came in, in the same words as before', () => {
  assert.match(
    button,
    /toast\.success\(`Synced \$\{syncedCount\} event\$\{syncedCount !== 1 \? "s" : ""\} from Google Calendar\.`, \{ id: SYNC_TOAST_ID \}\)/,
  );
});

test('Sync Calendar: every problem keeps its words and shows as an error pop-up', () => {
  assert.match(button, /const showSyncError = \(text: string\) => toast\.error\(text, \{ id: SYNC_TOAST_ID \}\)/);
  for (const words of [
    'showSyncError("Sync timed out. Please try again.")',
    'showSyncError("Cannot reach server. Check that the backend is running.")',
    'showSyncError("Google account is missing required permissions. Please disconnect and reconnect your Google account.")',
    'showSyncError("Not authorized. Please connect Google Calendar first.")',
    'showSyncError(errMsg)',
    'showSyncError(err.response?.data?.message || "Failed to sync.")',
  ]) assert.ok(button.includes(words), words);
  assert.equal(button.split('showSyncError("Google Calendar needs to be reconnected. Please disconnect and reconnect your calendar.")').length - 1, 2);
});

test('Sync Calendar: one result at a time, and the button itself works as before', () => {
  assert.match(button, /const SYNC_TOAST_ID = "crm-calendar-sync"/);
  assert.match(button, /\{syncing \? "Syncing\.\.\." : "Sync Calendar"\}/);
  assert.match(button, /setTimeout\(\(\) => \{\n\s+setSyncResult\(null\)\n\s+\}, 5000\)/);
  assert.match(button, /syncResult === "success" \? \(\n\s+<Check/);
  assert.match(button, /syncResult === "error" \? \(\n\s+<AlertCircle/);
});
