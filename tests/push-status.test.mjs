import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

function loadTs(relativePath) {
  const source = fs.readFileSync(new URL(relativePath, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  new Function('module', 'exports', compiled)(module, module.exports);
  return module.exports;
}

const api = loadTs('../src/lib/push-status.ts');
const read = (relativePath) => fs.readFileSync(new URL(relativePath, import.meta.url), 'utf8');

test('device status labels cover subscribed, blocked, and iPhone Safari install', () => {
  assert.equal(api.resolveDevicePushStatusLabel({
    isSubscribed: true, permission: 'granted', isIos: true, isStandalone: true, isSupported: true,
  }), 'Subscribed on this device');
  assert.equal(api.resolveDevicePushStatusLabel({
    isSubscribed: false, permission: 'granted', isIos: true, isStandalone: true, isSupported: true,
  }), 'Not subscribed');
  assert.equal(api.resolveDevicePushStatusLabel({
    isSubscribed: false, permission: 'denied', isIos: false, isStandalone: false, isSupported: true,
  }), 'Blocked in iOS/Browser Settings');
  assert.equal(api.resolveDevicePushStatusLabel({
    isSubscribed: false, permission: 'default', isIos: true, isStandalone: false, isSupported: false,
  }), 'Add to Home Screen required on iPhone Safari');
});

test('VAPID fingerprints use the requested slice and mismatch is detectable', () => {
  assert.equal(api.vapidPublicKeyFingerprint('ABCDEFGHijklmnopQRSTUV'), 'ABCDEFGH...QRSTUV');
  assert.equal(api.vapidFingerprintsMatch('ABCDEFGHijklmnopQRSTUV', 'ABCDEFGH...QRSTUV'), true);
  assert.equal(api.vapidFingerprintsMatch('ABCDEFGHijklmnopQRSTUV', 'XXXXXXXX...YYYYYY'), false);
  assert.equal(api.vapidFingerprintsMatch('ABCDEFGHijklmnopQRSTUV', null), null);
});

test('test-push results and org health summaries stay scannable', () => {
  assert.equal(api.formatTestPushResult({ sent: 2, devices: 2 }), 'Sent to 2 devices');
  assert.equal(api.formatTestPushResult({ sent: 1 }), 'Sent to 1 device');
  const health = api.summarizeOrgPushHealth({
    users: [
      { userId: '1', fullName: 'Ada', subscriptionCount: 2, devices: [{ appSource: 'supraspace' }, { appSource: 'main' }] },
      { userId: '2', fullName: 'Bea', subscriptionCount: 0, devices: [] },
      { userId: '3', fullName: 'Cy', subscriptionCount: 1, devices: [{ deviceHint: 'ios-native', appSource: 'native' }] },
    ],
    vapidPublicKeyFingerprint: 'ABCDEFGH...QRSTUV',
  }, 'ABCDEFGHijklmnopQRSTUV');
  assert.equal(health.summary.activeStaffTotal, 3);
  assert.equal(health.summary.subscribed, 2);
  assert.equal(health.summary.unsubscribed, 1);
  assert.equal(health.summary.supraSpace, 1);
  assert.equal(health.summary.mainApp, 1);
  assert.equal(health.summary.native, 1);
  assert.equal(health.summary.vapidMatch, true);
  assert.equal(health.unsubscribedStaff[0].fullName, 'Bea');
});

test('SupraSpace settings and admin notifications mount the new push controls', () => {
  const space = read('../src/app/(chat)/supraspace/page.tsx');
  const settings = read('../src/components/settings/SystemSettingsTab.tsx');
  const prompt = read('../src/components/crm/CrmPushPrompt.tsx');
  const hook = read('../src/hooks/useCrmWebPush.ts');
  assert.match(space, /<SupraSpacePushStatus \/>/);
  assert.match(settings, /<AdminPushHealth \/>/);
  assert.match(prompt, /crmPushPromptPermissionAllowsAsk\(permission\)/);
  assert.match(hook, /\/api\/crm\/timeproof\/push\/status/);
  assert.match(hook, /serverSubscriptionCount/);
});
