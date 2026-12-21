import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { invoiceAwaitingPayment } from '../src/lib/load-billing.ts';
import { receiptEmailProblem, receiptPaidAt, receiptPaidWith, receiptTitle, receiptTotals } from '../src/lib/pay-receipt.ts';
import { paymentContactProblem, paymentLinkGoesTo, paymentPhoneProblem, phoneMatches, tidyPaymentPhone } from '../src/lib/payment-request.ts';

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

test('a printed receipt is named after the invoice', () => {
  assert.equal(receiptTitle('INV-202612-0007'), 'Receipt INV-202612-0007');
  assert.equal(receiptTitle(undefined), 'Receipt');
});

test('the pay page shows the receipt after paying, to email or print, without the customer\'s name', () => {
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
  // Download was taken out (2026-12-16): the receipt is emailed or printed.
  assert.doesNotMatch(receipt, /Save receipt|jspdf/);
  assert.match(receipt, /onClick=\{\(\) => window\.print\(\)\}/);
  assert.match(receipt, /@page \{ size: portrait;/);
  assert.match(receipt, /min-h-11/, 'easy to press on a phone');
  for (const source of [page, receipt, read('components/pay/EmailReceipt.tsx'), read('lib/pay-receipt.ts')]) assert.doesNotMatch(source, /customerName|customerEmail|customerPhone/);
});

// ─── The receipt by email, and requests with only a phone number (2026-12-16) ──

test('after paying, the customer can type an email for the receipt, above Print', () => {
  const page = read('app/pay/invoice/page.tsx');
  assert.match(page, /askServer<\{ sent\?: boolean \}>\("email-receipt", \{ secret, email \}\)/);
  assert.match(page, /<EmailReceipt dealer=\{dealerOf\(view\)\} emailed=\{view\.receiptEmailed === true\} onSend=\{onEmailReceipt\} \/>\s*<\/InvoiceReceipt>/);
  const receipt = read('components/pay/InvoiceReceipt.tsx');
  assert.ok(receipt.indexOf('{children}') > receipt.indexOf('</article>') && receipt.indexOf('{children}') < receipt.indexOf('window.print()'));

  const form = read('components/pay/EmailReceipt.tsx');
  assert.match(form, /"Want your receipt by email\?"/);
  assert.match(form, /"Didn't get your receipt email\?"/);
  assert.match(form, /<label htmlFor="receipt-email"/);
  assert.match(form, /type="email"[\s\S]*?autoComplete="email"/);
  assert.match(form, /role="alert"/);
  assert.match(form, /role="status"/);
  // 16px text, or iPhones zoom in on the box; big buttons; nothing of it on paper.
  assert.match(form, /className="h-12 [^"]*text-base/);
  assert.match(form, /min-h-12 w-full/);
  assert.equal((form.match(/print:hidden/g) ?? []).length, 3);
});

test('a mistyped email is caught before it is sent', () => {
  for (const good of ['pat@example.com', '  pat.lee+car@mail.example.co  ']) assert.equal(receiptEmailProblem(good), null, good);
  assert.equal(receiptEmailProblem('   '), 'Enter your email address.');
  for (const bad of ['pat', 'pat@', 'pat@example', 'pat lee@example.com', 'a@example.com,b@example.com', `${'a'.repeat(250)}@example.com`]) {
    assert.match(receiptEmailProblem(bad), /full email address/, bad);
  }
});

