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

const board = loadLib('leaderboard-board');

const metric = (key, format, unit, better = 'high') => ({ key, group: 'Inbox', label: key, unit, format, better, tabs: ['employees'], ready: true });
const row = (id, name, values, subtitle = '') => ({ id, name, subtitle, avatar: '', former: false, values });

test('numbers show the way each metric is read', () => {
  assert.equal(board.formatValue(1234, 'count'), '1,234');
  assert.equal(board.formatValue(0.75, 'duration'), '45s');
  assert.equal(board.formatValue(12, 'duration'), '12m');
  assert.equal(board.formatValue(65, 'duration'), '1h 5m');
  assert.equal(board.formatValue(120, 'duration'), '2h');
  assert.equal(board.formatValue(4.56, 'rating'), '4.6');
  assert.equal(board.formatValue(1234.5, 'money'), '$1,234.50');
  assert.equal(board.formatValue(2.5, 'credit'), '2.5');
  assert.equal(board.formatValue(3, 'credit'), '3');
  assert.equal(board.formatValue(null, 'count'), '—');
  assert.equal(board.formatValue(undefined, 'credit'), '—');
});

test('totals use the right unit for one or many', () => {
  const reviews = metric('total_reviews', 'count', ['review', 'reviews']);
  assert.equal(board.unitFor(reviews, 1), 'review');
  assert.equal(board.unitFor(reviews, 6), 'reviews');
  assert.equal(board.totalLabel(reviews, 1), '1 review');
  assert.equal(board.totalLabel(metric('total_conversations', 'count', ['conversation', 'conversations']), 314), '314 conversations');
  assert.equal(board.totalLabel(metric('cars_sold', 'credit', ['car sold', 'cars sold']), 2.5), '2.5 cars sold');
  assert.equal(board.totalLabel(metric('first_response_time', 'duration', ['response', 'responses'], 'low'), 4), '4m median');
  assert.equal(board.totalLabel(metric('average_review_rating', 'rating', ['rating', 'ratings']), 4.62), '4.6 average');
  assert.equal(board.totalLabel(reviews, null), '—');
});

test('sorting keeps empty values last, breaks ties by name, and ranks 1 to N', () => {
  const rows = [
    row('a', 'Zed', { calls: 3 }),
    row('b', 'Amy', { calls: 3 }),
    row('c', 'Bob', { calls: null }),
    row('d', 'Cal', { calls: 9 }),
  ];
  assert.deepEqual(board.sortRows(rows, 'calls', 'desc').map((r) => r.id), ['d', 'b', 'a', 'c']);
  assert.deepEqual(board.sortRows(rows, 'calls', 'asc').map((r) => r.id), ['b', 'a', 'd', 'c']);
  assert.deepEqual(board.rankRows(rows, 'calls', 'desc').map((r) => `${r.rank}:${r.id}`), ['1:d', '2:b', '3:a', '4:c']);
  assert.equal(board.defaultDirection({ better: 'low' }), 'asc');
  assert.equal(board.defaultDirection({ better: 'high' }), 'desc');
});

test('search ignores case and accents and looks at the name and job title', () => {
  const pinero = row('p', 'Mary Christine Piñero', {}, 'Sales Representative');
  assert.equal(board.matchesSearch(pinero, 'pinero'), true);
  assert.equal(board.matchesSearch(pinero, 'SALES rep'), true);
  assert.equal(board.matchesSearch(pinero, 'lehi'), false);
  assert.equal(board.matchesSearch(pinero, '   '), true);
});

