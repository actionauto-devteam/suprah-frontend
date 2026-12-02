import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

// SuprahPay fixes from testing the new Stripe account (2026-12-02).
const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const read = (rel) =>
  fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
// Runs a small TypeScript library file from src (its @/ imports too).
function load(file) {
  const { outputText } = ts.transpileModule(fs.readFileSync(`${file}.ts`, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  const require = (id) => (id.startsWith('@/') ? load(path.join(SRC, id.slice(2))) : {});
  new Function('exports', 'require', 'module', outputText)(cjs.exports, require, cjs);
  return cjs.exports;
}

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

test('Payments page cards: the small labels say what they count, not a growth-looking "+8.7%"', () => {
  const page = read('app/(dashboard)/billing/payments/page.tsx');
  assert.ok(page.includes('chip: stats ? `${succeededCount} paid` : null,'));
  assert.ok(page.includes('chip: stats ? `${waitingCount} waiting` : null,'));
  assert.ok(page.includes('chip: stats ? "All statuses" : null,'));
  assert.ok(page.includes('chip: stats ? `${successRate} of all` : null,'));
  assert.ok(!/chip: `\+\$\{/.test(page), 'no "+" growth labels left');
  // Waiting = the same invoices the Pending Amount adds up.
  for (const status of ['pending', 'failed', 'processing']) assert.ok(page.includes(`stats?.byStatus?.${status}?.count ?? 0`), status);
  // Neutral colours (not the green "growth" look), and hidden until the numbers load.
  assert.ok(page.includes('{chip && ('));
  assert.ok(!page.includes('background: "rgba(34,197,94,0.14)"'));
});

test('SuprahPay money always shows cents, the same as customers see', () => {
  const { formatCurrency } = load(path.join(SRC, 'lib/suprahpay-money'));
  assert.equal(formatCurrency(25.5), '$25.50');
  assert.equal(formatCurrency(499.96), '$499.96');
  assert.equal(formatCurrency(7653.4), '$7,653.40');
  assert.equal(formatCurrency(96), '$96.00');
  assert.equal(formatCurrency(-20), '-$20.00');
  assert.equal(formatCurrency(null), '$0.00');
  assert.equal(formatCurrency(Number.NaN), '$0.00');
});

test('every SuprahPay screen uses the money format with cents; the shared whole-dollar one is untouched', () => {
  const screens = [
    'app/(admin)/admin/suprahpay/page.tsx',
    'app/(dashboard)/billing/awaiting-payment/page.tsx',
    'app/(dashboard)/billing/driver-payouts/[id]/page.tsx',
    'app/(dashboard)/billing/driver-payouts/page.tsx',
    'app/(dashboard)/billing/my-payments/page.tsx',
    'app/(dashboard)/billing/page.tsx',
    'app/(dashboard)/billing/payments/page.tsx',
    'components/billing/DriverPayoutsTab.tsx',
    'components/billing/PaymentsTab.tsx',
    'components/billing/SuprahBillsCard.tsx',
    'components/billing/SuprahPaySettingsPanel.tsx',
    'components/billing/ui.tsx',
    'components/LeadsTab.tsx',
    'components/reports/finance/preview/BillingRevenuePreview.tsx',
  ];
  for (const screen of screens) {
    const text = read(screen);
    assert.ok(text.includes('import { formatCurrency } from "@/lib/suprahpay-money"'), screen);
    assert.ok(!text.includes('from "@/utils/format"'), screen);
  }
  // The team's shared format (dashboards, inventory and other screens) still rounds to whole dollars.
  const shared = read('utils/format.ts');
  assert.ok(shared.includes('minimumFractionDigits: 0,') && shared.includes('maximumFractionDigits: 0,'));
});

test('Recent activity shows Disputed, Dispute lost and Partly refunded like the Payments page', () => {
  const overview = read('app/(dashboard)/billing/page.tsx');
  assert.ok(overview.includes('<StatusBadge status={payment.status} partlyRefunded={isPartlyRefunded(payment)} dispute={disputeLabel(payment)} />'));
  assert.ok(overview.includes('import { disputeLabel, isPartlyRefunded } from "@/lib/payment-refunds";'));
  const ui = read('components/billing/ui.tsx');
  // Other screens that pass only a status are unchanged (both extras default off).
  assert.ok(ui.includes('partlyRefunded = false,') && ui.includes('dispute = null,'));
  assert.ok(ui.includes('if (dispute) cfg = { ...(dispute === "Disputed" ? STATUS.pending : STATUS.failed), label: dispute };'));
  assert.ok(ui.includes('else if (partlyRefunded) cfg = { ...STATUS.refunded, label: "Partly refunded" };'));
  // Disputed and partly refunded payments are told apart the same way on both screens.
  const { disputeLabel, isPartlyRefunded } = load(path.join(SRC, 'lib/payment-refunds'));
  assert.equal(disputeLabel({ disputeStatus: 'open' }), 'Disputed');
  assert.equal(disputeLabel({ disputeStatus: 'lost' }), 'Dispute lost');
  assert.equal(disputeLabel({ disputeStatus: 'won' }), null);
  assert.equal(isPartlyRefunded({ status: 'succeeded', amount: 25, refundedAmount: 10 }), true);
  assert.equal(isPartlyRefunded({ status: 'refunded', amount: 25, refundedAmount: 25 }), false);
});
