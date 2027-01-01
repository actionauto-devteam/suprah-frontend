import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isLockablePage, lockedFeatureForPath, planLockFromError, PLAN_LOCKED_PAGES, waitingForPlan } from '../src/lib/plan-features.ts';
import { overPlan, usedOf } from '../src/lib/plan-billing.ts';

// Phase 2a (2026-11-27): plan limits. The website shows "Not on your plan"
// for whole pages a plan doesn't include, the Subscription page shows seats
// and locations, and super admins set the day limits start.
const read = (rel) =>
  fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

test('only pages the plan locks show "Not on your plan", and only once limits are on', () => {
  const goOn = { active: true, startsAt: '2027-01-15T07:00:00.000Z', tier: 'suprah_go', locked: ['transportation', 'autrix_ai', 'suprah_mail', 'security_module'] };
  // Only Create Load closes; loads already made stay open (2026-11-28).
  assert.equal(lockedFeatureForPath('/transportation/create-load', goOn), 'transportation');
  for (const page of ['/transportation', '/transportation/load/abc', '/driver-tracker', '/billing/driver-payouts/x']) assert.equal(lockedFeatureForPath(page, goOn), null);
  assert.equal(lockedFeatureForPath('/crm/supra-leo', goOn), 'autrix_ai');
  // Conversations and other pages stay open; a look-alike path isn't matched.
  for (const page of ['/crm/conversations', '/crm/leads', '/billing', '/crm/supra-leox', '/subscription']) assert.equal(lockedFeatureForPath(page, goOn), null);
  assert.equal(lockedFeatureForPath('/transportation/create-load', { ...goOn, active: false }), null);
  assert.equal(lockedFeatureForPath('/transportation/create-load', { ...goOn, locked: [] }), null);
  assert.equal(lockedFeatureForPath('/transportation/create-load', null), null);
  assert.equal(isLockablePage('/driver-tracker'), false);
  assert.equal(isLockablePage('/crm/suprah-mail'), true);
  assert.equal(isLockablePage('/crm/leads'), false);
  assert.ok(PLAN_LOCKED_PAGES.every((p) => p.prefix.startsWith('/')));
  // The server's "not on your plan" answer is recognised.
  assert.deepEqual(planLockFromError({ response: { data: { errors: [{ code: 'PLAN_LOCKED', feature: 'calling' }] } } }), { feature: 'calling' });
  assert.equal(planLockFromError({ response: { data: { errors: [{ code: 'PLAN_LOCKED', feature: 'made-up' }] } } }), null);
  assert.equal(usedOf(3, 5), '3 of 5');
  assert.equal(usedOf(40, null), '40 (unlimited)');
});

test('the lock screen and guard: plain words, a way to change the plan, and the page as usual while the plan loads', () => {
  const screen = read('components/billing/PlanLockedScreen.tsx');
  assert.match(screen, /Your dealership&apos;s plan doesn&apos;t include \{PLAN_FEATURE_LABELS\[feature\]\}\. It starts with \{PLAN_FEATURE_MIN_PLAN\[feature\]\}\./);
  assert.match(screen, /<Link href="\/subscription">See plans<\/Link>/);
  assert.match(screen, /Your dealership owner or an admin can change the plan on the Subscription page\./);
  // SupraLeo and Suprah Space show any message with these words as low AI credits.
  assert.doesNotMatch(screen, /credit balance|plans? & billing|billing|upgrade|purchase credits/i);
  assert.doesNotMatch(screen, /Your owner or an admin/);
  // Asks the server only on pages a plan can lock; shows the page until it knows.
  assert.match(screen, /const access = usePlanAccess\(lockable\)/);
  assert.match(screen, /if \(feature\) return <PlanLockedScreen feature=\{feature\} \/>\n\s+return <>\{children\}<\/>/);
  assert.doesNotMatch(screen, /text-\[(?:[0-9]|10)px\]|\btruncate\b/);
});

test('the Subscription page shows seats (one per person) and locations, and when limits start', () => {
  const page = read('components/expand/SubscriptionPlans.tsx');
  assert.match(page, /const seatsUsed = limits \? limits\.seats\.used : organization\?\.members\?\.length \?\? 0;/);
  assert.match(page, /Someone with both a website and a CRM account counts once; drivers and customers never count\./);
  assert.match(page, /Everyone and everything already there keeps working, but no one new \(and no new location, lead added by hand, project or channel\) can be added past the limit/);
  assert.match(page, /Plan limits start on \$\{planDate\(limits\.startsAt\)\}/);
  assert.match(page, /Not on your plan: \{limits\.lockedFeatures\.map\(\(f\) => f\.label\)\.join\(", "\)\}/);
});

