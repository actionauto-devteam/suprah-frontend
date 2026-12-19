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

const {
  autoAdvanceView,
  autoAdvanceAction,
  optimisticAutoAdvance,
  reasonLabel,
  reasonChips,
  waitingLabels,
  readinessCompare,
  autoMoveRows,
  signingHeading,
  visibleAlternatives,
  alternativeReasons,
  optionFacts,
  vehicleLine,
  parseAutoAdvancePayload,
} = loadLib('deal-desk/autoAdvance');

test('auto-advance colors follow the status, and the chip uses the server label', () => {
  const waiting = autoAdvanceView({ status: 'waiting', label: "Auto: waiting on Driver's license" });
  assert.equal(waiting.color, 'amber');
  assert.equal(waiting.label, "Auto: waiting on Driver's license");
  assert.match(waiting.className, /amber/);

  const advancing = autoAdvanceView({ status: 'advancing', label: 'Auto: advancing' });
  assert.equal(advancing.color, 'blue');
  assert.match(advancing.className, /sky/);

  const ready = autoAdvanceView({ status: 'ready', label: 'Auto: ready' });
  assert.equal(ready.color, 'green');
  assert.match(ready.className, /emerald/);

  const paused = autoAdvanceView({ status: 'paused', label: 'Auto: paused' });
  assert.equal(paused.color, 'gray');
  assert.match(paused.className, /muted/);

  const stopped = autoAdvanceView({ status: 'stopped', label: 'Auto: stopped' });
  assert.equal(stopped.color, 'gray');
  assert.match(stopped.className, /muted/);
});

test('a pause paints the chip gray even when the status text is still waiting', () => {
  const view = autoAdvanceView({ status: 'waiting', paused: true, label: 'Auto: waiting on income' });
  assert.equal(view.color, 'gray');
  assert.equal(view.label, 'Auto: waiting on income');
  assert.equal(autoAdvanceAction({ status: 'waiting', paused: true, label: 'Auto: waiting on income' }), 'resume');
});

test('off, disabled, and a missing label hide the chip', () => {
  assert.equal(autoAdvanceView(null), null);
  assert.equal(autoAdvanceView(undefined), null);
  assert.equal(autoAdvanceView({}), null);
  assert.equal(autoAdvanceView({ status: 'off', label: 'Auto: off' }), null);
  assert.equal(autoAdvanceView({ enabled: false, status: 'ready', label: 'Auto: ready' }), null);
  assert.equal(autoAdvanceView({ status: 'waiting' }), null);
  assert.equal(autoAdvanceView({ status: 'waiting', label: '   ' }), null);
});

test('pause and resume are offered only while auto-advance can move', () => {
  assert.equal(autoAdvanceAction({ status: 'waiting', enabled: true }), 'pause');
  assert.equal(autoAdvanceAction({ status: 'advancing' }), 'pause');
  assert.equal(autoAdvanceAction({ status: 'ready' }), 'pause');
  assert.equal(autoAdvanceAction({ status: 'paused' }), 'resume');
  assert.equal(autoAdvanceAction({ status: 'stopped', label: 'Auto: stopped' }), null);
  assert.equal(autoAdvanceAction({ status: 'off' }), null);
  assert.equal(autoAdvanceAction({ enabled: false, status: 'waiting' }), null);
  assert.equal(autoAdvanceAction(null), null);
});

test('an optimistic pause flips to paused and resume comes back to waiting', () => {
  const paused = optimisticAutoAdvance({ status: 'advancing', label: 'Auto: advancing', enabled: true }, 'pause');
  assert.equal(paused.status, 'paused');
  assert.equal(paused.paused, true);
  assert.equal(paused.label, 'Auto: advancing');
  const resumed = optimisticAutoAdvance(paused, 'resume');
  assert.equal(resumed.paused, false);
  assert.equal(resumed.status, 'waiting');
  assert.equal(resumed.label, 'Auto: advancing');
});

test('reason codes become the labels the desk shows', () => {
  assert.equal(reasonLabel('no_lender'), 'No lender');
  assert.equal(reasonLabel('ltv_high'), 'LTV too high');
  assert.equal(reasonLabel('payment_target'), 'Payment target');
  assert.equal(reasonLabel('dti_high'), 'DTI too high');
  assert.equal(reasonLabel('drivers_license'), "Driver's license");
  assert.equal(reasonLabel('some_unknown_code'), 'Some unknown code');
  assert.equal(reasonLabel('Already a sentence'), 'Already a sentence');
  assert.equal(reasonLabel(''), null);
  assert.equal(reasonLabel(null), null);
  assert.equal(reasonLabel('   '), null);
});

test('reason chips skip blanks and repeat labels once', () => {
  assert.deepEqual(reasonChips(['no_lender', 'ltv_high', 'no_lender', '', null]), ['No lender', 'LTV too high']);
  assert.deepEqual(reasonChips(undefined), []);
  assert.deepEqual(reasonChips([]), []);
});

