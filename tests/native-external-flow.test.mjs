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

const flow = loadLib('native-external-flow');
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

afterEach(() => {
  delete globalThis.window;
  if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
});

test('the website still starts Google and other external connect flows', () => {
  globalThis.window = globalThis;
  Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent: 'Mozilla/5.0' },
    configurable: true,
  });
  assert.equal(flow.shouldBlockNativeExternalFlow(), false);
});

test('the native app blocks unfinished external connect flows and points Google users to password reset', () => {
  globalThis.window = globalThis;
  Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent: 'Mozilla/5.0 SuprahiOSApp' },
    configurable: true,
  });
  assert.equal(flow.shouldBlockNativeExternalFlow(), true);
  assert.match(flow.NATIVE_GOOGLE_SIGN_IN_HELP, /Forgot Password/);
  assert.match(flow.NATIVE_EXTERNAL_CONNECT_MESSAGE, /www\.suprah-app\.com/);
});
