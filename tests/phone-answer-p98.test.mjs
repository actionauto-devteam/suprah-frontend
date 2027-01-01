import { test } from 'node:test';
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
  new Function('exports', 'require', 'module', outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}

const source = (rel) => fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8');
const phone = loadLib('incomingCallPhone');
const CALL = '64b7f0c2a1b2c3d4e5f60718';
const OTHER = '64b7f0c2a1b2c3d4e5f60719';

test('the phone only answers the leg for the call it took; legs without the header still work as before', () => {
  assert.equal(phone.matchLeg([{ name: 'X-Suprah-Call-Id', value: CALL }], CALL), 'match');
  assert.equal(phone.matchLeg([{ name: 'x-suprah-call-id', value: ` ${CALL} ` }], CALL), 'match');
  assert.equal(phone.matchLeg([{ name: 'X-Suprah-Call-Id', value: OTHER }], CALL), 'other');
  assert.equal(phone.matchLeg([{ name: 'X-Other', value: CALL }], CALL), 'unknown');
  assert.equal(phone.matchLeg(undefined, CALL), 'unknown');
  assert.equal(phone.legCallId([{ name: 'X-Suprah-Call-Id', value: '' }]), null);
});

test('a phone line is rebuilt after the phone was in the background or asleep since it connected', () => {
  const base = { readyAt: 1_000, longHideAt: 0, sleptAt: 0, touch: true };
  assert.equal(phone.lineLooksStale(base), false);
  assert.equal(phone.lineLooksStale({ ...base, longHideAt: 5_000 }), true);
  assert.equal(phone.lineLooksStale({ ...base, longHideAt: 500 }), false);
  assert.equal(phone.lineLooksStale({ ...base, touch: false, longHideAt: 5_000 }), false);
  assert.equal(phone.lineLooksStale({ ...base, touch: false, sleptAt: 5_000 }), true);
  assert.equal(phone.lineLooksStale({ ...base, readyAt: 0, sleptAt: 5_000 }), false);
});

test('opening the call notification carries the call, and Answer on Android answers it', () => {
  assert.deepEqual(phone.readIncomingCallIntent(`?leadId=abc&incomingCall=${CALL}&answer=1`), { callId: CALL, answer: true });
  assert.deepEqual(phone.readIncomingCallIntent(`?incomingCall=${CALL}`), { callId: CALL, answer: false });
  assert.equal(phone.readIncomingCallIntent('?incomingCall=nope'), null);
  assert.equal(phone.readIncomingCallIntent(''), null);
  assert.deepEqual(phone.readIncomingCallMessage({ type: 'SUPRAH_INCOMING_CALL', callId: CALL, answer: true }), { callId: CALL, answer: true });
  assert.equal(phone.readIncomingCallMessage({ type: 'SUPRAH_INCOMING_CALL', callId: 'x' }), null);
  assert.equal(phone.readIncomingCallMessage({ type: 'OTHER', callId: CALL }), null);
  assert.equal(phone.withoutIncomingCallParams(`https://www.suprah-app.com/crm/leads?leadId=abc&incomingCall=${CALL}&answer=1#top`), '/crm/leads?leadId=abc#top');
});

test('"Connecting…" goes away when the call moves on or a teammate answers, but never for my own answer', () => {
  const connecting = { kind: 'inbound', phase: 'connecting', callLogId: CALL, claiming: false, claimedRevision: 4 };
  assert.equal(phone.connectingCallNotice(connecting, { _id: CALL, status: 'ivr' }), phone.CALL_MOVED_NOTICE);
  assert.equal(phone.connectingCallNotice(connecting, { _id: CALL, status: 'in-progress', routing: { revision: 6 } }), phone.TEAMMATE_ANSWERED_NOTICE);
  assert.equal(phone.connectingCallNotice(connecting, { _id: CALL, status: 'in-progress', routing: { revision: 4 } }), null);
  assert.equal(phone.connectingCallNotice(connecting, { _id: CALL, status: 'answering', routing: { revision: 4 } }), null);
  assert.equal(phone.connectingCallNotice(connecting, { _id: CALL, status: 'in-progress' }), null);
  assert.equal(phone.connectingCallNotice({ ...connecting, claiming: true }, { _id: CALL, status: 'ivr' }), null);
  assert.equal(phone.connectingCallNotice({ ...connecting, phase: 'active' }, { _id: CALL, status: 'ivr' }), null);
  assert.equal(phone.connectingCallNotice(connecting, { _id: OTHER, status: 'ivr' }), null);
  assert.equal(phone.connectingCallNotice(null, { _id: CALL, status: 'ivr' }), null);
});

