import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const source = (relative) => ts.transpileModule(fs.readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

const STORE = source('../src/lib/communicationStore.ts');
const HOOK = source('../src/hooks/useTelnyxRTC.ts');
const PHONE = source('../src/lib/incomingCallPhone.ts');

function memoryStorage() {
  const items = {};
  Object.defineProperties(items, {
    getItem: { value: (key) => (Object.prototype.hasOwnProperty.call(items, key) ? items[key] : null) },
    setItem: { value: (key, value) => { items[key] = String(value); } },
    removeItem: { value: (key) => { delete items[key]; } },
  });
  return items;
}

function load(code, deps, globals) {
  const module = { exports: {} };
  const require = (name) => {
    if (name in deps) return deps[name];
    throw new Error(`unexpected import ${name}`);
  };
  const names = Object.keys(globals);
  new Function('require', 'module', 'exports', ...names, code)(require, module, module.exports, ...names.map((name) => globals[name]));
  return module.exports;
}

function harness({ serverTabs = true, claimReplies = [], logReplies = [], answeredReplies = [], browser = { localStorage: memoryStorage(), held: new Set() } } = {}) {
  const sessionStorage = memoryStorage();
  const listeners = {};
  const window = {
    sessionStorage,
    localStorage: browser.localStorage,
    __AUTH_TOKEN__: 'token-abc',
    addEventListener: (type, listener) => { (listeners[type] ||= []).push(listener); },
    removeEventListener: () => undefined,
  };
  const pageListeners = {};
  const document = {
    visibilityState: 'visible',
    createElement: () => ({ style: {} }),
    body: { appendChild: () => undefined },
    addEventListener: (type, listener) => { (pageListeners[type] ||= []).push(listener); },
    removeEventListener: () => undefined,
  };
  const longTimers = [];
  const intervals = [];
  const timers = {
    setTimeout: (fn, ms, ...args) => {
      if (ms >= 20_000) {
        longTimers.push({ fn, ms });
        return 0;
      }
      return setTimeout(fn, ms, ...args);
    },
    setInterval: (fn) => {
      intervals.push(fn);
      return 0;
    },
  };
  const navigator = {
    mediaDevices: { getUserMedia: async () => ({}) },
    locks: {
      request: (name, _options, callback) => {
        if (browser.held.has(name)) return Promise.resolve(callback(null));
        browser.held.add(name);
        callback({ name });
        return Promise.resolve();
      },
    },
  };
  const posts = [];
  const fetches = [];
  const clients = [];
  class FakeRTC {
    constructor(options) {
      this.options = options;
      this.handlers = {};
      this.connected = false;
      this.disconnects = 0;
      this.calls = [];
      clients.push(this);
      window.addEventListener('beforeunload', () => {
        this.calls.filter((call) => call.state !== 'hangup').forEach((call) => {
          Object.assign(call, { state: 'hangup', cause: 'USER_BUSY' });
          this.emit('telnyx.notification', { type: 'callUpdate', call });
        });
      });
    }
    on(event, handler) { (this.handlers[event] ||= []).push(handler); }
    off(event, handler) { this.handlers[event] = (this.handlers[event] || []).filter((item) => item !== handler); }
    emit(event, data) { (this.handlers[event] || []).forEach((handler) => handler(data)); }
    async connect() {
      this.connected = true;
      setTimeout(() => this.emit('telnyx.ready'), 0);
    }
    disconnect() {
      this.connected = false;
      this.disconnects += 1;
    }
    async setAudioSettings() { return undefined; }
    newCall(options) {
      const call = { id: `out-${this.calls.length + 1}`, state: 'new', direction: 'outbound', options, hangup() { this.hungUp = true; }, muteAudio() { this.muted = true; }, unmuteAudio() { this.muted = false; } };
      this.calls.push(call);
      return call;
    }
  }
  let tokens = 0;
  const apiClient = {
    post: async (url, body) => {
      posts.push({ url, body });
      if (url.endsWith('/rtc/token')) {
        tokens += 1;
        return { data: { data: { token: `token-${tokens}`, sipUsername: `sip-${tokens}`, callerNumber: '+18015550100', tabKey: serverTabs ? body?.tabKey ?? null : null } } };
      }
      if (url.endsWith('/claim')) {
        const reply = claimReplies.shift();
        if (reply) return reply(url, body);
        return claimOk(url, body, 5);
      }
      if (url.endsWith('/calls/log')) {
        const reply = logReplies.shift();
        if (reply) return reply(url, body);
        if (body?.event === 'start') return { data: { data: { call: { _id: `log-${posts.length}`, from: '+18015550100' } } } };
      }
      if (url.endsWith('/answered')) {
        const reply = answeredReplies.shift();
        if (reply) return reply(url, body);
      }
      return { data: { data: {} } };
    },
  };
  const effects = [];
  const phoneLib = load(PHONE, {}, {});
  const store = load(STORE, { react: { useSyncExternalStore: () => undefined }, '@/lib/socket.client': { getSocket: () => null }, '@/lib/incomingCallPhone': phoneLib }, { window });
  const hook = load(HOOK, {
    '@/lib/incomingCallPhone': phoneLib,
    react: { useCallback: (fn) => fn, useEffect: (fn) => { effects.push(fn); } },
    '@telnyx/webrtc': { TelnyxRTC: FakeRTC },
    sonner: { toast: { info: () => undefined } },
    '@/lib/api-client': { apiClient },
    '@/lib/timezone': { fmtShortDateTimeMDT: () => '' },
    '@/lib/communicationStore': store,
    '@/lib/phoneDialing': load(source('../src/lib/phoneDialing.ts'), {}, {}),
    '@/lib/callMicrophone': {
      MICROPHONE_PROBLEM_MESSAGES: { blocked: 'Microphone blocked.' },
      microphoneProblem: () => 'blocked',
      openMicrophone: async () => ({ stream: { getTracks: () => [] }, deviceId: '', fellBack: false }),
      rememberMicrophone: () => undefined,
      savedMicrophoneId: () => '',
    },
  }, { window, document, navigator, crypto: globalThis.crypto, fetch: async (url, init) => { fetches.push({ url, init }); return { ok: true }; }, ...timers });
  const api = hook.useTelnyxRTC();
  effects.forEach((effect) => effect());
  return { api, hook, store, posts, fetches, clients, listeners, pageListeners, document, window, longTimers, intervals, sessionStorage, state: () => store.getCommState() };
}

const claimOk = (url, body, revision) => ({ data: { data: { call: { _id: url.split('/calls/')[1].split('/')[0], status: 'answering', routing: { revision } }, tabKey: body?.tabKey ?? null } } });
const ringing = (revision = 4, id = 'call-1') => ({ _id: id, status: 'ringing', direction: 'inbound', from: '+18015550111', to: '+13855100468', routing: { revision }, createdAt: new Date().toISOString() });
const meta = { phoneNumber: '+18015550111', displayName: 'Pat' };
const invite = () => ({ state: 'ringing', direction: 'inbound', answered: false, answer() { this.answered = true; }, hangup() { this.hungUp = true; } });
const tokenPosts = (h) => h.posts.filter((post) => post.url.endsWith('/rtc/token'));
const claimPosts = (h) => h.posts.filter((post) => post.url.endsWith('/claim'));
const flush = () => new Promise((resolve) => setTimeout(resolve, 5));

async function until(check) {
  for (let i = 0; i < 100 && !check(); i += 1) await flush();
}

test('opening the CRM does not log the phone line in; answering logs this tab in with its own key and claims with it', async () => {
  const h = harness();
  assert.equal(tokenPosts(h).length, 0);
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  const [token] = tokenPosts(h);
  assert.match(token.body.tabKey, /^[a-z0-9]{12,40}:0$/);
  assert.deepEqual(claimPosts(h)[0].body, { tabKey: token.body.tabKey });
  assert.equal(h.state().incomingCalls.length, 0);
  assert.equal(h.sessionStorage.getItem('suprah-dismissed-calls'), null);
  assert.equal(h.state().activeCall.claimedRevision, 5);
  assert.equal(h.state().activeCall.claiming, false);
});

test('the call that arrives is answered, and the browser reports the pick-up for the claimed round', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  const call = invite();
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call });
  assert.equal(call.answered, true);
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(call, { state: 'active' }) });
  await flush();
  const answered = h.posts.find((post) => post.url.endsWith('/calls/call-1/answered')).body;
  assert.equal(answered.revision, 5);
  assert.deepEqual(Object.keys(answered.timings).sort(), ['claimToLeg', 'legToActive', 'lineToClaim', 'micToLine', 'tapToMic']);
  assert.ok(Object.values(answered.timings).every((ms) => Number.isInteger(ms) && ms >= 0));
  assert.equal(answered.lineReused, false);
  assert.equal(answered.resumed, false);
  assert.equal(h.state().activeCall.phase, 'active');
});

