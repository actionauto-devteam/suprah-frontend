import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const filename = fileURLToPath(new URL('../src/lib/meet-captions.ts', import.meta.url));
const loaded = new Module(filename);
loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);
const {
  updateCaptionLines, applySharedCaption, parseCaptionSignal, readSpeechTranscript, speechCaptionBlocker,
  speechCaptionFailure, dedupeCaptionLines, createSpeechCaptionController,
} = loaded.exports;
const componentFile = fileURLToPath(new URL('../src/components/suprah-meet/MeetCaptions.tsx', import.meta.url));
const component = new Module(componentFile);
component.paths = Module._nodeModulePaths(path.dirname(componentFile));
const originalRequire = component.require.bind(component);
component.require = (name) => name === '@/lib/meet-captions' ? loaded.exports
  : name === '@/lib/utils' ? { cn: (...classes) => classes.filter(Boolean).join(' ') } : originalRequire(name);
component._compile(ts.transpileModule(fs.readFileSync(componentFile, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, componentFile);
const event = (id, text, partial = true, items = []) => ({ results: [{
  resultId: id, isPartial: partial, startTimeMs: 1, endTimeMs: 2,
  alternatives: [{ transcript: text, items }],
}] });

test('partial revisions replace the displayed phrase and final results resist stale partials', () => {
  let lines = updateCaptionLines([], event('r1', 'Good'), 100);
  lines = updateCaptionLines(lines, event('r1', 'Good morning'), 200);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, 'Good morning');
  lines = updateCaptionLines(lines, event('r1', 'Good morning.', false), 300);
  lines = updateCaptionLines(lines, event('r1', 'Good morning', true), 400);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, 'Good morning.');
  assert.equal(lines[0].partial, false);
});

test('words from different speakers are separated instead of misattributed', () => {
  const lines = updateCaptionLines([], event('r1', 'Hello there. Hi!', false, [
    { content: 'Hello', attendee: { attendeeId: 'a1', externalUserId: 'person1#session' } },
    { content: 'there', attendee: { attendeeId: 'a1', externalUserId: 'person1#session' } },
    { content: '.' },
    { content: 'Hi', attendee: { attendeeId: 'a2', externalUserId: 'person2#session' } },
    { content: '!' },
  ]), 100);
  assert.deepEqual(lines.map((line) => [line.speakerId, line.text]), [['person1', 'Hello there.'], ['person2', 'Hi!']]);
});

test('unknown speakers never inherit the identity of the previous speaker', () => {
  const lines = updateCaptionLines([], event('r1', 'Hello Hi', true, [
    { content: 'Hello', attendee: { attendeeId: 'a1', externalUserId: 'person1#session' } },
    { content: 'Hi', attendee: { attendeeId: 'unknown' } },
  ]), 100);
  assert.equal(lines[1].speakerId, '');
});

test('a corrected partial removes obsolete speaker segments', () => {
  const old = updateCaptionLines([], event('r1', 'Hello Hi', true, [
    { content: 'Hello', attendee: { attendeeId: 'a1' } },
    { content: 'Hi', attendee: { attendeeId: 'a2' } },
  ]), 100);
  const lines = updateCaptionLines(old, event('r1', 'Hello there', false, [
    { content: 'Hello there', attendee: { attendeeId: 'a1' } },
  ]), 200);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, 'Hello there');
});

test('status events and empty alternatives do not erase the current caption', () => {
  const current = updateCaptionLines([], event('r1', 'Hello'), 100);
  assert.deepEqual(updateCaptionLines(current, { type: 'started' }, 200), current);
  assert.deepEqual(updateCaptionLines(current, event('r2', ' '), 200), current);
  assert.deepEqual(updateCaptionLines(current, { results: [{ resultId: 'empty', alternatives: [] }] }, 200), current);
});

test('caption memory stays bounded during long meetings', () => {
  let lines = [];
  for (let i = 0; i < 100; i++) lines = updateCaptionLines(lines, event(`r${i}`, `Sentence ${i}`, false), i);
  assert.equal(lines.length, 20);
  assert.equal(lines.at(-1).text, 'Sentence 99');
});

test('an out-of-order partial in the same batch cannot overwrite finalized text', () => {
  const batch = { results: [...event('r1', 'Finished.', false).results, ...event('r1', 'Finished', true).results] };
  assert.equal(updateCaptionLines([], batch, 100)[0].text, 'Finished.');
});

const meet = {
  phase: 'in',
  captionsVisible: true, captionStatus: 'off', captionLanguage: 'en-US', captionLines: [],
  canEndForAll: false, captionBusy: false, roster: {}, meeting: { participants: [] }, toggleCaptions() {},
};

