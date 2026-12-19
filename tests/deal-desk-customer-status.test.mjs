import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

function loadLib(name) {
  const filename = fileURLToPath(new URL(`../src/lib/${name}.ts`, import.meta.url));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}

const status = loadLib('deal-desk/customerStatus');

const {
  customerTimeline,
  customerNeeds,
  showNeedsChecklist,
  customerGreeting,
  customerVehicleLine,
  customerNextStep,
  financeManagerLine,
  customerCall,
  expiredStatusMessage,
  customerStatusTextPreview,
  confirmTextPreview,
  customerStatusLinkPath,
  customerStatusTextPath,
  publicDealStatusPath,
  parseCustomerStatusLink,
  parseCustomerStatusText,
  customerStatusErrorMessage,
  createCustomerStatusLink,
  revokeCustomerStatusLink,
  sendCustomerStatusText,
  loadPublicDealStatus,
  readPublicDealStatus,
  lastSentLabel,
  readStoredCustomerStatus,
} = status;

const TZ = 'UTC';

const sample = {
  dealership: { name: 'Action Auto', phone: '8015550199' },
  customerFirstName: 'Maya',
  vehicle: { year: 2024, make: 'Toyota', model: 'Camry' },
  stage: 'reviewing',
  timeline: [
    { key: 'received', label: 'Received', at: '2026-06-01T15:00:00.000Z' },
    { key: 'reviewing', label: 'Reviewing', at: '2026-06-02T18:04:00.000Z' },
    { key: 'approved', label: 'Approved', at: null },
    { key: 'ready_to_sign', label: 'Ready to sign', at: null },
    { key: 'complete', label: 'Complete', at: null },
  ],
  needs: [
    { key: 'proof_of_income', label: 'Proof of income' },
    { key: 'insurance', label: 'Proof of insurance' },
  ],
  nextStep: 'Text us a photo of your latest pay stub.',
  financeManagerFirstName: 'Jordan',
};

function envelope(data, statusCode = 200, message = 'OK') {
  return { success: statusCode < 400, statusCode, data, message };
}

function states(stage, stages) {
  return customerTimeline(stage, stages, TZ).steps.map((step) => [step.key, step.state, step.label]);
}

test('the current stage is highlighted and the ones around it are done or upcoming', () => {
  assert.deepEqual(states('reviewing', sample.timeline), [
    ['received', 'done', 'Received'],
    ['reviewing', 'current', 'Reviewing'],
    ['approved', 'upcoming', 'Approved'],
    ['ready_to_sign', 'upcoming', 'Ready to sign'],
    ['complete', 'upcoming', 'Complete'],
  ]);
  const reviewing = customerTimeline('reviewing', sample.timeline, TZ).steps[1];
  assert.equal(reviewing.when, 'Jun 2, 6:04 PM');
  assert.equal(customerTimeline('approved', null, TZ).steps.find((step) => step.key === 'approved').state, 'current');
  assert.equal(customerTimeline('needs_info', [{ key: 'received', label: 'Received', at: null }], TZ).steps.some((step) => step.key === 'needs_info' && step.state === 'current'), true);
});

test('internal stage names are not drawn on the customer timeline', () => {
  const timeline = customerTimeline('picked_up', [
    { key: 'picked_up', label: 'Picked up', at: '2026-06-01T00:00:00.000Z' },
    { key: 'ssn', label: 'SSN 123-45-6789', at: null },
    { key: 'received', label: 'Received', at: '2026-06-01T00:00:00.000Z' },
  ], TZ);
  assert.equal(timeline.stage, '');
  assert.deepEqual(timeline.steps.map((step) => step.key), ['received']);
  assert.equal(timeline.steps.some((step) => step.state === 'current'), false);
  assert.equal(JSON.stringify(timeline).includes('123-45-6789'), false);
  assert.equal(JSON.stringify(timeline).includes('picked_up'), false);
});

