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

const api = loadTs('../src/lib/push-reminder.ts');
const read = (relativePath) => fs.readFileSync(new URL(relativePath, import.meta.url), 'utf8');

const ready = {
  signedIn: true,
  dismissed: false,
  isSubscribed: false,
  isLoading: false,
  isSupported: true,
  permission: 'default',
  isIos: false,
  isStandalone: false,
  isNativeApp: false,
};

test('subscribed, dismissed, signed-out, native, and still-loading users see nothing', () => {
  assert.equal(api.resolvePushReminderMode({ ...ready, isSubscribed: true }), 'hidden');
  assert.equal(api.resolvePushReminderMode({ ...ready, dismissed: true }), 'hidden');
  assert.equal(api.resolvePushReminderMode({ ...ready, dismissed: null }), 'hidden');
  assert.equal(api.resolvePushReminderMode({ ...ready, signedIn: false }), 'hidden');
  assert.equal(api.resolvePushReminderMode({ ...ready, isNativeApp: true }), 'hidden');
  assert.equal(api.resolvePushReminderMode({ ...ready, isLoading: true }), 'hidden');
  assert.equal(api.resolvePushReminderMode({ ...ready, isSubscribed: true, permission: 'granted' }), 'hidden');
});

test('default or granted permission with push support offers a one-tap enable', () => {
  assert.equal(api.resolvePushReminderMode(ready), 'enable');
  assert.equal(api.resolvePushReminderMode({ ...ready, permission: 'granted' }), 'enable');
  assert.equal(api.resolvePushReminderMode({
    ...ready,
    permission: 'granted',
    isIos: true,
    isStandalone: true,
  }), 'enable');
});

test('denied permission explains that notifications are blocked, including on an installed iOS app', () => {
  assert.equal(api.resolvePushReminderMode({ ...ready, permission: 'denied' }), 'blocked');
  assert.equal(api.resolvePushReminderMode({
    ...ready,
    permission: 'denied',
    isSupported: false,
  }), 'blocked');
  assert.equal(api.resolvePushReminderMode({
    ...ready,
    permission: 'denied',
    isIos: true,
    isStandalone: true,
  }), 'blocked');
});

test('iOS Safari outside the Home Screen app gets install instructions even if permission is denied or push is missing', () => {
  for (const permission of ['default', 'granted', 'denied', 'unsupported']) {
    assert.equal(api.resolvePushReminderMode({
      ...ready,
      permission,
      isSupported: false,
      isIos: true,
      isStandalone: false,
    }), 'ios-home-screen');
  }
  assert.equal(api.resolvePushReminderMode({
    ...ready,
    isIos: true,
    isStandalone: true,
    permission: 'default',
  }), 'enable');
});

test('unsupported browsers that are not iOS stay hidden', () => {
  assert.equal(api.resolvePushReminderMode({
    ...ready,
    isSupported: false,
    permission: 'unsupported',
  }), 'hidden');
  assert.equal(api.resolvePushReminderMode({
    ...ready,
    isSupported: false,
    permission: 'granted',
  }), 'hidden');
});

test('a prior legacy dismissal does not hide this reminder, and legacy prompts stay quiet until it is answered', () => {
  assert.equal(api.PUSH_REMINDER_DISMISSAL_KEY, 'push_reminder_dec_2026_dismissed');
  assert.notEqual(api.PUSH_REMINDER_DISMISSAL_KEY, api.LEGACY_PUSH_PROMPT_DISMISSAL_KEY);
  assert.notEqual(api.PUSH_REMINDER_DISMISSAL_KEY, api.LEGACY_CRM_PUSH_PROMPT_DISMISSAL_KEY);
  assert.equal(api.LEGACY_PUSH_PROMPT_DISMISSAL_KEY, 'push_prompt_disabled');
  assert.equal(api.LEGACY_CRM_PUSH_PROMPT_DISMISSAL_KEY, 'crm_push_prompt_disabled');
  assert.equal(api.resolvePushReminderMode({ ...ready, dismissed: false }), 'enable');
  assert.equal(api.legacyPushPromptSuppressed(null), true);
  assert.equal(api.legacyPushPromptSuppressed(false), true);
  assert.equal(api.legacyPushPromptSuppressed(true), false);
  assert.equal(api.resolvePushReminderMode({ ...ready, dismissed: true }), 'hidden');

  const stored = new Map();
  const calls = [];
  api.dismissSupersededPushNags(
    { setItem: (key, value) => stored.set(key, value) },
    () => calls.push('push'),
    () => calls.push('crm'),
  );
  assert.deepEqual(calls, []);
  assert.equal(stored.get(api.IOS_INSTALL_HINT_DISMISSAL_KEY), undefined);
  assert.equal(api.IOS_INSTALL_HINT_DISMISSAL_KEY, 'ios_install_hint_dismissed');
  assert.equal(api.IOS_INSTALL_HINT_DISMISSAL_VALUE, 'true');
});

