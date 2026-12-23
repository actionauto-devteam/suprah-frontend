import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

function load(relative) {
  const filename = fileURLToPath(new URL(`../src/${relative}.ts`, import.meta.url));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  const require = (id) => (id.startsWith('@/') && !id.startsWith('@/types/') ? load(id.slice(2)) : {});
  new Function('exports', 'require', 'module', outputText)(cjs.exports, require, cjs);
  return cjs.exports;
}

const {
  TV_ALL_LOCATIONS,
  TV_BOARD_PATH,
  bucketTvAppointments,
  groupTvCardsByTime,
  isTvToday,
  matchesTvLocation,
  mergeTvAppointments,
  normalizeTvLocation,
  cleanTvCustomerName,
  sampleBusyTvAppointments,
  sampleShowroomTvAppointments,
  sampleTvAppointments,
  stripPrivateContactDetails,
  isTvConfirmed,
  isTvNeedsFollowUp,
  isTvTerminalStatus,
  tvDaySummary,
  tvEarlierPageSize,
  tvShortCustomerName,
  formatTvCustomerName,
  parseTvNamesQuery,
  resolveTvNamesMode,
  tvComingColumns,
  defaultTvSpotifyEmbed,
  TV_SPOTIFY_PRESETS,
  tvComingPageSize,
  tvConfirmationLabel,
  tvCountdownLabel,
  tvFitPageSize,
  tvNowPageSize,
  tvUnconfirmedCount,
  tvUpcomingSummary,
  toTvFloorCard,
  parseTvMusicQuery,
  resolveTvMusicOpen,
  tvBoardHref,
  tvClockParts,
  tvCustomerName,
  tvLocationChoices,
  tvNoteSnippet,
  tvPage,
  tvStoreLabel,
  tvTodayRange,
} = load('lib/appointment-tv-board');
const { mdtWallTimeToUtc } = load('lib/timezone');

const STORES = [
  { code: 'lehi', name: 'Action Auto - Lehi', address: '170 W State Street Lehi Utah, 84043' },
  { code: 'orem', name: 'Action Auto - Orem', address: '273 S State Street Orem Utah, 84058' },
];

const denver = (hour, minute = 0, day = 23) =>
  mdtWallTimeToUtc(2026, 12, day, hour, minute).getTime();

function apt(overrides = {}) {
  const start = overrides.startTime ?? new Date(denver(10)).toISOString();
  return {
    _id: 'a1',
    title: 'Test Drive',
    description: 'Bring license',
    startTime: start,
    endTime: new Date(Date.parse(start) + 60 * 60_000).toISOString(),
    location: 'Action Auto - Orem, 273 S State Street Orem Utah, 84058',
    storeCode: 'orem',
    type: 'in-person',
    status: 'scheduled',
    entryType: 'appointment',
    customerBooking: { firstName: 'Alex', lastName: 'Rivera', phone: '(801) 555-0142', email: 'alex@example.com' },
    salesperson: { name: 'Taylor Kim' },
    cars: [{ name: '2026 Demo Compact SUV', stockNumber: 'DEMO-102' }],
    ...overrides,
  };
}

test('Denver today uses Mountain Time, including late-evening UTC dates', () => {
  // 11:30 PM MST on Dec 23 is 6:30 AM UTC on Dec 24.
  const late = denver(23, 30);
  assert.equal(isTvToday(new Date(denver(10)).toISOString(), late), true);
  assert.equal(isTvToday(new Date(denver(10, 0, 24)).toISOString(), late), false);
  const range = tvTodayRange(late);
  assert.equal(range.day, '2026-12-23');
  assert.equal(range.start, '2026-12-23T07:00:00.000Z');
  const clock = tvClockParts(denver(17, 5));
  assert.match(clock.date, /December 23, 2026/);
  assert.match(clock.time, /5:05/);
  assert.equal(clock.zone === 'MST' || clock.zone === 'MDT', true);
});

