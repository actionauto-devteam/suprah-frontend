import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

test('expired or broken invite links offer sign-in instead of a dead end', () => {
  const page = read('app/join/[shortCode]/page.tsx');
  assert.match(page, /unavailable/);
  assert.match(page, /router\.push\("\/sign-in"\)/);
  assert.match(page, /aria-label=\{showPassword \? "Hide password" : "Show password"\}/);
  assert.doesNotMatch(page, /Juan dela Cruz/);
});

test('My Garage tells a load failure apart from an empty garage', () => {
  const page = read('app/(customer)/customer/page.tsx');
  const vehicles = read('components/customer/garage/VehiclesTab.tsx');
  assert.match(page, /isError: vehiclesFailed/);
  assert.match(vehicles, /Couldn&apos;t load your garage/);
  assert.match(vehicles, /No vehicles yet/);
  assert.match(vehicles, /aria-label=\{`Edit \$\{vehicle\.year\}/);
  assert.doesNotMatch(vehicles, /source\.unsplash\.com/);
});

test('Home Shop Now does not pulse forever when inventory is empty', () => {
  const home = read('components/customer/garage/OverviewTab.tsx');
  assert.match(home, /spotlightLoading/);
  assert.match(home, /No cars to show right now/);
  assert.match(home, /shownInApp/);
});

test('Wishlist load failure is not shown as an empty list', () => {
  const saved = read('app/(customer)/customer/saved/page.tsx');
  assert.match(saved, /savedFailed/);
  assert.match(saved, /Couldn&apos;t load your Wishlist/);
});

test('garage mileage and service forms do not show stray copy or a prefilled shop', () => {
  const mileage = read('components/customer/UpdateMileageModal.tsx');
  const service = read('components/customer/LogServiceModal.tsx');
  assert.doesNotMatch(mileage, /<\/DialogDescription>, as/);
  assert.match(service, /useState\(""\)/);
  assert.doesNotMatch(service, /useState\("Jiffy Lube"\)/);
});

test('Home shows the device clock only when it differs from Mountain Time', () => {
  const home = read('components/customer/garage/OverviewTab.tsx');
  assert.match(home, /resolvedOptions\(\)\.timeZone/);
  assert.match(home, /showDeviceTime/);
});
