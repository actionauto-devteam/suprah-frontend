import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

function loadTs(relative, requireMap = {}) {
  const file = fileURLToPath(new URL(relative, import.meta.url));
  const loaded = new Module(file);
  loaded.require = (name) => {
    if (name in requireMap) return requireMap[name];
    throw new Error(`Unexpected import ${name} from ${relative}`);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, file);
  return loaded.exports;
}

const captionsModule = { exports: loadTs('../src/lib/meet-captions.ts') };
const meetPurpose = loadTs('../src/lib/meet-purpose.ts');
const dealMeetingContext = loadTs('../src/lib/deal-meeting-context.ts');
const meetAudio = {
  DEFAULT_ROOM_AUDIO: {
    noiseCancellation: true,
    volumeLeveling: true,
    echoReduction: true,
    echoReductionTiming: null,
    clientAudio: {
      noiseSuppression: true,
      autoGainControl: true,
      echoCancellation: true,
      voiceFocus: true,
      echoReduction: true,
      volumeLeveling: { enabled: true },
    },
  },
  parseRoomAudio: () => null,
  openRoomMicrophone: async (deviceId) => ({ device: deviceId, path: 'browser', stop() {} }),
};
const meetSync = {
  postMeetAudio: async () => ({}),
  postMeetHand: async () => ({}),
  postMeetLayout: async () => ({}),
  postMeetReaction: async () => ({}),
  watchMeeting: async () => () => {},
};

const filename = fileURLToPath(new URL('../src/hooks/useSuprahMeet.ts', import.meta.url));
const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function createMeeting() {
  const cells = [];
  let cursor = 0;
  let muted = false;
  const calls = [];
  const requests = [];
  const observers = [];
  const dataSent = [];
  const dataHandlers = [];
  let transcriptHandler = null;
  let presence;
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in cells)) cells[index] = typeof initial === 'function' ? initial() : initial;
      return [cells[index], (value) => { cells[index] = typeof value === 'function' ? value(cells[index]) : value; }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in cells)) cells[index] = { current: initial };
      return cells[index];
    },
    useCallback: (callback) => callback,
    useEffect() {},
  };
  const audio = new Proxy({
    allowUnmute: true,
    transcriptionController: {
      subscribeToTranscriptEvent(handler) { transcriptHandler = handler; },
      unsubscribeFromTranscriptEvent() { transcriptHandler = null; },
    },
    realtimeSubscribeToReceiveDataMessage(topic, handler) { dataHandlers.push({ topic, handler }); },
    realtimeSendDataMessage(topic, data, lifetime) { dataSent.push({ topic, data, lifetime }); },
    realtimeMuteLocalAudio() { calls.push('mute'); muted = true; },
    realtimeUnmuteLocalAudio() { calls.push('unmute'); if (audio.allowUnmute) muted = false; return audio.allowUnmute; },
    realtimeIsLocalAudioMuted: () => muted,
    realtimeSubscribeToAttendeeIdPresence(callback) { presence = callback; },
    addObserver(observer) { observers.push(observer); },
    async listAudioInputDevices() { calls.push('list-mics'); return [{ deviceId: 'mic-1' }]; },
    async startAudioInput() { calls.push('acquire-mic'); },
    async startVideoInput(device) { calls.push(`start-camera:${device}`); },
    async listVideoInputDevices() { calls.push('list-cameras'); return []; },
    async stopAudioInput() { calls.push('stop-mic'); },
    async stopVideoInput() {},
    start() { calls.push('start-call'); },
    stop() { calls.push('stop-call'); },
  }, { get: (target, key) => key in target ? target[key] : () => {} });
  class Stub {}
  const sdk = new Proxy({
    // The SDK gives each session its own controller identity. Keep shared
    // test controls while preserving that identity across successive calls.
    DefaultMeetingSession: class { constructor() { this.audioVideo = new Proxy(audio, {}); } },
    LogLevel: { ERROR: 0 },
    MeetingSessionStatusCode: { MeetingEnded: 1, AudioJoinedFromAnotherDevice: 2, Left: 3 },
  }, { get: (target, key) => target[key] ?? Stub });
  const api = {
    async post(url, body, config) {
      calls.push(url);
      requests.push({ url, body, config });
      return { data: { data: {
        meeting: { code: url.split('/').at(-2), title: `Call ${url.split('/').at(-2)}`, participants: [], recording: { status: 'idle' } },
        self: { crmUserId: 'person', fullName: 'Taylor' },
        chime: { Meeting: {}, Attendee: { AttendeeId: 'self' } },
      } } };
    },
  };
  const loaded = new Module(filename);
  loaded.require = (name) => {
    if (name === 'react') return react;
    if (name === 'amazon-chime-sdk-js') return sdk;
    if (name === '@/lib/api-client') return { apiClient: api };
    if (name === '@/lib/meet-sounds') return { meetSounds: new Proxy({}, { get: () => () => {} }) };
    if (name === '@/lib/meet-captions') return captionsModule.exports;
    if (name === '@/lib/meet-recent') return { rememberRecentMeet: () => {}, forgetRecentMeet: () => {} };
    if (name === '@/lib/meet-audio') return meetAudio;
    if (name === '@/lib/meet-purpose') return meetPurpose;
    if (name === '@/lib/deal-meeting-context') return dealMeetingContext;
    if (name === '@/lib/meet-sync') return meetSync;
    throw new Error(`Unexpected import ${name}`);
  };
  loaded._compile(compiled, filename);
  const render = () => { cursor = 0; return loaded.exports.useSuprahMeet(); };
  return {
    render, calls, requests, api, audio, observers, dataSent, dataHandlers,
    transcript: (event) => transcriptHandler?.(event),
    getPresence: () => presence, presence: (...args) => presence(...args),
  };
}

