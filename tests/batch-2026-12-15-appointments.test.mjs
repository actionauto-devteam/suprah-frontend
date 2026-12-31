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
import { changedDetails, clashLine, keptEdits, lastSeenChange, mergedList, deletedText, readEditClashes } from '../src/lib/appointment-edit.ts';
import { appointmentEnd, doubleBookingText, isDoubleBooking, isStartOnly } from '../src/lib/appointment-times.ts';
import { lanesThatFit, placeSideBySide } from '../src/lib/calendar-lanes.ts';
import { matchesInventorySearch } from '../src/lib/inventory-search.ts';
import {
  NO_CAR_SEARCH,
  carChanges,
  carChoices,
  carLine,
  carSearchResult,
  cardCars,
  isCarSearchOn,
  isOnCalendar,
  matchesCarSearch,
  nearestAppointment,
  pickedCars,
  readAppointmentCars,
} from '../src/lib/appointment-cars.ts';
import { editPlacePayload, backOnNote, newAddressNote, placeChanged, savedPlace } from '../src/lib/appointment-place.ts';
import { appointmentCustomer, customerHeadline } from '../src/lib/appointment-customer.ts';
import { bookingFields, editMessageFields, isVisitOver } from '../src/lib/appointment-messages.ts';
import {
  ENTRY_KINDS,
  HIDDEN_KINDS_STORAGE_KEY,
  hiddenKindsNote,
  isKindShown,
  kindName,
  loadHiddenKinds,
  readHiddenKinds,
  saveHiddenKinds,
  toggleKind,
} from '../src/lib/appointment-kinds.ts';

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
  assert.match(page, /queryKey: \["customer-bookings-history-source", checkedChoice, periodChoice\]/);
  assert.match(page, /loadAppointments\(\{ history: "true", \.\.\.appointmentPeriodParams\(periodChoice\) \}\)/);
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
  assert.match(modal, /const mayCancel = access \? access\.canCancel : accessFailed && /);
  assert.match(modal, /const mayDelete = access \? access\.canRemove : accessFailed && isCreator/);
  // The space is written out: the compiler drops it when the text wraps onto a second line.
  assert.match(modal, /View only\.<\/span>\{" "\}Only the people on it/);
  assert.match(modal, /invalidateQueries\(\{ queryKey: \["appointment-access", appointment\._id\] \}\)/);

  // Everyone on the team can mark a customer's visit in Follow up (2026-12-19).
  assert.doesNotMatch(read('components/appointments/FollowUpPanel.tsx'), /canChange|View only/);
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
  assert.match(details, /\.\.\.\(options\.allowDoubleBooking \? \{ allowDoubleBooking: true \} : \{\}\)/);
  assert.match(details, /onClick=\{\(\) => void handleSave\(\{ \.\.\.lastTryRef\.current, allowDoubleBooking: true \}\)\}/);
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
  assert.match(read('hooks/useVehiclePickerCars.ts'), /\{ \.\.\.params, all: "true", view: "picker" \}/);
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

// Batch 2 (2026-12-15): find an appointment by its car, and change its cars or
// address when editing it.

const car = (over = {}) => ({
  key: 'v1', vehicleId: 'v1', name: '2022 Honda Civic EX', year: '2022', make: 'Honda', model: 'Civic', trim: 'EX',
  stockNumber: 'M21704', vin: '2HGFE2F59NH123456', inventoryLocation: 'Lehi', location: 'Lehi', source: 'appointment', ...over,
});
const F150 = car({ key: 'v2', vehicleId: 'v2', name: '2021 Ford F-150', year: '2021', make: 'Ford', model: 'F-150', trim: '', stockNumber: 'T900', vin: '1FTFW1E50MFA98765' });
const typed = (text) => ({ ...NO_CAR_SEARCH, text });

test('a car is found by its name, stock number or the last 6 of its VIN', () => {
  for (const text of ['civic', 'HONDA civic', 'civic 2022', 'M21704', '#m21704', 'stk # M21704', 'stock m217', '123456', 'vin 123456', '3456', '2HGFE2F59NH123456', 'honda 123456', '   ']) {
    assert.equal(matchesCarSearch([car()], typed(text)), true, text);
  }
  for (const text of ['accord', 'civic 2021', '999999', 'M21705', '345', 'fe2f', 'ford civic']) {
    assert.equal(matchesCarSearch([car()], typed(text)), false, text);
  }
  for (const text of ['f150', 'F-150', 'f 150']) assert.equal(matchesCarSearch([F150], typed(text)), true, text);
  assert.equal(matchesCarSearch([car({ stockNumber: 'VIN77' })], typed('vin')), true, 'a label on its own is still searched for');
});

test('Year, Make and Model narrow it further, and one car has to match everything', () => {
  const both = [car(), F150];
  assert.equal(matchesCarSearch(both, { ...NO_CAR_SEARCH, make: 'honda', year: '2022' }), true);
  assert.equal(matchesCarSearch(both, { ...NO_CAR_SEARCH, make: 'Honda', year: '2021' }), false, 'two different cars');
  assert.equal(matchesCarSearch(both, { ...typed('T900'), model: 'F-150' }), true);
  assert.equal(matchesCarSearch(both, { ...typed('T900'), model: 'Civic' }), false);
  for (const none of [undefined, []]) {
    assert.equal(matchesCarSearch(none, NO_CAR_SEARCH), true, 'no search shows everything');
    assert.equal(matchesCarSearch(none, typed('civic')), false);
  }
  assert.equal(isCarSearchOn(NO_CAR_SEARCH), false);
  assert.equal(isCarSearchOn(typed(' # ')), false);
  assert.equal(isCarSearchOn({ ...NO_CAR_SEARCH, year: '2022' }), true);
});

test('the choices come from the appointments, follow each other and keep the current one', () => {
  const list = [{ cars: [car()] }, { cars: [F150, car({ vehicleId: null, make: 'HONDA', model: 'Accord', year: '2019' })] }, {}];
  assert.deepEqual(carChoices(list, NO_CAR_SEARCH), { years: ['2022', '2021', '2019'], makes: ['Ford', 'Honda'], models: ['Accord', 'Civic', 'F-150'] });
  assert.deepEqual(carChoices(list, { ...NO_CAR_SEARCH, make: 'Honda' }), { years: ['2022', '2019'], makes: ['Ford', 'Honda'], models: ['Accord', 'Civic'] });
  // The choice keeps its spelling, even when only "HONDA" from a lead is left.
  assert.deepEqual(carChoices(list, { ...NO_CAR_SEARCH, make: 'Honda', year: '2019' }).makes, ['Honda']);
  assert.deepEqual(carChoices([], { ...NO_CAR_SEARCH, model: 'Civic' }), { years: [], makes: [], models: ['Civic'] });
});

