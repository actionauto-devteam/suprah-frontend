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

const {
  dealWarnings,
  signedResponseWarnings,
  ratesUnverifiedVisible,
  cyprusFallbackVisible,
  afcuDtiFallbackNotice,
  CASH_TRADE_CONFIRM_LABEL,
  AFCU_DTI_FALLBACK_MESSAGE,
  RATES_UNVERIFIED_LABEL,
} = loadLib('deal-desk/cashWarnings');

const { missingDealItems } = loadLib('deal-desk/missing');

test('cash_trade_confirm stays a soft warning and is not a submit or F&I gap', () => {
  const deal = {
    purchaseType: 'cash',
    missingItems: [
      { code: 'cash_trade_confirm', label: 'Confirm there is no trade-in', blocksSubmit: false, blocksFi: false },
      { code: 'drivers_license', label: "Driver's license", blocksSubmit: false, blocksFi: true },
    ],
    warnings: [
      {
        code: 'cash_trade_confirm',
        label: 'Confirm there is no trade-in',
        message: 'This cash deal has a $0 or missing trade-in. Confirm there is really no trade before treating it as cash.',
        blocksSubmit: false,
        blocksFi: false,
      },
    ],
  };
  assert.deepEqual(missingDealItems(deal), [
    { label: "Driver's license", blocksSubmit: false, blocksFi: true },
  ]);
  const warnings = dealWarnings(deal);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].code, 'cash_trade_confirm');
  assert.equal(warnings[0].label, CASH_TRADE_CONFIRM_LABEL);
});

test('deal warnings include finance lender, missing DC trade fields, and negative equity', () => {
  const warnings = dealWarnings({
    warnings: [
      { code: 'cash_closed_as_finance', label: 'DealersCloud shows Finance', message: 'This deal is marked Cash in Suprah, but DealersCloud shows it as Finance with UCCU. The Signed stage is unchanged.' },
      { code: 'dc_trade_data_missing', label: 'DealersCloud trade amounts missing', message: 'DealersCloud closed-deals sync does not include trade allowance or trade payoff, so negative equity cannot be checked from that sync. Missing fields: tradeAllowance, tradePayoff.' },
      { code: 'dc_negative_equity', label: 'Negative equity on DealersCloud trade', message: 'Suprah has the trade at $0/$0, but DealersCloud has a $8,250 allowance against a $13,976.31 payoff (-$5,726.31 equity).' },
    ],
  });
  assert.equal(warnings[0].label, 'DealersCloud shows Finance · UCCU');
  assert.match(warnings[0].message, /UCCU/);
  assert.equal(warnings[1].code, 'dc_trade_data_missing');
  assert.equal(warnings[2].code, 'dc_negative_equity');
});

test('missingItems cash_trade_confirm still shows when warnings[] is absent', () => {
  const warnings = dealWarnings({
    missingItems: [{ code: 'cash_trade_confirm', label: 'Confirm there is no trade-in', blocksSubmit: false, blocksFi: false }],
  });
  assert.equal(warnings[0].label, CASH_TRADE_CONFIRM_LABEL);
});

test('Mark signed reads warning and warnings without treating them as a failed stage change', () => {
  assert.deepEqual(signedResponseWarnings({
    deal: { stage: 'signed' },
    warning: 'This deal is marked Cash in Suprah, but DealersCloud shows it as Finance with America First Credit Union. The Signed stage is unchanged.',
    warnings: [{ code: 'cash_closed_as_finance', message: 'This deal is marked Cash in Suprah, but DealersCloud shows it as Finance with America First Credit Union. The Signed stage is unchanged.' }],
  }), [
    'This deal is marked Cash in Suprah, but DealersCloud shows it as Finance with America First Credit Union. The Signed stage is unchanged.',
  ]);
  assert.deepEqual(signedResponseWarnings({ deal: { stage: 'signed' } }), []);
});

test('lender rows and the AFCU DTI fallback read the backend flags', () => {
  assert.equal(ratesUnverifiedVisible({ ratesUnverified: true }), true);
  assert.equal(ratesUnverifiedVisible({}), false);
  assert.equal(cyprusFallbackVisible({ fallbackFor: 'america-first-cu' }), true);
  assert.equal(cyprusFallbackVisible({ fallbackFor: 'uccu' }), false);
  assert.equal(afcuDtiFallbackNotice({
    analysis: { warnings: [{ code: 'afcu_dti_cyprus_fallback', message: AFCU_DTI_FALLBACK_MESSAGE }] },
  }), AFCU_DTI_FALLBACK_MESSAGE);
  assert.equal(afcuDtiFallbackNotice({ analysis: { flags: [] } }), null);
  assert.equal(RATES_UNVERIFIED_LABEL, "Unverified: hasn't matched recent funded deals");
  const { rankUnverifiedLendersForDisplay } = loadLib('deal-desk/cashWarnings');
  const ranked = rankUnverifiedLendersForDisplay([
    { name: 'Ridgeline Federal Credit Union', partnerKey: 'ridgeline-fcu', fit: 'good', rate: 4.99 },
    { name: 'America First Credit Union', partnerKey: 'america-first-cu', fit: 'good', rate: 6.5 },
    { name: 'UCCU', partnerKey: 'uccu', fit: 'good', rate: 6.1 },
  ]);
  assert.equal(ranked[0].name, 'America First Credit Union');
  assert.equal(ranked.at(-1).name, 'Ridgeline Federal Credit Union');
});

test('queue, workspace, and Deal Builder render the new warning labels', () => {
  const parts = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/parts.tsx', import.meta.url)), 'utf8');
  const queue = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/QueueView.tsx', import.meta.url)), 'utf8');
  const workspace = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/DealWorkspace.tsx', import.meta.url)), 'utf8');
  const form = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/DealForm.tsx', import.meta.url)), 'utf8');
  assert.match(parts, /DealWarningChips/);
  assert.match(parts, /No credit app yet/);
  assert.match(queue, /<DealWarningChips deal=\{deal\} \/>/);
  assert.match(workspace, /signedResponseWarnings/);
  assert.match(workspace, /RATES_UNVERIFIED_LABEL/);
  assert.match(workspace, /afcuDtiFallbackNotice/);
  assert.match(workspace, /cyprusFallbackVisible/);
  assert.match(form, /RATES_UNVERIFIED_LABEL/);
  assert.match(form, /afcuDtiFallbackNotice/);
});