test('dismissing the December reminder does not permanently dead-end later enable prompts', () => {
  const stored = new Map([
    [api.PUSH_REMINDER_DISMISSAL_KEY, '1'],
    [api.LEGACY_PUSH_PROMPT_DISMISSAL_KEY, '1'],
    [api.LEGACY_CRM_PUSH_PROMPT_DISMISSAL_KEY, '1'],
    [api.IOS_INSTALL_HINT_DISMISSAL_KEY, api.IOS_INSTALL_HINT_DISMISSAL_VALUE],
  ]);
  const storage = {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
    removeItem: (key) => stored.delete(key),
  };
  assert.equal(api.recoverSupersededPushNags(storage), true);
  assert.equal(stored.has(api.LEGACY_PUSH_PROMPT_DISMISSAL_KEY), false);
  assert.equal(stored.has(api.LEGACY_CRM_PUSH_PROMPT_DISMISSAL_KEY), false);
  assert.equal(stored.has(api.IOS_INSTALL_HINT_DISMISSAL_KEY), false);
  assert.equal(stored.get(api.PUSH_REMINDER_NAG_RECOVERY_KEY), '1');
  assert.equal(api.recoverSupersededPushNags(storage), false);
  assert.equal(api.legacyPushPromptSuppressed(true), false);
  assert.equal(api.crmPushPromptPermissionAllowsAsk('default'), true);
  assert.equal(api.crmPushPromptPermissionAllowsAsk('granted'), true);
  assert.equal(api.crmPushPromptPermissionAllowsAsk('denied'), false);
});

test('the reminder outranks legacy push prompts and yields to install prompts', () => {
  assert.equal(api.PUSH_REMINDER_NAG_ID, 'push-reminder-dec-2026');
  assert.ok(api.PUSH_REMINDER_NAG_PRIORITY > 1);
  assert.ok(api.PUSH_REMINDER_NAG_PRIORITY < 2);
  assert.ok(api.PUSH_REMINDER_SHOW_DELAY_MS < 4000);

  const store = loadTs('../src/lib/pwa-nag-store.ts');
  assert.equal(store.claimPwaNag('push', 1), true);
  assert.equal(store.claimPwaNag(api.PUSH_REMINDER_NAG_ID, api.PUSH_REMINDER_NAG_PRIORITY), true);
  assert.equal(store.getPwaNagSnapshot().activeId, api.PUSH_REMINDER_NAG_ID);
  store.releasePwaNag(api.PUSH_REMINDER_NAG_ID);
  assert.equal(store.getPwaNagSnapshot().activeId, null);

  assert.equal(store.claimPwaNag('install', 2), true);
  assert.equal(store.claimPwaNag(api.PUSH_REMINDER_NAG_ID, api.PUSH_REMINDER_NAG_PRIORITY), false);
  assert.equal(store.getPwaNagSnapshot().activeId, 'install');
  store.releasePwaNag('install');

  assert.equal(store.claimPwaNag('crm-push', 1), true);
  assert.equal(store.claimPwaNag(api.PUSH_REMINDER_NAG_ID, api.PUSH_REMINDER_NAG_PRIORITY), true);
  assert.equal(store.getPwaNagSnapshot().activeId, api.PUSH_REMINDER_NAG_ID);
  store.releasePwaNag(api.PUSH_REMINDER_NAG_ID);
});

