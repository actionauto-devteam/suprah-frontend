import { apiClient } from "@/lib/api-client";
import {
  HR_SHIFTS_API,
  HR_TIME_OFF_API,
  hrAuthConfig,
  buildBulkShiftSchedulePayload,
  buildShiftOverridePayload,
  buildShiftSchedulePayload,
  normalizeBoard,
  normalizeSchedules,
  normalizeTimeOffList,
  normalizeTimeOffRequest,
  normalizeWeek,
  unwrapHrPayload,
  type CreateTimeOffInput,
  type ShiftBoard,
  type ShiftScheduleEmployee,
  type ShiftWeek,
  type TimeOffList,
  type TimeOffRequest,
  type WeeklySchedule,
} from "@/lib/hr-shifts";

export async function fetchShiftBoard(
  params: { date: string; departmentId?: string; status?: string; search?: string },
  token?: string | null,
): Promise<ShiftBoard> {
  const res = await apiClient.get(`${HR_SHIFTS_API}/board`, {
    ...hrAuthConfig(token),
    params: {
      date: params.date,
      departmentId: params.departmentId || undefined,
      status: params.status || undefined,
      search: params.search || undefined,
    },
  });
  return normalizeBoard(res.data);
}

export async function fetchShiftWeek(
  params: { startDate: string; departmentId?: string; search?: string },
  token?: string | null,
): Promise<ShiftWeek> {
  const res = await apiClient.get(`${HR_SHIFTS_API}/week`, {
    ...hrAuthConfig(token),
    params: {
      startDate: params.startDate,
      departmentId: params.departmentId || undefined,
      search: params.search || undefined,
    },
  });
  return normalizeWeek(res.data);
}

export async function fetchShiftSchedules(token?: string | null): Promise<ShiftScheduleEmployee[]> {
  const res = await apiClient.get(`${HR_SHIFTS_API}/schedules`, hrAuthConfig(token));
  return normalizeSchedules(res.data);
}

export async function saveShiftSchedule(
  userId: string,
  weekly: WeeklySchedule,
  token?: string | null,
): Promise<void> {
  await apiClient.put(`${HR_SHIFTS_API}/schedules/${userId}`, buildShiftSchedulePayload(weekly), hrAuthConfig(token));
}

export async function bulkApplyShiftSchedule(
  body: { userIds?: string[]; departmentId?: string; weekly: WeeklySchedule },
  token?: string | null,
): Promise<void> {
  const userIds = (body.userIds || []).filter(Boolean);
  await apiClient.post(
    `${HR_SHIFTS_API}/schedules/bulk`,
    buildBulkShiftSchedulePayload(body.weekly, userIds),
    hrAuthConfig(token),
  );
}

export async function saveShiftOverride(
  body: {
    userId: string;
    date: string;
    status: "on_shift" | "day_off" | "clear";
    startTime?: string;
    endTime?: string;
    note?: string;
  },
  token?: string | null,
): Promise<void> {
  await apiClient.put(`${HR_SHIFTS_API}/overrides`, buildShiftOverridePayload(body), hrAuthConfig(token));
}

export async function createTimeOffRequest(
  body: CreateTimeOffInput,
  token?: string | null,
): Promise<{ request: TimeOffRequest; departmentConflicts: TimeOffRequest["departmentConflicts"] }> {
  const res = await apiClient.post(HR_TIME_OFF_API, body, hrAuthConfig(token));
  const data = unwrapHrPayload<Record<string, unknown>>(res.data) || {};
  const request = normalizeTimeOffRequest(data.request ?? data);
  const conflicts = Array.isArray(data.departmentConflicts)
    ? data.departmentConflicts
    : request.departmentConflicts;
  return { request, departmentConflicts: conflicts };
}

export async function fetchTimeOffRequests(
  params: { scope?: "mine" | "team"; status?: string; departmentId?: string; search?: string },
  token?: string | null,
): Promise<TimeOffList> {
  const res = await apiClient.get(HR_TIME_OFF_API, {
    ...hrAuthConfig(token),
    params: {
      scope: params.scope || "mine",
      status: params.status && params.status !== "all" ? params.status : undefined,
      departmentId: params.departmentId || undefined,
      search: params.search || undefined,
    },
  });
  return normalizeTimeOffList(res.data);
}

export async function reviewTimeOffRequest(
  id: string,
  body: { decision: "approved" | "denied"; reviewNote?: string },
  token?: string | null,
): Promise<TimeOffRequest> {
  const res = await apiClient.patch(`${HR_TIME_OFF_API}/${id}/review`, body, hrAuthConfig(token));
  const data = unwrapHrPayload<Record<string, unknown>>(res.data) || {};
  return normalizeTimeOffRequest(data.request ?? data);
}

export async function cancelTimeOffRequest(id: string, token?: string | null): Promise<TimeOffRequest> {
  const res = await apiClient.patch(`${HR_TIME_OFF_API}/${id}/cancel`, {}, hrAuthConfig(token));
  const data = unwrapHrPayload<Record<string, unknown>>(res.data) || {};
  return normalizeTimeOffRequest(data.request ?? data);
}
