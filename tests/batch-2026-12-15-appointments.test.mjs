import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  ALL_STAFF,
  APPOINTMENT_PART,
  MY_APPOINTMENTS,
  appointmentPerson,
  checkedStaffChoice,
  nameMatches,
  readAllParts,
  readAppointmentStaff,
  staffChoiceLabel,
  staffParams,
} from '../src/lib/appointment-staff-filter.ts';
import { appointmentEnd, doubleBookingText, isDoubleBooking, isStartOnly } from '../src/lib/appointment-times.ts';
import { lanesThatFit, placeSideBySide } from '../src/lib/calendar-lanes.ts';
import { matchesInventorySearch } from '../src/lib/inventory-search.ts';

const read = (rel) =>
  fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

// Appointments page (2026-12-15): whose appointments the page shows, and
// same-time appointments side by side in the week and day views.

const STAFF = [
  { id: 'me1', name: 'Me Myself', isMe: true },
  { id: 'rep', name: 'Maria Santos', isMe: false },
];

test('the remembered choice goes back to my own when that person left the team', () => {
  assert.equal(checkedStaffChoice(MY_APPOINTMENTS, STAFF), 'me');
  assert.equal(checkedStaffChoice(ALL_STAFF, STAFF), 'all');
  assert.equal(checkedStaffChoice('rep', STAFF), 'rep');
  assert.equal(checkedStaffChoice('gone', STAFF), 'me');
  assert.equal(checkedStaffChoice('me1', STAFF), 'me', 'picking myself is my own list');
  assert.equal(checkedStaffChoice('rep', []), 'me');
});

test('the choice is named, and only sent when it is not my own', () => {
  assert.equal(staffChoiceLabel('me', STAFF), 'My appointments');
  assert.equal(staffChoiceLabel('all', STAFF), 'All staff');
  assert.equal(staffChoiceLabel('rep', STAFF), 'Maria Santos');
  assert.equal(staffChoiceLabel('rep', []), 'Loading…', 'before the team has loaded');
  assert.deepEqual(staffParams('me'), {});
  assert.deepEqual(staffParams('all'), { staff: 'all' });
  assert.deepEqual(staffParams('rep'), { staff: 'rep' });
});

test('the team list is read safely, and searched by any part of a name in any order', () => {
  assert.deepEqual(readAppointmentStaff({ data: [{ id: 1, name: 'Ana', isMe: true }, { id: 'x' }, null, { name: 'No id' }] }), [
    { id: '1', name: 'Ana', isMe: true },
  ]);
  for (const body of [undefined, null, {}, { data: 'x' }]) assert.deepEqual(readAppointmentStaff(body), []);
  assert.equal(nameMatches('Maria Santos', 'san mar'), true);
  assert.equal(nameMatches('Maria Santos', '  '), true);
  assert.equal(nameMatches('Maria Santos', 'mario'), false);
});

test('each appointment says whose it is', () => {
  const website = [{ action: 'created', byName: 'Website booking', byUserId: null }];
  assert.equal(appointmentPerson({ salesperson: { name: 'Maria' }, participants: [{ name: 'Sam' }] }), 'Maria');
  assert.equal(appointmentPerson({ participants: [{ fullName: 'Sam Lee' }, { name: 'Kim' }] }), 'Sam Lee, Kim');
  assert.equal(appointmentPerson({ createdBy: { name: 'Booker' }, participants: ['650000000000000000000001'] }), 'Booker');
  assert.equal(appointmentPerson({ participants: [{ name: 'Admin' }], changeHistory: website }), 'No salesperson yet');
  assert.equal(appointmentPerson({ salesperson: { name: 'Maria' }, changeHistory: website }), 'Maria');
  assert.equal(appointmentPerson(null), '');
});

const rows = (from, count) => Array.from({ length: count }, (_, index) => ({ _id: `a${from + index}` }));

test('a long team list is read in parts until it is complete', async () => {
  const asked = [];
  const all = rows(0, APPOINTMENT_PART * 2 + 7);
  const read = async ({ skip, limit }) => {
    asked.push([skip, limit]);
    return { items: all.slice(skip, skip + limit), total: all.length };
  };
  const answer = await readAllParts(read);
  assert.equal(answer.total, all.length);
  assert.deepEqual(answer.items, all);
  assert.deepEqual(asked, [[0, 500], [500, 500], [1000, 500]]);

  asked.length = 0;
  await readAllParts(async (part) => ({ ...(await read(part)), total: 500 }));
  assert.equal(asked.length, 1, 'one part is enough for most people');
});