test('customer names stay on the board and phones or emails never do', () => {
  assert.equal(tvCustomerName(apt()), 'Alex Rivera');
  assert.equal(tvCustomerName(apt({ customerBooking: { phone: '(801) 555-0142', email: 'alex@example.com' } })), '');
  assert.equal(tvCustomerName(apt({ customerBooking: { customerName: '8015550142' } })), '');
  assert.equal(tvCustomerName(apt({ customerBooking: { firstName: 'Casey', lastName: 'Brooks' } })), 'Casey Brooks');
  assert.equal(cleanTvCustomerName('Alex .'), 'Alex');
  assert.equal(cleanTvCustomerName('Sam -'), 'Sam');
  assert.equal(tvCustomerName(apt({ customerBooking: { firstName: 'Alex .', lastName: '' } })), 'Alex');
  assert.equal(tvCustomerName(apt({ customerBooking: { firstName: 'Sam', lastName: '-' } })), 'Sam');
});

test('notes keep the floor snippet and drop phone numbers and emails', () => {
  assert.equal(stripPrivateContactDetails('Call (801) 555-0142 before arriving'), 'Call before arriving');
  assert.equal(stripPrivateContactDetails('Email alex@example.com or call (801) 555-0199'), 'Email or call');
  assert.equal(tvNoteSnippet(apt({ description: 'Call (801) 555-0142 before arriving' })), 'Call before arriving');
  const card = toTvFloorCard(apt({ description: 'Text 801.555.0142 when here' }));
  assert.equal(card.note.includes('801'), false);
  assert.equal(card.customerName, 'Alex Rivera');
  assert.equal(JSON.stringify(card).includes('555-0142'), false);
  assert.equal(JSON.stringify(card).includes('alex@example.com'), false);
});

test('location labels and filters keep Lehi and Orem apart', () => {
  const orem = apt();
  const lehi = apt({
    _id: 'a2',
    storeCode: 'lehi',
    location: 'Action Auto - Lehi, 170 W State Street Lehi Utah, 84043',
  });
  assert.equal(tvStoreLabel(orem, STORES), 'Orem');
  assert.equal(tvStoreLabel(lehi, STORES), 'Lehi');
  assert.equal(normalizeTvLocation(''), TV_ALL_LOCATIONS);
  assert.equal(normalizeTvLocation('Lehi'), 'Lehi');
  assert.equal(matchesTvLocation(orem, 'all', STORES), true);
  assert.equal(matchesTvLocation(orem, 'Orem', STORES), true);
  assert.equal(matchesTvLocation(orem, 'Lehi', STORES), false);
  assert.equal(matchesTvLocation(lehi, 'lehi', STORES), true);
  assert.deepEqual(
    tvLocationChoices([orem, lehi], STORES).map((choice) => choice.label),
    ['All', 'Lehi', 'Orem'],
  );
  assert.equal(tvBoardHref('all'), TV_BOARD_PATH);
  assert.equal(tvBoardHref('Lehi'), `${TV_BOARD_PATH}?location=Lehi`);
  assert.equal(tvBoardHref('Lehi', { demo: '1', music: '1' }), `${TV_BOARD_PATH}?location=Lehi&demo=1&music=1`);
});

test('music query and remembered toggle decide whether the TV opens with the player', () => {
  assert.equal(parseTvMusicQuery('1'), true);
  assert.equal(parseTvMusicQuery('0'), false);
  assert.equal(parseTvMusicQuery(''), null);
  assert.equal(resolveTvMusicOpen('1', '0'), true);
  assert.equal(resolveTvMusicOpen('0', '1'), false);
  assert.equal(resolveTvMusicOpen(null, '1'), true);
  assert.equal(resolveTvMusicOpen(undefined, null), false);
});

