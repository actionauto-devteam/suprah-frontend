import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));

function load(file) {
  const { outputText } = ts.transpileModule(fs.readFileSync(`${file}.ts`, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}

const guard = load(path.join(SRC, 'lib/blob-navigation-guard'));
const navigation = load(path.join(SRC, 'lib/navigation'));

function loadWithDeps(relativePath, dependencies = {}) {
  const source = fs.readFileSync(path.join(SRC, relativePath), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const loaded = { exports: {} };
  const require = (id) => {
    if (Object.prototype.hasOwnProperty.call(dependencies, id)) return dependencies[id];
    throw new Error(`Unexpected import ${id} from ${relativePath}`);
  };
  new Function('module', 'exports', 'require', compiled)(loaded, loaded.exports, require);
  return loaded.exports;
}

const mentions = loadWithDeps('lib/deal-desk/mentions.ts');
const notificationUtils = loadWithDeps('components/notifications/notification-utils.ts', {
  'lucide-react': new Proxy({}, { get: () => function Icon() {} }),
  '@/lib/customer-shipment-tracking': { shipmentNotificationRoute: () => null },
  '@/lib/notification-lead-route': { leadNotificationRoute: () => null },
  '@/lib/deal-desk/mentions': mentions,
  './notification-preference-categories': {
    notificationPreferenceCategories: [],
    adminNotificationPreferenceCategories: [],
  },
});

test('blob URLs are recognized and rejected as top-level targets', () => {
  assert.equal(guard.isBlobUrl('blob:https://www.suprah-app.com/11111111-1111-1111-1111-111111111111'), true);
  assert.equal(guard.isBlobUrl('  BLOB:https://www.suprah-app.com/abc '), true);
  assert.equal(guard.isBlobUrl('https://www.suprah-app.com/'), false);
  assert.equal(guard.isBlobUrl('/crm/leads'), false);
  assert.equal(guard.isUnsafeNavigationUrl('javascript:alert(1)'), true);
  assert.equal(guard.isUnsafeNavigationUrl('data:text/html,hi'), true);
  assert.equal(navigation.sanitizeRedirectUrl('blob:https://www.suprah-app.com/abc'), null);
  assert.equal(navigation.sanitizeRedirectUrl('javascript:alert(1)'), null);
  assert.equal(navigation.sanitizeRedirectUrl('/'), '/');
});

test('a blob anchor navigates the tab only when it is not a download or a new window', () => {
  assert.equal(guard.blobAnchorWouldNavigateTop({ href: 'blob:https://www.suprah-app.com/abc' }), true);
  assert.equal(guard.blobAnchorWouldNavigateTop({
    href: 'blob:https://www.suprah-app.com/abc',
    download: 'notes.txt',
  }), false);
  assert.equal(guard.blobAnchorWouldNavigateTop({
    getAttribute: (name) => (name === 'href' ? 'blob:https://www.suprah-app.com/abc' : null),
    hasAttribute: (name) => name === 'download',
    target: '',
  }), false);
  assert.equal(guard.blobAnchorWouldNavigateTop({
    href: 'blob:https://www.suprah-app.com/abc',
    target: '_blank',
  }), false);
  assert.equal(guard.blobAnchorWouldNavigateTop({ href: 'https://www.suprah-app.com/report.pdf' }), false);
});

test('the dashboard shell does not probe Chime backgrounds on login', () => {
  const hook = fs.readFileSync(path.join(SRC, 'hooks/useSuprahMeet.ts'), 'utf8');
  const provider = fs.readFileSync(path.join(SRC, 'components/suprah-meet/MeetSessionProvider.tsx'), 'utf8');
  const layout = fs.readFileSync(path.join(SRC, 'app/layout.tsx'), 'utf8');
  const guest = fs.readFileSync(path.join(SRC, 'app/(dashboard)/meet/[code]/page.tsx'), 'utf8');

  assert.match(hook, /probeBackgrounds === true/);
  assert.match(hook, /if \(!probeBackgrounds\) return;/);
  assert.match(provider, /useSuprahMeet\(\{ probeBackgrounds \}\)/);
  assert.match(provider, /activeCode/);
  assert.doesNotMatch(provider, /useSuprahMeet\(\)/);
  assert.match(layout, /<BlobNavigationGuard \/>/);
  assert.match(guest, /probeBackgrounds: true/);
});

test('notification routes never hand a blob URL to the router', () => {
  const route = notificationUtils.getNotificationRoute({
    _id: 'n1',
    type: 'general',
    title: 'Open',
    message: 'Open this',
    metadata: { route: 'blob:https://www.suprah-app.com/11111111-1111-1111-1111-111111111111' },
    isRead: false,
    createdAt: '',
    updatedAt: '',
  }, '/');
  assert.equal(route, '/notifications');
  assert.equal(notificationUtils.getNotificationRoute({
    _id: 'n2',
    type: 'general',
    title: 'Open',
    message: 'Open this',
    metadata: { route: '/crm/leads' },
    isRead: false,
    createdAt: '',
    updatedAt: '',
  }, '/'), '/crm/leads');

  const sound = fs.readFileSync(path.join(SRC, 'lib/notification-sound.ts'), 'utf8');
  const worker = fs.readFileSync(path.join(SRC, 'sw.ts'), 'utf8');
  assert.match(sound, /protocol === 'blob:'/);
  assert.match(worker, /fallbackUrl\.protocol === "blob:"/);
  assert.match(worker, /url\.protocol === "blob:"/);
});