test('the result says how many match, or where the matches are', () => {
  const counts = { upcoming: 0, followUp: 0, history: 0, older: 0 };
  const result = (over) => carSearchResult({ tab: 'upcoming', shown: 0, counts, canSearchTeam: false, ...over });
  assert.equal(result({ shown: 1, counts: { ...counts, upcoming: 1 } }), '1 appointment matches.');
  assert.equal(result({ shown: 3, counts: { ...counts, upcoming: 3 } }), '3 appointments match.');
  assert.equal(result({ tab: 'calendar', shown: 2 }), '2 appointments match on these dates.');
  assert.equal(result({ counts: { ...counts, upcoming: 2 } }), 'No matches with this status. 2 under All.');
  assert.equal(result({ counts: { ...counts, followUp: 1, history: 2 } }), 'No matches here. 1 in Follow up, 2 in History.');
  assert.equal(result({ counts: { ...counts, older: 1 } }), 'No matches here. 1 on the Calendar.');
  assert.equal(result({ tab: 'calendar', counts: { ...counts, history: 2 } }), 'No matches on these dates. 2 in History.');
  assert.equal(result({ tab: 'calendar', counts: { ...counts, older: 2 } }), 'No matches on these dates.');
  assert.equal(result({ tab: null, counts: { ...counts, upcoming: 1, history: 2 } }), '1 in Upcoming, 2 in History.', 'full screen');
  assert.equal(result(), 'No appointments match.');
  assert.match(result({ canSearchTeam: true }), /^No appointments match\. .*All staff/);
  assert.equal(result({ canSearchTeam: true, incomplete: true }), "No matches so far. Some appointments couldn't load.");
});

test('a card shows the searched car first, and how many more there are', () => {
  const many = ['a', 'b', 'c', 'd', 'e'].map((key) => car({ key, vehicleId: key, stockNumber: `S-${key}` }));
  const shown = cardCars([...many, F150], typed('f150'));
  assert.deepEqual([shown.shown.map((item) => item.key), shown.more], [['v2', 'a', 'b'], 3]);
  assert.deepEqual(cardCars(many.slice(0, 2), NO_CAR_SEARCH).shown.map((item) => item.key), ['a', 'b']);
  assert.deepEqual(cardCars(undefined, typed('x')), { shown: [], more: 0 });
  assert.equal(carLine(car()), '2022 Honda Civic EX · Stock #M21704 · VIN ending 123456');
  assert.equal(carLine(car({ stockNumber: '', vin: '' })), '2022 Honda Civic EX');
});

test('the calendar knows which matches are on its dates, and the closest one that is not', () => {
  const now = Date.parse('2026-12-15T12:00:00Z');
  const apt = (startTime) => ({ startTime });
  assert.equal(nearestAppointment([apt('2026-12-30T17:00:00Z'), apt('2026-12-20T17:00:00Z'), apt('2026-12-01T17:00:00Z')], now).startTime, '2026-12-20T17:00:00Z');
  assert.equal(nearestAppointment([apt('2026-10-01T17:00:00Z'), apt('2026-12-01T17:00:00Z')], now).startTime, '2026-12-01T17:00:00Z');
  assert.equal(nearestAppointment([apt('not a date')], now), null);
  const day = (y, m, d) => new Date(y, m - 1, d);
  assert.equal(isOnCalendar(day(2026, 12, 31), 'month', day(2026, 12, 1)), true);
  assert.equal(isOnCalendar(day(2027, 1, 1), 'month', day(2026, 12, 1)), false);
  for (const view of ['week', 'agenda']) {
    assert.equal(isOnCalendar(day(2027, 1, 2), view, day(2026, 12, 27)), true, `${view}: Sunday to Saturday`);
    assert.equal(isOnCalendar(day(2027, 1, 3), view, day(2026, 12, 27)), false, view);
  }
  assert.equal(isOnCalendar(day(2026, 12, 15), 'day', day(2026, 12, 15)), true);
  assert.equal(isOnCalendar(day(2026, 12, 16), 'day', day(2026, 12, 15)), false);
});

test('saving sends the cars and their places only when they changed', () => {
  const saved = readAppointmentCars({ data: [{ ...car(), price: 100 }, null, { name: 'No key' }] });
  assert.equal(saved.length, 1);
  assert.deepEqual(carChanges(saved, saved), {});
  // Added from Inventory; the one already there keeps its place for this visit.
  const moved = [{ ...saved[0], location: 'Orem' }];
  const picked = pickedCars(moved, [{ id: 'v1' }, { id: 'v2', year: 2021, make: 'Ford', model: 'F-150', trim: 'N/A', vin: 'Unknown', location: 'Lehi' }]);
  assert.deepEqual(picked.map((item) => [item.key, item.location, item.name]), [['v1', 'Orem', '2022 Honda Civic EX'], ['v2', 'Lehi', '2021 Ford F-150']]);
  assert.deepEqual(carChanges(saved, picked), { vehicleIds: ['v1', 'v2'], carLocations: [{ car: 'v1', location: 'Orem' }] });
  assert.deepEqual(carChanges(saved, []), { vehicleIds: [] }, 'the last car can be removed');
  // Back to Inventory's place, or empty, clears it.
  for (const location of ['lehi', '  ']) assert.deepEqual(carChanges(moved, [{ ...saved[0], location }]), { carLocations: [] });
  // The car on the lead isn't copied to the appointment, but its place can be written.
  const onLead = [{ ...saved[0], source: 'lead' }];
  assert.deepEqual(carChanges(onLead, [{ ...onLead[0], location: 'Orem' }]), { carLocations: [{ car: 'v1', location: 'Orem' }] });
});

test('a saved appointment opens on its own place, and only a new place is sent', () => {
  const stores = [{ code: 'lehi', name: 'Lehi', address: '1 Main St, Lehi, UT' }];
  assert.deepEqual(savedPlace({ storeCode: 'lehi', location: 'x' }, stores), { choice: 'store:lehi', typed: '' });
  assert.deepEqual(savedPlace({ location: 'Lehi, 1 Main St, Lehi, UT' }, stores), { choice: 'store:lehi', typed: '' });
  assert.deepEqual(savedPlace({ location: '5 Elm St' }, stores), { choice: 'other', typed: '5 Elm St' });
  assert.deepEqual(savedPlace({ meetingRoomCode: 'r1', location: 'x' }, stores), { choice: 'meet', typed: '' });
  assert.deepEqual(savedPlace({}, stores), { choice: 'none', typed: '' });

  const other = (typedAddress) => ({ choice: 'other', typed: typedAddress });
  assert.equal(placeChanged(other('5 Elm St'), other(' 5 Elm St ')), false);
  assert.deepEqual(editPlacePayload(other('5 Elm St'), other('5 Elm St')), {});
  assert.deepEqual(editPlacePayload(other('5 Elm St'), other('9 Oak St')), { location: '9 Oak St', locationTyped: true });
  assert.deepEqual(editPlacePayload(other('5 Elm St'), { choice: 'store:lehi', typed: '' }), { storeCode: 'lehi' });
  assert.deepEqual(editPlacePayload(other('5 Elm St'), { choice: 'none', typed: '' }), { location: '' });
  assert.deepEqual(editPlacePayload({ choice: 'none', typed: '' }, { choice: 'meet', typed: '' }), {});

  assert.match(newAddressNote({ phone: '801', email: 'a@b.c' }), /by text and email/);
  assert.match(newAddressNote({ phone: '801' }), /by text, unless/);
  assert.match(newAddressNote({ email: 'a@b.c' }), /by email\./);
  assert.equal(newAddressNote({}), null);
  assert.equal(backOnNote({ phone: '801' }), "When you save, the customer is told by text that it's back on, unless they turned texts off.");
});