test('an old ringing update while answering, or for the claimed round, does not drop the call; a real re-route does', async () => {
  let release = () => undefined;
  const h = harness({
    claimReplies: [(url, body) => new Promise((resolve) => {
      release = () => resolve(claimOk(url, body, 5));
    })],
  });
  h.store.commActions.upsertCall(ringing(4));
  const answering = h.api.answerInbound('call-1', meta);
  await until(() => claimPosts(h).length > 0);
  h.store.commActions.upsertCall(ringing(4));
  assert.equal(h.state().activeCall?.callLogId, 'call-1');
  assert.equal(h.state().incomingCalls.length, 0);
  release();
  await answering;
  h.store.commActions.upsertCall(ringing(5));
  assert.equal(h.state().activeCall?.callLogId, 'call-1');
  assert.equal(h.state().incomingCalls.length, 0);
  h.store.commActions.upsertCall(ringing(7));
  assert.equal(h.state().activeCall, null);
  assert.match(h.state().callNotice, /ringing for your teammates again/);
  assert.equal(h.state().incomingCalls[0]._id, 'call-1');
});

test('a dismissed call rings again after it is sent to the next team', () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing(4));
  h.store.commActions.dismissIncoming('call-1');
  h.store.commActions.upsertCall(ringing(4));
  assert.equal(h.state().incomingCalls.length, 0);
  h.store.commActions.upsertCall(ringing(6));
  assert.equal(h.state().incomingCalls.length, 1);
});

test('a lost phone-line connection during a call keeps the call; when idle the line is dropped and the next answer reconnects', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  const call = invite();
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call });
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(call, { state: 'active' }) });
  h.clients[0].emit('telnyx.socket.close');
  assert.equal(h.clients[0].disconnects, 0);
  assert.equal(h.state().activeCall.phase, 'active');
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(call, { state: 'hangup' }) });
  assert.equal(h.state().activeCall, null);
  h.clients[0].emit('telnyx.socket.close');
  assert.equal(h.clients[0].disconnects, 1);
  h.store.commActions.upsertCall(ringing(9, 'call-2'));
  await h.api.answerInbound('call-2', meta);
  assert.equal(h.clients.length, 2);
});

