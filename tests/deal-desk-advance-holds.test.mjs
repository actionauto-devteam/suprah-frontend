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
  holdReasonLabel,
  holdReasonLabels,
  holdBadgeLabel,
  holdTooltip,
  holdBadgeView,
  hasAutoAdvanceHold,
  parseAutoAdvanceHold,
  earlierMoveBackStages,
  previousMoveBackStage,
  canShowMoveBack,
  canMarkSignedFromStage,
  canShowMarkSigned,
  dcDealNumberPrefill,
  dcDealNumberError,
  dcDealNumberFormatWarning,
  parseDcDealNumber,
  markSignedBody,
  moveBackBody,
  stripDcDealNumberInput,
  DC_DEAL_ID_LABEL,
  DC_DEAL_ID_HELPER,
  DC_DEAL_NUMBER_FORMAT_MESSAGE,
} = loadLib('deal-desk/advanceHolds');

const { parseAutoAdvancePayload } = loadLib('deal-desk/autoAdvance');

test('the hold badge uses the first API label and lists every reason', () => {
  const hold = {
    reasons: [
      { code: 'customer_undecided', label: 'Customer is still shopping or has not decided' },
      { code: 'missing_documents', label: 'Proof of income / pay stubs is missing' },
    ],
    at: '2026-12-19T04:00:00.000Z',
  };
  assert.equal(holdBadgeLabel(hold), 'Auto: held — Customer is still shopping or has not decided');
  assert.deepEqual(holdReasonLabels(hold), [
    'Customer is still shopping or has not decided',
    'Proof of income / pay stubs is missing',
  ]);
  assert.equal(holdTooltip(hold), 'Customer is still shopping or has not decided\nProof of income / pay stubs is missing');
  assert.equal(holdBadgeView(hold).reasons.length, 2);
  assert.equal(hasAutoAdvanceHold(hold), true);
});

test('hold labels fall back to the known codes, and a missing hold stays hidden', () => {
  assert.equal(holdReasonLabel({ code: 'lender_stips' }), 'Lender stipulations are still outstanding');
  assert.equal(holdReasonLabel('manual_move_back'), 'A person moved this deal back; auto-advance is held');
  assert.equal(holdBadgeLabel(null), null);
  assert.equal(holdBadgeLabel({ reasons: [] }), null);
  assert.equal(holdBadgeLabel({ reasons: [{ code: '', label: '  ' }] }), null);
  assert.deepEqual(holdReasonLabels(undefined), []);
  assert.equal(hasAutoAdvanceHold(null), false);
});

test('a hold can be read from the deal, the auto-advance GET, or a nested hold', () => {
  const hold = { reasons: [{ code: 'needs_info', label: 'The deal has an unresolved needs-info item' }], at: '2026-12-19T04:00:00.000Z' };
  assert.equal(parseAutoAdvanceHold({ autoAdvanceHold: hold }).reasons[0].code, 'needs_info');
  assert.equal(parseAutoAdvanceHold({ hold }).reasons[0].label, 'The deal has an unresolved needs-info item');
  assert.equal(parseAutoAdvanceHold({ autoAdvance: { hold } }).reasons[0].code, 'needs_info');
  assert.equal(parseAutoAdvanceHold({ deal: { autoAdvanceHold: hold } }).reasons[0].code, 'needs_info');
  assert.equal(parseAutoAdvanceHold({ autoAdvanceHold: null }), null);
  assert.equal(parseAutoAdvanceHold(null), null);
  const parsed = parseAutoAdvancePayload({ status: 'waiting', label: 'Auto: held — Needs info', hold, autoAdvanceHold: hold });
  assert.equal(parsed.hold.reasons[0].code, 'needs_info');
});