test('the search is on the four appointment tabs and in full screen, and the counts follow it', () => {
  const page = read('app/(dashboard)/crm/appointments/page.tsx');
  assert.match(page, /\["calendar", "upcoming", "follow-up", "history"\] satisfies CarSearchTab\[\]/);
  assert.equal((page.match(/\{(searchTab && )?carSearchBar\}/g) || []).length, 2);
  assert.equal((page.match(/matchesCarSearch\(apt\.cars, listSearch\)/g) || []).length, 5, 'upcoming, history, follow up, calendar and the closest date');
  assert.match(page, /upcomingCount=\{liveOpenCount\(overviewCounts, upcomingAppointments\.length\)\}/);
  // The cards at the top still count everything.
  assert.match(page, /label="Upcoming"\n\s*value=\{stats\.upcoming\}/);
  assert.equal((page.match(/<NoCarMatches \/>/g) || []).length, 3);
  assert.equal((page.match(/\{renderCarDateLink\(\)\}/g) || []).length, 2);

  for (const file of ['AppointmentCarSearch', 'AppointmentCarsSection', 'AppointmentPlaceField']) {
    assert.doesNotMatch(read(`components/appointments/${file}.tsx`), /\btruncate\b|overflow-x-(auto|scroll)/, file);
  }
  const details = read('components/AppointmentDetailsModal.tsx');
  assert.match(details, /\.\.\.placeFields,\n\s*\.\.\.carFields,/);
  assert.match(details, /const placeFields = editPlacePayload\(placeBefore, place\)/);
});