test('with its own tab line the next answer reuses the line; on the shared line it logs in again like before', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing(4, 'call-1'));
  await h.api.answerInbound('call-1', meta);
  h.api.hangup();
  h.store.commActions.upsertCall(ringing(4, 'call-2'));
  await h.api.answerInbound('call-2', meta);
  assert.equal(tokenPosts(h).length, 1);

  const shared = harness({ serverTabs: false });
  shared.store.commActions.upsertCall(ringing(4, 'call-1'));
  await shared.api.answerInbound('call-1', meta);
  shared.api.hangup();
  shared.store.commActions.upsertCall(ringing(4, 'call-2'));
  await shared.api.answerInbound('call-2', meta);
  assert.equal(tokenPosts(shared).length, 2);
  assert.equal(shared.clients[0].disconnects, 1);
  assert.deepEqual(claimPosts(shared)[1].body, {});
});

test('a claim refused because the tab line is gone gets a new line and tries once more', async () => {
  const h = harness({ claimReplies: [() => Promise.reject(Object.assign(new Error('gone'), { response: { status: 428 } }))] });
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  assert.equal(tokenPosts(h).length, 2);
  assert.equal(claimPosts(h).length, 2);
  assert.equal(h.clients[0].disconnects, 1);
  assert.equal(h.state().activeCall.claimedRevision, 5);
});

test('signing out drops an idle phone line', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  h.api.hangup();
  h.listeners['suprah:clear-private-cache'].forEach((listener) => listener());
  assert.equal(h.clients[0].disconnects, 1);
});

test('a phone session copied by Duplicate tab is cleared before logging in, and two tabs in one browser get different lines', async () => {
  const browser = { localStorage: memoryStorage(), held: new Set() };
  const one = harness({ browser });
  const two = harness({ browser });
  two.sessionStorage.setItem('telnyx-voice-sdk-session-id', 'copied');
  two.sessionStorage.setItem('other-key', 'keep');
  one.store.commActions.upsertCall(ringing());
  two.store.commActions.upsertCall(ringing());
  await one.api.answerInbound('call-1', meta);
  await two.api.answerInbound('call-1', meta);
  const [first] = tokenPosts(one);
  const [second] = tokenPosts(two);
  assert.equal(first.body.tabKey.split(':')[0], second.body.tabKey.split(':')[0]);
  assert.notEqual(first.body.tabKey, second.body.tabKey);
  assert.equal(two.sessionStorage.getItem('telnyx-voice-sdk-session-id'), null);
  assert.equal(two.sessionStorage.getItem('other-key'), 'keep');
});

test('pressing Call twice while the line connects places only one call', async () => {
  const h = harness();
  const first = h.api.dial('+18015550123', { displayName: 'Pat' });
  await assert.rejects(h.api.dial('+18015550123', { displayName: 'Pat' }), /already starting/);
  await first;
  assert.equal(h.clients[0].calls.length, 1);
});

test('a line that reports an error while idle is dropped, and the next answer logs in again', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing(4, 'call-1'));
  await h.api.answerInbound('call-1', meta);
  h.api.hangup();
  h.clients[0].emit('telnyx.error', new Error('Fail to register the user'));
  assert.equal(h.clients[0].disconnects, 1);
  h.store.commActions.upsertCall(ringing(4, 'call-2'));
  await h.api.answerInbound('call-2', meta);
  assert.equal(h.clients.length, 2);
});

test('a late call from an answer the rep gave up on is not reported as the next call', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing(4, 'call-1'));
  await h.api.answerInbound('call-1', meta);
  h.api.hangup();
  h.store.commActions.upsertCall(ringing(4, 'call-2'));
  await h.api.answerInbound('call-2', meta);
  const late = invite();
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: late });
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(late, { state: 'active' }) });
  await flush();
  assert.equal(h.posts.some((post) => post.url.endsWith('/answered')), false);
});

test('if the call moves to the next team while Answer is still connecting, the tab stops connecting and shows it ringing again', async () => {
  let release = () => undefined;
  const h = harness({ claimReplies: [(url, body) => new Promise((resolve) => { release = () => resolve(claimOk(url, body, 5)); })] });
  h.store.commActions.upsertCall(ringing(4));
  const answering = h.api.answerInbound('call-1', meta);
  await until(() => claimPosts(h).length > 0);
  h.store.commActions.upsertCall(ringing(7));
  assert.equal(h.state().activeCall?.callLogId, 'call-1');
  release();
  await answering;
  assert.equal(h.state().activeCall, null);
  assert.match(h.state().callNotice, /ringing for your teammates again/);
  assert.equal(h.state().incomingCalls[0]?._id, 'call-1');
});

test('the regular ringing check also clears a call stuck on connecting after it moved on', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing(4));
  await h.api.answerInbound('call-1', meta);
  h.store.commActions.replaceRinging([ringing(5)], Date.now() + 1);
  assert.equal(h.state().activeCall?.callLogId, 'call-1');
  h.store.commActions.replaceRinging([ringing(8)], Date.now() + 1);
  assert.equal(h.state().activeCall, null);
  assert.equal(h.state().incomingCalls[0]?._id, 'call-1');
});

test('after a reconnect during a call, the call keeps its timer and its records', async () => {
  const h = harness();
  await h.api.dial('+18015550123', { displayName: 'Pat' });
  const original = h.clients[0].calls[0];
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(original, { state: 'active' }) });
  const startedAt = h.state().activeCall.startedAt;
  await new Promise((resolve) => setTimeout(resolve, 15));
  const recovered = { id: original.id, state: 'active', direction: 'outbound', hangup() { return undefined; } };
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: recovered });
  assert.equal(h.state().activeCall.startedAt, startedAt);
  assert.equal(recovered.__clientCallId, original.__clientCallId);
  const reports = (event) => h.posts.filter((post) => post.url.endsWith('/calls/log') && post.body?.event === event);
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(original, { state: 'destroy' }) });
  assert.equal(h.state().activeCall?.phase, 'active');
  assert.equal(reports('end').length, 0);
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(recovered, { state: 'hangup' }) });
  await flush();
  assert.equal(reports('end').length, 1);
  assert.equal(reports('answered').length, 1);
  assert.equal(h.state().activeCall, null);
});

