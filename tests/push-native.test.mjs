import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

function loadTs(relativePath, dependencies = {}) {
  const source = fs.readFileSync(new URL(relativePath, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  const require = (id) => {
    if (Object.prototype.hasOwnProperty.call(dependencies, id)) return dependencies[id];
    throw new Error(`Unexpected import ${id} from ${relativePath}`);
  };
  new Function('module', 'exports', 'require', compiled)(module, module.exports, require);
  return module.exports;
}

const mentions = loadTs('../src/lib/deal-desk/mentions.ts');
const api = loadTs('../src/lib/native-push.ts', { './deal-desk/mentions': mentions });
const reminder = loadTs('../src/lib/push-reminder.ts');
const read = (relativePath) => fs.readFileSync(new URL(relativePath, import.meta.url), 'utf8');

const TOKEN = 'ab'.repeat(32);
const OTHER_TOKEN = 'cd'.repeat(32);
const CRM_TOKEN = 'crm-session-token';
const ORIGIN = 'https://www.suprah-app.com/driver';

function memoryStorage(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
    values,
  };
}

test('native push runs only in the Capacitor iOS shell', () => {
  assert.equal(api.isNativeIosCapacitor({ isNativePlatform: true, platform: 'ios' }), true);
  assert.equal(api.isNativeIosCapacitor({ isNativePlatform: true, platform: 'android' }), false);
  assert.equal(api.isNativeIosCapacitor({ isNativePlatform: false, platform: 'ios' }), false);
  assert.equal(api.isNativeIosCapacitor(null), false);
  assert.equal(api.shouldAutoRegisterNativePush('granted'), true);
  assert.equal(api.shouldAutoRegisterNativePush('prompt'), false);
  assert.equal(api.shouldAutoRegisterNativePush('prompt-with-rationale'), false);
  assert.equal(api.shouldAutoRegisterNativePush('denied'), false);
  assert.equal(api.normalizeNativePushPermission('prompt-with-rationale'), 'prompt-with-rationale');
  assert.equal(api.normalizeNativePushPermission('nope'), 'unknown');
});

test('registration posts the shared contract to the signed-in sessions and skips a repeat', () => {
  assert.equal(api.MAIN_NATIVE_PUSH_REGISTER_PATH, '/api/push/native/register');
  assert.equal(api.CRM_NATIVE_PUSH_REGISTER_PATH, '/api/crm/push/native/register');
  assert.equal(api.NATIVE_IOS_BUNDLE_ID, 'com.suprahai.app');
  assert.equal(api.SUPRASPACE_PUSH_HOSTNAME, reminder.SUPRASPACE_HOSTNAME);
  assert.equal(api.nativePushAppSource('space.suprah-app.com'), 'supraspace');
  assert.equal(api.nativePushAppSource('www.suprah-app.com'), 'main');
  assert.equal(api.readApnsEnvironment('sandbox'), 'sandbox');
  assert.equal(api.readApnsEnvironment('production'), 'production');
  assert.equal(api.readApnsEnvironment('development'), undefined);

  const body = api.buildNativePushRegisterBody({
    token: TOKEN,
    environment: 'sandbox',
    appSource: 'supraspace',
    bundleId: api.NATIVE_IOS_BUNDLE_ID,
  });
  assert.deepEqual(body, {
    token: TOKEN,
    platform: 'ios',
    environment: 'sandbox',
    appSource: 'supraspace',
    bundleId: 'com.suprahai.app',
  });
  assert.deepEqual(api.buildNativePushRegisterBody({ token: TOKEN }), {
    token: TOKEN,
    platform: 'ios',
  });

  const both = api.planNativePushRegistration({
    token: `  ${TOKEN}  `,
    mainSignedIn: true,
    crmToken: CRM_TOKEN,
    environment: 'production',
    appSource: 'main',
    bundleId: api.NATIVE_IOS_BUNDLE_ID,
    synced: null,
  });
  assert.deepEqual(both.map((request) => request.target), ['main', 'crm']);
  assert.equal(both[0].method, 'POST');
  assert.equal(both[0].path, '/api/push/native/register');
  assert.equal(both[0].auth, 'session');
  assert.equal(both[0].crmToken, undefined);
  assert.equal(both[0].body.token, TOKEN);
  assert.equal(both[0].body.platform, 'ios');
  assert.equal(both[0].body.environment, 'production');
  assert.equal(both[1].path, '/api/crm/push/native/register');
  assert.equal(both[1].auth, 'crm-bearer');
  assert.equal(both[1].crmToken, CRM_TOKEN);
  assert.deepEqual(both[1].body, both[0].body);

  assert.deepEqual(api.planNativePushRegistration({
    token: TOKEN,
    mainSignedIn: true,
    crmToken: null,
    appSource: 'main',
    bundleId: api.NATIVE_IOS_BUNDLE_ID,
    synced: null,
  }).map((request) => request.target), ['main']);
  assert.deepEqual(api.planNativePushRegistration({
    token: TOKEN,
    mainSignedIn: false,
    crmToken: CRM_TOKEN,
    appSource: 'supraspace',
    bundleId: api.NATIVE_IOS_BUNDLE_ID,
    synced: null,
  }).map((request) => request.target), ['crm']);
  assert.deepEqual(api.planNativePushRegistration({
    token: 'not-a-token',
    mainSignedIn: true,
    crmToken: CRM_TOKEN,
    appSource: 'main',
    bundleId: api.NATIVE_IOS_BUNDLE_ID,
    synced: null,
  }), []);

  const fingerprint = api.crmTokenFingerprint(CRM_TOKEN);
  const synced = { token: TOKEN, main: true, crmFingerprint: fingerprint };
  assert.deepEqual(api.planNativePushRegistration({
    token: TOKEN,
    mainSignedIn: true,
    crmToken: CRM_TOKEN,
    appSource: 'main',
    bundleId: api.NATIVE_IOS_BUNDLE_ID,
    synced,
  }), []);
  assert.deepEqual(api.planNativePushRegistration({
    token: TOKEN,
    mainSignedIn: true,
    crmToken: 'a-different-crm-session',
    appSource: 'main',
    bundleId: api.NATIVE_IOS_BUNDLE_ID,
    synced,
  }).map((request) => request.target), ['crm']);
  assert.deepEqual(api.planNativePushRegistration({
    token: OTHER_TOKEN,
    mainSignedIn: true,
    crmToken: CRM_TOKEN,
    appSource: 'main',
    bundleId: api.NATIVE_IOS_BUNDLE_ID,
    synced,
  }).map((request) => request.target), ['main', 'crm']);
});

test('sync state records only the sessions that accepted the token', () => {
  const fingerprint = api.crmTokenFingerprint(CRM_TOKEN);
  const partial = api.nextNativePushSyncState({
    token: TOKEN,
    mainSignedIn: true,
    crmToken: CRM_TOKEN,
    previous: null,
    succeeded: ['main'],
  });
  assert.deepEqual(partial, { token: TOKEN, main: true, crmFingerprint: null });
  assert.equal(api.isNativePushRegistered({
    token: TOKEN,
    mainSignedIn: true,
    crmToken: CRM_TOKEN,
    synced: partial,
  }), false);
  assert.equal(api.isNativePushRegistered({
    token: TOKEN,
    mainSignedIn: true,
    crmToken: null,
    synced: partial,
  }), true);

  const full = api.nextNativePushSyncState({
    token: TOKEN,
    mainSignedIn: true,
    crmToken: CRM_TOKEN,
    previous: partial,
    succeeded: ['crm'],
  });
  assert.equal(full.main, true);
  assert.equal(full.crmFingerprint, fingerprint);
  assert.equal(api.isNativePushRegistered({
    token: TOKEN,
    mainSignedIn: true,
    crmToken: CRM_TOKEN,
    synced: full,
  }), true);

  const storage = memoryStorage();
  api.writeNativePushToken(storage, TOKEN);
  api.writeNativePushSync(storage, full);
  assert.equal(api.readNativePushToken(storage), TOKEN);
  assert.deepEqual(api.readNativePushSync(storage), full);
  api.clearNativePushSync(storage);
  assert.equal(api.readNativePushToken(storage), TOKEN);
  assert.equal(api.readNativePushSync(storage), null);
  assert.equal(api.readNativePushSync(memoryStorage({ [api.NATIVE_PUSH_SYNC_KEY]: '{' })), null);
});

test('sign-out deletes the stored token from each signed-in API and keeps the device token', () => {
  const requests = api.planNativePushUnregister({
    token: TOKEN,
    mainSignedIn: true,
    crmToken: CRM_TOKEN,
  });
  assert.deepEqual(requests.map((request) => [request.method, request.target, request.path, request.auth]), [
    ['DELETE', 'main', '/api/push/native/register', 'session'],
    ['DELETE', 'crm', '/api/crm/push/native/register', 'crm-bearer'],
  ]);
  assert.deepEqual(requests[0].body, { token: TOKEN });
  assert.equal(requests[1].crmToken, CRM_TOKEN);
  assert.deepEqual(api.planNativePushUnregister({
    token: TOKEN,
    mainSignedIn: false,
    crmToken: null,
  }), []);
  assert.deepEqual(api.planNativePushUnregister({
    token: null,
    mainSignedIn: true,
    crmToken: CRM_TOKEN,
  }), []);
});

test('notification taps open relative and same-app urls and ignore everything else', () => {
  assert.equal(api.shouldOpenNativePushAction('tap'), true);
  assert.equal(api.shouldOpenNativePushAction(undefined), true);
  assert.equal(api.shouldOpenNativePushAction('dismiss'), false);

  const relative = api.resolveNativePushNavigation({ url: '/driver/loads/15?tab=offers' }, ORIGIN);
  assert.deepEqual(relative, { action: 'route', path: '/driver/loads/15?tab=offers' });

  const absolute = api.resolveNativePushNavigation(
    { url: 'https://www.suprah-app.com/crm/notifications#top' },
    ORIGIN,
  );
  assert.deepEqual(absolute, { action: 'route', path: '/crm/notifications#top' });

  const supraspace = api.resolveNativePushNavigation(
    { url: 'https://space.suprah-app.com/?conversationId=room-1' },
    ORIGIN,
  );
  assert.deepEqual(supraspace, {
    action: 'assign',
    href: 'https://space.suprah-app.com/?conversationId=room-1',
  });

  const channel = api.resolveNativePushNavigation(
    { url: '/driver', conversationId: 'room_1', messageId: 'msg-9' },
    ORIGIN,
  );
  assert.deepEqual(channel, {
    action: 'route',
    path: '/crm/supra-space?conversationId=room_1&messageId=msg-9',
  });
  const onSpace = api.resolveNativePushNavigation(
    { conversationId: 'room_1' },
    'https://space.suprah-app.com/',
  );
  assert.deepEqual(onSpace, { action: 'route', path: '/?conversationId=room_1' });

  const nested = api.resolveNativePushNavigation(
    { data: { url: '/notifications' } },
    ORIGIN,
  );
  assert.deepEqual(nested, { action: 'route', path: '/notifications' });

  const lead = api.resolveNativePushNavigation({
    url: 'https://www.suprah-app.com/crm/leads?leadId=507f1f77bcf86cd799439011',
    conversationId: 'room_1',
  }, ORIGIN);
  assert.deepEqual(lead, {
    action: 'route',
    path: '/crm/leads?leadId=507f1f77bcf86cd799439011',
  });

  assert.equal(api.resolveNativePushNavigation({ url: 'javascript:alert(1)' }, ORIGIN).action, 'ignore');
  assert.equal(api.resolveNativePushNavigation({ url: 'https://evil.example/phish' }, ORIGIN).action, 'ignore');
  assert.equal(api.resolveNativePushNavigation({ url: '//evil.example/phish' }, ORIGIN).action, 'ignore');
  assert.equal(api.resolveNativePushNavigation({ url: 'http://www.suprah-app.com/driver' }, ORIGIN).action, 'ignore');
  assert.equal(api.resolveNativePushNavigation({ url: 'https://user:pass@www.suprah-app.com/driver' }, ORIGIN).action, 'ignore');
  assert.equal(api.resolveNativePushNavigation({ conversationId: '../admin' }, ORIGIN).action, 'ignore');
  assert.equal(api.resolveNativePushNavigation({}, ORIGIN).action, 'ignore');
  assert.equal(api.resolveNativePushNavigation({ url: '/driver' }, 'not a url').action, 'ignore');

  const pushes = [];
  const assigns = [];
  const opened = api.openNativePushTarget({ url: '/supraspace' }, ORIGIN, {
    push: (path) => pushes.push(path),
    assign: (href) => assigns.push(href),
  });
  assert.equal(opened.action, 'route');
  assert.deepEqual(pushes, ['/supraspace']);
  assert.deepEqual(assigns, []);

  api.openNativePushTarget({ url: 'javascript:alert(1)' }, ORIGIN, {
    push: (path) => pushes.push(path),
    assign: (href) => assigns.push(href),
  });
  assert.deepEqual(pushes, ['/supraspace']);

  assert.deepEqual(api.summarizeForegroundPush({ title: 'Mention', body: 'Alex' }), {
    title: 'Mention',
    body: 'Alex',
  });
  assert.equal(api.summarizeForegroundPush(null), null);
  assert.equal(api.summarizeForegroundPush({ title: 1, body: {} }), null);
});

test('the iOS project forwards APNs to Capacitor and the web app uses the same auth client', () => {
  const config = read('../capacitor.config.ts');
  const pkg = read('../package.json');
  const delegate = read('../ios/App/App/AppDelegate.swift');
  const scene = read('../ios/App/App/SceneDelegate.swift');
  const bridge = read('../ios/App/App/SuprahBridgeViewController.swift');
  const debugEntitlements = read('../ios/App/App/App.entitlements');
  const releaseEntitlements = read('../ios/App/App/AppRelease.entitlements');
  const info = read('../ios/App/App/Info.plist');
  const project = read('../ios/App/App.xcodeproj/project.pbxproj');
  const spm = read('../ios/App/CapApp-SPM/Package.swift');
  const hook = read('../src/hooks/useNativePush.ts');
  const client = read('../src/lib/native-push-client.ts');
  const manager = read('../src/components/pwa/NativePushManager.tsx');
  const layout = read('../src/app/layout.tsx');
  const auth = read('../src/providers/AuthProvider.tsx');
  const space = read('../src/app/(chat)/supraspace/page.tsx');
  const gate = read('../src/components/mobile/HideInNativeApp.tsx');

  assert.match(pkg, /"@capacitor\/push-notifications": "\^8/);
  assert.match(config, /presentationOptions:\s*\['badge',\s*'sound',\s*'alert'\]/);
  assert.match(spm, /CapacitorPushNotifications/);
  assert.match(delegate, /NotificationCenter\.default\.post\(name:\s*\.capacitorDidRegisterForRemoteNotifications,\s*object:\s*deviceToken\)/);
  assert.match(delegate, /NotificationCenter\.default\.post\(name:\s*\.capacitorDidFailToRegisterForRemoteNotifications,\s*object:\s*error\)/);
  assert.match(scene, /SuprahBridgeViewController\(\)/);
  assert.match(bridge, /window\.__SUPRAH_APNS_ENVIRONMENT__/);
  assert.match(bridge, /return "sandbox"/);
  assert.match(bridge, /return "production"/);
  assert.match(debugEntitlements, /<key>aps-environment<\/key>\s*<string>development<\/string>/);
  assert.match(releaseEntitlements, /<key>aps-environment<\/key>\s*<string>production<\/string>/);
  assert.match(project, /CODE_SIGN_STYLE = Automatic;/);
  assert.match(project, /DEVELOPMENT_TEAM = 8X8475JNKR;/);
  assert.match(project, /PRODUCT_BUNDLE_IDENTIFIER = com\.suprahai\.app;/);
  assert.match(project, /APS_ENVIRONMENT = development;/);
  assert.match(project, /CODE_SIGN_ENTITLEMENTS = App\/App\.entitlements;/);
  assert.match(project, /APS_ENVIRONMENT = production;/);
  assert.match(project, /CODE_SIGN_ENTITLEMENTS = App\/AppRelease\.entitlements;/);
  assert.match(info, /<string>location<\/string>/);
  assert.match(info, /NSLocationWhenInUseUsageDescription/);
  assert.match(info, /NSLocationAlwaysAndWhenInUseUsageDescription/);
  assert.match(info, /NSCameraUsageDescription/);
  assert.match(info, /NSMicrophoneUsageDescription/);
  assert.match(info, /NSPhotoLibraryUsageDescription/);
  assert.match(info, /ITSAppUsesNonExemptEncryption/);
  assert.doesNotMatch(info, /remote-notification/);

  assert.match(hook, /Capacitor\.isNativePlatform\(\)/);
  assert.match(hook, /Capacitor\.getPlatform\(\)/);
  assert.match(hook, /platform === "ios"|isNativeIosCapacitor/);
  assert.match(hook, /PushNotifications\.checkPermissions\(\)/);
  assert.match(hook, /PushNotifications\.requestPermissions\(\)/);
  assert.match(hook, /PushNotifications\.register\(\)/);
  assert.match(hook, /pushNotificationActionPerformed/);
  assert.match(hook, /pushNotificationReceived/);
  assert.match(hook, /shouldOpenNativePushAction/);
  assert.match(client, /apiClient\.post\(request\.path, request\.body\)/);
  assert.match(client, /Authorization: `Bearer \$\{token\}`/);
  assert.match(client, /apiClient\.delete\(request\.path,/);
  assert.match(manager, /<NativePushContext\.Provider value=\{controller\}>/);
  assert.match(layout, /<NativePushManager>/);
  assert.match(layout, /<HideInNativeApp>\s*<InstallPrompt \/>\s*<PushPrompt \/>\s*<IOSInstallHint \/>\s*<\/HideInNativeApp>/);
  assert.match(gate, /if \(isNative\) return null/);

  const authPause = auth.indexOf('setNativePushSyncPaused(true)');
  const authUnregister = auth.indexOf('unregisterStoredNativePush({ mainSignedIn: true })');
  const authRefresh = auth.indexOf('supraspace:refresh-crm-token');
  const authLogout = auth.indexOf('apiClient.post("/api/auth/logout")');
  const authUnpause = auth.lastIndexOf('setNativePushSyncPaused(false)');
  assert.ok(authPause > 0 && authPause < authUnregister);
  assert.ok(authUnregister < authRefresh && authRefresh < authLogout);
  assert.ok(authLogout < authUnpause);
  const spaceUnregister = space.indexOf('unregisterStoredNativePush({ mainSignedIn: true })');
  const spaceLogout = space.indexOf("apiClient.post('/api/auth/logout')");
  assert.ok(spaceUnregister > 0 && spaceUnregister < spaceLogout);
});
