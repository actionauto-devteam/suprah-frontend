import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

function readSrc(rel) {
  return fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf8');
}

const pages = {
  terms: readSrc('src/app/terms/page.tsx'),
  support: readSrc('src/app/support/page.tsx'),
  deleteAccount: readSrc('src/app/delete-account/page.tsx'),
};

test('compliance pages live outside the dashboard route group', () => {
  for (const rel of [
    'src/app/terms/page.tsx',
    'src/app/support/page.tsx',
    'src/app/delete-account/page.tsx',
  ]) {
    assert.equal(fs.existsSync(fileURLToPath(new URL(`../${rel}`, import.meta.url))), true);
  }
});

test('compliance pages are statically rendered public documents', () => {
  for (const source of Object.values(pages)) {
    assert.match(source, /export const dynamic = "force-static"/);
    assert.match(source, /robots: \{ index: true, follow: true \}/);
  }
});

test('support and deletion pages publish the required contact and deletion details', () => {
  const legal = readSrc('src/components/legal/LegalPage.tsx');
  assert.match(legal, /jason@suprahai.com/);
  assert.match(pages.support, /PUBLIC_SUPPORT_EMAIL/);
  assert.match(pages.deleteAccount, /PUBLIC_SUPPORT_EMAIL/);
  assert.match(pages.deleteAccount, /Suprah\.ai LLC/);
  assert.match(pages.deleteAccount, /Suprah AI/);
  assert.match(pages.deleteAccount, /30 days/);
  assert.match(pages.terms, /Suprah\.ai LLC/);
});

test('auth and native allowlists keep the compliance routes public', () => {
  const auth = readSrc('src/providers/AuthProvider.tsx');
  const native = readSrc('src/lib/native-app.ts');
  const dashboard = readSrc('src/app/(dashboard)/layout.tsx');
  for (const route of ['/privacy-policy', '/terms', '/support', '/delete-account']) {
    assert.match(auth, new RegExp(`"${route}"`));
    assert.match(native, new RegExp(`"${route}"`));
    assert.match(dashboard, new RegExp(`"${route}"`));
  }
});
