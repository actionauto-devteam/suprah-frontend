import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('SupraSpacePage mounts CrmPushPrompt inside HideInNativeApp so space.suprah-app.com always prompts and syncs subscriptions', () => {
  const pageSrc = fs.readFileSync(new URL('../src/app/(chat)/supraspace/page.tsx', import.meta.url), 'utf8');
  assert.match(pageSrc, /import\s+\{\s*CrmPushPrompt\s*\}\s+from\s+['"]@\/components\/crm\/CrmPushPrompt['"]/);
  assert.match(pageSrc, /import\s+\{\s*HideInNativeApp\s*\}\s+from\s+['"]@\/components\/mobile\/HideInNativeApp['"]/);
  const mounts = pageSrc.match(/<HideInNativeApp>\s*<CrmPushPrompt\s+role=\{me\?\.role\s*\|\|\s*['"]employee['"]\}\s*\/>\s*<\/HideInNativeApp>/g);
  assert.equal(mounts?.length, 2, 'prompt should mount on the loading splash and the loaded page');
});

test('service worker showNotification fallback preserves tag and channel click data', () => {
  const swSrc = fs.readFileSync(new URL('../src/sw.ts', import.meta.url), 'utf8');
  const fallbackMatch = swSrc.match(/showNotification failed, falling back:[\s\S]*?\}\);/);
  assert.ok(fallbackMatch, 'fallback catch block should exist');
  assert.match(fallbackMatch[0], /tag:\s*notificationTag/);
  assert.match(fallbackMatch[0], /data:\s*options\.data/);
});
