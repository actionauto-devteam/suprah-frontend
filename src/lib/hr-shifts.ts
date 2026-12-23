import type { AxiosRequestConfig } from "axios";

export const HR_SHIFTS_API = "/api/crm/hr/shifts";
export const HR_TIME_OFF_API = "/api/crm/hr/time-off";

export const TIME_OFF_TYPES = [
  { id: "pto", label: "PTO" },
  { id: "sick", label: "Sick" },
  { id: "personal", label: "Personal" },
  { id: "unpaid", label: "Unpaid" },
  { id: "bereavement", label: "Bereavement" },
  { id: "other", label: "Other" },
] as const;

export type TimeOffType = (typeof TIME_OFF_TYPES)[number]["id"];
export type TimeOffPartialDay = "full" | "morning" | "afternoon";
export type TimeOffStatus = "pending" | "approved" | "denied" | "canceled";
export type ShiftBoardStatus = "on_shift" | "day_off" | "time_off" | "unscheduled" | string;
export type WeekdayKey = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";

export const WEEKDAYS: { key: WeekdayKey; label: string; short: string }[] = [
  { key: "sun", label: "Sunday", short: "Sun" },
  { key: "mon", label: "Monday", short: "Mon" },
  { key: "tue", label: "Tuesday", short: "Tue" },
  { key: "wed", label: "Wednesday", short: "Wed" },
  { key: "thu", label: "Thursday", short: "Thu" },
  { key: "fri", label: "Friday", short: "Fri" },
  { key: "sat", label: "Saturday", short: "Sat" },
];

export const WEEKDAY_PRESET_MON_FRI: WeeklySchedule = {
  sun: { off: true },
  mon: { off: false, startTime: "09:00", endTime: "18:00" },
  tue: { off: false, startTime: "09:00", endTime: "18:00" },
  wed: { off: false, startTime: "09:00", endTime: "18:00" },
  thu: { off: false, startTime: "09:00", endTime: "18:00" },
  fri: { off: false, startTime: "09:00", endTime: "18:00" },
  sat: { off: true },
};

export interface DaySchedule {
  off?: boolean;
  startTime?: string | null;
  endTime?: string | null;
}

export type WeeklySchedule = Partial<Record<WeekdayKey, DaySchedule>>;

/** Backend weeklyPattern keys: "0" Sunday through "6" Saturday. */
export type WeekdayIndexKey = "0" | "1" | "2" | "3" | "4" | "5" | "6";

export interface WeeklyPatternDay {
  status: "on_shift" | "day_off";
  startTime?: string;
  endTime?: string;
}

export type WeeklyPattern = Record<WeekdayIndexKey, WeeklyPatternDay>;

export const WEEKDAY_INDEX_KEYS: WeekdayIndexKey[] = ["0", "1", "2", "3", "4", "5", "6"];

export interface ShiftTimeOffRef {
  id?: string;
  type?: string;
  status?: string;
  partialDay?: string | null;
}

export interface ShiftBoardEmployee {
  userId: string;
  name: string;
  email?: string;
  role?: string;
  avatarUrl?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  status: ShiftBoardStatus;
  isOnShiftNow?: boolean;
  startTime?: string | null;
  endTime?: string | null;
  source?: string | null;
  timeOff?: ShiftTimeOffRef | null;
  note?: string | null;
}

export interface ShiftDepartmentSummary {
  id: string;
  name: string;
  onShift: number;
  dayOff: number;
  timeOff: number;
  total: number;
}

export interface ShiftBoardSummary {
  totalEmployees: number;
  onShift: number;
  onShiftNow: number;
  dayOff: number;
  timeOff: number;
  unscheduled: number;
  pendingTimeOffRequests: number;
}

export interface ShiftBoard {
  date: string;
  timezone?: string;
  summary: ShiftBoardSummary;
  departments: ShiftDepartmentSummary[];
  employees: ShiftBoardEmployee[];
}

export interface ShiftWeekDay {
  date: string;
  status: ShiftBoardStatus;
  isOnShiftNow?: boolean;
  startTime?: string | null;
  endTime?: string | null;
  source?: string | null;
  timeOff?: ShiftTimeOffRef | null;
  note?: string | null;
}

export interface ShiftWeekEmployee {
  userId: string;
  name: string;
  email?: string;
  role?: string;
  avatarUrl?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  days: ShiftWeekDay[];
}

export interface ShiftWeekSummary {
  date: string;
  onShift: number;
  dayOff: number;
  timeOff: number;
  unscheduled?: number;
  total?: number;
}

