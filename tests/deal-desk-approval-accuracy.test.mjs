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

const accuracy = loadLib('deal-desk/approvalAccuracy');
const rules = loadLib('deal-desk/lenderRules');

const prediction = {
  id: 'pred-1',
  lender: { id: 'L1', name: 'Alpine' },
  rate: 8.99,
  term: 72,
  payment: 400,
  amountFinanced: 18000,
  predictedBy: { id: 'desk-1', name: 'Ada' },
  approverType: 'desk',
};

test('the week line is a whole percent of scored outcomes', () => {
  assert.equal(
    accuracy.weekAccuracyLine({ enabled: true, hits: 14, scored: 18, hitRate: 14 / 18 }),
    'This week: 78% approved as predicted (14 of 18)',
  );
  assert.equal(accuracy.formatShare(1), '100%');
  assert.equal(accuracy.formatShare(0), '0%');
  assert.equal(accuracy.weekAccuracyLine({ enabled: true, hits: 0, scored: 0, hitRate: 0 }), 'This week: no scored outcomes yet');
});

test('a disabled accuracy payload hides the week line and the report', () => {
  assert.equal(accuracy.weekAccuracyLine({ enabled: false }), null);
  assert.equal(accuracy.weekAccuracyLine({ hits: 14, scored: 18, hitRate: 0.78 }), null);
  assert.equal(accuracy.accuracyFromPayload({ enabled: false, totals: { hits: 1, scored: 1 } }), null);
  assert.equal(accuracy.featureEnabled({ success: true, statusCode: 200, data: { enabled: false } }), false);
});

test('track record needs five samples and names the bucket', () => {
  assert.equal(accuracy.trackRecordLine(null), null);
  assert.equal(accuracy.trackRecordLine({ approvedAsIs: 2, total: 4, sampleSize: 4, bucket: '115-125' }), 'Not enough history yet');
  assert.equal(
    accuracy.trackRecordLine({ approvedAsIs: 7, total: 9, sampleSize: 9, bucket: '115-125' }),
    'Track record: 7 of 9 as-is (bucket 115-125)',
  );
  assert.equal(
    accuracy.trackRecordLine({ approvedAsIs: 3, total: 5, sampleSize: 5, bucket: 'rule:r1,r2' }),
    'Track record: 3 of 5 as-is (bucket rule:r1,r2)',
  );
});

test('gaps are actual minus predicted', () => {
  assert.equal(accuracy.signedGap(425, 400), 25);
  assert.equal(accuracy.signedGap(8.99, 9.49), -0.5);
  assert.equal(accuracy.signedGap(400, null), null);
  assert.equal(accuracy.formatPaymentGap(25), '+$25');
  assert.equal(accuracy.formatPaymentGap(-12.5), '-$12.50');
  assert.equal(accuracy.formatPaymentGap(0), '$0');
  assert.equal(accuracy.formatRateGap(0.5), '+0.50 pts');
  assert.equal(accuracy.formatRateGap(-1), '-1.00 pts');
  assert.equal(accuracy.formatRateGap(0), '0.00 pts');
});

test('a hit is approved as-is, the same lender, and within $25', () => {
  const hit = { result: 'approved_as_is', lenderMatched: true, paymentGap: 25 };
  assert.equal(accuracy.isHit(hit), true);
  assert.equal(accuracy.classificationOf(hit), 'hit');
  assert.equal(accuracy.isHit({ result: 'approved_as_is', lenderMatched: true, paymentGap: 25.01 }), false);
  assert.equal(accuracy.isHit({ result: 'approved_as_is', lenderMatched: false, paymentGap: 0 }), false);
  assert.equal(accuracy.isHit({ result: 'countered', lenderMatched: true, paymentGap: 0 }), false);
  assert.equal(accuracy.classificationOf({ result: 'customer_walked' }), 'walked');
  assert.equal(accuracy.classificationOf({ result: 'declined', lenderMatched: false, paymentGap: 80 }), 'miss');
  assert.equal(accuracy.classificationOf({ result: 'approved_as_is', lenderMatched: false, paymentGap: 0 }), 'partial');
  assert.equal(accuracy.classificationOf({ result: 'countered', classification: 'miss', lenderMatched: true, paymentGap: 0 }), 'miss');
  assert.equal(accuracy.classificationLabel('hit'), 'Hit');
  assert.equal(accuracy.resultLabel('approved_as_is'), 'Approved as-is');
  assert.equal(accuracy.reasonLabel('rate_higher'), 'Rate higher');
  assert.equal(accuracy.reasonLabel('pti_dti'), 'PTI / DTI');
});