test('if the server did not send the call to this tab line, the tab goes back to the shared line', async () => {
  const h = harness({ claimReplies: [(url) => ({ data: { data: { call: { _id: url.split('/calls/')[1].split('/')[0], status: 'answering', routing: { revision: 5 } } } } })] });
  h.store.commActions.upsertCall(ringing(4, 'call-1'));
  await h.api.answerInbound('call-1', meta);
  assert.equal(h.clients[0].disconnects, 1);
});

test('a call that comes back on hold after a reconnect is taken over, so mute and hang-up still reach it', async () => {
  const h = harness();
  await h.api.dial('+18015550123', { displayName: 'Pat' });
  const original = h.clients[0].calls[0];
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(original, { state: 'active' }) });
  const recovered = { id: original.id, state: 'recovering', direction: 'outbound', hangup() { this.hungUp = true; }, muteAudio() { this.muted = true; }, unmuteAudio() { this.muted = false; } };
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: recovered });
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(recovered, { state: 'held' }) });
  h.api.toggleMute();
  assert.equal(recovered.muted, true);
  h.api.hangup();
  assert.equal(recovered.hungUp, true);
  assert.equal(original.hungUp, undefined);
});

test('after a teammate takes the call, an old ringing update seen while answering does not bring the card back', async () => {
  let reject = () => undefined;
  const h = harness({ claimReplies: [() => new Promise((_resolve, fail) => { reject = () => fail(Object.assign(new Error('taken'), { response: { status: 409 } })); })] });
  h.store.commActions.upsertCall(ringing(4));
  const answering = h.api.answerInbound('call-1', meta).catch((error) => error);
  await until(() => claimPosts(h).length > 0);
  h.store.commActions.upsertCall(ringing(6));
  reject();
  const error = await answering;
  assert.equal(error?.response?.status, 409);
  assert.equal(h.state().incomingCalls.length, 0);

  let fail502 = () => undefined;
  const other = harness({ claimReplies: [() => new Promise((_resolve, fail) => { fail502 = () => fail(Object.assign(new Error('bridge'), { response: { status: 502 } })); })] });
  other.store.commActions.upsertCall(ringing(4));
  const second = other.api.answerInbound('call-1', meta).catch((problem) => problem);
  await until(() => claimPosts(other).length > 0);
  other.store.commActions.upsertCall(ringing(6));
  other.store.commActions.upsertCall({ ...ringing(7), status: 'answering' });
  fail502();
  await second;
  assert.equal(other.state().incomingCalls.length, 0);
});

test('if a rep gives up on a call whose answer then fails, the next call still reports its pick-up', async () => {
  let reject = () => undefined;
  const h = harness({ claimReplies: [() => new Promise((_resolve, fail) => { reject = () => fail(Object.assign(new Error('taken'), { response: { status: 409 } })); })] });
  h.store.commActions.upsertCall(ringing(4, 'call-1'));
  const first = h.api.answerInbound('call-1', meta).catch(() => undefined);
  await until(() => claimPosts(h).length > 0);
  h.api.hangup();
  reject();
  await first;
  h.store.commActions.upsertCall(ringing(4, 'call-2'));
  await h.api.answerInbound('call-2', meta);
  const call = invite();
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call });
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(call, { state: 'active' }) });
  await flush();
  assert.equal(h.posts.some((post) => post.url.endsWith('/calls/call-2/answered')), true);
});

test('a short connection error while a call is being answered keeps the line', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing(4));
  await h.api.answerInbound('call-1', meta);
  h.clients[0].emit('telnyx.error', new Error('offline'));
  h.clients[0].emit('telnyx.socket.close');
  assert.equal(h.clients[0].disconnects, 0);
});

test('pressing Answer while a call is still starting gets a clear message instead of being ignored', async () => {
  const h = harness();
  const starting = h.api.dial('+18015550123', { displayName: 'Pat' });
  h.store.commActions.upsertCall(ringing(4, 'call-9'));
  await assert.rejects(h.api.answerInbound('call-9', meta), /already starting/);
  await starting;
  assert.equal(h.clients[0].calls.length, 1);
});

const answeredPosts = (h) => h.posts.filter((post) => post.url.endsWith('/answered'));
const logPosts = (h, event) => h.posts.filter((post) => post.url.endsWith('/calls/log') && post.body?.event === event);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const httpError = (status, message = 'failed') => Object.assign(new Error(message), { response: status ? { status, data: { message } } : undefined });

test('Phase 92: the pick-up note is sent again when it fails, and stops once the server has it', async () => {
  const h = harness({ answeredReplies: [async () => { throw httpError(undefined, 'Network Error'); }] });
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  const call = invite();
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call });
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(call, { state: 'active' }) });
  await flush();
  assert.equal(answeredPosts(h).length, 1);
  await sleep(1700);
  assert.equal(answeredPosts(h).length, 2);
  assert.equal(answeredPosts(h)[1].body.revision, 5);
  assert.deepEqual(answeredPosts(h)[1].body, answeredPosts(h)[0].body);
  await sleep(1700);
  assert.equal(answeredPosts(h).length, 2);
});

test('Phase 92: if the answer request fails after the call already reached this tab, the call stays on screen', async () => {
  let h;
  const live = invite();
  h = harness({
    claimReplies: [async () => {
      h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: live });
      h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(live, { state: 'active' }) });
      throw httpError(undefined, 'Network Error');
    }],
  });
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  assert.equal(live.answered, true);
  assert.equal(live.hungUp, undefined);
  assert.equal(h.state().activeCall?.phase, 'active');
  assert.equal(h.state().activeCall?.claiming, false);
  h.api.hangup();
  assert.equal(live.hungUp, true);
});

