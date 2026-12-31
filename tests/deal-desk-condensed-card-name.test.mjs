import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const queue = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/QueueView.tsx', import.meta.url)), 'utf8');

test('condensed queue cards show the customer name beside the deal # only when the name line is clipped', () => {
  // Detects when a crowded column squeezes the card so the customer-name line is cut off.
  assert.match(queue, /const \[nameClipped, setNameClipped\] = React\.useState\(false\)/);
  assert.match(queue, /setNameClipped\(n\.height > 0 && n\.bottom > c\.bottom - 1\)/);
  assert.match(queue, /const showInlineName = nameClipped && !!deal\.customerName/);
  assert.match(queue, /<article\n\s+ref=\{cardRef\}/);
  assert.match(queue, /<div ref=\{nameRef\} className=\{cn\('truncate font-semibold/);

  // The inline name sits right after the deal #, truncates, and carries the full name for hover.
  const dealNo = queue.indexOf('#{deal.dealNumber}</span>\n              {showInlineName && (');
  assert.ok(dealNo > 0, 'inline name follows the deal #');
  const inline = queue.slice(dealNo, dealNo + 600);
  assert.match(inline, /data-testid="condensed-card-customer-name"/);
  assert.match(inline, /title=\{deal\.customerName\}/);
  assert.match(inline, /truncate text-xs font-semibold/);
  assert.match(inline, /\{deal\.customerName\}/);
  assert.ok(inline.indexOf('condensed-card-customer-name') < inline.indexOf('<DealSourceBadge'), 'name comes before the badges');

  // Hover anywhere on a condensed card shows the full name (card content ignores pointer events).
  assert.match(queue, /title=\{showInlineName \? deal\.customerName : undefined\}/);
});
