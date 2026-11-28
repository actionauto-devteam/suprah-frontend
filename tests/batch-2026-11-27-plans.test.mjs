import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PLAN_BUYING_CLOSED, cardText, checkoutSessionIdFrom, planActionFor, planButtonLabel, planDate, planMoney } from '../src/lib/plan-billing.ts';

// Phase 1 (2026-11-27): the dealership's plan, paid monthly by card on
// Stripe's page. Picking a plan asks first; after Stripe's page a result
// screen says paid / processing / not paid with a button back.
const read = (rel) =>
  fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

const base = {
  tier: 'suprah_go', tierName: 'Suprah Go', status: 'active', seatLimit: 5, billedByCard: false, renewsAt: null, endsAt: null,
  scheduledTier: null, scheduledAt: null, paymentFailedAt: null, card: null, canManage: true, buyingOpen: true, plans: [],
};

test('what picking a plan does matches the server: subscribe, upgrade now, smaller plans later, cancel, keep', () => {
  // On Suprah Go (no card plan): a paid plan opens Stripe's page.
  assert.deepEqual(planActionFor(base, 'suprah_premium'), { kind: 'subscribe', tier: 'suprah_premium' });
  assert.equal(planActionFor(base, 'suprah_go').kind, 'none');
  // A plan Suprah set by hand (a trial): the owner or an admin can pay for that same plan by card.
  assert.deepEqual(planActionFor({ ...base, tier: 'suprah_premium' }, 'suprah_premium'), { kind: 'subscribe', tier: 'suprah_premium', samePlan: true });
  assert.equal(planButtonLabel({ kind: 'subscribe', tier: 'suprah_premium', samePlan: true }, 'Premium'), 'Pay by card');
  // Paying by card.
  const card = { ...base, tier: 'suprah_premium_pro', billedByCard: true, renewsAt: '2026-12-27T00:00:00.000Z' };
  assert.deepEqual(planActionFor(card, 'suprah_premium_ultra'), { kind: 'upgrade', tier: 'suprah_premium_ultra' });
  assert.deepEqual(planActionFor(card, 'suprah_premium'), { kind: 'downgrade', tier: 'suprah_premium' });
  assert.deepEqual(planActionFor(card, 'suprah_go'), { kind: 'cancel' });
  assert.equal(planActionFor(card, 'suprah_premium_pro').kind, 'none');
  // A cancel or a smaller plan waiting: the current plan's card undoes it.
  assert.deepEqual(planActionFor({ ...card, endsAt: card.renewsAt, renewsAt: null }, 'suprah_premium_pro'), { kind: 'keep', tier: 'suprah_premium_pro' });
  assert.equal(planActionFor({ ...card, endsAt: card.renewsAt }, 'suprah_go').kind, 'none');
  assert.equal(planActionFor({ ...card, scheduledTier: 'suprah_premium' }, 'suprah_premium').kind, 'none');
  // Only the owner and admins; never over Suprah Origin; a plan Suprah set by hand isn't cancelled here.
  assert.equal(planActionFor({ ...base, canManage: false }, 'suprah_premium').kind, 'blocked');
  assert.match(planActionFor({ ...base, tier: 'suprah_origin' }, 'suprah_premium').reason, /Suprah Origin/);
  assert.match(planActionFor({ ...base, tier: 'suprah_premium' }, 'suprah_go').reason, /set by Suprah/);
  assert.equal(planButtonLabel({ kind: 'upgrade', tier: 'suprah_premium_ultra' }, 'Premium Ultra'), 'Upgrade to Premium Ultra');
  assert.equal(planButtonLabel({ kind: 'blocked', reason: 'x' }, 'Premium'), 'Ask your dealership owner or an admin');
  assert.equal(planMoney(1250), '$1,250.00');
  assert.equal(cardText({ brand: 'visa', last4: '4242' }), 'your Visa ending in 4242');
  assert.equal(cardText(null), 'your card on file');
  assert.equal(planDate('2026-12-27T12:00:00.000Z'), 'December 27, 2026');
  // Only a real Stripe page id from the return link is ever sent on.
  assert.equal(checkoutSessionIdFrom('cs_test_a1B2'), 'cs_test_a1B2');
  for (const junk of ['../../users', 'cs_', 'cs_x/../y', '', null]) assert.equal(checkoutSessionIdFrom(junk), null);
});

test('Subscription page: a plan card asks first ("Not now" closes it), then Stripe; the owner and admins only', () => {
  const page = read('components/expand/SubscriptionPlans.tsx');
  assert.match(page, /onClick=\{actionable \? \(\) => choose\(action!\) : undefined\}/);
  assert.match(page, /<Dialog open=\{!!pending\} onOpenChange=\{\(open\) => !open && !working && setPending\(null\)\}>/);
  assert.match(page, /\{pending\?\.kind === "cancel" \? "Keep my plan" : "Not now"\}/);
  assert.match(page, /confirmLabel: "Proceed to payment"/);
  assert.match(page, /await apiClient\.post\("\/api\/payments\/plan\/checkout", \{ tier: pending\.tier \}\)/);
  // Only Stripe's own secure address is opened.
  assert.match(page, /return typeof url === "string" && url\.startsWith\("https:\/\/"\) \? url : null;/);
  // Upgrades show today's charge from Stripe before confirming.
  assert.match(page, /\.get\("\/api\/payments\/plan\/preview", \{ params: \{ tier: action\.tier \} \}\)/);
  assert.match(page, /\{PLAN_MANAGERS_ONLY\}/);
  // The page is no longer marked as testing, and still never scrolls sideways or uses tiny text.
  assert.doesNotMatch(page, /Testing|in testing|Not Available Yet/);
  assert.doesNotMatch(page, /overflow-x-auto|text-\[(?:[0-9]|10)px\]|\btruncate\b|whitespace-nowrap/);
});

