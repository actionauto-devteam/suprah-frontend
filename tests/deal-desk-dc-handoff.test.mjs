import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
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

const dc = loadLib('deal-desk/dcHandoff');

const {
  canSendToDealersCloud,
  financeManagerAccepted,
  isDealersCloudUrl,
  dcUrlProblem,
  dcStatusLabel,
  isDcEntryRequested,
  handoffFailureView,
  enteredHandoffErrors,
  enteredHandoffBody,
  failedHandoffError,
  failedHandoffBody,
  visibleEntrySheet,
  dealersCloudHref,
  dealersCloudDealNumber,
  dealIdFromLookup,
  sortHandoffsOldestFirst,
} = dc;

test('ready for F&I can be sent, and a dead deal cannot', () => {
  assert.equal(canSendToDealersCloud({ stage: 'ready_for_fi' }), true);
  assert.equal(canSendToDealersCloud({ stage: 'ready_for_fi', dead: { at: '2026-01-01', reason: 'gone' } }), false);
  assert.equal(canSendToDealersCloud({ stage: 'ready_for_fi', dead: null }), true);
  assert.equal(canSendToDealersCloud(null), false);
  assert.equal(canSendToDealersCloud({ stage: 'draft' }), false);
  assert.equal(canSendToDealersCloud({ stage: 'structured' }), false);
  assert.equal(canSendToDealersCloud({ stage: 'offered' }), false);
  assert.equal(canSendToDealersCloud({ stage: 'cancelled' }), false);
});

test('a finance manager acceptance allows the send before and after Ready for F&I', () => {
  assert.equal(financeManagerAccepted({ stage: 'structured', timestamps: { acceptedAt: '2026-06-01T00:00:00Z' } }), true);
  assert.equal(canSendToDealersCloud({ stage: 'structured', timestamps: { acceptedAt: '2026-06-01T00:00:00Z' } }), true);
  assert.equal(canSendToDealersCloud({ stage: 'offered', offerAttempts: [{ outcome: 'declined' }, { outcome: ' Accepted ' }] }), true);
  assert.equal(canSendToDealersCloud({ stage: 'offered', offerAttempts: [{ outcome: 'declined' }] }), false);
  for (const stage of ['working', 'in_fi', 'signed', 'funded']) {
    assert.equal(canSendToDealersCloud({ stage }), true, stage);
  }
  assert.equal(canSendToDealersCloud({ stage: 'funded', dead: true }), false);
  assert.equal(canSendToDealersCloud({ stage: 'cancelled', timestamps: { acceptedAt: '2026-06-01' } }), true);
  assert.equal(financeManagerAccepted({ timestamps: { acceptedAt: '   ' }, offerAttempts: [] }), false);
});

test('only https links on DealersCloud hosts are accepted', () => {
  const ok = [
    'https://dealerscloud.com/deals/1',
    'https://www.dealerscloud.com/deal/9',
    'https://app.dealerscloud.com/x',
    'https://a.b.autodealerscloud.com/path?id=1',
    '  https://DealersCloud.com/deals/4  ',
    'https://autodealerscloud.com',
  ];
  for (const url of ok) {
    assert.equal(isDealersCloudUrl(url), true, url);
    assert.equal(dcUrlProblem(url), null, url);
  }

  const bad = [
    '',
    '   ',
    'http://dealerscloud.com/deals/1',
    'https://dealerscloud.com.evil.com/deals/1',
    'https://notdealerscloud.com/deals/1',
    'https://evildealerscloud.com/',
    'https://autodealerscloud.com.attacker.com/x',
    'https://user:pass@dealerscloud.com/deals/1',
    'javascript:alert(1)',
    'https://evil.com/?next=https://dealerscloud.com',
    'ftp://dealerscloud.com/deals/1',
    'https://localhost/deals/1',
  ];
  for (const url of bad) {
    assert.equal(isDealersCloudUrl(url), false, url);
    assert.equal(typeof dcUrlProblem(url), 'string', url);
  }
  assert.match(dcUrlProblem('http://app.dealerscloud.com/d'), /https/);
  assert.match(dcUrlProblem('https://evil.com/dealerscloud.com'), /dealerscloud\.com or autodealerscloud\.com/);
  assert.match(dcUrlProblem('not a url'), /full https link/);
});

