export const AGENT_CALL_HEADER = "x-suprah-call-id";
export const LINE_STALE_AFTER_HIDDEN_MS = 15_000;
export const SLEEP_GAP_MS = 60_000;
export const APP_REOPEN_HIDDEN_MS = 30_000;
export const UPDATE_SETTLE_MS = 3_000;
export const UPDATE_OPEN_WINDOW_MS = 15_000;
export const CALL_INTENT_HOLD_MS = 120_000;
export const RESUMED_WINDOW_MS = 60_000;
export const HIDDEN_SLEEP_GAP_MS = 3 * 60_000;
export const EDIT_HOLD_MS = 30 * 60_000;
export const ENDED_EARLY_REFINE_MS = 15_000;

export const CALL_FAILED_HERE_NOTICE = "The call couldn't connect on this device.";
export const MICROPHONE_FAILED_NOTICE = "Your microphone couldn't start, so the call couldn't connect on this device.";
export const CALL_NO_LONGER_RINGING_NOTICE = "This call is no longer ringing.";
export const CALL_ENDED_EARLY_NOTICE = "The call ended before it connected.";
export const CALL_MOVED_NOTICE = "The call couldn't connect to your browser, so it is ringing for your teammates again.";
export const TEAMMATE_ANSWERED_NOTICE = "A teammate answered this call.";

const MICROPHONE_ERROR_CODES = new Set([42001, 42002, 42003]);
const CALL_ID_PATTERN = /^[a-f0-9]{24}$/i;

let callIntentAt = 0;
let callBusyCheck: () => boolean = () => false;

export function noteCallIntent(now = Date.now()): void {
  callIntentAt = now;
}

export function lastCallIntentAt(): number {
  return callIntentAt;
}

export function registerCallBusyCheck(check: () => boolean): void {
  callBusyCheck = check;
}

export function callBusy(): boolean {
  try {
    return callBusyCheck();
  } catch {
    return false;
  }
}

export type LegMatch = "match" | "other" | "unknown";

export function legCallId(headers: unknown): string | null {
  if (!Array.isArray(headers)) return null;
  for (const header of headers) {
    const name = typeof header?.name === "string" ? header.name.trim().toLowerCase() : "";
    const value = typeof header?.value === "string" ? header.value.trim() : "";
    if (name === AGENT_CALL_HEADER && value) return value;
  }
  return null;
}

export function matchLeg(headers: unknown, claimedCallId: string): LegMatch {
  const id = legCallId(headers);
  if (!id) return "unknown";
  return id === claimedCallId ? "match" : "other";
}

export function lineLooksStale(input: { readyAt: number; longHideAt: number; sleptAt: number; touch: boolean }): boolean {
  if (!input.readyAt) return false;
  if (input.sleptAt > input.readyAt) return true;
  return input.touch && input.longHideAt > input.readyAt;
}

export function isMicrophoneFailure(code: unknown): boolean {
  return MICROPHONE_ERROR_CODES.has(Number(code));
}

export function readIncomingCallIntent(search: string): { callId: string; answer: boolean } | null {
  const params = new URLSearchParams(search || "");
  const callId = (params.get("incomingCall") || "").trim();
  if (!CALL_ID_PATTERN.test(callId)) return null;
  return { callId, answer: params.get("answer") === "1" };
}

export function readIncomingCallMessage(data: unknown): { callId: string; answer: boolean } | null {
  const message = data as { type?: unknown; callId?: unknown; answer?: unknown } | null;
  if (message?.type !== "SUPRAH_INCOMING_CALL" || typeof message.callId !== "string" || !CALL_ID_PATTERN.test(message.callId)) return null;
  return { callId: message.callId, answer: message.answer === true };
}

export function withoutIncomingCallParams(href: string): string {
  const url = new URL(href);
  url.searchParams.delete("incomingCall");
  url.searchParams.delete("answer");
  return `${url.pathname}${url.search}${url.hash}`;
}

type ConnectingCall = { kind: string; phase: string; callLogId?: string; claiming?: boolean; claimedRevision?: number } | null | undefined;
type CallUpdate = { _id: string; status: string; routing?: { revision?: number } };

