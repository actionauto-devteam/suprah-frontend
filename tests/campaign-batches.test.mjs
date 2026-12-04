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
  const require = (id) => (id.startsWith('@/lib/') ? loadLib(id.slice('@/lib/'.length)) : {});
  new Function('exports', 'require', 'module', outputText)(cjs.exports, require, cjs);
  return cjs.exports;
}

const batches = loadLib('campaign-batches');
const plain = (text) => text.replace(/[  ]/g, ' ');
const thursdayMorning = new Date('2026-12-03T17:00:00.000Z');

test('batch count is one per 500 leads', () => {
  assert.equal(batches.batchCountFor(0), 1);
  assert.equal(batches.batchCountFor(500), 1);
  assert.equal(batches.batchCountFor(501), 2);
  assert.equal(batches.batchCountFor(2221), 5);
  assert.equal(batches.batchCountFor(5000), 10);
});

test('2,221 leads on Thursday Dec 3 finish on Monday Dec 7', () => {
  assert.equal(
    plain(batches.batchPlanText(2221, thursdayMorning)),
    '2,221 leads: 5 batches of up to 500, one a day. Last batch goes out Mon, Dec 7.',
  );
});

test('500 leads or fewer go out in one send with no batch text', () => {
  assert.equal(batches.batchPlanText(500, thursdayMorning), '');
  assert.equal(batches.batchPlanText(12, thursdayMorning), '');
});

test('a start at 8:30 PM Mountain begins the next day', () => {
  const lateEvening = new Date('2026-12-04T03:30:00.000Z');
  assert.equal(
    plain(batches.batchPlanText(1000, lateEvening)),
    '1,000 leads: 2 batches of up to 500, one a day. Last batch goes out Sat, Dec 5.',
  );
  const sevenFiftyNine = new Date('2026-12-04T02:59:00.000Z');
  assert.match(plain(batches.batchPlanText(1000, sevenFiftyNine)), /Last batch goes out Sat, Dec 5\.$/);
});

test('the first batch has to finish before 8 PM, at the sending speed the server uses', () => {
  const sevenPm = new Date('2026-12-04T02:00:00.000Z');
  assert.match(plain(batches.batchPlanText(1000, sevenPm)), /Last batch goes out Fri, Dec 4\.$/);
  const sevenThirtyFour = new Date('2026-12-04T02:34:40.000Z');
  assert.match(plain(batches.batchPlanText(1000, sevenThirtyFour)), /Last batch goes out Fri, Dec 4\.$/);
  const sevenThirtyFive = new Date('2026-12-04T02:35:10.000Z');
  assert.match(plain(batches.batchPlanText(1000, sevenThirtyFive)), /Last batch goes out Sat, Dec 5\.$/);
  const sevenThirtyFiveSharp = new Date('2026-12-04T02:35:00.000Z');
  assert.match(plain(batches.batchPlanText(1000, sevenThirtyFiveSharp)), /Last batch goes out Fri, Dec 4\.$/);
  assert.match(plain(batches.batchPlanText(1000, sevenPm, { sendsPerMinute: 5 })), /Last batch goes out Sat, Dec 5\.$/);
  assert.match(plain(batches.batchPlanText(1000, sevenThirtyFive, { sendsPerMinute: 100 })), /Last batch goes out Fri, Dec 4\.$/);
  const earlyMorning = new Date('2026-12-03T13:30:00.000Z');
  assert.match(plain(batches.batchPlanText(1000, earlyMorning)), /Last batch goes out Fri, Dec 4\.$/);
});

test('the plan says how many repeated numbers or emails were skipped', () => {
  assert.equal(
    plain(batches.batchPlanText(1214, thursdayMorning, { repeated: 20, contact: 'phone' })),
    '1,214 leads after skipping 20 repeated phone numbers: 3 batches of up to 500, one a day. Last batch goes out Sat, Dec 5.',
  );
  assert.equal(
    plain(batches.batchPlanText(990, thursdayMorning, { repeated: 1, contact: 'email' })),
    '990 leads after skipping 1 repeated email address: 2 batches of up to 500, one a day. Last batch goes out Fri, Dec 4.',
  );
  assert.equal(
    plain(batches.batchPlanText(1234, thursdayMorning, { repeated: 0, contact: 'email' })),
    '1,234 leads: 3 batches of up to 500, one a day. Last batch goes out Sat, Dec 5.',
  );
});

