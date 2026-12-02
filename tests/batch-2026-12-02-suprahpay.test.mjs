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

// Suprah's theme colours are oklch(); Stripe needs plain colour codes.
function oklchHex(value, over) {
  const m = /oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+)%)?\s*\)/.exec(value);
  assert.ok(m, `not an oklch colour: ${value}`);
  const [L, C, H] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const h = (H * Math.PI) / 180, a = C * Math.cos(h), b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  let rgb = [4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s]
    .map((x) => Math.round(Math.min(1, Math.max(0, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)) * 255));
  if (m[4] && over) {
    const alpha = Number(m[4]) / 100;
    const base = over.match(/[0-9a-f]{2}/gi).map((x) => parseInt(x, 16));
    rgb = rgb.map((c, i) => Math.round(c * alpha + base[i] * (1 - alpha)));
  }
  return '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
}

test("My payments card form uses Suprah's light or dark colours and follows a theme switch", () => {
  const page = read('app/(dashboard)/billing/my-payments/page.tsx');
  assert.ok(page.includes('const { theme } = useTheme();'));
  assert.ok(page.includes('const appearance = React.useMemo(() => stripeFormAppearance(theme), [theme]);'));
  assert.ok(page.includes('options={{ clientSecret, appearance }}'));
  assert.ok(!page.includes('theme: "stripe" as const'), 'no fixed light look');

  const { STRIPE_FORM_COLORS, stripeFormAppearance } = load(path.join(SRC, 'lib/stripe-appearance'));
  const dark = stripeFormAppearance('dark');
  assert.equal(dark.theme, 'night');
  assert.equal(stripeFormAppearance('light').theme, 'stripe');
  assert.equal(dark.variables.colorBackground, STRIPE_FORM_COLORS.dark.background);
  assert.equal(dark.rules['.Label'].color, STRIPE_FORM_COLORS.dark.text);
  assert.equal(dark.variables.fontSizeBase, '14px');

  // The colours still match Suprah's theme colours in globals.css.
  const css = read('app/globals.css');
  const block = (selector) => css.slice(css.indexOf(`${selector} {`), css.indexOf('}', css.indexOf(`${selector} {`)));
  const token = (selector, name) => new RegExp(`--${name}:\s*([^;]+);`).exec(block(selector))[1];
  for (const [mode, selector] of [['light', ':root'], ['dark', '.dark']]) {
    const colours = STRIPE_FORM_COLORS[mode];
    assert.equal(oklchHex(token(selector, 'popover')), colours.background, `${mode} background`);
    assert.equal(oklchHex(token(selector, 'popover-foreground')), colours.text, `${mode} text`);
    assert.equal(oklchHex(token(selector, 'muted-foreground')), colours.textSecondary, `${mode} secondary text`);
    assert.equal(oklchHex(token(selector, 'input'), colours.background), colours.border, `${mode} input border`);
  }
});

test("Revenue Trend's months end at the server's newest month (Utah), not today's month in UTC", () => {
  const { revenueTrend } = load(path.join(SRC, 'lib/payment-refunds'));
  // 10 PM on November 30 in Utah is already December 1 in UTC; the server still says November.
  const utahEvening = new Date('2026-12-01T05:00:00Z');
  const server = [6, 7, 8, 9, 10, 11].map((month) => ({ year: 2026, month, revenue: month === 11 ? 80 : 0 }));
  const trend = revenueTrend(server, utahEvening);
  assert.deepEqual(trend.map((m) => m.label), ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov']);
  assert.deepEqual(trend.map((m) => m.value), [0, 0, 0, 0, 0, 80]);
  // Across a new year, and an older server that sends nothing.
  const newYear = revenueTrend([{ year: 2026, month: 12, revenue: 5 }, { year: 2027, month: 1, revenue: 7 }], new Date('2027-01-10T00:00:00Z'));
  assert.deepEqual(newYear.map((m) => m.label), ['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan']);
  assert.deepEqual(newYear.map((m) => m.value), [0, 0, 0, 0, 5, 7]);
  assert.deepEqual(revenueTrend(undefined, utahEvening).map((m) => m.label), ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
});

test('open SuprahPay screens reload by themselves when the server says a payment changed', () => {
  const hook = read('hooks/useSuprahPayLiveRefresh.ts');
  // The same signal the server sends; it carries nothing, so the screen reloads its own data.
  assert.ok(hook.includes('export const SUPRAHPAY_CHANGED = "suprahpay:changed";'));
  assert.ok(hook.includes('socket.on(SUPRAHPAY_CHANGED, onChange);'));
  assert.ok(hook.includes('socket?.off(SUPRAHPAY_CHANGED, onChange);'), 'stops listening when the screen closes');
  assert.ok(hook.includes('window.clearTimeout(timer);') && hook.includes('const RELOAD_AFTER_MS = 1000;'), 'several changes reload once');
  assert.ok(hook.includes('void latest.current.refreshQueries();'), 'settings, payouts and bills refresh too');
  for (const [screen, reload] of [
    ['app/(dashboard)/billing/payments/page.tsx', 'fetchData'],
    ['app/(dashboard)/billing/page.tsx', 'load'],
    ['app/(dashboard)/billing/awaiting-payment/page.tsx', 'fetchData'],
  ]) {
    const text = read(screen);
    assert.ok(text.includes(`useSuprahPayLiveRefresh(${reload});`), screen);
    assert.ok(text.includes('import { useSuprahPayLiveRefresh } from "@/hooks/useSuprahPayLiveRefresh";'), screen);
  }
});