test('waiting-on uses blockers, and hides when that list is empty or missing', () => {
  assert.deepEqual(
    waitingLabels([{ code: 'drivers_license', label: "Driver's license" }, { code: 'proof_income' }], ['Ignored']),
    ["Driver's license", 'Proof of income'],
  );
  assert.deepEqual(waitingLabels([], ['no_lender']), []);
  assert.deepEqual(waitingLabels(undefined, ['payment_target', 'ltv_high']), ['Payment target', 'LTV too high']);
  assert.deepEqual(waitingLabels(undefined, undefined), []);
});

test('readiness is compared only when both numbers are present', () => {
  assert.deepEqual(readinessCompare(72, 80), { readiness: 72, minReadiness: 80, met: false });
  assert.deepEqual(readinessCompare(80, 80), { readiness: 80, minReadiness: 80, met: true });
  assert.equal(readinessCompare(72, null), null);
  assert.equal(readinessCompare(undefined, 80), null);
});

test('the auto timeline keeps auto moves, labels their reasons, and drops everyone else', () => {
  const rows = autoMoveRows([
    { from: 'structured', to: 'ready_for_fi', at: '2026-12-01T15:00:00.000Z', by: 'auto', reasons: ['no_lender'], readiness: 81 },
    { from: 'picked_up', to: 'structured', at: '2026-12-02T15:00:00.000Z', by: 'user', reasons: ['manual'] },
    { from: 'ready_for_fi', to: 'working', at: '2026-12-03T15:00:00.000Z', by: 'auto', reasons: ['ltv_high'], lenderId: 'lender-1', readiness: 90 },
  ]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].caption, 'Ready for F&I → Working / Deposit');
  assert.deepEqual(rows[0].reasons, ['LTV too high']);
  assert.equal(rows[0].lenderId, 'lender-1');
  assert.equal(rows[1].caption, 'Structured → Ready for F&I');
  assert.deepEqual(autoMoveRows(undefined), []);
  assert.deepEqual(autoMoveRows(null), []);
});

test('signing text is a draft until it has been sent', () => {
  assert.equal(signingHeading({ status: 'pending', body: 'Please sign.' }), 'Draft signing text (not sent)');
  assert.equal(signingHeading({ body: 'Please sign.' }), 'Draft signing text (not sent)');
  assert.equal(signingHeading({ status: 'sent', sentAt: '2026-12-18T20:00:00.000Z' }, () => 'Dec 18, 1:00 PM'), 'Sent Dec 18, 1:00 PM');
  assert.equal(signingHeading({ status: 'sent' }), 'Sent');
  assert.equal(signingHeading(null), null);
  assert.equal(signingHeading({}), null);
});

test('alternatives show at most three options and human reason chips', () => {
  const alternatives = {
    reasons: ['no_lender', 'ltv_high', 'payment_target'],
    options: [
      { rank: 4, kind: 'term', changed: 'Fourth', term: 60 },
      { rank: 2, kind: 'down_payment', changed: 'Bring $1,500 more down', down: 2500, ltv: 110 },
      { rank: 1, kind: 'lender', changed: 'Try Westlake at 72 months', lender: 'Westlake', term: 72, rate: 8.99, payment: 412, approvalOdds: 0.64 },
      { rank: 3, kind: 'inventory', changed: 'A cheaper car on the lot', needsCoSigner: true, vehicle: { stockNumber: 'A1842', year: 2021, make: 'Honda', model: 'Civic', price: 16995, bodyStyle: 'Sedan' } },
      { rank: 9 },
    ],
  };
  const shown = visibleAlternatives(alternatives);
  assert.equal(shown.length, 3);
  assert.deepEqual(shown.map((option) => option.rank), [1, 2, 3]);
  assert.deepEqual(alternativeReasons(alternatives), ['No lender', 'LTV too high', 'Payment target']);
  assert.deepEqual(optionFacts(shown[0]).map((fact) => fact.k), ['Lender', 'Term', 'Rate', 'Payment', 'Approval odds']);
  assert.equal(optionFacts(shown[0]).find((fact) => fact.k === 'Approval odds').v, '64%');
  const vehicle = vehicleLine(shown[2].vehicle);
  assert.equal(vehicle.title, '2021 Honda Civic');
  assert.equal(vehicle.href, '/inventory?search=A1842');
  assert.equal(vehicle.stockNumber, 'A1842');
  assert.deepEqual(visibleAlternatives(null), []);
  assert.deepEqual(visibleAlternatives({}), []);
  assert.deepEqual(visibleAlternatives({ reasons: ['no_lender'] }), []);
});

test('an auto-advance payload can be the object itself or wrapped, and junk is ignored', () => {
  assert.equal(parseAutoAdvancePayload(null), null);
  assert.deepEqual(parseAutoAdvancePayload({ status: 'waiting', label: 'Auto: waiting', minReadiness: 80 }), {
    auto: { status: 'waiting', label: 'Auto: waiting', minReadiness: 80 },
    minReadiness: 80,
    deal: null,
    hold: null,
  });
  const wrapped = parseAutoAdvancePayload({ autoAdvance: { status: 'ready', label: 'Auto: ready' }, minReadiness: 75 });
  assert.equal(wrapped.auto.status, 'ready');
  assert.equal(wrapped.minReadiness, 75);
  assert.equal(parseAutoAdvancePayload({ deal: { id: 'd1' } }).auto, null);
});