test('TV names stay private by default and can switch to full names', () => {
  assert.equal(formatTvCustomerName('Sarah Martinez'), 'Sarah M.');
  assert.equal(formatTvCustomerName('Noah Rash', 'short'), 'Noah R.');
  assert.equal(formatTvCustomerName('Jordan'), 'Jordan');
  assert.equal(formatTvCustomerName(''), 'Guest');
  assert.equal(formatTvCustomerName('   '), 'Guest');
  assert.equal(formatTvCustomerName(null), 'Guest');
  assert.equal(formatTvCustomerName('Ana De La Cruz'), 'Ana C.');
  assert.equal(formatTvCustomerName('  Sarah   Martinez  '), 'Sarah M.');
  assert.equal(formatTvCustomerName('Alex .'), 'Alex');
  assert.equal(formatTvCustomerName('Sam -'), 'Sam');
  assert.equal(formatTvCustomerName('Sarah Martinez', 'full'), 'Sarah Martinez');
  assert.equal(formatTvCustomerName('Ana De La Cruz', 'full'), 'Ana De La Cruz');
  assert.equal(formatTvCustomerName('  Noah   Rash  ', 'full'), 'Noah Rash');
  assert.equal(tvShortCustomerName('Avery Cole'), 'Avery C.');
  assert.equal(parseTvNamesQuery('full'), 'full');
  assert.equal(parseTvNamesQuery('short'), 'short');
  assert.equal(parseTvNamesQuery(''), null);
  assert.equal(resolveTvNamesMode('full', 'short'), 'full');
  assert.equal(resolveTvNamesMode('short', 'full'), 'short');
  assert.equal(resolveTvNamesMode(null, 'full'), 'full');
  assert.equal(resolveTvNamesMode(undefined, null), 'short');
  assert.equal(tvBoardHref('all', { demo: 'busy', music: '1' }), `${TV_BOARD_PATH}?demo=busy&music=1`);
  assert.equal(tvBoardHref('all', { demo: 'busy', music: '1', names: 'full' }), `${TV_BOARD_PATH}?demo=busy&music=1&names=full`);
});

test('the board progresses through before-first, live, and end of day', () => {
  const morning = apt({ _id: 'am', startTime: new Date(denver(10)).toISOString() });
  const noon = apt({
    _id: 'noon',
    startTime: new Date(denver(12)).toISOString(),
    customerBooking: { firstName: 'Alex', lastName: 'Rivera' },
  });
  const later = apt({
    _id: 'pm',
    startTime: new Date(denver(15)).toISOString(),
    customerBooking: { firstName: 'Sam', lastName: 'Patel' },
  });

  const before = bucketTvAppointments([morning, noon, later], denver(8), STORES);
  assert.equal(before.phase, 'before-first');
  assert.equal(before.now.length, 0);
  assert.equal(before.upNext.map((card) => card.id).join(','), 'am,noon');
  assert.equal(before.comingUp.map((card) => card.id).join(','), 'pm');

  const live = bucketTvAppointments([morning, noon, later], denver(10, 10), STORES);
  assert.equal(live.phase, 'live');
  assert.equal(live.now.map((card) => card.id).join(','), 'am');
  assert.equal(live.upNext.length, 0);
  assert.equal(live.comingUp.map((card) => card.id).join(','), 'noon,pm');

  const imminent = bucketTvAppointments([morning, noon, later], denver(11, 40), STORES);
  assert.equal(imminent.now.length, 0);
  assert.equal(imminent.upNext.map((card) => card.id).join(','), 'noon');
  assert.equal(imminent.comingUp.map((card) => card.id).join(','), 'pm');
  assert.equal(imminent.earlier.map((card) => card.id).join(','), 'am');

  const done = bucketTvAppointments(
    [
      { ...morning, status: 'completed' },
      { ...noon, status: 'no-show' },
      { ...later, status: 'cancelled' },
    ],
    denver(16),
    STORES,
  );
  assert.equal(done.phase, 'end-of-day');
  assert.equal(done.remainingCount, 0);
  assert.equal(done.earlierCount, 3);
});

test('status changes move a card off the floor without dropping the rest of the day', () => {
  const keep = apt({ _id: 'keep', startTime: new Date(denver(14)).toISOString() });
  const cancelled = apt({ _id: 'gone', status: 'cancelled', startTime: new Date(denver(13)).toISOString() });
  const board = bucketTvAppointments([keep, cancelled], denver(12, 50), STORES);
  assert.equal(board.earlier.some((card) => card.id === 'gone'), true);
  assert.equal(board.upNext.some((card) => card.id === 'keep') || board.comingUp.some((card) => card.id === 'keep'), true);
  assert.equal(board.now.concat(board.upNext, board.comingUp).some((card) => card.id === 'gone'), false);
});