test('a completed host session resets before the next meeting without carrying its summary, chat or controls', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  await meeting.render().toggleMic();
  meeting.render().sendChat('Earlier call notes');
  await meeting.render().leave();
  assert.equal(meeting.render().phase, 'ended');
  await meeting.render().reset();
  assert.equal(meeting.render().phase, 'idle');
  assert.equal(meeting.render().meeting, null);
  assert.equal(meeting.render().chatMessages.length, 0);
  assert.equal(meeting.render().micOn, false);
  assert.equal(meeting.render().canEndForAll, false);
  await meeting.render().join('MEET-5678');
  assert.equal(meeting.render().phase, 'in');
  assert.equal(meeting.render().meeting.code, 'MEET-5678');
  assert.equal(meeting.render().micOn, false);
});

test('late old SDK callbacks cannot end the next host call or populate its roster and tiles', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  const oldObservers = [...meeting.observers];
  const oldPresence = meeting.getPresence();
  await meeting.render().leave();
  await meeting.render().reset();
  await meeting.render().join('MEET-5678');
  for (const observer of oldObservers) {
    observer.audioVideoDidStop?.({ statusCode: () => 'late-disconnect' });
    observer.videoTileDidUpdate?.({ tileId: 99, boundAttendeeId: 'old-attendee' });
  }
  oldPresence('old-attendee', true, 'previous-person#session');
  assert.equal(meeting.render().phase, 'in');
  assert.equal(meeting.render().tiles.length, 0);
  assert.deepEqual(meeting.render().roster, {});
  assert.equal(meeting.render().meeting.code, 'MEET-5678');
});

test('a cancelled slow join releases its own attendee without replacing a newer meeting', async () => {
  const meeting = createMeeting();
  const post = meeting.api.post;
  const oldResponse = await post('/api/crm/meet/meetings/MEET-1234/join');
  let finish;
  meeting.api.post = (url, ...args) => url === '/api/crm/meet/meetings/MEET-1234/join'
    ? new Promise(resolve => { finish = () => resolve(oldResponse); }) : post(url, ...args);
  const oldJoin = meeting.render().join('MEET-1234');
  await meeting.render().leave(); await meeting.render().reset();
  await meeting.render().join('MEET-5678');
  finish(); await oldJoin;
  assert.equal(meeting.render().phase, 'in');
  assert.equal(meeting.render().meeting.code, 'MEET-5678');
  assert.equal(meeting.requests.at(-1).url, '/api/crm/meet/meetings/MEET-1234/leave');
  assert.equal(meeting.requests.filter(request => request.url.endsWith('/leave') && !request.body?.attendeeId).length, 0);
});