test('Phase 92: a number typed with spaces and dashes is dialed in full; a short number is refused before calling', async () => {
  const h = harness();
  await h.api.dial('(801) 555-0123', { displayName: 'Pat' });
  assert.equal(h.clients[0].calls[0].options.destinationNumber, '+18015550123');
  assert.equal(logPosts(h, 'start')[0].body.toPhone, '+18015550123');
  assert.equal(h.state().activeCall.phoneNumber, '+18015550123');
  const short = harness();
  await assert.rejects(short.api.dial('555-0123'), /area code/);
  await assert.rejects(short.api.dial('*67 801 555 1234'), /area code/);
  await assert.rejects(short.api.dial('801-555-1234#12'), /area code/);
  await assert.rejects(short.api.dial('+1 801 555 123'), /area code/);
  await assert.rejects(short.api.dial('801-555-1234 x22'), /area code/);
  await assert.rejects(short.api.dial('801-555-123 x4'), /area code/);
  assert.equal(short.clients.length, 0);
  assert.equal(logPosts(short, 'start').length, 0);
  const abroad = harness();
  await abroad.api.dial('+44 20 7946 0958');
  assert.equal(abroad.clients[0].calls[0].options.destinationNumber, '+442079460958');
});

test('Phase 92: a call is only placed once its record is saved; a brief failure is tried once more', async () => {
  const down = harness({ logReplies: [async () => { throw httpError(500); }, async () => { throw httpError(500); }] });
  await assert.rejects(down.api.dial('+18015550123'), /Couldn't start the call/);
  assert.equal(down.clients[0].calls.length, 0);
  assert.equal(down.state().activeCall, null);
  const blip = harness({ logReplies: [async () => { throw httpError(502); }] });
  await blip.api.dial('+18015550123');
  assert.equal(blip.clients[0].calls.length, 1);
  const starts = logPosts(blip, 'start');
  assert.equal(starts.length, 2);
  assert.equal(starts[0].body.clientCallId, starts[1].body.clientCallId);
  const blocked = harness({ logReplies: [async () => { throw httpError(403, 'This customer is marked Do Not Contact.'); }] });
  await assert.rejects(blocked.api.dial('+18015550123'), /Do Not Contact/);
  assert.equal(logPosts(blocked, 'start').length, 1);
  assert.equal(blocked.clients[0].calls.length, 0);
});

test('Phase 92: pressing End marks the call as ended by the rep; closing the page still sends one end report', async () => {
  const h = harness();
  await h.api.dial('+18015550123');
  const call = h.clients[0].calls[0];
  h.api.hangup();
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(call, { state: 'hangup', cause: 'USER_BUSY', sipCode: 486 }) });
  await flush();
  const [end] = logPosts(h, 'end');
  assert.equal(end.body.localHangup, true);
  assert.equal(end.body.hangupCause, 'USER_BUSY');
  assert.equal(end.body.sipCode, 486);
  assert.equal(end.body.talkMs, undefined);

  const page = harness();
  await page.api.dial('+18015550123');
  const live = page.clients[0].calls[0];
  page.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(live, { state: 'active' }) });
  await sleep(30);
  page.listeners.beforeunload.forEach((listener) => listener());
  page.listeners.pagehide.forEach((listener) => listener());
  assert.equal(page.fetches.length, 1);
  const sent = JSON.parse(page.fetches[0].init.body);
  assert.equal(sent.event, 'end');
  assert.equal(sent.localHangup, true);
  assert.equal(sent.hangupCause, 'page-closed');
  assert.equal(typeof sent.talkMs, 'number');
  assert.ok(sent.talkMs >= 20);
  assert.equal(sent.answeredAt, undefined);
  assert.equal(page.fetches[0].init.keepalive, true);
  assert.equal(page.fetches[0].init.headers.Authorization, 'Bearer token-abc');
  assert.equal(page.fetches[0].init.headers['x-impersonate-org-id'], undefined);
  assert.match(page.fetches[0].url, /\/api\/crm\/communications\/calls\/log$/);
  page.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(live, { state: 'hangup' }) });
  await flush();
  assert.equal(logPosts(page, 'end').length, 0);
});

test('Phase 92: a caller who hangs up while the rep is connecting is explained as the caller leaving', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  h.store.commActions.upsertCall({ ...ringing(6), status: 'missed', abandonedAt: new Date().toISOString() });
  assert.equal(h.state().activeCall, null);
  assert.equal(h.state().callNotice, 'The caller hung up before you were connected.');
  const other = harness();
  other.store.commActions.upsertCall(ringing());
  await other.api.answerInbound('call-1', meta);
  other.store.commActions.upsertCall({ ...ringing(6), status: 'missed' });
  assert.equal(other.state().callNotice, "The call couldn't connect to your browser, so it was marked as missed.");
});

test('Phase 92: pressing End while the call record is still saving does not place the call', async () => {
  let release = () => undefined;
  const h = harness({
    logReplies: [(url, body) => new Promise((resolve) => {
      release = () => resolve({ data: { data: { call: { _id: 'log-slow', from: '+18015550100' } } } });
    })],
  });
  const dialing = h.api.dial('+18015550123');
  await until(() => logPosts(h, 'start').length === 1);
  h.api.hangup();
  assert.equal(h.state().activeCall, null);
  release();
  await assert.rejects(dialing, /canceled/);
  await flush();
  assert.equal(h.clients[0].calls.length, 0);
  const [end] = logPosts(h, 'end');
  assert.equal(end.body.hangupCause, 'ended-before-dial');
  assert.equal(end.body.localHangup, true);
});