test('the outcome form is prefilled and requires a reason for a counter or decline', () => {
  const draft = accuracy.draftFromSources(prediction, null, 'approved_as_is');
  assert.equal(accuracy.validateOutcomeDraft(draft).ok, true);
  assert.deepEqual(accuracy.outcomeRequestBody(draft), {
    result: 'approved_as_is',
    lender: { id: 'L1', name: 'Alpine' },
    rate: 8.99,
    term: 72,
    payment: 400,
    amountFinanced: 18000,
    backendProducts: [],
    source: 'fm',
  });

  const countered = { ...draft, result: 'countered', reasonCode: '', reason: '  ' };
  assert.deepEqual(accuracy.validateOutcomeDraft(countered), { ok: false, error: 'Choose a reason.' });
  const declined = { ...draft, result: 'declined' };
  assert.equal(accuracy.validateOutcomeDraft(declined).ok, false);
  const withReason = {
    ...countered,
    reasonCode: 'ltv_too_high',
    reason: ' Book is light ',
    payment: '425',
    backendProducts: [{ name: ' GAP ', price: '$795' }, { name: '', price: '' }],
  };
  assert.equal(accuracy.validateOutcomeDraft(withReason).ok, true);
  assert.deepEqual(accuracy.outcomeRequestBody(withReason), {
    result: 'countered',
    lender: { id: 'L1', name: 'Alpine' },
    rate: 8.99,
    term: 72,
    payment: 425,
    amountFinanced: 18000,
    reasonCode: 'ltv_too_high',
    reason: 'Book is light',
    backendProducts: [{ name: 'GAP', price: 795 }],
    source: 'fm',
  });
  assert.equal(accuracy.validateOutcomeDraft({ ...draft, result: '' }).ok, false);
});

test('editing keeps the saved structure and the server classification', () => {
  const draft = accuracy.draftFromSources(prediction, {
    result: 'countered',
    lender: { id: 'L2', name: 'Canyon' },
    rate: 10.5,
    term: 60,
    payment: 455,
    amountFinanced: 19000,
    reasonCode: 'rate_higher',
    reason: 'Buy rate moved',
    backendProducts: [{ name: 'Warranty', price: 1200 }],
  });
  assert.equal(draft.result, 'countered');
  assert.equal(draft.lenderName, 'Canyon');
  assert.equal(draft.lenderId, 'L2');
  assert.equal(draft.reasonCode, 'rate_higher');
  assert.equal(draft.backendProducts[0].price, '1200');
});

test('accuracy rows, miss links, and the pending toast', () => {
  const report = accuracy.accuracyFromPayload({
    enabled: true,
    totals: { outcomes: 20, scored: 18, hits: 14, partials: 2, misses: 2, walked: 1, unscored: 1 },
    hitRate: 14 / 18,
    partialRate: 2 / 18,
    missRate: 2 / 18,
    walkedCount: 1,
    byLender: [{ lenderId: 'L1', lenderName: 'Alpine', hits: 7, partials: 1, misses: 1, walked: 0, scored: 9, hitRate: 7 / 9 }],
    byFm: [{ fmId: 'fm-1', fmName: 'Bo', hits: 4, scored: 5 }],
    byApprover: [{ type: 'desk', userId: 'desk-1', userName: 'Ada', hits: 4, scored: 5 }],
    byRule: [{ ruleId: 'rule-1', version: 3, hits: 2, scored: 4 }],
    paymentGap: { average: 18.5, median: 12, count: 9 },
    topMissReasons: [{ reasonCode: 'credit_score', count: 2 }],
    recentMisses: [{ dealId: 'deal-9', dealNumber: 441, lenderName: 'Alpine', reasonCode: 'stips', reason: 'Missing POI', paymentGap: 40, predictedAt: '2026-12-01T00:00:00.000Z', recordedAt: '2026-12-02T00:00:00.000Z' }],
  });
  assert.equal(report.totals.hits, 14);
  assert.equal(report.byLender[0].lenderName, 'Alpine');
  assert.equal(report.byRule[0].version, 3);
  assert.equal(report.byApprover[0].userName, 'Ada');
  assert.equal(report.topMissReasons[0].label, 'Credit score');
  assert.equal(report.recentMisses[0].href, '/crm/deal-desk/deal-9');
  assert.equal(report.recentMisses[0].reasonLabel, 'Stips');
  assert.equal(accuracy.formatPaymentGap(report.paymentGap.average), '+$18.50');
  assert.equal(accuracy.outcomePendingNotice({ enabled: false, dealId: 'deal-9' }), null);
  assert.deepEqual(accuracy.outcomePendingNotice({ deal: { id: 'deal-9', dealNumber: 441, customerName: 'Kim' } }), {
    dealId: 'deal-9',
    dealNumber: '441',
    customerName: 'Kim',
    href: '/crm/deal-desk/deal-9',
    title: 'Deal #441 needs a DealersCloud result',
    body: 'Kim',
  });
  assert.equal(accuracy.isOutcomePending({ outcomePending: true }), true);
  assert.equal(accuracy.isOutcomePending({ outcomePending: false }), false);
  assert.equal(accuracy.isOutcomePending({}), false);
  assert.equal(accuracy.actorName('auto'), 'Auto');
  assert.equal(accuracy.actorName({ id: 'desk-1', name: 'Ada' }), 'Ada');
  assert.equal(accuracy.dateInputValue('2026-12-14T00:00:00.000Z'), '2026-12-14');
});

