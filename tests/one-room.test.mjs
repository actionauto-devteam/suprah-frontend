import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

// Loads a src/lib TypeScript file the same way the other tests do.
function loadLib(name) {
  const filename = fileURLToPath(new URL(`../src/lib/${name}.ts`, import.meta.url));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}

const { chooseFiles, detailParts, paymentState, splitMentions } = loadLib('one-room');
const mentioned = (text, names) => splitMentions(text, names).map((part) => part.name).filter(Boolean);

test('One Room: only the people named with @ are mentioned (2026-12-04)', () => {
  const team = ['Ann', 'Ann Lee', 'J.R. (Lot)', 'José'];
  assert.deepEqual(mentioned('@Ann Lee can you wash it?', team), ['Ann Lee']);
  assert.deepEqual(mentioned('Thanks @Ann, and @José!', team), ['Ann', 'José']);
  assert.deepEqual(mentioned('@J.R. (Lot) the keys are inside', team), ['J.R. (Lot)']);
  assert.deepEqual(mentioned('@Anna is the customer. Ann knows her.', team), []);
  assert.deepEqual(mentioned('@Ann', []), []);
});

test('One Room: a message keeps all of its text', () => {
  const text = 'Hi @Ann Lee,\nthe truck (A123) is ready. @Ann';
  assert.equal(splitMentions(text, ['Ann', 'Ann Lee']).map((part) => part.text).join(''), text);
  assert.equal(splitMentions(text, []).map((part) => part.text).join(''), text);
});

test('One Room: files over the limits are left out, and the person is told why', () => {
  const file = (name, megabytes = 1) => ({ name, size: megabytes * 1024 * 1024 });
  const chosen = (added, ...files) => {
    const { files: accepted, problem } = chooseFiles(added, files);
    return [accepted.map((entry) => entry.name), problem];
  };
  assert.deepEqual(chosen([], file('Front.JPG'), file('walkaround.mov', 25)), [['Front.JPG', 'walkaround.mov'], null]);
  assert.deepEqual(chosen([], file('a.jpg'), file('long.mp4', 26)), [['a.jpg'], 'long.mp4 is larger than 25 MB. Choose a smaller file.']);
  assert.match(chosen([], file('setup.exe'))[1], /^setup[.]exe can't be sent here/);
  assert.match(chosen([1, 2, 3, 4].map((n) => file(String(n))), file('5.jpg'), file('6.jpg'))[1], /up to 5 files/);
  // The server refuses more than 50 MB in one go.
  assert.deepEqual(chosen([file('a.mp4', 24)], file('b.mp4', 24)), [[], 'These files are too large to send together. Send some of them in another message.']);
});

test('One Room: the side panel button names only what this person can see there (2026-12-08)', () => {
  const title = (features, finance) => detailParts({ features, finance }).join('/');
  assert.equal(title(['crm', 'lot', 'dealDesk'], true), 'Visits/Deals/Payments');
  assert.equal(title(['crm'], false), 'Visits/Deals');
  assert.equal(title(['dealDesk'], undefined), 'Visits/Deals');
  assert.equal(title(['lot'], false), 'Visits');
  assert.equal(title(['lot'], true), 'Visits/Payments');
});

test('One Room: payments say where they stand in plain words, like SuprahPay counts them', () => {
  const state = (status, extra = {}) => paymentState({ status, refundedAmount: 0, disputeStatus: null, ...extra });
  assert.deepEqual(state('pending'), { label: 'Awaiting payment', tone: 'waiting' });
  assert.deepEqual(state('succeeded'), { label: 'Paid', tone: 'paid' });
  assert.deepEqual(state('succeeded', { refundedAmount: 50 }), { label: 'Partly refunded', tone: 'closed' });
  assert.deepEqual(state('refunded', { refundedAmount: 500 }), { label: 'Refunded', tone: 'closed' });
  assert.deepEqual(state('succeeded', { disputeStatus: 'open' }), { label: 'Disputed', tone: 'waiting' });
  assert.deepEqual(state('succeeded', { disputeStatus: 'lost' }), { label: 'Dispute lost', tone: 'problem' });
  assert.deepEqual(state('succeeded', { disputeStatus: 'won' }), { label: 'Paid', tone: 'paid' });
  assert.deepEqual(state('failed'), { label: 'Failed', tone: 'problem' });
  assert.deepEqual(state('cancelled'), { label: 'Cancelled', tone: 'closed' });
  assert.deepEqual(state('on_hold'), { label: 'On_hold', tone: 'closed' });
});