test('deep check (2026-11-28): the lock clears straight after a plan change, and the Plans page says what is locked', () => {
  assert.ok(read('components/expand/SubscriptionPlans.tsx').includes('invalidateQueries({ queryKey: ["plan-access"] })'));
  const plans = read('data/subscriptionTiers.ts');
  assert.ok(plans.includes('label: "Calling and SMS campaigns (texting customers is on every plan)"'));
  assert.ok(plans.includes('label: "Creating new loads (Transportation; loads already made keep working on every plan)"'));
  assert.equal(plans.split('suprah_go: "For loads already made"').length - 1, 2);
  assert.ok(!plans.includes('Inbound/outbound calling & SMS'));
  assert.ok(!plans.includes('Transportation & Driver Tracker (Beacon GPS)'));
});

test('super admins set or clear the day limits start, after confirming', () => {
  const card = read('components/admin/PlanLimitsStartCard.tsx');
  assert.match(card, /await apiClient\.put\("\/api\/admin\/plan-limits", \{ day: next \}\)/);
  assert.match(card, /\(\) => save\(day\),/);
  assert.match(card, /\(\) => save\(null\),/);
  assert.match(card, /Set each dealership&apos;s plan in Admin, Organizations first\.|Set each dealership's plan in Admin, Organizations first\./);
  assert.match(read('app/(admin)/admin/suprahpay/page.tsx'), /<PlanLimitsStartCard \/>/);
});

test('the staff layout wraps every page in the plan guard (shared file: needs sir RJ OK before release)', () => {
  const layout = read('app/(dashboard)/layout.tsx');
  assert.match(layout, /<PlanGuard>\{children\}<\/PlanGuard>/);
  assert.match(layout, /import \{ PlanGuard \} from "@\/components\/billing\/PlanLockedScreen";/);
});

// Phase 2b (2026-11-28): counted caps and car listings.
test('a car ready for sale waits when the plan shows customers only some cars; nothing waits otherwise', () => {
  const capped = { limit: 50, ready: 62, shownIds: ['a', 'b'] };
  assert.equal(waitingForPlan({ id: 'a', status: 'Ready for Sale' }, capped), false);
  assert.equal(waitingForPlan({ id: 'z', status: 'Ready for Sale' }, capped), true);
  // Cars customers never see anyway (in recon, sold) aren't marked, and nothing is when no cars wait.
  assert.equal(waitingForPlan({ id: 'z', status: 'In Recon' }, capped), false);
  assert.equal(waitingForPlan({ id: 'z', status: 'Sold' }, capped), false);
  assert.equal(waitingForPlan({ id: 'z', status: 'Ready for Sale' }, null), false);
  const base = { active: true, startsAt: null, seats: { used: 3, limit: 5 }, locations: { used: 1, limit: 1 }, lockedFeatures: [] };
  assert.equal(overPlan(base), false);
  assert.equal(overPlan({ ...base, leads: { used: 300, limit: 250 } }), true);
  assert.equal(overPlan({ ...base, channels: { used: 2, limit: 1 } }), true);
  assert.equal(overPlan({ ...base, projects: { used: 9, limit: null } }), false);
  // An older server without the new counts.
  assert.equal(overPlan({ ...base, leads: undefined }), false);
});

test('Inventory (staff only) says how many cars customers see and tags each waiting car', () => {
  const page = read('app/(dashboard)/inventory/page.tsx');
  assert.ok(page.includes('const planListings = usePlanListings(!isCustomer);'));
  assert.ok(page.includes('const cappedListings = isCustomer ? null : planListings.data ?? null;'));
  assert.ok(page.includes('{cappedListings && inventoryView === "active" ? <PlanListingNotice capped={cappedListings} /> : null}'));
  // The tag shows on phones, in the list and on computers' grid cards.
  assert.ok(page.includes('{waiting ? <PlanWaitingTag /> : null}'));
  assert.ok(page.includes('{waitingIds.has(vehicle.id) ? <PlanWaitingTag className={shippingState ? "mt-1.5" : undefined} /> : null}'));
  assert.ok(page.includes('inventoryView === "active"\n          ? visibleVehicles.filter((vehicle) => waitingForPlan(vehicle, cappedListings))'));

  const notice = read('components/inventory/PlanListingNotice.tsx');
  assert.ok(notice.includes('apiClient.get("/api/payments/plan/listings")'));
  assert.ok(notice.includes('retry: false,'));
  assert.ok(notice.includes('Customers see {capped.limit} of your {cars(capped.ready)} ready for sale'));
  assert.ok(notice.includes('Your plan shows {cars(capped.limit)} in Shop: {capped.limit === 1 ? "the one" : `the ${capped.limit}`} listed longest.'));
  assert.ok(notice.includes('Waiting: not shown to customers yet (plan limit)'));
  assert.doesNotMatch(notice, /text-\[(?:[0-9]|10)px\]|\btruncate\b|line-clamp/);
});

test('the Subscription page shows active leads, cars shown in Shop, projects and channels', () => {
  const page = read('components/expand/SubscriptionPlans.tsx');
  assert.ok(page.includes('Leads still being worked. Customers&apos; inquiries always come in; only adding a lead by hand stops at the limit.'));
  assert.ok(page.includes('{limits.listings.shown} of {limits.listings.ready} ready for sale'));
  assert.ok(page.includes('Every car shows for now. Once plan limits start, your plan shows up to'));
  assert.ok(page.includes('Project groups in Project Management.'));
  assert.ok(page.includes('Group chats your staff made. Direct messages aren&apos;t limited.'));
  assert.ok(page.includes('{overPlan(limits) && ('));
  const plans = read('data/subscriptionTiers.ts');
  assert.ok(plans.includes(`suprah_go: "250 active leads (customers' inquiries always come in)",`));
  assert.ok(plans.includes('suprah_go: "50 cars shown in Shop (the rest wait)",'));
});

// Plan gaps (2026-11-29): the Plans page matches the decisions.
test('the Plans page shows customer features on every plan, and Premium Ultra only claims what it adds', () => {
  const plans = read('data/subscriptionTiers.ts');
  const block = (from, to) => {
    const at = plans.indexOf(from);
    assert.ok(at >= 0, from);
    return plans.slice(at, to ? plans.indexOf(to, at) : at + 420);
  };
  for (const id of ['saved-compare', 'booking', 'trade-in', 'drivers-club']) {
    const row = block(`id: "${id}",`);
    const values = row.slice(row.indexOf('values: {'), row.indexOf('},'));
    for (const tier of ['suprah_go', 'suprah_premium', 'suprah_premium_pro', 'suprah_premium_ultra', 'suprah_origin']) {
      assert.ok(values.includes(`${tier}: true,`), `${id} ${tier}`);
    }
    assert.ok(!values.includes('false'), id);
  }
  const ultra = block('id: "suprah_premium_ultra",', 'id: "suprah_origin",');
  assert.ok(ultra.includes('tagline: "Unlimited seats and locations, unlimited Autrix AI and a dedicated account manager.",'));
  assert.ok(ultra.includes('highlights: [\n            "Everything in Premium Pro",\n            "Unlimited seats & locations",\n            "Autrix AI Unlimited — first access to new skills",\n            "Multi-location roll-up reporting",\n            "Dedicated account manager & phone support",\n        ],'));
  assert.ok(!/driver payouts|Drivers Club|Trade-In|storefront/i.test(ultra));
  // Driver payouts still come with Premium Pro; below it, for loads already made.
  const payouts = block('id: "suprahpay",');
  assert.ok(payouts.includes('suprah_go: "For loads already made",'));
  assert.ok(payouts.includes('suprah_premium_pro: true,'));
});

test("the top-bar messenger says what went wrong (a plan's channel limit included) instead of nothing", () => {
  const messenger = read('components/supraspace/MessengerDropdown.tsx');
  assert.ok(!/catch\s*\{\s*\}/.test(messenger), 'no silent catch is left');
  for (const action of ['load your team', 'start this chat', 'create this group']) {
    assert.ok(messenger.includes(`toast.error(userErrorMessage(error, '${action}'));`), action);
  }
  assert.ok(messenger.includes("import { toast } from '@/lib/readable-toast';"));
});

test("Leads' AI tools say plainly when the plan doesn't include Autrix AI", () => {
  // The AI reply draft keeps the server's plan message and doesn't offer to try again.
  const draft = read('lib/api/aiAgentDraft.ts');
  const setOf = (name) => draft.slice(draft.indexOf(`const ${name} = new Set([`), draft.indexOf(']);', draft.indexOf(`const ${name} = new Set([`)));
  assert.ok(setOf('KEEP_SERVER_MESSAGE').includes('"PLAN_LOCKED",'));
  assert.ok(setOf('NOT_RETRYABLE').includes('"PLAN_LOCKED",'));
  assert.ok(draft.includes('message: declined ? "" : keep ? serverMessage : AI_DRAFT_FAILED_MESSAGE,'));
  const details = read('components/leads/LeadDetailsPanel.tsx');
  assert.ok(details.includes('const message = userErrorMessage(error, "make a new AI summary");'));
  assert.ok(details.includes('if (message) toast.error(message);'));
  assert.ok(details.includes('import { toast } from "@/lib/readable-toast";'));
  const leads = read('components/LeadsTab.tsx');
  assert.ok(leads.includes('const message = userErrorMessage(error, currentlyPaused ? "turn the AI back on for this lead" : "pause the AI for this lead");'));
  assert.ok(leads.includes('toast.error(message, readableOptions("error", message));'));
});

test('fixes of 2026-11-29: Phone settings shows "Not on your plan", AI agent settings stays open, switches are easy to tap', () => {
  const noCalling = { active: true, startsAt: null, tier: 'suprah_go', locked: ['calling', 'autrix_ai'] };
  assert.equal(lockedFeatureForPath('/crm/settings/phone-system', noCalling), 'calling');
  assert.equal(isLockablePage('/crm/settings/phone-system'), true);
  // The AI agent page holds Automation, which every plan keeps; other settings pages stay open too.
  for (const page of ['/crm/settings/ai-agent', '/crm/settings/integrations', '/crm/settings/locations', '/crm/settings/phone-systemx']) {
    assert.equal(lockedFeatureForPath(page, noCalling), null, page);
  }
  assert.equal(lockedFeatureForPath('/crm/settings/phone-system', { ...noCalling, locked: ['autrix_ai'] }), null);
  const tap = 'className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center"';
  for (const file of ['components/admin/PlanBuyingCard.tsx', 'app/(admin)/admin/suprahpay/page.tsx']) {
    const source = read(file);
    assert.ok(source.includes(`<label ${tap}>`), file);
    assert.equal(source.split('<Switch').length - 1, source.split(`<label ${tap}>`).length - 1, `every switch in ${file} has the tap area`);
  }
});

test('Plans page lines say what the plans really do (2026-11-30)', () => {
  const plans = read('data/subscriptionTiers.ts');
  for (const line of [
    `"250 active leads (customers' inquiries always come in)",`,
    '"50 cars shown in Shop (the rest wait)",',
    '"Unlimited projects (Project Management)",',
    'suprah_premium: "Unlimited channels",',
  ]) assert.ok(plans.includes(line), line);
  for (const old of ['up to 250 active leads', 'up to 50 listings', 'Project Management suite unlocked', 'Unlimited channels + calling']) {
    assert.ok(!plans.includes(old), old);
  }
  // Origin's description stays as it is (the user's choice).
  assert.ok(plans.includes("Internal tier for the Suprah platform's creator, ActionAutoUtah."));
});

test('the Not on your plan panel inside a page says the same as the full screen', () => {
  const screen = read('components/billing/PlanLockedScreen.tsx');
  assert.ok(screen.includes('export function PlanLockedPanel({ feature, note }'));
  assert.equal(screen.split('Your dealership owner or an admin can change the plan on the Subscription page.').length - 1, 2);
  assert.equal(screen.split('<Link href="/subscription">See plans</Link>').length - 1, 2);
  assert.doesNotMatch(screen, /text-\[(?:[0-9]|10)px\]|\btruncate\b|upgrade/);
});

test('AI agent settings on a plan without Autrix AI: the AI tabs say so, Automation stays open (for sir RJ review)', () => {
  const ai = read('app/(dashboard)/crm/settings/ai-agent/page.tsx');
  assert.ok(ai.includes('const aiLocked = Boolean(planAccess.data?.active && planAccess.data.locked?.includes("autrix_ai"))'));
  assert.ok(ai.includes('{aiLocked && tab !== "automation" && ('));
  assert.ok(ai.includes('note={allowed ? "Automation is on every plan: open the Automation tab." : undefined}'));
  // Every AI tab sits inside a !aiLocked block; Automation never does.
  assert.equal(ai.split('{!aiLocked && (').length - 1, 3);
  const automation = ai.indexOf('<TabsContent value="automation">');
  const before = ai.slice(0, automation);
  assert.equal(before.split('{!aiLocked && (').length - 1, before.split('</>\n                )}').length - 1 + before.split('</>\n              )}').length - 1, 'every block before Automation is closed before it');
  for (const value of ['training', 'knowledge', 'lab', 'overview', 'modes', 'drafts', 'usage', 'history']) {
    assert.ok(ai.includes(`<TabsContent value="${value}"`), value);
  }
  assert.ok(ai.includes('{allowed && settingsReady && !settings.agentName && !aiLocked && ('));
  assert.ok(ai.includes('{allowed && !aiLocked && <ShadowDraftDrawer'));
  // The page itself isn't on the lock list: Automation is on every plan.
  assert.ok(!read('lib/plan-features.ts').includes('prefix: "/crm/settings/ai-agent"'));
});

test('AI agent settings fits any screen: header wraps, nothing under 11px, the tab bar wraps (for sir RJ review)', () => {
  const ai = read('app/(dashboard)/crm/settings/ai-agent/page.tsx');
  assert.doesNotMatch(ai, /\btruncate\b|text-\[(8|9|10)px\]|overflow-x-(auto|scroll)|min-w-\[\d{3,}px\]|style=\{\{/);
  assert.ok(ai.includes('<TabsList className="h-auto w-full flex-wrap justify-start gap-1">'));
  assert.ok(ai.includes('className="h-auto min-h-11 flex-none px-3 text-xs"'));
});
