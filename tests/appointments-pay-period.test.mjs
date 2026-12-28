import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  ALL_TIME,
  DUPLICATE_APPOINTMENT_MESSAGE,
  LAST_PAY_PERIOD,
  PAY_PERIOD,
  appointmentInPayPeriod,
  appointmentPeriodLabel,
  appointmentPeriodParams,
  duplicatesHiddenNote,
  formatPayPeriodRange,
  isDuplicateAppointmentConflict,
  isPreviousDenverDay,
  liveOpenCount,
  payPeriodBounds,
  readAppointmentCounts,
  readAppointmentListMeta,
  readAppointmentPeriod,
  silentCloseFields,
  uniqueVisitTotal,
} from '../src/lib/appointment-pay-period.ts';

const read = (rel) =>
  fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

test('pay periods are the Denver 1st–15th and 16th–end of month, including last period across months', () => {
  const midFirst = new Date('2026-12-10T18:00:00.000Z');
  assert.deepEqual(payPeriodBounds(PAY_PERIOD, midFirst), {
    from: '2026-12-01',
    to: '2026-12-15',
    label: 'Dec 1–15, 2026',
  });
  assert.deepEqual(payPeriodBounds(LAST_PAY_PERIOD, midFirst), {
    from: '2026-11-16',
    to: '2026-11-30',
    label: 'Nov 16–30, 2026',
  });

  const midSecond = new Date('2026-12-24T18:00:00.000Z');
  assert.deepEqual(payPeriodBounds(PAY_PERIOD, midSecond), {
    from: '2026-12-16',
    to: '2026-12-31',
    label: 'Dec 16–31, 2026',
  });
  assert.deepEqual(payPeriodBounds(LAST_PAY_PERIOD, midSecond), {
    from: '2026-12-01',
    to: '2026-12-15',
    label: 'Dec 1–15, 2026',
  });

  const january = new Date('2027-01-03T18:00:00.000Z');
  assert.deepEqual(payPeriodBounds(LAST_PAY_PERIOD, january), {
    from: '2026-12-16',
    to: '2026-12-31',
    label: 'Dec 16–31, 2026',
  });
  assert.equal(payPeriodBounds(ALL_TIME, midSecond), null);
});

test('period query params stay on period=, and calendar ISO dates are left to the month view', () => {
  assert.deepEqual(appointmentPeriodParams(PAY_PERIOD), { period: 'pay_period' });
  assert.deepEqual(appointmentPeriodParams(LAST_PAY_PERIOD), { period: 'last_pay_period' });
  assert.deepEqual(appointmentPeriodParams(ALL_TIME), { period: 'all' });
});

test('counts, period, and unique totals are read from either the root or nested data', () => {
  assert.deepEqual(readAppointmentCounts({
    counts: { open: 4, upcoming: 3, completed: 2, cancelled: 1, noShow: 1, pastOpen: 1, duplicatesDropped: 2 },
  }), { open: 4, upcoming: 3, completed: 2, cancelled: 1, noShow: 1, pastOpen: 1, duplicatesDropped: 2 });
  assert.equal(readAppointmentCounts({ data: { appointments: [] } }), null);
  assert.deepEqual(readAppointmentPeriod({
    period: { key: 'pay_period', from: '2026-12-16', to: '2026-12-31', label: 'Dec 16–31' },
  }), {
    key: 'pay_period',
    label: 'Dec 16–31',
    from: '2026-12-16',
    to: '2026-12-31',
  });
  assert.equal(readAppointmentPeriod({ period: { start: '2026-12-16T07:00:00.000Z', end: '2027-01-01T06:59:59.999Z' } })?.start, '2026-12-16T07:00:00.000Z');
  assert.deepEqual(readAppointmentListMeta({ data: { counts: { open: 2 }, period: 'all' } }), {
    counts: { open: 2 },
    period: { key: 'all', label: 'all' },
  });
  assert.equal(liveOpenCount({ open: 7 }, 3), 7);
  assert.equal(liveOpenCount(null, 3), 3);
  assert.equal(uniqueVisitTotal(12, 4), 12);
  assert.equal(uniqueVisitTotal(undefined, 4), 4);
  assert.equal(duplicatesHiddenNote({ duplicatesDropped: 1 }), '1 duplicate hidden');
  assert.equal(duplicatesHiddenNote({ duplicatesDropped: 3 }), '3 duplicates hidden');
  assert.equal(duplicatesHiddenNote({ duplicatesDropped: 0 }), null);
});

