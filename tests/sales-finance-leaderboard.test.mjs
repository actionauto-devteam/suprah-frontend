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
  assert.equal(board.DEFAULT_WEIGHTS.sales.onlineApptSet + board.DEFAULT_WEIGHTS.sales.onlineApptSold, 15);
  assert.equal(board.DEFAULT_WEIGHTS.sales.speedToLeadUnder10Min, 3);
  assert.equal(board.DEFAULT_WEIGHTS.sales.dailyHustleCap, 80);
  assert.equal(board.DEFAULT_WEIGHTS.sales.carUnwind, -20);
  assert.equal(board.DEFAULT_WEIGHTS.sales.unworkedLeadPenalty, -15);
  assert.equal(board.DEFAULT_WEIGHTS.finance.retailDealClosed, 5);
  assert.equal(board.DEFAULT_WEIGHTS.finance.backendNetPer1000, 3);
  assert.equal(board.DEFAULT_WEIGHTS.finance.dealDeskCloseRateCap, 30);
  assert.equal(board.DEFAULT_WEIGHTS.dealDeskPenaltiesPaused, true);
  assert.equal(board.SALES_WEIGHT_KEYS.length, 20);
  assert.equal(board.FINANCE_WEIGHT_KEYS.length, 17);
});

test('store pills follow lane rules and keep Orem before Lehi', () => {
  assert.deepEqual(board.storePills('sales', []).map((pill) => pill.label), ['All', 'Orem', 'Lehi']);
  assert.deepEqual(board.storePills('online', []).map((pill) => pill.label), []);
  assert.deepEqual(board.storePills('finance', []).map((pill) => pill.label), ['All', 'Orem', 'Lehi']);
  assert.equal(board.normalizeStoreCode('M'), 'orem');
  assert.equal(board.normalizeStoreCode('remote'), 'online');
  assert.equal(board.resetStoreForLane('sales', 'online'), 'all');
  assert.equal(board.resetStoreForLane('finance', 'online'), 'all');
  assert.equal(board.resetStoreForLane('online', 'lehi'), 'all');
  assert.equal(board.resetStoreForLane('sales', 'orem'), 'orem');
});

test('store pills keep API codes, shorten Action Auto names, and skip duplicate fallbacks', () => {
  const pills = board.storePills('sales', [
    { code: 'loc-orem-42', label: 'Action Auto - Orem' },
    { code: 'loc-lehi-17', label: 'Action Auto - Lehi' },
    { code: 'orem', label: 'Orem' },
  ]);
  assert.deepEqual(pills.map((pill) => pill.label), ['All', 'Orem', 'Lehi']);
  assert.deepEqual(pills.map((pill) => pill.code), ['all', 'loc-orem-42', 'loc-lehi-17']);
  assert.equal(pills.some((pill) => pill.code === 'orem' || pill.code === 'lehi'), false);
  const finance = board.storePills('finance', [
    { code: 'loc-orem-42', label: 'Action Auto - Orem' },
    { code: 'loc-lehi-17', label: 'Action Auto - Lehi' },
  ]);
  assert.deepEqual(finance.map((pill) => pill.label), ['All', 'Orem', 'Lehi']);
  assert.deepEqual(finance.map((pill) => pill.code), ['all', 'loc-orem-42', 'loc-lehi-17']);
});

