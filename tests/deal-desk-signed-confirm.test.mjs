
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

function loadLib(name) {
  const filename = fileURLToPath(new URL('../src/lib/' + name + '.ts', import.meta.url));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, () => ({}), cjs);
  return cjs.exports;
}
const read = (rel) => fs.readFileSync(fileURLToPath(new URL('../src/' + rel, import.meta.url)), 'utf8');

const {
  confirmingFm,
  signedConfirmLabel,
  signedConfirmBody,
  signedConfirmationText,
  signedEventConfirmationText,
} = loadLib('deal-desk/signedConfirm');

const erik = { id: 'fm-erik', name: 'Erik Schofield' };
const steena = { id: 'fm-steena', name: 'Steena Berry' };

test('checkbox label is prefilled with the assigned FM', () => {
  assert.equal(signedConfirmLabel(confirmingFm({ assignedFm: erik, me: erik })), 'I, Erik Schofield, confirm this deal is signed');
  assert.equal(signedConfirmLabel(null), 'I confirm this deal is signed');
});

test('no FM assigned: the label falls back to the person clicking', () => {
  assert.equal(signedConfirmLabel(confirmingFm({ assignedFm: null, me: steena })), 'I, Steena Berry, confirm this deal is signed');
});

test('request body sends only the confirmation', () => {
  assert.deepEqual(signedConfirmBody({ confirmed: true }), { fmConfirmed: true });
  assert.deepEqual(signedConfirmBody({ confirmed: true, backendProfit: '1450' }), { fmConfirmed: true, backendProfit: 1450 });
  assert.deepEqual(signedConfirmBody({ confirmed: false }), { fmConfirmed: false });
});

test('header and timeline text', () => {
  assert.equal(signedConfirmationText({ confirmedBy: erik, confirmedAt: '2026-12-29T20:00:00Z' }), 'Confirmed by Erik Schofield');
  assert.equal(signedConfirmationText({ confirmedBy: steena, confirmedAt: 'x', financeManager: erik, onBehalf: true }), 'Confirmed by Steena Berry for Erik Schofield');
  assert.equal(signedConfirmationText(null), null);
  assert.equal(signedEventConfirmationText({ fmConfirmed: true, confirmedByName: 'Steena Berry', confirmedFmName: 'Erik Schofield', confirmedOnBehalf: true }), 'Confirmed by Steena Berry for Erik Schofield');
  assert.equal(signedEventConfirmationText({ dcDealNumber: 919674 }), null);
});

test('Mark signed dialog, header and timeline render the confirmation', () => {
  const ws = read('components/deal-desk/DealWorkspace.tsx');
  assert.match(ws, /data-testid="signed-fm-confirm"/);
  assert.match(ws, /signedConfirmBody\(\{ confirmed: fmConfirmed, backendProfit \}/);
  assert.match(ws, /Back-end profit/);
  assert.match(ws, /backendProfitPrefill/);
  assert.match(ws, /Enter back-end profit \(products \+ reserve\)/);
  assert.match(ws, /prefill\?\.source !== 'dc'/);
  assert.match(ws, /disabled=\{!dcNumber\.trim\(\) \|\| !fmConfirmed\}/);
  assert.match(ws, /signedConfirmationText\(deal\.signedConfirmation\)/);
  assert.match(ws, /signedEventConfirmationText\(e\.meta\)/);
  // The DealersCloud Deal ID box stays.
  assert.match(ws, /label=\{DC_DEAL_ID_LABEL\}/);
});
