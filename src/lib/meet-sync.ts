import { io, type Socket } from "socket.io-client";
import { apiClient } from "@/lib/api-client";
import { getDealDeskToken } from "@/lib/deal-desk/http";
import { resolveSocketBaseUrl } from "@/lib/socket-url";
import type { MeetLayout, MeetTheme } from "@/lib/meet-purpose";

/**
 * Shared room controls. Socket.IO namespace `/meet`.
 * Clients emit `meet:watch` / `meet:unwatch`. The server emits the events
 * below; clients do not broadcast layout, hands, or reactions themselves.
 * Heartbeats and meeting reads carry the same state when the socket is down.
 */

export const MEET_SOCKET_EVENTS = {
  state: "meet:state",
  layout: "meet:layout",
  hand: "meet:hand",
  reaction: "meet:reaction",
  audio: "meet:audio",
  participantAudio: "meet:participant-audio",
  participantRemoved: "meet:participant-removed",
  linkRevoked: "meet:link-revoked",
} as const;

export interface MeetWatchHandlers {
  onState: (payload: unknown) => void;
  onLayout: (payload: unknown) => void;
  onHand: (payload: unknown) => void;
  onReaction: (payload: unknown) => void;
  onAudio: (payload: unknown) => void;
  onParticipantAudio: (payload: unknown) => void;
  onParticipantRemoved: (payload: unknown) => void;
  onLinkRevoked: (payload: unknown) => void;
}

function authHeaders(token: string | null) {
  return token ? { headers: { Authorization: `Bearer ${token}` } } : undefined;
}

function messageOf(error: unknown, fallback: string): string {
  const response = (error as { response?: { status?: number; data?: { message?: string } } })?.response;
  const message = response?.data?.message;
  if (message) return message;
  if (!response) return `${fallback} Check your connection and try again.`;
  if (response.status === 404) return `${fallback} That control isn’t on the server yet.`;
  return `${fallback} (${response.status})`;
}

export async function postMeetLayout(
  code: string,
  body: { layout: MeetLayout; theme?: MeetTheme },
  token: string | null,
): Promise<unknown> {
  const url = token
    ? `/api/crm/meet/guest/${encodeURIComponent(code)}/layout`
    : `/api/crm/meet/meetings/${encodeURIComponent(code)}/layout`;
  try {
    const res = await apiClient.post(url, body, authHeaders(token));
    return res.data?.data;
  } catch (error) {
    throw new Error(messageOf(error, "Could not change the meeting layout."));
  }
}

export async function postMeetAudio(
  code: string,
  body: { noiseCancellation?: boolean; volumeLeveling?: boolean; echoReduction?: boolean },
  token: string | null,
): Promise<unknown> {
  const url = token
    ? `/api/crm/meet/guest/${encodeURIComponent(code)}/audio`
    : `/api/crm/meet/meetings/${encodeURIComponent(code)}/audio`;
  try {
    const res = await apiClient.post(url, body, authHeaders(token));
    return res.data?.data;
  } catch (error) {
    throw new Error(messageOf(error, "Could not change room audio."));
  }
}

export async function postMeetHand(
  code: string,
  body: { raised: boolean; participantId?: string },
  token: string | null,
): Promise<unknown> {
  const url = token
    ? `/api/crm/meet/guest/${encodeURIComponent(code)}/hand`
    : `/api/crm/meet/meetings/${encodeURIComponent(code)}/hand`;
  try {
    const res = await apiClient.post(url, body, authHeaders(token));
    return res.data?.data;
  } catch (error) {
    throw new Error(messageOf(error, "Could not update the raised hand."));
  }
}

export async function postMeetReaction(code: string, emoji: string, token: string | null): Promise<unknown> {
  const url = token
    ? `/api/crm/meet/guest/${encodeURIComponent(code)}/reactions`
    : `/api/crm/meet/meetings/${encodeURIComponent(code)}/reactions`;
  try {
    const res = await apiClient.post(url, { emoji }, authHeaders(token));
    return res.data?.data;
  } catch (error) {
    throw new Error(messageOf(error, "Could not send that reaction."));
  }
}

/** Subscribe to one room. Pass a guest pass, or null to use the CRM session. */
export async function watchMeeting(code: string, token: string | null, handlers: MeetWatchHandlers): Promise<() => void> {
  const authToken = token || await getDealDeskToken();
  if (!authToken) return () => undefined;
  const socket: Socket = io(`${resolveSocketBaseUrl()}/meet`, {
    path: process.env.NEXT_PUBLIC_SOCKET_PATH || "/socket.io",
    withCredentials: true,
    transports: ["websocket", "polling"],
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
    auth: { token: authToken },
  });
  const room = code.trim().toUpperCase();
  const watch = () => socket.emit("meet:watch", { code: room });
  socket.on("connect", watch);
  socket.on(MEET_SOCKET_EVENTS.state, handlers.onState);
  socket.on(MEET_SOCKET_EVENTS.layout, handlers.onLayout);
  socket.on(MEET_SOCKET_EVENTS.hand, handlers.onHand);
  socket.on(MEET_SOCKET_EVENTS.reaction, handlers.onReaction);
  socket.on(MEET_SOCKET_EVENTS.audio, handlers.onAudio);
  socket.on(MEET_SOCKET_EVENTS.participantAudio, handlers.onParticipantAudio);
  socket.on(MEET_SOCKET_EVENTS.participantRemoved, handlers.onParticipantRemoved);
  socket.on(MEET_SOCKET_EVENTS.linkRevoked, handlers.onLinkRevoked);
  return () => {
    socket.emit("meet:unwatch", { code: room });
    socket.removeAllListeners();
    socket.disconnect();
  };
}