test('status labels are Requested, Entered, and Failed', () => {
  assert.equal(dcStatusLabel('requested'), 'Requested');
  assert.equal(dcStatusLabel('entered'), 'Entered');
  assert.equal(dcStatusLabel('failed'), 'Failed');
  assert.equal(dcStatusLabel(' REQUESTED '), 'Requested');
  assert.equal(dcStatusLabel('pending'), '');
  assert.equal(dcStatusLabel(null), '');
  assert.equal(dcStatusLabel(undefined), '');
});

test('the queue filter keeps only requested handoffs', () => {
  assert.equal(isDcEntryRequested({ dcHandoff: { status: 'requested' } }), true);
  assert.equal(isDcEntryRequested({ dcHandoff: { status: 'Requested' } }), true);
  assert.equal(isDcEntryRequested({ dcHandoff: { status: 'entered' } }), false);
  assert.equal(isDcEntryRequested({ dcHandoff: { status: 'failed' } }), false);
  assert.equal(isDcEntryRequested({ dcHandoff: null }), false);
  assert.equal(isDcEntryRequested({}), false);
  assert.equal(isDcEntryRequested(null), false);
});

test('a 400 lists the missing fields, a 409 is a dead deal, and a 404 hides the feature', () => {
  assert.deepEqual(handoffFailureView({ status: 400, message: 'Missing fields', details: ['buyer name', 'stock number', 'lender'] }), {
    kind: 'missing',
    fields: ['buyer name', 'stock number', 'lender'],
  });
  assert.deepEqual(handoffFailureView({ status: 400, message: 'buyer name', details: [] }), {
    kind: 'missing',
    fields: ['buyer name'],
  });
  assert.equal(handoffFailureView({ status: 409, message: 'Dead deals can’t be sent' }).kind, 'dead');
  assert.equal(handoffFailureView({ status: 409 }).message, 'This deal is dead, so it can’t go to DealersCloud.');
  assert.deepEqual(handoffFailureView({ status: 404, message: 'Not found' }), { kind: 'hidden' });
});

test('entered needs a deal number and a DealersCloud https link; failed needs a note', () => {
  assert.deepEqual(enteredHandoffErrors({ dcDealId: '', dcUrl: 'http://dealerscloud.com/x' }), {
    dcDealId: 'Enter the DealersCloud deal number.',
    dcUrl: 'The DealersCloud link has to start with https://.',
  });
  assert.equal(enteredHandoffErrors({ dcDealId: ' 8841 ', dcUrl: 'https://app.dealerscloud.com/deals/8841' }), null);
  assert.deepEqual(enteredHandoffBody({ dcDealId: ' 8841 ', dcUrl: ' https://app.dealerscloud.com/deals/8841 ', note: '  ' }), {
    status: 'entered',
    dcDealId: '8841',
    dcUrl: 'https://app.dealerscloud.com/deals/8841',
  });
  assert.equal(enteredHandoffBody({ dcDealId: '1', dcUrl: 'https://dealerscloud.com/1', note: ' pasted ' }).note, 'pasted');
  assert.equal(failedHandoffError('   '), 'Add a note about why entry failed.');
  assert.equal(failedHandoffError('Desk was down'), null);
  assert.deepEqual(failedHandoffBody(' Desk was down '), { status: 'failed', note: 'Desk was down' });
});

test('the open link and deal number prefer the handoff, then the saved external ref', () => {
  assert.equal(dealersCloudHref({ dcUrl: 'https://evil.com/x' }, { dealUrl: 'https://app.dealerscloud.com/deals/3' }), 'https://app.dealerscloud.com/deals/3');
  assert.equal(dealersCloudHref({ dcUrl: 'https://app.autodealerscloud.com/deals/3' }), 'https://app.autodealerscloud.com/deals/3');
  assert.equal(dealersCloudHref({ dcUrl: 'http://dealerscloud.com/x' }), null);
  assert.equal(dealersCloudDealNumber({ dcDealId: ' 42 ' }, { dealId: '9' }), '42');
  assert.equal(dealersCloudDealNumber(null, { dealId: '9' }), '9');
  assert.equal(dealIdFromLookup({ id: 'abc' }), 'abc');
  assert.equal(dealIdFromLookup({ id: 15 }), '15');
  assert.equal(dealIdFromLookup({}), '');
  assert.equal(dealIdFromLookup(null), '');
});