test('SupraSpace and CRM routes subscribe through CRM push, and the main app does not', () => {
  assert.equal(api.isCrmOrSupraSpacePushContext('/driver', 'suprah-app.com'), false);
  assert.equal(api.isCrmOrSupraSpacePushContext('/customer', 'suprah-app.com'), false);
  assert.equal(api.isCrmOrSupraSpacePushContext('/admin', 'suprah-app.com'), false);
  assert.equal(api.isCrmOrSupraSpacePushContext('/crm/dashboard', 'suprah-app.com'), true);
  assert.equal(api.isCrmOrSupraSpacePushContext('/crm/supra-space', 'suprah-app.com'), true);
  assert.equal(api.isCrmOrSupraSpacePushContext('/supraspace', 'suprah-app.com'), true);
  assert.equal(api.isCrmOrSupraSpacePushContext('/', 'space.suprah-app.com'), true);
  assert.equal(api.isCrmOrSupraSpacePushContext(null, null), false);
  assert.equal(api.pushSubscribeTarget(false), 'web');
  assert.equal(api.pushSubscribeTarget(true), 'crm');
  assert.equal(api.pushReminderSurface('/driver', 'suprah-app.com'), 'main');
  assert.equal(api.pushReminderSurface('/crm/dashboard', 'suprah-app.com'), 'crm');
  assert.equal(api.pushReminderSurface('/crm/supra-space', 'suprah-app.com'), 'supraspace');
  assert.equal(api.pushReminderSurface('/crm/conversations', 'suprah-app.com'), 'supraspace');
  assert.equal(api.pushReminderSurface('/supraspace', 'suprah-app.com'), 'supraspace');
  assert.equal(api.pushReminderSurface('/', 'space.suprah-app.com'), 'supraspace');
});

test('iOS and standalone detection matches the existing install hints', () => {
  assert.equal(api.detectIosBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), true);
  assert.equal(api.detectIosBrowser('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)'), true);
  assert.equal(api.detectIosBrowser('Mozilla/5.0 (iPod touch; CPU iPhone OS 17_0 like Mac OS X)'), true);
  assert.equal(api.detectIosBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', true), false);
  assert.equal(api.detectIosBrowser('Mozilla/5.0 (Linux; Android 14)'), false);
  assert.equal(api.detectIosBrowser('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'), false);
  assert.equal(api.detectStandaloneDisplay(true, false), true);
  assert.equal(api.detectStandaloneDisplay(false, true), true);
  assert.equal(api.detectStandaloneDisplay(false, false), false);
});

test('copy is a one-tap enable, a settings note when blocked, and Home Screen steps on iOS Safari', () => {
  for (const surface of ['main', 'crm', 'supraspace']) {
    const enable = api.pushReminderCopy('enable', surface);
    assert.equal(enable.title, 'Turn on notifications');
    assert.equal(enable.actionLabel, 'Turn On Notifications');
    assert.equal(enable.dismissLabel, 'Not now');
    assert.match(enable.body, /messages/);

    const blocked = api.pushReminderCopy('blocked', surface);
    assert.equal(blocked.title, 'Notifications are blocked');
    assert.equal(blocked.actionLabel, null);
    assert.equal(blocked.dismissLabel, 'Dismiss');
    assert.match(blocked.body, /blocked in your browser or device settings/);
    assert.match(blocked.body, /lock or site-settings icon/);
    assert.match(blocked.body, /Allow/);
    assert.match(blocked.body, /refresh/);

    const ios = api.pushReminderCopy('ios-home-screen', surface);
    assert.equal(ios.actionLabel, null);
    assert.equal(ios.dismissLabel, 'Dismiss');
    assert.match(ios.body, /Share/);
    assert.match(ios.body, /Add to Home Screen/);
    assert.match(ios.body, /Safari/);
    assert.match(ios.body, /iOS 16\.4 or later/);
    assert.match(ios.body, /Home Screen to turn on notifications/);
    const appName = surface === 'supraspace' ? 'SupraSpace' : 'Suprah';
    assert.match(ios.body, new RegExp(`Open ${appName} from your Home Screen`));
  }
  assert.match(api.pushReminderCopy('enable', 'main').body, /shipments, payouts, and messages/);
  assert.match(api.pushReminderCopy('enable', 'crm').body, /messages or are mentioned/);
  assert.match(api.pushReminderCopy('enable', 'supraspace').body, /SupraSpace is closed/);
});

