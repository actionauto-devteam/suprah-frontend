import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

// One toast card at a time with a switch button (2026-11-13).
const SRC = fileURLToPath(new URL('../src/', import.meta.url));
function load(file) {
  const { outputText } = ts.transpileModule(fs.readFileSync(`${file}.ts`, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}
const {
  DEFAULT_TOAST_LIFETIME,
  WAITING_LIFETIME,
  clearableToasts,
  countingDownIds,
  deckIndexAfterChange,
  deckPositionLabel,
  deckSwitchLabel,
  nextDeckIndex,
  swipeAxis,
  swipeCloses,
  swipeShift,
  toastLifetime,
  waitingLifetime,
} = load(path.join(SRC, 'lib/toast-deck'));

test('the switch goes 1 → 2 → 3 → back to 1, and so on', () => {
  const seen = [];
  let index = 0;
  for (let click = 0; click < 5; click += 1) {
    index = nextDeckIndex(index, 3);
    seen.push(deckPositionLabel(index, 3));
  }
  assert.deepEqual(seen, ['2 of 3', '3 of 3', '1 of 3', '2 of 3', '3 of 3']);
  assert.equal(nextDeckIndex(0, 1), 0);
  assert.equal(nextDeckIndex(0, 0), 0);
});

test('a toast that just arrived shows at once', () => {
  // Toasts are listed newest first.
  assert.equal(deckIndexAfterChange(['b', 'a'], ['c', 'b', 'a'], 'a', 1), 0);
  assert.equal(deckIndexAfterChange([], ['a'], null, 0), 0);
});

test('the toast on show stays on show while others come and go', () => {
  // An update to another toast, or another toast closing, keeps it.
  assert.equal(deckIndexAfterChange(['c', 'b', 'a'], ['c', 'b', 'a'], 'b', 1), 1);
  assert.equal(deckIndexAfterChange(['c', 'b', 'a'], ['b', 'a'], 'a', 2), 1);
});

test('when the toast on show closes, the one that took its place shows', () => {
  assert.equal(deckIndexAfterChange(['c', 'b', 'a'], ['c', 'a'], 'b', 1), 1);
  assert.equal(deckIndexAfterChange(['c', 'b', 'a'], ['c', 'b'], 'a', 2), 1);
  assert.equal(deckIndexAfterChange(['a'], [], 'a', 0), 0);
});

test('loading toasts stay until they are updated; others use their own time or the default', () => {
  assert.equal(toastLifetime({ type: 'loading' }), Infinity);
  assert.equal(toastLifetime({ type: 'success', duration: 6500 }), 6500);
  assert.equal(toastLifetime({ type: 'success' }), DEFAULT_TOAST_LIFETIME);
  assert.equal(toastLifetime({ type: 'error' }, 9000), 9000);
  assert.equal(DEFAULT_TOAST_LIFETIME, 4000);
});

test('screen readers hear where they are and what the button does', () => {
  assert.equal(deckSwitchLabel(0, 3), 'Message 1 of 3. Show message 2.');
  assert.equal(deckSwitchLabel(2, 3), 'Message 3 of 3. Show message 1.');
});

test('the app Toaster draws the one-card deck; screens keep calling toast()', () => {
  const toaster = fs.readFileSync(path.join(SRC, 'components/ui/sonner.tsx'), 'utf8');
  assert.match(toaster, /<ToastDeck\b/);
  assert.doesNotMatch(toaster, /<Sonner\b/);
  assert.match(toaster, /--suprah-status-banner-h/);
  const deck = fs.readFileSync(path.join(SRC, 'components/ui/toast-deck.tsx'), 'utf8');
  assert.match(deck, /const \{ toasts \} = useSonner\(\)/);
  assert.match(deck, /count > 1 \? \(/);
  assert.match(deck, /aria-label=\{deckSwitchLabel\(index, count\)\}/);
  // Pointing at the card pauses the countdown; which toasts count down comes from countingDownIds.
  assert.match(deck, /if \(interacting \|\| pageHidden \|\| notificationDrawerOpen\) return/);
  assert.match(deck, /countingDownIds\(toasts, index, duration\)/);
});

test('only the toast on screen counts down', () => {
  const list = [{ id: 'c', type: 'success' }, { id: 'b', type: 'error' }, { id: 'a', type: 'info' }];
  assert.deepEqual(countingDownIds(list, 0), ['c']);
  assert.deepEqual(countingDownIds(list, 2), ['a']);
  assert.deepEqual(countingDownIds([], 0), []);
});

test('while the toast on screen is loading, the waiting ones count down and close on their own', () => {
  const list = [{ id: 'up', type: 'loading' }, { id: 'saved', type: 'success' }, { id: 'prep', type: 'loading' }, { id: 'err', type: 'error' }];
  assert.deepEqual(countingDownIds(list, 0), ['saved', 'err']);
  // Looking at a waiting toast: only that one counts down.
  assert.deepEqual(countingDownIds(list, 1), ['saved']);
});

test('waiting toasts close by themselves, and never before their own time', () => {
  assert.equal(WAITING_LIFETIME, 30000);
  assert.equal(waitingLifetime({ type: 'success' }), WAITING_LIFETIME);
  assert.equal(waitingLifetime({ type: 'info', duration: 60000 }), 60000);
  assert.equal(waitingLifetime({ type: 'loading' }), Infinity);
});

test('"Clear all" leaves what is still loading or can not be closed', () => {
  const list = [{ id: 'a' }, { id: 'up', type: 'loading' }, { id: 'stay', dismissible: false }, { id: 'b', type: 'error' }];
  assert.deepEqual(clearableToasts(list).map((toast) => toast.id), ['a', 'b']);
});

test('a swipe closes a toast sideways or towards its edge of the screen; a tap that slips does not', () => {
  const closes = (dx, dy, edge = 'top') => {
    const axis = swipeAxis(dx, dy);
    return axis !== null && swipeCloses(axis, swipeShift(axis, dx, dy, edge));
  };
  assert.equal(swipeAxis(3, -6), null);
  assert.equal(closes(0, -45), true);
  assert.equal(closes(-90, 10), true);
  assert.equal(closes(90, 0), true);
  // Not far enough, or away from the edge the toasts sit at.
  assert.equal(closes(40, 0), false);
  assert.equal(closes(0, -20), false);
  assert.equal(closes(0, 90), false);
  assert.equal(closes(0, 45, 'bottom'), true);
  assert.equal(closes(0, -45, 'bottom'), false);
});
