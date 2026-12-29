import { test, afterEach } from 'node:test';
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
  const requireLib = (specifier) => loadLib(specifier.replace(/^@\/lib\//, ''));
  new Function('exports', 'require', 'module', outputText)(cjs.exports, requireLib, cjs);
  return cjs.exports;
}

const disclosure = loadLib('native-location-disclosure');
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
const store = new Map();

function installWindow(userAgent) {
  globalThis.window = globalThis;
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent },
    configurable: true,
  });
}

afterEach(() => {
  store.clear();
  disclosure.resolveNativeLocationDisclosure(false);
  delete globalThis.window;
  delete globalThis.localStorage;
  if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
});

test('the website never asks for the native disclosure', async () => {
  installWindow('Mozilla/5.0');
  assert.equal(await disclosure.requestNativeLocationDisclosure('user-1'), true);
});

test('native disclosure copy meets Play wording and names who can see location', () => {
  const text = disclosure.nativeLocationDisclosureParagraphs().join(' ');
  assert.match(text, /location data/);
  assert.match(text, /even when the app is closed or not in use/);
  assert.match(text, /TimeProof/);
  assert.match(text, /driver dispatch/);
  assert.match(text, /Who can see it/);
  assert.match(text, /Accept/);
  assert.match(text, /Not now/);
});

test('acceptance is remembered per user on that device', async () => {
  installWindow('Mozilla/5.0 SuprahiOSApp');
  disclosure.setNativeLocationDisclosureUser('driver-9');
  const first = disclosure.requestNativeLocationDisclosure('driver-9');
  disclosure.resolveNativeLocationDisclosure(true);
  assert.equal(await first, true);
  assert.equal(disclosure.hasNativeLocationDisclosure('driver-9'), true);
  assert.equal(disclosure.hasNativeLocationDisclosure('other-user'), false);
  assert.equal(await disclosure.requestNativeLocationDisclosure('driver-9'), true);
});

test('Not now does not record acceptance', async () => {
  installWindow('Mozilla/5.0 SuprahAndroidApp');
  disclosure.setNativeLocationDisclosureUser('staff-2');
  const pending = disclosure.requestNativeLocationDisclosure('staff-2');
  disclosure.resolveNativeLocationDisclosure(false);
  assert.equal(await pending, false);
  assert.equal(disclosure.hasNativeLocationDisclosure('staff-2'), false);
});