test('Phase 92: the page-close report keeps the dealership an admin is viewing', async () => {
  const browser = { localStorage: memoryStorage(), held: new Set() };
  browser.localStorage.setItem('admin_impersonate_org_id', 'org-viewed');
  const h = harness({ browser });
  await h.api.dial('+18015550123');
  h.listeners.pagehide.forEach((listener) => listener());
  assert.equal(h.fetches.length, 1);
  assert.equal(h.fetches[0].init.headers['x-impersonate-org-id'], 'org-viewed');
  assert.equal(JSON.parse(h.fetches[0].init.body).talkMs, undefined);
});

test('Phase 92: a call that fails in the browser before it reaches the phone company is saved as failed, not busy', async () => {
  const h = harness();
  await h.api.dial('+18015550123');
  const call = h.clients[0].calls[0];
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(call, { state: 'hangup', cause: 'USER_BUSY', sipCode: null }) });
  await flush();
  const [failed] = logPosts(h, 'failed');
  assert.equal(failed.body.hangupCause, 'call-not-started');
  assert.equal(logPosts(h, 'end').length, 0);
  assert.equal(h.state().callNotice, "The call couldn't start. Please try again.");
  assert.equal(h.state().activeCall, null);

  const busy = harness();
  await busy.api.dial('+18015550123');
  const rung = busy.clients[0].calls[0];
  busy.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(rung, { state: 'trying' }) });
  busy.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(rung, { state: 'hangup', cause: 'USER_BUSY', sipCode: 486 }) });
  await flush();
  const [end] = logPosts(busy, 'end');
  assert.equal(end.body.hangupCause, 'USER_BUSY');
  assert.equal(end.body.sipCode, 486);
  assert.equal(logPosts(busy, 'failed').length, 0);
  assert.equal(busy.state().callNotice, null);
});

test('Phase 92: when the call record cannot be saved, a failed note closes any record the first try saved', async () => {
  const lost = () => Promise.reject(new Error('Network Error'));
  const h = harness({ logReplies: [lost, lost] });
  await assert.rejects(h.api.dial('+18015550123'), /Couldn't start the call/);
  assert.equal(h.clients[0].calls.length, 0);
  assert.equal(logPosts(h, 'start').length, 2);
  const [failed] = logPosts(h, 'failed');
  assert.equal(failed.body.hangupCause, 'not-logged');
  assert.equal(failed.body.clientCallId, logPosts(h, 'start')[0].body.clientCallId);
  assert.equal(h.state().activeCall, null);
});

test('Phase 92: leaving the page during a call also hangs the call up, with one end report', async () => {
  const h = harness();
  await h.api.dial('+18015550123');
  const call = h.clients[0].calls[0];
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(call, { state: 'active' }) });
  h.listeners.pagehide.forEach((listener) => listener({ type: 'pagehide', persisted: true }));
  assert.equal(call.hungUp, true);
  assert.equal(h.fetches.length, 1);
  assert.equal(JSON.parse(h.fetches[0].init.body).hangupCause, 'page-closed');
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(call, { state: 'hangup', cause: 'NORMAL_CLEARING' }) });
  await flush();
  assert.equal(logPosts(h, 'end').length, 0);
  assert.equal(logPosts(h, 'failed').length, 0);
  assert.equal(h.fetches.length, 1);
});

const withHeader = (value) => Object.assign(invite(), { options: { customHeaders: [{ name: 'X-Suprah-Call-Id', value }] } });

function hideFor(h, ms) {
  const realNow = Date.now;
  const end = realNow();
  try {
    h.document.visibilityState = 'hidden';
    Date.now = () => end - ms;
    (h.pageListeners.visibilitychange || []).forEach((listener) => listener());
    h.intervals.forEach((tick) => tick());
    h.document.visibilityState = 'visible';
    Date.now = () => end;
    (h.pageListeners.visibilitychange || []).forEach((listener) => listener());
  } finally {
    Date.now = realNow;
  }
}

async function finishCall(h, client = h.clients[0]) {
  const call = invite();
  client.emit('telnyx.notification', { type: 'callUpdate', call });
  client.emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(call, { state: 'active' }) });
  client.emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(call, { state: 'hangup' }) });
  await flush();
}

test('Phase 98: the phone answers only the leg for the call it took, and hangs up a leg meant for another call', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  const stray = withHeader('call-2');
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: stray });
  assert.equal(stray.answered, false);
  assert.equal(stray.hungUp, true);
  assert.equal(h.state().activeCall.callLogId, 'call-1');
  const mine = withHeader('call-1');
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: mine });
  assert.equal(mine.answered, true);
  const late = withHeader('call-9');
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: late });
  assert.equal(late.answered, false);
  assert.equal(late.hungUp, true);
});

test('Phase 98: when the answer fails on this phone, the rep is told why; pressing End shows nothing', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  const call = Object.assign(invite(), { id: 'leg-1' });
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call });
  h.clients[0].emit('telnyx.error', { callId: 'leg-1', error: { code: 42001 } });
  assert.equal(h.clients[0].disconnects, 0);
  assert.equal(h.state().softphoneReady, true);
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(call, { state: 'hangup', cause: 'USER_BUSY' }) });
  assert.equal(h.state().activeCall, null);
  assert.equal(h.state().callNotice, "Your microphone couldn't start, so the call couldn't connect on this device.");

  const other = harness();
  other.store.commActions.upsertCall(ringing());
  await other.api.answerInbound('call-1', meta);
  const leg = invite();
  other.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: leg });
  other.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(leg, { state: 'hangup' }) });
  assert.equal(other.state().callNotice, 'The call ended before it connected.');
  other.store.commActions.upsertCall({ ...ringing(6), status: 'missed', abandonedAt: new Date().toISOString() });
  assert.equal(other.state().callNotice, 'The caller hung up before you were connected.');

  const ended = harness();
  ended.store.commActions.upsertCall(ringing());
  await ended.api.answerInbound('call-1', meta);
  const mine = invite();
  ended.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: mine });
  ended.api.hangup();
  ended.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(mine, { state: 'hangup' }) });
  assert.equal(ended.state().activeCall, null);
  assert.equal(ended.state().callNotice, null);
});