export interface ShiftWeek {
  dates: string[];
  dailySummary: ShiftWeekSummary[];
  employees: ShiftWeekEmployee[];
}

export interface ShiftScheduleEmployee {
  userId: string;
  name: string;
  email?: string;
  role?: string;
  avatarUrl?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  weekly: WeeklySchedule;
}

export interface TimeOffConflict {
  userId?: string;
  name: string;
  departmentName?: string | null;
  startDate?: string;
  endDate?: string;
  type?: string;
  status?: string;
}

export interface TimeOffRequest {
  id: string;
  employeeUserId: string;
  employeeName: string;
  employeeEmail?: string;
  avatarUrl?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  type: string;
  startDate: string;
  endDate: string;
  partialDay?: TimeOffPartialDay | string | null;
  reason?: string | null;
  status: TimeOffStatus | string;
  reviewNote?: string | null;
  reviewedBy?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  createdAt?: string | null;
  canceledAt?: string | null;
  departmentConflicts?: TimeOffConflict[];
}

export interface TimeOffList {
  requests: TimeOffRequest[];
  counts: { all: number; pending: number; approved: number; denied: number; canceled: number };
  canManage: boolean;
}

export interface CreateTimeOffInput {
  type: string;
  startDate: string;
  endDate: string;
  partialDay?: TimeOffPartialDay;
  reason?: string;
  employeeUserId?: string;
}

type CrmConfig = AxiosRequestConfig & { _skipAuthRefresh?: boolean };

export function hrAuthConfig(token?: string | null): CrmConfig {
  const resolved =
    token ||
    (typeof window !== "undefined" ? localStorage.getItem("crm_token") : null);
  if (resolved) {
    return { headers: { Authorization: `Bearer ${resolved}` }, _skipAuthRefresh: true };
  }
  return {};
}

