import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Batch of 2026-12-01 (maps, batch B): the address forms' ZIP check and the
// map spot found from the street address.
const read = (rel) =>
  fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const RULES = /overflow-x-(auto|scroll)|min-w-\[\d{3,}px\]|text-\[(8|9|10)px\]|\btruncate\b|line-clamp/;

test('the ZIP check is under every address form that fills in a capital ZIP', () => {
  const load = read('components/create-load/LocationSection.tsx');
  const route = read('components/QuoteLoadRouteCompletionDialog.tsx');
  const quote = read('components/shipping-quote-modal.tsx');
  assert.ok(load.includes('onUseZip={(zip) => onChange({ ...value, zip })}'));
  assert.ok(route.includes('onUseZip={(zip) => onChange({ ...value, zip })}'));
  assert.ok(quote.includes('onUseZip={(zip) => updateField("fromZip", zip)}'));
  assert.ok(quote.includes('onUseZip={(zip) => updateField("zipCode", zip)}'));
  // The capital-ZIP autofill itself stays as it was.
  assert.ok(load.includes('STATE_ZIP_MAP[nextState]'));
});

test('it fills in only a filled-in or empty ZIP, offers the right one otherwise, and never blocks saving', () => {
  const lib = read('lib/address-check.ts');
  assert.ok(lib.includes('"/api/quote-requests/address-check"'));
  assert.ok(lib.includes('if (!zip || zip === capitalZip) {'));
  assert.ok(lib.includes('kind: "mismatch"') && lib.includes('kind: "warning"'));
  // A failed check stays quiet.
  assert.ok(lib.includes('// A check that can\'t run never gets in the way of the form.'));

  const note = read('components/AddressZipCheck.tsx');
  assert.doesNotMatch(note, RULES);
  assert.ok(note.includes('role="status"'));
  assert.ok(note.includes('className="h-11 shrink-0 text-xs"'));
  assert.ok(note.includes('const PAUSE_MS = 800'));
});

test('a spot found from the street address is shown as found, never as a dispatcher pin', () => {
  const form = read('components/create-load/LoadFormLayout.tsx');
  assert.ok(form.includes('...(loc.coordinatesSource === "address" ? { coordinatesSource: "address" as const } : {}),'));
  assert.ok(form.includes('withoutFoundSpot(mapLocationFromLoad(copySource.pickupLocation))'));
  assert.ok(form.includes('pickupLocation: withoutSpotSource(pickup) as any,'));

  const section = read('components/create-load/LocationSection.tsx');
  assert.ok(section.includes('const pinned = foundSpot ? null : value.coordinates ?? null'));
  assert.ok(section.includes('Map spot found from the street address.'));
  assert.ok(section.includes('initialPosition={pinned ?? foundSpot}'));

  const driver = read('app/(driver)/driver/page.tsx');
  assert.ok(driver.includes('nextStopPin && nextStop.place?.coordinatesSource !== "address" ? " · Exact spot set by dispatch" : ""'));
});