test('a payment request can go to only a phone number while invoice texts are on', () => {
  const contact = (email, phone, textsOn) => ({ email, phone, textsOn });
  assert.equal(paymentContactProblem(contact('', '(801) 555-0100', true)), null);
  assert.equal(paymentContactProblem(contact('pat@example.com', '', false)), null);
  assert.match(paymentContactProblem(contact('', '(801) 555-0100', false)), /invoice texts are turned off/);
  assert.match(paymentContactProblem(contact('', '', true)), /email, or a mobile number/);
  assert.match(paymentContactProblem(contact('', '555-0100', true)), /can't go to this phone number/);
  assert.match(paymentContactProblem(contact('pat@', '(801) 555-0100', true)), /Check the customer's email/);

  assert.match(paymentLinkGoesTo(contact('', '(801) 555-0100', true)), /by text only/);
  assert.match(paymentLinkGoesTo(contact('pat@example.com', '(801) 555-0100', true)), /email, and to the phone number by text/);
  assert.equal(paymentLinkGoesTo(contact('pat@example.com', '(801) 555-0100', false)), "The link to pay goes to the customer's email.");
});

test('a phone number is put in the format texts need when it can only mean one number', () => {
  const us = '(801) 555-0100';
  for (const typed of ['8015550100', '801.555.0100', '1 801 555 0100', '+1 801-555-0100', '801–555–0100', '801/555-0100', '\u202a+1 801 555 0100\u202c', us]) {
    assert.equal(tidyPaymentPhone(typed), us, typed);
  }
  for (const typed of ['+639171234567', '+63 0917 123 4567', '011 63 917 123 4567', '0063 917 123 4567']) assert.equal(tidyPaymentPhone(typed), '+63 917 123 4567', typed);
  assert.equal(tidyPaymentPhone('+44 (0)7911 123456'), '+447911123456');
  assert.equal(tidyPaymentPhone('  '), '');
  assert.equal(tidyPaymentPhone(undefined), '');
  // What was tidied has nothing left to fix, and tidying it again changes nothing.
  for (const tidy of [us, '+63 917 123 4567', '+447911123456', '']) {
    assert.equal(paymentPhoneProblem(tidy), null, tidy);
    assert.equal(tidyPaymentPhone(tidy), tidy);
  }
});

test('a number whose country would be a guess is never changed by itself: the form says what to fix', () => {
  const fix = (typed) => { assert.equal(tidyPaymentPhone(typed), typed); return paymentPhoneProblem(typed); };
  for (const typed of ['0917 123 4567', '639171234567', '9171234567']) assert.equal(fix(typed).suggestion, '+63 917 123 4567', typed);
  assert.match(fix('0917 123 4567').message, /instead of the 0/);
  assert.match(fix('801 555 010').message, /missing digits.*\(801\) 555-0100/);
  assert.match(fix('80155501001').message, /more than the 10 digits/);
  assert.match(fix('(123) 555-0100').message, /isn't a US number/);
  assert.match(fix('(801) 555-0100 x12').message, /without letters, an extension/);
  assert.match(fix('+1 555').message, /After \+1 it needs 10 digits/);
  assert.match(fix('+63 917 123 45').message, /country code/);
  for (const typed of ['801 555 010', '80155501001', '(801) 555-0100 x12', '0801 555 0100']) assert.equal(fix(typed).suggestion, undefined, typed);

  // With an email the request still goes out, and the form says the text won't.
  const contact = { email: 'pat@example.com', phone: '0917 123 4567', textsOn: true };
  assert.equal(paymentContactProblem(contact), null);
  assert.match(paymentLinkGoesTo(contact), /email only, until the phone number is fixed/);

  const leads = read('components/LeadsTab.tsx');
  assert.match(leads, /customerPhone: tidyPaymentPhone\(selectedLead\.phone\)/);
  assert.match(leads, /const customerPhone = tidyPaymentPhone\(paymentForm\.customerPhone\);/);
  assert.match(leads, /onBlur=\{\(\) => \{\s*setTyping\(false\);\s*onChange\(tidyPaymentPhone\(value\)\);/);
});

test("a lead's payment request never starts with the address of the service that sent the lead", () => {
  const leads = read('components/LeadsTab.tsx');
  assert.match(leads, /const customerEmail = selectedLead\.identityEmailExcluded \? "" : resolveCustomerEmail\(selectedLead\);/);
  assert.doesNotMatch(leads, /This lead does not have an email address/);
  assert.match(leads, /textsOn=\{suprahPay\?\.invoiceTexts === true\}/);
  assert.match(leads, /contactProblem !== null \|\|/);
});

test('staff see the email a customer added, and what a payment without one does', () => {
  const payments = read('app/(dashboard)/billing/payments/page.tsx');
  assert.match(payments, /\{ label: "Receipt email", val: `\$\{payment\.receiptEmail\} \(added by the customer after paying\)` \}/);
  assert.match(payments, /payment\.customerEmail \|\| "None \(sent by text\)"/);
  assert.match(payments, /this invoice has no email/);
  for (const list of ['payments', 'awaiting-payment', 'my-payments']) {
    assert.match(read(`app/(dashboard)/billing/${list}/page.tsx`), /\{payment\.customerEmail \|\| payment\.customerPhone\}/, list);
  }
  // And they can search by that number, however it was typed.
  for (const typed of ['801-555-0100', '+1 801 555 0100', '5550100', '0100']) assert.equal(phoneMatches('(801) 555-0100', typed), true, typed);
  for (const typed of ['', '801', '555-0199', 'inv 5550100']) assert.equal(phoneMatches('(801) 555-0100', typed), false, typed);
  assert.equal(phoneMatches(undefined, '5550100'), false);
});