test('location filtering, grouping, paging, and merge stay stable', () => {
  const orem = apt({ _id: 'orem' });
  const lehi = apt({
    _id: 'lehi',
    storeCode: 'lehi',
    location: 'Action Auto - Lehi, 170 W State Street Lehi Utah, 84043',
    startTime: new Date(denver(10)).toISOString(),
  });
  const onlyLehi = bucketTvAppointments([orem, lehi], denver(8), STORES, 'Lehi');
  assert.equal(onlyLehi.upNext.concat(onlyLehi.comingUp).every((card) => card.storeLabel === 'Lehi'), true);
  assert.equal(onlyLehi.upNext.concat(onlyLehi.comingUp).some((card) => card.id === 'orem'), false);

  const grouped = groupTvCardsByTime([
    toTvFloorCard(orem, STORES),
    toTvFloorCard(lehi, STORES),
  ]);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].cards.length, 2);

  const paged = tvPage(['a', 'b', 'c', 'd', 'e'], 1, 2);
  assert.deepEqual(paged.items, ['c', 'd']);
  assert.equal(paged.pages, 3);
  assert.deepEqual(tvPage(['a', 'b', 'c'], 1, 2).items, ['c']);
  assert.deepEqual(tvPage(['a', 'b', 'c'], 2, 2).items, ['a', 'b']);

  const merged = mergeTvAppointments([orem], [{ ...orem, status: 'confirmed' }, lehi]);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((item) => item._id === 'orem').status, 'confirmed');
});

test('busy-day paging keeps three Now cards on one TV row and fits leftover height', () => {
  assert.equal(tvFitPageSize(200, 96, 8), 2);
  assert.equal(tvFitPageSize(40, 96, 8), 1);
  assert.equal(tvFitPageSize(0, 96, 8), 1);
  assert.equal(tvNowPageSize(3, true), 3);
  assert.equal(tvNowPageSize(5, true), 3);
  assert.equal(tvNowPageSize(5, false), 5);
  const busy = sampleBusyTvAppointments(denver(11, 5));
  const board = bucketTvAppointments(busy, denver(11, 5), STORES);
  assert.equal(board.now.length, 3);
  assert.equal(board.comingUp.length, 12);
  assert.equal(board.earlierCount, 8);
  assert.equal(board.earlier.length, 8);
  assert.equal(board.comingUp.every((card) => String(card.stockNumber).startsWith('DEMO-')), true);
  assert.equal(tvUnconfirmedCount(board.comingUp) > 0, true);
  assert.equal(board.comingUp.some((card) => card.status === 'confirmed'), true);
  const spanMs = board.comingUp[board.comingUp.length - 1].startMs - board.comingUp[0].startMs;
  assert.equal(spanMs >= 4 * 60 * 60_000, true);
  const pages = tvPage(board.comingUp, 0, tvFitPageSize(180, 80, 8));
  assert.equal(pages.pages > 1, true);
  assert.equal(pages.items.length <= 2, true);
});

test('upcoming confirmation, countdown, and compact paging stay TV-readable', () => {
  assert.equal(isTvConfirmed('confirmed'), true);
  assert.equal(isTvConfirmed('scheduled'), false);
  assert.equal(tvConfirmationLabel('confirmed'), 'CONFIRMED');
  assert.equal(tvConfirmationLabel('scheduled'), 'UNCONFIRMED');
  assert.equal(tvConfirmationLabel('pending'), 'UNCONFIRMED');
  assert.equal(tvCountdownLabel(denver(12, 40), denver(12, 5)), 'in 35m');
  assert.equal(tvCountdownLabel(denver(14, 5), denver(12, 5)), 'in 2h');
  assert.equal(tvCountdownLabel(denver(12, 0), denver(12, 5)), '');
  const cards = [
    { status: 'confirmed' },
    { status: 'scheduled' },
    { status: 'scheduled' },
    { status: 'confirmed' },
  ];
  assert.equal(tvUnconfirmedCount(cards), 2);
  assert.equal(tvUpcomingSummary(cards), '4 upcoming · 2 unconfirmed');
  assert.equal(tvUpcomingSummary([{ status: 'confirmed' }]), '1 upcoming');
  assert.equal(tvComingColumns(12, true), 2);
  assert.equal(tvComingColumns(4, true), 2);
  assert.equal(tvComingColumns(5, true), 2);
  assert.equal(tvComingColumns(3, true), 1);
  assert.equal(tvComingColumns(5, false), 1);
  assert.equal(tvComingColumns(12, false), 1);
  assert.equal(tvComingPageSize(342, 52, 2, 6), 12);
  assert.equal(tvComingPageSize(168, 52, 2, 6), 6);
});

