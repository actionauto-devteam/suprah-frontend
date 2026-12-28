import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const srcRoot = fileURLToPath(new URL('../src/', import.meta.url));

function resolveModule(fromFile, id) {
  if (id.startsWith('@/')) return path.join(srcRoot, id.slice(2));
  if (id.startsWith('.')) return path.resolve(path.dirname(fromFile), id);
  return null;
}

function loadTs(absNoExt, cache = new Map()) {
  const candidates = [`${absNoExt}.ts`, `${absNoExt}.tsx`, absNoExt];
  const filename = candidates.find((file) => fs.existsSync(file) && fs.statSync(file).isFile());
  if (!filename) throw new Error(`Missing module ${absNoExt}`);
  if (cache.has(filename)) return cache.get(filename);
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const cjs = { exports: {} };
  cache.set(filename, cjs.exports);
  const require = (id) => {
    const resolved = resolveModule(filename, id);
    if (!resolved) return {};
    return loadTs(resolved.replace(/\.tsx?$/, ''), cache);
  };
  new Function('exports', 'require', 'module', outputText)(cjs.exports, require, cjs);
  cache.set(filename, cjs.exports);
  return cjs.exports;
}

const pipeline = loadTs(path.join(srcRoot, 'lib/appointment-tv-pipeline'));
const format = loadTs(path.join(srcRoot, 'lib/deal-desk/format'));
const board = loadTs(path.join(srcRoot, 'lib/appointment-tv-board'));

const {
  CORE_COLUMNS,
  STAGE_META,
  slaState,
  countLateDeals,
} = format;

const {
  TV_PIPELINE_DEMO_SLA,
  TV_PIPELINE_DEMO_STORES,
  buildTvPipelineSnapshot,
  canFilterTvPipelineByStore,
  filterTvPipelineDeals,
  sampleTvPipelineDeals,
  sanitizeTvPipelineDeal,
  sanitizeTvPipelineDeals,
  shouldShowTvPipelineStrip,
  tvAppointmentLeadIn,
  tvDealStageCounts,
  tvPipelineContainsPii,
} = pipeline;

const NOW = Date.parse('2026-12-23T18:30:00.000Z');

function deal(overrides = {}) {
  return {
    stage: 'submitted',
    stageEnteredAt: new Date(NOW - 2 * 60_000).toISOString(),
    stockNumber: 'L1001',
    customerName: 'Jordan Hale',
    customerPhone: '(801) 555-0199',
    customerEmail: 'jordan.hale@example.com',
    ...overrides,
  };
}

test('TV strip uses the same six Deal Desk board columns, labels, and dots', () => {
  assert.deepEqual([...CORE_COLUMNS], [
    'submitted',
    'picked_up',
    'structured',
    'ready_for_fi',
    'working',
    'in_fi',
  ]);
  const counts = tvDealStageCounts([], TV_PIPELINE_DEMO_SLA, NOW);
  assert.deepEqual(counts.map((row) => row.stage), [...CORE_COLUMNS]);
  assert.deepEqual(counts.map((row) => row.label), [
    'Waiting pickup',
    'In review',
    'Structured',
    'Ready for F&I',
    'Working / Deposit',
    'In F&I',
  ]);
  assert.deepEqual(counts.map((row) => row.dot), CORE_COLUMNS.map((stage) => STAGE_META[stage].dot));
  assert.deepEqual(counts.map((row) => row.targetMinutes), [5, 3, 10, 5, 60, 20]);
});

