import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (rel) =>
  fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

const share = read('components/suprah-meet/MeetSharedScreen.tsx');

// Pressing Expand on a shared screen showed only the dark background. Expand
// moves the picture into a new video inside the expanded view, and that video
// appears a moment after the expanded flag changes. The picture was attached
// in that gap, found no video and never tried again (2026-12-30).
test('Shared screen: the picture is attached to whichever video is showing', () => {
  assert.match(share, /const \[videoEl, setVideoEl\] = React\.useState<HTMLVideoElement \| null>\(null\);/);
  assert.match(share, /<video ref=\{setVideoEl\} autoPlay playsInline muted aria-label="Shared screen"/);
  assert.match(share, /const element = videoEl;\n\s+if \(!element\) return;\n\s+const attach = \(\) => bind\(tileId, element\);\n\s+attach\(\);/);
  assert.match(share, /\}, \[bind, tileId, videoEl\]\);/);
  assert.doesNotMatch(share, /videoRef/);
  assert.doesNotMatch(share, /\[bind, tileId, expanded\]/);
});

test('Shared screen: it still attaches again once the video gets a real size', () => {
  assert.match(share, /let sized = element\.clientWidth > 0 && element\.clientHeight > 0;/);
  assert.match(share, /if \(nowSized && !sized\) \{\n\s+sized = true;\n\s+attach\(\);/);
  assert.match(share, /observer\.observe\(element\);\n\s+return \(\) => observer\.disconnect\(\);/);
  // Nothing clears the picture when the screen redraws.
  assert.doesNotMatch(share, /srcObject\s*=/);
});

test('Shared screen: one video at a time, and Expand, Back to meeting and Esc work as before', () => {
  assert.match(share, /\{!expanded && video\}/);
  assert.match(share, /\{expanded && video\}/);
  assert.match(share, /<Dialog open=\{expanded\} onOpenChange=\{setExpanded\}>/);
  assert.match(share, /aria-label="Expand shared screen"/);
  assert.match(share, /<DialogClose asChild>\n\s+<button type="button" className=\{styles\.close\}>/);
  assert.match(share, /Back to meeting/);
  assert.match(share, /container=\{portalContainer\}/);
});
