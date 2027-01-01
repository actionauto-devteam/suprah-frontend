import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

// Suprah Meet (2026-12-30): no "… has an open room · Join now" card for a meeting the person is already
// in, either on its room page or connected to it while minimized. Cards for other meetings still show.
const SRC = fileURLToPath(new URL('../src/', import.meta.url));
function load(file) {
  const { outputText } = ts.transpileModule(fs.readFileSync(`${file}.ts`, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}
const { meetRoomCodeOf, meetingsHere, isMeetingHere } = load(path.join(SRC, 'lib/meet-alerts-here'));
const alerts = fs.readFileSync(path.join(SRC, 'components/suprah-meet/MeetAlerts.tsx'), 'utf8').replace(/\r\n/g, '\n');

test('the open room page is read the way the room page reads its code', () => {
  assert.equal(meetRoomCodeOf('/crm/suprah-meet/room/MEET-6161'), 'MEET-6161');
  assert.equal(meetRoomCodeOf('/crm/suprah-meet/room/meet-6161/'), 'MEET-6161');
  assert.equal(meetRoomCodeOf('/crm/suprah-meet/room/MEET%2D6161'), 'MEET-6161');
  assert.equal(meetRoomCodeOf('/CRM/SUPRAH-MEET/ROOM/meet-6161'), 'MEET-6161');
  assert.equal(meetRoomCodeOf('/live-meet/MEET-6161'), 'MEET-6161');
  assert.equal(meetRoomCodeOf('/crm/suprah-meet/room/%E0%A4%A'), '%E0%A4%A', 'a malformed address keeps its raw code');
});

test('other pages are not a room', () => {
  for (const page of ['/crm/suprah-meet', '/crm/suprah-meet/room/', '/crm/suprah-meet/room/MEET-1/extra', '/crm/appointments',
    '/meet/MEET-6161', '/x/crm/suprah-meet/room/MEET-1', '', null, undefined]) {
    assert.equal(meetRoomCodeOf(page), null, String(page));
  }
});

test('the meetings the person is in: the room page and the connected meeting, once each', () => {
  assert.deepEqual([...meetingsHere('/crm/suprah-meet/room/meet-1', 'MEET-1')], ['MEET-1']);
  assert.deepEqual([...meetingsHere('/crm/leads', 'meet-2')].sort(), ['MEET-2'], 'a minimized meeting still counts');
  assert.deepEqual([...meetingsHere('/crm/suprah-meet/room/MEET-1', 'MEET-2')].sort(), ['MEET-1', 'MEET-2']);
  assert.equal(meetingsHere('/crm/leads', null).size, 0);
  assert.equal(meetingsHere(undefined, '  ').size, 0);
});

test('only an alert for one of those meetings is skipped, whatever its letter case', () => {
  const here = meetingsHere('/crm/suprah-meet/room/MEET-6161', null);
  assert.equal(isMeetingHere('MEET-6161', here), true);
  assert.equal(isMeetingHere('meet-6161 ', here), true);
  assert.equal(isMeetingHere('MEET-7000', here), false, 'another meeting still gets its card');
  for (const code of ['', null, undefined]) assert.equal(isMeetingHere(code, here), false, String(code));
  assert.equal(isMeetingHere('MEET-6161', new Set()), false, 'no meeting open: every card shows as before');
});

test('the card skips those meetings after marking them seen, before any sound', () => {
  const fire = alerts.slice(alerts.indexOf('const fire = React.useCallback('), alerts.indexOf('}, [onTvBoard]);'));
  const seen = fire.indexOf('notified.current.add(key);');
  const skip = fire.indexOf('if (isMeetingHere(m.code, here.current)) return;');
  const sound = fire.indexOf('meetSounds.alert();');
  assert.ok(seen > 0 && skip > seen && sound > skip, 'marked seen, then skipped, then the sound for other meetings');
  assert.match(fire, /if \(onTvBoard\) return;/);
});

test('a card already waiting goes once the person is in that meeting; others stay', () => {
  assert.match(alerts, /const \{ activeCode \} = useMeetSession\(\);/);
  assert.match(alerts, /const codes = meetingsHere\(pathname, activeCode\);\n\s+here\.current = codes;\n\s+if \(codes\.size === 0\) return;/);
  assert.match(alerts, /queue\.filter\(\(alert\) => !isMeetingHere\(alert\.code, codes\)\)/);
  assert.match(alerts, /return rest\.length === queue\.length \? queue : rest;/);
  assert.match(alerts, /\}, \[pathname, activeCode\]\);/);
});

test('the card itself, its place and the TV board rule are unchanged', () => {
  assert.match(alerts, /data-meet-alert=""/);
  assert.match(alerts, /onTvBoard \|\| alerts\.length === 0/);
  assert.match(alerts, /current\.kind === "live" \? "Join now" : "Open"/);
  assert.match(alerts, /\}, 60_000\);/);
});