test('late counts follow the shared Deal Desk SLA helper (over twice the target)', () => {
  const sla = { picked_up: 3, working: 60 };
  const reviewOk = deal({ stage: 'picked_up', stageEnteredAt: new Date(NOW - 2 * 60_000).toISOString() });
  const reviewWarn = deal({ stage: 'picked_up', stageEnteredAt: new Date(NOW - 5 * 60_000).toISOString() });
  const reviewLate = deal({ stage: 'picked_up', stageEnteredAt: new Date(NOW - 7 * 60_000).toISOString() });
  assert.equal(slaState('picked_up', reviewOk.stageEnteredAt, sla, NOW), 'ok');
  assert.equal(slaState('picked_up', reviewWarn.stageEnteredAt, sla, NOW), 'warn');
  assert.equal(slaState('picked_up', reviewLate.stageEnteredAt, sla, NOW), 'late');
  assert.equal(countLateDeals([reviewOk, reviewWarn, reviewLate], sla, NOW), 1);

  const counts = tvDealStageCounts(
    [reviewOk, reviewWarn, reviewLate, deal({ stage: 'working', stageEnteredAt: new Date(NOW - 121 * 60_000).toISOString() })],
    sla,
    NOW,
  );
  const review = counts.find((row) => row.stage === 'picked_up');
  const working = counts.find((row) => row.stage === 'working');
  assert.equal(review.count, 3);
  assert.equal(review.late, 1);
  assert.equal(review.targetMinutes, 3);
  assert.equal(working.count, 1);
  assert.equal(working.late, 1);
  assert.equal(working.targetMinutes, 60);
});

test('All / Lehi / Orem store filters split Deal Desk counts by stock prefix', () => {
  const deals = [
    deal({ stage: 'submitted', stockNumber: 'L2001' }),
    deal({ stage: 'submitted', stockNumber: 'M2002' }),
    deal({ stage: 'in_fi', stockNumber: 'L2003' }),
    deal({ stage: 'in_fi', stockNumber: 'M2004' }),
    deal({ stage: 'in_fi', stockNumber: 'M2005' }),
  ];
  assert.equal(filterTvPipelineDeals(deals, 'all', TV_PIPELINE_DEMO_STORES).length, 5);
  assert.equal(filterTvPipelineDeals(deals, 'Lehi', TV_PIPELINE_DEMO_STORES).length, 2);
  assert.equal(filterTvPipelineDeals(deals, 'Orem', TV_PIPELINE_DEMO_STORES).length, 3);

  const buckets = board.bucketTvAppointments(board.sampleTvAppointments(NOW), NOW, [
    { code: 'lehi', name: 'Action Auto - Lehi' },
    { code: 'orem', name: 'Action Auto - Orem' },
  ]);
  const all = buildTvPipelineSnapshot({ buckets, nowMs: NOW, deals, sla: TV_PIPELINE_DEMO_SLA, location: 'all', stores: TV_PIPELINE_DEMO_STORES });
  const lehi = buildTvPipelineSnapshot({ buckets, nowMs: NOW, deals, sla: TV_PIPELINE_DEMO_SLA, location: 'Lehi', stores: TV_PIPELINE_DEMO_STORES });
  const orem = buildTvPipelineSnapshot({ buckets, nowMs: NOW, deals, sla: TV_PIPELINE_DEMO_SLA, location: 'Orem', stores: TV_PIPELINE_DEMO_STORES });
  assert.equal(all.stages.find((row) => row.stage === 'in_fi').count, 3);
  assert.equal(lehi.stages.find((row) => row.stage === 'in_fi').count, 1);
  assert.equal(orem.stages.find((row) => row.stage === 'in_fi').count, 2);
  assert.equal(lehi.storeFilterApplied, true);
});

test('storeCode on a deal summary filters even without stock prefixes', () => {
  const deals = [
    deal({ stage: 'structured', storeCode: 'lehi', stockNumber: '' }),
    deal({ stage: 'structured', storeCode: 'orem', stockNumber: '' }),
  ];
  const stores = [{ code: 'lehi', name: 'Lehi' }, { code: 'orem', name: 'Orem' }];
  assert.equal(canFilterTvPipelineByStore(deals, stores), true);
  assert.equal(filterTvPipelineDeals(deals, 'Lehi', stores).length, 1);
  assert.equal(filterTvPipelineDeals(deals, 'Orem', stores)[0].storeCode, 'orem');
});

