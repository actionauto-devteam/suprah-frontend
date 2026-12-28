import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (rel) => fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8');

test('the deal hold badge wraps its full reason on phones and keeps the desktop chip', () => {
  const source = read('components/deal-desk/AutoAdvance.tsx');
  const badge = source.slice(source.indexOf('export function AutoAdvanceHoldBadge'), source.indexOf('export function AutoAdvanceChip'));
  assert.match(badge, /whitespace-normal break-words sm:truncate/);
  assert.match(badge, /sm:overflow-hidden/);
  assert.doesNotMatch(badge, /<span className="min-w-0 truncate">\{view\.label\}<\/span>/);
});

test('the install prompt docks above the mobile nav, stays dismissed, and does not cover page content', () => {
  const prompt = read('components/pwa/InstallPrompt.tsx');
  assert.match(prompt, /usePersistentPromptDismissal\(INSTALL_PROMPT_DISMISSAL_KEY\)/);
  assert.match(prompt, /pwa-install-prompt-dismissed/);
  assert.match(prompt, /--mobile-bottom-nav-offset/);
  assert.match(prompt, /md:bottom-6/);
  assert.match(prompt, /data-install-prompt-open/);
  assert.match(prompt, /aria-label="Dismiss install prompt"/);
  assert.match(prompt, /inset-x-0/);

  const css = fs.readFileSync(fileURLToPath(new URL('../src/app/globals.css', import.meta.url)), 'utf8');
  assert.match(css, /html\[data-install-prompt-open\] \[data-app-scroll\]:not\(:has\(\[data-app-scroll\]\)\)/);
  assert.match(css, /--pwa-install-prompt-height/);
  assert.match(css, /margin-bottom: calc/);
  assert.match(css, /data-deal-workspace/);
  assert.match(read('components/deal-desk/DealWorkspace.tsx'), /data-deal-workspace/);
  assert.doesNotMatch(css, /deal-thread-mobile/);

  for (const rel of [
    'components/layout/AppMain.tsx',
    'app/(dashboard)/layout.tsx',
    'app/(driver)/layout.tsx',
    'app/(customer)/customer/layout.tsx',
    'app/(admin)/layout.tsx',
    'components/layout/DashboardShell.tsx',
    'components/layout/CustomerShell.tsx',
  ]) {
    assert.match(read(rel), /data-app-scroll/, rel);
  }
});
