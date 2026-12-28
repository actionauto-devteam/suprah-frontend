import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const alerts = fs.readFileSync(path.join(SRC, 'components/suprah-meet/MeetAlerts.tsx'), 'utf8');
const toaster = fs.readFileSync(path.join(SRC, 'components/ui/sonner.tsx'), 'utf8');

test('meeting alerts sit bottom-left and stay off the TV board', () => {
  assert.match(alerts, /data-meet-alert/);
  assert.match(alerts, /left-4/);
  assert.match(alerts, /--sidebar-width/);
  assert.match(alerts, /--mobile-bottom-nav-offset/);
  assert.match(alerts, /onTvBoard \|\| alerts\.length === 0/);
  assert.equal(alerts.includes('from "sonner"'), false);
  assert.equal(alerts.includes("toast("), false);
});

test('the shared toast deck stays top-right and hidden on the TV board', () => {
  assert.match(toaster, /position = "top-right"/);
  assert.match(toaster, /pathname === "\/crm\/appointments\/tv"/);
});