test('loading, unauthorized, error, and unfilterable store views hide the strip', () => {
  const deals = [deal({ stockNumber: 'ZZ-1', storeCode: '', location: '' })];
  const stores = [{ code: 'lehi', name: 'Lehi' }, { code: 'orem', name: 'Orem' }];
  assert.equal(shouldShowTvPipelineStrip({ loadState: 'loading', location: 'all', deals, stores }), false);
  assert.equal(shouldShowTvPipelineStrip({ loadState: 'idle', location: 'all', deals, stores }), false);
  assert.equal(shouldShowTvPipelineStrip({ loadState: 'hidden', location: 'all', deals, stores }), false);
  assert.equal(shouldShowTvPipelineStrip({ loadState: 'ready', location: 'all', deals, stores }), true);
  assert.equal(canFilterTvPipelineByStore(deals, stores), false);
  assert.equal(shouldShowTvPipelineStrip({ loadState: 'ready', location: 'Lehi', deals, stores }), false);
  assert.equal(shouldShowTvPipelineStrip({ loadState: 'ready', location: 'Orem', deals, stores: TV_PIPELINE_DEMO_STORES }), true);
});

test('empty Deal Desk still builds a zeroed six-stage strip', () => {
  const buckets = board.bucketTvAppointments([], NOW, []);
  const snapshot = buildTvPipelineSnapshot({
    buckets,
    nowMs: NOW,
    deals: [],
    sla: TV_PIPELINE_DEMO_SLA,
    location: 'all',
    stores: TV_PIPELINE_DEMO_STORES,
  });
  assert.equal(snapshot.stages.length, 6);
  assert.equal(snapshot.stages.every((row) => row.count === 0 && row.late === 0), true);
  assert.equal(snapshot.appointments.today, 0);
  assert.equal(shouldShowTvPipelineStrip({ loadState: 'ready', location: 'all', deals: [], stores: [] }), true);
});

test('sanitize and snapshot keep aggregate counts and drop customer PII', () => {
  const raw = deal({
    stage: 'working',
    customerName: 'Casey Brooks',
    vehicleLabel: '2024 Demo SUV',
  });
  const clean = sanitizeTvPipelineDeal(raw);
  assert.equal(clean.customerName, undefined);
  assert.equal(clean.stage, 'working');
  assert.equal(tvPipelineContainsPii(clean), false);

  const sanitized = sanitizeTvPipelineDeals({ deals: [raw, deal({ stage: 'in_fi', dead: { at: 'now' } })] });
  assert.equal(sanitized.length, 1);
  assert.equal(tvPipelineContainsPii(sanitized), false);

  const buckets = board.bucketTvAppointments(board.sampleShowroomTvAppointments(NOW), NOW, []);
  const snapshot = buildTvPipelineSnapshot({
    buckets,
    nowMs: NOW,
    deals: sanitized,
    sla: TV_PIPELINE_DEMO_SLA,
    location: 'all',
    stores: TV_PIPELINE_DEMO_STORES,
  });
  const leadIn = tvAppointmentLeadIn(buckets, NOW);
  assert.equal(snapshot.appointments.today, leadIn.today);
  assert.equal(tvPipelineContainsPii(snapshot), false);
  assert.equal(JSON.stringify(snapshot).includes('Casey'), false);
  assert.equal(JSON.stringify(snapshot).includes('555-'), false);
  assert.equal(JSON.stringify(snapshot).includes('@'), false);
});

test('demo sample deals stay fictional and honor Lehi / Orem prefixes', () => {
  const samples = sampleTvPipelineDeals(NOW);
  assert.equal(samples.length > 0, true);
  assert.equal(tvPipelineContainsPii(samples), false);
  assert.equal(samples.every((item) => /^[LM]\d+$/.test(String(item.stockNumber))), true);
  const lehi = filterTvPipelineDeals(samples, 'Lehi', TV_PIPELINE_DEMO_STORES);
  const orem = filterTvPipelineDeals(samples, 'Orem', TV_PIPELINE_DEMO_STORES);
  assert.equal(lehi.length + orem.length, samples.length);
  assert.equal(lehi.every((item) => String(item.stockNumber).startsWith('L')), true);
  assert.equal(orem.every((item) => String(item.stockNumber).startsWith('M')), true);
});
