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
  lenderReasonLine,
  eligibilityStatus,
  doesntQualifyList,
  fmNotesOf,
  verificationView,
  isRuleStale,
  ruleVerification,
  isLenderRuleApprover,
  approverFromPayload,
  canProposeLenderRule,
  showApproverActions,
  rulesFromPayload,
  groupRulesByLender,
  proposalBody,
  emptyRuleDraft,
  draftFromRule,
  eligibilityWrite,
  lenderRuleErrorMessage,
  historyEntries,
  formatVerifiedDate,
  staleDaysFrom,
  settingsHasLenderRuleConfig,
} = loadLib('deal-desk/lenderRules');

const NOW = Date.parse('2026-12-19T00:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

test('a missing eligibility block does not throw and draws no reason', () => {
  assert.equal(lenderReasonLine(null), '');
  assert.equal(lenderReasonLine({}), '');
  assert.equal(lenderReasonLine({ eligibility: null }), '');
  assert.equal(eligibilityStatus({ name: 'Alpine' }), null);
  assert.equal(eligibilityStatus({ eligibility: { status: 'unknown' } }), 'unknown');
});

test('the reason line prefers reasons, then info, and counts the rest', () => {
  assert.equal(lenderReasonLine({ eligibility: { reasons: ['No out-of-state buyers'], info: ['Membership is $5'] } }), 'No out-of-state buyers (+1)');
  assert.equal(lenderReasonLine({ eligibility: { info: ['  Stale warning  ', ''] } }), 'Stale warning');
  assert.equal(lenderReasonLine({ eligibility: { reasons: 'not-an-array' } }), '');
});

test('doesntQualify and notes survive an older payload', () => {
  assert.deepEqual(doesntQualifyList({}), []);
  assert.deepEqual(doesntQualifyList({ doesntQualify: 'nope' }), []);
  assert.equal(doesntQualifyList({ doesntQualify: [{ name: 'Alpine' }, { name: '  ' }, null] }).length, 1);
  assert.deepEqual(fmNotesOf({}), []);
  assert.deepEqual(fmNotesOf({ fmNotes: [{ text: '  ' }, null, { text: 'Call the rep', author: 'Ada', tags: ['rep', ''] }] }), [
    { id: undefined, author: 'Ada', authorId: undefined, text: 'Call the rep', createdAt: undefined, tags: ['rep'] },
  ]);
  assert.equal(fmNotesOf({ fmNotes: [{ text: 'Noted', author: { id: 'abc', name: 'Bo' } }] })[0].authorId, 'abc');
});

test('stale is 90 days, and a missing date on an active rule is stale', () => {
  const exact = new Date(NOW - 90 * DAY).toISOString();
  const newer = new Date(NOW - 89 * DAY).toISOString();
  assert.equal(isRuleStale({ lastVerifiedAt: exact, status: 'active' }, NOW, 90), true);
  assert.equal(isRuleStale({ lastVerifiedAt: newer, status: 'active' }, NOW, 90), false);
  assert.equal(isRuleStale({ status: 'active' }, NOW, 90), true);
  assert.equal(isRuleStale({ status: 'proposed' }, NOW, 90), false);
  assert.equal(isRuleStale({ stale: false, status: 'active' }, NOW, 90), false);
  assert.equal(verificationView(undefined, NOW, 90), null);
  assert.deepEqual(verificationView([{ lastVerifiedAt: exact, stale: true }], NOW, 90), {
    label: `Last verified ${formatVerifiedDate(exact)}`,
    stale: true,
  });
  assert.equal(ruleVerification({ status: 'proposed' }, NOW, 90), null);
  assert.equal(ruleVerification({}, NOW, 90), null);
});

test('approvers default to admins only when the API sent the settings', () => {
  assert.equal(settingsHasLenderRuleConfig({}), false);
  assert.equal(isLenderRuleApprover({ id: '1', role: 'admin' }, {}), null);
  assert.equal(isLenderRuleApprover({ id: '1', role: 'admin' }, { lenderRuleStaleDays: 90 }), true);
  assert.equal(isLenderRuleApprover({ id: '1', role: 'employee' }, { lenderRuleStaleDays: 90 }), false);
  assert.equal(isLenderRuleApprover({ id: '1', role: 'employee' }, { lenderRuleApproverRoles: [], lenderRuleApproverIds: ['1'] }), true);
  assert.equal(isLenderRuleApprover({ id: '1', role: 'manager' }, { lenderRuleApproverRoles: ['manager'] }), true);
  assert.equal(approverFromPayload({ canApprove: false }, { role: 'admin' }, { lenderRuleStaleDays: 90 }), false);
  assert.equal(canProposeLenderRule({ isFm: true }, false), true);
  assert.equal(canProposeLenderRule({ isReviewer: true }, false), false);
  assert.equal(canProposeLenderRule(null, null), true);
  assert.equal(showApproverActions(null), true);
  assert.equal(showApproverActions(false), false);
  assert.equal(staleDaysFrom({}), 90);
  assert.equal(staleDaysFrom({ lenderRuleStaleDays: 30 }), 30);
});

test('rules group by lender and ignore junk', () => {
  const groups = groupRulesByLender({
    rules: [
      { id: 'a', lenderId: '507f1f77bcf86cd799439011', lenderName: 'Zion', status: 'active' },
      { _id: 'b', lenderId: '507f1f77bcf86cd799439011', lenderName: 'Zion', status: 'proposed' },
      null,
      { lenderName: 'Alpine', status: 'expired' },
    ],
  });
  assert.equal(groups[0].lenderName, 'Alpine');
  assert.equal(groups[1].rules[0].status, 'proposed');
  assert.equal(groups[1].rules[0].id, 'b');
  assert.deepEqual(rulesFromPayload(null), []);
});

test('a proposal needs a lender, a source, a reference, and a reason', () => {
  const draft = { ...emptyRuleDraft(), lenderId: '507f1f77bcf86cd799439011', reason: 'Updated from the sheet', sourceKind: 'rate_sheet', sourceReference: 'March sheet', minScore: '680' };
  const built = proposalBody(draft);
  assert.equal(built.ok, true);
  assert.equal(built.body.lenderId, draft.lenderId);
  assert.deepEqual(built.body.source, { kind: 'rate_sheet', reference: 'March sheet' });
  assert.equal(built.body.minScore, 680);
  assert.equal(proposalBody({ ...draft, reason: 'no' }).ok, false);
  assert.equal(proposalBody({ ...draft, sourceKind: '' }).ok, false);
  assert.equal(proposalBody({ ...draft, sourceReference: '  ' }).ok, false);
  assert.equal(proposalBody({ ...draft, lenderId: 'nope' }).ok, false);
  assert.equal(proposalBody({ ...draft, minScore: 'abc' }).error, 'Enter a number for minimum score.');
});

test('a change clears a limit that was set and keeps the base rule id off a patch', () => {
  const original = { id: '507f1f77bcf86cd799439012', lenderId: '507f1f77bcf86cd799439011', minScore: 640, outOfState: 'not_allowed', firstTimeBuyer: { indirect: false } };
  const draft = { ...draftFromRule(original), reason: 'Rep confirmed they now allow it', sourceKind: 'lender_rep', sourceReference: 'Call on Dec 18', minScore: '', outOfState: '', ftbIndirect: '' };
  const change = proposalBody(draft, { original, mode: 'create' });
  assert.equal(change.ok, true);
  assert.equal(change.body.baseRuleId, original.id);
  assert.equal(change.body.minScore, null);
  assert.equal(change.body.outOfState, null);
  assert.deepEqual(change.body.firstTimeBuyer, { indirect: null });
  const patch = proposalBody(draft, { original, mode: 'patch' });
  assert.equal(patch.body.lenderId, undefined);
  assert.equal(patch.body.baseRuleId, undefined);
});

test('deal writes mirror first-time buyer and skip unanswered questions', () => {
  assert.deepEqual(eligibilityWrite({ firstTimeBuyer: true, isIndirect: false, signingInPerson: true, creditHistoryMonths: '36', creditUnionMember: false }), {
    fourSquare: { firstTimeBuyer: true, isFirstTimeBuyer: true, isIndirect: false, signingInPerson: true },
    creditApp: { isFirstTimeBuyer: true, creditHistoryMonths: 36, creditUnionMember: false },
  });
  assert.deepEqual(eligibilityWrite({}), { fourSquare: {}, creditApp: {} });
  assert.deepEqual(eligibilityWrite({ creditHistoryMonths: '' }).creditApp, {});
});

test('403 and a missing route get a plain message', () => {
  assert.equal(lenderRuleErrorMessage(403, 'Only a lender-rule approver can do this.'), 'Only a lender-rule approver can do that.');
  assert.equal(lenderRuleErrorMessage(403, 'Only a finance manager can propose a lender rule.'), 'Only a finance manager can propose a lender rule.');
  assert.equal(lenderRuleErrorMessage(404, 'Not found'), 'This isn’t available on this server yet.');
  assert.equal(lenderRuleErrorMessage(404, 'Lender rule not found'), 'Lender rule not found');
  assert.equal(lenderRuleErrorMessage(409, 'This lender already has a proposal waiting for approval.'), 'This lender already has a proposal waiting for approval.');
});

test('history entries with no actor still render', () => {
  assert.deepEqual(historyEntries({ history: [{ at: '2026-12-18T12:00:00.000Z', action: 'verified', reason: 'Checked the sheet' }] }), [
    { at: '2026-12-18T12:00:00.000Z', actorName: 'System', action: 'Verified', reason: 'Checked the sheet' },
  ]);
  assert.deepEqual(historyEntries(null), []);
});
