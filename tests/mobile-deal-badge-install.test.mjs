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

test('the install prompt sits above the mobile nav, stays dismissed, and leaves room for page content', () => {
  const prompt = read('components/pwa/InstallPrompt.tsx');
  assert.match(prompt, /usePersistentPromptDismissal\(INSTALL_PROMPT_DISMISSAL_KEY\)/);
  assert.match(prompt, /pwa-install-prompt-dismissed/);
  assert.match(prompt, /--mobile-bottom-nav-offset/);
  assert.match(prompt, /md:bottom-6/);
  assert.match(prompt, /data-install-prompt-open/);
  assert.match(prompt, /aria-label="Dismiss install prompt"/);

  const css = fs.readFileSync(fileURLToPath(new URL('../src/app/globals.css', import.meta.url)), 'utf8');
  assert.match(css, /html\[data-install-prompt-open\] main/);
  assert.match(css, /--pwa-install-prompt-height/);
  assert.match(css, /deal-thread-mobile/);
  assert.match(read('components/deal-desk/DealWorkspace.tsx'), /deal-thread-mobile/);
});
