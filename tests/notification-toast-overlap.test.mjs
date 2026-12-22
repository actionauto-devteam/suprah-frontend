import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

// The floating toast stack must not cover the open Notifications panel
// (title, tabs, close). Hide the stack while the panel is open, keep any
// leftover toast under the panel, and restore undismissed toasts on close.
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
  NOTIFICATION_DRAWER_ID,
  NOTIFICATION_DRAWER_Z_INDEX,
  NOTIFICATION_DRAWER_MOBILE_Z_INDEX,
  TOAST_DECK_Z_INDEX,
  TOAST_DECK_Z_INDEX_BEHIND_DRAWER,
  isNotificationDrawerOpen,
  markNotificationDrawerOpen,
  toastDeckZIndex,
} = load(path.join(SRC, 'lib/notification-drawer-open'));

function fakeDocument({ marked = false, drawerMounted = false } = {}) {
  const dataset = {};
  if (marked) dataset.notificationDrawer = 'open';
  return {
    documentElement: { dataset },
    getElementById: (id) => (drawerMounted && id === NOTIFICATION_DRAWER_ID ? { id } : null),
  };
}

test('the Notifications panel is closed until it is marked open or mounted', () => {
  assert.equal(isNotificationDrawerOpen(undefined), false);
  assert.equal(isNotificationDrawerOpen(fakeDocument()), false);
  assert.equal(isNotificationDrawerOpen(fakeDocument({ marked: true })), true);
  assert.equal(isNotificationDrawerOpen(fakeDocument({ drawerMounted: true })), true);
});

test('opening and closing the panel updates the shared open flag', () => {
  const doc = fakeDocument();
  markNotificationDrawerOpen(true, doc);
  assert.equal(doc.documentElement.dataset.notificationDrawer, 'open');
  assert.equal(isNotificationDrawerOpen(doc), true);
  markNotificationDrawerOpen(false, doc);
  assert.equal(doc.documentElement.dataset.notificationDrawer, undefined);
  assert.equal(isNotificationDrawerOpen(doc), false);
});

test('an open Notifications panel sits above any leftover toast, and the toast stays above the header', () => {
  assert.equal(toastDeckZIndex(false), TOAST_DECK_Z_INDEX);
  assert.equal(toastDeckZIndex(true), TOAST_DECK_Z_INDEX_BEHIND_DRAWER);
  assert.ok(TOAST_DECK_Z_INDEX_BEHIND_DRAWER > 40, 'toast stays above the sticky header');
  assert.ok(NOTIFICATION_DRAWER_Z_INDEX > TOAST_DECK_Z_INDEX_BEHIND_DRAWER);
  assert.ok(NOTIFICATION_DRAWER_MOBILE_Z_INDEX > TOAST_DECK_Z_INDEX_BEHIND_DRAWER);
  assert.ok(TOAST_DECK_Z_INDEX > NOTIFICATION_DRAWER_Z_INDEX, 'closed-panel toasts still sit above other chrome');
});

test('the header drawer marks the Notifications panel open, and the toast stack hides while it is', () => {
  const drawer = fs.readFileSync(path.join(SRC, 'components/layout/HeaderDrawer.tsx'), 'utf8');
  const deck = fs.readFileSync(path.join(SRC, 'components/ui/toast-deck.tsx'), 'utf8');
  const helper = fs.readFileSync(path.join(SRC, 'lib/notification-drawer-open.ts'), 'utf8');

  assert.match(drawer, /markNotificationDrawerOpen\(open && desktop !== null\)/);
  assert.match(drawer, /id !== NOTIFICATION_DRAWER_ID/);
  assert.match(drawer, /useLayoutEffect|useBrowserLayoutEffect/);
  assert.match(drawer, /z-\[70\]/);
  assert.match(drawer, /z-\[80\]/);

  assert.match(deck, /subscribeNotificationDrawerOpen\(setNotificationDrawerOpen\)/);
  assert.match(deck, /if \(notificationDrawerOpen\) return null/);
  assert.match(deck, /zIndex: toastDeckZIndex\(notificationDrawerOpen\)/);
  assert.match(deck, /if \(interacting \|\| pageHidden \|\| notificationDrawerOpen\) return/);
  assert.doesNotMatch(deck, /z-\[999999999\]/);

  const css = fs.readFileSync(path.join(SRC, 'app/globals.css'), 'utf8');
  assert.match(css, /html\[data-notification-drawer="open"\] \[data-toast-deck\]/);
  assert.match(css, /visibility:\s*hidden/);

  assert.match(helper, /data-notification-drawer/);
  assert.equal(NOTIFICATION_DRAWER_ID, 'notification-drawer');
});
