import { apiClient } from "@/lib/api-client";
import { absoluteShareUrl, parseDealContext, type DealShare, type PublicDealContext, type TeamDealContext } from "@/lib/deal-meeting-context";
import type { MeetLayout, MeetTheme } from "@/lib/meet-purpose";

/**
 * Deal Desk meeting links.
 *
 * POST /api/crm/deal-desk/deals/:id/meetings
 * GET  /api/crm/deal-desk/deals/:id/meetings
 * POST /api/crm/deal-desk/deals/:id/meetings/:code/revoke
 *
 * Customer (no auth):
 * GET  /api/crm/meet/deal-links/:token
 * POST /api/crm/meet/deal-links/:token/request  { name, email? }
 * then POST /api/crm/meet/guest/:code/join with the returned guestToken.
 *
 * `share.url` points at /meet/d/:token. `share` is null after revoke.
 */

export interface DealMeetingRecord {
  _id: string;
  code: string;
  title: string;
  status: "scheduled" | "live" | "ended" | null;
  visibility: "private";
  hostCrmUserId: string;
  roomPath: string;
  deal: TeamDealContext | PublicDealContext | null;
  share: DealShare | null;
  experience: { layout: MeetLayout; theme: MeetTheme } | null;
}

export interface DealLinkPreview {
  title: string;
  status: string | null;
  ended: boolean;
  endedReason: string | null;
  live: boolean;
  hostName: string;
  code: string;
  deal: PublicDealContext | null;
}

export interface DealLinkAdmission {
  admitted: boolean;
  live: boolean;
  guestToken: string;
  code: string;
  title: string;
  scheduledAt: string | null;
  ended?: boolean;
  endedReason?: string | null;
  deal: PublicDealContext | null;
}

const PASS_FLAG = (code: string) => `meet-deal-pass-${code.toUpperCase()}`;
const SHARE_KEY = (code: string) => `meet-deal-share-${code.toUpperCase()}`;
const NAME_KEY = (code: string) => `meet-deal-name-${code.toUpperCase()}`;
export const guestTokenKey = (code: string) => `meet-guest-${code.toUpperCase()}`;

export function rememberDealPass(code: string, guestToken: string, shareToken: string, name: string) {
  const room = code.toUpperCase();
  try {
    sessionStorage.setItem(guestTokenKey(room), guestToken);
    sessionStorage.setItem(PASS_FLAG(room), "1");
    sessionStorage.setItem(SHARE_KEY(room), shareToken);
    sessionStorage.setItem(NAME_KEY(room), name);
  } catch { /* storage blocked */ }
}

export function readDealPass(code: string): { guestToken: string; shareToken: string; name: string } | null {
  try {
    const room = code.toUpperCase();
    if (sessionStorage.getItem(PASS_FLAG(room)) !== "1") return null;
    const guestToken = sessionStorage.getItem(guestTokenKey(room)) || "";
    const shareToken = sessionStorage.getItem(SHARE_KEY(room)) || "";
    const name = sessionStorage.getItem(NAME_KEY(room)) || "";
    if (!guestToken || !shareToken) return null;
    return { guestToken, shareToken, name };
  } catch {
    return null;
  }
}

function messageOf(error: unknown, fallback: string): string {
  const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
  return message || fallback;
}

function statusOf(value: unknown): DealMeetingRecord["status"] {
  return value === "scheduled" || value === "live" || value === "ended" ? value : null;
}

function parseShare(value: unknown): DealShare | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<DealShare>;
  if (typeof raw.token !== "string" || typeof raw.path !== "string") return null;
  return { token: raw.token, path: raw.path, url: typeof raw.url === "string" ? raw.url : raw.path };
}

function parseRecord(value: unknown): DealMeetingRecord | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const code = typeof raw.code === "string" ? raw.code.toUpperCase() : "";
  if (!code) return null;
  const experience = raw.experience && typeof raw.experience === "object" ? raw.experience as { layout?: MeetLayout; theme?: MeetTheme } : null;
  return {
    _id: typeof raw._id === "string" ? raw._id : "",
    code,
    title: typeof raw.title === "string" ? raw.title : code,
    status: statusOf(raw.status),
    visibility: "private",
    hostCrmUserId: typeof raw.hostCrmUserId === "string" ? raw.hostCrmUserId : "",
    roomPath: typeof raw.roomPath === "string" ? raw.roomPath : `/crm/suprah-meet/room/${code}`,
    deal: parseDealContext(raw.deal),
    share: parseShare(raw.share),
    experience: experience?.layout ? { layout: experience.layout, theme: experience.theme || "default" } : null,
  };
}