export function unwrapHrPayload<T = unknown>(payload: unknown): T {
  if (payload && typeof payload === "object" && "data" in (payload as Record<string, unknown>)) {
    const data = (payload as { data: unknown }).data;
    if (data !== undefined) return data as T;
  }
  return payload as T;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asBool(value: unknown): boolean {
  return value === true;
}

export function todayIso(timeZone = "America/Denver"): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function startOfWeekIso(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const weekday = date.getUTCDay();
  date.setUTCDate(date.getUTCDate() - weekday);
  return date.toISOString().slice(0, 10);
}

export function formatShiftHours(start?: string | null, end?: string | null): string {
  if (!start && !end) return "";
  const fmt = (value?: string | null) => {
    if (!value) return "";
    const match = value.match(/^(\d{1,2}):(\d{2})/);
    if (!match) return value;
    let hour = Number(match[1]);
    const minute = match[2];
    const suffix = hour >= 12 ? "p" : "a";
    hour = hour % 12 || 12;
    return minute === "00" ? `${hour}${suffix}` : `${hour}:${minute}${suffix}`;
  };
  const a = fmt(start);
  const b = fmt(end);
  if (a && b) return `${a}–${b}`;
  return a || b;
}

export function formatIsoDate(iso?: string | null): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatIsoRange(start?: string | null, end?: string | null): string {
  if (!start) return "";
  if (!end || end === start) return formatIsoDate(start);
  return `${formatIsoDate(start)} – ${formatIsoDate(end)}`;
}

export function weekdayLabel(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1)).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function timeOffTypeLabel(type?: string | null): string {
  const key = (type || "").toLowerCase().replace(/\s+/g, "_");
  const found = TIME_OFF_TYPES.find((t) => t.id === key || t.label.toLowerCase() === (type || "").toLowerCase());
  if (found) return found.label;
  if (!type) return "Time Off";
  return type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function statusLabel(status?: string | null): string {
  const key = (status || "").toLowerCase();
  if (key === "on_shift" || key === "onshift") return "On Shift";
  if (key === "day_off" || key === "dayoff") return "Day Off";
  if (key === "time_off" || key === "timeoff" || key === "pto") return "Time Off";
  if (key === "unscheduled") return "Unscheduled";
  if (key === "pending") return "Pending";
  if (key === "approved") return "Approved";
  if (key === "denied" || key === "rejected") return "Denied";
  if (key === "canceled" || key === "cancelled") return "Canceled";
  return status || "Unknown";
}

export function normalizeStatus(status?: string | null): string {
  const key = (status || "").toLowerCase().replace(/[\s-]+/g, "_");
  if (key === "onshift") return "on_shift";
  if (key === "dayoff") return "day_off";
  if (key === "timeoff" || key === "pto") return "time_off";
  if (key === "rejected") return "denied";
  if (key === "cancelled") return "canceled";
  return key;
}

export function initials(name?: string | null): string {
  return (name || "U")
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function normalizeTimeOffRef(value: unknown): ShiftTimeOffRef | null {
  if (!value || typeof value !== "object") return null;
  const row = asRecord(value);
  return {
    id: asString(row.id || row._id) || undefined,
    type: asString(row.type) || undefined,
    status: asString(row.status) || undefined,
    partialDay: asString(row.partialDay) || null,
  };
}

export function normalizeBoardEmployee(value: unknown): ShiftBoardEmployee {
  const row = asRecord(value);
  return {
    userId: asString(row.userId || row._id || row.id),
    name: asString(row.name || row.fullName, "Employee"),
    email: asString(row.email) || undefined,
    role: asString(row.role) || undefined,
    avatarUrl: asString(row.avatarUrl || row.avatar) || null,
    departmentId: asString(row.departmentId) || null,
    departmentName: asString(row.departmentName || row.department) || null,
    status: normalizeStatus(asString(row.status, "unscheduled")),
    isOnShiftNow: asBool(row.isOnShiftNow),
    startTime: asString(row.startTime) || null,
    endTime: asString(row.endTime) || null,
    source: asString(row.source) || null,
    timeOff: normalizeTimeOffRef(row.timeOff),
    note: asString(row.note) || null,
  };
}

export function normalizeBoard(payload: unknown): ShiftBoard {
  const data = asRecord(unwrapHrPayload(payload));
  const summary = asRecord(data.summary);
  const employees = Array.isArray(data.employees) ? data.employees.map(normalizeBoardEmployee) : [];
  const departments = Array.isArray(data.departments)
    ? data.departments.map((item) => {
        const row = asRecord(item);
        return {
          id: asString(row.id || row._id || row.key),
          name: asString(row.name || row.label, "Department"),
          onShift: asNumber(row.onShift),
          dayOff: asNumber(row.dayOff),
          timeOff: asNumber(row.timeOff),
          total: asNumber(row.total, asNumber(row.onShift) + asNumber(row.dayOff) + asNumber(row.timeOff)),
        };
      })
    : [];
  return {
    date: asString(data.date, todayIso()),
    timezone: asString(data.timezone) || undefined,
    summary: {
      totalEmployees: asNumber(summary.totalEmployees, employees.length),
      onShift: asNumber(summary.onShift),
      onShiftNow: asNumber(summary.onShiftNow),
      dayOff: asNumber(summary.dayOff),
      timeOff: asNumber(summary.timeOff),
      unscheduled: asNumber(summary.unscheduled),
      pendingTimeOffRequests: asNumber(summary.pendingTimeOffRequests),
    },
    departments,
    employees,
  };
}

function normalizeWeekDay(value: unknown, fallbackDate: string): ShiftWeekDay {
  const row = asRecord(value);
  return {
    date: asString(row.date, fallbackDate),
    status: normalizeStatus(asString(row.status, "unscheduled")),
    isOnShiftNow: asBool(row.isOnShiftNow),
    startTime: asString(row.startTime) || null,
    endTime: asString(row.endTime) || null,
    source: asString(row.source) || null,
    timeOff: normalizeTimeOffRef(row.timeOff),
    note: asString(row.note) || null,
  };
}

export function normalizeWeek(payload: unknown): ShiftWeek {
  const data = asRecord(unwrapHrPayload(payload));
  const dates = Array.isArray(data.dates) ? data.dates.map((d) => asString(d)).filter(Boolean) : [];
  const employees = Array.isArray(data.employees)
    ? data.employees.map((item) => {
        const row = asRecord(item);
        const daysRaw = weekDaysFromRow(row, dates);
        return {
          userId: asString(row.userId || row._id || row.id),
          name: asString(row.name || row.fullName, "Employee"),
          email: asString(row.email) || undefined,
          role: asString(row.role) || undefined,
          avatarUrl: asString(row.avatarUrl || row.avatar) || null,
          departmentId: asString(row.departmentId) || null,
          departmentName: asString(row.departmentName || row.department) || null,
          days: daysRaw.map((day, index) => normalizeWeekDay(day, dates[index] || "")),
        };
      })
    : [];
  const dailySummary = normalizeWeekDailySummary(data.dailySummary, dates);
  return { dates, dailySummary, employees };
}

function weekDaysFromRow(row: Record<string, unknown>, dates: string[]): unknown[] {
  if (Array.isArray(row.days)) return row.days;
  const byDate = asRecord(row.days);
  if (Object.keys(byDate).length > 0) {
    return dates.map((date) => {
      const day = asRecord(byDate[date]);
      return { ...day, date: asString(day.date, date) };
    });
  }
  return dates.map((date) => asRecord(row.schedule)[date] ?? { date, status: "unscheduled" });
}

function normalizeWeekDailySummary(value: unknown, dates: string[]): ShiftWeekSummary[] {
  if (Array.isArray(value)) {
    return value.map((item) => {
      const row = asRecord(item);
      return {
        date: asString(row.date),
        onShift: asNumber(row.onShift),
        dayOff: asNumber(row.dayOff),
        timeOff: asNumber(row.timeOff),
        unscheduled: asNumber(row.unscheduled),
        total: asNumber(row.total),
      };
    });
  }
  const byDate = asRecord(value);
  return dates.map((date) => {
    const row = asRecord(byDate[date]);
    return {
      date,
      onShift: asNumber(row.onShift),
      dayOff: asNumber(row.dayOff),
      timeOff: asNumber(row.timeOff),
      unscheduled: asNumber(row.unscheduled),
      total: asNumber(row.total),
    };
  });
}

function normalizeDaySchedule(value: unknown): DaySchedule {
  const row = asRecord(value);
  const off = row.off === true || row.status === "day_off" || row.isOff === true;
  return {
    off,
    startTime: asString(row.startTime) || null,
    endTime: asString(row.endTime) || null,
  };
}

export function normalizeWeekly(value: unknown): WeeklySchedule {
  const row = asRecord(value);
  const weekly: WeeklySchedule = {};
  for (const day of WEEKDAYS) {
    const raw = row[day.key] ?? row[day.label] ?? row[day.short] ?? row[String(WEEKDAYS.indexOf(day))];
    weekly[day.key] = raw ? normalizeDaySchedule(raw) : { off: true };
  }
  return weekly;
}

function clockTime(value?: string | null): string | undefined {
  if (!value) return undefined;
  const match = value.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return undefined;
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

/** Convert the editor's weekday-keyed schedule into the API weeklyPattern object. */
export function toWeeklyPattern(weekly: WeeklySchedule | null | undefined): WeeklyPattern {
  const source = weekly || {};
  const pattern = {} as WeeklyPattern;
  WEEKDAY_INDEX_KEYS.forEach((key, index) => {
    const day = WEEKDAYS[index];
    const value = source[day.key];
    if (!value || value.off) {
      pattern[key] = { status: "day_off" };
      return;
    }
    const entry: WeeklyPatternDay = { status: "on_shift" };
    const startTime = clockTime(value.startTime) || "09:00";
    const endTime = clockTime(value.endTime) || "18:00";
    entry.startTime = startTime;
    entry.endTime = endTime;
    pattern[key] = entry;
  });
  return pattern;
}

export function buildShiftSchedulePayload(weekly: WeeklySchedule): { weeklyPattern: WeeklyPattern } {
  return { weeklyPattern: toWeeklyPattern(weekly) };
}

export function resolveBulkScheduleUserIds(
  employees: Array<{ userId: string; departmentId?: string | null }>,
  selection: { userIds?: string[]; departmentId?: string },
): string[] {
  if (selection.departmentId) {
    return employees
      .filter((employee) => employee.departmentId === selection.departmentId)
      .map((employee) => employee.userId)
      .filter(Boolean);
  }
  return (selection.userIds || []).filter(Boolean);
}

export function buildBulkShiftSchedulePayload(
  weekly: WeeklySchedule,
  userIds: string[],
): { userIds: string[]; weeklyPattern: WeeklyPattern } {
  return { userIds, weeklyPattern: toWeeklyPattern(weekly) };
}

export function buildShiftOverridePayload(body: {
  userId: string;
  date: string;
  status: "on_shift" | "day_off" | "clear";
  startTime?: string;
  endTime?: string;
  note?: string;
}): Record<string, unknown> {
  if (body.status === "clear") {
    return { userId: body.userId, date: body.date, clear: true };
  }
  const payload: Record<string, unknown> = {
    userId: body.userId,
    date: body.date,
    status: body.status,
  };
  const startTime = clockTime(body.startTime);
  const endTime = clockTime(body.endTime);
  if (startTime) payload.startTime = startTime;
  if (endTime) payload.endTime = endTime;
  if (body.note) payload.note = body.note;
  return payload;
}

export function normalizeSchedules(payload: unknown): ShiftScheduleEmployee[] {
  const data = unwrapHrPayload(payload);
  const list = Array.isArray(data)
    ? data
    : Array.isArray(asRecord(data).employees)
      ? (asRecord(data).employees as unknown[])
      : Array.isArray(asRecord(data).schedules)
        ? (asRecord(data).schedules as unknown[])
        : [];
  return list.map((item) => {
    const row = asRecord(item);
    return {
      userId: asString(row.userId || row._id || row.id),
      name: asString(row.name || row.fullName, "Employee"),
      email: asString(row.email) || undefined,
      role: asString(row.role) || undefined,
      avatarUrl: asString(row.avatarUrl || row.avatar) || null,
      departmentId: asString(row.departmentId) || null,
      departmentName: asString(row.departmentName || row.department) || null,
      weekly: normalizeWeekly(row.weeklyPattern || row.weekly || row.schedule || row.days),
    };
  });
}

function normalizeConflict(value: unknown): TimeOffConflict {
  const row = asRecord(value);
  return {
    userId: asString(row.userId || row.employeeUserId) || undefined,
    name: asString(row.name || row.employeeName, "Team member"),
    departmentName: asString(row.departmentName) || null,
    startDate: asString(row.startDate) || undefined,
    endDate: asString(row.endDate) || undefined,
    type: asString(row.type) || undefined,
    status: asString(row.status) || undefined,
  };
}

export function normalizeTimeOffRequest(value: unknown): TimeOffRequest {
  const row = asRecord(value);
  const employee = asRecord(row.employee);
  return {
    id: asString(row.id || row._id),
    employeeUserId: asString(row.employeeUserId || row.userId || employee.userId || employee._id),
    employeeName: asString(row.employeeName || row.name || employee.name || employee.fullName, "Employee"),
    employeeEmail: asString(row.employeeEmail || row.email || employee.email) || undefined,
    avatarUrl: asString(row.avatarUrl || employee.avatarUrl || employee.avatar) || null,
    departmentId: asString(row.departmentId || employee.departmentId) || null,
    departmentName: asString(row.departmentName || employee.departmentName) || null,
    type: asString(row.type, "pto"),
    startDate: asString(row.startDate).slice(0, 10),
    endDate: asString(row.endDate || row.startDate).slice(0, 10),
    partialDay: asString(row.partialDay) || "full",
    reason: asString(row.reason) || null,
    status: normalizeStatus(asString(row.status, "pending")),
    reviewNote: asString(row.reviewNote || row.managerNote) || null,
    reviewedBy: asString(row.reviewedBy) || null,
    reviewedByName: asString(row.reviewedByName || asRecord(row.reviewer).name) || null,
    reviewedAt: asString(row.reviewedAt) || null,
    createdAt: asString(row.createdAt) || null,
    canceledAt: asString(row.canceledAt) || null,
    departmentConflicts: Array.isArray(row.departmentConflicts)
      ? row.departmentConflicts.map(normalizeConflict)
      : Array.isArray(row.conflicts)
        ? row.conflicts.map(normalizeConflict)
        : [],
  };
}

export function normalizeTimeOffList(payload: unknown): TimeOffList {
  const data = asRecord(unwrapHrPayload(payload));
  const requests = Array.isArray(data.requests)
    ? data.requests.map(normalizeTimeOffRequest)
    : Array.isArray(unwrapHrPayload(payload))
      ? (unwrapHrPayload(payload) as unknown[]).map(normalizeTimeOffRequest)
      : [];
  const counts = asRecord(data.counts);
  const tally = (status: string) => requests.filter((r) => normalizeStatus(r.status) === status).length;
  return {
    requests,
    counts: {
      all: asNumber(counts.all, requests.length),
      pending: asNumber(counts.pending, tally("pending")),
      approved: asNumber(counts.approved, tally("approved")),
      denied: asNumber(counts.denied, tally("denied")),
      canceled: asNumber(counts.canceled, tally("canceled")),
    },
    canManage: data.canManage === true,
  };
}

export function canManageHr(role?: string | null): boolean {
  const value = (role || "").toLowerCase();
  return value === "admin" || value === "manager" || value === "owner" || value === "hr";
}