test('Phase 98: when the call ends before it connects with no problem on this phone, the message says why once the server knows', async () => {
  const moved = harness();
  moved.store.commActions.upsertCall(ringing());
  await moved.api.answerInbound('call-1', meta);
  const leg = invite();
  moved.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: leg });
  moved.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(leg, { state: 'hangup' }) });
  assert.equal(moved.state().callNotice, 'The call ended before it connected.');
  moved.store.commActions.callMovedAway('call-1');
  assert.equal(moved.state().callNotice, "The call couldn't connect to your browser, so it is ringing for your teammates again.");

  const done = harness();
  done.store.commActions.upsertCall(ringing());
  await done.api.answerInbound('call-1', meta);
  const other = invite();
  done.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: other });
  done.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(other, { state: 'hangup' }) });
  done.store.commActions.upsertCall({ ...ringing(6), status: 'completed' });
  assert.equal(done.state().callNotice, 'The call ended before it connected.');
  done.store.commActions.upsertCall({ ...ringing(6, 'call-7'), status: 'missed', abandonedAt: new Date().toISOString() });
  assert.equal(done.state().callNotice, 'The call ended before it connected.');
});

test('Phase 98: "Connecting" clears when the call moves to the next team or a later round is answered by a teammate, never for my own answer', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  assert.equal(h.state().activeCall.callLogId, 'call-1');
  h.store.commActions.upsertCall({ ...ringing(5), status: 'answering' });
  h.store.commActions.upsertCall({ ...ringing(5), status: 'in-progress' });
  assert.equal(h.state().activeCall.callLogId, 'call-1');
  h.store.commActions.callMovedAway('call-1');
  assert.equal(h.state().activeCall, null);
  assert.equal(h.state().callNotice, "The call couldn't connect to your browser, so it is ringing for your teammates again.");

  const mate = harness();
  mate.store.commActions.upsertCall(ringing());
  await mate.api.answerInbound('call-1', meta);
  mate.store.commActions.upsertCall({ ...ringing(8), status: 'in-progress' });
  assert.equal(mate.state().activeCall, null);
  assert.equal(mate.state().callNotice, 'A teammate answered this call.');

  let release = () => undefined;
  const busy = harness({ claimReplies: [(url, body) => new Promise((resolve) => { release = () => resolve(claimOk(url, body, 5)); })] });
  busy.store.commActions.upsertCall(ringing());
  const answering = busy.api.answerInbound('call-1', meta);
  await until(() => claimPosts(busy).length > 0);
  busy.store.commActions.callMovedAway('call-1');
  assert.equal(busy.state().activeCall.callLogId, 'call-1');
  release();
  await answering;
  assert.equal(busy.state().activeCall.callLogId, 'call-1');
});

test('Phase 98: Decline on the notification dismisses only that ring round of the call', () => {
  const h = harness();
  h.store.commActions.dismissIncoming('call-1', 4);
  h.store.commActions.upsertCall(ringing(4));
  assert.equal(h.state().incomingCalls.length, 0);
  h.store.commActions.upsertCall(ringing(6));
  assert.equal(h.state().incomingCalls.length, 1);
});

test('Phase 98: a line older than a day is renewed while the call rings, not after Answer', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing());
  h.hook.prepareCallLine();
  await until(() => h.clients.length === 1 && h.clients[0].connected);
  await flush();
  const realNow = Date.now;
  try {
    const later = realNow() + 24 * 60 * 60 * 1000;
    Date.now = () => later;
    h.hook.prepareCallLine();
  } finally {
    Date.now = realNow;
  }
  await until(() => h.clients.length === 2);
  assert.equal(h.clients[0].disconnects, 1);
  assert.equal(tokenPosts(h).length, 2);
});

test('Phase 98: if the computer slept while the tab was in the background, the old line is rebuilt before answering', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  await finishCall(h);
  hideFor(h, 4 * 60_000);
  h.store.commActions.upsertCall(ringing(9, 'call-2'));
  await h.api.answerInbound('call-2', meta);
  assert.equal(h.clients.length, 2);
  assert.equal(h.clients[0].disconnects, 1);
});

test('Phase 98: a background tick after the computer wakes still counts the sleep, even before the tab is shown', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  await finishCall(h);
  const realNow = Date.now;
  const start = realNow() + 1_000;
  try {
    h.document.visibilityState = 'hidden';
    Date.now = () => start;
    (h.pageListeners.visibilitychange || []).forEach((listener) => listener());
    h.intervals.forEach((tick) => tick());
    Date.now = () => start + 5 * 60_000;
    h.intervals.forEach((tick) => tick());
    Date.now = () => start + 5 * 60_000 + 30_000;
    h.intervals.forEach((tick) => tick());
    h.document.visibilityState = 'visible';
    (h.pageListeners.visibilitychange || []).forEach((listener) => listener());
  } finally {
    Date.now = realNow;
  }
  h.store.commActions.upsertCall(ringing(9, 'call-2'));
  await h.api.answerInbound('call-2', meta);
  assert.equal(h.clients.length, 2);
  assert.equal(h.clients[0].disconnects, 1);
});

test('Phase 98: if the call never reaches this phone in time, "Connecting" is cleared with a message and a late leg is refused', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  const legWait = h.longTimers.find((timer) => timer.ms >= 25_000 && timer.ms <= 26_000);
  assert.ok(legWait);
  legWait.fn();
  assert.equal(h.state().activeCall, null);
  assert.equal(h.state().callNotice, "The call couldn't connect on this device.");
  const late = invite();
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: late });
  assert.equal(late.answered, false);
  assert.equal(late.hungUp, true);

  const onTime = harness();
  onTime.store.commActions.upsertCall(ringing());
  await onTime.api.answerInbound('call-1', meta);
  onTime.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: invite() });
  onTime.longTimers.forEach((timer) => timer.fn());
  assert.equal(onTime.state().activeCall.callLogId, 'call-1');
  assert.equal(onTime.state().callNotice, null);
});