test('the confirm text uses the real number of leads and says how many repeats were skipped', () => {
  assert.equal(batches.repeatedNote(20, 'phone'), '20 repeated phone numbers');
  assert.equal(batches.repeatedNote(1, 'email'), '1 repeated email address');
  assert.equal(batches.repeatedNote(0, 'phone'), '');
  assert.equal(batches.repeatedNote(undefined), '');
  assert.equal(
    plain(batches.batchConfirmText(1214, thursdayMorning, false, 'text', { skipped: batches.repeatedNote(20, 'phone') })),
    "This will text 1,214 leads (20 repeated phone numbers skipped) in 3 batches of up to 500, one a day, starting now. Last batch goes out Sat, Dec 5. You can cancel anytime to stop the batches that haven't gone out yet.",
  );
  const sevenThirtyFive = new Date('2026-12-04T02:35:10.000Z');
  assert.match(plain(batches.batchConfirmText(1000, sevenThirtyFive, false, 'text', { sendsPerMinute: 100 })), /Last batch goes out Fri, Dec 4\./);
  assert.match(plain(batches.batchConfirmText(1000, sevenThirtyFive, false, 'text')), /Last batch goes out Sat, Dec 5\./);
});

test('the audience count reader keeps the numbers safe', () => {
  assert.deepEqual(batches.readAudienceCount({ count: 1234, recipients: 1214, sendsPerMinute: 30 }), { count: 1234, recipients: 1214, sendsPerMinute: 30 });
  assert.deepEqual(batches.readAudienceCount({ count: 1234 }), { count: 1234, recipients: 1234, sendsPerMinute: 20 });
  assert.deepEqual(batches.readAudienceCount({ count: 10, recipients: 50, sendsPerMinute: 0 }), { count: 10, recipients: 10, sendsPerMinute: 20 });
  assert.equal(batches.readAudienceCount({ count: '12' }), null);
  assert.equal(batches.readAudienceCount(null), null);
});

test('the days still count right across the spring time change', () => {
  const saturday = new Date('2027-03-13T17:00:00.000Z');
  assert.match(plain(batches.batchPlanText(1500, saturday)), /3 batches .* Last batch goes out Mon, Mar 15\.$/);
});

test('more than 5,000 leads is over the cap', () => {
  assert.equal(batches.isOverCampaignMax(5001), true);
  assert.equal(batches.isOverCampaignMax(5000), false);
  assert.equal(batches.isOverCampaignMax(null), false);
  assert.equal(
    batches.overMaxText(7412),
    'This audience has 7,412 leads. One campaign can reach up to 5,000 leads (10 batches of 500, one a day). Narrow your status filter before sending.',
  );
});

test('the confirm text says when it starts and when the last batch goes', () => {
  assert.equal(
    plain(batches.batchConfirmText(2221, thursdayMorning, false, 'text')),
    "This will text 2,221 leads in 5 batches of up to 500, one a day, starting now. Last batch goes out Mon, Dec 7. You can cancel anytime to stop the batches that haven't gone out yet.",
  );
  const fridayTen = new Date('2026-12-04T17:00:00.000Z');
  assert.equal(
    plain(batches.batchConfirmText(2221, fridayTen, true, 'email')),
    "This will email 2,221 leads in 5 batches of up to 500, one a day, starting Fri, Dec 4 at 10:00 AM Mountain Time. Last batch goes out Tue, Dec 8. You can cancel anytime to stop the batches that haven't gone out yet.",
  );
});

