import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (rel) =>
  fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

const alertFile = read('components/AlertDialog.tsx');
const hook = alertFile.slice(alertFile.indexOf('export function useAlert()'));

// The shared pop-up helper handed back a brand-new pop-up component on every
// redraw, so an open pop-up was rebuilt each time the screen behind it updated
// (the appointment window refreshes every 10 seconds and again while deleting).
// Each rebuild replayed the fade-in, which showed as a flicker, and dropped the
// "Processing..." state, so Delete could be pressed twice (2026-12-30).
test('Pop-up helper: the pop-up is made again only when the pop-up itself changes', () => {
  assert.match(
    hook,
    /const AlertComponent = React\.useCallback\(\n\s+\(\) => <AlertDialog \{\.\.\.alertState\} onOpenChange=\{hideAlert\} \/>,\n\s+\[alertState, hideAlert\],\n\s+\);/,
  );
  assert.doesNotMatch(hook, /AlertComponent: \(\) =>/);
  assert.match(hook, /return \{\n\s+alert: alertState,\n\s+showAlert,\n\s+hideAlert,\n\s+confirm,\n\s+AlertComponent,\n\s+\};/);
});

test('Pop-up helper: opening, closing and confirming work as before', () => {
  assert.match(hook, /setAlertState\(\{ \.\.\.config, open: true \}\);/);
  assert.match(hook, /setAlertState\(\(prev\) => \(\{ \.\.\.prev, open: false \}\)\);/);
  assert.match(hook, /confirmText = "Yes",\n\s+cancelText = "No",/);
  assert.match(hook, /await onConfirm\(\);\n\s+resolve\(true\);/);
  assert.match(hook, /onCancel: \(\) => \{\n\s+resolve\(false\);/);
});

test('Pop-up: both buttons stay locked and show Processing... until the action finishes', () => {
  assert.equal(alertFile.split('disabled={isLoading}').length - 1, 2);
  assert.match(alertFile, /\{isLoading \? "Processing\.\.\." : confirmText\}/);
  assert.match(alertFile, /setIsLoading\(true\);\n\s+try \{\n\s+await onConfirm\(\);\n\s+onOpenChange\(false\);/);
});

test('Screens keep using the pop-up the same way, including the appointment window', () => {
  const details = read('components/AppointmentDetailsModal.tsx');
  assert.match(details, /const \{ confirm, AlertComponent \} = useAlert\(\)/);
  assert.match(details, /<AlertComponent \/>/);
  assert.match(details, /await confirm\(\n?\s*"Delete appointment\?"/);
});
