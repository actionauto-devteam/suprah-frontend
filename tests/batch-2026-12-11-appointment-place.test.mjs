import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  MEET_ROOM,
  NO_LOCATION,
  OTHER_LOCATION,
  draftLocationChoice,
  placePayload,
  readAppointmentLocations,
  storeAddressText,
  storeChoice,
  storeCodeOf,
} from '../src/lib/appointment-place.ts';

// Schedule form Location (2026-12-11): pick a store (its Online booking
// address is sent to the customer), a Suprah Meet room (made on save, link in
// the email and texts), or type another address.
const read = (rel) =>
  fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const modal = read('components/CreateAppointmentModal.tsx');

test('the store list keeps only usable stores and says when rooms can be made', () => {
  assert.deepEqual(readAppointmentLocations({
    data: {
      stores: [
        { code: 'orem', name: 'Orem', address: ' 123 State St, Orem, UT ' },
        { code: 'lehi', name: 'Lehi' },
        { code: 'orem', name: 'Orem again', address: 'x' },
        { name: 'No code' },
        null,
        { code: 'provo', name: '', address: '' },
      ],
      meetRooms: true,
    },
  }), {
    stores: [
      { code: 'orem', name: 'Orem', address: '123 State St, Orem, UT' },
      { code: 'lehi', name: 'Lehi', address: '' },
      { code: 'provo', name: 'provo', address: '' },
    ],
    meetRooms: true,
  });
  assert.deepEqual(readAppointmentLocations(null), { stores: [], meetRooms: false });
  assert.deepEqual(readAppointmentLocations({ data: { stores: 'bad', meetRooms: 'yes' } }), { stores: [], meetRooms: false });
});

test('each choice sends only what the server needs', () => {
  assert.deepEqual(placePayload(storeChoice('orem'), 'typed text'), { storeCode: 'orem' });
  assert.deepEqual(placePayload(MEET_ROOM, 'typed text'), { generateMeetingRoom: true });
  assert.deepEqual(placePayload(OTHER_LOCATION, ' 500 Main St, Provo '), { location: '500 Main St, Provo', locationTyped: true });
  assert.deepEqual(placePayload(OTHER_LOCATION, '   '), {});
  assert.deepEqual(placePayload(NO_LOCATION, 'typed text'), {});
  assert.equal(storeCodeOf(storeChoice('lehi')), 'lehi');
  assert.equal(storeCodeOf('store:'), null);
  assert.equal(storeCodeOf(MEET_ROOM), null);
});

test('the address shown matches what the customer is sent', () => {
  assert.equal(storeAddressText({ name: 'Orem', address: '123 State St, Orem, UT' }), 'Orem, 123 State St, Orem, UT');
  assert.equal(storeAddressText({ name: 'Lehi', address: '' }), 'Lehi');
});

test('a form saved before the dropdown keeps its typed address', () => {
  assert.equal(draftLocationChoice(undefined, '500 Main St'), OTHER_LOCATION);
  assert.equal(draftLocationChoice(undefined, ''), NO_LOCATION);
  assert.equal(draftLocationChoice(MEET_ROOM, ''), MEET_ROOM);
});

test('the Schedule form offers stores, a Suprah Meet room and Other address', () => {
  assert.match(modal, /useAppointmentLocations\(open\)/);
  assert.match(read('hooks/useAppointmentLocations.ts'), /apiClient\.get\("\/api\/crm\/calendar\/appointment-locations"/);
  assert.match(modal, /<SelectItem value=\{NO_LOCATION\}>Not set<\/SelectItem>/);
  assert.match(modal, /locationStores\.map\(\(store\) => \(\s*<SelectItem key=\{store\.code\} value=\{storeChoice\(store\.code\)\}>/);
  assert.match(modal, /<SelectItem value=\{OTHER_LOCATION\}>Other address<\/SelectItem>/);
  // Rooms only for customer appointments, and only when the server can make them.
  assert.match(modal, /formData\.isCustomerBooking && \(locationsQuery\.data\?\.meetRooms \|\| formData\.locationChoice === MEET_ROOM\)/);
  assert.match(modal, /\.\.\.placePayload\(formData\.locationChoice, formData\.location\)/);
  assert.doesNotMatch(modal, /location:\s+formData\.location\s+\|\| undefined/);
});

test('a Suprah Meet room makes it a video call and replaces the typed link', () => {
  assert.match(modal, /value === MEET_ROOM \? \{ type: "video", meetingLink: "", customTypeDetails: "" \}/);
  assert.match(modal, /formData\.type === "video" && formData\.locationChoice !== MEET_ROOM && \(/);
  assert.match(modal, /meetingLink:\s+formData\.locationChoice === MEET_ROOM \? undefined :/);
  // Leaving video, or turning off the customer booking, drops the room choice.
  assert.match(modal, /formData\.locationChoice === MEET_ROOM && value !== "video" \? \{ locationChoice: NO_LOCATION \}/);
  assert.match(modal, /locationChoice:\s+prev\.locationChoice === MEET_ROOM \? NO_LOCATION : prev\.locationChoice/);
});

test('the form shows loading, failure and missing-address states', () => {
  assert.match(modal, /locationsQuery\.isLoading && \(/);
  assert.match(modal, /locationsQuery\.isError && \(/);
  assert.match(modal, /onClick=\{\(\) => locationsQuery\.refetch\(\)\}/);
  assert.match(modal, /No address is saved for \{store\.name\} yet/);
  assert.match(modal, /aria-describedby="location-hint"/);
  assert.match(modal, /The customer&apos;s email and texts will show this address\./);
});

test('every reset and saved form carries the location choice', () => {
  assert.equal(modal.match(/location: "", locationChoice: NO_LOCATION, type: "in-person"/g)?.length, 2);
  assert.match(modal, /locationChoice:\s+NO_LOCATION,\n\s+type:\s+"in-person",/);
  assert.match(modal, /locationChoice: draftLocationChoice\(draft\.formData\.locationChoice, draft\.formData\.location\)/);
});

test('long store names and addresses wrap instead of scrolling sideways', () => {
  // The chosen place wraps inside the dropdown instead of being cut off (2026-12-15).
  assert.match(modal, /<SelectTrigger id="appointment-location" data-testid="appointment-location" className=\{FIELD_SELECT_FIT\}>/);
  assert.match(modal, /const FIELD_SELECT_FIT = "w-full [^"]*whitespace-normal[^"]*line-clamp-none/);
  const notes = modal.match(/data-testid="appointment-(store-address|meet-note)"/g) || [];
  assert.equal(notes.length, 3);
  for (const line of modal.split('\n').filter((row) => /data-testid="appointment-(store-address|meet-note)"/.test(row))) {
    assert.match(line, /break-words/);
  }
});