test('move-back offers earlier stages and defaults to the previous one', () => {
  const deal = {
    stage: 'ready_for_fi',
    stageHistory: [{ stage: 'submitted' }, { stage: 'picked_up' }, { stage: 'structured' }, { stage: 'ready_for_fi' }],
  };
  assert.equal(previousMoveBackStage(deal), 'structured');
  const stages = earlierMoveBackStages(deal).map((row) => row.stage);
  assert.equal(stages[0], 'structured');
  assert.ok(stages.includes('picked_up'));
  assert.ok(stages.includes('submitted'));
  assert.ok(!stages.includes('draft'));
  assert.ok(!stages.includes('processing'));
  assert.ok(!stages.includes('ready_for_fi'));
  assert.deepEqual(earlierMoveBackStages({ stage: 'draft' }), []);
  assert.deepEqual(earlierMoveBackStages({ stage: 'submitted' }), []);
  assert.equal(canShowMoveBack({ moveBack: true, stage: 'structured', stageHistory: [{ stage: 'picked_up' }] }), true);
  assert.equal(canShowMoveBack({ moveBack: true, stage: 'submitted' }), false);
  assert.equal(canShowMoveBack({ moveBack: false, stage: 'in_fi' }), false);
});

test('mark signed is offered on draft and every open stage', () => {
  for (const stage of ['draft', 'submitted', 'picked_up', 'structured', 'ready_for_fi', 'working', 'in_fi']) {
    assert.equal(canMarkSignedFromStage(stage), true);
    assert.equal(canShowMarkSigned({ markSigned: true, stage }), true);
  }
  assert.equal(canMarkSignedFromStage('signed'), false);
  assert.equal(canMarkSignedFromStage('funded'), false);
  assert.equal(canMarkSignedFromStage('cancelled'), false);
  assert.equal(canShowMarkSigned({ markSigned: false, stage: 'in_fi' }), false);
  assert.equal(canShowMarkSigned({ markSigned: true, stage: 'in_fi', dead: { at: '2026-12-01' } }), false);
});

test('the DealersCloud Deal ID is digits only, prefills from the deal, and warns on the 9xxxxx format', () => {
  assert.equal(DC_DEAL_ID_LABEL, 'DealersCloud Deal ID');
  assert.match(DC_DEAL_ID_HELPER, /6 digits, starts with 9/);
  assert.match(DC_DEAL_ID_HELPER, /Not the VIN or stock #/);
  assert.equal(stripDcDealNumberInput('91-9674'), '919674');
  assert.equal(stripDcDealNumberInput('VIN 471695'), '471695');
  assert.equal(dcDealNumberPrefill(90881), '90881');
  assert.equal(dcDealNumberPrefill('4412'), '4412');
  assert.equal(dcDealNumberPrefill(null), '');
  assert.equal(dcDealNumberPrefill('DC-12'), '12');
  assert.equal(dcDealNumberError(''), 'Enter the DealersCloud Deal ID.');
  assert.equal(dcDealNumberError('12a'), null);
  assert.equal(dcDealNumberError('0'), 'DealersCloud deal number must be a positive number.');
  assert.equal(dcDealNumberError('90881'), null);
  assert.equal(dcDealNumberFormatWarning(''), null);
  assert.equal(dcDealNumberFormatWarning('919674'), null);
  assert.equal(dcDealNumberFormatWarning('90881'), DC_DEAL_NUMBER_FORMAT_MESSAGE);
  assert.equal(dcDealNumberFormatWarning('471695'), DC_DEAL_NUMBER_FORMAT_MESSAGE);
  assert.equal(parseDcDealNumber('90881'), 90881);
  assert.equal(parseDcDealNumber('DC-12'), 12);
  assert.deepEqual(markSignedBody('4412'), { to: 'signed', dcDealNumber: 4412 });
  assert.deepEqual(markSignedBody('919674'), { to: 'signed', dcDealNumber: 919674 });
  assert.equal(markSignedBody(''), null);
  assert.deepEqual(moveBackBody('Customer still shopping', 'structured'), { reason: 'Customer still shopping', to: 'structured' });
  assert.equal(moveBackBody('  '), null);
});

test('the Mark signed dialog uses the DealersCloud Deal ID label and keeps backend errors inline', () => {
  const src = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/DealWorkspace.tsx', import.meta.url)), 'utf8');
  assert.match(src, /label=\{DC_DEAL_ID_LABEL\}/);
  assert.match(src, /DC_DEAL_ID_HELPER/);
  assert.match(src, /inputMode="numeric"/);
  assert.match(src, /pattern="\[0-9\]\*"/);
  assert.match(src, /stripDcDealNumberInput/);
  assert.match(src, /dcDealNumberFormatWarning/);
  assert.match(src, /setSignedError\(message\)/);
  assert.doesNotMatch(src, /FM signature|signature confirmation|confirm you signed/i);
});
