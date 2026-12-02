import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// SuprahPay fixes from testing the new Stripe account (2026-12-02).
const read = (rel) =>
  fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

test('Payments page: Send request, Refund and Cancel messages use the app toast at the top right, in plain words', () => {
  const page = read('app/(dashboard)/billing/payments/page.tsx');
  assert.ok(page.includes('import { toast } from "sonner";'));
  // The page's own bottom-right message box is gone.
  for (const gone of ['function ToastContainer', 'function useToast', 'bottom: "calc(24px', '@keyframes slideIn']) {
    assert.ok(!page.includes(gone), gone);
  }
  assert.ok(page.includes('"Send request": { done: "Payment request sent"'));
  assert.ok(page.includes('Refund: { done: "Refund successful"'));
  assert.ok(page.includes('Cancel: { done: "Payment cancelled"'));
  assert.ok(!page.includes('`${label} successful`') && !page.includes('`${label} failed`'));
  // The server's reason is shown when it gives one.
  assert.ok(page.includes('toast("error", errMsg || notice.failed);'));
  assert.ok(page.includes('toast={notify}'));
});
