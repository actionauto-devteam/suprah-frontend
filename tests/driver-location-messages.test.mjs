import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

// Loads a src/lib TypeScript file the same way the other tests do; its
// "@/lib/…" imports resolve to the matching src/lib file.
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

const { locationBlockedMessage, locationBlockedChip } = loadLib('driver-location-messages');
const { SUPPORT_EMAIL } = loadLib('support-contact');

const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

// The iPhone app adds "SuprahiOSApp" to the browser's user agent.
function openInIPhoneApp() {
  globalThis.window = globalThis;
  Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 SuprahiOSApp' },
    configurable: true,
  });
}

afterEach(() => {
  delete globalThis.window;
  if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
});

test('on the website the messages stay exactly as before', () => {
  assert.equal(
    locationBlockedMessage('accepted'),
    "Location is blocked for this site. You have an accepted load, so Dispatch needs your location. Allow location for this site in your browser settings (usually under the lock icon next to the web address). If you can't find it, contact Suprah AI support at support@suprahai.com.",
  );
  assert.equal(
    locationBlockedMessage('optional'),
    "Location is blocked for this site. If you want to share your location, allow location for this site in your browser settings (usually under the lock icon next to the web address). If you can't find it, contact Suprah AI support at support@suprahai.com.",
  );
  assert.equal(locationBlockedChip(false), 'Location blocked. Allow it in your browser settings.');
});

test('in the iPhone app the messages point to iPhone Settings and Suprah AI support', () => {
  openInIPhoneApp();
  for (const reason of ['retained', 'accepted', 'optional']) {
    const text = locationBlockedMessage(reason);
    assert.match(text, /^Location is blocked for the Suprah AI app\./);
    assert.match(text, /open iPhone Settings, tap Suprah AI, then Location, and choose While Using the App\./);
    assert.ok(text.endsWith(`contact Suprah AI support at ${SUPPORT_EMAIL}.`), text);
    assert.doesNotMatch(text, /browser/);
  }
  assert.match(locationBlockedMessage('retained'), /Dispatch kept a load with you/);
  assert.match(locationBlockedMessage('accepted'), /You have an accepted load/);
  assert.equal(locationBlockedChip(true), 'Location blocked. Allow it in iPhone Settings → Suprah AI.');
});

test('in the Android app the messages point to Android Settings', () => {
  globalThis.window = globalThis;
  Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 SuprahAndroidApp' },
    configurable: true,
  });
  for (const reason of ['retained', 'accepted', 'optional']) {
    const text = locationBlockedMessage(reason);
    assert.match(text, /^Location is blocked for the Suprah AI app\./);
    assert.match(text, /open Android Settings, tap Apps, tap Suprah AI, tap Permissions, tap Location/);
    assert.doesNotMatch(text, /iPhone/);
    assert.ok(text.endsWith(`contact Suprah AI support at ${SUPPORT_EMAIL}.`), text);
  }
  assert.equal(locationBlockedChip(true), 'Location blocked. Allow it in Android Settings → Apps → Suprah AI.');
});
