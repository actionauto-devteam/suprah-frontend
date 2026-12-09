import { apiClient } from "../api-client";
import { fmtShortDateTimeMDT, fmtTimeMDT, isTodayMDT, isTomorrowMDT, isYesterdayMDT } from "../timezone";

export type FollowUpPreset = "1h" | "later_today" | "tomorrow_morning";
export type FollowUpStatus = "open" | "done";

export interface LeadFollowUp {
  id: string;
  leadId: string;
  customerName: string;
  phone: string;
  email: string;
  leadStatus: string;
  leadMissing: boolean;
  dueAt: string;
  note: string;
  status: FollowUpStatus;
  overdue: boolean;
  notifiedAt: string | null;
  doneAt: string | null;
  createdAt: string;
}

export interface LeadFollowUpList {
  items: LeadFollowUp[];
  total: number;
  page: number;
  pages: number;
  due: number;
  asOf: string;
}

export const FOLLOW_UPS_KEY = ["lead-follow-ups"] as const;

export async function listFollowUps(
  params: { status?: FollowUpStatus; leadId?: string; page?: number; limit?: number; q?: string },
  signal?: AbortSignal,
): Promise<LeadFollowUpList> {
  const res = await apiClient.get("/api/crm/follow-ups", { params, signal });
  const data = res.data?.data || {};
  return {
    items: Array.isArray(data.items) ? (data.items as LeadFollowUp[]) : [],
    total: Number(data.total) || 0,
    page: Number(data.page) || 1,
    pages: Number(data.pages) || 1,
    due: Number(data.due) || 0,
    asOf: typeof data.asOf === "string" ? data.asOf : "",
  };
}

export async function createFollowUp(input: { leadId: string; preset?: FollowUpPreset; dueLocal?: string; note?: string }) {
  const res = await apiClient.post("/api/crm/follow-ups", input);
  return res.data?.data as LeadFollowUp;
}

export async function markFollowUpDone(id: string, done = true) {
  const res = await apiClient.post(`/api/crm/follow-ups/${id}/done`, { done });
  return res.data?.data as LeadFollowUp;
}

export async function deleteFollowUp(id: string) {
  await apiClient.delete(`/api/crm/follow-ups/${id}`);
}

export function followUpDueLabel(value: string): string {
  if (isTodayMDT(value)) return `Today ${fmtTimeMDT(value)}`;
  if (isTomorrowMDT(value)) return `Tomorrow ${fmtTimeMDT(value)}`;
  if (isYesterdayMDT(value)) return `Yesterday ${fmtTimeMDT(value)}`;
  return fmtShortDateTimeMDT(value);
}