export async function listDealMeetings(dealId: string): Promise<DealMeetingRecord[]> {
  try {
    const res = await apiClient.get(`/api/crm/deal-desk/deals/${encodeURIComponent(dealId)}/meetings`);
    const rows = res.data?.data?.meetings;
    return Array.isArray(rows) ? rows.map(parseRecord).filter((row): row is DealMeetingRecord => Boolean(row)) : [];
  } catch (error) {
    throw new Error(messageOf(error, "Could not load meeting links for this deal."));
  }
}

export async function createDealMeeting(dealId: string, title?: string): Promise<DealMeetingRecord> {
  try {
    const res = await apiClient.post(
      `/api/crm/deal-desk/deals/${encodeURIComponent(dealId)}/meetings`,
      title ? { title } : {},
    );
    const record = parseRecord(res.data?.data?.meeting);
    if (!record) throw new Error("The meeting link did not come back.");
    return record;
  } catch (error) {
    if (error instanceof Error && !("response" in error)) throw error;
    throw new Error(messageOf(error, "Could not create a meeting link."));
  }
}

export async function revokeDealMeeting(dealId: string, code: string): Promise<DealMeetingRecord> {
  try {
    const res = await apiClient.post(
      `/api/crm/deal-desk/deals/${encodeURIComponent(dealId)}/meetings/${encodeURIComponent(code)}/revoke`,
      {},
    );
    const record = parseRecord(res.data?.data?.meeting);
    if (!record) throw new Error("Could not confirm the revoke.");
    return record;
  } catch (error) {
    if (error instanceof Error && !("response" in error)) throw error;
    throw new Error(messageOf(error, "Could not revoke that meeting link."));
  }
}

async function publicDeal<T>(path: string, method: "GET" | "POST", body?: unknown): Promise<T> {
  const res = method === "GET"
    ? await apiClient.get(path)
    : await apiClient.post(path, body ?? {});
  return res.data?.data as T;
}

export async function previewDealLink(token: string): Promise<DealLinkPreview> {
  try {
    const data = await publicDeal<Record<string, unknown>>(`/api/crm/meet/deal-links/${encodeURIComponent(token)}`, "GET");
    return {
      title: typeof data.title === "string" ? data.title : "Suprah Meet",
      status: typeof data.status === "string" ? data.status : null,
      ended: data.ended === true,
      endedReason: typeof data.endedReason === "string" ? data.endedReason : null,
      live: data.live === true,
      hostName: typeof data.hostName === "string" ? data.hostName : "Your sales team",
      code: typeof data.code === "string" ? data.code : "",
      deal: parseDealContext(data.deal),
    };
  } catch (error) {
    throw new Error(messageOf(error, "This meeting link is not valid or has been revoked."));
  }
}

export async function requestDealLink(token: string, name: string, email?: string): Promise<DealLinkAdmission> {
  try {
    const data = await publicDeal<Record<string, unknown>>(
      `/api/crm/meet/deal-links/${encodeURIComponent(token)}/request`,
      "POST",
      { name, email: email || undefined },
    );
    if (data.ended === true) {
      return {
        admitted: false,
        live: false,
        guestToken: "",
        code: "",
        title: typeof data.title === "string" ? data.title : "Suprah Meet",
        scheduledAt: null,
        ended: true,
        endedReason: typeof data.endedReason === "string" ? data.endedReason : null,
        deal: null,
      };
    }
    return {
      admitted: data.admitted === true,
      live: data.live === true,
      guestToken: typeof data.guestToken === "string" ? data.guestToken : "",
      code: typeof data.code === "string" ? data.code : "",
      title: typeof data.title === "string" ? data.title : "Suprah Meet",
      scheduledAt: typeof data.scheduledAt === "string" ? data.scheduledAt : null,
      deal: parseDealContext(data.deal),
    };
  } catch (error) {
    throw new Error(messageOf(error, "Could not join this meeting."));
  }
}

export { absoluteShareUrl };
