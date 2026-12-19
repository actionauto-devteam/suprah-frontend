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

const trades = loadLib('deal-desk/trades');
const missing = loadLib('deal-desk/missing');

const off = trades.readFeatures(null);
const legacyTrade = {
  present: true,
  year: '2012',
  make: 'Ford',
  model: 'Focus',
  vin: '1FAHP3F22CL000001',
  mileage: '98000',
  allowance: '4000',
  payoff: '1500',
};

test('bootstrap without features leaves both flags off', () => {
  for (const boot of [null, undefined, {}, { features: null }, { features: {} }, { features: { multiTrade: false, purchaseContract: 'yes' } }]) {
    const features = trades.readFeatures(boot);
    assert.equal(features.multiTrade, false);
    assert.equal(features.purchaseContract, false);
    assert.deepEqual(features.purchaseTypes, ['cash', 'finance']);
    assert.deepEqual(features.purchaseContractDocuments, []);
  }
  assert.deepEqual(off.purchaseTypes, ['cash', 'finance']);
});

test('each flag turns on only its own controls', () => {
  const multi = trades.readFeatures({ features: { multiTrade: true } });
  assert.equal(multi.multiTrade, true);
  assert.equal(multi.purchaseContract, false);
  assert.deepEqual(multi.purchaseTypes, ['cash', 'finance']);

  const contract = trades.readFeatures({
    features: { purchaseContract: true, purchaseTypes: ['cash', 'finance', 'purchase_contract'], purchaseContractDocuments: ['drivers_license'] },
  });
  assert.equal(contract.multiTrade, false);
  assert.equal(contract.purchaseContract, true);
  assert.deepEqual(contract.purchaseTypes, ['cash', 'finance', 'purchase_contract']);
  assert.deepEqual(contract.purchaseContractDocuments, ['drivers_license']);
});

test('trade credit uses allowance, including zero, before ACV', () => {
  assert.equal(trades.tradeCredit({ allowance: 0, acv: 5000 }), 0);
  assert.equal(trades.tradeCredit({ allowance: '0', acv: 5000 }), 0);
  assert.equal(trades.tradeCredit({ acv: 4500 }), 4500);
  assert.equal(trades.tradeCredit({ allowance: '', acv: 4500 }), 4500);
  assert.equal(trades.tradeCredit({}), 0);
  const totals = trades.tradeTotals([
    { allowance: 0, acv: 5000, payoff: 0 },
    { acv: 2000, payoff: 500 },
  ]);
  assert.deepEqual(totals, { tradeCount: 2, tradeValue: 2000, tradePayoff: 500, netTradeEquity: 1500 });
});

test('an empty trades list falls back to a legacy trade, and a saved list wins', () => {
  const fromLegacy = trades.draftsFromDeal({ trades: [], tradeIn: { ...legacyTrade, present: true } });
  assert.equal(fromLegacy.length, 1);
  assert.equal(fromLegacy[0].make, 'Ford');
  assert.equal(fromLegacy[0].allowance, '4000');

  const saved = trades.draftsFromDeal({
    trades: [
      { id: 'a', year: 2014, make: 'Ford', model: 'F-150', allowance: 8000 },
      { id: 'b', year: 2012, make: 'Honda', model: 'Civic', miles: 90000, acv: 4500 },
    ],
    tradeIn: { present: true, make: 'Ignored' },
  });
  assert.equal(saved.length, 2);
  assert.equal(saved[1].mileage, '90000');
  assert.equal(saved[1].acv, '4500');
  assert.equal(trades.draftsFromDeal({ tradeIn: { present: false } }).length, 0);
});

test('flags off omit trades and contract numbers from the write', () => {
  const payload = trades.withDeskFeatures({
    tradeIn: legacyTrade,
    fourSquare: { purchaseType: 'finance', salePrice: '18000', rate: '9', term: '36', monthlyPayment: '300' },
  }, {
    features: off,
    trades: trades.draftsFromDeal({ tradeIn: legacyTrade }),
    purchaseType: 'purchase_contract',
    rate: '9',
    term: '36',
    monthlyPayment: '300',
  });
  assert.equal(payload.trades, undefined);
  assert.equal(payload.tradeIn, legacyTrade);
  assert.equal(payload.fourSquare.purchaseType, 'finance');
  assert.equal(payload.fourSquare.rate, undefined);
  assert.equal(payload.fourSquare.term, undefined);
  assert.equal(payload.fourSquare.monthlyPayment, undefined);
  assert.equal(payload.fourSquare.salePrice, '18000');
});