test('a local disconnection leaves the server room rejoinable instead of declaring it ended', async () => {
  const meeting = createMeeting(); await meeting.render().join('MEET-1234');
  const observer = meeting.observers.find(row => row.audioVideoDidStop);
  observer.audioVideoDidStop({ statusCode: () => 99 });
  assert.equal(meeting.render().phase, 'ended');
  assert.notEqual(meeting.render().meeting.status, 'ended');
  await meeting.render().reset(); await meeting.render().join('MEET-1234');
  assert.equal(meeting.render().phase, 'in');
});

test('a server-reported ending is retained so it cannot offer a false rejoin', async () => {
  const meeting = createMeeting(); await meeting.render().join('MEET-1234');
  meeting.api.get = async () => ({ data: { data: { status: 'ended', endedReason: 'The host ended this meeting.' } } });
  const observer = meeting.observers.find(row => row.audioVideoDidStop);
  observer.audioVideoDidStop({ statusCode: () => 1 });
  await Promise.resolve(); await Promise.resolve();
  assert.equal(meeting.render().meeting.status, 'ended');
  assert.equal(meeting.render().endedReason, 'The host ended this meeting.');
});

test('reset waits for media cleanup and still stops audio if camera cleanup fails', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  meeting.audio.stopVideoInput = async () => { throw new Error('Camera is already disconnected'); };
  await meeting.render().leave();
  await Promise.all([meeting.render().reset(), meeting.render().reset()]);
  assert.equal(meeting.render().phase, 'idle');
  assert.ok(meeting.calls.includes('stop-mic'));
  assert.ok(meeting.calls.includes('stop-call'));
});

test('a previous recording request cannot turn on the next room recording indicator', async () => {
  const meeting = createMeeting(); await meeting.render().join('MEET-1234');
  const post = meeting.api.post; let finish;
  meeting.api.post = (url, ...args) => url.endsWith('/recording/start')
    ? new Promise(resolve => { finish = () => resolve({}); }) : post(url, ...args);
  const recording = meeting.render().startRecording();
  await meeting.render().leave(); await meeting.render().reset(); await meeting.render().join('MEET-5678');
  finish(); await recording;
  assert.equal(meeting.render().recording, false);
});

test('late camera device enumeration from the prior room never enables the next room camera', async () => {
  const meeting = createMeeting(); await meeting.render().join('MEET-1234');
  let finish;
  meeting.audio.listVideoInputDevices = () => new Promise(resolve => { finish = () => resolve([{ deviceId: 'old-camera' }]); });
  const camera = meeting.render().toggleCam();
  await meeting.render().leave(); await meeting.render().reset(); await meeting.render().join('MEET-5678');
  finish(); await camera;
  assert.equal(meeting.render().camOn, false);
  assert.equal(meeting.render().videoDeviceCount, 0);
});

test('the initial microphone control is muted', () => {
  assert.equal(createMeeting().render().micOn, false);
});

for (const guest of [undefined, { token: 'guest-pass' }]) {
  test(`${guest ? 'guest' : 'signed-in user'} joins muted before connecting without acquiring a mic`, async () => {
    const meeting = createMeeting();
    await meeting.render().join('MEET-1234', guest);
    assert.equal(meeting.render().phase, 'in');
    assert.equal(meeting.render().micOn, false);
    assert.ok(meeting.calls.indexOf('mute') < meeting.calls.indexOf('start-call'));
    assert.equal(meeting.calls.includes('list-mics'), false);
    assert.equal(meeting.calls.includes('list-cameras'), false);
    assert.equal(meeting.calls.includes('acquire-mic'), false);
    assert.equal(meeting.calls.includes('unmute'), false);
    meeting.presence('self', true, 'person#session');
    assert.equal(meeting.render().roster.self.muted, true);
  });
}