test('on hold does not pretend another stage is current', () => {
  const timeline = customerTimeline('on_hold', [
    { key: 'received', label: 'Received', at: '2026-06-01T00:00:00.000Z' },
    { key: 'reviewing', label: 'Reviewing', at: null },
  ], TZ);
  assert.equal(timeline.onHold, true);
  assert.equal(timeline.stage, 'on_hold');
  assert.deepEqual(timeline.steps.map((step) => step.state), ['done', 'upcoming']);
});

test('the needs checklist renders labels and hides itself when empty', () => {
  assert.equal(showNeedsChecklist([]), false);
  assert.equal(showNeedsChecklist(null), false);
  assert.equal(showNeedsChecklist(sample.needs), true);
  assert.deepEqual(customerNeeds(sample.needs), [
    { key: 'proof_of_income', label: 'Proof of income' },
    { key: 'insurance', label: 'Proof of insurance' },
  ]);
  assert.deepEqual(customerNeeds([{ key: 'drivers_license' }]), [{ key: 'drivers_license', label: "Driver's license" }]);
  assert.deepEqual(customerNeeds(['A bank statement']), [{ key: 'need-0', label: 'A bank statement' }]);
  const hidden = customerNeeds([
    { key: 'ssn', label: 'Social security number' },
    { key: 'mystery_code' },
    { key: 'proof_of_income', label: 'Proof of income' },
    { key: 'proof_of_income', label: 'Proof of income again' },
    { key: 'note', label: 'SSN 123-45-6789' },
  ]);
  assert.deepEqual(hidden, [{ key: 'proof_of_income', label: 'Proof of income' }]);
});

test('greeting, vehicle, next step, and finance manager stay customer-facing', () => {
  assert.equal(customerGreeting('Maya'), 'Hi Maya');
  assert.equal(customerGreeting('Maya Lovelace'), 'Hi Maya');
  assert.equal(customerGreeting(''), 'Hi there');
  assert.equal(customerGreeting('user42'), 'Hi there');
  assert.equal(customerVehicleLine(sample.vehicle), '2024 Toyota Camry');
  assert.equal(customerVehicleLine({ year: 2024, make: 'Toyota', model: '1HGCM82633A004352' }), '2024 Toyota');
  assert.equal(customerVehicleLine({ vin: '1HGCM82633A004352', stockNumber: 'A12' }), '');
  assert.equal(customerNextStep(sample.nextStep), sample.nextStep);
  assert.equal(customerNextStep('SSN 123-45-6789 is on file'), '');
  assert.equal(financeManagerLine('Jordan'), 'Your finance manager: Jordan');
  assert.equal(financeManagerLine('Jordan Smith'), 'Your finance manager: Jordan');
  assert.equal(financeManagerLine('fm_91'), '');
});

test('a phone becomes a tap-to-call link, and a bad one does not', () => {
  assert.deepEqual(customerCall('(801) 555-0199'), { display: '(801) 555-0199', href: 'tel:+18015550199' });
  assert.deepEqual(customerCall('18015550199'), { display: '(801) 555-0199', href: 'tel:+18015550199' });
  assert.equal(customerCall('555'), null);
  assert.equal(customerCall('javascript:alert(1)'), null);
  assert.equal(expiredStatusMessage('8015550199'), 'This link has expired. Call us at (801) 555-0199.');
  assert.equal(expiredStatusMessage(null), 'This link has expired. Call us and we’ll send you a new link.');
});