test('native iOS prompt and denied states use the reminder, and a granted registration hides it', () => {
  const nativeBase = {
    ...ready,
    isNativeApp: true,
    isIos: true,
    isStandalone: false,
    isSupported: false,
    permission: 'unsupported',
  };
  const signals = (permission, extra = {}) => ({
    ...nativeBase,
    nativeIos: {
      permission,
      registered: false,
      checking: false,
      syncing: false,
      ...extra,
    },
  });

  assert.equal(api.resolvePushReminderMode(signals('prompt')), 'enable');
  assert.equal(api.resolvePushReminderMode(signals('prompt-with-rationale')), 'enable');
  assert.equal(api.resolvePushReminderMode(signals('denied')), 'blocked');
  assert.equal(api.resolvePushReminderMode(signals('granted')), 'enable');
  assert.equal(api.resolvePushReminderMode(signals('granted', { registered: true })), 'hidden');
  assert.equal(api.resolvePushReminderMode(signals('granted', { syncing: true })), 'hidden');
  assert.equal(api.resolvePushReminderMode(signals('prompt', { checking: true })), 'hidden');
  assert.equal(api.resolvePushReminderMode(signals('unknown')), 'hidden');
  assert.equal(api.resolvePushReminderMode({ ...signals('prompt'), signedIn: false }), 'hidden');
  assert.equal(api.resolvePushReminderMode({ ...signals('denied'), dismissed: true }), 'hidden');
  assert.equal(api.resolvePushReminderMode({ ...nativeBase }), 'hidden');

  for (const surface of ['main', 'crm', 'supraspace']) {
    const enable = api.pushReminderCopy('enable', surface, { nativeIos: true });
    assert.equal(enable.actionLabel, 'Turn On Notifications');
    const blocked = api.pushReminderCopy('blocked', surface, { nativeIos: true });
    assert.equal(blocked.actionLabel, null);
    assert.equal(blocked.dismissLabel, 'Dismiss');
    assert.match(blocked.body, /Settings → Notifications → Suprah → Allow Notifications/);
    assert.match(blocked.body, /Suprah AI/);
    assert.doesNotMatch(blocked.body, /lock or site-settings icon/);
  }
  assert.match(api.pushReminderCopy('blocked', 'main').body, /lock or site-settings icon/);
});