test('clicking unmute acquires the mic and clicking mute stops transmission', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  await meeting.render().toggleMic();
  assert.equal(meeting.render().micOn, true);
  assert.equal(meeting.calls.filter((call) => call === 'list-mics').length, 1);
  assert.ok(meeting.calls.filter((call) => call === 'acquire-mic').length >= 1);
  await Promise.resolve();
  const acquired = meeting.calls.filter((call) => call === 'acquire-mic').length;
  await meeting.render().toggleMic();
  assert.equal(meeting.render().micOn, false);
  await meeting.render().toggleMic();
  assert.equal(meeting.render().micOn, true);
  assert.equal(meeting.calls.filter((call) => call === 'list-mics').length, 1);
  assert.equal(meeting.calls.filter((call) => call === 'acquire-mic').length, acquired);
});

test('blocked microphone permission stays muted and can be retried', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  meeting.audio.startAudioInput = async () => { throw new Error('NotAllowedError'); };
  await meeting.render().toggleMic();
  assert.equal(meeting.render().micOn, false);
  assert.equal(meeting.calls.includes('unmute'), false);
  assert.match(meeting.render().notice, /permissions/);
  meeting.audio.startAudioInput = async () => {};
  await meeting.render().toggleMic();
  assert.equal(meeting.render().micOn, true);
});

test('missing microphone devices do not affect joining or unmute automatically', async () => {
  const meeting = createMeeting();
  meeting.audio.listAudioInputDevices = async () => [];
  await meeting.render().join('MEET-1234');
  await meeting.render().toggleMic();
  assert.equal(meeting.render().phase, 'in');
  assert.equal(meeting.render().micOn, false);
  assert.equal(meeting.calls.includes('unmute'), false);
});

test('a rejected SDK unmute does not show an active microphone', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  meeting.audio.allowUnmute = false;
  await meeting.render().toggleMic();
  assert.equal(meeting.render().micOn, false);
});

test('rapid repeated clicks acquire the mic only once', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  let allowMic;
  meeting.audio.startAudioInput = () => { meeting.calls.push('acquire-mic'); return new Promise((resolve) => { allowMic = resolve; }); };
  const first = meeting.render().toggleMic();
  await Promise.resolve();
  await meeting.render().toggleMic();
  allowMic();
  await first;
  assert.equal(meeting.calls.filter((call) => call === 'list-mics').length, 1);
  assert.equal(meeting.calls.filter((call) => call === 'unmute').length, 1);
  assert.equal(meeting.render().micOn, true);
});

test('leaving during a permission request never unmutes the departed session', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  let allowMic;
  meeting.audio.startAudioInput = () => new Promise((resolve) => { allowMic = resolve; });
  const pending = meeting.render().toggleMic();
  await Promise.resolve();
  await meeting.render().leave();
  allowMic();
  await pending;
  assert.equal(meeting.render().phase, 'ended');
  assert.equal(meeting.render().micOn, false);
  assert.equal(meeting.calls.includes('unmute'), false);
  assert.equal(meeting.calls.filter((call) => call === 'stop-mic').length, 2);
});

test('entering another meeting starts muted even after manually unmuting the previous one', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  await meeting.render().toggleMic();
  assert.equal(meeting.render().micOn, true);
  await meeting.render().leave();
  await meeting.render().join('MEET-5678');
  assert.equal(meeting.render().micOn, false);
  assert.equal(meeting.audio.realtimeIsLocalAudioMuted(), true);
});

test('camera activation still chooses the front camera without unmuting audio', async () => {
  const meeting = createMeeting();
  meeting.audio.listVideoInputDevices = async () => [
    { deviceId: 'back', label: 'Rear camera' }, { deviceId: 'front', label: 'Front camera' },
  ];
  await meeting.render().join('MEET-1234');
  await meeting.render().toggleCam();
  assert.equal(meeting.render().camOn, true);
  assert.equal(meeting.render().videoDeviceCount, 2);
  assert.ok(meeting.calls.includes('start-camera:front'));
  assert.equal(meeting.render().micOn, false);
  assert.equal(meeting.calls.includes('unmute'), false);
});

