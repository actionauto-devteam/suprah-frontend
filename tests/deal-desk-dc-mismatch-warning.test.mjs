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

const { dcMismatchWarningOf, dcMismatchBadgeLabel, dcMismatchBannerText, canReleaseHeldCar } = loadLib('deal-desk/dcMismatchWarning');

const warning = {
  mismatch: true,
  label: 'DealersCloud mismatch',
  message: 'DealersCloud shows Palisade L22948 financed with MACU; desk shows cash on Pacifica L23567.',
  matchedBy: 'customerName',
  dcDealNumber: '900343',
  dcStockNumber: 'L22948',
  differentCar: true,
  canReleaseHeldCar: true,
  heldCarReleased: false,
};

test('shows the amber mismatch label and the comparison sentence', () => {
  const deal = { dcMismatchWarning: warning };
  assert.equal(dcMismatchBadgeLabel(deal), 'DC mismatch');
  assert.equal(dcMismatchBannerText(deal), warning.message);
  assert.equal(canReleaseHeldCar(deal), true);
});

test('hides the warning when the payload is missing or not a mismatch', () => {
  for (const deal of [{}, { dcMismatchWarning: null }, { dcMismatchWarning: { mismatch: false } }, null]) {
    assert.equal(dcMismatchWarningOf(deal), null);
    assert.equal(dcMismatchBadgeLabel(deal), null);
    assert.equal(canReleaseHeldCar(deal), false);
  }
});

test('queue cards and the workspace render the mismatch warning', () => {
  const queue = fs.readFileSync(new URL('../src/components/deal-desk/QueueView.tsx', import.meta.url), 'utf8');
  const workspace = fs.readFileSync(new URL('../src/components/deal-desk/DealWorkspace.tsx', import.meta.url), 'utf8');
  const banner = fs.readFileSync(new URL('../src/components/deal-desk/DcMismatchWarning.tsx', import.meta.url), 'utf8');
  assert.match(queue, /DcMismatchBadge/);
  assert.match(workspace, /DcMismatchBanner/);
  assert.match(banner, /Release held car/);
  assert.match(banner, /window\.confirm/);
});