test('participants never see a host approval or shared start/stop requirement', () => {
  const html = renderToStaticMarkup(React.createElement(component.exports.MeetCaptionsPanel, { meet }));
  assert.match(html, /Starting live captions/);
  assert.doesNotMatch(html, /host/i);
  assert.doesNotMatch(html, /Start live captions<|Stop live captions|<select/);
});

test('hosts use the same English caption panel without shared stop controls', () => {
  const html = renderToStaticMarkup(React.createElement(component.exports.MeetCaptionsPanel, { meet: { ...meet, canEndForAll: true } }));
  assert.match(html, /Retry captions/);
  assert.doesNotMatch(html, /Start live captions<\/button>|Stop live captions/);
  assert.match(html, /English \(US\)/);
  assert.doesNotMatch(html, /may contain errors/i);
  assert.doesNotMatch(html, /<select/);
});

test('visible captions render the correct speaker and escape transcript markup', () => {
  const html = renderToStaticMarkup(React.createElement(component.exports.MeetCaptionsPanel, { meet: {
    ...meet, captionStatus: 'on', captionLines: [{ id: 'r1', attendeeId: 'a1', speakerId: 'p1', text: '<script>hello</script>' }],
    roster: { a1: { attendeeId: 'a1', crmUserId: 'p1', name: 'Taylor' } },
  } }));
  assert.match(html, /Taylor:/);
  assert.match(html, /&lt;script&gt;hello&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});

test('turning off local captions hides the panel and retains an accessible toggle', () => {
  const hidden = { ...meet, captionsVisible: false };
  assert.equal(renderToStaticMarkup(React.createElement(component.exports.MeetCaptionsPanel, { meet: hidden })), '');
  const button = renderToStaticMarkup(React.createElement(component.exports.MeetCaptionsButton, { meet: hidden }));
  assert.match(button, /aria-pressed="false"/);
  assert.match(button, /aria-label="Show captions"/);
});

test('a shared caption replaces its own partial and a late partial cannot undo the final line', () => {
  const incoming = (text, partial) => ({
    id: 'jordan:u1', resultId: 'jordan:u1', speakerId: 'p2', attendeeId: 'jordan', speakerName: 'Jordan',
    text, partial, updatedAt: 1, startTimeMs: 10, source: 'speech',
  });
  let lines = applySharedCaption([], incoming('Hel', true), 100);
  lines = applySharedCaption(lines, incoming('Hello there.', false), 200);
  lines = applySharedCaption(lines, incoming('Hello', true), 300);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, 'Hello there.');
  assert.equal(lines[0].partial, false);
  assert.equal(lines[0].startTimeMs, 10);
});

test('caption data messages ignore empty, oversized, and unrelated payloads', () => {
  assert.equal(parseCaptionSignal({ t: 'reaction', emoji: '👍' }, 'a1', 1), null);
  assert.equal(parseCaptionSignal({ t: 'caption', id: '', text: 'Hi' }, 'a1', 1), null);
  assert.equal(parseCaptionSignal({ t: 'caption', id: 'u1', text: '   ' }, 'a1', 1), null);
  assert.equal(parseCaptionSignal({ t: 'caption-want', on: true }, 'a1', 1).on, true);
  assert.equal(parseCaptionSignal({ t: 'caption-want', on: false }, 'a1', 1).on, false);
  const line = parseCaptionSignal({ t: 'caption', id: 'u1', text: 'Hello\nthere', partial: true, name: 'Jordan', speakerId: 'p2' }, 'a1', 5);
  assert.equal(line.caption.text, 'Hello there');
  assert.equal(line.caption.attendeeId, 'a1');
  assert.equal(line.caption.partial, true);
});

test('speech results separate the finished phrase from the words still forming', () => {
  const spoken = readSpeechTranscript({ resultIndex: 1, results: [
    { isFinal: true, 0: { transcript: 'older' } },
    { isFinal: true, 0: { transcript: 'Hello there.' } },
    { isFinal: false, 0: { transcript: 'How' } },
  ] });
  assert.deepEqual(spoken, { finalText: 'Hello there.', interimText: 'How' });
  assert.equal(speechCaptionBlocker('not-allowed'), 'denied');
  assert.equal(speechCaptionBlocker('no-speech'), null);
  assert.equal(speechCaptionBlocker('audio-capture'), 'unavailable');
  assert.equal(speechCaptionFailure('not-allowed', false), 'gesture');
  assert.equal(speechCaptionFailure('not-allowed', true), 'denied');
  assert.equal(speechCaptionFailure('audio-capture', true), 'retry');
  assert.equal(speechCaptionFailure('network', false), 'retry');
  assert.equal(speechCaptionFailure('no-speech', true), 'ignore');
});

