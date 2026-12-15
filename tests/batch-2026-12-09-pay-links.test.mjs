import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { invoiceAwaitingPayment } from '../src/lib/load-billing.ts';
import { pdfText, receiptFileName, receiptPaidAt, receiptPaidWith, receiptTitle, receiptTotals } from '../src/lib/pay-receipt.ts';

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

test('invoice texts: a super admin switch on Admin, SuprahPay, off until turned on (2026-12-10)', () => {
  const card = read('components/admin/InvoiceTextsCard.tsx');
  assert.match(card, /apiClient\.get\("\/api\/admin\/suprahpay\/invoice-texts"\)/);
  assert.match(card, /apiClient\.put\("\/api\/admin\/suprahpay\/invoice-texts", \{ on: next \}\)/);
  // Shown off unless the server says it's on, and turning it on or off asks first.
  assert.match(card, /const on = texts\.data\?\.on === true/);
  assert.match(card, /next \? "Turn on invoice texts\?" : "Turn off invoice texts\?"/);
  assert.match(card, /aria-label="Invoice texts"/);
  assert.match(card, /min-h-11 min-w-11/);
  assert.match(read('app/(admin)/admin/suprahpay/page.tsx'), /<PlanBuyingCard \/>[\s\S]*?<InvoiceTextsCard \/>/);

  // Staff are only promised a text while texts are on.
  const payments = read('app/(dashboard)/billing/payments/page.tsx');
  assert.match(payments, /suprahPay\?\.invoiceTexts\s*\? "Goes to the customer's email \(and phone, if there's one\) with a private link to pay\."\s*: "Goes to the customer's email with a private link to pay\."/);
  assert.match(read('hooks/useSuprahPay.ts'), /invoiceTexts\?: boolean;/);
});

// ─── The receipt on the pay page (2026-12-15) ───────────────────────────────

test('a receipt adds up: subtotal and tax only when there is tax, and what was refunded since', () => {
  assert.deepEqual(receiptTotals({ amount: 250, subtotal: 250, taxAmount: 0 }), [{ label: 'Total paid', amount: 250, strong: true }]);
  assert.deepEqual(receiptTotals({ amount: 413.99, subtotal: 386, taxRate: 7.25, taxAmount: 27.99 }), [
    { label: 'Subtotal', amount: 386 },
    { label: 'Tax (7.25%)', amount: 27.99 },
    { label: 'Total paid', amount: 413.99, strong: true },
  ]);
  // An older invoice without a saved subtotal or rate.
  assert.deepEqual(receiptTotals({ amount: 413.99, taxAmount: 27.99 }).slice(0, 2), [{ label: 'Subtotal', amount: 386 }, { label: 'Tax', amount: 27.99 }]);
  assert.deepEqual(receiptTotals({ amount: 100.1, refundedAmount: 50.05 }).slice(1), [
    { label: 'Refunded', amount: -50.05 },
    { label: 'Total after refund', amount: 50.05, strong: true },
  ]);
  assert.deepEqual(receiptTotals({}), [{ label: 'Total paid', amount: 0, strong: true }]);
});

test('a receipt says when (Utah time) and with which card it was paid, or leaves it out', () => {
  assert.equal(receiptPaidAt('2026-12-15T15:04:00.000Z').replace(/\s/g, ' '), 'December 15, 2026 at 8:04 AM MST');
  assert.equal(receiptPaidAt('2026-07-02T03:30:00.000Z').replace(/\s/g, ' '), 'July 1, 2026 at 9:30 PM MDT');
  assert.equal(receiptPaidAt(undefined), '');
  assert.equal(receiptPaidAt('not a date'), '');
  assert.equal(receiptPaidWith({ brand: 'Visa', last4: '4242' }), 'Visa ending in 4242');
  assert.equal(receiptPaidWith(undefined), '');
});

test('a saved receipt is named after the invoice and shows only letters its PDF has', () => {
  assert.equal(receiptTitle('INV-202612-0007'), 'Receipt INV-202612-0007');
  assert.equal(receiptFileName('INV-202612-0007'), 'Receipt-INV-202612-0007.pdf');
  assert.equal(receiptFileName('../INV 7/<x>'), 'Receipt-INV-7-x.pdf');
  assert.equal(receiptFileName(undefined), 'Receipt.pdf');
  assert.equal(pdfText('2 × $45.50 – “José’s mats” −$5.00'), '2 × $45.50 – “José’s mats” -$5.00');
  assert.equal(pdfText('Nguyễn 🚗 mats\nline 2'), 'Nguyen  mats\nline 2');
});

test('the pay page shows the receipt after paying, to save or print, without the customer\'s name', () => {
  const page = read('app/pay/invoice/page.tsx');
  assert.match(page, /title="Paid\. Thank you!"/);
  assert.match(page, /<InvoiceReceipt\n/);
  assert.match(page, /To see this receipt again, open the same link/);
  // On paper: the receipt only, dark on white in both themes.
  assert.match(page, /print:bg-white[^"]*print:text-black/);
  assert.match(page, /<header className="[^"]*print:hidden"/);
  // Another link opened in the same tab shows that invoice.
  assert.match(page, /addEventListener\("hashchange", onNewLink\)/);

  const receipt = read('components/pay/InvoiceReceipt.tsx');
  assert.match(receipt, /Save receipt/);
  assert.match(receipt, /onClick=\{\(\) => window\.print\(\)\}/);
  assert.match(receipt, /@page \{ size: portrait;/);
  assert.match(receipt, /min-h-12/, 'easy to press on a phone');
  for (const source of [page, receipt, read('lib/pay-receipt.ts')]) assert.doesNotMatch(source, /customerName|customerEmail|customerPhone/);
});
