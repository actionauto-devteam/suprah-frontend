import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { invoiceAwaitingPayment } from '../src/lib/load-billing.ts';

// Invoice pay links (2026-12-09): sending a load's unpaid invoice again from
// its Billing card, and the pay page after a customer paid an old link.
const read = (rel) =>
  fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

test('only an invoice still waiting for payment can be sent again', () => {
  for (const status of ['pending', 'failed', 'processing']) assert.equal(invoiceAwaitingPayment(status), true, status);
  for (const status of ['succeeded', 'refunded', 'cancelled', '', null, undefined]) assert.equal(invoiceAwaitingPayment(status), false, String(status));
});

test("the load's Billing card can send an unpaid shipping or car invoice again", () => {
  const card = read('components/transportation/LoadBillingCard.tsx');
  assert.match(card, /\/billing\/send-again`, \{ invoice: kind \}/);
  assert.match(card, />\s*Send the invoice again\s*</);
  assert.match(card, />\s*Send the car invoice again\s*</);
  // Shipping: only a customer's open SuprahPay invoice; the dealership's own bill is paid in SuprahPay.
  assert.match(card, /billing\?\.billTo === "customer" && billing\.method === "suprahpay" && !outside && !cancelled/);
  assert.match(card, /invoice\.billedTo !== "dealership" && invoiceAwaitingPayment\(invoice\.status\)/);
  assert.match(card, /carInvoiceResendable = canManage && carSold && !outside && !cancelled && !!carInvoice && invoiceAwaitingPayment\(carInvoice\.status\)/);
  // The server's own words say how it went (emailed, wait a moment, already paid...).
  assert.match(card, /toast\.success\(message\)/);
  assert.match(card, /\(canSwitch \|\| invoiceMissing \|\| carInvoiceMissing \|\| invoiceResendable \|\| carInvoiceResendable\)/);
});

test('a customer back from paying an old link is thanked, not told the link is broken', () => {
  const page = read('app/pay/invoice/page.tsx');
  assert.match(page, /\{ kind: "paid-link-replaced" \}/);
  assert.match(page, /else if \(afterPaying\) setScreen\(\{ kind: "paid-link-replaced" \}\);\n\s*else setScreen\(\{ kind: "not-working"/);
  // Busy or broken server answers still say so, even after paying.
  assert.match(page, /reply\.status === 429\) setScreen\(\{ kind: "trouble"[\s\S]*?reply\.status >= 500\) setScreen\(\{ kind: "trouble"[\s\S]*?afterPaying/);
  assert.equal((page.match(/showInvoice\(linkSecret, false, true\)/g) ?? []).length, 2);
  assert.match(page, /title="Thank you for your payment"/);
  assert.match(page, /Stripe will email you a receipt/);
});

test('the install pop-ups stay off the pay page (for Romswel\'s review)', () => {
  assert.match(read('components/pwa/InstallPrompt.tsx'), /pathname\?\.startsWith\("\/pay\/"\) \|\|/);
  assert.match(read('components/pwa/IOSInstallHint.tsx'), /if \(pathname\?\.startsWith\("\/pay\/"\)\) return;/);
});
