import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FEE_FIXED_MAX, describeSuprahFee, feeOnPayment, fixedFeeInput, fixedFeeOf } from '../src/lib/suprahpay-fee.ts';

// SuprahPay fixed fee (2026-12-11): Suprah's fee can be a percentage plus a
// fixed amount per payment, for example 2.9% + $0.30. It starts at $0.
const read = (rel) =>
  fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

test("Suprah's fee reads the way dealerships see it", () => {
  assert.equal(describeSuprahFee(2.9, 0.3), '2.9% + $0.30');
  assert.equal(describeSuprahFee(2.9, 0), '2.9%');
  assert.equal(describeSuprahFee(2.9), '2.9%');
  assert.equal(describeSuprahFee(0, 0.3), '$0.30');
  assert.equal(describeSuprahFee(0, 0), '0%');
  assert.equal(describeSuprahFee(0, undefined), '0%');
  assert.equal(describeSuprahFee(1.5, 25), '1.5% + $25.00');
  // A broken fixed amount is never shown as a charge.
  assert.equal(describeSuprahFee(2.9, -1), '2.9%');
  assert.equal(describeSuprahFee(2.9, Number.NaN), '2.9%');
});

test('the fee on a payment matches the payout rule: percentage plus fixed, never more than the payment', () => {
  assert.deepEqual(feeOnPayment(100, 2.9, 0.3), { fee: 3.2, share: 96.8 });
  assert.deepEqual(feeOnPayment(60, 2.9, 0.3), { fee: 2.04, share: 57.96 });
  assert.deepEqual(feeOnPayment(100, 2.9, 0), { fee: 2.9, share: 97.1 });
  assert.deepEqual(feeOnPayment(100, 0, 0.3), { fee: 0.3, share: 99.7 });
  assert.deepEqual(feeOnPayment(0.2, 0, 0.3), { fee: 0.2, share: 0 });
  // Refunded in full: nothing kept, so no fee.
  assert.deepEqual(feeOnPayment(0, 2.9, 0.3), { fee: 0, share: 0 });
  assert.deepEqual(feeOnPayment(100, 100, 100), { fee: 100, share: 0 });
});

test('the fixed fee box takes dollars and cents from $0 to $100', () => {
  assert.equal(FEE_FIXED_MAX, 100);
  assert.equal(fixedFeeInput('0.30'), 0.3);
  assert.equal(fixedFeeInput('$0.30'), 0.3);
  assert.equal(fixedFeeInput(' $ 1 '), 1);
  assert.equal(fixedFeeInput('.5'), 0.5);
  assert.equal(fixedFeeInput('100'), 100);
  assert.equal(fixedFeeInput(''), 0);
  assert.equal(fixedFeeInput('   '), 0);
  for (const bad of ['100.01', '0.305', '-1', 'abc', '1e2', '0x10', '1,000', '0.3.0', '$', '30%']) {
    assert.equal(fixedFeeInput(bad), null, bad);
  }
  assert.equal(fixedFeeOf(undefined), 0);
  assert.equal(fixedFeeOf(-1), 0);
  assert.equal(fixedFeeOf(101), 0);
  assert.equal(fixedFeeOf(0.3), 0.3);
});

test("super admins set the fixed fee beside the percentage, see what it means, and confirm a fee change", () => {
  const page = read('app/(admin)/admin/suprahpay/page.tsx');
  assert.match(page, /<Label htmlFor="suprahpay-fee-fixed">Fixed fee per payment \(\$\)<\/Label>/);
  assert.match(page, /id="suprahpay-fee-fixed"\s+inputMode="decimal"/);
  assert.match(page, /apiClient\.put\("\/api\/admin\/suprahpay\/settings", \{ feePercent, feeFixed, maxPaymentAmount \}\)/);
  assert.match(page, /On a \$100\.00 card payment, Suprah keeps/);
  // Only a fee change asks first; changing just the payment limit saves straight away.
  assert.match(page, /const feeChanged = !!saved && \(saved\.feePercent !== feePercent \|\| fixedFeeOf\(saved\.feeFixed\) !== feeFixed\)/);
  assert.match(page, /if \(!feeChanged\) return save\(\)/);
  assert.match(page, /Change Suprah's fee to \$\{describeSuprahFee\(feePercent, feeFixed\)\}\?/);
  assert.match(page, /Let the dealerships know before their payouts change\./);
  // Three boxes fit on wide screens and stack on phones.
  assert.match(page, /grid gap-4 sm:grid-cols-2 lg:grid-cols-3/);
});

test("dealerships see Suprah's whole fee in their SuprahPay settings", () => {
  const panel = read('components/billing/SuprahPaySettingsPanel.tsx');
  assert.match(panel, /\{describeSuprahFee\(settings\.feePercent, settings\.feeFixed\)\}<\/strong> on each card payment/);
  assert.doesNotMatch(panel, /\{settings\.feePercent\}%/);
  // Who pays what, in plain words, whatever the fee is set to.
  assert.match(panel, /You pay only Suprah&apos;s fee\. Stripe&apos;s card processing fees are paid by Suprah\./);
  const page = read('app/(admin)/admin/suprahpay/page.tsx');
  assert.match(page, /Stripe charges its card fees to Suprah, so set the fee at or above Stripe&apos;s rate to cover them\./);
  assert.doesNotMatch(page, /Card processing fees are Suprah&apos;s\./);
});
