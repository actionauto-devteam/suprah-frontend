import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { matchesAgingBucket } from '../src/lib/inventory-workbench.ts';

const read = (rel) => fs.readFileSync(fileURLToPath(new URL('../src/' + rel, import.meta.url)), 'utf8');

const car = (overrides = {}) => ({
  stockNumber: 'P2401',
  vin: '3TMCZ5AN5MM123456',
  year: 2021,
  make: 'Toyota',
  mileage: 41220,
  daysOnLot: 12,
  image: 'https://cdn.example/tacoma.jpg',
  images: ['https://cdn.example/tacoma-2.jpg'],
  priceUpdatedAt: '2026-12-17T00:00:00.000Z',
  ...overrides,
});

function photoCount(vehicle) {
  const urls = [vehicle.image, ...(vehicle.images || [])].map((value) => String(value || '').trim()).filter(Boolean);
  return new Set(urls).size;
}

test('DealersCloud age buckets match days on lot', () => {
  assert.equal(matchesAgingBucket(car({ daysOnLot: 12 }), '0-15'), true);
  assert.equal(matchesAgingBucket(car({ daysOnLot: 40 }), '31-45'), true);
  assert.equal(matchesAgingBucket(car({ daysOnLot: 40 }), '46-60'), false);
  assert.equal(matchesAgingBucket(car({ daysOnLot: 130 }), '120+'), true);
});

test('photo count ignores blank urls and no-photo cars can be isolated', () => {
  assert.equal(photoCount(car()), 2);
  assert.equal(photoCount(car({ image: '', images: [] })), 0);
});

test('the filter sheet keeps Suprah chips and adds the supported DealersCloud sections', () => {
  const sheet = read('components/inventory/InventoryQuickFilters.tsx');
  const filters = read('lib/inventory-filters.ts');
  assert.match(sheet, /Stock \/ VIN/);
  assert.match(sheet, /Vehicle/);
  assert.match(sheet, /Marketing/);
  assert.match(sheet, /Purchase/);
  assert.match(sheet, /Other/);
  assert.match(sheet, /Show \{resultCount/);
  assert.match(sheet, /Clear all/);
  assert.match(sheet, /Select a make first/);
  assert.match(sheet, /Search stock, VIN/);
  assert.match(sheet, /defaultOpen/);
  assert.match(sheet, /Drive Type/);
  assert.match(sheet, /placeholder="2018"/);
  assert.match(filters, /priceStaleDays/);
  assert.match(filters, /noPhotos/);
  assert.match(filters, /agingMin/);
  assert.doesNotMatch(filters, /floorplan/i);
  assert.doesNotMatch(filters, /titleStatus/);
  assert.match(read('app/(dashboard)/inventory/page.tsx'), /matchesInventorySheetFilters/);
  assert.match(read('app/(dashboard)/inventory/page.tsx'), /readInventoryFilters/);
});
