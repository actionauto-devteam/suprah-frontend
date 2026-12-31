import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  FOLLOW_UP_DAYS,
  calendarGridDays,
  endedAtMs,
  followUpAppointments,
  mergeAppointments,
  needsFollowUp,
  readAppointmentList,
} from '../src/lib/appointment-follow-up.ts';
import { mdtCalendarDate, mdtDayRangeUtc } from '../src/lib/timezone.ts';
import { appointmentLeadLink, linkedLeadId } from '../src/lib/appointment-lead-link.ts';

// Appointments page (2026-12-12): a Follow up tab for appointments that ended
// but were never marked, plus three fixes (the last day of the month, the
// week/day/agenda days outside the month, and lists that hid the newest
// appointments once someone had more than 500).
const read = (rel) =>
  fs.readFileSync(fileURLToPath(new URL(`../src/${rel}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NOW = Date.parse('2026-12-12T20:00:00.000Z');
const at = (ms) => new Date(ms).toISOString();
const apt = (id, fields) => ({ _id: id, status: 'scheduled', entryType: 'appointment', ...fields });

test('an appointment needs follow up once it has ended, for 30 days, until it is marked', () => {
  assert.equal(FOLLOW_UP_DAYS, 30);
  const ended = (status, endedAgo) => apt('a', { status, startTime: at(NOW - endedAgo - HOUR), endTime: at(NOW - endedAgo) });

  assert.equal(needsFollowUp(ended('scheduled', HOUR), NOW), true);
  assert.equal(needsFollowUp(ended('confirmed', 2 * DAY), NOW), true);
  assert.equal(needsFollowUp(ended('scheduled', 30 * DAY), NOW), true, 'day 30 is still in');
  assert.equal(needsFollowUp(ended('scheduled', 30 * DAY + 1), NOW), false, 'older than 30 days drops off');
  assert.equal(needsFollowUp(ended('scheduled', 0), NOW), true, 'ends right now');

  // Marked or cancelled ones are done.
  for (const status of ['completed', 'no-show', 'cancelled', undefined]) {
    assert.equal(needsFollowUp(ended(status, HOUR), NOW), false, String(status));
  }
});

test('an appointment still going on, or later today, is not in Follow up yet', () => {
  const running = apt('a', { startTime: at(NOW - HOUR), endTime: at(NOW + HOUR) });
  const later = apt('b', { startTime: at(NOW + 2 * HOUR), endTime: at(NOW + 3 * HOUR) });
  assert.equal(needsFollowUp(running, NOW), false);
  assert.equal(needsFollowUp(later, NOW), false);
  assert.equal(needsFollowUp(running, NOW + HOUR), true, 'it joins the list the moment it ends');
});

test('only customer appointments are followed up, not events, tasks or reminders', () => {
  const base = { startTime: at(NOW - 2 * HOUR), endTime: at(NOW - HOUR) };
  for (const entryType of ['event', 'task', 'reminder']) {
    assert.equal(needsFollowUp(apt('a', { ...base, entryType }), NOW), false, entryType);
  }
  assert.equal(needsFollowUp(apt('a', base), NOW), true);
  // Older records have no entry type; the server treats them as appointments.
  assert.equal(needsFollowUp({ _id: 'a', status: 'scheduled', ...base }, NOW), true);
  assert.equal(needsFollowUp(null, NOW), false);
  assert.equal(needsFollowUp(undefined, NOW), false);
});

test('the end time is used, or the start time when an old record has no end', () => {
  assert.equal(endedAtMs({ startTime: at(NOW - 2 * HOUR), endTime: at(NOW - HOUR) }), NOW - HOUR);
  assert.equal(endedAtMs({ startTime: at(NOW - 2 * HOUR) }), NOW - 2 * HOUR);
  assert.equal(endedAtMs({ startTime: at(NOW - 2 * HOUR), endTime: '' }), NOW - 2 * HOUR);
  assert.equal(endedAtMs({ startTime: at(NOW - 2 * HOUR), endTime: 'not a date' }), NOW - 2 * HOUR);
  assert.ok(Number.isNaN(endedAtMs({})));
  // No usable time at all: never listed.
  assert.equal(needsFollowUp(apt('a', { startTime: 'not a date' }), NOW), false);
});

test('Follow up lists each appointment once, the most recently ended first', () => {
  const older = apt('old', { startTime: at(NOW - 5 * DAY - HOUR), endTime: at(NOW - 5 * DAY) });
  const newer = apt('new', { startTime: at(NOW - 2 * HOUR), endTime: at(NOW - HOUR) });
  const middle = apt('mid', { startTime: at(NOW - DAY - HOUR), endTime: at(NOW - DAY) });
  const done = apt('done', { status: 'completed', startTime: at(NOW - 3 * HOUR), endTime: at(NOW - 2 * HOUR) });
  // Today's appointment comes in both the past and upcoming lists.
  const list = followUpAppointments([older, newer, middle, done, { ...newer }], NOW);
  assert.deepEqual(list.map((a) => a._id), ['new', 'mid', 'old']);
  assert.deepEqual(followUpAppointments([], NOW), []);
});

test('the past and upcoming lists merge into one copy of each appointment, the newer copy winning', () => {
  const pastCopy = { _id: 'x', status: 'scheduled', note: 'past' };
  const upcomingCopy = { _id: 'x', status: 'completed', note: 'upcoming' };
  const merged = mergeAppointments([pastCopy, { _id: 'y' }], [upcomingCopy]);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((a) => a._id === 'x').note, 'upcoming');
  // Ids from the server can be objects; they still match by their text.
  const objectId = { toString: () => 'z' };
  assert.equal(mergeAppointments([{ _id: objectId }], [{ _id: 'z' }]).length, 1);
  // Items without an id are kept, never dropped.
  assert.equal(mergeAppointments([{ status: 'scheduled' }], []).length, 1);
});

test("the server's appointment list is read in every shape it is sent", () => {
  assert.deepEqual(readAppointmentList({ data: [{ _id: 'a' }], total: 812 }), { items: [{ _id: 'a' }], total: 812 });
  assert.deepEqual(readAppointmentList([{ _id: 'a' }, { _id: 'b' }]), { items: [{ _id: 'a' }, { _id: 'b' }], total: 2 });
  assert.deepEqual(readAppointmentList({ data: { appointments: [{ _id: 'a' }] } }), { items: [{ _id: 'a' }], total: 1 });
  // A missing or broken total falls back to the number of items.
  assert.deepEqual(readAppointmentList({ data: [{ _id: 'a' }], total: '5' }), { items: [{ _id: 'a' }], total: 1 });
  for (const body of [null, undefined, {}, { data: null }, 'oops', { data: { appointments: 'x' } }]) {
    assert.deepEqual(readAppointmentList(body), { items: [], total: 0 }, JSON.stringify(body));
  }
});

test('the calendar asks for the whole month grid, Sunday to Saturday', () => {
  // December 2026 starts on a Tuesday and ends on a Thursday.
  assert.deepEqual(calendarGridDays(new Date(2026, 11, 15)), { first: '2026-11-29', last: '2027-01-02' });
  // Any day of the month gives the same grid.
  assert.deepEqual(calendarGridDays(new Date(2026, 11, 1)), calendarGridDays(new Date(2026, 11, 31)));
  // February 2026 starts on a Sunday and ends on a Saturday: exactly the month.
  assert.deepEqual(calendarGridDays(new Date(2026, 1, 10)), { first: '2026-02-01', last: '2026-02-28' });
  // Leap year and a year boundary at the start.
  assert.deepEqual(calendarGridDays(new Date(2028, 1, 10)), { first: '2028-01-30', last: '2028-03-04' });
  assert.deepEqual(calendarGridDays(new Date(2027, 0, 20)), { first: '2026-12-27', last: '2027-02-06' });
});

test('appointments late on the last day of the month are now inside the range', () => {
  const { last } = calendarGridDays(new Date(2026, 11, 1));
  const end = Date.parse(mdtDayRangeUtc(last).end);
  // 11 PM Utah time on December 31 (6 AM UTC on January 1).
  const lateOnLastDay = Date.parse('2027-01-01T06:00:00.000Z');
  assert.ok(lateOnLastDay <= end);
  // The old range ended at midnight starting the last day.
  const oldEnd = new Date(2026, 11, 31).getTime();
  assert.ok(lateOnLastDay > oldEnd);
});

test('the page reads upcoming and past appointments separately, past ones newest first', () => {
  const page = read('app/(dashboard)/crm/appointments/page.tsx');
  assert.match(page, /queryKey: \["appointments", "global", checkedChoice, periodChoice\],\n\s*queryFn: \(\) => loadAppointments\(\{ \.\.\.appointmentPeriodParams\(periodChoice\) \}\)/);
  assert.match(page, /queryKey: \["appointments", "past", checkedChoice, periodChoice\][\s\S]*?\{ \.\.\.appointmentPeriodParams\(periodChoice\), sort: "desc" \}/);
  assert.match(page, /mergeAppointments\(pastList\?\.items \?\? \[\], upcomingList\?\.items \?\? \[\]\)/);
  // The total uses the unique visit count when the API sends one.
  assert.match(page, /total: uniqueVisitTotal\(upcomingList\?\.total \?\? pastList\?\.total, allAppointments\.length\)/);
  // History reads both lists.
  assert.match(page, /for \(const apt of allAppointments\) \{/);
  assert.doesNotMatch(page, /for \(const apt of globalAppointments\) \{/);
});

test('the calendar asks for the whole grid in Utah days, and Month view still shows only its month', () => {
  const page = read('app/(dashboard)/crm/appointments/page.tsx');
  assert.match(page, /calendarGridDays\(currentMonth\)/);
  assert.match(page, /startDate: mdtDayRangeUtc\(first\)\.start, endDate: mdtDayRangeUtc\(last\)\.end/);
  assert.match(page, /queryKey: \["appointments", "calendar", calendarRange\.first, calendarRange\.last, checkedChoice\]/);
  assert.doesNotMatch(page, /limit: 200/);
  assert.match(page, /const found = calendarAppointments\.filter\(\(apt\) => matchesCarSearch\(apt\.cars, listSearch\) && isKindShown\(apt, hiddenKinds\)\);\n\s*if \(calendarViewMode !== "month"\) return found;/);
  assert.match(page, /mdtMonthKey\(String\(apt\.startTime\)\) === monthKey/);
  // One shared calendar, used by the normal and full-screen views.
  assert.equal((page.match(/appointments=\{calendarItems\}/g) || []).length, 1);
  assert.equal((page.match(/\{renderCalendarContent\(/g) || []).length, 2, 'both calendar spots');
  assert.doesNotMatch(page, /appointments=\{calendarAppointments\}/);
});

test('the Follow up tab sits after Upcoming in both layouts and shows its count', () => {
  const page = read('app/(dashboard)/crm/appointments/page.tsx');
  assert.match(page, /\{ id: "upcoming",[^\n]*\n\s*\{ id: "follow-up", label: "Follow up"/);
  assert.match(page, /id: "follow-up",\n\s*label: "Follow up",[\s\S]*?count: followUpCount > 0 \? followUpCount : null/);
  assert.match(page, /followUpCount=\{followUpList\.length\}/);
  assert.match(page, /case "follow-up":\n\s*return <div className="p-4">\{renderFollowUp\(\)\}<\/div>;/);
  assert.match(page, /\{activeTab === "follow-up" && renderFollowUp\(\)\}/);
  // Try again reloads both lists, because today's ended appointments come from the upcoming one.
  assert.match(page, /onRetry=\{\(\) => \{\n[^\n]*\n\s*void refetchGlobal\(\);\n\s*\}\}/);
  // Marking one refreshes every appointment list and the booked history.
  assert.match(page, /invalidateQueries\(\{ queryKey: \["appointments"\] \}\)/);
  assert.match(page, /invalidateQueries\(\{ queryKey: \["customer-bookings-history-source"\] \}\)/);
});

test('the appointment tabs wrap on narrow screens instead of scrolling sideways', () => {
  const page = read('app/(dashboard)/crm/appointments/page.tsx');
  const bar = page.slice(page.indexOf('aria-label="Appointment views"'), page.indexOf('const CALENDAR_VIEW_OPTIONS'));
  assert.ok(bar.length > 0);
  assert.match(bar, /flex flex-wrap/);
  assert.doesNotMatch(bar, /overflow-x-auto|min-w-max|touch-pan-x/);
});

test('marking from Follow up uses the status route with required outcome notes', () => {
  const panel = read('components/appointments/FollowUpPanel.tsx');
  assert.match(panel, /`\/api\/crm\/calendar\/appointments\/\$\{encodeURIComponent\(appointmentId\)\}\/status`/);
  assert.match(panel, /\{ status: outcome, outcomeNotes, \.\.\.silentCloseFields\(outcome, startTime\) \}/);
  assert.match(panel, /Outcome notes are required when marking as/);
  assert.match(panel, /const outcomeNotes = notes\.trim\(\)\n\s*if \(!outcomeNotes\)/);
  // Someone else changed it first: show the latest list.
  assert.match(panel, /status === 409\) void onMarked\(\)/);
  // Loading, failed and empty states.
  assert.match(panel, /<AppointmentsLoadFailed message="Couldn't load the appointments\." onRetry=\{onRetry\} retrying=\{retrying\} \/>/);
  assert.match(panel, /Try again/);
  assert.match(panel, /Nothing to follow up/);
});

test('the Follow up controls are labelled, phone-sized and do not zoom on iPhone', () => {
  const panel = read('components/appointments/FollowUpPanel.tsx');
  assert.match(panel, /aria-pressed=\{outcome === key\}/);
  assert.match(panel, /aria-controls=\{ids\.form\}/);
  assert.match(panel, /<Label htmlFor=\{ids\.notes\}/);
  assert.match(panel, /aria-describedby=\{ids\.hint\}/);
  assert.match(panel, /role="alert"/);
  assert.match(panel, /text-base sm:text-sm/);
  assert.ok((panel.match(/h-11/g) || []).length >= 4, 'buttons are tall enough to tap');
  assert.doesNotMatch(panel, /overflow-x-(auto|scroll)/);
});

// Appointment → lead (2026-12-14): from an appointment's details, jump to the
// customer's lead to reach back out.
const LEAD = '64b7f0c2a1b2c3d4e5f60718';

test('an appointment with a linked lead opens that lead', () => {
  assert.deepEqual(appointmentLeadLink({ leadId: LEAD }), { kind: 'open', href: `/crm/leads?leadId=${LEAD}`, label: 'Open lead' });
  // The server may send the lead itself instead of its id.
  assert.equal(appointmentLeadLink({ leadId: { _id: LEAD, firstName: 'Ann' } }).href, `/crm/leads?leadId=${LEAD}`);
  // The linked lead wins over the customer's details.
  assert.equal(appointmentLeadLink({ leadId: LEAD, customerBooking: { email: 'ann@example.com' } }).kind, 'open');
  assert.equal(linkedLeadId({ leadId: LEAD }), LEAD);
});

test('a broken lead id is never put in a link', () => {
  for (const leadId of ['', 'abc', `${LEAD}x`, '../admin', { _id: 'nope' }, { _id: null }, 42, null]) {
    assert.equal(linkedLeadId({ leadId }), '', JSON.stringify(leadId));
    assert.equal(appointmentLeadLink({ leadId }), null, JSON.stringify(leadId));
  }
});

test('with no linked lead, Find lead searches by the email, else the phone, else the name', () => {
  const booking = { firstName: 'Ann', lastName: 'Lee', phone: '(801) 555-0100', email: 'ann.lee+test@example.com' };
  assert.deepEqual(appointmentLeadLink({ customerBooking: booking }), {
    kind: 'find',
    href: '/crm/leads?leadSearch=ann.lee%2Btest%40example.com',
    label: 'Find lead',
  });
  assert.equal(appointmentLeadLink({ customerBooking: { ...booking, email: '  ' } }).href, '/crm/leads?leadSearch=(801)%20555-0100');
  assert.equal(appointmentLeadLink({ customerBooking: { firstName: ' Ann ', lastName: 'Lee' } }).href, '/crm/leads?leadSearch=Ann%20Lee');
  assert.equal(appointmentLeadLink({ customerBooking: { lastName: 'Lee' } }).href, '/crm/leads?leadSearch=Lee');
  // The Leads page reads the search back exactly.
  const href = appointmentLeadLink({ customerBooking: booking }).href;
  assert.equal(new URL(href, 'https://x.test').searchParams.get('leadSearch'), booking.email);
});

test('the search text is safe for the Leads page and fits its search box', () => {
  // A "%" would break the Leads page reading the link.
  const odd = appointmentLeadLink({ customerBooking: { firstName: '100%', lastName: 'Deal' } });
  const value = new URL(odd.href, 'https://x.test').searchParams.get('leadSearch');
  assert.equal(value, '100 Deal');
  assert.doesNotThrow(() => decodeURIComponent(value));
  const long = appointmentLeadLink({ customerBooking: { firstName: 'A'.repeat(150) } });
  assert.equal(new URL(long.href, 'https://x.test').searchParams.get('leadSearch').length, 100);
});

test('no link when there is no lead and no customer details', () => {
  for (const appointment of [null, undefined, {}, { customerBooking: null }, { customerBooking: {} }, { customerBooking: { email: 7, phone: '' } }]) {
    assert.equal(appointmentLeadLink(appointment), null, JSON.stringify(appointment));
  }
});

test('the appointment details show the lead link under the title, except on the Leads page and while editing', () => {
  const modal = read('components/AppointmentDetailsModal.tsx');
  assert.match(modal, /const leadLink = pathname\?\.startsWith\("\/crm\/leads"\) \? null : appointmentLeadLink\(appointment\)/);
  // Hooks run before the window's early return.
  assert.ok(modal.indexOf('const pathname = usePathname()') < modal.indexOf('if (!appointment) return null'));
  assert.match(modal, /<\/DialogTitle>\n\s*\{leadLink && !isEditing && \(/);
  assert.match(modal, /<Link href=\{leadLink\.href\} onClick=\{\(\) => onOpenChange\(false\)\}>/);
  assert.match(modal, /className="h-11 gap-1\.5 sm:h-8"/);
  assert.match(modal, /No lead is linked yet, so this searches for the customer\./);
  // The customer timeline for linked leads is unchanged.
  assert.match(modal, /<AppointmentActivitySection\n\s*leadId=\{getLinkedLeadId\(appointment\)\}/);
});

test('the Leads page opens a linked lead and runs a lead search from the link', () => {
  const leads = read('components/LeadsTab.tsx');
  assert.match(leads, /const leadId = params\.get\("leadId"\);/);
  assert.match(leads, /const leadSearch = params\.get\("leadSearch"\);/);
  assert.match(leads, /setAutoSelectOnSingleResult\(true\);/);
  // Access is still checked when the lead loads.
  assert.match(leads, /You don't have access to this lead/);
});

// 2026-12-14: appointments that seemed missing, and windows that cut off their buttons.

test('the appointment lists reload when the page opens and when a tab is clicked', () => {
  const page = read('app/(dashboard)/crm/appointments/page.tsx');
  // Upcoming, past and calendar.
  assert.equal((page.match(/refetchOnMount: "always"/g) || []).length, 3);
  assert.match(page, /const handleTabChange = React\.useCallback\(\n\s*\(tab: string\) => \{\n\s*setActiveTab\(tab\);\n\s*void queryClient\.refetchQueries\(\{ queryKey: \["appointments"\], type: "active", stale: true \}\);/);
  assert.match(page, /onChange=\{handleTabChange\}/);
  assert.doesNotMatch(page, /onChange=\{setActiveTab\}/);
});

test('a list that cannot load says so instead of showing no appointments', () => {
  const page = read('app/(dashboard)/crm/appointments/page.tsx');
  const queries = page.slice(page.indexOf('queryKey: ["appointments", "global", checkedChoice'), page.indexOf('const { data: customerBookingsCount'));
  assert.ok(queries.includes('queryKey: ["appointments", "calendar"'));
  // No hidden failures in the appointment lists: React Query retries, then reports the error.
  assert.doesNotMatch(queries, /catch \{/);
  assert.doesNotMatch(page, /return readAppointmentList\(\[\]\)/);
  assert.match(page, /isUpcomingError \? \(\n\s*<AppointmentsLoadFailed\n\s*message="Couldn't load the upcoming appointments\."/);
  assert.match(page, /isCalendarError \? \(\n\s*<AppointmentsLoadFailed\n\s*message="Couldn't load the calendar\."/);
  assert.match(page, /message="Some appointments couldn't load, so History may be missing some\."/);
  assert.equal((page.match(/\{historyLoadNote\}/g) || []).length, 2, 'both History spots');
  assert.match(page, /failed=\{isPastError \|\| isUpcomingError\}/);

  const panel = read('components/appointments/FollowUpPanel.tsx');
  assert.match(panel, /export function AppointmentsLoadFailed\(/);
  assert.match(panel, /onClick=\{onRetry\} disabled=\{retrying\}/);
  assert.match(panel, /Trying again…/);
});

test('Upcoming shows 20 at a time with Show more instead of stopping at 20', () => {
  const page = read('app/(dashboard)/crm/appointments/page.tsx');
  assert.doesNotMatch(page, /\.slice\(0, 20\)/);
  assert.match(page, /const UPCOMING_PAGE = 20;/);
  assert.match(page, /filteredUpcomingAppointments\.slice\(0, upcomingShown\)/);
  assert.match(page, /visibleUpcoming\.map\(/);
  assert.match(page, /setUpcomingShown\(\(shown\) => shown \+ UPCOMING_PAGE\)/);
  assert.match(page, /Show more \(\{filteredUpcomingAppointments\.length - visibleUpcoming\.length\} left\)/);
  // A new status filter starts again from the first 20.
  assert.match(page, /setUpcomingStatusFilter\(key as typeof upcomingStatusFilter\);\n\s*setUpcomingShown\(UPCOMING_PAGE\);/);
  assert.equal((page.match(/\{renderUpcomingList\(\)\}/g) || []).length, 2, 'both Upcoming spots');
});

test('the calendar opens on today in Utah, and Today goes there', () => {
  // 7 PM on Dec 14 in Utah is already Dec 15 in Manila; Utah's day is the one to show.
  const evening = mdtCalendarDate(new Date('2026-12-15T02:00:00Z'));
  assert.deepEqual([evening.getFullYear(), evening.getMonth(), evening.getDate()], [2026, 11, 14]);
  const newYearsEve = mdtCalendarDate(new Date('2027-01-01T05:00:00Z'));
  assert.deepEqual([newYearsEve.getFullYear(), newYearsEve.getMonth(), newYearsEve.getDate()], [2026, 11, 31]);

  const page = read('app/(dashboard)/crm/appointments/page.tsx');
  assert.match(page, /React\.useState\(\(\) => mdtCalendarDate\(new Date\(\)\)\)/);
  const calendar = read('components/AppointmentCalendar.tsx');
  assert.match(calendar, /const today = mdtCalendarDate\(new Date\(\)\)\n\s*onViewDateChange\(viewMode === "month" \? startOfMonth\(today\) : today\)/);
});

test('a calendar too narrow for the week grid shows the day list instead of scrolling sideways', () => {
  const calendar = read('components/AppointmentCalendar.tsx');
  assert.match(calendar, /const WEEK_GRID_MIN_WIDTH = 760/);
  assert.match(calendar, /new ResizeObserver\(/);
  assert.match(calendar, /setIsNarrow\(width < WEEK_GRID_MIN_WIDTH\)/);
  assert.match(calendar, /observer\.disconnect\(\)/);
  assert.match(calendar, /<div ref=\{rootRef\} className="overflow-hidden rounded-xl border bg-card shadow-sm">/);
  assert.match(calendar, /isMobile=\{isMobile \|\| isNarrow\}/);
  // Lists and the title wrap; only the fixed-size boxes in the grids keep short names (with a tooltip).
  assert.equal((calendar.match(/line-clamp-2/g) || []).length, 2, "only the small side-by-side blocks: the customer's name and the title");
  assert.match(calendar, /className=\{narrow \? "line-clamp-2 /);
  assert.doesNotMatch(calendar, /flex-1 truncate text-sm font-medium/);
  assert.doesNotMatch(calendar, /tracking-tight truncate/);
  assert.equal((calendar.match(/title=\{full\}\n\s*aria-label=\{full\}/g) || []).length, 2, 'month, and week and day views');
});

test('appointment windows keep their buttons in view and cut nothing off', () => {
  const stacked = /<DialogContent className="flex [^"]*flex-col[^"]*overflow-hidden/;
  const body = /className="min-h-0 flex-1 overflow-y-auto/;

  const details = read('components/AppointmentDetailsModal.tsx');
  assert.match(details, stacked);
  assert.match(details, body);
  assert.match(details, /"shrink-0 px-4 sm:px-6 pt-5 pb-4 border-b border-border",/);
  assert.match(details, /<div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t/);
  assert.doesNotMatch(details, /max-h-\[calc\(90dvh/);
  assert.doesNotMatch(details, /hidden xs:inline/);
  assert.doesNotMatch(details, /truncate/);
  assert.match(details, /<span className="min-w-0 break-all">\{appointment\.meetingLink\}<\/span>/);

  const create = read('components/CreateAppointmentModal.tsx');
  assert.match(create, stacked);
  assert.match(create, body);
  assert.match(create, /<div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t/);
  assert.doesNotMatch(create, /max-h-\[calc\(90dvh/);
  assert.doesNotMatch(create, /overflow-x-auto|truncate|whitespace-nowrap/);
  assert.match(create, /<div className="grid grid-cols-2 gap-1 rounded-xl border bg-muted\/50 p-1 xs:grid-cols-4">/);

  const booked = read('components/BookedTab.tsx');
  assert.match(booked, stacked);
  assert.match(booked, body);
  assert.doesNotMatch(booked, /truncate|max-h-\[60vh\]/);
  assert.match(booked, /aria-label="View booking history"/);

  const credentials = read('components/CustomerCredentialsTab.tsx');
  assert.match(credentials, stacked);
  assert.match(credentials, body);
  assert.doesNotMatch(credentials, /max-h-\[calc\(90dvh|overflow-x-auto|truncate/);

  const picker = read('components/leads/ReschedulePickerDialog.tsx');
  assert.doesNotMatch(picker, /truncate/);

  const pills = read('components/appointments/atomic/AppointmentStatusPills.tsx');
  assert.match(pills, /"flex shrink-0 flex-wrap items-center gap-1\.5 px-0\.5 py-0\.5"/);
  assert.doesNotMatch(pills, /overflow-x-auto/);

  const page = read('app/(dashboard)/crm/appointments/page.tsx');
  assert.doesNotMatch(page, /line-clamp|max-w-37\.5/);
});

test('dates and dropdowns stay inside their own field in both appointment windows', () => {
  // The date wraps inside its box instead of running into the time next to it.
  const datePicker = read('components/ui/date-picker.tsx');
  assert.match(datePicker, /"h-auto min-h-9 w-full justify-start whitespace-normal py-2 text-left font-normal"/);
  assert.match(datePicker, /<span className="min-w-0 \[overflow-wrap:anywhere\]">\{value \? format\(value, "PPP"\) : placeholder\}<\/span>/);

  const fit = /const FIELD_SELECT_FIT = "w-full min-h-9 data-\[size=default\]:h-auto whitespace-normal text-left \[overflow-wrap:anywhere\] \*:data-\[slot=select-value\]:line-clamp-none \*:data-\[slot=select-value\]:min-w-0"/;
  for (const file of ['components/CreateAppointmentModal.tsx', 'components/AppointmentDetailsModal.tsx']) {
    const source = read(file);
    // Phones get one field per row; two per row only from tablet width.
    assert.doesNotMatch(source, /xxs:grid-cols-2/, file);
    assert.match(source, /<div className="grid grid-cols-1 sm:grid-cols-2 gap-\d">/, file);
    // Every dropdown fills its field and wraps a long name instead of cutting it off.
    assert.match(source, fit, file);
    const triggers = source.match(/<SelectTrigger[^>]*>/g) ?? [];
    assert.ok(triggers.length >= 3, file);
    for (const trigger of triggers) assert.match(trigger, /className=\{FIELD_SELECT_FIT\}/, `${file}: ${trigger}`);
  }

  const details = read('components/AppointmentDetailsModal.tsx');
  assert.match(details, /<div className="grid grid-cols-1 gap-2 text-xs \[overflow-wrap:anywhere\] xs:grid-cols-2">/);
});
