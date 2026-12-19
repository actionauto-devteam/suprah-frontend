import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

function load(relativePath, dependencies = {}) {
  const source = fs.readFileSync(new URL(relativePath, import.meta.url), 'utf8');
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

const mentions = load('../src/lib/deal-desk/mentions.ts');
const nativePush = load('../src/lib/native-push.ts', { './deal-desk/mentions': mentions });
const notificationUtils = load('../src/components/notifications/notification-utils.ts', {
  'lucide-react': new Proxy({}, { get: () => function Icon() {} }),
  '@/lib/customer-shipment-tracking': { shipmentNotificationRoute: () => null },
  '@/lib/notification-lead-route': { leadNotificationRoute: () => null },
  '@/lib/deal-desk/mentions': mentions,
  './notification-preference-categories': {
    notificationPreferenceCategories: [],
    adminNotificationPreferenceCategories: [],
  },
});

const jane = { id: 'user-jane', name: 'Jane Doe', email: 'jane@shop.test', role: 'Sales', onDeal: true };
const aaron = { id: 'user-aaron', name: 'Aaron Gonzalez Navarro', email: 'aaron@shop.test', role: 'Finance' };
const shorter = { id: 'user-aaron-short', name: 'Aaron Gonzalez', role: 'Desk' };
const otherJane = { id: 'user-jane-2', name: 'Jane Doe', role: 'Desk' };
const people = [jane, aaron, shorter, otherJane];

test('an @ at the caret opens a query and a finished sentence does not', () => {
  assert.deepEqual(mentions.mentionQueryAtCaret('Hey @Ja', 7), { anchor: 4, query: 'Ja' });
  assert.deepEqual(mentions.mentionQueryAtCaret('@', 1), { anchor: 0, query: '' });
  assert.deepEqual(mentions.mentionQueryAtCaret('Ping @Jane Doe', 14), { anchor: 5, query: 'Jane Doe' });
  assert.equal(mentions.mentionQueryAtCaret('email jane@shop.test', 18), null);
  assert.equal(mentions.mentionQueryAtCaret('See @Jane Doe about the contract today', 38), null);
  assert.equal(mentions.mentionQueryAtCaret('Hey @Ja', 3), null);
});

test('inserting a mention keeps @Name and removing it leaves the sentence', () => {
  const inserted = mentions.insertMention('Hey @Ja', 4, 7, 'Jane Doe');
  assert.equal(inserted.text, 'Hey @Jane Doe ');
  assert.equal(inserted.caret, 14);
  assert.equal(mentions.removeMention('Hey @Jane Doe please look', 'jane doe'), 'Hey please look');
  assert.equal(mentions.removeMention('(@Jane Doe)', 'Jane Doe'), '()');
});

test('mention ids come from @Name and from @[Name](id), never from an email', () => {
  const body = 'Hey @Jane Doe and @Aaron Gonzalez Navarro — jane@shop.test, not @Aaron.';
  assert.deepEqual(mentions.extractMentionIds(body, people), ['user-jane', 'user-jane-2', 'user-aaron']);
  assert.deepEqual(
    mentions.extractMentionIds('See @[Jane Doe](user-jane) and @[Pat](not an id)', people),
    ['user-jane', 'user-jane-2'],
  );
  assert.deepEqual(mentions.messageMentionPayload(`  ${body}  `, people), {
    body,
    mentions: ['user-jane', 'user-jane-2', 'user-aaron'],
  });
});

test('rendered mentions split out the chip and leave the rest of the sentence', () => {
  assert.deepEqual(mentions.splitMentionText('Hey @Jane Doe, look', ['Jane Doe']), [
    { kind: 'text', text: 'Hey ' },
    { kind: 'mention', text: '@Jane Doe' },
    { kind: 'text', text: ', look' },
  ]);
  assert.deepEqual(mentions.splitMentionText('Token @[Jane Doe](user-jane) here', []), [
    { kind: 'text', text: 'Token ' },
    { kind: 'mention', text: '@Jane Doe' },
    { kind: 'text', text: ' here' },
  ]);
  assert.deepEqual(mentions.splitMentionText('jane@shop.test', ['shop']), [
    { kind: 'text', text: 'jane@shop.test' },
  ]);
});

test('the picker searches deal people first, then the rest of the org', () => {
  const directory = mentions.mergeMentionPeople([
    mentions.participantPeople({
      salesperson: { id: 'user-jane', name: 'Jane Doe' },
      reviewer: { id: 'user-aaron', name: 'Aaron Gonzalez Navarro' },
      financeManager: null,
      offer: { fmId: 'user-pat', fmName: 'Pat Lee' },
      createdBy: { id: 'user-jane', name: 'Jane Doe' },
    }),
    mentions.peopleFromDirectory([
      { id: 'user-jane', name: 'Jane Doe', email: 'jane@shop.test', role: 'Sales' },
      { id: 'user-sam', name: 'Sam Lee', email: 'sam@shop.test', role: 'Titles' },
      { id: '', name: 'Nobody' },
    ]),
  ]);
  assert.deepEqual(directory.find((person) => person.id === 'user-jane'), {
    id: 'user-jane',
    name: 'Jane Doe',
    email: 'jane@shop.test',
    role: 'Salesperson',
    onDeal: true,
  });
  assert.equal(directory.find((person) => person.id === 'user-pat').role, 'Finance');
  assert.deepEqual(
    mentions.filterMentionCandidates(directory, '').map((person) => person.id).slice(0, 3),
    ['user-aaron', 'user-jane', 'user-pat'],
  );
  assert.deepEqual(mentions.filterMentionCandidates(directory, 'sam@').map((person) => person.name), ['Sam Lee']);
  assert.deepEqual(mentions.filterMentionCandidates(directory, 'titles').map((person) => person.id), ['user-sam']);
  assert.equal(mentions.filterMentionCandidates(directory, '', 2).length, 2);
});

test('a deal notification url or deal id opens that deal and nothing else', () => {
  const origin = 'https://www.suprah-app.com';
  assert.equal(
    mentions.dealDeskNotificationHref({ url: 'https://www.suprah-app.com/crm/deal-desk/deal-193?thread=1' }, origin),
    'https://www.suprah-app.com/crm/deal-desk/deal-193?thread=1',
  );
  assert.equal(
    mentions.dealDeskNotificationHref({ url: '/crm/deal-desk/deal-193' }, origin),
    'https://www.suprah-app.com/crm/deal-desk/deal-193',
  );
  assert.equal(
    mentions.dealDeskNotificationHref({ dealId: 'deal-193' }, origin),
    'https://www.suprah-app.com/crm/deal-desk/deal-193',
  );
  assert.equal(
    mentions.dealDeskNotificationPath({ url: '/notifications', dealId: 'deal-193' }),
    '/crm/deal-desk/deal-193',
  );
  assert.equal(mentions.dealDeskNotificationPath({ url: '/crm/supra-space?conversationId=room', dealId: 'deal-193' }), null);
  assert.equal(mentions.dealDeskNotificationPath({ url: '/crm/deal-desk/new' }), null);
  assert.equal(mentions.dealDeskNotificationPath({ dealId: '../admin' }), null);
  assert.equal(mentions.dealDeskNotificationPath({ url: 'https://evil.example/crm/deal-desk/deal-193' }), '/crm/deal-desk/deal-193');
});

test('the notification bell opens a deal mention on that deal', () => {
  const route = (type, metadata) => notificationUtils.getNotificationRoute({
    _id: 'n1',
    type,
    title: 'Mention',
    message: 'Jane mentioned you',
    metadata,
    isRead: false,
    createdAt: '',
    updatedAt: '',
  }, '/crm/deal-desk');
  assert.equal(route('deal_desk_mention', { dealId: 'deal-193' }), '/crm/deal-desk/deal-193');
  assert.equal(route('deal_mention', { route: '/notifications', dealId: 'deal-193' }), '/crm/deal-desk/deal-193');
  assert.equal(route('deal_desk_mention', { route: '/crm/deal-desk/deal-193?thread=1' }), '/crm/deal-desk/deal-193?thread=1');
  assert.equal(route('deal_desk_mention', { route: '/crm/customers/abc', dealId: 'deal-193' }), '/crm/deal-desk/deal-193');
  assert.equal(route('appointment_created', { route: '/crm/appointments?id=1', dealId: 'deal-193' }), '/crm/appointments?id=1');
  assert.equal(route('crm_message', { conversationId: 'room-1', messageId: 'm1' }), '/crm/supra-space?conversationId=room-1&messageId=m1');
  assert.equal(route('general', { route: '/crm/deal-desk/deal-193' }), '/crm/deal-desk/deal-193');
});

test('an iOS notification tap opens the deal from url or dealId', () => {
  const origin = 'https://www.suprah-app.com/crm/deal-desk';
  assert.deepEqual(
    nativePush.resolveNativePushNavigation({ url: 'https://www.suprah-app.com/crm/deal-desk/deal-193' }, origin),
    { action: 'route', path: '/crm/deal-desk/deal-193' },
  );
  assert.deepEqual(
    nativePush.resolveNativePushNavigation({ data: { dealId: 'deal-193' } }, origin),
    { action: 'route', path: '/crm/deal-desk/deal-193' },
  );
  assert.deepEqual(
    nativePush.resolveNativePushNavigation({ url: '/driver', conversationId: 'room_1', messageId: 'msg-9' }, origin),
    { action: 'route', path: '/crm/supra-space?conversationId=room_1&messageId=msg-9' },
  );
});

function bootWorker(origin = 'https://www.suprah-app.com') {
  const compiled = ts.transpileModule(fs.readFileSync(new URL('../src/sw.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const handlers = new Map();
  const shown = [];
  const opened = [];
  const fakeSelf = {
    __SW_MANIFEST: [],
    location: { origin, href: `${origin}/sw.js` },
    navigator: { userAgent: 'Chrome Windows' },
    addEventListener: (name, handler) => handlers.set(name, handler),
    registration: {
      pushManager: { getSubscription: async () => null },
      getNotifications: async () => [],
      showNotification: async (title, options) => shown.push({ title, options }),
    },
    clients: { matchAll: async () => [], openWindow: async (url) => opened.push(url) },
  };
  class Strategy {}
  const require = (name) => name === '@serwist/next/worker' ? { defaultCache: [] }
    : name === 'serwist' ? {
      NetworkFirst: Strategy,
      NetworkOnly: Strategy,
      Serwist: class { addEventListeners() {} },
      setCacheNameDetails() {},
    }
      : name === './lib/deal-desk/mentions' ? mentions
        : { isRecordingApiUrl: () => false };
  const loaded = { exports: {} };
  new Function('require', 'module', 'exports', 'self', 'indexedDB', 'process', 'console', compiled)(
    require,
    loaded,
    loaded.exports,
    fakeSelf,
    { open() { throw new Error('push display must not need credentials'); } },
    { env: {} },
    { error() {}, warn() {}, log() {} },
  );
  const push = async (payload) => {
    const pending = [];
    handlers.get('push')({
      data: { json: () => payload },
      waitUntil: (promise) => pending.push(promise),
    });
    await Promise.all(pending);
  };
  const click = async (notification) => {
    const pending = [];
    handlers.get('notificationclick')({
      notification,
      action: '',
      waitUntil: (promise) => pending.push(promise),
    });
    await Promise.all(pending);
  };
  return { push, click, shown, opened };
}

test('a web push with data.url or data.dealId focuses that deal', async () => {
  const byUrl = bootWorker();
  await byUrl.push({
    title: 'Jane mentioned you',
    body: 'Look at this deal',
    tag: 'deal-mention:deal-193',
    data: { url: 'https://www.suprah-app.com/crm/deal-desk/deal-193', dealId: 'deal-193' },
  });
  assert.equal(byUrl.shown.length, 1);
  assert.equal(byUrl.shown[0].options.data.url, 'https://www.suprah-app.com/crm/deal-desk/deal-193');
  assert.equal(byUrl.shown[0].options.data.dealId, 'deal-193');
  await byUrl.click({ data: byUrl.shown[0].options.data, close() {} });
  assert.deepEqual(byUrl.opened, ['https://www.suprah-app.com/crm/deal-desk/deal-193']);

  const byId = bootWorker();
  await byId.push({
    title: 'Jane mentioned you',
    body: '@you',
    tag: 'deal-mention:deal-200',
    data: { dealId: 'deal-200' },
  });
  assert.equal(byId.shown[0].options.tag, 'deal-mention:deal-200');
  await byId.click({ data: byId.shown[0].options.data, close() {} });
  assert.deepEqual(byId.opened, ['https://www.suprah-app.com/crm/deal-desk/deal-200']);

  const chat = bootWorker('https://suprah.example');
  await chat.push({
    title: 'General',
    body: 'Message',
    tag: 'conversation:general',
    data: { conversationId: 'general', messageId: 'message-1', url: '/crm/supra-space?conversationId=general' },
  });
  await chat.click({ data: chat.shown[0].options.data, close() {} });
  assert.equal(chat.opened[0], 'https://suprah.example/crm/supra-space?conversationId=general&messageId=message-1');
});
