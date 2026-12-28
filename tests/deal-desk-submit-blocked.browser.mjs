import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Mount DealForm, click Submit on an incomplete draft, and confirm the sticky
// missing list appears without saving or submitting. Override and a complete
// deal still go through.
const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../', import.meta.url));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE
  ? pathToFileURL(path.join(process.env.PLAYWRIGHT_MODULE, 'index.mjs')).href : 'playwright');
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'deal-desk-submit-blocked-'));
let browser;

const incompleteDeal = {
  id: 'deal-incomplete',
  dealNumber: 1042,
  source: 'crm',
  stage: 'draft',
  stageLabel: 'Draft',
  stageEnteredAt: '2026-12-22T00:00:00.000Z',
  customerName: '',
  vehicleLabel: '',
  salesperson: { id: 'rep-1', name: 'Sam' },
  reviewer: null,
  financeManager: null,
  offer: null,
  rotations: 0,
  escalated: false,
  bestLender: null,
  blockingFlags: 0,
  warningFlags: 0,
  docCount: 0,
  createdAt: '2026-12-22T00:00:00.000Z',
  updatedAt: '2026-12-22T00:00:00.000Z',
  worksheet: { salesRepName: 'Sam', dealDate: '2026-12-22' },
  customer: { firstName: '', lastName: '', phone: '', email: '' },
  coBuyer: {},
  vehicle: {},
  tradeIn: {},
  fourSquare: { purchaseType: 'finance' },
  creditApp: { consent: { granted: false } },
  documents: [],
  missing: [
    { code: 'customer_name', label: 'Customer name' },
    { code: 'customer_contact', label: 'Customer phone or email' },
  ],
};

const completeDeal = {
  ...incompleteDeal,
  id: 'deal-complete',
  dealNumber: 1043,
  customerName: 'Ada Lovelace',
  customer: { firstName: 'Ada', lastName: 'Lovelace', phone: '8015550100', email: '' },
  missing: [],
};

const bootstrap = {
  actor: { id: 'rep-1', name: 'Sam', role: 'sales' },
  roles: { isAdmin: false, isManager: false, isReviewer: false, isFm: false, isStaff: false },
  settings: {
    sla: {},
    acceptWindowSeconds: 30,
    requireDocsToSubmit: false,
    defaultTaxRate: 7.25,
    defaultDocFee: 399,
    aiEnabled: false,
    showLiveEstimate: false,
  },
  capabilities: { aiProvider: 'none', piiEncryption: false },
  myPresence: null,
  consentText: '',
  requiredDocuments: [],
  documentKinds: [],
};