test('answer timings measure each step and never go below zero', () => {
  assert.deepEqual(phone.answerTimings({ tap: 0, mic: 150, line: 2_150, claim: 2_600, leg: 2_400, active: 3_000 }), {
    tapToMic: 150, micToLine: 2_000, lineToClaim: 450, claimToLeg: 250, legToActive: 600,
  });
  assert.deepEqual(phone.answerTimings({ tap: 0, mic: 120 }), { tapToMic: 120 });
  assert.deepEqual(phone.answerTimings({ tap: 0, mic: 100, line: 50 }), { tapToMic: 100, micToLine: 0 });
});

test('call quality reports the network path, delay and lost audio from the browser stats', () => {
  const chrome = [
    { id: 'T1', type: 'transport', selectedCandidatePairId: 'P1' },
    { id: 'P1', type: 'candidate-pair', localCandidateId: 'L1', currentRoundTripTime: 0.1826 },
    { id: 'P2', type: 'candidate-pair', localCandidateId: 'L2', currentRoundTripTime: 0.02 },
    { id: 'L1', type: 'local-candidate', candidateType: 'relay', protocol: 'udp', relayProtocol: 'tcp' },
    { id: 'L2', type: 'local-candidate', candidateType: 'host', protocol: 'udp' },
    { id: 'R1', type: 'inbound-rtp', kind: 'audio', jitter: 0.031, jitterBufferDelay: 24, jitterBufferEmittedCount: 100, packetsLost: 12, packetsReceived: 2_400 },
  ];
  assert.deepEqual(phone.summarizeCallQuality(chrome), {
    candidateType: 'relay', protocol: 'tcp', rttMs: 183, jitterMs: 31, jitterBufferMs: 240, packetsLost: 12, packetsReceived: 2_400,
  });
  const firefox = [
    { id: 'P9', type: 'candidate-pair', selected: true, localCandidateId: 'L9' },
    { id: 'L9', type: 'local-candidate', candidateType: 'srflx', protocol: 'UDP' },
  ];
  assert.deepEqual(phone.summarizeCallQuality(firefox), { candidateType: 'srflx', protocol: 'udp' });
  assert.equal(phone.summarizeCallQuality([]), null);
});

test('the home-screen app updates itself only right after it is opened, and never during a call or while typing', () => {
  const ok = { standalone: true, visible: true, openedAt: 10_000, now: 13_000, callBusy: false, callIntentAt: 0, typing: false, editedAt: 0, liveMedia: false };
  assert.equal(phone.autoUpdateAllowed(ok), true);
  assert.equal(phone.autoUpdateAllowed({ ...ok, standalone: false }), false);
  assert.equal(phone.autoUpdateAllowed({ ...ok, visible: false }), false);
  assert.equal(phone.autoUpdateAllowed({ ...ok, callBusy: true }), false);
  assert.equal(phone.autoUpdateAllowed({ ...ok, typing: true }), false);
  assert.equal(phone.autoUpdateAllowed({ ...ok, liveMedia: true }), false);
  assert.equal(phone.autoUpdateAllowed({ ...ok, now: ok.openedAt + phone.UPDATE_OPEN_WINDOW_MS + 1 }), false);
  assert.equal(phone.autoUpdateAllowed({ ...ok, callIntentAt: 12_000 }), false);
  assert.equal(phone.autoUpdateAllowed({ ...ok, callIntentAt: 13_000 - phone.CALL_INTENT_HOLD_MS - 1 }), true);
  assert.equal(phone.autoUpdateAllowed({ ...ok, editedAt: 12_000 }), false);
  assert.equal(phone.autoUpdateAllowed({ ...ok, now: ok.openedAt + 2_000, editedAt: ok.openedAt + 2_000 - phone.EDIT_HOLD_MS - 1 }), true);
});

test('microphone failures get their own message, and the call check never throws', () => {
  assert.equal(phone.isMicrophoneFailure(42001), true);
  assert.equal(phone.isMicrophoneFailure('42003'), true);
  assert.equal(phone.isMicrophoneFailure(40005), false);
  assert.equal(phone.callBusy(), false);
  phone.registerCallBusyCheck(() => true);
  assert.equal(phone.callBusy(), true);
  phone.registerCallBusyCheck(() => { throw new Error('store not ready'); });
  assert.equal(phone.callBusy(), false);
  phone.noteCallIntent(1234);
  assert.equal(phone.lastCallIntentAt(), 1234);
});

test('the lead panel gives each card its own key, so switching leads never stacks old Status/Vehicle cards', () => {
  const panel = source('components/leads/LeadDetailsPanel.tsx');
  assert.match(panel, /<LeadOverview\s+key=\{`overview-\$\{String\(lead\?\._id \|\| ""\)\}`\}/);
  assert.match(panel, /<StartDealButton\s+key=\{`start-deal-\$\{String\(lead\._id\)\}`\}/);
  assert.doesNotMatch(panel, /<StartDealButton key=\{String\(lead\._id\)\}/);
});