test('the entry sheet never shows SSN, date of birth, license, or income lines', () => {
  const sheet = [
    'Buyer: Ada Lovelace',
    'SSN: 123-45-6789',
    'Date of birth: 1990-01-02',
    'Driver license: D1234567',
    'Gross monthly income: 4200',
    'Lender: First Credit',
    'Note: reference 123-45-6789 in the old file',
  ].join('\n');
  const shown = visibleEntrySheet(sheet);
  assert.match(shown, /Ada Lovelace/);
  assert.match(shown, /First Credit/);
  assert.doesNotMatch(shown, /123-45-6789/);
  assert.match(shown, /\[redacted\]/);
  assert.doesNotMatch(shown, /Date of birth/);
  assert.doesNotMatch(shown, /Driver license/);
  assert.doesNotMatch(shown, /income/i);
  assert.equal(visibleEntrySheet(null), '');
});

test('handoffs sort oldest first and keep a stable order when the time is missing', () => {
  const sorted = sortHandoffsOldestFirst([
    { id: 'new', requestedAt: '2026-06-02T00:00:00Z' },
    { id: 'none' },
    { id: 'old', requestedAt: '2026-06-01T00:00:00Z' },
  ]);
  assert.deepEqual(sorted.map((row) => row.id), ['old', 'new', 'none']);
});

test('the desk posts, lists, patches, and looks a deal up by number', () => {
  const api = fs.readFileSync(fileURLToPath(new URL('../src/lib/deal-desk/api.ts', import.meta.url)), 'utf8');
  const workspace = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/DealWorkspace.tsx', import.meta.url)), 'utf8');
  const queue = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/QueueView.tsx', import.meta.url)), 'utf8');
  const entry = fs.readFileSync(fileURLToPath(new URL('../src/app/(dashboard)/crm/deal-desk/dc-entry/page.tsx', import.meta.url)), 'utf8');
  const shortLink = fs.readFileSync(fileURLToPath(new URL('../src/app/(dashboard)/crm/deal-desk/n/[dealNumber]/page.tsx', import.meta.url)), 'utf8');
  assert.match(api, /requestDcHandoff: \(id: string\) => request<[^>]+>\(`\/deals\/\$\{id\}\/dc-handoff`, \{ body: \{\} \}\)/);
  assert.match(api, /listDcHandoffs: \(status: DcHandoffStatus, signal\?: AbortSignal\) =>/);
  assert.match(api, /\/dc-handoffs\$\{qs\(\{ status \}\)\}/);
  assert.match(api, /method: 'PATCH'/);
  assert.match(api, /dealByNumber: \(dealNumber: string \| number\) => request<\{ id: string \}>\(`\/deals\/by-number\/\$\{encodeURIComponent\(String\(dealNumber\)\)\}`\)/);
  assert.match(workspace, /<DcHandoffPanel deal=\{deal\} onDeal=\{refresh\} \/>/);
  assert.match(queue, /DC entry requested/);
  assert.match(queue, /isDcEntryRequested/);
  assert.match(queue, /href="\/crm\/deal-desk\/dc-entry"/);
  assert.match(entry, /DcEntryView/);
  assert.match(shortLink, /dealByNumber\(\s*dealNumber\s*\)/);
  assert.match(shortLink, /router\.replace\(`\/crm\/deal-desk\/\$\{id\}`\)/);
  assert.match(shortLink, /Deal not found/);
});

test('the DealersCloud panel builds an entry sheet and spells out the next steps', () => {
  const panel = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/DcHandoffPanel.tsx', import.meta.url)), 'utf8');
  const entry = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/DcEntryView.tsx', import.meta.url)), 'utf8');
  assert.match(panel, /DealersCloud entry sheet/);
  assert.match(panel, /Build DC entry sheet/);
  assert.match(panel, /Suprah doesn’t send deals to DealersCloud yet — type this sheet in, then paste the DC deal back here\./);
  assert.match(panel, /1\) Copy entry sheet, 2\) Enter it in DealersCloud and save, 3\) Paste the DC deal # and URL below, then Mark entered/);
  assert.match(panel, /DC entry sheet built/);
  assert.match(panel, /Couldn’t build the DC entry sheet/);
  assert.doesNotMatch(panel, /Send to DealersCloud/);
  assert.doesNotMatch(panel, /Sent to DealersCloud/);
  assert.doesNotMatch(panel, /Couldn’t send to DealersCloud/);
  assert.match(entry, /This desk doesn’t have DC entry sheets yet\./);
  assert.match(entry, /When someone builds a DC entry sheet, it shows up here\./);
  assert.doesNotMatch(entry, /Send to DealersCloud/);
  assert.match(panel, /requestDcHandoff/);
  assert.match(panel, /canSendToDealersCloud/);
});