test('the calendar and cards name the customer, and only what is known', () => {
  const visit = (customerBooking) => ({ title: 'Test drive', customerBooking });
  assert.equal(appointmentCustomer(visit({ firstName: ' Alex ', lastName: 'Lee', phone: '(801) 555-0100' })), 'Alex Lee');
  assert.equal(appointmentCustomer(visit({ firstName: 'Alex', lastName: '' })), 'Alex');
  assert.equal(appointmentCustomer(visit({ firstName: '', phone: '(801) 555-0100', email: 'a@b.c' })), '(801) 555-0100');
  assert.equal(appointmentCustomer(visit({ email: 'a@b.c' })), 'a@b.c');
  for (const none of [visit(undefined), visit(null), visit({}), {}, null, undefined]) assert.equal(appointmentCustomer(none), '');

  const alex = visit({ firstName: 'Alex', lastName: 'Lee' });
  assert.equal(customerHeadline(alex, { name: '2023 Toyota Highlander XLE', stockNumber: 'L22877' }), 'Alex Lee – 2023 Toyota Highlander XLE – Stock #L22877');
  assert.equal(customerHeadline(alex, { name: '2023 Toyota Highlander XLE', stockNumber: '' }), 'Alex Lee – 2023 Toyota Highlander XLE');
  assert.equal(customerHeadline(alex), 'Alex Lee');
  // A team meeting keeps its own title on top.
  assert.equal(customerHeadline(visit(undefined), { name: '2023 Toyota Highlander XLE', stockNumber: 'L22877' }), '');

  const calendar = read('components/AppointmentCalendar.tsx');
  assert.equal((calendar.match(/data-testid="calendar-customer"/g) || []).length, 4, 'day box, pop-up list, week and day, agenda');
  assert.match(calendar, /\{!customer && apt\.location && \(/);
  assert.match(read('app/(dashboard)/crm/appointments/page.tsx'), /\{headline \|\| appointment\.title\}/);
});

test('a past visit is saved with how it went, and only a finished one goes quiet', () => {
  const coming = { passed: false, today: true };
  const earlierToday = { passed: true, today: true };
  const lastWeek = { passed: true, today: false };
  assert.deepEqual([isVisitOver(coming, 'completed'), isVisitOver(earlierToday, ''), isVisitOver(earlierToday, 'no-show'), isVisitOver(lastWeek, '')], [false, false, true, true]);

  const fields = (time, over = {}) => bookingFields({ time, result: '', notes: '', messagesOn: true, textBooked: true, ...over });
  assert.deepEqual(fields(coming), { textCustomer: true, notifyCustomer: true });
  assert.deepEqual(fields(coming, { textBooked: false }), { textCustomer: false, notifyCustomer: true });
  assert.deepEqual(fields(coming, { messagesOn: false }), { textCustomer: false, notifyCustomer: false, customerMessagesOff: true });
  // A result picked before the time was moved forward isn't sent.
  assert.deepEqual(fields(coming, { result: 'completed', notes: 'x' }), { textCustomer: true, notifyCustomer: true });
  assert.deepEqual(fields(earlierToday), { textCustomer: false, notifyCustomer: true });
  assert.deepEqual(fields(earlierToday, { messagesOn: false }), { textCustomer: false, notifyCustomer: false, customerMessagesOff: true });
  assert.deepEqual(fields(lastWeek), { textCustomer: false, notifyCustomer: true });
  assert.deepEqual(fields(lastWeek, { result: 'no-show', notes: ' Never came ' }), { textCustomer: false, notifyCustomer: true, visitResult: 'no-show', outcomeNotes: 'Never came' });

  const create = read('components/CreateAppointmentModal.tsx');
  const details = read('components/AppointmentDetailsModal.tsx');
  assert.doesNotMatch(create, /Cannot schedule in the past/);
  assert.match(create, /if \(!value\) return\n\s*setFormData\(\{\n\s*\.\.\.formData,\n\s*type: value,/, 'ticking the customer box keeps its meeting type');
  assert.equal((create.match(/disablePastDates=\{false\}/g) || []).length, 2, 'start and end');
  assert.equal((details.match(/disablePastDates=\{false\}/g) || []).length, 2);
  // It opens on today in Utah, so nobody saves a past visit by accident.
  assert.match(create, /const date = preselectedDate \|\| todayInUtah\(\)/);
  assert.doesNotMatch(create, /(start|end)Date: +(preselectedDate \|\| )?new Date\(\)/);
  assert.equal((create.match(/resetVisitChoices\(\)/g) || []).length, 2, 'after saving and after closing');
});

test('an edit sends the messages switch only when it changed, and can be kept quiet', () => {
  const fields = (over) => editMessageFields({ wasOff: false, messagesOn: true, mayBeTold: true, tellCustomer: true, ...over });
  assert.deepEqual(fields({}), {});
  assert.deepEqual(fields({ tellCustomer: false }), { notifyCustomer: false });
  assert.deepEqual(fields({ messagesOn: false, mayBeTold: false }), { customerMessagesOff: true });
  assert.deepEqual(fields({ wasOff: true }), { customerMessagesOff: false });
  assert.deepEqual(fields({ wasOff: true, messagesOn: false, mayBeTold: false, tellCustomer: false }), {});

  const details = read('components/AppointmentDetailsModal.tsx');
  assert.match(details, /isCustomerAppointment \? editMessageFields\(/);
  assert.match(details, /const customerNote = !reopening && mayBeTold && tellCustomer && hasNewAddress/);
  assert.match(details, /setTextOnCancel\(canTextOnCancel && !quietCustomer\)/);
});

test('taking a vehicle off asks first, in the Schedule form and in the appointment', () => {
  const layer = (source, pattern) => Number(source.match(pattern)[1]);
  const dialog = read('components/appointments/RemoveVehicleDialog.tsx');
  assert.ok(layer(dialog, /overlayClassName="z-(\d+)"/) > layer(read('components/VehiclePickerModal.tsx'), /className="vpm-container [^"]*\bz-(\d+)/), 'above the vehicle window');
  for (const file of ['components/CreateAppointmentModal.tsx', 'components/appointments/AppointmentCarsSection.tsx']) {
    const source = read(file);
    assert.match(source, /<RemoveVehicleDialog request=/, file);
    assert.match(source, /onConfirmSelection=\{(handlePickedVehicles|choose)\}/, file);
  }
  for (const file of ['RemoveVehicleDialog', 'VisitResultField', 'CustomerMessagesField']) {
    assert.doesNotMatch(read(`components/appointments/${file}.tsx`), /\btruncate\b|overflow-x-(auto|scroll)/, file);
  }
});

// ─── Safer edits, 2026-12-22 ────────────────────────────────────────────────

const savedDetails = {
  title: 'Test drive', description: 'From the website', startTime: '2026-12-22T17:00:20.000Z', endTime: '2026-12-22T18:00:20.000Z', type: 'test-drive',
  customTypeDetails: '', meetingLink: '', notes: 'Bring keys', status: 'scheduled', outcomeNotes: '',
};

test('saving an appointment sends only what this person changed, cleared words included', () => {
  const changed = (over) => changedDetails(savedDetails, { ...savedDetails, startTime: '2026-12-22T17:00:00.000Z', endTime: '2026-12-22T18:00:00.000Z', ...over });
  assert.deepEqual(changed({}), {}, 'seconds are not a change');
  assert.deepEqual(changed({ notes: '', description: '' }), { notes: '', description: '' });
  assert.deepEqual(changed({ startTime: '2026-12-22T19:00:00.000Z', endTime: '2026-12-22T20:00:00.000Z' }), { startTime: '2026-12-22T19:00:00.000Z', endTime: '2026-12-22T20:00:00.000Z' });
  assert.deepEqual(changed({ endTime: '2026-12-22T18:30:00.000Z' }), { startTime: '2026-12-22T17:00:00.000Z', endTime: '2026-12-22T18:30:00.000Z' }, 'both ends travel together');
  assert.deepEqual(changed({ type: 'other', customTypeDetails: 'Pick up title' }), { type: 'other', customTypeDetails: 'Pick up title' });
  assert.deepEqual(changed({ customTypeDetails: 'left over' }), {}, 'only the Other type has its own words');

  const details = read('components/AppointmentDetailsModal.tsx');
  assert.match(details, /if \(Object\.keys\(update\)\.every\(unchanged\)\) \{\r?\n\s*setIsEditing\(false\); return/, 'nothing changed: nothing is sent, so the customer gets no update');
  // Messages that stay as they are, like an earlier day's visit closed quietly again, aren't a change (2026-12-28).
  assert.match(details, /field === "notifyCustomer"\r?\n\s*\|\| \(field === "customerMessagesOff" && \(update as Record<string, unknown>\)\[field\] === Boolean\(appointment\.customerMessagesOff\)\)/);
  // The quiet close of an earlier day's visit goes with the changed details.
  assert.match(details, /\.\.\.silentCloseFields\(editData\.status, appointment\.startTime\),\r?\n\s*\}\r?\n\s*\/\/ Nothing to save/);
  assert.match(details, /seenParticipants: saved\.participants/);
  assert.match(details, /seenGuests: saved\.guestEmails/);
});

test('when someone else changed the same detail first, it says who and what, and saves nothing until one is picked', () => {
  assert.equal(lastSeenChange(undefined), undefined, 'no history, no check');
  assert.equal(lastSeenChange([]), '');
  assert.equal(lastSeenChange([{ _id: 'a' }, { _id: 'b' }]), 'b');

  const row = (over) => ({ code: 'APPOINTMENT_CHANGED', field: 'startTime', label: 'Start', by: 'Maria', now: 'Tue, Dec 22, 3:00 PM MST', same: true, historyId: 'h3', ...over });
  const answer = (errors) => ({ response: { status: 409, data: { message: 'x', errors } } });
  assert.deepEqual(readEditClashes(new Error('offline')), []);
  assert.deepEqual(readEditClashes(answer([{ field: 'title', message: 'Too long' }])), [], 'another kind of error');
  const [time] = readEditClashes(answer([row()]));
  assert.equal(time.historyId, 'h3');
  assert.equal(clashLine(time), 'Maria changed the start to Tue, Dec 22, 3:00 PM MST.');
  assert.equal(clashLine(readEditClashes(answer([row({ field: 'notes', now: 'none' })]))[0]), 'Maria cleared the notes.');
  assert.equal(clashLine(readEditClashes(answer([row({ field: 'status', now: 'Cancelled', same: false })]))[0]), 'Maria cancelled this appointment.');

  const notice = read('components/appointments/EditClashNotice.tsx');
  assert.match(notice, /role="alert"/);
  assert.match(notice, /\{canSaveMine && \(/, 'a cancelled appointment is shown first');
  assert.equal((notice.match(/className="h-11 sm:h-9"/g) || []).length, 2, 'easy to tap on phones');
  assert.doesNotMatch(notice, /\btruncate\b|overflow-x-(auto|scroll)/);
});

test('keeping their change keeps my other changes in the form', () => {
  const before = { title: 'Test drive', notes: '', startDate: 1, startTime: 'a', endDate: 1, endTime: 'b', participants: ['me', 'sam'], guestEmails: [] };
  const clashes = [{ field: 'startTime', by: 'Maria', now: 'Tue', same: true, historyId: 'h3' }];
  const mine = { ...before, notes: 'Bring keys', startDate: 2, endDate: 2, participants: ['me', 'sam', 'alex'] };
  const latest = { ...before, title: 'Renamed by Maria', startDate: 5, endDate: 5, participants: ['me', 'maria'] };
  assert.deepEqual(keptEdits({ before, mine, latest, clashes }), {
    form: { ...latest, notes: 'Bring keys', participants: ['me', 'alex', 'maria'] }, changed: true,
  });
  assert.equal(keptEdits({ before, mine: { ...before, startDate: 2 }, latest, clashes }).changed, false, 'nothing of mine is left to save');
  assert.deepEqual(mergedList(['a', 'c'], ['a', 'b', 'd'], ['a', 'b']), ['a', 'd', 'c'], 'removed stays removed, added stays added');
});

test('picking Cancelled asks what the Cancel button asks', () => {
  const details = read('components/AppointmentDetailsModal.tsx');
  assert.match(details, /if \(cancelsByStatus && options\.textCustomer === undefined\) \{\n\s*askAboutCancel\(\); return/);
  assert.match(details, /if \(cancelsByStatus\) \{ await handleSave\(\{ textCustomer \}\); return \}/);
  assert.match(details, /if \(options\.textCustomer !== undefined\) setCancelAsk\(false\)/, 'the question stays open until it is answered');
  assert.match(details, /\(mayCancel \|\| appointment\.status === "cancelled"\) && <SelectItem value="cancelled">/);
  assert.match(details, /const mayBeTold = [^\n]*editData\.status !== "cancelled"/);
});

test('putting a cancelled appointment back on says the customer is told, only when they are', () => {
  const details = read('components/AppointmentDetailsModal.tsx');
  assert.match(details, /const reopening = isEditing && appointment\.status === "cancelled" && \["scheduled", "confirmed"\]/);
  assert.match(details, /const reopenNote = reopening && mayBeTold && tellCustomer \?/);
});

test('an empty title and a deleted appointment are explained in plain words', () => {
  assert.match(read('components/AppointmentDetailsModal.tsx'), /if \(!editData\.title\.trim\(\)\) \{ setError\("Add a title\."\); return \}/);
  assert.match(deletedText({ response: { status: 404 } }), /^Someone deleted this appointment/);
  for (const other of [null, new Error('Network Error'), { response: { status: 409 } }]) assert.equal(deletedText(other), null);
});

test('the date picker takes the first click, closes, and opens on the picked month', () => {
  const calendar = read('components/ui/calendar.tsx');
  // Pieces written inside Calendar were new on every redraw: the month was rebuilt and clicks were lost.
  for (const piece of ['Root', 'Chevron', 'WeekNumber']) assert.match(calendar, new RegExp(`\\n        ${piece}: Calendar${piece},`), piece);
  assert.doesNotMatch(calendar, /components=\{\{[^}]*=>/);
  const picker = read('components/ui/date-picker.tsx');
  assert.match(picker, /defaultMonth=\{value\}/);
  assert.match(picker, /setOpen\(false\);\n[^\n]*\n\s*if \(date\) onChange\(date\);/);
});

test('the vehicle list is loaded while the form is open', () => {
  assert.match(read('components/CreateAppointmentModal.tsx'), /usePrepareVehiclePicker\(open\)/);
  assert.match(read('components/appointments/AppointmentCarsSection.tsx'), /usePrepareVehiclePicker\(editing\)/);
  assert.match(read('components/VehiclePickerModal.tsx'), /loading="lazy"/);
  assert.match(read('hooks/useVehiclePickerCars.ts'), /queryKey: \["vehicle-picker", orgId, filters\]/, 'kept per dealership');
});

// ─── Show filter, 2026-12-28 ────────────────────────────────────────────────
// Each person picks which kinds the calendar, Upcoming and History show, so a
// salesperson's calendar isn't cluttered. It only changes what the page shows.

test('the four kinds are the calendar key\'s, in its order', () => {
  assert.deepEqual([...ENTRY_KINDS], ['appointment', 'event', 'task', 'reminder']);
  assert.deepEqual(ENTRY_KINDS.map(kindName), ['Appointments', 'Events', 'Tasks', 'Reminders']);
});

test('everything shows at first, and a device remembers only what it can read', () => {
  for (const saved of [null, undefined, '', 'nonsense', '{}', '"event"', '[1,2]', '["Event"]', '["meeting"]']) {
    assert.deepEqual(readHiddenKinds(saved), [], String(saved));
  }
  assert.deepEqual(readHiddenKinds('["task","event","task","meeting"]'), ['event', 'task'], 'in order, once each, unknown left out');
  assert.deepEqual(readHiddenKinds(JSON.stringify(ENTRY_KINDS)), [], 'all hidden means none');
});

test('a browser that refuses its storage still shows the page', () => {
  const refusing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } };
  assert.deepEqual(loadHiddenKinds(refusing), []);
  assert.doesNotThrow(() => saveHiddenKinds(refusing, ['event']));
  assert.deepEqual(loadHiddenKinds(null), []);
  const saved = new Map();
  const storage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  saveHiddenKinds(storage, ['task', 'event']);
  assert.equal(saved.get(HIDDEN_KINDS_STORAGE_KEY), '["event","task"]');
  assert.deepEqual(loadHiddenKinds(storage), ['event', 'task']);
});

test('each kind turns on and off, and the last one shown stays on', () => {
  assert.deepEqual(toggleKind([], 'event'), ['event']);
  assert.deepEqual(toggleKind(['event'], 'task'), ['event', 'task']);
  assert.deepEqual(toggleKind(['event', 'task'], 'event'), ['task']);
  assert.deepEqual(toggleKind(['event', 'task', 'reminder'], 'appointment'), ['event', 'task', 'reminder'], 'stays on');
  assert.deepEqual(toggleKind(['event', 'task', 'reminder'], 'task'), ['event', 'reminder']);
});

test('an entry with no kind is an appointment, and a kind the page does not know always shows', () => {
  for (const entry of [{ entryType: 'appointment' }, {}, { entryType: '' }, { entryType: null }, null]) {
    assert.equal(isKindShown(entry, ['appointment']), false, JSON.stringify(entry));
    assert.equal(isKindShown(entry, ['event']), true, JSON.stringify(entry));
  }
  assert.equal(isKindShown({ entryType: 'event' }, ['event', 'task']), false);
  assert.equal(isKindShown({ entryType: 'reminder' }, ['event', 'task']), true);
  assert.equal(isKindShown({ entryType: 'meeting' }, ['event', 'task', 'reminder']), true);
  assert.equal(isKindShown({ entryType: 'event' }, []), true);
});

test('the note says what is hidden and where, in plain words', () => {
  assert.equal(hiddenKindsNote([]), null);
  assert.equal(hiddenKindsNote(['task']), 'Hiding tasks on the calendar, Upcoming and History.');
  assert.equal(hiddenKindsNote(['task', 'event']), 'Hiding events and tasks on the calendar, Upcoming and History.');
  assert.equal(hiddenKindsNote(['reminder', 'event', 'task']), 'Hiding events, tasks and reminders on the calendar, Upcoming and History.');
});

test('the calendar, Upcoming and History follow it; Follow up, the counts and what is loaded do not', () => {
  const page = read('app/(dashboard)/crm/appointments/page.tsx');
  assert.equal((page.match(/matchesCarSearch\(apt\.cars, listSearch\) &&\s+isKindShown\(apt, hiddenKinds\)/g) || []).length, 4, 'upcoming, history, calendar and the closest date');
  assert.match(page, /followUpAppointments\(allAppointments, followUpNow\)\.filter\(\(apt\) => matchesCarSearch\(apt\.cars, listSearch\)\)/);
  for (const deps of [/\[globalAppointments, listSearch, hiddenKinds\]/, /\[allAppointments, customerBookingHistoryAppointments, listSearch, hiddenKinds\]/,
    /\[calendarAppointments, calendarViewMode, currentMonth, listSearch, hiddenKinds\]/, /\[isSearching, allAppointments, listSearch, hiddenKinds,/]) {
    assert.match(page, deps);
  }
  // What is loaded, and the counts, stay as they were.
  assert.doesNotMatch(page, /hiddenKinds[^\n]*queryKey|queryKey[^\n]*hiddenKinds/);
  assert.doesNotMatch(page, /globalAppointments = React\.useMemo\([^\n]*\n[^\n]*isKindShown/);
  assert.doesNotMatch(page, /allAppointments = React\.useMemo\([^\n]*\n[^\n]*isKindShown/);
  assert.match(page, /upcomingCount=\{liveOpenCount\(overviewCounts, upcomingAppointments\.length\)\}/);
  // Everything at first, remembered on this device, and Show more starts again.
  assert.match(page, /typeof window === "undefined" \? \[\] : loadHiddenKinds\(window\.localStorage\)/);
  assert.match(page, /setHiddenKinds\(hidden\);\n\s*setUpcomingShown\(UPCOMING_PAGE\);\n\s*saveHiddenKinds\(window\.localStorage, hidden\);/);
  // On the tabs it changes, and in full screen.
  assert.match(page, /const kindsTab = searchTab === "calendar" \|\| searchTab === "upcoming" \|\| searchTab === "history";/);
  assert.match(page, /\{kindsTab && kindFilter\}\n\s*\{searchTab && carSearchBar\}/);
  assert.match(page, /\{kindFilter\}\n\s*\{carSearchBar\}/);
});

test('the buttons say whether each kind shows, fit a phone, and never scroll sideways', () => {
  const filter = read('components/appointments/AppointmentKindFilter.tsx');
  assert.match(filter, /role="group" aria-labelledby=\{labelId\}/);
  assert.match(filter, /aria-pressed=\{shown\}/);
  assert.match(filter, /aria-disabled=\{staysOn \|\| undefined\}/);
  assert.match(filter, /if \(!staysOn\) onChange\(toggleKind\(hidden, kind\)\)/);
  assert.match(filter, /aria-live="polite"/);
  assert.match(filter, /onClick=\{\(\) => onChange\(\[\]\)\}/);
  assert.match(filter, /min-h-11[^"]*sm:min-h-9/);
  assert.match(filter, /flex min-w-0 flex-wrap gap-2/);
  assert.match(filter, /ENTRY_TYPE_CONFIG\[kind\]\.badge/);
  assert.doesNotMatch(filter, /\btruncate\b|overflow-x-(auto|scroll)|whitespace-nowrap|style=\{/);
});

// ─── Readable descriptions on the cards, 2026-12-28 ─────────────────────────
// The helper reuses the shared code decoder, so it loads through the tests' own .ts resolver.
let descriptionTools;
const loadDescriptionTools = () => (descriptionTools ??= import('node:module').then(({ register }) => {
  register('./ts-ext-loader.mjs', import.meta.url);
  return import('../src/lib/appointment-description.ts');
}));

const GOOGLE_DESCRIPTION = '<b>📢 MEETING SCHEDULE UPDATE — EFFECTIVE TODAY</b><br><br>Starting <b>today</b>, the '
  + '<b>CRM Testing &amp; Calibration Sync</b> is at <b>11:00 AM</b>.<br><br><b>Boss E joins<b>, while </b>Boss J may join.'
  + '<br><br>Everyone is expected to:<ul><li>• ⏰ <b>Join on time</b><br></li><li>💬 Participate</li></ul><br>Thank you, team! 👍';

test("Google's formatting on a card becomes plain words", async () => {
  const { readableDescription } = await loadDescriptionTools();
  assert.equal(readableDescription(GOOGLE_DESCRIPTION),
    '📢 MEETING SCHEDULE UPDATE — EFFECTIVE TODAY\n\nStarting today, the CRM Testing & Calibration Sync is at 11:00 AM.'
    + '\n\nBoss E joins, while Boss J may join.\n\nEveryone is expected to:\n• ⏰ Join on time\n• 💬 Participate\n\nThank you, team! 👍');
  assert.equal(readableDescription('<html-blob>Hi&nbsp;there<!-- note --></html-blob>'), 'Hi there');
  assert.equal(readableDescription('<p>One</p><p>Two</p>'), 'One\nTwo');
  assert.equal(readableDescription('<a href="https://example.com/x">Open the file</a>'), 'Open the file');
  assert.equal(readableDescription('<b></b><br>'), '');
});

test('descriptions without formatting stay exactly as they are', async () => {
  const { hasFormatting, readableDescription } = await loadDescriptionTools();
  for (const typed of ['Test drive for John & Mary', 'Call back in <3 days', 'Price < 5000 and > 3000', 'Line one\nLine two',
    'a  b   spaced', '', '  leading and trailing  ', 'Customer wants a test drive.\n\n--- Appointment Details ---\nType: appointment',
    '1 < 2 > 0 & done', 'Email me at <name at dealer>']) {
    assert.equal(hasFormatting(typed), false, typed);
    assert.equal(readableDescription(typed), typed);
  }
});

test('codes are read once, and only formatted text loses its tags', async () => {
  const { readableDescription } = await loadDescriptionTools();
  // Text that was escaped on purpose still shows its own < and >.
  assert.equal(readableDescription('&amp;lt;b&amp;gt; shown'), '&lt;b&gt; shown');
  assert.equal(readableDescription('Tom &amp; Jerry &#128077;'), 'Tom & Jerry 👍');
  assert.equal(readableDescription('<b>Bold</b> and <o:p>office</o:p>'), 'Bold and office');
  assert.equal(readableDescription('<div>Due &lt;3 days</div>'), 'Due <3 days');
});

test('a card gets a copy only when something changes', async () => {
  const { withReadableDescription } = await loadDescriptionTools();
  for (const appointment of [{ _id: 1, description: 'Plain words' }, { _id: 2 }, { _id: 3, description: null }, { _id: 4, description: '' }]) {
    assert.equal(withReadableDescription(appointment), appointment);
  }
  const fromGoogle = { _id: 5, title: 'Sync', entryType: 'event', description: '<b>Hi</b>' };
  const shown = withReadableDescription(fromGoogle);
  assert.notEqual(shown, fromGoogle);
  assert.deepEqual(shown, { ...fromGoogle, description: 'Hi' });
  assert.equal(fromGoogle.description, '<b>Hi</b>');
});

test('the Agenda list and the details window show the words too, while the Edit box keeps the saved text', async () => {
  const { readableDescription } = await loadDescriptionTools();
  assert.equal(readableDescription(undefined), '');
  assert.equal(readableDescription(null), '');
  const calendar = read('components/SuprahCalendar.tsx');
  const details = read('components/AppointmentDetailsModal.tsx');
  assert.match(calendar, /import \{ readableDescription \} from "@\/lib\/appointment-description";/);
  assert.match(calendar, /\{readableDescription\(item\.description\) && \(\n\s*<span className="mt-1 hidden truncate text-\[11px\] font-medium opacity-80 sm:block">\n\s*\{readableDescription\(item\.description\)\}/);
  assert.doesNotMatch(calendar, /\{item\.description\}/);
  assert.match(details, /import \{ readableDescription \} from "@\/lib\/appointment-description"/);
  assert.match(details, /<p className="text-sm text-muted-foreground leading-relaxed">\{readableDescription\(appointment\.description\)\}<\/p>/);
  assert.match(details, /description: {5}appointment\.description \|\| "",/);
  assert.match(details, /<Textarea value=\{editData\.description\}/);
  // The calendar's search still looks through the description as saved.
  assert.match(calendar, /const searchableText = \[\n\s*item\.title,\n\s*item\.description,/);
});

test('the cards show the words, while a click opens the appointment as saved', () => {
  const page = read('app/(dashboard)/crm/appointments/page.tsx');
  const helper = read('lib/appointment-description.ts');
  assert.equal(page.match(/<UpcomingAppointmentCard/g).length, 3);
  assert.equal(page.match(/appointment=\{withReadableDescription\(apt\)\}/g).length, 3);
  assert.doesNotMatch(page, /appointment=\{apt\}/);
  assert.match(page, /onClick=\{\(\) => onAppointmentClick\(apt\)\}/);
  assert.equal(page.match(/onClick=\{\(\) => handleAppointmentClick\(apt\)\}/g).length, 2);
  assert.doesNotMatch(page, /Click\(withReadableDescription/);
  // The card's own lines are unchanged: it still prints the description it's given.
  assert.match(page, /\{appointment\.description && \(\n\s*<p className="text-xs text-muted-foreground \[overflow-wrap:anywhere\]">\n\s*\{appointment\.description\}\n\s*<\/p>/);
  // Words only, never run as formatting.
  assert.match(helper, /import \{ decodeHtmlEntities \} from "\.\/utils"/);
  assert.doesNotMatch(helper + page, /dangerouslySetInnerHTML|innerHTML|DOMParser/);
});

// ─── Send my appointments to Google Calendar, 2026-12-28 ────────────────────
const loadGoogleSend = () => import('../src/lib/appointment-google-send.ts');

test("reads the server's answer, and anything odd counts as zero", async () => {
  const { readSendResult } = await loadGoogleSend();
  assert.deepEqual(readSendResult({ success: true, data: { sent: 3, failed: 1, left: 2, waiting: 1 } }), { sent: 3, failed: 1, left: 2, waiting: 1 });
  assert.deepEqual(readSendResult({ sent: 2 }), { sent: 2, failed: 0, left: 0, waiting: 0 });
  for (const odd of [null, undefined, 'text', { data: null }, { data: { sent: -1, failed: 'two', left: NaN, waiting: Infinity } }]) {
    assert.deepEqual(readSendResult(odd), { sent: 0, failed: 0, left: 0, waiting: 0 });
  }
  assert.deepEqual(readSendResult({ data: { sent: 2.7 } }), { sent: 2, failed: 0, left: 0, waiting: 0 });
});

test('says what happened in plain words', async () => {
  const { sendResultText, sendResultTone } = await loadGoogleSend();
  const say = (sent, failed, left, waiting) => sendResultText({ sent, failed, left, waiting });
  assert.equal(say(0, 0, 0, 0), 'Nothing to send. Your appointments from the last 3 months on are already on your Google Calendar.');
  assert.equal(say(1, 0, 0, 0), 'Sent 1 appointment to your Google Calendar.');
  assert.equal(say(25, 0, 4, 0), 'Sent 25 appointments to your Google Calendar. 4 more appointments to send: press the button again.');
  assert.equal(say(2, 1, 1, 0), "Sent 2 appointments to your Google Calendar. 1 appointment couldn't be sent this time. "
    + 'Try again in a few minutes. If it keeps happening, disconnect Google Calendar and connect it again.');
  assert.equal(say(0, 3, 5, 0), "Google Calendar didn't take your appointments this time. "
    + 'Try again in a few minutes. If it keeps happening, disconnect Google Calendar and connect it again. 2 more appointments to send: press the button again.');
  assert.equal(say(0, 1, 1, 0).startsWith("Google Calendar didn't take your appointment this time."), true);
  assert.equal(say(0, 0, 0, 1), '1 appointment was booked or changed just now: send again in 2 minutes.');
  assert.equal(say(1, 0, 0, 2), 'Sent 1 appointment to your Google Calendar. 2 appointments were booked or changed just now: send again in 2 minutes.');
  assert.equal(sendResultTone({ sent: 1, failed: 0, left: 0, waiting: 0 }), 'done');
  assert.equal(sendResultTone({ sent: 1, failed: 1, left: 1, waiting: 0 }), 'problem');
  assert.equal(sendResultTone({ sent: 0, failed: 0, left: 0, waiting: 1 }), 'info');
});

test('the button shows only when Google Calendar is connected, and sends nothing but the sign-in', () => {
  const button = read('components/appointments/AppointmentGoogleSend.tsx');
  assert.match(button, /apiClient\.get\("\/api\/crm\/calendar\/status", await getAuthHeaders\(\)\)/);
  assert.match(button, /apiClient\.post\("\/api\/crm\/calendar\/appointments\/send-to-google", \{\}, \{ \.\.\.\(await getAuthHeaders\(\)\), timeout: 60_000 \}\)/);
  assert.match(button, /const \{ data: connected = false, refetch \} = useQuery\(/);
  assert.match(button, /refetchOnWindowFocus: true/);
  // After Google's sign-in window closes on a computer; only while not connected.
  assert.match(button, /if \(connected\) return\n\s*const checkAgain = \(\) => void refetch\(\)\n\s*window\.addEventListener\("focus", checkAgain\)\n\s*return \(\) => window\.removeEventListener\("focus", checkAgain\)/);
  assert.match(button, /if \(!connected\) return null/);
  assert.match(button, /SHOW_ANSWER\.problem\(userErrorMessage\(error, "send your appointments to Google Calendar"\)\)\n\s*\/\/ Disconnected meanwhile, for example: the button goes away with the next check\.\n\s*void refetch\(\)/);
  assert.match(button, /disabled=\{send\.isPending\}/);
});

test('the button says what it is doing, fits each header, and never scrolls sideways', () => {
  const button = read('components/appointments/AppointmentGoogleSend.tsx');
  assert.match(button, /aria-busy=\{send\.isPending \|\| undefined\}/);
  // In a header (2026-12-30): only the icon below 1024 px (screen readers still get the words),
  // "Send to Google" up to 1536 px, then the full words. Measured: nothing spills or covers the title.
  assert.match(button, /<span className="sr-only lg:not-sr-only">Send<span className="hidden 2xl:inline"> my appointments<\/span> to Google<span className="hidden 2xl:inline"> Calendar<\/span><\/span>/);
  assert.match(button, /<span className="sr-only lg:not-sr-only">Sending<span className="hidden 2xl:inline"> to Google Calendar<\/span>…<\/span>/);
  // Anywhere else: the full words.
  assert.match(button, /: <span>\{send\.isPending \? "Sending to Google Calendar…" : "Send my appointments to Google Calendar"\}<\/span>/);
  assert.match(button, /compact = false,/);
  // Same size and look as the header's other buttons; square when it's only the icon.
  assert.match(button, /variant="outline"\n\s*size="sm"\n\s*className=\{cn\("gap-1\.5", compact \? "px-2\.5 lg:px-4" : "px-3 sm:px-4", className\)\}/);
  assert.doesNotMatch(button, /\btruncate\b|overflow-x-(auto|scroll)|style=\{|dangerouslySetInnerHTML/);
});

test('each answer is a pop-up message, one at a time, also if the button went away meanwhile', () => {
  const button = read('components/appointments/AppointmentGoogleSend.tsx');
  assert.match(button, /import \{ toast \} from "@\/lib\/readable-toast"/);
  assert.match(button, /const SEND_TOAST_ID = "appointments-google-send"/);
  assert.match(button, /done: text => void toast\.success\(text, \{ id: SEND_TOAST_ID \}\),\n\s*problem: text => void toast\.error\(text, \{ id: SEND_TOAST_ID \}\),\n\s*info: text => void toast\.info\(text, \{ id: SEND_TOAST_ID \}\),/);
  // On the mutation itself, not on the press, so it still runs after the button goes away.
  assert.match(button, /onSuccess: result => SHOW_ANSWER\[sendResultTone\(result\)\]\(sendResultText\(result\)\),/);
  assert.match(button, /onClick=\{\(\) => send\.mutate\(\)\}/);
  // Nothing written under the button any more.
  assert.doesNotMatch(button, /aria-live|const answer|TONE_STYLE/);
});

test('Disconnect hides the button at once, without its last answer', async () => {
  const { GOOGLE_CALENDAR_CHANGED, announceGoogleCalendarChange } = await loadGoogleSend();
  assert.equal(GOOGLE_CALENDAR_CHANGED, 'suprah:google-calendar-changed');
  const heard = [];
  globalThis.window = { dispatchEvent: (event) => heard.push(event.type) };
  try { announceGoogleCalendarChange(); } finally { delete globalThis.window; }
  assert.deepEqual(heard, [GOOGLE_CALENDAR_CHANGED]);
  assert.doesNotThrow(() => announceGoogleCalendarChange()); // no page: nothing to tell
  const connect = read('components/CrmCalendarConnect.tsx');
  assert.match(connect, /import \{ announceGoogleCalendarChange \} from "@\/lib\/appointment-google-send"/);
  assert.match(connect, /setIsConnected\(false\)\n\s*announceGoogleCalendarChange\(\)\n\s*toast\.success\("Google Calendar disconnected\."\)/);
  assert.equal(connect.match(/announceGoogleCalendarChange\(\)/g).length, 1);
  const button = read('components/appointments/AppointmentGoogleSend.tsx');
  assert.match(button, /const disconnected = \(\) => \{ toast\.dismiss\(SEND_TOAST_ID\); void refetch\(\) \}\n\s*window\.addEventListener\(GOOGLE_CALENDAR_CHANGED, disconnected\)\n\s*return \(\) => window\.removeEventListener\(GOOGLE_CALENDAR_CHANGED, disconnected\)/);
});

test('the hint says connecting sends them, and that Google changes change Suprah without messaging the customer', () => {
  const button = read('components/appointments/AppointmentGoogleSend.tsx');
  // Shown on hover or keyboard focus only (2026-12-30).
  assert.match(button, /<Tooltip>\n\s*<TooltipTrigger asChild>\n\s*<Button/);
  assert.match(button, /<TooltipContent side="bottom" sideOffset=\{6\} collisionPadding=\{8\} className="max-w-xs text-left \[overflow-wrap:anywhere\]">\n\s*Connecting sends/);
  assert.match(button, /Connecting sends the appointments you booked from the last 3 months on, all but cancelled ones; this adds any that are missing\. Nobody gets an invitation\./);
  assert.match(button, /Moving or deleting one in Google Calendar also moves or cancels it here, and the customer isn&apos;t messaged\. A Completed or No-show one stays as it is here\./);
});

test('the page puts it beside Sync Calendar, in the normal header and in full screen', () => {
  const page = read('app/(dashboard)/crm/appointments/page.tsx');
  assert.match(page, /const googleSend = \(props: \{ compact\?: boolean; className\?: string \} = \{\}\) => \(\n\s*<AppointmentGoogleSend getAuthHeaders=\{getAuthHeaders\} \{\.\.\.props\} \/>\n\s*\);/);
  assert.equal(page.match(/\{googleSend\(/g).length, 3);
  const sync = '<CrmCalendarSyncButton onSyncComplete={handleSyncComplete} compactOnMobile />';
  // Normal header: beside Sync Calendar, except on 768–1023 px screens, where the side menu leaves
  // no room beside the title; there it sits under "Show appointments for" instead.
  assert.ok(page.includes(`${sync}\n        {googleSend({ compact: true, className: "md:max-lg:hidden" })}\n        <Button\n          asChild`));
  assert.match(page, /\{staffFilter\(\)\}\n\s*\{googleSend\(\{ className: "hidden md:max-lg:inline-flex" \}\)\}\n\s*<PayPeriodSwitcher/);
  // Full screen: always beside Sync Calendar.
  assert.ok(page.includes(`${sync}\n        {googleSend({ compact: true })}\n        <Button\n          asChild`));
  // Nothing left in the full screen filter area.
  assert.match(page, /overflow-y-auto border-b border-border\/50 bg-card px-3 py-2 sm:px-5">\n\s*\{staffFilter\(\)\}\n\s*<PayPeriodSwitcher/);
});