try {
  await fs.writeFile(path.join(temp, 'loader.cjs'), `
    const ts = require(${JSON.stringify(require.resolve('typescript'))});
    module.exports = source => ts.transpileModule(source, { compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX,
    }}).outputText;
  `);
  await fs.writeFile(path.join(temp, 'next-navigation.js'), `
    export function useRouter() {
      return { push() {}, replace() {}, back() {}, prefetch() {} };
    }
    export function useSearchParams() {
      return new URLSearchParams(window.location.search);
    }
    export function usePathname() { return '/crm/deal-desk/new'; }
  `);
  await fs.writeFile(path.join(temp, 'next-link.js'), `
    import * as React from 'react';
    export default function Link({ href, children, ...props }) {
      return React.createElement('a', { href: typeof href === 'string' ? href : '#', ...props }, children);
    }
  `);
  await fs.writeFile(path.join(temp, 'entry.tsx'), `
    import * as React from 'react';
    import { createRoot } from 'react-dom/client';
    import { DealForm } from ${JSON.stringify(path.join(root, 'src/components/deal-desk/DealForm.tsx'))};
    import { Toaster } from ${JSON.stringify(path.join(root, 'src/components/deal-desk/ui.tsx'))};

    const incompleteDeal = ${JSON.stringify(incompleteDeal)};
    const completeDeal = ${JSON.stringify(completeDeal)};
    const bootstrap = ${JSON.stringify(bootstrap)};

    const calls = [];
    window.__dealDeskCalls = calls;
    window.__scrollCalls = [];
    const originalScroll = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function(opts) {
      window.__scrollCalls.push({ testid: this.getAttribute('data-testid'), opts: opts || null });
      return originalScroll.call(this, opts);
    };

    function dealFor(id) {
      return id === completeDeal.id ? completeDeal : incompleteDeal;
    }

    window.fetch = async (input, init = {}) => {
      const url = String(input);
      const method = String(init.method || 'GET').toUpperCase();
      calls.push({ url, method, body: init.body ? String(init.body) : '' });
      const json = (data, status = 200) => new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
      if (url.includes('/me')) return json(bootstrap);
      const dealMatch = url.match(/\\/deals\\/([^/?]+)/);
      if (dealMatch && method === 'GET' && !url.includes('/submit')) {
        const deal = dealFor(dealMatch[1]);
        return json({
          deal,
          messages: [],
          events: [],
          permissions: {
            edit: true,
            submit: true,
            submitOverride: window.__TEST_STAFF === true,
            pickup: false, returnToQueue: false, analyze: false, requestInfo: false,
            approve: false, approveOverride: false, acceptOffer: false, declineOffer: false,
            release: false, markSigned: false, markFunded: false, cancel: false, decline: false, markSold: false,
          },
        });
      }
      if (dealMatch && method === 'PATCH') {
        return json({ deal: dealFor(dealMatch[1]) });
      }
      if (url.includes('/submit') && method === 'POST') {
        const deal = dealFor(dealMatch?.[1] || incompleteDeal.id);
        return json({ deal: { ...deal, stage: 'submitted', stageLabel: 'Submitted' } });
      }
      if (url.includes('stock-check')) return json({ enabled: false, duplicateStock: [] });
      if (url.includes('/quote')) return json({ matches: [] });
      return json({});
    };

    function Harness() {
      const id = window.__TEST_DEAL_ID || incompleteDeal.id;
      return (
        <>
          <DealForm dealId={id} />
          <Toaster />
        </>
      );
    }

    createRoot(document.getElementById('root')).render(<Harness />);
  `);

  const webpack = require('next/dist/compiled/webpack/webpack').webpack;
  await new Promise((resolve, reject) => {
    webpack({
      mode: 'development',
      devtool: false,
      entry: path.join(temp, 'entry.tsx'),
      output: { path: temp, filename: 'bundle.js', publicPath: '' },
      resolve: {
        extensions: ['.tsx', '.ts', '.js'],
        alias: {
          '@': path.join(root, 'src'),
          'next/navigation': path.join(temp, 'next-navigation.js'),
          'next/link': path.join(temp, 'next-link.js'),
        },
        modules: [path.join(root, 'node_modules'), 'node_modules'],
      },
      plugins: [
        new webpack.DefinePlugin({
          'process.env': JSON.stringify({ NODE_ENV: 'development' }),
        }),
      ],
      module: { rules: [{ test: /\.tsx?$/, use: path.join(temp, 'loader.cjs') }] },
    }, (error, stats) => error || stats.hasErrors()
      ? reject(error ?? new Error(stats.toString({ all: false, errors: true }))) : resolve());
  });

  const globals = await fs.readFile(path.join(root, 'src/app/globals.css'), 'utf8');
  const themeRules = [...globals.matchAll(/(?:^|\n)(?::root|\.dark|@theme inline)\s*\{[^}]*\}/g)]
    .map(match => match[0]).join('\n');
  const css = await require('postcss')([require('@tailwindcss/postcss')({ base: root })]).process(`
    @import "tailwindcss" source(none);
    @custom-variant dark (&:is(.dark *));
    @source "${path.join(root, 'src/components/deal-desk').replaceAll('\\', '/')}";
    ${themeRules}
    body { background: var(--background); color: var(--foreground); }
  `, { from: path.join(root, 'deal-desk-submit-blocked-test.css') });

  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || '/usr/bin/google-chrome',
  });

  async function openDeal(page, { deal, staff = false } = {}) {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>');
    await page.addStyleTag({ content: css.css });
    await page.evaluate(({ id, staffFlag }) => {
      window.__TEST_DEAL_ID = id;
      window.__TEST_STAFF = staffFlag;
    }, { id: deal.id, staffFlag: staff });
    await page.addScriptTag({ path: path.join(temp, 'bundle.js') });
    await page.getByRole('heading', { name: `Deal #${deal.dealNumber}` }).waitFor({ timeout: 15000 });
    return errors;
  }

  async function goToReview(page) {
    await page.getByRole('button', { name: /Review/ }).click();
    await page.getByRole('button', { name: /Submit to Deal Desk|Missing \d+ items?/ }).waitFor();
  }

  function mutatingCalls(calls) {
    return calls.filter((call) => {
      if (call.method === 'GET') return false;
      if (call.url.includes('stock-check') || call.url.includes('/quote') || call.url.includes('/me')) return false;
      return call.method === 'PATCH' || call.method === 'POST' || call.method === 'PUT' || call.url.includes('/submit');
    });
  }

  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = await openDeal(page, { deal: incompleteDeal });
    await goToReview(page);
    const submit = page.getByRole('button', { name: /Submit to Deal Desk|Missing \d+ items?/ });
    assert.equal(await submit.isDisabled(), false, 'submit stays clickable while the gate is unmet');
    const before = await page.evaluate(() => window.__dealDeskCalls.slice());
    await submit.click();
    const blocked = page.getByTestId('submit-blocked-missing');
    await blocked.waitFor();
    const text = await blocked.innerText();
    assert.match(text, /Not submitted\. Missing:/);
    assert.match(text, /Customer name/);
    assert.match(text, /Customer phone or email/);
    await page.getByText('Not submitted', { exact: true }).waitFor();
    await page.locator('div').filter({ hasText: /^Missing: Customer name, Customer phone or email$/ }).waitFor();
    const box = await blocked.boundingBox();
    assert.ok(box, 'blocked list is on screen at 390px');
    assert.ok(box.x >= 0 && box.x + box.width <= 390 + 1, 'blocked list wraps inside a 390px phone');
    const after = await page.evaluate(() => window.__dealDeskCalls.slice());
    assert.deepEqual(mutatingCalls(after.slice(before.length)), [], 'blocked click does not save or submit');
    const scrolled = await page.evaluate(() => window.__scrollCalls.filter((call) => call.testid === 'submit-blocked-missing'));
    assert.ok(scrolled.some((call) => call.opts && call.opts.block === 'center'), 'blocked list scrolls into view');
    await page.getByTestId('submit-blocked-missing').getByRole('button', { name: 'Customer name' }).click();
    await page.locator('[data-deal-field="customer_name"] input').waitFor();
    await page.locator('[data-deal-field="customer_name"] input').fill('Ada');
    await page.getByLabel('Last name').fill('Lovelace');
    await page.locator('[data-deal-field="contact"] input').fill('8015550100');
    await page.getByRole('button', { name: /Review/ }).click();
    await page.getByTestId('submit-blocked-missing').waitFor({ state: 'hidden' });
    assert.deepEqual(errors, []);
    await page.close();
  }

  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = await openDeal(page, { deal: incompleteDeal, staff: true });
    await goToReview(page);
    await page.getByRole('button', { name: /Submit to Deal Desk|Missing \d+ items?/ }).click();
    await page.getByTestId('submit-blocked-missing').waitFor();
    await page.getByTestId('submit-override').getByPlaceholder('Why this deal can go to the desk incomplete').fill('Manager OK');
    const before = await page.evaluate(() => window.__dealDeskCalls.slice());
    await page.getByRole('button', { name: 'Submit anyway' }).click();
    await page.waitForFunction(() => window.__dealDeskCalls.some((call) => call.method === 'POST' && call.url.includes('/submit')));
    const submitCall = (await page.evaluate(() => window.__dealDeskCalls.slice())).find((call) => call.method === 'POST' && call.url.includes('/submit'));
    assert.ok(submitCall, 'override path still submits');
    assert.match(submitCall.body, /"override":true/);
    assert.match(submitCall.body, /Manager OK/);
    assert.ok(mutatingCalls(before).length >= 0);
    assert.deepEqual(errors, []);
    await page.close();
  }

  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = await openDeal(page, { deal: completeDeal });
    await goToReview(page);
    const submit = page.getByRole('button', { name: 'Submit to Deal Desk' });
    await submit.waitFor();
    await submit.click();
    await page.waitForFunction(() => window.__dealDeskCalls.some((call) => call.method === 'POST' && call.url.includes('/submit')));
    const submitCall = (await page.evaluate(() => window.__dealDeskCalls)).find((call) => call.method === 'POST' && call.url.includes('/submit'));
    assert.ok(submitCall, 'a complete deal submits');
    assert.equal(submitCall.body.includes('override'), false);
    assert.equal(await page.getByTestId('submit-blocked-missing').count(), 0);
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser?.close();
  await fs.rm(temp, { recursive: true, force: true });
}