test('it stops early when the rest is not needed, keeps one copy, and never runs forever', async () => {
  let parts = 0;
  const endless = async () => {
    parts += 1;
    return { items: rows(0, APPOINTMENT_PART), total: 1e9 };
  };
  assert.equal((await readAllParts(endless)).items.length, APPOINTMENT_PART, 'the same appointment twice counts once');
  assert.equal(parts, 10);
  parts = 0;
  await readAllParts(endless, (items) => items.length >= 500);
  assert.equal(parts, 1);
  parts = 0;
  await readAllParts(async () => { parts += 1; return { items: [], total: 40 }; });
  assert.equal(parts, 1, 'an empty part ends it');
  await assert.rejects(readAllParts(async () => { throw new Error('offline'); }), /offline/);
});

test('every list on the page follows the choice, and the picker sits in both layouts', () => {
  const page = read('app/(dashboard)/crm/appointments/page.tsx');
  assert.match(page, /params: \{ \.\.\.params, \.\.\.staffParams\(checkedChoice\), \.\.\.part \}/);
  assert.equal((page.match(/loadAppointments\(/g) || []).length, 4, 'upcoming, past, calendar and history');
  assert.match(page, /queryKey: \["customer-bookings-history-source", checkedChoice\]/);
  assert.match(page, /loadAppointments\(\{ history: "true" \}\)/);
  assert.equal((page.match(/staffFilter\(/g) || []).length, 2);
  // The past list always reaches the days Follow up shows.
  assert.match(page, /todayStart - \(FOLLOW_UP_DAYS \+ 1\) \* 24 \* 60 \* 60 \* 1000/);

  const picker = read('components/appointments/AppointmentStaffFilter.tsx');
  assert.match(picker, /role="combobox"/);
  assert.match(picker, /aria-labelledby=/);
  assert.match(picker, /Couldn&apos;t load your team\./);
  assert.doesNotMatch(picker, /truncate|overflow-x-(auto|scroll)/);
});

test('only people allowed to change an appointment get the buttons', () => {
  const modal = read('components/AppointmentDetailsModal.tsx');
  assert.match(modal, /const canEdit   = !!onUpdate && mayChange/);
  assert.match(modal, /const canCancel = !!onCancel && mayCancel && appointment\?\.status !== "cancelled"/);
  assert.match(modal, /const canDelete = !!onDelete && mayDelete/);
  // No buttons until the server answers; the earlier rule only when it can't.
  assert.match(modal, /access \? access\.canChange : accessFailed && /);
  assert.equal((modal.match(/access \? access\.canRemove : accessFailed && /g) || []).length, 2);
  // The space is written out: the compiler drops it when the text wraps onto a second line.
  assert.match(modal, /View only\.<\/span>\{" "\}The person/);
  assert.match(modal, /invalidateQueries\(\{ queryKey: \["appointment-access", appointment\._id\] \}\)/);

  const panel = read('components/appointments/FollowUpPanel.tsx');
  assert.match(panel, /appointment\.canChange === false \? \(/);
});

test('a new appointment lasts one hour, and an existing one keeps its length', () => {
  assert.equal(appointmentEnd('2026-12-15T17:00:00.000Z'), '2026-12-15T18:00:00.000Z');
  const existing = (minutes) => ({ startTime: '2026-12-10T17:00:00.000Z', endTime: new Date(Date.parse('2026-12-10T17:00:00.000Z') + minutes * 60000).toISOString() });
  assert.equal(appointmentEnd('2026-12-16T20:00:00.000Z', existing(30)), '2026-12-16T20:30:00.000Z');
  assert.equal(appointmentEnd(new Date('2026-12-16T20:00:00.000Z'), existing(45)), '2026-12-16T20:45:00.000Z');
  // A missing or backwards end falls back to one hour.
  for (const broken of [existing(0), existing(-15), { startTime: '2026-12-10T17:00:00.000Z' }, {}, null]) {
    assert.equal(appointmentEnd('2026-12-16T20:00:00.000Z', broken), '2026-12-16T21:00:00.000Z');
  }
});

test('only appointments drop their end; events, tasks and reminders keep it', () => {
  assert.equal(isStartOnly({ entryType: 'appointment' }), true);
  assert.equal(isStartOnly({}), true, 'older records have no entry type');
  for (const entryType of ['event', 'task', 'reminder']) assert.equal(isStartOnly({ entryType }), false, entryType);

  const create = read('components/CreateAppointmentModal.tsx');
  assert.match(create, /\(entryTypeLock \|\| formData\.entryType\) !== "appointment" && \(\n\s*<>\n\s*<div className="space-y-1\.5">\n\s*<FieldLabel required>End Date/);
  assert.match(create, /const endDateTime   = startOnly \? appointmentEnd\(startDateTime\) : combineDateTime\(formData\.endDate, formData\.endTime\)/);
  const details = read('components/AppointmentDetailsModal.tsx');
  assert.match(details, /\{!startOnly && \(\n\s*<div className="space-y-1\.5">\n\s*<Label [^>]*>End<\/Label>/);
  assert.match(details, /new Date\(appointmentEnd\(startDateTime, appointment\)\)/);
});

test('a same-time answer from the server offers Book anyway and Save anyway', () => {
  const answer = 'Double-Booking Conflict: Maria already has "Test drive" from Dec 15, 10:00 AM to 11:00 AM. Pick another time or another salesperson.';
  assert.equal(isDoubleBooking(answer), true);
  assert.equal(doubleBookingText(answer), 'Maria already has "Test drive" from Dec 15, 10:00 AM to 11:00 AM. Pick another time or another salesperson.');
  for (const other of [null, undefined, '', 'Failed to update', 'About a double-booking conflict: no']) assert.equal(isDoubleBooking(other), false);

  const details = read('components/AppointmentDetailsModal.tsx');
  assert.match(details, /\.\.\.\(allowDoubleBooking \? \{ allowDoubleBooking: true \} : \{\}\)/);
  assert.match(details, /onClick=\{\(\) => void handleSave\(true\)\}/);
  // A click must not pass its event as "yes, save anyway".
  assert.match(details, /onClick=\{\(\) => void handleSave\(\)\}/);
  // Changing the time or salesperson asks the server again.
  assert.equal((details.match(/changeWhen\(\{/g) || []).length, 3);
  assert.equal((read('components/CreateAppointmentModal.tsx').match(/; clearConflict\(\)/g) || []).length, 3);
});

test('the vehicle picker finds cars like the Inventory page: part of any word, in any order', () => {
  const car = { year: 2024, make: 'Acura', model: 'TLX', vin: '19UUB6F40RA001234', stockNumber: 'M21704' };
  for (const search of ['', '   ', 'acu', '2024 acura', 'tlx 24', '001234', 'm217', 'ACURA tlx 2024']) {
    assert.equal(matchesInventorySearch(car, search), true, search);
  }
  for (const search of ['honda', '2024 honda', 'tlx 2023']) assert.equal(matchesInventorySearch(car, search), false, search);
  assert.equal(matchesInventorySearch({ year: null, make: undefined }, 'acura'), false);

  assert.match(read('app/(dashboard)/inventory/page.tsx'), /if \(!matchesInventorySearch\(vehicle, debouncedSearch\)\) return false;/);
  const picker = read('components/VehiclePickerModal.tsx');
  assert.match(picker, /matchesInventorySearch\(car, deferredSearch\)/);
  assert.match(picker, /\{ \.\.\.params, all: "true" \}/);
  assert.match(picker, /sm:max-w-450/, 'wide on computers');
  assert.doesNotMatch(picker, /overflow-x-auto/);
  assert.doesNotMatch(picker, /\btruncate\b/, 'long car names wrap');
});

test('the Filters panel and its lists open above the vehicle picker', () => {
  const picker = read('components/VehiclePickerModal.tsx');
  const filters = read('components/inventory-filters.tsx');
  const layer = (source, pattern) => Number(source.match(pattern)[1]);
  const window = layer(picker, /z-(\d+) flex flex-col rounded-3xl/);
  const panel = layer(filters, /SHEET_LAYER = "z-(\d+)"/);
  const list = layer(filters, /LIST_LAYER = "z-(\d+)"/);
  assert.ok(window < panel && panel < list, [window, panel, list].join(' < '));
  assert.match(filters, /<SheetContent className=\{cn\([^)]*SHEET_LAYER\)\} overlayClassName=\{SHEET_LAYER\}>/);
  const lists = filters.match(/<SelectContent[^>]*>/g) ?? [];
  assert.equal(lists.length, 6);
  for (const tag of lists) assert.match(tag, /className=\{LIST_LAYER\}/);
  // "All statuses" is no filter, and a failed load waits for Retry.
  assert.match(filters, /filters\[key\] && filters\[key\] !== "all"/);
  assert.match(filters, /if \(hasFetched \|\| isLoading \|\| fetchError\) return;/);
});

const block = (item, start, end) => ({ item, start, end });
const at = (result, item) => result.placed.find((entry) => entry.item === item);

test('appointments at the same time sit side by side, others keep the full width', () => {
  const result = placeSideBySide([block('a', 600, 660), block('b', 600, 660), block('c', 660, 720)], 3);
  assert.deepEqual([at(result, 'a').lane, at(result, 'a').lanes], [0, 2]);
  assert.deepEqual([at(result, 'b').lane, at(result, 'b').lanes], [1, 2]);
  assert.deepEqual([at(result, 'c').lane, at(result, 'c').lanes], [0, 1], 'starts when the others end');
  assert.deepEqual(result.more, []);
});

test('a space is used again once it is free', () => {
  const result = placeSideBySide([block('long', 600, 720), block('first', 600, 630), block('second', 630, 690)], 3);
  assert.deepEqual(['long', 'first', 'second'].map((item) => at(result, item).lane), [0, 1, 1]);
  assert.ok(result.placed.every((entry) => entry.lanes === 2));
});

test('more than fit: the rest goes in one "+N" list, and nothing is lost', () => {
  const same = ['a', 'b', 'c', 'd', 'e'].map((item) => block(item, 600, 660));
  const result = placeSideBySide(same, 3);
  assert.equal(result.placed.length, 2);
  assert.deepEqual(result.more, [{ items: ['c', 'd', 'e'], start: 600, end: 660, lane: 2, lanes: 3 }]);

  // One left over is shown itself, not as "+1".
  const oneLate = placeSideBySide([block('a', 600, 720), block('b', 600, 720), block('c', 600, 630), block('d', 600, 630), block('e', 660, 690)], 3);
  assert.equal(at(oneLate, 'e').lane, 2);
  assert.deepEqual(oneLate.more.map((entry) => entry.items), [['c', 'd']]);
});

test('every appointment shows exactly once and none overlap, whatever the day looks like', () => {
  let seed = 7;
  const random = (max) => (seed = (seed * 1103515245 + 12345) % 2147483648) % max;
  for (let round = 0; round < 300; round += 1) {
    const blocks = Array.from({ length: random(14) }, (_, index) => {
      const start = random(40) * 15 + 480;
      return block(`i${index}`, start, start + 20 + random(8) * 15);
    });
    const lanes = 2 + random(5);
    const { placed, more } = placeSideBySide(blocks, lanes);
    const shown = [...placed.map((entry) => entry.item), ...more.flatMap((entry) => entry.items)].sort();
    assert.deepEqual(shown, blocks.map((entry) => entry.item).sort());
    const boxes = [...placed, ...more];
    for (const box of boxes) assert.ok(box.lane < box.lanes && box.lanes <= lanes);
    for (const [index, one] of boxes.entries()) {
      for (const two of boxes.slice(index + 1)) {
        const sameTime = one.start < two.end && two.start < one.end;
        assert.ok(!(sameTime && one.lane === two.lane), 'two boxes in the same space');
        assert.ok(!sameTime || one.lanes === two.lanes, 'two widths at the same time');
      }
    }
  }
});

test('the number side by side follows the space there is', () => {
  assert.equal(lanesThatFit(100, 48, 6), 2);
  assert.equal(lanesThatFit(219, 48, 6), 4);
  assert.equal(lanesThatFit(20, 72, 10), 2, 'always at least two');
  assert.equal(lanesThatFit(3000, 72, 10), 10);
});