test('a 404 is an expired page and does not reveal the payload', () => {
  const expired = readPublicDealStatus(404, envelope({
    customerFirstName: 'Maya',
    vehicle: { year: 2024, make: 'Toyota', model: 'Camry', vin: '1HGCM82633A004352' },
    stage: 'declined',
    dealership: { name: 'Action Auto', phone: '8015550199' },
  }, 404, 'Deal 99 for SSN 123-45-6789 expired'));
  assert.equal(expired.kind, 'expired');
  assert.equal(expired.message, 'This link has expired. Call us at (801) 555-0199.');
  assert.equal(expired.call.href, 'tel:+18015550199');
  const dumped = JSON.stringify(expired);
  assert.equal(dumped.includes('Maya'), false);
  assert.equal(dumped.includes('Camry'), false);
  assert.equal(dumped.includes('123-45-6789'), false);
  assert.equal(dumped.includes('1HGCM82633A004352'), false);
  assert.equal(dumped.includes('declined'), false);
  assert.equal(dumped.includes('Action Auto'), false);
  const bare = readPublicDealStatus(404, { success: false, statusCode: 404, data: null, message: 'not found' });
  assert.equal(bare.message, 'This link has expired. Call us and we’ll send you a new link.');
  assert.equal(bare.call, null);
  const wrappedOk = readPublicDealStatus(200, { success: false, statusCode: 404, data: { customerFirstName: 'Maya' }, message: 'expired' });
  assert.equal(wrappedOk.kind, 'expired');
  assert.equal(JSON.stringify(wrappedOk).includes('Maya'), false);
});

test('a public payload renders only the customer fields', () => {
  const ready = readPublicDealStatus(200, envelope({
    ...sample,
    stages: [{ key: 'picked_up', label: 'Picked up', at: null }],
    fmFirstName: 'Not Jordan',
    ssn: '123-45-6789',
    creditScore: 640,
    income: 4200,
    lender: 'Secret Lender',
    vin: '1HGCM82633A004352',
  }));
  assert.equal(ready.kind, 'ready');
  assert.equal(ready.view.greeting, 'Hi Maya');
  assert.equal(ready.view.vehicleLine, '2024 Toyota Camry');
  assert.equal(ready.view.dealershipName, 'Action Auto');
  assert.equal(ready.view.dealershipPhone.display, '(801) 555-0199');
  assert.equal(ready.view.showNeeds, true);
  assert.equal(ready.view.nextStep, sample.nextStep);
  assert.equal(ready.view.financeManager, 'Your finance manager: Jordan');
  assert.equal(ready.view.steps.find((step) => step.key === 'reviewing').state, 'current');
  const dumped = JSON.stringify(ready.view);
  assert.equal(dumped.includes('123-45-6789'), false);
  assert.equal(dumped.includes('Secret Lender'), false);
  assert.equal(dumped.includes('640'), false);
  assert.equal(dumped.includes('4200'), false);
  assert.equal(dumped.includes('1HGCM82633A004352'), false);
  assert.equal(ready.view.steps.some((step) => step.key === 'picked_up'), false);
  assert.equal(readPublicDealStatus(200, envelope({ customerFirstName: 'Maya' })).kind, 'unavailable');
  assert.equal(readPublicDealStatus(200, { success: false, statusCode: 400, data: sample, message: 'nope' }).kind, 'unavailable');
  assert.equal(readPublicDealStatus(500, { message: 'deal 99 stack' }).kind, 'unavailable');
  assert.equal(readPublicDealStatus(500, { message: 'deal 99 stack' }).message.includes('deal 99'), false);
});

test('the text preview names the customer and the link, and a server preview wins', () => {
  const preview = customerStatusTextPreview({
    firstName: 'Maya Lovelace',
    vehicle: sample.vehicle,
    url: 'https://app.example.com/status/tok',
    dealershipName: 'Action Auto',
  });
  assert.equal(preview, 'Hi Maya, here’s where your 2024 Toyota Camry stands at Action Auto. https://app.example.com/status/tok');
  assert.equal(preview.includes('123-45'), false);
  assert.equal(customerStatusTextPreview({ url: 'javascript:alert(1)' }).includes('javascript'), false);
  assert.equal(
    confirmTextPreview('Hi Maya — your update is ready: https://app.example.com/status/tok', { firstName: 'Ignored' }),
    'Hi Maya — your update is ready: https://app.example.com/status/tok',
  );
  assert.match(confirmTextPreview('SSN 123-45-6789', { firstName: 'Maya', url: 'https://app.example.com/status/tok' }), /^Hi Maya/);
});

