import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
function load(file) {
  const { outputText } = ts.transpileModule(fs.readFileSync(`${file}.ts`, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}

const handoff = load(path.join(SRC, 'lib/finance-handoff'));
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

test('staff status parser keeps the backend #106 shape and drops unknown statuses', () => {
  const parsed = handoff.parseHandoffStatus({
    dealId: 'deal-1',
    dealNumber: 1042,
    stage: 'signed',
    eligible: true,
    blockers: [],
    canIssue: true,
    buyer: { name: 'Alex Rivera', email: 'alex@example.com', smsAvailable: true },
    vehicle: { vin: '1HGCM82633A004352', year: 2022, make: 'Honda', model: 'Civic', trim: 'Sport', stockNumber: 'H1234', label: '2022 Honda Civic' },
    existingAccount: 'none',
    nextPath: '/customer',
    handoff: {
      id: 'h1',
      status: 'pending',
      expiresAt: '2027-01-05T04:00:00.000Z',
      lastSentAt: null,
      lastSentChannel: 'link',
      acceptedAt: null,
      revokedAt: null,
      revokeReason: null,
      garageTransferId: null,
      link: 'https://www.suprah-app.com/join/Ab12Cd34',
      qrPayload: 'https://www.suprah-app.com/join/Ab12Cd34',
    },
  });
  assert.equal(parsed.dealNumber, 1042);
  assert.equal(parsed.buyer.email, 'alex@example.com');
  assert.equal(parsed.handoff.link, 'https://www.suprah-app.com/join/Ab12Cd34');
  assert.equal(handoff.parseHandoffRecord({ status: 'nope' }), null);
});

test('missing email or VIN is explained in staff copy', () => {
  assert.match(handoff.blockerMessage('buyer_email_required'), /email/i);
  assert.match(handoff.blockerMessage('vehicle_vin_required'), /VIN/);
  assert.match(handoff.blockerMessage('vehicle_not_in_inventory'), /inventory/);
});

test('signed, funded, and follow-up from those stages can show the panel', () => {
  assert.equal(handoff.dealLooksSoldForHandoff({ stage: 'signed' }), true);
  assert.equal(handoff.dealLooksSoldForHandoff({ stage: 'funded' }), true);
  assert.equal(handoff.dealLooksSoldForHandoff({ stage: 'follow_up', followUpFromStatus: 'signed' }), true);
  assert.equal(handoff.dealLooksSoldForHandoff({ stage: 'in_fi' }), false);
  assert.equal(handoff.dealLooksSoldForHandoff({ stage: 'signed', dead: { at: 'now' } }), false);
});

test('public join only treats handoff true as a finance-office invite', () => {
  assert.equal(handoff.readPublicHandoffInvite({ valid: true, orgName: 'Sample Motors' }), null);
  const invite = handoff.readPublicHandoffInvite({
    handoff: true,
    nextPath: '/customer',
    boundEmailMasked: 'a***@example.com',
  });
  assert.equal(invite.boundEmailMasked, 'a***@example.com');
  assert.equal(handoff.emailMatchesBoundMask('Alex@Example.com', 'a***@example.com'), true);
  assert.equal(handoff.emailMatchesBoundMask('other@example.com', 'a***@example.com'), false);
});

test('existing buyers sign in and return to the join link, then land on My Garage', () => {
  const signIn = new URL(handoff.handoffSignInHref('alex@example.com', 'Ab12Cd34'), 'https://x');
  assert.equal(signIn.pathname, '/sign-in');
  assert.equal(signIn.searchParams.get('email'), 'alex@example.com');
  assert.equal(signIn.searchParams.get('redirect_url'), '/join/Ab12Cd34');
  const verify = new URL(handoff.handoffVerifyHref('Alex@Example.com'), 'https://x');
  assert.equal(verify.searchParams.get('next'), '/customer?welcome=handoff');
  assert.equal(handoff.garageWelcomeVisible('welcome=handoff'), true);
  assert.equal(handoff.garageWelcomeVisible('welcome=other'), false);
});

test('preview fixtures are blocked in production', () => {
  assert.equal(handoff.financeHandoffPreviewAllowed('production'), false);
  assert.equal(handoff.financeHandoffPreviewAllowed('development'), true);
  const page = read('app/dev/finance-handoff-preview/page.tsx');
  assert.match(page, /financeHandoffPreviewAllowed/);
  assert.match(page, /notFound/);
  assert.match(read('providers/AuthProvider.tsx'), /\/dev\/finance-handoff-preview/);
});

test('a channel stays on Send until that channel was actually used', () => {
  assert.equal(handoff.handoffChannelUsed({ lastSentAt: null, lastSentChannel: 'link' }, 'email'), false);
  assert.equal(handoff.handoffChannelUsed({ lastSentAt: '2027-01-01T00:00:00.000Z', lastSentChannel: 'link' }, 'email'), false);
  assert.equal(handoff.handoffChannelUsed({ lastSentAt: '2027-01-01T00:00:00.000Z', lastSentChannel: 'email' }, 'email'), true);
  assert.equal(handoff.handoffChannelUsed({ lastSentAt: '2027-01-01T00:00:00.000Z', lastSentChannel: 'sms' }, 'sms'), true);
});

test('Deal Desk mounts a self-contained panel and never auto-sends', () => {
  const workspace = read('components/deal-desk/DealWorkspace.tsx');
  const panel = read('components/deal-desk/FinanceHandoffPanel.tsx');
  assert.match(workspace, /<FinanceHandoffPanel deal=\{deal\} \/>/);
  assert.match(panel, /delivery: 'link'/);
  assert.match(panel, /Send email/);
  assert.match(panel, /Send text/);
  assert.match(panel, /handoffChannelUsed/);
  assert.match(panel, /variant="ghost"/);
  assert.match(panel, /flex-1/);
  assert.match(panel, /canIssue/);
  assert.match(panel, /status === 404/);
  assert.match(panel, /setConfirm\(\{ kind: 'email' \}\)/);
  assert.match(panel, /onClick=\{\(\) => void send\('email'\)\}/);
  assert.doesNotMatch(panel, /bound to/);
  assert.doesNotMatch(panel, /font-mono text-xs/);
  assert.doesNotMatch(panel, /localStorage/);
});

test('join keeps the bound email, accepts after sign-in, and does not store invite codes', () => {
  const page = read('app/join/[shortCode]/page.tsx');
  assert.match(page, /readPublicHandoffInvite/);
  assert.match(page, /boundEmailMasked/);
  assert.match(page, /\/accept/);
  assert.match(page, /handoffSignInHref/);
  assert.match(page, /HANDOFF_GARAGE_HREF/);
  assert.doesNotMatch(page, /localStorage/);
  assert.doesNotMatch(page, /sessionStorage/);
});