for (const guest of [undefined, { token: 'guest-pass' }]) {
  test(`${guest ? 'guest' : 'participant'} CC click immediately requests captions without host permission`, async () => {
    const meeting = createMeeting();
    await meeting.render().join('MEET-1234', guest);
    assert.equal(meeting.render().canEndForAll, false);
    meeting.render().toggleCaptions();
    assert.equal(meeting.render().captionsVisible, true);
    const request = meeting.requests.at(-1);
    assert.equal(request.url, guest ? '/api/crm/meet/guest/MEET-1234/captions' : '/api/crm/meet/meetings/MEET-1234/captions');
    assert.equal(request.body.enabled, true);
    if (guest) assert.equal(request.config.headers.Authorization, 'Bearer guest-pass');
    meeting.render().toggleCaptions();
    await Promise.resolve();
    assert.equal(meeting.render().captionsVisible, false);
    assert.equal(meeting.requests.filter((request) => request.body?.enabled === false).length, 0);
  });
}

test('caption failures offer retry to the participant without reopening a hidden panel', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  meeting.api.post = async () => { throw new Error('provider unavailable'); };
  meeting.render().toggleCaptions();
  await Promise.resolve();
  assert.equal(meeting.render().captionStatus, 'failed');
  meeting.api.post = async (url, body) => { meeting.requests.push({ url, body }); return { data: {} }; };
  await meeting.render().retryCaptions();
  assert.equal(meeting.requests.at(-1).body.retry, true);
  assert.equal(meeting.render().captionStatus, 'starting');
});

test('joining existing captions does not wait for a new start event during silence', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  meeting.api.post = async () => ({ data: { data: { reused: true } } });
  meeting.render().toggleCaptions();
  await Promise.resolve();
  assert.equal(meeting.render().captionStatus, 'on');
});

for (const options of [undefined, { token: 'guest-pass' }]) {
  test(`${options ? 'guest room' : 'full room and Mini Meet'} receives the server closure reason on heartbeat expiry`, async () => {
    const meeting = createMeeting();
    await meeting.render().join('MEET-1234', options);
    const originalPost = meeting.api.post;
    meeting.api.post = async (url, ...args) => {
      if (url.endsWith('/heartbeat')) throw { response: { status: 410, data: { message: 'This meeting closed because everyone left.' } } };
      return originalPost(url, ...args);
    };
    meeting.presence('other', true, 'other#device');
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(meeting.render().phase, 'ended');
    assert.equal(meeting.render().endedReason, 'This meeting closed because everyone left.');
  });
}
test('a delayed expiry response from the previous room cannot end a new session', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  const originalPost = meeting.api.post;
  let rejectHeartbeat;
  meeting.api.post = async (url, ...args) => {
    if (url.endsWith('/heartbeat')) return new Promise((_resolve, reject) => { rejectHeartbeat = reject; });
    return originalPost(url, ...args);
  };
  meeting.presence('other', true, 'other#device');
  await meeting.render().join('MEET-5678');
  rejectHeartbeat({ response: { status: 410 } });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(meeting.render().phase, 'in');
  assert.equal(meeting.render().endedReason, null);
});

const captionMessages = (meeting) => meeting.dataSent
  .filter((entry) => entry.topic === 'suprah-meet')
  .map((entry) => JSON.parse(entry.data));

const deliverCaption = (meeting, senderAttendeeId, payload) => {
  const handler = meeting.dataHandlers.filter((entry) => entry.topic === 'suprah-meet').at(-1).handler;
  handler({ text: () => JSON.stringify(payload), senderAttendeeId, timestampMs: Date.now() });
};

test('turning captions on asks the room to share speech and turning them off stops that request', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  meeting.render().toggleCaptions();
  await Promise.resolve();
  assert.equal(meeting.render().captionsVisible, true);
  assert.equal(captionMessages(meeting).some((payload) => payload.t === 'caption-want' && payload.on === true), true);
  meeting.render().toggleCaptions();
  assert.equal(meeting.render().captionsVisible, false);
  assert.equal(captionMessages(meeting).filter((payload) => payload.t === 'caption-want').at(-1).on, false);
  assert.equal(meeting.requests.filter((request) => request.body?.enabled === false).length, 0);
});

