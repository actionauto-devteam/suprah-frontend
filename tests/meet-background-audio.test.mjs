import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

function load(rel, stubs = {}) {
  const filename = fileURLToPath(new URL(rel, import.meta.url));
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const loaded = new Module(filename);
  loaded.require = (name) => {
    if (name in stubs) return stubs[name];
    throw new Error(`Unexpected import ${name}`);
  };
  loaded._compile(compiled, filename);
  return loaded.exports;
}

const audio = load('../src/lib/meet-background-audio.ts', {
  '@capacitor/core': { registerPlugin: () => ({ start: async () => {}, stop: async () => {} }) },
  '@/lib/native-app': { isNativeApp: () => false },
  '@/lib/meet-audio': { resumeMeetingAudioContexts: () => {} },
});

test('phone browsers get a keep-the-meeting-open hint, and the native app does not', () => {
  assert.match(audio.mobileBrowserMeetingHint({ nativeApp: false, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' }), /phone browser/);
  assert.equal(audio.mobileBrowserMeetingHint({ nativeApp: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' }), null);
  assert.equal(audio.mobileBrowserMeetingHint({ nativeApp: false, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }), null);
});

test('returning to a meeting restores an unmuted mic and leaves a manual mute alone', () => {
  let muted = true;
  assert.equal(audio.restoreUnmutedLocalAudio({
    micOn: true,
    isMuted: () => muted,
    unmute: () => { muted = false; return true; },
  }), true);
  assert.equal(muted, false);

  muted = true;
  assert.equal(audio.restoreUnmutedLocalAudio({
    micOn: false,
    isMuted: () => muted,
    unmute: () => { muted = false; return true; },
  }), false);
  assert.equal(muted, true);
});

test('the meeting hook never mutes just because the page was hidden', () => {
  const source = fs.readFileSync(new URL('../src/hooks/useSuprahMeet.ts', import.meta.url), 'utf8');
  assert.match(source, /Backgrounding must never mute/);
  assert.doesNotMatch(source, /visibilityState === ["']hidden["'][\s\S]{0,180}realtimeMuteLocalAudio/);
  assert.match(source, /restoreUnmutedLocalAudio/);
});

test('returning to the meeting rebuilds Voice Focus instead of sending the raw mic', () => {
  const hook = fs.readFileSync(new URL('../src/hooks/useSuprahMeet.ts', import.meta.url), 'utf8');
  const audioLib = fs.readFileSync(new URL('../src/lib/meet-audio.ts', import.meta.url), 'utf8');
  const liveMeet = fs.readFileSync(new URL('../src/app/live-meet/layout.tsx', import.meta.url), 'utf8');
  const staffRoom = fs.readFileSync(new URL('../src/components/suprah-meet/SuprahMeetStaffRoom.tsx', import.meta.url), 'utf8');
  const ios = fs.readFileSync(new URL('../ios/App/App/MeetCallAudioPlugin.swift', import.meta.url), 'utf8');
  assert.match(audioLib, /VoiceFocusDeviceTransformer/);
  assert.match(audioLib, /createTransformDevice/);
  assert.match(hook, /await upgradeMicrophone\(undefined, \{ allowRawFallback: false \}\)/);
  assert.match(hook, /await startMeetingBackgroundAudio\(\{ microphone: Boolean\(options\?\.startMic\) \}\)/);
  assert.match(liveMeet, /MeetSessionProvider/);
  assert.match(staffRoom, /useMeetSession/);
  assert.match(ios, /alreadyConfigured/);
  assert.match(ios, /mode: \.voiceChat/);
});

test('iOS and Android declare the background audio support a meeting needs', () => {
  const plist = fs.readFileSync(new URL('../ios/App/App/Info.plist', import.meta.url), 'utf8');
  const manifest = fs.readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
  const activity = fs.readFileSync(new URL('../android/app/src/main/java/com/suprah/app/MainActivity.java', import.meta.url), 'utf8');
  assert.match(plist, /<string>audio<\/string>/);
  assert.match(plist, /<string>location<\/string>/);
  assert.match(manifest, /FOREGROUND_SERVICE_MICROPHONE/);
  assert.match(manifest, /foregroundServiceType="microphone\|mediaPlayback"/);
  assert.match(activity, /MeetCallForegroundService\.isRunning/);
});
