import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));

function load(file) {
  const { outputText } = ts.transpileModule(fs.readFileSync(`${file}.ts`, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}

const prefs = load(path.join(SRC, 'lib/crm-vehicle-sold-push'));
const page = fs.readFileSync(path.join(SRC, 'components/notifications/NotificationPreferencesPage.tsx'), 'utf8');
const toggle = fs.readFileSync(path.join(SRC, 'components/notifications/VehicleSoldPushToggle.tsx'), 'utf8');
const hook = fs.readFileSync(path.join(SRC, 'hooks/useCrmNotificationPreferences.ts'), 'utf8');

test('vehicle sold push defaults on when the API omits the field', () => {
  assert.equal(prefs.readVehicleSoldPush(undefined), true);
  assert.equal(prefs.readVehicleSoldPush(null), true);
  assert.equal(prefs.readVehicleSoldPush({}), true);
  assert.equal(prefs.readVehicleSoldPush({ vehicleSoldPush: true }), true);
  assert.equal(prefs.readVehicleSoldPush({ vehicleSoldPush: false }), false);
});

test('a 404 means the vehicle sold push setting is not available yet', () => {
  assert.equal(prefs.isVehicleSoldPushUnsupported(404), true);
  assert.equal(prefs.isVehicleSoldPushUnsupported(200), false);
  assert.equal(prefs.isVehicleSoldPushUnsupported(401), false);
  assert.equal(prefs.isVehicleSoldPushUnsupported(500), false);
});

test('CRM notification preferences show a labeled vehicle sold alerts switch', () => {
  assert.equal(prefs.VEHICLE_SOLD_PUSH_LABEL, 'Vehicle sold alerts');
  assert.match(prefs.VEHICLE_SOLD_PUSH_DESCRIPTION, /sold on another deal/);
  assert.match(toggle, /VEHICLE_SOLD_PUSH_LABEL/);
  assert.match(toggle, /VEHICLE_SOLD_PUSH_DESCRIPTION/);
  assert.match(toggle, /if \(!available\) return null/);
  assert.match(page, /VehicleSoldPushToggle/);
  assert.match(page, /crm\.setVehicleSoldPush/);
  assert.match(hook, /JSON\.stringify\(\{ vehicleSoldPush: value \}\)/);
  assert.match(hook, /toast\.error\('Failed to update preference'\)/);
  assert.match(hook, /setVehicleSoldPushAvailable\(false\)/);
});