test('multi-trade writes up to 8 trades and mirrors the first vehicle plus the totals', () => {
  const drafts = [
    { ...trades.emptyTrade(), year: '2014', make: 'Ford', model: 'F-150', vin: '1FTFW1ET5EFC12345', mileage: '120000', allowance: '8000', payoff: '6000' },
    { ...trades.emptyTrade(), year: '2012', make: 'Honda', model: 'Civic', mileage: '90000', acv: '4500', payoff: '1000' },
    ...Array.from({ length: 8 }, () => ({ ...trades.emptyTrade(), make: 'Extra', allowance: '1' })),
  ];
  const features = trades.readFeatures({ features: { multiTrade: true } });
  const payload = trades.withDeskFeatures({ tradeIn: { present: false }, fourSquare: { purchaseType: 'finance' } }, {
    features,
    trades: drafts,
    purchaseType: 'finance',
  });
  assert.equal(payload.trades.length, 8);
  assert.equal(payload.trades[1].mileage, 90000);
  assert.equal(payload.trades[1].allowance, undefined);
  assert.equal(payload.trades[1].acv, 4500);
  assert.equal(payload.tradeIn.present, true);
  assert.equal(payload.tradeIn.make, 'Ford');
  assert.equal(payload.tradeIn.vin, '1FTFW1ET5EFC12345');
  assert.equal(payload.tradeIn.allowance, 8000 + 4500 + 1 * 6);
  assert.equal(payload.tradeIn.payoff, 7000);
  assert.equal(payload.tradeIn.acv, undefined);

  const cleared = trades.withDeskFeatures({ tradeIn: legacyTrade, fourSquare: {} }, { features, trades: [], purchaseType: 'finance' });
  assert.deepEqual(cleared.trades, []);
  assert.deepEqual(cleared.tradeIn, { present: false });
});

test('a purchase contract sends rate 0, term, and monthly payment', () => {
  const features = trades.readFeatures({ features: { purchaseContract: true } });
  const payload = trades.withDeskFeatures({
    fourSquare: { purchaseType: 'purchase_contract', downPayment: '1000', salePrice: '15000' },
  }, {
    features,
    purchaseType: 'purchase_contract',
    rate: '0',
    term: '48',
    monthlyPayment: '389.5',
  });
  assert.equal(payload.fourSquare.purchaseType, 'purchase_contract');
  assert.equal(payload.fourSquare.rate, 0);
  assert.equal(payload.fourSquare.term, 48);
  assert.equal(payload.fourSquare.monthlyPayment, 389.5);
  assert.equal(payload.fourSquare.downPayment, '1000');
  assert.equal(payload.trades, undefined);
});

test('the queue names a trade count only when it is more than one', () => {
  assert.equal(trades.queueTradeLabel({}), null);
  assert.equal(trades.queueTradeLabel({ tradeCount: 1 }), null);
  assert.equal(trades.queueTradeLabel({ tradeCount: 0 }), null);
  assert.equal(trades.queueTradeLabel({ tradeIn: { present: true } }), null);
  assert.equal(trades.queueTradeLabel({ tradeCount: 2 }), '2 trades');
  assert.equal(trades.queueTradeLabel({ trades: [{}, {}, {}] }), '3 trades');
});

test('summary lines use each trade value and ACV, and skip a payload with no trades array', () => {
  assert.equal(trades.summaryTradeLines({ tradeIn: { present: true, allowance: 4000 } }), null);
  assert.equal(trades.summaryTradeLines({ trades: [], tradeIn: { present: true, allowance: 4000 } }), null);
  const shown = trades.summaryTradeLines({
    trades: [
      { id: 'a', label: '2014 Ford F-150', value: 8000, allowance: 8000, acv: 7500, payoff: 6000 },
      { id: 'b', year: 2012, make: 'Honda', model: 'Civic', value: 4500, acv: 4500, payoff: 1000 },
    ],
    tradeCount: 2,
    tradeValue: 12500,
    tradePayoff: 7000,
    netTradeEquity: 5500,
  });
  assert.equal(shown.lines[0].label, '2014 Ford F-150');
  assert.equal(shown.lines[0].value, 8000);
  assert.equal(shown.lines[0].acv, 7500);
  assert.equal(shown.lines[1].label, '2012 Honda Civic');
  assert.equal(shown.lines[1].value, 4500);
  assert.deepEqual(shown.totals, { tradeCount: 2, tradeValue: 12500, tradePayoff: 7000, netTradeEquity: 5500 });
});

