import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

function read(rel) {
  return fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), "utf8");
}

test("Deal Desk source and member dropdowns keep a readable mobile width", () => {
  const queue = read("src/components/deal-desk/QueueView.tsx");
  assert.match(queue, /aria-label="Source"/);
  assert.match(queue, /aria-label="Team member"/);
  assert.match(queue, /min-w-\[10\.5rem\]/);
  assert.match(queue, /basis-full/);
  assert.doesNotMatch(queue, /aria-label="Source"[\s\S]{0,180}min-w-0 flex-1/);
});

test("notification AudioContext is created only after unlockAudio", () => {
  const sound = read("src/lib/notification-sound.ts");
  assert.match(sound, /let _audioUnlocked = false/);
  assert.match(sound, /if \(!_audioUnlocked\) return null/);
  assert.match(sound, /_audioUnlocked = true/);
  assert.doesNotMatch(sound, /return new \(window\.AudioContext/);
  const live = read("src/components/deal-desk/DealDeskLive.tsx");
  assert.match(live, /getNotificationAudioContext/);
  assert.doesNotMatch(live, /new Ctx\(\)/);
  const layout = read("src/app/layout.tsx");
  assert.match(layout, /AudioUnlock/);
});

test("the app does not add its own CSS preload tags", () => {
  const layout = read("src/app/layout.tsx");
  assert.equal(layout.includes('rel="preload"'), false);
  assert.equal(layout.includes("as=\"style\""), false);
});