test('full-day summary counts active visits, cancelled visits, and follow-up', () => {
  const morningDone = apt({ _id: 'done', status: 'completed', startTime: new Date(denver(9)).toISOString() });
  const morningOpen = apt({
    _id: 'open',
    status: 'scheduled',
    startTime: new Date(denver(9, 30)).toISOString(),
    customerBooking: { firstName: 'Sam', lastName: 'Patel' },
  });
  const cancelled = apt({ _id: 'gone', status: 'cancelled', startTime: new Date(denver(10)).toISOString() });
  const live = apt({
    _id: 'live',
    status: 'confirmed',
    startTime: new Date(denver(11)).toISOString(),
    customerBooking: { firstName: 'Casey', lastName: 'Brooks' },
  });
  const later = apt({
    _id: 'later',
    status: 'scheduled',
    startTime: new Date(denver(14)).toISOString(),
    customerBooking: { firstName: 'Riley', lastName: 'Chen' },
  });
  const nowMs = denver(11, 10);
  const board = bucketTvAppointments([morningDone, morningOpen, cancelled, live, later], nowMs, STORES);
  const summary = tvDaySummary(board, nowMs);
  assert.equal(summary.today, 4);
  assert.equal(summary.cancelled, 1);
  assert.equal(summary.left, 2);
  assert.equal(summary.unconfirmed, 1);
  assert.equal(summary.followUp, 1);
  assert.equal(summary.label, '4 today · 1 cancelled · 2 left · 1 unconfirmed · 1 follow-up');
  assert.equal(tvDaySummary(bucketTvAppointments([live, later], nowMs, STORES), nowMs).label.includes('cancelled'), false);
});

test('isTvNeedsFollowUp flags past unmarked visits and ignores terminal ones', () => {
  const nowMs = denver(12);
  const pastOpen = toTvFloorCard(apt({ status: 'scheduled', startTime: new Date(denver(10)).toISOString() }));
  const pastPending = toTvFloorCard(apt({ status: 'pending', startTime: new Date(denver(10)).toISOString() }));
  const pastConfirmed = toTvFloorCard(apt({ status: 'confirmed', startTime: new Date(denver(10)).toISOString() }));
  const pastDone = toTvFloorCard(apt({ status: 'completed', startTime: new Date(denver(10)).toISOString() }));
  const pastNoShow = toTvFloorCard(apt({ status: 'no-show', startTime: new Date(denver(10)).toISOString() }));
  const pastCancelled = toTvFloorCard(apt({ status: 'cancelled', startTime: new Date(denver(10)).toISOString() }));
  const stillLive = toTvFloorCard(apt({ status: 'scheduled', startTime: new Date(denver(11, 30)).toISOString() }));
  assert.equal(isTvNeedsFollowUp(pastOpen, nowMs), true);
  assert.equal(isTvNeedsFollowUp(pastPending, nowMs), true);
  assert.equal(isTvNeedsFollowUp(pastConfirmed, nowMs), true);
  assert.equal(isTvNeedsFollowUp(pastDone, nowMs), false);
  assert.equal(isTvNeedsFollowUp(pastNoShow, nowMs), false);
  assert.equal(isTvNeedsFollowUp(pastCancelled, nowMs), false);
  assert.equal(isTvNeedsFollowUp(stillLive, nowMs), false);
  assert.equal(isTvTerminalStatus('completed'), true);
  assert.equal(isTvTerminalStatus('scheduled'), false);
  assert.equal(tvEarlierPageSize(80, 24, 4, 6), 8);
  assert.equal(tvEarlierPageSize(200, 24, 4, 6), 12);
});

