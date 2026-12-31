import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { matchesAgingBucket } from '../src/lib/inventory-workbench.ts';

function loadTs(specifier, parent = import.meta.url) {
  const parentUrl = parent.startsWith('file:') ? parent : new URL(`file://${parent}`).href;
  const filename = specifier.startsWith('/')
    ? specifier
    : fileURLToPath(new URL(specifier, parentUrl));
  const loaded = new Module(filename);
  loaded.require = (name) => {
    if (name.startsWith('./') || name.startsWith('../')) {
      const next = name.endsWith('.ts') ? name : `${name}.ts`;
      return loadTs(next, filename);
    }
    throw new Error(`Unexpected import ${name} from ${filename}`);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
  return loaded.exports;
}

const {
  countedValues,
  driveFacetKey,
  displayFacetLabel,
  facetKey,
  matchesInventorySheetFilters,
} = loadTs('../src/lib/inventory-filters.ts');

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
  assert.doesNotMatch(read('app/(dashboard)/inventory/page.tsx'), /hideSearch/);
});

test('make, model, and body facets merge case variants and keep acronyms', () => {
  const vehicles = [
    car({ make: 'TOYOTA', model: 'CAMRY', bodyStyle: 'SEDAN' }),
    car({ make: 'TOYOTA', model: 'Camry', bodyStyle: 'Sedan' }),
    car({ make: 'Toyota', model: 'camry', bodyStyle: 'sedan' }),
    car({ make: 'BMW', model: 'X5', bodyStyle: 'SUV' }),
    car({ make: 'bmw', model: 'x5', bodyStyle: 'suv' }),
    car({ make: 'GMC', model: 'Sierra', bodyStyle: 'Truck' }),
  ];
  const makes = countedValues(vehicles, (vehicle) => vehicle.make);
  assert.deepEqual(makes.map((item) => [item.value, item.count]), [['Toyota', 3], ['BMW', 2], ['GMC', 1]]);
  assert.equal(displayFacetLabel('RAM'), 'RAM');
  assert.equal(facetKey(' Toyota '), 'TOYOTA');
  const models = countedValues(vehicles.filter((vehicle) => facetKey(vehicle.make) === 'TOYOTA'), (vehicle) => vehicle.model);
  assert.deepEqual(models.map((item) => [item.value, item.count]), [['Camry', 3]]);
  const bodies = countedValues(vehicles, (vehicle) => vehicle.bodyStyle);
  assert.equal(bodies.find((item) => item.key === 'SEDAN')?.count, 3);
  assert.equal(bodies.find((item) => item.key === 'SUV')?.value, 'SUV');
  assert.equal(matchesInventorySheetFilters(car({ make: 'TOYOTA' }), { make: 'Toyota' }), true);
  assert.equal(matchesInventorySheetFilters(car({ bodyStyle: 'SEDAN' }), { bodyStyle: 'Sedan' }), true);
});

test('drive type synonyms collapse to short codes and still match raw feed values', () => {
  const vehicles = [
    car({ driveTrain: 'ALL WHEEL DRIVE' }),
    car({ driveTrain: 'AWD' }),
    car({ driveTrain: 'FRONT WHEEL DRIVE' }),
    car({ driveTrain: '4 WHEEL DRIVE' }),
    car({ driveTrain: 'FOUR WHEEL DRIVE' }),
    car({ driveTrain: '4X4' }),
    car({ driveTrain: 'REAR WHEEL DRIVE' }),
  ];
  const drives = countedValues(vehicles, (vehicle) => vehicle.driveTrain, driveFacetKey);
  assert.deepEqual(
    drives.map((item) => [item.value, item.count]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    [['4WD', 3], ['AWD', 2], ['FWD', 1], ['RWD', 1]],
  );
  assert.equal(matchesInventorySheetFilters(car({ driveTrain: 'ALL WHEEL DRIVE' }), { driveTrain: 'AWD' }), true);
  assert.equal(matchesInventorySheetFilters(car({ driveTrain: '4X4' }), { driveTrain: '4WD' }), true);
  assert.equal(matchesInventorySheetFilters(car({ driveTrain: 'FWD' }), { driveTrain: 'AWD' }), false);
});

test('body style filter stays hidden until two counted options exist', () => {
  const sparse = countedValues(
    [car({ bodyStyle: 'SUV' }), car({ bodyStyle: 'SUV' }), car({ bodyStyle: '' }), car({})],
    (vehicle) => vehicle.bodyStyle,
  );
  assert.equal(sparse.length < 2, true);
  const sheet = read('components/inventory/InventoryQuickFilters.tsx');
  assert.match(sheet, /bodies\.length >= 2/);
  assert.match(sheet, /options\.bodies\.length >= 2/);
});
