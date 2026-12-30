import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

function loadLib(name) {
  const filename = fileURLToPath(new URL('../src/' + name, import.meta.url));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}

const read = (rel) => fs.readFileSync(fileURLToPath(new URL('../src/' + rel, import.meta.url)), 'utf8');
const { mergeMessages, reconcileMessage } = loadLib('components/supraspace/messages/message-state.ts');

test('a send that starts before history loads still keeps the optimistic bubble', () => {
  const optimistic = { _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', content: 'hello', createdAt: '2026-12-29T01:10:00.000Z' };
  const history = [{ _id: 'bbbbbbbbbbbbbbbbbbbbbbbb', content: 'earlier', createdAt: '2026-12-29T01:00:00.000Z' }];
  const merged = mergeMessages([optimistic], history);
  assert.equal(merged.some((message) => message._id === optimistic._id), true);
  const confirmed = reconcileMessage(merged, { ...optimistic, content: 'hello' });
  assert.equal(confirmed.filter((message) => message._id === optimistic._id).length, 1);
});

test('the chat send path keeps local messages even when the conversation was not loaded yet', () => {
  const page = read('app/(chat)/supraspace/page.tsx');
  assert.match(page, /setMsgs\(p => \{\n      const ex = p\[conversationId\] \|\| \[\];\n      const next = reconcileMessage\(ex, message\);/);
  assert.doesNotMatch(page, /const alreadyLoaded = conversationId in msgsRef\.current;\n    if \(alreadyLoaded\) \{\n      setMsgs/);
  assert.match(page, /if \(!ex\.some\(m => m\._id === tempId\)\) return \{ \.\.\.p, \[conversationId\]: reconcileMessage\(ex, message\) \}/);
});

test('failed sends stay visible with Retry when the optimistic bubble is missing', () => {
  const page = read('app/(chat)/supraspace/page.tsx');
  assert.match(page, /failedSends\.filter\(item => item\.conversationId === activeId && \(!item\.optimisticMessageId \|\| !\(msgs\[activeId\] \|\| \[\]\)\.some\(message => message\._id === item\.optimisticMessageId\)\)\)/);
  assert.match(page, /showUploadNotice\('error', failureMessage\)/);
  assert.match(page, /Sign in again to send this message/);
  assert.match(page, /You left this channel, so messages can’t be sent/);
});

test('popup sends surface a visible error instead of swallowing the failure', () => {
  const popup = read('components/supraspace/ChatPopupManager.tsx');
  assert.match(popup, /toast\.error\(getSupraSpaceDeliveryFailureMessage\(error, 'message'\)\)/);
  assert.doesNotMatch(popup, /catch \{ \/\* ignored \*\/ \}/);
  assert.match(popup, /Retry/);
});