test('the CSV has a header, the rows in order, a Totals row and a formula guard', () => {
  const metrics = [
    metric('total_conversations', 'count', ['conversation', 'conversations']),
    metric('amount', 'money', ['dollar', 'dollars']),
    metric('cars_sold', 'credit', ['car sold', 'cars sold']),
  ];
  const ranked = board.rankRows([row('a', '=cmd()', { total_conversations: 3, amount: 10.5, cars_sold: 2.5 }, 'Sales, Lead'), row('b', 'Bea', { total_conversations: 5, amount: null, cars_sold: 1 })], 'total_conversations', 'desc');
  const csv = board.buildBoardCsv({ tab: 'employees', metrics, rows: ranked, totals: { total_conversations: 7, amount: 10.5, cars_sold: 3.5 } });
  assert.equal(csv.charCodeAt(0), 0xfeff);
  const lines = csv.slice(1).trimEnd().split('\r\n');
  assert.equal(lines[0], 'Rank,Name,Job title,total_conversations,amount (USD),cars_sold');
  assert.equal(lines[1], '1,Bea,,5,,1');
  assert.equal(lines[2], `2,'=cmd(),"Sales, Lead",3,10.50,2.5`);
  assert.equal(lines[3], 'Totals,,,7,10.50,3.5');
  const locations = board.buildBoardCsv({ tab: 'locations', metrics: [metrics[0]], rows: [], totals: { total_conversations: 0 } });
  assert.equal(locations.slice(1).split('\r\n')[0], 'Rank,Location,Address,total_conversations');
  assert.equal(board.boardFileName('employees', { from: '2026-11-30', to: '2026-12-03' }), 'leaderboard_employees_2026-11-30_to_2026-12-03.csv');
});

test('time zone labels follow the saved zone, including daylight time', () => {
  assert.equal(board.zoneOffsetLabel('America/Denver', new Date('2026-12-03T12:00:00Z')), 'GMT-7');
  assert.equal(board.zoneOffsetLabel('America/Denver', new Date('2026-07-01T12:00:00Z')), 'GMT-6');
  assert.equal(board.zoneOffsetLabel('Asia/Manila', new Date('2026-12-03T12:00:00Z')), 'GMT+8');
  assert.equal(board.zoneLongName('America/Denver', new Date('2026-12-03T12:00:00Z')), 'Mountain Time');
  assert.equal(board.zoneLine('America/Denver', new Date('2026-12-03T12:00:00Z')), 'Data displayed in Mountain Time (GMT-7)');
  assert.equal(board.zoneOptionLabel('Asia/Manila', new Date('2026-12-03T12:00:00Z')), 'GMT+8 - Asia/Manila');
  assert.equal(board.todayInZone('Asia/Manila', new Date('2026-12-03T20:00:00Z')), '2026-12-04');
  assert.equal(board.todayInZone('America/Denver', new Date('2026-12-03T05:00:00Z')), '2026-12-02');
  assert.equal(board.zoneOptions()[0], 'America/Denver');
});

test('the period list matches the target, in order, with Week to Date first picked', () => {
  assert.deepEqual(board.PERIODS.map((p) => p.label), ['Today', 'Yesterday', 'Week to Date', 'Last Week', 'Month to Date', 'Last 30 Days', 'Last Month', 'Year to Date', 'Last Year', 'Last 12 Months', 'Custom']);
  assert.equal(board.DEFAULT_PERIOD, 'week_to_date');
  assert.equal(board.showingLabel('employees', 43), 'Showing 43 employees');
  assert.equal(board.showingLabel('employees', 1), 'Showing 1 employee');
  assert.equal(board.showingLabel('locations', 2), 'Showing 2 locations');
  assert.equal(board.initialsOf('Mary Christine Piñero'), 'MC');
  const afterMidnight = new Date('2026-12-04T07:00:01.000Z');
  assert.equal(board.isLiveBoard({ preset: 'today', to: '2026-12-03', timezone: 'America/Denver' }, afterMidnight), true);
  assert.equal(board.isLiveBoard({ preset: 'week_to_date', to: '2026-12-03', timezone: 'America/Denver' }, afterMidnight), true);
  assert.equal(board.isLiveBoard({ preset: 'last_week', to: '2026-11-29', timezone: 'America/Denver' }, afterMidnight), false);
  assert.equal(board.isLiveBoard({ preset: 'custom', to: '2026-12-04', timezone: 'America/Denver' }, afterMidnight), true);
  assert.equal(board.isLiveBoard({ preset: 'custom', to: '2026-12-03', timezone: 'America/Denver' }, afterMidnight), false);
  assert.equal(board.initialsOf('Pilot Recon (Switching)'), 'PR');
  assert.equal(board.initialsOf('  (Off) desk  '), 'OD');
  assert.equal(board.initialsOf('Ivan'), 'IV');
  assert.equal(board.avatarColor('Ivan Morfin'), board.avatarColor('Ivan Morfin'));
});