test('normalizeStoreShare maps unknown stores and shortens Action Auto labels', () => {
  assert.deepEqual(board.normalizeStoreShare({ code: 'unknown', label: 'unknown', units: 4 }), {
    code: 'unknown',
    label: 'Unassigned',
    units: 4,
    revenue: null,
  });
  assert.equal(board.normalizeStoreShare({ code: 'loc-orem-42', label: 'Action Auto - Orem', units: 1 }).label, 'Orem');
  assert.equal(board.storeLabel('aa-orem', 'Action Auto - Orem 1'), 'Orem 1');
  assert.equal(board.storeLabel('aa-lehi', 'Action Auto - Lehi 2'), 'Lehi 2');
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
  assert.equal(board.formatLaneVolume('sales', 8.5), '8.5 cars sold');
  assert.equal(board.formatLaneVolume('sales', 7), '7 cars sold');
  assert.equal(board.formatLaneVolume('sales', 1), '1 car sold');
  assert.equal(board.formatLaneVolume('sales', 0.5), '0.5 cars sold');
  assert.equal(board.formatLaneVolume('sales', 0), '0 cars sold');
  assert.equal(board.formatUnits(1), '1 unit');
  assert.equal(board.DEFAULT_PERIOD, 'pay_period');
  assert.equal(board.BOARD_PERIODS.some((period) => period.key === 'pay_period' && period.label === 'Pay Period'), true);
  assert.equal(board.BOARD_PERIODS.some((period) => period.key === 'last_pay_period' && period.label === 'Last Pay'), true);
  assert.equal(board.formatBoardPeriodRange('2026-12-16', '2026-12-23', 'pay_period'), 'Dec 16, 2026 – Dec 23, 2026 · Resets 1st & 16th (MT)');
  assert.equal(board.formatPoints(7.5), '+7.5');
  assert.equal(board.formatPoints(-20), '-20');
  assert.equal(board.formatScore(214), '214 pts');
  assert.equal(board.formatScore(1), '1 pt');
  assert.equal(board.formatScore(-1), '-1 pt');
  assert.equal(board.formatScore(0), '0 pts');
  assert.equal(board.formatScore(228), '228 pts');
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

test('buildWeightsSavePayload sends only the canonical backend keys', () => {
  const payload = board.buildWeightsSavePayload({
    ...board.DEFAULT_WEIGHTS,
    sales: { ...board.DEFAULT_WEIGHTS.sales, splitDealShare: 7.5, unworkedLeadsMin: -15 },
  });
  assert.deepEqual(Object.keys(payload.scoringWeights).sort(), ['dealDeskPenaltiesPaused', 'finance', 'sales']);
  assert.deepEqual(Object.keys(payload.scoringWeights.sales).sort(), [...board.SALES_WEIGHT_KEYS].sort());
  assert.deepEqual(Object.keys(payload.scoringWeights.finance).sort(), [...board.FINANCE_WEIGHT_KEYS].sort());
  for (const banned of ['splitDealShare', 'unworkedLeadsMin', 'unworkedLeadsMax', 'negativeReviewNamed', 'speedToLead', 'appointmentShow']) {
    assert.equal(banned in payload.scoringWeights.sales, false);
  }
  assert.equal(board.isValidUnworkedLeadPenalty(0), true);
  assert.equal(board.isValidUnworkedLeadPenalty(-15), true);
  assert.equal(board.isValidUnworkedLeadPenalty(-25), true);
  assert.equal(board.isValidUnworkedLeadPenalty(-10), false);
  assert.equal(board.isValidUnworkedLeadPenalty(-26), false);
  assert.throws(() => board.buildWeightsSavePayload({
    ...board.DEFAULT_WEIGHTS,
    sales: { ...board.DEFAULT_WEIGHTS.sales, unworkedLeadPenalty: -10 },
  }));
});

test('response aliases read trackingStatus, rankDelta, standingsNote, and ruleMeta', () => {
  const next = board.normalizePerformanceBoard({
    lane: 'finance',
    standingsNote: 'Daily, Weekly & Monthly standings (3 PM MT)',
    ruleMeta: [{ key: 'weOweWritten', lane: 'finance', label: 'We Owe written', weight: -2, trackingStatus: 'unavailable', detail: 'Deal Desk has no We Owe field' }],
    biggestClimber: { personKey: 'fm-elena', name: 'Elena Rossi', previousRank: 6, currentRank: 3, rankDelta: 3, scoreDelta: 22 },
    salesTop: [],
    performanceTop: [],
    rows: [],
    self: {
      personKey: 'fm-elena',
      name: 'Elena Rossi',
      units: 8,
      score: 211,
      stores: [],
      breakdown: [{ key: 'weOweWritten', label: 'We Owe written', count: 0, points: 0, trackingStatus: 'unavailable' }],
    },
  });
  assert.equal(next.standingsNote, 'Daily, Weekly & Monthly standings (3 PM MT)');
  assert.equal(next.ruleMeta[0].trackingStatus, 'unavailable');
  assert.equal(next.biggestClimber.rankDelta, 3);
  assert.equal(next.biggestClimber.previousRank, 6);
  assert.equal(next.self.breakdown[0].trackingStatus, 'unavailable');
  assert.equal(board.formatStoreKpi('sales', { units: 14, dealCount: 14 }), '14 cars');
  assert.equal(board.formatStoreKpi('finance', { units: 17, dealCount: 17 }), '17 deals');
  assert.equal(board.formatStoreKpi('sales', { units: 4.5, dealCount: 5 }), '4.5 cars sold · 5 deals');
});

test('podium helpers keep the top 3 and the rest of the field separate', () => {
  const top = [
    { personKey: 'a', name: 'Ann', units: 5, score: 50, salesRank: 1, performanceRank: 1, stores: [], breakdown: [] },
    { personKey: 'b', name: 'Bea', units: 4, score: 40, salesRank: 2, performanceRank: 2, stores: [], breakdown: [] },
    { personKey: 'c', name: 'Cal', units: 3, score: 30, salesRank: 3, performanceRank: 3, stores: [], breakdown: [] },
  ];
  const rest = { personKey: 'd', name: 'Dee', units: 2, score: 20, salesRank: 4, performanceRank: 4, stores: [], breakdown: [] };
  assert.deepEqual(board.podiumRows({ salesTop: top, performanceTop: top }, 'performance').map((row) => row.personKey), ['a', 'b', 'c']);
  assert.deepEqual(board.restOfField([...top, rest], 'sales').map((row) => row.personKey), ['d']);
});

test('F&I Deals & PVR ranks Dakota $1,716 PVR ahead of Andre 19 deals at $0 PVR', () => {
  const andre = {
    personKey: 'fm-andre',
    name: 'Andre Mendes',
    units: 19,
    backendTotal: 0,
    avgBackendPerDeal: 0,
    salesRank: 1,
    score: 168,
    stores: [],
    breakdown: [],
  };
  const dakota = {
    personKey: 'fm-dakota',
    name: 'Dakota Dollar',
    units: 18,
    backendTotal: 30888,
    avgBackendPerDeal: 1716,
    salesRank: 2,
    score: 286,
    stores: [],
    breakdown: [],
  };
  const nick = {
    personKey: 'fm-nick',
    name: 'Nick Cable',
    units: 18,
    backendTotal: 11412,
    avgBackendPerDeal: 634,
    salesRank: 3,
    score: 254,
    stores: [],
    breakdown: [],
  };
  const chris = {
    personKey: 'fm-chris',
    name: 'Chris Clymore',
    units: 17,
    backendTotal: 4454,
    avgBackendPerDeal: 262,
    salesRank: 4,
    score: 211,
    stores: [],
    breakdown: [],
  };
  const rows = [andre, dakota, nick, chris];
  assert.equal(board.financeBackEndGross(andre), 0);
  assert.equal(board.financePvr(dakota), 1716);
  assert.deepEqual(board.sortFinanceDealsPvr(rows).map((row) => row.personKey), [
    'fm-dakota',
    'fm-nick',
    'fm-chris',
    'fm-andre',
  ]);
  assert.deepEqual(
    board.podiumRows({
      lane: 'finance',
      salesTop: [andre, dakota, nick],
      salesBottom: [chris],
      performanceTop: [],
      rows,
      self: andre,
    }, 'sales', 'finance').map((row) => row.name),
    ['Dakota Dollar', 'Nick Cable', 'Chris Clymore'],
  );
  assert.equal(board.financeGrossLabel(dakota), '$30,888');
  assert.equal(board.financePvrLabel(dakota), '$1,716 PVR');
  assert.equal(board.financeDealsPvrCaption(andre), '$0 PVR · 19 deals');
  assert.equal(board.shareOfLeader(board.financeBackEndGross(dakota), board.financeBackEndGross(dakota)), 100);
  assert.equal(board.shareOfLeader(board.financeBackEndGross(andre), board.financeBackEndGross(dakota)), 0);
});

test('F&I gross falls back to deals times PVR and optional backend aliases', () => {
  assert.equal(board.financeBackEndGross({ units: 18, avgBackendPerDeal: 1716, backendTotal: null }), 30888);
  assert.equal(board.financeBackEndGross({ units: 18, pvr: 1716 }), 30888);
  assert.equal(board.financePvr({ units: 18, backendTotal: 30888 }), 1716);
  const normalized = board.normalizeRepRow({
    personKey: 'fm-dakota',
    name: 'Dakota Dollar',
    units: 18,
    backEndGross: 30888,
    pvr: 1716,
  });
  assert.equal(normalized.backEndGross, 30888);
  assert.equal(normalized.pvr, 1716);
  assert.equal(board.financeBackEndGross(normalized), 30888);
  assert.deepEqual(
    board.sortRoster([
      { personKey: 'a', name: 'Andre Mendes', units: 19, backendTotal: 0, avgBackendPerDeal: 0, score: 1, stores: [], breakdown: [] },
      { personKey: 'b', name: 'Dakota Dollar', units: 18, backendTotal: 30888, avgBackendPerDeal: 1716, score: 1, stores: [], breakdown: [] },
    ], 'sales', 'finance').map((row) => row.personKey),
    ['b', 'a'],
  );
  assert.deepEqual(
    board.sortRoster([
      { personKey: 'a', name: 'Ann', units: 4, revenue: 100, score: 40, stores: [], breakdown: [] },
      { personKey: 'c', name: 'Cal', units: 5, revenue: 90, score: 20, stores: [], breakdown: [] },
    ], 'sales', 'sales').map((row) => row.personKey),
    ['c', 'a'],
  );
});

test('defaultLaneForDepartment opens F&I for finance departments and sales otherwise', () => {
  assert.equal(board.defaultLaneForDepartment('Finance'), 'finance');
  assert.equal(board.defaultLaneForDepartment('F&I'), 'finance');
  assert.equal(board.defaultLaneForDepartment('F & I'), 'finance');
  assert.equal(board.defaultLaneForDepartment('fi'), 'finance');
  assert.equal(board.defaultLaneForDepartment('Sales'), 'sales');
  assert.equal(board.defaultLaneForDepartment('SalesAndFinance'), 'sales');
  assert.equal(board.defaultLaneForDepartment('OnlineTeam'), 'online');
  assert.equal(board.defaultLaneForDepartment('BDC'), 'sales');
  assert.equal(board.defaultLaneForDepartment(null, 'admin'), 'sales');
  assert.equal(board.defaultLaneForDepartment(undefined, 'super_admin'), 'sales');
  assert.equal(board.defaultLaneForDepartment(null, null), 'sales');
  assert.equal(board.departmentFromAuthUser({ personalInfo: { department: 'Finance' } }), 'Finance');
});

test('normalizePerformanceBoard keeps an additive defaultLane when present', () => {
  const next = board.normalizePerformanceBoard({
    lane: 'sales',
    defaultLane: 'finance',
    preferredLane: 'auto',
    period: { key: 'pay_period', label: 'Pay Period', from: '2026-12-16', to: '2026-12-23', timezone: 'America/Denver' },
    totals: { units: 1, activeRepCount: 1, dataNotes: [] },
    salesTop: [],
    performanceTop: [],
    rows: [],
  });
  assert.equal(next.defaultLane, 'finance');
  assert.equal(next.preferredLane, 'auto');
});

test('preferred dashboard options stay auto, sales, online, and finance without changing weight payloads', () => {
  assert.deepEqual(board.PREFERRED_LANE_OPTIONS.map((option) => option.key), ['auto', 'sales', 'online', 'finance']);
  assert.deepEqual(board.LANE_PILLS.map((pill) => pill.label), ['In-Person Sales', 'Online Sales', 'F&I']);
  assert.equal(board.isPreferredLane('auto'), true);
  assert.equal(board.isPreferredLane('sales'), true);
  assert.equal(board.isPreferredLane('online'), true);
  assert.equal(board.isPreferredLane('finance'), true);
  assert.equal(board.isPreferredLane('month_to_date'), false);
  assert.equal(board.resolvePreferredLane('finance', 'Sales', 'admin'), 'finance');
  assert.equal(board.resolvePreferredLane('online', 'Sales', 'admin'), 'online');
  assert.equal(board.resolvePreferredLane('auto', 'Finance', 'user'), 'finance');
  assert.equal(board.resolvePreferredLane('auto', 'OnlineTeam', 'user'), 'online');
  assert.equal(board.resolvePreferredLane('auto', 'SalesAndFinance', 'admin', 'sales'), 'sales');
  const payload = board.buildWeightsSavePayload(board.DEFAULT_WEIGHTS);
  assert.equal('preferredLane' in payload, false);
  assert.equal('defaultLane' in payload, false);
  assert.deepEqual(Object.keys(payload.scoringWeights.sales).sort(), [...board.SALES_WEIGHT_KEYS].sort());
  assert.deepEqual(Object.keys(payload.scoringWeights.finance).sort(), [...board.FINANCE_WEIGHT_KEYS].sort());
  assert.equal(board.SALES_WEIGHT_KEYS.length, 20);
  assert.equal(board.FINANCE_WEIGHT_KEYS.length, 17);
});

test('standings caption fallback stays short and does not repeat the reset line', () => {
  assert.equal(board.STANDINGS_CAPTION, 'Daily, Weekly & Monthly standings at 3 PM MT');
  assert.equal(
    board.formatStandingsCaption('Pay period resets 1st & 16th · Daily, Weekly & Monthly standings at 3 PM MT'),
    'Daily, Weekly & Monthly standings at 3 PM MT',
  );
  assert.equal(
    board.formatStandingsCaption('3 PM MT standings · Pay periods reset on the 1st and 16th · America/Denver'),
    '3 PM MT standings',
  );
  assert.equal(board.formatStandingsCaption('Daily, Weekly & Monthly standings at 3 PM MT · America/Denver').includes('America/Denver'), false);
  assert.equal(/resets 1st & 16th/i.test(board.formatStandingsCaption('Pay period resets 1st & 16th · Daily, Weekly & Monthly standings at 3 PM MT')), false);
  const next = board.normalizePerformanceBoard({
    lane: 'sales',
    standingsNote: 'Pay period resets 1st & 16th · Daily, Weekly & Monthly standings at 3 PM MT · America/Denver',
    totals: { units: 1, activeRepCount: 1, dataNotes: [] },
    salesTop: [],
    performanceTop: [],
    rows: [],
  });
  assert.equal(next.standingsNote, 'Daily, Weekly & Monthly standings at 3 PM MT');
  assert.equal(board.formatFinanceKpiMoney(null, 3), '$0');
  assert.equal(board.formatFinanceKpiMoney(0, 3), '$0');
  assert.equal(board.formatFinanceKpiMoney(null, 0), '—');
});

test('F&I data notes keep period, ranking, and paused Deal Desk context without inventing copy', () => {
  assert.equal(board.FINANCE_DEALS_PVR_RANKING_CAPTION, 'Ranked by total back-end profit · ties broken by PVR, then deals');
  assert.equal(board.financeContractedCaption(3, 40), 'Contracted deals only · back-end profit · 3 of 40 deals missing back-end');
  const notes = board.leaderboardDataNotes({
    lane: 'finance',
    period: { key: 'pay_period', from: '2026-12-16', to: '2026-12-23' },
    totals: { dataNotes: ['Split deals count half for each salesperson.'] },
    dealDeskPenaltiesPaused: true,
  }, 'finance');
  assert.deepEqual(notes, [
    'Dec 16, 2026 – Dec 23, 2026 · Resets 1st & 16th (MT)',
    'Split deals count half for each salesperson.',
    'Ranked by total back-end profit · ties broken by PVR, then deals',
    'Deal Desk Penalties: PAUSED',
  ]);
  const alreadyCovered = board.leaderboardDataNotes({
    lane: 'finance',
    period: { key: 'pay_period', from: '2026-12-16', to: '2026-12-23' },
    totals: { dataNotes: [
      'Dec 16, 2026 – Dec 23, 2026 · Resets 1st & 16th (MT)',
      'Ranked by total back-end profit · ties broken by PVR, then deals',
      'Deal Desk Penalties: PAUSED while system is being upgraded.',
    ] },
    dealDeskPenaltiesPaused: true,
  }, 'finance');
  assert.deepEqual(alreadyCovered, [
    'Dec 16, 2026 – Dec 23, 2026 · Resets 1st & 16th (MT)',
    'Ranked by total back-end profit · ties broken by PVR, then deals',
    'Deal Desk Penalties: PAUSED while system is being upgraded.',
  ]);
});

test('leaderboard UI copy names Deals & PVR ranking, clickable data notes, and view-specific Needs attention', () => {
  const podium = fs.readFileSync(fileURLToPath(new URL('../src/components/dashboard/sales-finance-leaderboard/ChampionsPodium.tsx', import.meta.url)), 'utf8');
  const ranking = fs.readFileSync(fileURLToPath(new URL('../src/components/dashboard/sales-finance-leaderboard/RankingColumn.tsx', import.meta.url)), 'utf8');
  const boardUi = fs.readFileSync(fileURLToPath(new URL('../src/components/dashboard/sales-finance-leaderboard/SalesFinanceLeaderboard.tsx', import.meta.url)), 'utf8');
  assert.match(podium, /FINANCE_DEALS_PVR_RANKING_CAPTION/);
  assert.match(podium, /lane === "finance" && mode === "sales"/);
  assert.match(ranking, /Needs attention · \{title\}/);
  assert.match(boardUi, /PopoverTrigger/);
  assert.match(boardUi, /aria-label="Data notes"/);
  assert.match(boardUi, /leaderboardDataNotes\(board, lane\)/);
  assert.match(boardUi, /financeContractedCaption/);
  assert.match(boardUi, /missingBackendCount != null \|\| board\.totals\.contractedDeals != null/);
  assert.match(boardUi, /LANE_PILLS/);
  assert.match(boardUi, /scopeBoardToLane/);
  assert.doesNotMatch(boardUi, /Sales & Online/);
  assert.doesNotMatch(boardUi, /TooltipTrigger/);
});

test('in-person and online ranking lists drop the other team and non-salespeople', () => {
  const candice = { personKey: 'candice', name: 'Candice Saligumba', roleLabel: 'Sales', department: 'SalesAndFinance', units: 5, revenue: 100, score: 720, salesRank: 1, performanceRank: 1, stores: [], breakdown: [] };
  const keaton = { personKey: 'keaton', name: 'Keaton Pierce', roleLabel: 'Sales', department: 'SalesAndFinance', units: 8, revenue: 90, score: 653, salesRank: 2, performanceRank: 2, stores: [], breakdown: [] };
  const beth = { personKey: 'beth', name: 'Beth Reyes', roleLabel: 'Online', department: 'OnlineTeam', units: 1, revenue: 40, score: 634, salesRank: 3, performanceRank: 3, stores: [], breakdown: [] };
  const wholesale = { personKey: 'whole', name: 'Wholesale Desk', roleLabel: 'Wholesale', department: 'Wholesale', units: 3, revenue: 0, score: 12, salesRank: 4, performanceRank: 4, stores: [], breakdown: [] };
  const finance = { personKey: 'fm', name: 'Dakota Dollar', roleLabel: 'Finance', department: 'Finance', units: 18, revenue: null, score: 286, salesRank: 5, performanceRank: 5, stores: [], breakdown: [] };
  const mixed = {
    lane: 'sales',
    canViewBottom: true,
    stores: [
      { code: 'orem', label: 'Orem', units: 14, dealCount: 14, revenue: 100, backendTotal: null, avgBackendPerDeal: null },
      { code: 'online', label: 'Online', units: 9, dealCount: 9, revenue: 50, backendTotal: null, avgBackendPerDeal: null },
    ],
    totals: { units: 23, revenue: 150, backendTotal: null, avgBackendPerDeal: null, activeRepCount: 5, dealDeskLinkedCount: 5, dataNotes: [] },
    salesTop: [keaton, candice, beth],
    salesBottom: [wholesale, finance, beth],
    performanceTop: [candice, keaton, beth],
    performanceBottom: [wholesale],
    rows: [candice, keaton, beth, wholesale, finance],
    self: beth,
    biggestClimber: { personKey: 'beth', name: 'Beth Reyes' },
  };
  const inPerson = board.scopeBoardToLane(mixed, 'sales');
  assert.deepEqual(inPerson.rows.map((row) => row.personKey).sort(), ['candice', 'keaton']);
  assert.equal(inPerson.salesTop.some((row) => row.personKey === 'beth' || row.personKey === 'whole' || row.personKey === 'fm'), false);
  assert.equal(inPerson.stores.some((store) => store.code === 'online'), false);
  assert.equal(inPerson.self, null);
  const online = board.scopeBoardToLane({ ...mixed, lane: 'online' }, 'online');
  assert.deepEqual(online.rows.map((row) => row.personKey), ['beth']);
  assert.equal(online.salesTop[0].name, 'Beth Reyes');
  assert.equal(board.rowBelongsOnLane(wholesale, 'sales'), false);
  assert.equal(board.rowBelongsOnLane(beth, 'sales'), false);
  assert.equal(board.rowBelongsOnLane(beth, 'online'), true);
  assert.equal(board.rowBelongsOnLane(candice, 'online'), false);
  assert.equal(board.isLane('online'), true);
});

test('recognition copy never includes internal budget figures', () => {
  const text = JSON.stringify(playbook.RECOGNITION_TIERS);
  for (const banned of ['4948', '4,948', '6000', '6,000', '10800', '10,800', 'Topgolf']) {
    assert.equal(text.includes(banned), false);
  }
});
