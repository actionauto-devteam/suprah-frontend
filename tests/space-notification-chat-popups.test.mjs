import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));

function load(file, dependencies = {}) {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  const require = (specifier) => {
    if (specifier in dependencies) return dependencies[specifier];
    throw new Error(`Unexpected import: ${specifier}`);
  };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, require, cjs);
  return cjs.exports;
}

const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const routing = load(path.join(SRC, 'lib/supraspace-routing.ts'));
const popup = load(path.join(SRC, 'lib/space-notification-popup.ts'), {
  '@/lib/supraspace-routing': routing,
});

const conversationId = '64b7f0c2a1b2c3d4e5f60718';

test('a Suprah Space message notification exposes its conversation id', () => {
  assert.equal(
    popup.getSpaceNotificationConversationId({
      type: 'crm_message',
      metadata: { conversationId },
    }),
    conversationId,
  );
  assert.equal(
    popup.getSpaceNotificationConversationId({
      type: 'crm_message',
      metadata: { conversationId: ` ${conversationId} ` },
    }),
    conversationId,
  );
});

test('other notifications and Space notices without a chat id stay on their current path', () => {
  assert.equal(popup.getSpaceNotificationConversationId({ type: 'new_lead', metadata: { conversationId } }), null);
  assert.equal(popup.getSpaceNotificationConversationId({ type: 'crm_message', metadata: {} }), null);
  assert.equal(popup.getSpaceNotificationConversationId({ type: 'crm_message', metadata: { conversationId: 'not-an-id' } }), null);
  assert.equal(popup.getSpaceNotificationConversationId({ type: 'deal_desk_message', metadata: { conversationId } }), null);
});

test('the bottom chat dock opens on a wide dashboard page and falls back elsewhere', () => {
  assert.equal(popup.canOpenSpaceChatPopup({ pathname: '/crm/leads', viewportWidth: 1280, hasMessenger: true }), true);
  assert.equal(popup.canOpenSpaceChatPopup({ pathname: '/inventory', viewportWidth: 900, hasMessenger: true }), true);
  assert.equal(popup.canOpenSpaceChatPopup({ pathname: '/crm/leads', viewportWidth: 767, hasMessenger: true }), false);
  assert.equal(popup.canOpenSpaceChatPopup({ pathname: '/crm/supra-space', viewportWidth: 1280, hasMessenger: true }), false);
  assert.equal(popup.canOpenSpaceChatPopup({ pathname: '/supraspace', viewportWidth: 1280, hasMessenger: true }), false);
  assert.equal(popup.canOpenSpaceChatPopup({ pathname: '/crm/leads', viewportWidth: 1280, hasMessenger: false }), false);
});

test('the top notifications drawer opens Space chats in the existing popup dock', () => {
  const drawer = read('components/notifications/NotificationDrawer.tsx');
  assert.match(drawer, /useOpenSpaceNotificationChat/);
  assert.match(drawer, /onClick=\{source === 'general' \? handleGeneralClick : handleCrmClick\}/);
  assert.match(drawer, /if \(!openSpaceNotificationChat\(notification\)\) return false;/);
  assert.match(drawer, /onClose\(\);\s*return true;/);
});

test('the notifications inbox uses the same Space popup path', () => {
  const page = read('components/notifications/NotificationPage.tsx');
  assert.match(page, /useOpenSpaceNotificationChat/);
  assert.match(page, /if \(openSpaceNotificationChat\(notification\)\) return true;/);
});

test('opening a Space notification loads that chat and reuses an already-open window', () => {
  const context = read('context/SupraSpaceMessengerContext.tsx');
  assert.match(context, /openSpaceChatPopup/);
  assert.match(context, /includeConversationId: convId/);
  assert.match(context, /if \(prev\.includes\(convId\)\)/);
  assert.match(context, /openChatsRef\.current\.includes\(conversation\._id\)/);
  const hook = read('hooks/useOpenSpaceNotificationChat.ts');
  assert.match(hook, /messenger!\.openSpaceChatPopup\(conversationId\)/);
  assert.match(hook, /getNotificationRoute\(notification, pathname\)/);
});

test('the existing chat dock still closes, minimizes, and stacks several windows', () => {
  const manager = read('components/supraspace/ChatPopupManager.tsx');
  assert.match(manager, /title="Close"/);
  assert.match(manager, /title="Minimize"/);
  assert.match(manager, /onToggleMinimize/);
  assert.match(manager, /MAX_VISIBLE_POPUPS = 3/);
  assert.match(manager, /if \(isMobile\) return null;/);
  assert.match(manager, /if \(pathname === '\/crm\/supra-space'\) return null;/);
});