test('busy demo keeps every earlier visit, including unmarked follow-up', () => {
  const busy = sampleBusyTvAppointments(denver(11, 5));
  const board = bucketTvAppointments(busy, denver(11, 5), STORES);
  assert.equal(board.earlier.length >= 8, true);
  assert.equal(board.earlier.length, board.earlierCount);
  assert.equal(board.earlier.every((card) => String(card.stockNumber).startsWith('DEMO-')), true);
  assert.equal(board.earlier.some((card) => card.status === 'completed'), true);
  assert.equal(board.earlier.some((card) => card.status === 'no-show'), true);
  assert.equal(board.earlier.some((card) => card.status === 'cancelled'), true);
  const followUp = board.earlier.filter((card) => isTvNeedsFollowUp(card, denver(11, 5)));
  assert.equal(followUp.length >= 3, true);
  assert.equal(followUp.length <= 4, true);
  const summary = tvDaySummary(board, denver(11, 5));
  assert.equal(summary.cancelled, 1);
  assert.equal(summary.today, board.now.length + board.upNext.length + board.comingUp.length + board.earlier.length - 1);
  assert.equal(summary.followUp, followUp.length);
  assert.equal(JSON.stringify(busy).includes('555-'), false);
  assert.equal(JSON.stringify(busy).includes('@'), false);
});

test('seasonal TV Spotify defaults follow the America/Denver month', () => {
  const christmas = 'https://open.spotify.com/embed/playlist/0CJhLwbVxqVHNHqLiiyZmE';
  const cozy = 'https://open.spotify.com/embed/playlist/5vVSfOsF8YRueAI1dOI0Lh';
  assert.equal(defaultTvSpotifyEmbed(mdtWallTimeToUtc(2026, 12, 1, 0, 0).getTime()), christmas);
  assert.equal(defaultTvSpotifyEmbed(mdtWallTimeToUtc(2026, 12, 31, 23, 59).getTime()), christmas);
  assert.equal(defaultTvSpotifyEmbed(mdtWallTimeToUtc(2027, 1, 1, 0, 1).getTime()), cozy);
  assert.equal(defaultTvSpotifyEmbed(mdtWallTimeToUtc(2026, 7, 4, 12, 0).getTime()), cozy);
  assert.equal(defaultTvSpotifyEmbed(mdtWallTimeToUtc(2026, 11, 30, 18, 0).getTime()), cozy);
  assert.equal(TV_SPOTIFY_PRESETS.length, 5);
  assert.equal(TV_SPOTIFY_PRESETS[0].id, 'christmas-jazz');
  assert.equal(TV_SPOTIFY_PRESETS[1].id, 'cozy-coffee-jazz');
});

test('showroom preview keeps one now, one up next, five upcoming, and earlier chips', () => {
  const samples = sampleShowroomTvAppointments(denver(13, 30));
  const board = bucketTvAppointments(samples, denver(13, 30), STORES);
  assert.equal(board.now.length, 1);
  assert.equal(board.upNext.length, 1);
  assert.equal(board.comingUp.length, 5);
  assert.equal(board.earlier.length >= 8, true);
  assert.equal(board.earlier.length <= 10, true);
  assert.equal(JSON.stringify(samples).includes('555-'), false);
  assert.equal(JSON.stringify(samples).includes('@'), false);
  assert.equal(samples.every((item) => String(item.cars?.[0]?.stockNumber || '').startsWith('DEMO-')), true);
});

test('sample preview data covers both stores and hides the phone in the note', () => {
  const samples = sampleTvAppointments(denver(10, 15));
  assert.equal(samples.length >= 8, true);
  const board = bucketTvAppointments(samples, denver(10, 15), STORES);
  assert.equal(board.now.length > 0, true);
  const phoneCard = samples.find((item) => item._id === 'demo-5');
  assert.equal(tvNoteSnippet(phoneCard).includes('801'), false);
  const lehi = bucketTvAppointments(samples, denver(10, 15), STORES, 'Lehi');
  assert.equal(lehi.now.concat(lehi.upNext, lehi.comingUp, lehi.earlier).every((card) => card.storeLabel === 'Lehi'), true);
});
