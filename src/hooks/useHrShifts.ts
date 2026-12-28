"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  bulkApplyShiftSchedule,
  cancelTimeOffRequest,
  createTimeOffRequest,
  fetchShiftBoard,
  fetchShiftSchedules,
  fetchShiftWeek,
  fetchTimeOffRequests,
  reviewTimeOffRequest,
  saveShiftOverride,
  saveShiftSchedule,
} from "@/lib/api/hr-shifts";
import { resolveBulkScheduleUserIds, type CreateTimeOffInput, type WeeklySchedule } from "@/lib/hr-shifts";

function tokenOrNull(token?: string | null) {
  if (token) return token;
  if (typeof window === "undefined") return null;
  return localStorage.getItem("crm_token");
}

export function useShiftBoard(
  params: { date: string; departmentId?: string; status?: string; search?: string },
  enabled = true,
  token?: string | null,
) {
  return useQuery({
    queryKey: ["hr-shift-board", params, tokenOrNull(token)],
    queryFn: () => fetchShiftBoard(params, tokenOrNull(token)),
    enabled,
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
}

export function useShiftWeek(
  params: { startDate: string; departmentId?: string; search?: string },
  enabled = true,
  token?: string | null,
) {
  return useQuery({
    queryKey: ["hr-shift-week", params, tokenOrNull(token)],
    queryFn: () => fetchShiftWeek(params, tokenOrNull(token)),
    enabled,
    staleTime: 15_000,
  });
}

export function useShiftSchedules(enabled = true, token?: string | null) {
  return useQuery({
    queryKey: ["hr-shift-schedules", tokenOrNull(token)],
    queryFn: () => fetchShiftSchedules(tokenOrNull(token)),
    enabled,
    staleTime: 15_000,
  });
}

export function useTimeOffRequests(
  params: { scope?: "mine" | "team"; status?: string; departmentId?: string; search?: string },
  enabled = true,
  token?: string | null,
) {
  return useQuery({
    queryKey: ["hr-time-off", params, tokenOrNull(token)],
    queryFn: () => fetchTimeOffRequests(params, tokenOrNull(token)),
    enabled,
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
}

export function useHrShiftMutations(token?: string | null) {
  const queryClient = useQueryClient();
  const resolved = tokenOrNull(token);
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["hr-shift-board"] });
    queryClient.invalidateQueries({ queryKey: ["hr-shift-week"] });
    queryClient.invalidateQueries({ queryKey: ["hr-shift-schedules"] });
    queryClient.invalidateQueries({ queryKey: ["hr-time-off"] });
  };

  const saveSchedule = useMutation({
    mutationFn: ({ userId, weekly }: { userId: string; weekly: WeeklySchedule }) =>
      saveShiftSchedule(userId, weekly, resolved),
    onSuccess: invalidate,
  });
  const bulkApply = useMutation({
    mutationFn: (body: {
      userIds?: string[];
      departmentId?: string;
      weekly: WeeklySchedule;
      employees?: Array<{ userId: string; departmentId?: string | null }>;
    }) => {
      const userIds = resolveBulkScheduleUserIds(body.employees || [], body);
      if (userIds.length === 0) {
        throw new Error("Pick at least one employee, or a department that has employees.");
      }
      return bulkApplyShiftSchedule({ userIds, weekly: body.weekly }, resolved);
    },
    onSuccess: invalidate,
  });
  const saveOverride = useMutation({
    mutationFn: (body: {
      userId: string;
      date: string;
      status: "on_shift" | "day_off" | "clear";
      startTime?: string;
      endTime?: string;
      note?: string;
    }) => saveShiftOverride(body, resolved),
    onSuccess: invalidate,
  });
  const createRequest = useMutation({
    mutationFn: (body: CreateTimeOffInput) => createTimeOffRequest(body, resolved),
    onSuccess: invalidate,
  });
  const reviewRequest = useMutation({
    mutationFn: ({ id, decision, reviewNote }: { id: string; decision: "approved" | "denied"; reviewNote?: string }) =>
      reviewTimeOffRequest(id, { decision, reviewNote }, resolved),
    onSuccess: invalidate,
  });
  const cancelRequest = useMutation({
    mutationFn: (id: string) => cancelTimeOffRequest(id, resolved),
    onSuccess: invalidate,
  });

  return { saveSchedule, bulkApply, saveOverride, createRequest, reviewRequest, cancelRequest, invalidate };
}
