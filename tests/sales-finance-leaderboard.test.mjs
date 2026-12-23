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
  const require = (id) => (id.startsWith('@/lib/') ? loadLib(id.slice('@/lib/'.length)) : {});
  new Function('exports', 'require', 'module', outputText)(cjs.exports, require, cjs);
  return cjs.exports;
}

const board = loadLib('sales-finance-leaderboard');
const playbook = loadLib('sales-finance-playbook');

test('playbook defaults match the official Action Auto point rules', () => {
  assert.equal(board.DEFAULT_WEIGHTS.sales.inStoreRetailSale, 15);
  assert.equal(board.DEFAULT_WEIGHTS.sales.splitDealShare, 7.5);
  assert.equal(board.DEFAULT_WEIGHTS.sales.onlineApptSet + board.DEFAULT_WEIGHTS.sales.onlineApptSold, 15);
  assert.equal(board.DEFAULT_WEIGHTS.sales.speedToLead, 3);
  assert.equal(board.DEFAULT_WEIGHTS.sales.dailyHustleCap, 80);
  assert.equal(board.DEFAULT_WEIGHTS.sales.carUnwind, -20);
  assert.equal(board.DEFAULT_WEIGHTS.finance.retailDealClosed, 5);
  assert.equal(board.DEFAULT_WEIGHTS.finance.backendPer1000, 3);
  assert.equal(board.DEFAULT_WEIGHTS.finance.dealDeskCloseRateCap, 30);
  assert.equal(board.DEFAULT_WEIGHTS.dealDeskPenaltiesPaused, true);
});

test('store pills follow lane rules and keep Orem before Lehi', () => {
  assert.deepEqual(board.storePills('sales', []).map((pill) => pill.label), ['All', 'Orem', 'Lehi', 'Online']);
  assert.deepEqual(board.storePills('finance', []).map((pill) => pill.label), ['All', 'Orem', 'Lehi']);
  assert.equal(board.normalizeStoreCode('M'), 'orem');
  assert.equal(board.normalizeStoreCode('remote'), 'online');
});

test('sales ranking ties break on revenue, performance ranking ties break on units', () => {
  const rows = [
    { personKey: 'a', name: 'Ann', units: 4, revenue: 100, score: 40, stores: [], breakdown: [] },
    { personKey: 'b', name: 'Bea', units: 4, revenue: 180, score: 40, stores: [], breakdown: [] },
    { personKey: 'c', name: 'Cal', units: 5, revenue: 90, score: 20, stores: [], breakdown: [] },
  ];
  assert.deepEqual(board.sortRoster(rows, 'sales').map((row) => row.personKey), ['c', 'b', 'a']);
  assert.deepEqual(board.sortRoster(rows, 'performance').map((row) => row.personKey), ['b', 'a', 'c']);
});

test('formatters keep split units and signed points readable', () => {
  assert.equal(board.formatUnits(4.5), '4.5 units');
  assert.equal(board.formatLaneVolume('finance', 13), '13 deals');
  assert.equal(board.formatUnits(1), '1 unit');
  assert.equal(board.formatPoints(7.5), '+7.5');
  assert.equal(board.formatPoints(-20), '-20');
  assert.equal(board.formatScore(214), '214 pts');
  assert.equal(board.formatMoney(null), null);
  assert.equal(board.shareOfLeader(5, 10), 50);
});

test('normalizePerformanceBoard hides bottom ranks unless leadership can view them', () => {
  const payload = {
    data: {
      lane: 'sales',
      period: { key: 'month_to_date', label: 'Monthly', from: '2026-12-01', to: '2026-12-23', timezone: 'America/Denver' },
      storeFilter: 'all',
      stores: [{ code: 'lehi', label: 'Lehi', units: 3, dealCount: 3, revenue: 90000, backendTotal: null, avgBackendPerDeal: null }],
      totals: { units: 3, revenue: 90000, backendTotal: null, avgBackendPerDeal: null, activeRepCount: 1, dealDeskLinkedCount: 1, dataNotes: [] },
      weights: board.DEFAULT_WEIGHTS,
      canViewBottom: false,
      canEditWeights: false,
      salesTop: [{ personKey: 'a', name: 'Ann', units: 3, score: 40, stores: [], breakdown: [] }],
      salesBottom: [{ personKey: 'z', name: 'Zed', units: 0, score: 1, stores: [], breakdown: [] }],
      performanceTop: [],
      performanceBottom: [],
      rows: [{ personKey: 'a', name: 'Ann', units: 3, score: 40, stores: [], breakdown: [] }],
      self: { personKey: 'a', name: 'Ann', units: 3, score: 40, stores: [], breakdown: [] },
    },
  };
  const next = board.normalizePerformanceBoard(payload);
  assert.equal(next.canViewBottom, false);
  assert.equal(next.salesBottom.length, 0);
  assert.equal(next.rows.length, 0);
  assert.equal(next.self.name, 'Ann');
});

test('legacy weight keys still normalize onto the playbook defaults', () => {
  const next = board.normalizeWeights({ sales: { soldUnit: 15 }, finance: { dealStructured: 5 } });
  assert.equal(next.sales.inStoreRetailSale, 15);
  assert.equal(next.finance.retailDealClosed, 5);
  assert.equal(next.dealDeskPenaltiesPaused, true);
});

test('recognition copy never includes internal budget figures', () => {
  const text = JSON.stringify(playbook.RECOGNITION_TIERS);
  for (const banned of ['4948', '4,948', '6000', '6,000', '10800', '10,800', 'Topgolf']) {
    assert.equal(text.includes(banned), false);
  }
});
