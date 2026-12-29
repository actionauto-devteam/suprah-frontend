import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (relativePath) => fs.readFileSync(new URL(`../src/${relativePath}`, import.meta.url), 'utf8');

test('the native subscription page does not steer people to buy or change a plan', () => {
  const page = read('app/(dashboard)/subscription/page.tsx');
  assert.match(page, /This page isn't available in the app\. Contact your dealership administrator\./);
  assert.doesNotMatch(page, /purchase|upgrade|www\.suprah-app\.com|browser|change a plan/i);
});

test('native plan-lock copy does not send people to the subscription page to change a plan', () => {
  const screen = read('components/billing/PlanLockedScreen.tsx');
  assert.match(screen, /Contact your dealership administrator\./);
  assert.match(screen, /nativeApp\s*\?\s*" Contact your dealership administrator\."/);
});