test("After Stripe's page: processing, paid or not paid, from Suprah's server, with a button back", () => {
  const page = read('components/expand/SubscriptionPlans.tsx');
  assert.match(page, /const sessionId = checkoutSessionIdFrom\(raw\);/);
  assert.match(page, /apiClient\.get\(`\/api\/payments\/plan\/checkout\/\$\{encodeURIComponent\(sessionId\)\}`\)/);
  assert.match(page, /if \(raw === "left"\) \{/);
  assert.match(page, /apiClient\.post\("\/api\/payments\/plan\/checkout-leave"\)/);
  assert.match(page, /backLabel="Back to Subscription"/);
  // Reading Stripe's return link inside a loading boundary.
  assert.match(page, /<React\.Suspense[\s\S]*<SubscriptionPlansView \/>/);

  const dialog = read('components/billing/PaymentResultDialog.tsx');
  assert.match(dialog, /<DialogContent showCloseButton=\{!processing\}/);
  assert.match(dialog, /disabled=\{processing\} autoFocus/);
  assert.match(dialog, /aria-live="polite"/);

  // Customers: no more "successful" before Stripe confirms it.
  const customer = read('app/(customer)/customer/payments/page.tsx');
  assert.doesNotMatch(customer, /Payment successful — thank you!/);
  assert.match(customer, /if \(now === "succeeded"\) \{/);
  assert.match(customer, /backLabel="Back to Payments"/);
  // The dealership's bills from Suprah.
  const bills = read('components/billing/SuprahBillsCard.tsx');
  assert.match(bills, /backLabel="Back to SuprahPay"/);
  assert.match(bills, /return resultDialog;/);
});

test('online plan buying stays off until a super admin turns it on (2026-11-28); a card plan already paid can still be cancelled or kept', () => {
  // Off, or not said (an older server): nothing can be bought.
  for (const off of [{ ...base, buyingOpen: false }, { ...base, buyingOpen: undefined }]) {
    assert.deepEqual(planActionFor(off, 'suprah_premium'), { kind: 'closed' });
    assert.deepEqual(planActionFor(off, 'suprah_premium_ultra'), { kind: 'closed' });
  }
  assert.equal(planButtonLabel({ kind: 'closed' }, 'Premium'), 'Not open yet');
  const off = { ...base, buyingOpen: false };
  // A plan Suprah set by hand (like Premium Ultra today): no "Pay by card" while off; staff see the same.
  assert.deepEqual(planActionFor({ ...off, tier: 'suprah_premium_ultra' }, 'suprah_premium_ultra'), { kind: 'none', note: 'Your current plan' });
  assert.deepEqual(planActionFor({ ...off, canManage: false }, 'suprah_premium'), { kind: 'closed' });
  // A plan already paid by card: no upgrade or smaller plan, but it can be cancelled or kept.
  const card = { ...off, tier: 'suprah_premium_pro', billedByCard: true, renewsAt: '2026-12-27T00:00:00.000Z' };
  assert.deepEqual(planActionFor(card, 'suprah_premium_ultra'), { kind: 'closed' });
  assert.deepEqual(planActionFor(card, 'suprah_premium'), { kind: 'closed' });
  assert.deepEqual(planActionFor(card, 'suprah_go'), { kind: 'cancel' });
  assert.deepEqual(planActionFor({ ...card, endsAt: card.renewsAt, renewsAt: null }, 'suprah_premium_pro'), { kind: 'keep', tier: 'suprah_premium_pro' });
  assert.match(PLAN_BUYING_CLOSED, /contact Suprah AI support at support@suprahai\.com/);

  const page = read('components/expand/SubscriptionPlans.tsx');
  assert.match(page, /\{view && view\.buyingOpen !== true && \(/);
  assert.match(page, /Buying plans online isn&apos;t open yet/);
  // "Pay by card" is only offered once buying is on; until then the box explains how plans will be paid.
  assert.ok(page.includes('return view.buyingOpen === true ? "Set by Suprah. To pay for it yourself, pick it below and choose Pay by card." : "Set by Suprah.";'));
  assert.ok(page.includes('{view?.buyingOpen === true ? "How plans are paid" : "How plans will be paid"}'));

  // Super admins switch it in Admin, SuprahPay, after confirming.
  const admin = read('components/admin/PlanBuyingCard.tsx');
  assert.match(admin, /await apiClient\.put\("\/api\/admin\/plan-buying", \{ open: next \}\)/);
  assert.match(admin, /\(\) => save\(next\),/);
  assert.match(admin, /Turn this on only after Stripe payments have been tested\./);
  assert.doesNotMatch(admin, /text-\[(?:[0-9]|10)px\]|\btruncate\b/);
  assert.match(read('app/(admin)/admin/suprahpay/page.tsx'), /<PlanBuyingCard \/>/);
});
