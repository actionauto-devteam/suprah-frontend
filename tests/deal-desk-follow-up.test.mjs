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
  const req = (id) => {
    if (id === './format' || id.endsWith('/format')) return loadLib('deal-desk/format');
    if (id === './types' || id.endsWith('/types')) return {};
    return {};
  };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, req, cjs);
  return cjs.exports;
}

const { STAGE_META } = loadLib('deal-desk/format');
const {
  FOLLOW_UP_LABEL,
  isFollowUpStage,
  canMoveToFollowUp,
  followUpReturnStage,
  followUpBackLabel,
  followUpPickerStages,
  dealFitsQueueScope,
  stageMeta,
} = loadLib('deal-desk/followUp');

test('Follow Up has a label and a calm slate chip, and unknown stages do not crash', () => {
  assert.equal(STAGE_META.follow_up.label, 'Follow Up');
  assert.equal(FOLLOW_UP_LABEL, 'Follow Up');
  assert.match(STAGE_META.follow_up.tone, /slate/);
  assert.equal(stageMeta('follow_up').label, 'Follow Up');
  assert.equal(stageMeta('not_a_stage').label, 'not_a_stage');
  assert.equal(isFollowUpStage('follow_up'), true);
  assert.equal(isFollowUpStage('in_fi'), false);
});

test('Move to Follow Up is offered from every status except Follow Up itself', () => {
  for (const stage of ['draft', 'submitted', 'picked_up', 'structured', 'working', 'in_fi', 'signed', 'funded', 'cancelled']) {
    assert.equal(canMoveToFollowUp({ stage }), true);
  }
  assert.equal(canMoveToFollowUp({ stage: 'follow_up' }), false);
  assert.equal(canMoveToFollowUp({ stage: 'in_fi', dead: { at: '2026-12-01' } }), false);
});

test('Back to previous status uses followUpFromStatus and falls back to a picker list', () => {
  assert.equal(followUpReturnStage({ followUpFromStatus: 'in_fi' }), 'in_fi');
  assert.equal(followUpBackLabel({ followUpFromStatus: 'working' }), 'Back to Working / Deposit');
  assert.equal(followUpReturnStage({}), null);
  assert.equal(followUpBackLabel({}), 'Back to previous status');
  assert.ok(followUpPickerStages().some((row) => row.stage === 'in_fi' && row.label === 'In F&I'));
  assert.equal(followUpPickerStages().some((row) => row.stage === 'follow_up'), false);
});

test('the queue keeps Follow Up deals on their own tab', () => {
  assert.equal(dealFitsQueueScope('follow_up', 'follow_up'), true);
  assert.equal(dealFitsQueueScope('in_fi', 'follow_up'), false);
  assert.equal(dealFitsQueueScope('follow_up', 'open'), false);
  assert.equal(dealFitsQueueScope('follow_up', 'mine'), false);
  assert.equal(dealFitsQueueScope('follow_up', 'closed'), false);
  assert.equal(dealFitsQueueScope('in_fi', 'open'), true);
});

test('workspace and queue wire the one-click Follow Up actions', () => {
  const workspace = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/DealWorkspace.tsx', import.meta.url)), 'utf8');
  const queue = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/QueueView.tsx', import.meta.url)), 'utf8');
  const parts = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/parts.tsx', import.meta.url)), 'utf8');
  assert.match(workspace, /Move to Follow Up/);
  assert.match(workspace, /changeStage\(deal\.id, 'follow_up'\)/);
  assert.match(workspace, /followUpBackLabel/);
  assert.match(workspace, /followUpPickerStages/);
  assert.match(queue, /value: 'follow_up', label: 'Follow Up'/);
  assert.match(queue, /FollowUpQueueButton/);
  assert.match(queue, /scope === 'follow_up'/);
  assert.match(parts, /STAGE_META\[stage\] \|\|/);
});