export function connectingCallNotice(active: ConnectingCall, call: CallUpdate): string | null {
  if (!active || active.kind !== "inbound" || active.callLogId !== call._id || active.phase === "active" || active.claiming) return null;
  if (call.status === "ivr") return CALL_MOVED_NOTICE;
  const claimed = active.claimedRevision;
  const revision = call.routing?.revision;
  if ((call.status === "answering" || call.status === "in-progress") && typeof claimed === "number" && typeof revision === "number" && revision > claimed) {
    return TEAMMATE_ANSWERED_NOTICE;
  }
  return null;
}

export type AnswerMarks = { tap: number; mic?: number; line?: number; claim?: number; leg?: number; active?: number };

export function answerTimings(marks: AnswerMarks): Record<string, number> {
  const span = (from?: number, to?: number) => (typeof from === "number" && typeof to === "number" ? Math.max(0, Math.round(to - from)) : null);
  const spans: Record<string, number | null> = {
    tapToMic: span(marks.tap, marks.mic),
    micToLine: span(marks.mic, marks.line),
    lineToClaim: span(marks.line, marks.claim),
    claimToLeg: span(marks.line, marks.leg),
    legToActive: span(marks.leg, marks.active),
  };
  return Object.fromEntries(Object.entries(spans).filter((entry): entry is [string, number] => entry[1] !== null));
}

export type CallQualitySummary = {
  candidateType?: string;
  protocol?: string;
  rttMs?: number;
  jitterMs?: number;
  jitterBufferMs?: number;
  packetsLost?: number;
  packetsReceived?: number;
};

type StatsRow = Record<string, unknown> & { id?: string; type?: string };

export function summarizeCallQuality(stats: Iterable<StatsRow>): CallQualitySummary | null {
  const rows = Array.from(stats || []);
  const byId = new Map(rows.map((row) => [String(row.id), row]));
  const transport = rows.find((row) => row.type === "transport" && typeof row.selectedCandidatePairId === "string");
  const pair = (transport ? byId.get(String(transport.selectedCandidatePairId)) : undefined)
    || rows.find((row) => row.type === "candidate-pair" && row.selected === true)
    || rows.find((row) => row.type === "candidate-pair" && row.nominated === true && row.state === "succeeded");
  const local = pair ? byId.get(String(pair.localCandidateId)) : undefined;
  const inbound = rows.find((row) => row.type === "inbound-rtp" && (row.kind === "audio" || row.mediaType === "audio"));
  const summary: CallQualitySummary = {};
  if (typeof local?.candidateType === "string") summary.candidateType = local.candidateType;
  const protocol = local?.candidateType === "relay" ? local?.relayProtocol || local?.protocol : local?.protocol;
  if (typeof protocol === "string" && protocol) summary.protocol = protocol.toLowerCase();
  if (typeof pair?.currentRoundTripTime === "number") summary.rttMs = Math.round(pair.currentRoundTripTime * 1000);
  if (typeof inbound?.jitter === "number") summary.jitterMs = Math.round(inbound.jitter * 1000);
  const emitted = Number(inbound?.jitterBufferEmittedCount);
  if (typeof inbound?.jitterBufferDelay === "number" && emitted > 0) summary.jitterBufferMs = Math.round((inbound.jitterBufferDelay / emitted) * 1000);
  if (typeof inbound?.packetsLost === "number") summary.packetsLost = Math.max(0, inbound.packetsLost);
  if (typeof inbound?.packetsReceived === "number") summary.packetsReceived = inbound.packetsReceived;
  return Object.keys(summary).length ? summary : null;
}

export function autoUpdateAllowed(input: {
  standalone: boolean;
  visible: boolean;
  openedAt: number;
  now: number;
  callBusy: boolean;
  callIntentAt: number;
  typing: boolean;
  editedAt: number;
  liveMedia: boolean;
}): boolean {
  if (!input.standalone || !input.visible || input.callBusy || input.typing || input.liveMedia) return false;
  if (input.editedAt && input.now - input.editedAt < EDIT_HOLD_MS) return false;
  if (input.now - input.openedAt > UPDATE_OPEN_WINDOW_MS) return false;
  return !(input.callIntentAt && input.now - input.callIntentAt < CALL_INTENT_HOLD_MS);
}