test('link, text, and public paths match the contract', () => {
  assert.equal(customerStatusLinkPath('deal 1'), '/api/crm/deal-desk/deals/deal%201/customer-status-link');
  assert.equal(customerStatusTextPath('a/b'), '/api/crm/deal-desk/deals/a%2Fb/customer-status-text');
  assert.equal(publicDealStatusPath('tok/en'), '/api/public/deal-status/tok%2Fen');
});

test('link and text responses parse, and a 400 message is kept plain', () => {
  assert.deepEqual(parseCustomerStatusLink(envelope({ url: 'https://app.example.com/status/tok', expiresAt: '2026-07-01T00:00:00.000Z', preview: 'Hi Maya' })), {
    url: 'https://app.example.com/status/tok',
    expiresAt: '2026-07-01T00:00:00.000Z',
    lastSentAt: null,
    preview: 'Hi Maya',
  });
  assert.equal(parseCustomerStatusLink({ url: 'javascript:alert(1)', expiresAt: '2026-07-01T00:00:00.000Z' }), null);
  assert.deepEqual(parseCustomerStatusText(envelope({ sent: true, url: 'https://app.example.com/status/tok', sentAt: '2026-06-02T18:04:00.000Z' })), {
    sent: true,
    url: 'https://app.example.com/status/tok',
    expiresAt: null,
    lastSentAt: '2026-06-02T18:04:00.000Z',
  });
  assert.equal(parseCustomerStatusText({ sent: false, url: 'https://app.example.com/status/tok' }), null);
  assert.deepEqual(customerStatusErrorMessage(400, { success: false, statusCode: 400, data: null, message: 'This customer opted out of texts.' }), {
    hidden: false,
    message: 'This customer opted out of texts.',
  });
  assert.deepEqual(customerStatusErrorMessage(400, {}), {
    hidden: false,
    message: 'This customer can’t be texted right now.',
  });
  assert.deepEqual(customerStatusErrorMessage(404, { message: 'flag off' }), { hidden: true });
  assert.equal(lastSentLabel('2026-06-02T18:04:00.000Z', TZ), 'Last texted Jun 2, 6:04 PM');
  assert.equal(readStoredCustomerStatus({ url: 'https://app.example.com/status/tok', expiresAt: '2026-07-01T00:00:00.000Z', lastSentAt: '2026-06-02T18:04:00.000Z' }).lastSentAt, '2026-06-02T18:04:00.000Z');
});

test('staff helpers post, delete, and surface a 400 or a 404', async () => {
  const calls = [];
  const ok = async (path, init) => {
    calls.push({ path, init });
    if (path.endsWith('/customer-status-text')) return { sent: true, url: 'https://app.example.com/status/tok' };
    if (init?.method === 'DELETE') return { revoked: true };
    return { url: 'https://app.example.com/status/tok', expiresAt: '2026-07-01T00:00:00.000Z' };
  };
  const created = await createCustomerStatusLink('deal 1', ok);
  assert.equal(created.ok, true);
  assert.equal(created.data.url, 'https://app.example.com/status/tok');
  assert.deepEqual(calls[0], {
    path: '/api/crm/deal-desk/deals/deal%201/customer-status-link',
    init: { method: 'POST', body: {}, prefix: '' },
  });
  const revoked = await revokeCustomerStatusLink('deal 1', ok);
  assert.equal(revoked.ok, true);
  assert.equal(calls[1].init.method, 'DELETE');
  assert.equal('body' in calls[1].init, false);
  const sent = await sendCustomerStatusText('deal 1', ok);
  assert.equal(sent.ok, true);
  assert.equal(sent.data.sent, true);
  assert.equal(calls[2].path, '/api/crm/deal-desk/deals/deal%201/customer-status-text');

  const optedOut = new Error('No phone number on this customer.');
  optedOut.status = 400;
  const missing = await sendCustomerStatusText('deal 1', async () => { throw optedOut; });
  assert.deepEqual(missing, { ok: false, hidden: false, message: 'No phone number on this customer.' });

  const missingFlag = new Error('Not found');
  missingFlag.status = 404;
  const hidden = await createCustomerStatusLink('deal 1', async () => { throw missingFlag; });
  assert.deepEqual(hidden, { ok: false, hidden: true });
});

