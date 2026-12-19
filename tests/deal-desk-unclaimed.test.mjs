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
  isUnclaimedDeal,
  isBotPickup,
  isPastPickupStage,
  countUnclaimedDeals,
  parseBotReviewerIds,
  configuredBotReviewerIds,
  DEFAULT_BOT_REVIEWER_IDS,
  PAST_PICKUP_STAGES,
} = loadLib('deal-desk/unclaimed');

const botId = 'bot-reviewer-1';
const human = { id: 'human-1', name: 'Desk Owner' };
const bot = { id: botId, name: 'Desk Bot Account' };
const fm = { id: 'fm-1', name: 'Finance Owner' };

test('past-pickup stages are the in-progress keys after Waiting pickup', () => {
  assert.deepEqual([...PAST_PICKUP_STAGES], [
    'picked_up',
    'processing',
    'needs_info',
    'structured',
    'ready_for_fi',
    'offered',
    'working',
    'in_fi',
  ]);
  assert.equal(isPastPickupStage('submitted'), false);
  assert.equal(isPastPickupStage('draft'), false);
  assert.equal(isPastPickupStage('signed'), false);
  assert.equal(isPastPickupStage('picked_up'), true);
});

test('Waiting pickup and closed stages are never unclaimed', () => {
  assert.equal(isUnclaimedDeal({ stage: 'submitted' }), false);
  assert.equal(isUnclaimedDeal({ stage: 'draft' }), false);
  assert.equal(isUnclaimedDeal({ stage: 'signed' }), false);
  assert.equal(isUnclaimedDeal({ stage: 'funded' }), false);
  assert.equal(isUnclaimedDeal({ stage: 'cancelled' }), false);
});

test('past pickup with no reviewer and no FM is unclaimed', () => {
  assert.equal(isUnclaimedDeal({ stage: 'picked_up' }), true);
  assert.equal(isUnclaimedDeal({ stage: 'structured', reviewer: null, financeManager: null }), true);
  assert.equal(isUnclaimedDeal({ stage: 'ready_for_fi' }), true);
  assert.equal(isUnclaimedDeal({ stage: 'working' }), true);
  assert.equal(isUnclaimedDeal({ stage: 'in_fi' }), true);
});

test('a human reviewer or any FM means the deal is claimed', () => {
  assert.equal(isUnclaimedDeal({ stage: 'picked_up', reviewer: human }), false);
  assert.equal(isUnclaimedDeal({ stage: 'structured', financeManager: fm }), false);
  assert.equal(isUnclaimedDeal({ stage: 'in_fi', reviewer: human, financeManager: fm }), false);
});

test('configured bot reviewer ids count as unclaimed when no FM is set', () => {
  const opts = { botReviewerIds: [botId] };
  assert.equal(isBotPickup({ reviewer: bot }, opts), true);
  assert.equal(isUnclaimedDeal({ stage: 'picked_up', reviewer: bot }, opts), true);
  assert.equal(isUnclaimedDeal({ stage: 'structured', reviewer: bot, financeManager: null }, opts), true);
  assert.equal(isUnclaimedDeal({ stage: 'working', reviewer: bot, financeManager: fm }, opts), false);
  assert.equal(isUnclaimedDeal({ stage: 'picked_up', reviewer: human }, opts), false);
});

test('payload bot flags mark a pickup unclaimed without a configured id', () => {
  assert.equal(isUnclaimedDeal({ stage: 'picked_up', reviewer: { ...human, isBot: true } }), true);
  assert.equal(isUnclaimedDeal({ stage: 'structured', reviewer: human, pickupSource: 'bot' }), true);
  assert.equal(isUnclaimedDeal({ stage: 'ready_for_fi', reviewer: human, pickup: { isAgent: true } }), true);
  assert.equal(isUnclaimedDeal({ stage: 'picked_up', reviewer: human, pickupActor: 'system' }), true);
});

test('dead deals stay off the unclaimed list', () => {
  assert.equal(isUnclaimedDeal({ stage: 'picked_up', dead: { at: '2026-12-19T00:00:00.000Z' } }), false);
});

test('parseBotReviewerIds splits a comma list and drops blanks', () => {
  assert.deepEqual(parseBotReviewerIds(' a, b,,a , '), ['a', 'b']);
  assert.deepEqual(parseBotReviewerIds(['x', ' y ']), ['x', 'y']);
  assert.deepEqual(parseBotReviewerIds(''), []);
});

test('countUnclaimedDeals totals across stages', () => {
  const deals = [
    { stage: 'submitted' },
    { stage: 'picked_up' },
    { stage: 'structured', reviewer: human },
    { stage: 'ready_for_fi', reviewer: bot },
    { stage: 'in_fi', financeManager: fm },
  ];
  assert.equal(countUnclaimedDeals(deals, { botReviewerIds: [botId] }), 2);
});

test('default automated desk-bot pickup reviewer IDs apply when env is unset', () => {
  assert.deepEqual([...DEFAULT_BOT_REVIEWER_IDS], [
    '69da55c3af11cf0737a9b4e9',
    '69dd184dfd6a799036680f4f',
  ]);
  assert.deepEqual(configuredBotReviewerIds(undefined), [...DEFAULT_BOT_REVIEWER_IDS]);
  assert.deepEqual(configuredBotReviewerIds(''), [...DEFAULT_BOT_REVIEWER_IDS]);
  assert.deepEqual(configuredBotReviewerIds('   '), [...DEFAULT_BOT_REVIEWER_IDS]);
  for (const id of DEFAULT_BOT_REVIEWER_IDS) {
    assert.equal(isBotPickup({ reviewer: { id, name: 'Desk reviewer' } }, { botReviewerIds: configuredBotReviewerIds(undefined) }), true);
    assert.equal(isUnclaimedDeal({ stage: 'picked_up', reviewer: { id, name: 'Desk reviewer' } }, { botReviewerIds: configuredBotReviewerIds(undefined) }), true);
  }
  assert.equal(isUnclaimedDeal({ stage: 'picked_up', reviewer: human }, { botReviewerIds: configuredBotReviewerIds(undefined) }), false);
});

test('env override replaces the default bot reviewer ids, and none/off clears them', () => {
  assert.deepEqual(configuredBotReviewerIds('override-a, override-b'), ['override-a', 'override-b']);
  assert.equal(
    isUnclaimedDeal(
      { stage: 'structured', reviewer: { id: 'override-a', name: 'Desk reviewer' } },
      { botReviewerIds: configuredBotReviewerIds('override-a, override-b') },
    ),
    true,
  );
  assert.equal(
    isUnclaimedDeal(
      { stage: 'structured', reviewer: { id: DEFAULT_BOT_REVIEWER_IDS[0], name: 'Desk reviewer' } },
      { botReviewerIds: configuredBotReviewerIds('override-a') },
    ),
    false,
  );
  assert.deepEqual(configuredBotReviewerIds('none'), []);
  assert.deepEqual(configuredBotReviewerIds('OFF'), []);
  assert.equal(
    isUnclaimedDeal(
      { stage: 'picked_up', reviewer: { id: DEFAULT_BOT_REVIEWER_IDS[0], name: 'Desk reviewer' } },
      { botReviewerIds: configuredBotReviewerIds('none') },
    ),
    false,
  );
  assert.equal(
    isUnclaimedDeal(
      { stage: 'picked_up', reviewer: { id: DEFAULT_BOT_REVIEWER_IDS[1], name: 'Desk reviewer' } },
      { botReviewerIds: configuredBotReviewerIds('off') },
    ),
    false,
  );
});