test('the speech recognizer publishes interim text, then a final line, and can be retried', () => {
  const updates = [];
  const blockers = [];
  const retries = [];
  const gestures = [];
  let listening = 0;
  const recognizers = [];
  class FakeRecognition {
    constructor() { recognizers.push(this); }
    start() { listening += 1; }
    abort() { this.aborted = true; }
    stop() { this.stopped = true; }
  }
  const controller = createSpeechCaptionController({
    getConstructor: () => FakeRecognition,
    onUpdate: (update) => updates.push(update),
    onBlocked: (reason) => blockers.push(reason),
    onRetryable: (reason) => retries.push(reason),
    onNeedsGesture: () => gestures.push('click'),
    onListening: () => {},
    schedule: (fn) => fn(),
  });
  controller.start();
  controller.start();
  assert.equal(listening, 1);
  recognizers[0].onresult({ resultIndex: 0, results: [{ isFinal: false, 0: { transcript: 'Hello' } }] });
  recognizers[0].onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'Hello.' } }, { isFinal: false, 0: { transcript: 'Next' } }] });
  assert.equal(updates[0].partial, true);
  assert.equal(updates[0].text, 'Hello');
  assert.equal(updates[1].partial, false);
  assert.equal(updates[1].text, 'Hello.');
  assert.equal(updates[2].partial, true);
  assert.notEqual(updates[2].id, updates[1].id);
  recognizers[0].onerror({ error: 'not-allowed' });
  assert.deepEqual(blockers, []);
  assert.deepEqual(gestures, ['click']);
  assert.equal(recognizers[0].aborted, true);
  controller.start();
  assert.equal(recognizers.length, 2);
  recognizers[1].onerror({ error: 'audio-capture' });
  assert.deepEqual(retries, ['audio-capture']);
  assert.deepEqual(blockers, []);
  controller.start(true);
  recognizers.at(-1).onerror({ error: 'not-allowed' });
  assert.deepEqual(blockers, ['denied']);
  const before = recognizers.length;
  controller.start(true);
  assert.equal(recognizers.length, before);
  controller.retry();
  controller.start(true);
  assert.equal(recognizers.length, before + 1);
  controller.stop();
  assert.equal(controller.active, false);
});

test('the same phrase from server transcription and a peer caption is kept once', () => {
  const speech = {
    id: 'jordan:u1', resultId: 'jordan:u1', speakerId: 'p2', attendeeId: 'jordan', speakerName: 'Jordan',
    text: 'Hello there.', partial: false, updatedAt: 100, startTimeMs: 100, source: 'speech',
  };
  const chime = {
    id: 'c1:0', resultId: 'c1', speakerId: 'p2', attendeeId: 'jordan',
    text: 'Hello there.', partial: false, updatedAt: 120, startTimeMs: 5, source: 'chime',
  };
  const lines = dedupeCaptionLines([chime, speech]);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].source, 'chime');
  const different = dedupeCaptionLines([speech, { ...chime, id: 'c2:0', resultId: 'c2', text: 'A different sentence from the server.' }]);
  assert.equal(different.length, 2);
});

test('an unsupported browser still offers captions shared by other people', () => {
  const html = renderToStaticMarkup(React.createElement(component.exports.MeetCaptionsPanel, {
    meet: { ...meet, captionBlocker: 'unsupported' },
  }));
  assert.match(html, /Captions from other people will appear here/);
  assert.match(html, /Retry captions/);
  assert.match(html, /role="log"/);
});

test('a muted microphone tells the person how their own voice is included', () => {
  const html = renderToStaticMarkup(React.createElement(component.exports.MeetCaptionsPanel, {
    meet: { ...meet, captionStatus: 'on', micOn: false },
  }));
  assert.match(html, /Unmute your microphone to include your voice/);
});

test('mini captions show the latest speaker without opening the full meeting', () => {
  const html = renderToStaticMarkup(React.createElement(component.exports.MeetCaptionsStrip, {
    meet: {
      ...meet,
      captionLines: [{ id: 'u1', attendeeId: 'a2', speakerId: 'p2', speakerName: 'Jordan', text: 'On my way', partial: false }],
    },
  }));
  assert.match(html, /Jordan:/);
  assert.match(html, /On my way/);
  assert.match(html, /aria-live="polite"/);
});