const later = (label) => ({ label, blocksSubmit: false, blocksFi: true });

test('a purchase contract checklist asks for income, rate, term, payment, and the license', () => {
  assert.deepEqual(missing.missingDealItems({
    purchaseType: 'purchase_contract',
    fourSquare: { purchaseType: 'purchase_contract' },
    creditApp: { grossMonthlyIncome: 0, consent: { granted: false } },
    documents: [],
  }), [
    later('Gross monthly income'),
    later('Rate'),
    later('Term'),
    later('Monthly payment'),
    later("Driver's license"),
  ]);
  assert.deepEqual(missing.missingDealItems({
    purchaseType: 'purchase_contract',
    fourSquare: { purchaseType: 'purchase_contract', rate: 0, term: '48', monthlyPayment: '389.5' },
    creditApp: { grossMonthlyIncome: 4200 },
    documents: [{ kind: 'drivers_license' }],
  }), []);
  assert.deepEqual(missing.missingDealItems({
    fourSquare: { purchaseType: 'purchase_contract', rate: 12, term: 0, monthlyPayment: 0 },
    creditApp: { grossMonthlyIncome: 4200 },
    documents: [{ kind: 'drivers_license' }],
  }), [later('Term'), later('Monthly payment')]);
});

test('server missing items for a purchase contract keep the F&I blocks', () => {
  assert.deepEqual(missing.missingDealItems({
    purchaseType: 'purchase_contract',
    missingItems: [
      { code: 'gross_monthly_income', label: 'Gross monthly income', blocksSubmit: false, blocksFi: true },
      { code: 'rate', label: 'Rate', blocksSubmit: false, blocksFi: true },
      { code: 'term', label: 'Term', blocksSubmit: false, blocksFi: true },
      { code: 'monthly_payment', label: 'Monthly payment', blocksSubmit: false, blocksFi: true },
      { code: 'credit_app', label: 'Credit app', blocksSubmit: false, blocksFi: false },
    ],
  }), [
    later('Gross monthly income'),
    later('Rate'),
    later('Term'),
    later('Monthly payment'),
  ]);
});

test('the credit-app badge stays off for a purchase contract unless the server explicitly says it arrived', () => {
  assert.equal(missing.creditAppReceivedVisible({ creditAppReceived: false, purchaseType: 'purchase_contract', source: 'dealerscloud' }), false);
  assert.equal(missing.creditAppReceivedVisible({ purchaseType: 'purchase_contract', source: 'dealerscloud' }), false);
  assert.equal(missing.creditAppReceivedVisible({ creditAppReceived: true, purchaseType: 'purchase_contract', source: 'crm' }), true);
  assert.equal(missing.creditAppReceivedVisible({ source: 'dealerscloud' }), true);
});

test('the form and the queue stay behind the bootstrap flags', () => {
  const form = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/DealForm.tsx', import.meta.url)), 'utf8');
  const queue = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/QueueView.tsx', import.meta.url)), 'utf8');
  const workspace = fs.readFileSync(fileURLToPath(new URL('../src/components/deal-desk/DealWorkspace.tsx', import.meta.url)), 'utf8');
  assert.match(form, /deskFeatures\.purchaseContract \? \[/);
  assert.match(form, /Purchase contract/);
  assert.match(form, /withDeskFeatures\(/);
  assert.match(form, /multiTrade \? \(/);
  assert.match(form, /No credit application/);
  assert.match(queue, /queueTradeLabel\(deal\)/);
  assert.match(queue, /purchaseContract && deal\.purchaseType === 'purchase_contract'/);
  assert.match(workspace, /summaryTradeLines\(deal\)/);
  assert.match(workspace, /deal\.contract\?\.monthlyPayment/);
});