test('in a narrow window the reply box stacks its header and uses the compact toolbar instead of squeezing text', () => {
  const reply = source('components/leads/ReplySection.tsx');
  assert.equal((reply.match(/"@container relative overflow-visible rounded-2xl/g) || []).length, 2);
  assert.match(reply, /order-last min-w-0 basis-full[^"]*@min-\[36rem\]:order-none @min-\[36rem\]:flex-1 @min-\[36rem\]:basis-0/);
  const toolbarStart = reply.indexOf('flex select-none items-center gap-2 border-t');
  const toolbar = reply.slice(toolbarStart, reply.indexOf('Save note', toolbarStart));
  assert.ok(toolbar.length > 1000);
  const boxRules = toolbar.match(/@min-\[(?:32|56)rem\]:[\w\-\[\]\.\/]+/g) || [];
  assert.ok(boxRules.length >= 10);
  assert.deepEqual([...new Set(boxRules)].sort(), ['@min-[32rem]:flex', '@min-[32rem]:flex-wrap', '@min-[32rem]:inline-flex', '@min-[32rem]:ml-auto', '@min-[32rem]:self-auto', '@min-[56rem]:flex', '@min-[56rem]:hidden']);
  assert.match(toolbar, /<div ref=\{emojiMenuRef\} className="relative hidden sm:block">/);
  assert.match(toolbar, /sm:h-7 sm:w-7 @min-\[56rem\]:hidden"\s+title="More actions"/);
  assert.match(toolbar, /Schedule[\s\S]*Assign to me|Assign to me[\s\S]*Schedule/);
  assert.match(toolbar, /Quote shipping/);
  assert.match(toolbar, /Close lead/);
  const chip = source('components/leads/AiAgentStatusChip.tsx');
  assert.equal((chip.match(/@min-\[36rem\]:inline/g) || []).length, 2);
  assert.match(chip, /<span className="@min-\[36rem\]:hidden">\{status\.mode === "off" \? "AI off" : "Training"\}<\/span>/);
  assert.match(chip, /<span className="@min-\[36rem\]:hidden">\{isPausedForDisplay \? "Paused" : "Live"\}<\/span>/);
  assert.doesNotMatch(chip, /(?<![\w-])sm:inline/);
});

test('My Calls is gone from the Phone System settings, and the old link still lands there', () => {
  const page = source('app/(dashboard)/crm/settings/phone-system/page.tsx');
  assert.doesNotMatch(page, /my-calls|MyCallsPanel|your own phone/);
  assert.match(page, /Only admins can change the phone system\./);
  assert.match(page, /access\.isError \? \(/);
  assert.match(page, /Couldn&apos;t load the phone system\. Refresh the page to try again\./);
  assert.doesNotMatch(source('components/crm/phone-system/help.ts'), /my-calls|ring my phone/i);
  assert.match(source('app/(dashboard)/crm/settings/my-calls/page.tsx'), /redirect\("\/crm\/settings\/phone-system"\)/);
  assert.equal(fs.existsSync(fileURLToPath(new URL('../src/components/crm/phone-system/MyCallsPanel.tsx', import.meta.url))), false);
});

test('the home-screen app checks for edits, open call links and the CRM before updating itself', () => {
  const updater = source('components/pwa/ServiceWorkerRegistration.tsx');
  const has = (text) => assert.ok(updater.includes(text), text);
  has('document.addEventListener("change", onEdit, true);');
  has('document.addEventListener("click", onEdit, true);');
  has('target?.matches?.("input[type=file]")');
  has('if (!window.location.pathname.startsWith("/crm") || window.location.pathname.startsWith("/crm/suprah-meet/room/") || registration?.active !== navigator.serviceWorker.controller) return;');
  has('callIntentAt: lastCallIntentAt() || (readIncomingCallIntent(window.location.search) ? Date.now() : 0)');
  has('standaloneApp() && window.location.hostname !== "space.suprah-app.com" ? watchForAppUpdates() : null');
});

test('the call notification keeps the call id, Answer opens and answers, Decline only closes it', () => {
  const worker = source('sw.ts');
  assert.match(worker, /callId: data\.data\?\.callId,\s+callRevision: data\.data\?\.callRevision,/);
  assert.match(worker, /actions: data\.actions \|\| \(isIncomingCall \? data\.callActions : undefined\) \|\| \[\],/);
  assert.match(worker, /type: "SUPRAH_INCOMING_CALL_DECLINE", callId, \.\.\.\(revision !== undefined \? \{ revision \} : \{\}\)/);
  assert.match(worker, /event\.action === "decline"\s*\?\s*declineCallFromNotification\(notificationData\)\s*:\s*openCallFromNotification\(notificationData, event\.action === "answer"\)/);
  assert.match(worker, /postMessage\?\.\(\{ type: "SUPRAH_INCOMING_CALL", callId, answer \}\)/);
  assert.doesNotMatch(worker, /focusCallWindow/);
});
