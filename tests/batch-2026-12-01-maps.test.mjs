import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Batch of 2026-12-01 (maps, batch A): the stop pin matches the best route.
const read = (rel) =>
  fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

test('a stop without a saved pin goes where the route ends, on the driver page and in Driver Tracker', () => {
  const lib = read('lib/driver-next-stop.ts');
  assert.ok(lib.includes('export function routedStopPosition('));
  assert.ok(lib.includes('return validPosition(route?.route?.stops?.[kind]);'));

  const driver = read('app/(driver)/driver/page.tsx');
  assert.ok(driver.includes('const routedNextStop = nextStop && !nextStopPin ? routedStopPosition(nextStopRoute, nextStop.kind) : null;'));
  assert.ok(driver.includes('const nextStopPosition = nextStopKey ? routedNextStop ?? lookedUpStops[nextStopKey] : undefined;'));
  // One shared lookup (refreshing, retrying) instead of the page's own one-time lookup.
  assert.ok(driver.includes('useStopPositions(nextStopLookups, getToken, mapboxToken)'));
  assert.ok(!driver.includes('stopLookupsRef'));

  const tracker = read('app/(dashboard)/driver-tracker/page.tsx');
  assert.ok(tracker.includes('routed && !stop.pinned && stop.loadId === routedLoadId ? routedStopPosition(routed, stop.kind) : null'));
});

test('no silent switch to Mapbox when the server lookup fails; positions refresh and failed lookups retry', () => {
  const lib = read('lib/driver-next-stop.ts');
  assert.ok(lib.includes('export class PlaceLookupUnavailableError extends Error'));
  const lookup = lib.slice(lib.indexOf('export async function lookupPlacePosition('), lib.indexOf('export const MAX_STOP_LINE_MILES'));
  assert.equal(lookup.split('throw new PlaceLookupUnavailableError();').length - 1, 2);
  // Mapbox only after the server said it has no place service (or without sign-in).
  assert.ok(lookup.indexOf('if (data?.available !== false) return null;') < lookup.indexOf('api.mapbox.com'));

  const hook = read('hooks/useStopPositions.ts');
  assert.ok(hook.includes('export const STOP_POSITION_REUSE_MS = 10 * 60_000;'));
  assert.ok(hook.includes('export const STOP_POSITION_RETRY_MS = 60_000;'));
  assert.ok(hook.includes('lookup.failed = true;'));
});

test('road distance once a route exists, and traffic notices say they are on the route ahead', () => {
  const lib = read('lib/driver-next-stop.ts');
  assert.ok(lib.includes('mi by road`'));
  const driver = read('app/(driver)/driver/page.tsx');
  assert.ok(driver.includes('describeRoadDistance(nextStopRoute.distanceMeters)'));
  const panel = read('components/driver-tracker/LoadRoutePanel.tsx');
  assert.ok(panel.includes('{audience === "driver" ? "On your route ahead" : "On the route ahead"}: {incident.description}'));
});
