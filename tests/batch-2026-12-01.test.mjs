import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Batch of 2026-12-01: SuprahPay payout schedules (Phase 3).
const read = (rel) =>
  fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
// Classes that scroll sideways, cut text off or make it tiny.
const RULES = /overflow-x-(auto|scroll)|min-w-\[\d{3,}px\]|text-\[(8|9|10)px\]|\btruncate\b|line-clamp/;

test('Admin SuprahPay: each dealership shows its payout schedule, a Schedule button and its payout day state', () => {
  const page = read('app/(admin)/admin/suprahpay/page.tsx');
  assert.doesNotMatch(page, RULES);
  assert.ok(page.includes('<PayoutScheduleDialog dealership={scheduleDealership}'));
  assert.ok(page.includes('Payouts to dealerships'));
  assert.ok(page.includes('Payout day today'));
  assert.ok(page.includes('Waiting since {payoutDayLabel(schedule.lastPayoutDay)}'));
  assert.ok(page.includes('`Nothing to send until ${payoutDayLabel(row.schedule.nextPayoutDay)}`'));
  assert.ok(!page.includes("This week's payouts") && !page.includes('Nothing to send this week'));
  // Rows from an older server (no schedule) still show.
  assert.ok(page.includes('schedule?: PayoutScheduleView'));
});

test('the schedule dialog: weekly, every two weeks or monthly (1st to 28th), labelled, saved to the server', () => {
  const dialog = read('components/admin/PayoutScheduleDialog.tsx');
  assert.doesNotMatch(dialog, RULES);
  for (const id of ['payout-frequency', 'payout-weekday', 'payout-month-day']) {
    assert.ok(dialog.includes(`<Label htmlFor="${id}"`) && dialog.includes(`<SelectTrigger id="${id}"`), id);
  }
  assert.ok(dialog.includes('Array.from({ length: 28 }'));
  assert.ok(dialog.includes('`/api/admin/suprahpay/payouts/${encodeURIComponent(dealership._id)}/schedule`'));
  assert.ok(dialog.includes('role="alert"'));
  const lib = read('lib/payout-schedule.ts');
  assert.ok(lib.includes('{ value: "biweekly", label: "Every two weeks" }'));
});

test('the dealership Billing page says its payout days instead of "this week"', () => {
  const billing = read('app/(dashboard)/billing/page.tsx');
  assert.ok(billing.includes('Next payout day: ${payoutDayLabel(payoutSchedule.nextPayoutDay)}'));
  assert.ok(billing.includes('Ready for your next payout: '));
  assert.ok(!billing.includes("This week's payout:") && !billing.includes('every week once'));
});