test('the active period label prefers the API, then a Denver fallback', () => {
  const now = new Date('2026-12-24T18:00:00.000Z');
  assert.equal(appointmentPeriodLabel(PAY_PERIOD, { label: 'Current period' }, now), 'Current period');
  assert.equal(appointmentPeriodLabel(PAY_PERIOD, { from: '2026-12-16', to: '2026-12-31' }, now), 'Dec 16–31, 2026');
  assert.equal(appointmentPeriodLabel(PAY_PERIOD, null, now), 'Dec 16–31, 2026');
  assert.equal(appointmentPeriodLabel(ALL_TIME, null, now), 'All time');
  assert.equal(formatPayPeriodRange('2026-12-16', '2027-01-15'), 'Dec 16, 2026 – Jan 15, 2027');
});

test('fallback period filtering uses the Denver calendar day of the visit', () => {
  const now = new Date('2026-12-24T18:00:00.000Z');
  assert.equal(appointmentInPayPeriod('2026-12-16T18:00:00.000Z', PAY_PERIOD, now), true);
  assert.equal(appointmentInPayPeriod('2026-12-15T18:00:00.000Z', PAY_PERIOD, now), false);
  assert.equal(appointmentInPayPeriod('2026-12-10T18:00:00.000Z', LAST_PAY_PERIOD, now), true);
  assert.equal(appointmentInPayPeriod('2026-11-01T18:00:00.000Z', ALL_TIME, now), true);
});

test('closing a previous Denver day is silent, and a same-day close is not', () => {
  const now = new Date('2026-12-24T18:00:00.000Z');
  assert.equal(isPreviousDenverDay('2026-12-23T18:00:00.000Z', now), true);
  assert.equal(isPreviousDenverDay('2026-12-24T18:00:00.000Z', now), false);
  assert.deepEqual(silentCloseFields('completed', '2026-12-23T18:00:00.000Z', now), { customerMessagesOff: true });
  assert.deepEqual(silentCloseFields('cancelled', '2026-12-22T18:00:00.000Z', now), { customerMessagesOff: true });
  assert.deepEqual(silentCloseFields('no-show', '2026-12-20T18:00:00.000Z', now), { customerMessagesOff: true });
  assert.deepEqual(silentCloseFields('completed', '2026-12-24T18:00:00.000Z', now), {});
  assert.deepEqual(silentCloseFields('confirmed', '2026-12-20T18:00:00.000Z', now), {});
});

test('duplicate create 409s are recognized without treating a salesperson conflict as a duplicate', () => {
  assert.equal(isDuplicateAppointmentConflict(409, 'An appointment for this customer at that time already exists.'), true);
  assert.equal(isDuplicateAppointmentConflict(409, ''), true);
  assert.equal(isDuplicateAppointmentConflict(409, 'Double-booking conflict: already booked with another customer'), false);
  assert.equal(isDuplicateAppointmentConflict(400, 'already exists'), false);
  assert.equal(DUPLICATE_APPOINTMENT_MESSAGE.includes('already exists'), true);
});

test('the appointments page keeps calendar month dates and adds the pay-period switcher', () => {
  const page = read('app/(dashboard)/crm/appointments/page.tsx');
  const payPeriodControls = read('components/appointments/PayPeriodControls.tsx');
  assert.match(page, /PayPeriodSwitcher/);
  assert.match(payPeriodControls, /This pay period|PERIOD_CHOICES/);
  assert.match(payPeriodControls, /aria-label="Pay period"/);
  assert.match(page, /appointmentPeriodParams\(periodChoice\)/);
  assert.match(page, /startDate: calendarRange\.startDate, endDate: calendarRange\.endDate/);
  assert.doesNotMatch(page, /calendarRange[\s\S]{0,80}periodChoice/);
  assert.match(page, /liveOpenCount\(overviewCounts, upcomingAppointments\.length\)/);
  assert.match(page, /PayPeriodSummary counts=\{overviewCounts\}/);
  assert.match(page, /<BookedTab period=\{periodChoice\} \/>/);
  assert.doesNotMatch(page, /AppointmentTvBoard/);

  const followUp = read('components/appointments/FollowUpPanel.tsx');
  assert.match(followUp, /silentCloseFields\(outcome, startTime\)/);

  const create = read('components/CreateAppointmentModal.tsx');
  assert.match(create, /DUPLICATE_APPOINTMENT_MESSAGE/);
  assert.match(create, /Appointment already exists/);

  const booked = read('components/BookedTab.tsx');
  assert.match(booked, /filters\.startDate = range\.start/);
  assert.match(booked, /filters\.period = period/);
});
