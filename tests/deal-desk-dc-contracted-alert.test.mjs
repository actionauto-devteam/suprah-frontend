import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

function loadLib(name) {
  const filename = fileURLToPath(new URL(`../src/lib/${name}.ts`, import.meta.url));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}

const { dcContractedAlertOf, isDcContracted, dcContractedBadgeLabel, dcContractedBannerText } = loadLib('deal-desk/dcContractedAlert');

const alert = {
  contracted: true,
  dcDealNumber: '919438',
  status: 'Contracted',
  date: '12/21/2026',
  contractedAt: '2026-12-21T00:00:00.000Z',
  lender: 'MACU',
  matchedBy: 'vin',
  vin: '4T1B11HK5KU123456',
  stockNumber: 'L24001',
  message: 'Contracted in DealersCloud #919438 on 12/21/2026, update this deal',
};

test('shows the DC contracted badge and banner when the backend sends an alert', () => {
  const deal = { dcContractedAlert: alert };
  assert.equal(isDcContracted(deal), true);
  assert.equal(dcContractedBadgeLabel(deal), 'DC #919438 Contracted');
  assert.equal(dcContractedBannerText(deal), 'Contracted in DealersCloud #919438 on 12/21/2026, update this deal');
});

test('says Funded when DealersCloud already shows Funded', () => {
  const deal = { dcContractedAlert: { ...alert, status: 'Funded', message: 'Funded in DealersCloud #919438 on 12/21/2026, update this deal' } };
  assert.equal(dcContractedBadgeLabel(deal), 'DC #919438 Funded');
});

test('builds the banner text when the message is missing', () => {
  const deal = { dcContractedAlert: { ...alert, message: '' } };
  assert.equal(dcContractedBannerText(deal), 'Contracted in DealersCloud #919438 on 12/21/2026, update this deal');
});

test('shows nothing when there is no alert or the flag is off', () => {
  for (const deal of [{}, { dcContractedAlert: null }, { dcContractedAlert: { contracted: false } }, null, undefined]) {
    assert.equal(dcContractedAlertOf(deal), null);
    assert.equal(isDcContracted(deal), false);
    assert.equal(dcContractedBadgeLabel(deal), null);
    assert.equal(dcContractedBannerText(deal), null);
  }
});

test('the queue, cards and deal workspace render the alert and the DC contracted filter chip', () => {
  const read = (p) => fs.readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
  const queue = read('../src/components/deal-desk/QueueView.tsx');
  assert.equal((queue.match(/<DcContractedBadge /g) || []).length, 3);
  assert.match(queue, /DC contracted\{dcContractedCount/);
  assert.match(queue, /dcContracted \? isDcContracted\(deal\) : true/);
  assert.match(read('../src/components/deal-desk/parts.tsx'), /<DcContractedBadge deal=\{deal\} \/>/);
  assert.match(read('../src/components/deal-desk/DealWorkspace.tsx'), /<DcContractedBanner deal=\{deal\} \/>/);
});