test('an outcome payload keeps the current prediction, diff, and history', () => {
  const view = accuracy.outcomeViewFromPayload({
    success: true,
    statusCode: 200,
    data: {
      enabled: true,
      currentPrediction: prediction,
      outcome: { result: 'approved_as_is', classification: 'hit', paymentGap: 10, rateGap: 0, lenderMatched: true },
      history: [{ result: 'approved_as_is', classification: 'hit', paymentGap: 10 }],
      diff: { paymentGap: 10, rateGap: 0, lenderMatched: true },
    },
  });
  assert.equal(view.current.lender.name, 'Alpine');
  assert.equal(view.diff.paymentGap, 10);
  assert.equal(view.history.length, 1);
  assert.equal(accuracy.outcomeViewFromPayload({ enabled: false }), null);
  assert.equal(accuracy.showOutcomeCard({ currentPrediction: prediction }), true);
  assert.equal(accuracy.showOutcomeCard({ outcomePending: true }), true);
  assert.equal(accuracy.showOutcomeCard({}), false);
});

test('a lender rule needs review only when the server says so', () => {
  assert.equal(rules.ruleNeedsReview({ needsReview: true, reviewDealId: 'deal-9' }), true);
  assert.equal(rules.ruleNeedsReview({ needsReview: false }), false);
  assert.equal(rules.ruleNeedsReview({}), false);
  assert.equal(rules.reviewDealHref({ reviewDealId: 'deal-9' }), '/crm/deal-desk/deal-9');
  assert.equal(rules.reviewDealHref({}), null);
});

test('the desk wires the approval routes, queue, and review action', () => {
  const read = (path) => fs.readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
  const api = read('../src/lib/deal-desk/api.ts');
  const workspace = read('../src/components/deal-desk/DealWorkspace.tsx');
  const queue = read('../src/components/deal-desk/QueueView.tsx');
  const live = read('../src/components/deal-desk/DealDeskLive.tsx');
  const form = read('../src/components/deal-desk/DealForm.tsx');
  const rulesPanel = read('../src/components/deal-desk/LenderRulesPanel.tsx');
  const page = read('../src/app/(dashboard)/crm/deal-desk/accuracy/page.tsx');
  assert.match(api, /\/deals\/\$\{id\}\/outcome/);
  assert.match(api, /\/approval-accuracy\$\{qs\(params\)\}/);
  assert.match(api, /\/approval-accuracy\/summary/);
  assert.match(api, /\/lenders\/track-record/);
  assert.match(api, /needsReview/);
  assert.match(api, /\/lender-rules\/\$\{ruleId\}\/review-clear/);
  assert.match(workspace, /DealersCloud result|OutcomeCard/);
  const outcomeCard = read('../src/components/deal-desk/OutcomeCard.tsx');
  assert.match(outcomeCard, /Log what the lender actually did vs\. the desk’s prediction — used to track accuracy and tighten each lender’s rules\./);
  assert.match(workspace, /TrackRecordNote/);
  assert.match(queue, /Needs DC result/);
  assert.match(queue, /isOutcomePending/);
  assert.match(queue, /\/crm\/deal-desk\/accuracy|AccuracyWeekLink/);
  assert.match(live, /deal:outcome_pending/);
  assert.match(form, /TrackRecordNote/);
  assert.match(rulesPanel, /Needs review/);
  assert.match(rulesPanel, /Mark reviewed/);
  assert.match(rulesPanel, /clearLenderRuleReview/);
  assert.match(rulesPanel, /needsReview:\s*true/);
  assert.match(page, /AccuracyView/);
});