test('the public fetch sends no credentials and treats a bad token as expired', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return {
      status: 200,
      json: async () => envelope(sample),
    };
  };
  const ready = await loadPublicDealStatus('tok en', fetchImpl);
  assert.equal(ready.kind, 'ready');
  assert.equal(ready.view.greeting, 'Hi Maya');
  assert.equal(calls[0].url, '/api/public/deal-status/tok%20en');
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(calls[0].init.cache, 'no-store');
  assert.deepEqual(calls[0].init.headers, { Accept: 'application/json' });
  assert.equal(JSON.stringify(calls[0].init).includes('Authorization'), false);

  const fetch404 = async () => ({ status: 404, json: async () => ({ message: 'Deal 14 SSN 123-45-6789' }) });
  const expired = await loadPublicDealStatus('gone', fetch404);
  assert.equal(expired.kind, 'expired');
  assert.equal(expired.message.startsWith('This link has expired.'), true);
  assert.equal(JSON.stringify(expired).includes('123-45-6789'), false);

  let called = false;
  const skipped = await loadPublicDealStatus('   ', async () => { called = true; return { status: 200, json: async () => ({}) }; });
  assert.equal(called, false);
  assert.equal(skipped.kind, 'expired');
});

test('the page, the desk panel, and auth all wire to this contract', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
  const api = read('src/lib/deal-desk/customerStatus.ts');
  const panel = read('src/components/deal-desk/CustomerStatusPanel.tsx');
  const page = read('src/app/status/[token]/page.tsx');
  const layout = read('src/app/status/layout.tsx');
  const workspace = read('src/components/deal-desk/DealWorkspace.tsx');
  const auth = read('src/providers/AuthProvider.tsx');
  const proxy = read('src/proxy.ts');
  const logger = read('src/components/layout/PageViewLogger.tsx');

  assert.equal(fs.existsSync(path.join(root, 'src/app/(dashboard)/status')), false);
  assert.match(api, /\/api\/crm\/deal-desk\/deals\/\$\{encodeURIComponent/);
  assert.match(api, /customer-status-link/);
  assert.match(api, /customer-status-text/);
  assert.match(api, /\/api\/public\/deal-status\//);
  assert.doesNotMatch(api, /Authorization/);
  assert.match(api, /credentials:\s*'omit'/);

  assert.match(panel, /Text customer status/);
  assert.match(panel, /Copy link/);
  assert.match(panel, /Revoke link/);
  assert.match(panel, /confirmTextPreview|customerStatusTextPreview/);
  assert.match(panel, /sendCustomerStatusText/);
  assert.match(panel, /createCustomerStatusLink/);
  assert.match(panel, /revokeCustomerStatusLink/);
  assert.match(panel, /role="alert"/);
  assert.match(panel, /if \(hidden\) return null/);
  assert.match(panel, /Last texted|lastSentLabel/);

  assert.match(page, /loadPublicDealStatus/);
  assert.match(page, /What we still need from you/);
  assert.match(page, /Where it is now/);
  assert.doesNotMatch(page, /\/sign-in/);
  assert.doesNotMatch(page, /creditScore|ssn|income/);

  assert.match(layout, /index:\s*false/);
  assert.match(layout, /follow:\s*false/);
  assert.match(workspace, /<CustomerStatusPanel deal=\{deal\} \/>/);
  assert.match(auth, /path === "\/status" \|\| path\.startsWith\("\/status\/"\)/);
  assert.match(proxy, /'\/status'/);
  assert.match(logger, /pathname === "\/status" \|\| pathname\.startsWith\("\/status\/"\)/);
});