test('outside 9 AM to 8 PM the confirm text says when sending really starts', () => {
  const nineFifteenPm = new Date('2026-12-04T04:15:00.000Z');
  assert.equal(
    plain(batches.batchConfirmText(2221, nineFifteenPm, false, 'text')),
    "This will text 2,221 leads in 5 batches of up to 500, one a day, starting Fri, Dec 4 at 9:00 AM Mountain Time (campaigns only go out 9 AM to 8 PM). Last batch goes out Tue, Dec 8. You can cancel anytime to stop the batches that haven't gone out yet.",
  );
  const sixThirtyAm = new Date('2026-12-03T13:30:00.000Z');
  assert.match(
    plain(batches.batchConfirmText(1000, sixThirtyAm, false, 'text')),
    /starting Thu, Dec 3 at 9:00 AM Mountain Time \(campaigns only go out 9 AM to 8 PM\)\. Last batch goes out Fri, Dec 4\./,
  );
  const fridayNinePm = new Date('2026-12-05T04:00:00.000Z');
  assert.match(
    plain(batches.batchConfirmText(2221, fridayNinePm, true, 'email')),
    /starting Sat, Dec 5 at 9:00 AM Mountain Time \(campaigns only go out 9 AM to 8 PM\)\. Last batch goes out Wed, Dec 9\./,
  );
  const halfMinuteBeforeEight = new Date('2026-12-04T02:59:30.000Z');
  assert.match(
    plain(batches.batchConfirmText(1000, halfMinuteBeforeEight, false, 'text')),
    /starting Fri, Dec 4 at 9:00 AM Mountain Time \(campaigns only go out 9 AM to 8 PM\)\. Last batch goes out Sat, Dec 5\./,
  );
  assert.equal(batches.firstSendTime(thursdayMorning).getTime(), thursdayMorning.getTime());
  assert.equal(batches.firstSendTime(nineFifteenPm).toISOString(), '2026-12-04T16:00:00.000Z');
  assert.equal(batches.firstSendTime(new Date('2026-12-04T06:59:30.000Z')).toISOString(), '2026-12-04T16:00:00.000Z');
});

test('campaign rows say where the batches are', () => {
  const base = { totalRecipients: 2221, sentCount: 500, failedCount: 0, skippedCount: 0, batchCount: 5, currentBatch: 1 };
  const now = new Date('2026-12-03T20:00:00.000Z');
  assert.equal(
    plain(batches.campaignBatchLine({ ...base, status: 'sending', nextBatchAt: '2026-12-04T16:00:00.000Z' }, now)),
    'Batch 1 of 5 sent. Next batch: Fri, Dec 4 at 9:00 AM (Mountain Time).',
  );
  assert.equal(batches.campaignBatchLine({ ...base, status: 'sending', currentBatch: 2 }, now), 'Sending batch 2 of 5.');
  assert.equal(batches.campaignBatchLine({ ...base, status: 'sending', nextBatchAt: '2026-12-03T16:00:00.000Z' }, now), 'Sending batch 2 of 5.');
  assert.equal(batches.campaignBatchLine({ ...base, status: 'completed', sentCount: 2221, currentBatch: 5 }, now), 'Sent in 5 batches.');
  assert.equal(batches.campaignBatchLine({ ...base, status: 'cancelled' }, now), 'Cancelled. 1,721 leads did not get it.');
  assert.equal(
    batches.campaignBatchLine({ ...base, status: 'cancelled', failedCount: 2, skippedCount: 21, uncertainCount: 1 }, now),
    'Cancelled. 1,697 leads did not get it.',
  );
  assert.equal(batches.campaignBatchLine({ ...base, status: 'cancelled', sentCount: 2221 }, now), 'Cancelled.');
  assert.equal(batches.campaignBatchLine({ ...base, status: 'queued', sentCount: 0 }, now), '5 batches of up to 500, one a day.');
  assert.equal(batches.campaignBatchLine({ ...base, status: 'sending', batchCount: 1 }, now), '');
  assert.equal(batches.campaignBatchLine({ ...base, status: 'sending', batchCount: undefined }, now), '');
  assert.equal(batches.isBatchedCampaign({ batchCount: 5 }), true);
  assert.equal(batches.isBatchedCampaign({}), false);
});
