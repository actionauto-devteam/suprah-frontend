import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

function load(nativeApp) {
  const filename = fileURLToPath(new URL('../src/lib/meet-open-room.ts', import.meta.url));
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const loaded = new Module(filename);
  loaded.require = (name) => {
    if (name === '@/lib/native-app') return { isNativeApp: () => nativeApp };
    throw new Error(`Unexpected import ${name}`);
  };
  loaded._compile(compiled, filename);
  return loaded.exports;
}

test('browser meetings use a named standalone tab, and a second click reuses that name', () => {
  const api = load(false);
  const opened = [];
  globalThis.window = {
    open(href, name) {
      opened.push({ href, name });
      return { focus() {}, closed: false };
    },
    location: { assign() {} },
  };
  api.openMeetRoom('meet-1234');
  api.openMeetRoom('MEET-1234');
  assert.deepEqual(opened, [
    { href: '/live-meet/MEET-1234', name: 'suprah-meet-MEET-1234' },
    { href: '/live-meet/MEET-1234', name: 'suprah-meet-MEET-1234' },
  ]);
});

test('the native app stays on the in-app room route', () => {
  const api = load(true);
  const pushed = [];
  globalThis.window = { open() { throw new Error('native app should not open a browser tab'); } };
  api.openMeetRoom('MEET-9999', (href) => pushed.push(href));
  assert.deepEqual(pushed, ['/crm/suprah-meet/room/MEET-9999']);
});

test('creating a meeting reserves a tab on the click, then sends that tab to the room', () => {
  const api = load(false);
  const reserved = { closed: false, location: { replace(href) { this.href = href; } }, focus() {} };
  globalThis.window = {
    open(href, name) {
      assert.equal(href, 'about:blank');
      assert.equal(name, 'suprah-meet-pending');
      return reserved;
    },
  };
  const tab = api.reserveMeetRoomTab();
  api.finishReservedMeetRoomTab(tab, 'MEET-2222');
  assert.equal(reserved.location.href, '/live-meet/MEET-2222');
});

test('the standalone meeting route is outside the public guest /meet prefix', () => {
  const auth = fs.readFileSync(new URL('../src/providers/AuthProvider.tsx', import.meta.url), 'utf8');
  const layout = fs.readFileSync(new URL('../src/app/live-meet/layout.tsx', import.meta.url), 'utf8');
  const sw = fs.readFileSync(new URL('../src/sw.ts', import.meta.url), 'utf8');
  assert.match(layout, /MeetSessionProvider/);
  assert.match(layout, /signInRedirectUrl/);
  assert.match(sw, /pathname\.startsWith\("\/live-meet"\)/);
  assert.equal('/live-meet/MEET-1'.startsWith('/meet'), false);
  assert.match(auth, /"\/meet"/);
});