test('shared captions keep the latest phrase, the speaker, and ignore this device echo', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  deliverCaption(meeting, 'self', { t: 'caption', id: 'mine', text: 'Ignore my echo', partial: false, name: 'Taylor', speakerId: 'person' });
  assert.equal(meeting.render().captionLines.length, 0);
  deliverCaption(meeting, 'jordan', { t: 'caption', id: 'u1', text: 'Hel', partial: true, name: 'Jordan', speakerId: 'p2' });
  deliverCaption(meeting, 'jordan', { t: 'caption', id: 'u1', text: 'Hello there', partial: true, name: 'Jordan', speakerId: 'p2' });
  deliverCaption(meeting, 'jordan', { t: 'caption', id: 'u1', text: 'Hello there.', partial: false, name: 'Jordan', speakerId: 'p2' });
  deliverCaption(meeting, 'jordan', { t: 'caption', id: 'u1', text: 'Hello', partial: true, name: 'Jordan', speakerId: 'p2' });
  const lines = meeting.render().captionLines;
  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, 'Hello there.');
  assert.equal(lines[0].partial, false);
  assert.equal(lines[0].speakerName, 'Jordan');
  assert.equal(lines[0].attendeeId, 'jordan');
  deliverCaption(meeting, 'jordan', { t: 'caption', id: '', text: 'nope' });
  assert.equal(meeting.render().captionLines.length, 1);
});

test('a server transcript does not hide captions shared by other people', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  deliverCaption(meeting, 'jordan', { t: 'caption', id: 'u1', text: 'Hello from Jordan', partial: false, name: 'Jordan', speakerId: 'p2' });
  meeting.transcript({ results: [{ resultId: 'c1', isPartial: false, startTimeMs: 5, endTimeMs: 9, alternatives: [{ transcript: 'Hello from the meeting', items: [] }] }] });
  deliverCaption(meeting, 'jordan', { t: 'caption', id: 'u2', text: 'I am still here', partial: false, name: 'Jordan', speakerId: 'p2' });
  const texts = meeting.render().captionLines.map((line) => line.text);
  assert.ok(texts.includes('Hello from Jordan'));
  assert.ok(texts.includes('Hello from the meeting'));
  assert.ok(texts.includes('I am still here'));
});

test('the same phrase from server transcription and another person is shown once', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  deliverCaption(meeting, 'jordan', { t: 'caption', id: 'u1', text: 'Hello there.', partial: false, name: 'Jordan', speakerId: 'p2' });
  meeting.transcript({ results: [{
    resultId: 'c1', isPartial: false, startTimeMs: 5, endTimeMs: 9,
    alternatives: [{ transcript: 'Hello there.', items: [
      { content: 'Hello', attendee: { attendeeId: 'jordan', externalUserId: 'p2#session' } },
      { content: 'there.', attendee: { attendeeId: 'jordan', externalUserId: 'p2#session' } },
    ] }],
  }] });
  const hello = meeting.render().captionLines.filter((line) => line.text.toLowerCase().includes('hello there'));
  assert.equal(hello.length, 1);
});

test('a caption request from someone else is accepted for an unmuted participant', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  await meeting.render().toggleMic();
  deliverCaption(meeting, 'jordan', { t: 'caption-want', on: true });
  assert.equal(meeting.render().captionsVisible, false);
  assert.equal(meeting.render().micOn, true);
  deliverCaption(meeting, 'alex', { t: 'caption', id: 'u1', text: 'Can you hear me', partial: false, name: 'Alex', speakerId: 'p3' });
  const line = meeting.render().captionLines.at(-1);
  assert.equal(line.text, 'Can you hear me');
  assert.equal(line.speakerName, 'Alex');
  assert.equal(line.attendeeId, 'alex');
});

test('leaving a captioned meeting clears the overlay and tells the room to stop sharing', async () => {
  const meeting = createMeeting();
  await meeting.render().join('MEET-1234');
  meeting.render().toggleCaptions();
  await Promise.resolve();
  deliverCaption(meeting, 'jordan', { t: 'caption', id: 'u1', text: 'Still here', partial: false, name: 'Jordan', speakerId: 'p2' });
  await meeting.render().leave();
  assert.equal(meeting.render().phase, 'ended');
  assert.equal(meeting.render().captionsVisible, false);
  assert.equal(meeting.render().captionLines.length, 0);
  assert.equal(captionMessages(meeting).filter((payload) => payload.t === 'caption-want').at(-1).on, false);
});