test('the reminder is mounted once for signed-in web users and coordinates with the older prompts', () => {
  const layout = read('../src/app/layout.tsx');
  const reminder = read('../src/components/pwa/PushReminder.tsx');
  const prompt = read('../src/components/pwa/PushPrompt.tsx');
  const crmPrompt = read('../src/components/crm/CrmPushPrompt.tsx');
  const iosHint = read('../src/components/pwa/IOSInstallHint.tsx');
  const webPush = read('../src/hooks/useWebPush.ts');
  const crmPush = read('../src/hooks/useCrmWebPush.ts');
  const dismissal = read('../src/hooks/usePersistentPromptDismissal.ts');
  const nagSlot = read('../src/hooks/usePwaNagSlot.ts');
  const nativeGate = read('../src/components/mobile/HideInNativeApp.tsx');

  assert.match(layout, /<NativePushManager>\s*<HideInNativeApp>\s*<InstallPrompt \/>\s*<PushPrompt \/>\s*<IOSInstallHint \/>\s*<\/HideInNativeApp>\s*<PushReminder \/>\s*<\/NativePushManager>/);
  assert.match(nativeGate, /if \(isNative\) return null/);
  assert.match(reminder, /usePersistentPromptDismissal\(\s*PUSH_REMINDER_DISMISSAL_KEY\s*\)/);
  assert.match(reminder, /usePwaNagSlot\(\s*PUSH_REMINDER_NAG_ID,\s*PUSH_REMINDER_NAG_PRIORITY\s*\)/);
  assert.match(reminder, /useWebPush\(\{\s*disabled:\s*isCrmContext\s*\|\|\s*isNativeApp\s*\}\)/);
  assert.match(reminder, /useCrmWebPush\(\{\s*disabled:\s*!isCrmContext\s*\|\|\s*isNativeApp\s*\}\)/);
  assert.match(reminder, /if \(isNativeApp\) \{\s*await native\.requestAndRegister\(\);\s*return;\s*\}/);
  assert.match(reminder, /pushReminderCopy\(mode, surface, \{ nativeIos: isNativeApp \}\)/);
  assert.match(reminder, /target === "crm" \? crm\.subscribe : web\.subscribe/);
  assert.match(reminder, /recoverSupersededPushNags\(window\.localStorage\)/);
  assert.doesNotMatch(reminder, /dismissSupersededPushNags/);
  assert.match(reminder, /if \(result === "subscribed"\) \{\s*dismissCampaign\(\);\s*hide\(\);\s*\}/);
  assert.match(reminder, /active\.hasChecked/);
  assert.match(reminder, /Turn On Notifications|copy\.actionLabel/);
  assert.doesNotMatch(reminder, /push_prompt_disabled/);
  assert.doesNotMatch(reminder, /crm_push_prompt_disabled/);
  assert.match(dismissal, /localStorage\.getItem\(key\) === '1'/);
  assert.match(dismissal, /localStorage\.setItem\(key, '1'\)/);

  assert.match(prompt, /usePwaNagSlot\("push", 1\)/);
  assert.match(crmPrompt, /usePwaNagSlot\("crm-push", 1\)/);
  assert.match(crmPrompt, /crmPushPromptPermissionAllowsAsk\(permission\)/);
  assert.match(crmPrompt, /grantedButUnsubscribed/);
  assert.match(crmPrompt, /Re-sync Notifications/);
  assert.match(crmPrompt, /recoverSupersededPushNags\(window\.localStorage\)/);
  assert.match(iosHint, /recoverSupersededPushNags\(window\.localStorage\)/);
  for (const source of [prompt, crmPrompt]) {
    const suppressAt = source.indexOf('legacyPushPromptSuppressed(campaignDismissed)');
    const showAt = source.indexOf('setShowPrompt(true)');
    assert.ok(suppressAt > 0 && showAt > suppressAt);
  }
  const hintSuppressAt = iosHint.indexOf('legacyPushPromptSuppressed(campaignDismissed)');
  const hintShowAt = iosHint.indexOf('setShow(true)');
  assert.ok(hintSuppressAt > 0 && hintShowAt > hintSuppressAt);
  assert.match(iosHint, /IOS_INSTALL_HINT_DISMISSAL_KEY/);
  assert.match(nagSlot, /activeId === null && wantsRef\.current/);

  const webCheckStart = webPush.indexOf('const getSubscription');
  const webCheck = webPush.slice(webCheckStart, webPush.indexOf('const subscribe', webCheckStart));
  assert.ok(webCheck.indexOf('if (disabled)') < webCheck.indexOf('getServiceWorkerRegistration()'));
  assert.match(webPush, /if \(disabled\) \{\s*setIsSupported\(false\);\s*setIsSubscribed\(false\);\s*setIsLoading\(false\);\s*setHasChecked\(false\);\s*return;\s*\}/);

  const crmCheckStart = crmPush.indexOf('const checkSubscription');
  const crmCheck = crmPush.slice(crmCheckStart, crmPush.indexOf('useEffect', crmCheckStart));
  assert.ok(crmCheck.indexOf('if (disabled)') < crmCheck.indexOf('getServiceWorkerRegistration()'));
  assert.match(crmPush, /disabled\?: boolean/);
  assert.match(crmPush, /if \(disabled\) return "failed"/);
  assert.match(crmPush, /if \(disabled\) \{\s*setIsSupported\(false\);\s*setIsSubscribed\(false\);\s*setServerSubscriptionCount\(null\);\s*setIsLoading\(false\);\s*setHasChecked\(false\);\s*return;\s*\}/);
});