test('Phase 98: the phone line starts while the call rings, so Answer reuses it, and nothing starts during a call', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing());
  h.hook.prepareCallLine();
  await until(() => h.clients.length === 1 && h.clients[0].connected);
  await flush();
  assert.equal(tokenPosts(h).length, 1);
  h.hook.prepareCallLine();
  assert.equal(tokenPosts(h).length, 1);
  await h.api.answerInbound('call-1', meta);
  assert.equal(tokenPosts(h).length, 1);
  assert.equal(h.clients.length, 1);
  const call = invite();
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call });
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(call, { state: 'active' }) });
  await flush();
  assert.equal(answeredPosts(h)[0].body.lineReused, true);
  h.hook.prepareCallLine();
  await flush();
  assert.equal(tokenPosts(h).length, 1);
});

test('Phase 98: after the app was in the background on a phone, a fresh line is built before answering without waiting for the old one to close', async () => {
  const h = harness();
  h.window.matchMedia = (query) => ({ matches: query === '(pointer: coarse)' });
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  await finishCall(h);
  hideFor(h, 20_000);
  h.store.commActions.upsertCall(ringing(9, 'call-2'));
  await h.api.answerInbound('call-2', meta);
  assert.equal(h.clients.length, 2);
  assert.equal(h.clients[0].disconnects, 1);
  const ghost = invite();
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: ghost });
  assert.equal(ghost.answered, false);
  const leg = invite();
  h.clients[1].emit('telnyx.notification', { type: 'callUpdate', call: leg });
  assert.equal(leg.answered, true);
});

test('Phase 98: on a phone that was in the background, the line is rebuilt while the call rings, before Answer', async () => {
  const h = harness();
  h.window.matchMedia = (query) => ({ matches: query === '(pointer: coarse)' });
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  await finishCall(h);
  hideFor(h, 20_000);
  h.store.commActions.upsertCall(ringing(9, 'call-2'));
  h.hook.prepareCallLine();
  await until(() => h.clients.length === 2 && h.clients[1].connected);
  await flush();
  assert.equal(h.clients[0].disconnects, 1);
  await h.api.answerInbound('call-2', meta);
  assert.equal(h.clients.length, 2);
  assert.equal(tokenPosts(h).length, 2);
});

test('Phase 98: on a computer, a tab that was only in the background keeps its working line; a short switch on a phone does too', async () => {
  const desk = harness();
  desk.store.commActions.upsertCall(ringing());
  await desk.api.answerInbound('call-1', meta);
  await finishCall(desk);
  hideFor(desk, 20_000);
  desk.store.commActions.upsertCall(ringing(9, 'call-2'));
  await desk.api.answerInbound('call-2', meta);
  assert.equal(desk.clients.length, 1);

  const phone = harness();
  phone.window.matchMedia = (query) => ({ matches: query === '(pointer: coarse)' });
  phone.store.commActions.upsertCall(ringing());
  await phone.api.answerInbound('call-1', meta);
  await finishCall(phone);
  hideFor(phone, 5_000);
  phone.store.commActions.upsertCall(ringing(9, 'call-2'));
  await phone.api.answerInbound('call-2', meta);
  assert.equal(phone.clients.length, 1);
});

test('Phase 98: a problem with one call does not drop an idle phone line', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  await finishCall(h);
  h.clients[0].emit('telnyx.error', { callId: 'old-leg', error: { code: 40005 } });
  assert.equal(h.clients[0].disconnects, 0);
  assert.equal(h.state().softphoneReady, true);
});

test('Phase 98: during a call the phone reports its network path, delay and lost audio; not after it ends', async () => {
  const h = harness();
  h.store.commActions.upsertCall(ringing());
  await h.api.answerInbound('call-1', meta);
  const stats = new Map([
    ['T1', { id: 'T1', type: 'transport', selectedCandidatePairId: 'P1' }],
    ['P1', { id: 'P1', type: 'candidate-pair', localCandidateId: 'L1', currentRoundTripTime: 0.12 }],
    ['L1', { id: 'L1', type: 'local-candidate', candidateType: 'relay', protocol: 'udp', relayProtocol: 'tls' }],
    ['R1', { id: 'R1', type: 'inbound-rtp', kind: 'audio', jitter: 0.02, jitterBufferDelay: 9, jitterBufferEmittedCount: 100, packetsLost: 3, packetsReceived: 900 }],
  ]);
  const call = Object.assign(invite(), { peer: { instance: { getStats: async () => stats } } });
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call });
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(call, { state: 'active' }) });
  const sample = h.longTimers.find((timer) => timer.ms === 30_000);
  assert.ok(sample);
  sample.fn();
  await until(() => h.posts.some((post) => post.url.endsWith('/calls/call-1/quality')));
  assert.deepEqual(h.posts.find((post) => post.url.endsWith('/calls/call-1/quality')).body, {
    at: 30, direction: 'inbound', candidateType: 'relay', protocol: 'tls', rttMs: 120, jitterMs: 20, jitterBufferMs: 90, packetsLost: 3, packetsReceived: 900,
  });
  h.clients[0].emit('telnyx.notification', { type: 'callUpdate', call: Object.assign(call, { state: 'hangup' }) });
  sample.fn();
  await flush();
  assert.equal(h.posts.filter((post) => post.url.endsWith('/calls/call-1/quality')).length, 1);
});
