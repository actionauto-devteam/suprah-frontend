"use client";

import { useCallback, useEffect } from "react";
import { TelnyxRTC } from "@telnyx/webrtc";
import { toast } from "sonner";
import { apiClient } from "@/lib/api-client";
import { fmtShortDateTimeMDT } from "@/lib/timezone";
import { commActions, getCommState } from "@/lib/communicationStore";
import { MICROPHONE_PROBLEM_MESSAGES, microphoneProblem, openMicrophone, rememberMicrophone, savedMicrophoneId } from "@/lib/callMicrophone";
import { toDialable } from "@/lib/phoneDialing";
import {
  CALL_FAILED_HERE_NOTICE,
  HIDDEN_SLEEP_GAP_MS,
  LINE_STALE_AFTER_HIDDEN_MS,
  MICROPHONE_FAILED_NOTICE,
  RESUMED_WINDOW_MS,
  SLEEP_GAP_MS,
  answerTimings,
  isMicrophoneFailure,
  legCallId,
  lineLooksStale,
  matchLeg,
  summarizeCallQuality,
  type AnswerMarks,
} from "@/lib/incomingCallPhone";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const CALL_LOG_PATH = "/api/crm/communications/calls/log";
const READY_TIMEOUT_MS = 12_000;
const ANSWER_WINDOW_MS = 25_000;
const ANSWERED_RETRIES = 2;
const ANSWERED_RETRY_MS = 1_500;
const REPORT_RETRY_MS = 2_000;
const START_RETRY_MS = 800;
const NETWORK_STATES = ["trying", "recovering", "early", "ringing", "answering", "active", "held"];
const CLIENT_MAX_AGE_MS = 23 * 60 * 60 * 1000;
const SLOT_COUNT = 6;
const BROWSER_ID_KEY = "suprah-phone-browser-id";
const LATE_LEG_REFUSE_MS = 30_000;
const PREPARE_RETRY_MS = 10_000;
const QUALITY_SAMPLE_SECONDS = [5, 30];
const LINE_WATCH_TICK_MS = 5_000;

let client: TelnyxRTC | null = null;
let clientTabKey: string | null = null;
let clientStartedAt = 0;
let connecting: Promise<TelnyxRTC> | null = null;
let callerNumber = "";
let currentCall: any = null;
type SdkCall = typeof currentCall;
let pendingAnswer: { callLogId: string; until: number } | null = null;
let refuseInvitesUntil = 0;
let remoteAudioEl: HTMLAudioElement | null = null;
let tabSlot: Promise<number> | null = null;
let copiedSessionCleared = false;
let answerReport: { callLogId: string; revision?: number | null; active: boolean; sent: boolean; sending?: boolean } | null = null;
let dialing = false;
let abandonedAnswer: string | null = null;
let clientReadyAt = 0;
let lineWatchInstalled = false;
let pageHiddenAt = 0;
let pageShownAt = 0;
let lastLongHideAt = 0;
let lastSleepAt = 0;
let lastTickAt = 0;
let prepareFailedAt = 0;
let answerMarks: (AnswerMarks & { callLogId: string; reused: boolean; resumed: boolean }) | null = null;

const newClientCallId = () =>
  `cc_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

function softphoneError(code: string, message: string) {
  return Object.assign(new Error(message), { code, userMessage: message });
}

function ensureAudioElement(): HTMLAudioElement {
  if (remoteAudioEl) return remoteAudioEl;
  const el = document.createElement("audio");
  el.autoplay = true;
  el.style.display = "none";
  el.id = "suprah-comm-remote-audio";
  document.body.appendChild(el);
  remoteAudioEl = el;
  return el;
}

function browserId(): string {
  try {
    const saved = window.localStorage.getItem(BROWSER_ID_KEY) || "";
    if (/^[a-z0-9]{12,40}$/.test(saved)) return saved;
    const random = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
    const fresh = random.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 32);
    if (fresh.length < 12) return "";
    window.localStorage.setItem(BROWSER_ID_KEY, fresh);
    return fresh;
  } catch {
    return "";
  }
}

async function pickSlot(): Promise<number> {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (locks?.request) {
    for (let slot = 0; slot < SLOT_COUNT; slot += 1) {
      const held = await new Promise<boolean>((resolve) => {
        locks
          .request(`suprah-phone-slot-${slot}`, { ifAvailable: true }, (lock) => {
            if (!lock) {
              resolve(false);
              return undefined;
            }
            resolve(true);
            return new Promise<void>(() => undefined);
          })
          .catch(() => resolve(false));
      });
      if (held) return slot;
    }
  }
  return Math.floor(Math.random() * SLOT_COUNT);
}

async function tabKey(): Promise<string | null> {
  const id = browserId();
  if (!id) return null;
  if (!tabSlot) tabSlot = pickSlot();
  return `${id}:${await tabSlot}`;
}

function clearCopiedSession() {
  if (copiedSessionCleared) return;
  copiedSessionCleared = true;
  try {
    Object.keys(window.sessionStorage)
      .filter((key) => key.startsWith("telnyx-voice-sdk-"))
      .forEach((key) => window.sessionStorage.removeItem(key));
  } catch {
    return;
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function touchScreen(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches === true;
}

function installLineWatch() {
  if (lineWatchInstalled || typeof window === "undefined") return;
  lineWatchInstalled = true;
  lastTickAt = Date.now();
  document.addEventListener("visibilitychange", () => {
    const now = Date.now();
    if (document.visibilityState === "hidden") {
      pageHiddenAt = now;
      return;
    }
    if (pageHiddenAt && now - pageHiddenAt >= LINE_STALE_AFTER_HIDDEN_MS) lastLongHideAt = now;
    if (lastTickAt && now - lastTickAt >= HIDDEN_SLEEP_GAP_MS) lastSleepAt = now;
    if (pageHiddenAt) pageShownAt = now;
    pageHiddenAt = 0;
    lastTickAt = now;
  });
  setInterval(() => {
    const now = Date.now();
    if (now - lastTickAt >= (document.visibilityState === "visible" ? SLEEP_GAP_MS : HIDDEN_SLEEP_GAP_MS)) lastSleepAt = now;
    lastTickAt = now;
  }, LINE_WATCH_TICK_MS);
}

function lineIsStale(): boolean {
  return lineLooksStale({ readyAt: clientReadyAt, longHideAt: lastLongHideAt, sleptAt: lastSleepAt, touch: touchScreen() });
}

function lineNeedsRefresh(): boolean {
  return Boolean(client) && (!clientTabKey || lineIsStale() || Date.now() - clientStartedAt > CLIENT_MAX_AGE_MS);
}

function networkType(): string {
  const connection = (navigator as Navigator & { connection?: { type?: unknown; effectiveType?: unknown } }).connection;
  return [connection?.type, connection?.effectiveType]
    .filter((part): part is string => typeof part === "string" && /^[a-z0-9-]{1,20}$/i.test(part))
    .join("-");
}

function refuseLeg(call: SdkCall) {
  call.__localHangup = true;
  try {
    void Promise.resolve(call.hangup()).catch(() => undefined);
  } catch {
    return;
  }
}

function hangupFailedLeg(call: SdkCall) {
  if (!call.__failure) call.__failure = "connection";
  try {
    void Promise.resolve(call.hangup()).catch(() => undefined);
  } catch {
    return;
  }
}

async function reportCall(body: Record<string, unknown>, retry = true): Promise<unknown> {
  try {
    const response = await apiClient.post(CALL_LOG_PATH, body);
    return response.data?.data;
  } catch {
    if (!retry) return undefined;
    await wait(REPORT_RETRY_MS);
    return reportCall(body, false);
  }
}

function impersonatedOrg(): string {
  try {
    return window.localStorage.getItem("admin_impersonate_org_id") || "";
  } catch {
    return "";
  }
}

function sendEndOnUnload(body: Record<string, unknown>) {
  try {
    const token = (window as unknown as { __AUTH_TOKEN__?: string }).__AUTH_TOKEN__;
    const org = impersonatedOrg();
    void fetch(`${API_URL}${CALL_LOG_PATH}`, {
      method: "POST",
      keepalive: true,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(org ? { "x-impersonate-org-id": org } : {}),
      },
      body: JSON.stringify(body),
    }).catch(() => undefined);
  } catch {
    return;
  }
}

function endReport(
  call: { cause?: unknown; sipCode?: unknown; __localHangup?: boolean; __activeAt?: number },
  clientCallId: string,
  extra: Record<string, unknown> = {}
) {
  return {
    clientCallId,
    event: "end",
    hangupCause: call.cause,
    ...(Number.isFinite(Number(call.sipCode)) ? { sipCode: Number(call.sipCode) } : {}),
    ...(call.__localHangup ? { localHangup: true } : {}),
    ...(call.__activeAt ? { talkMs: Math.max(0, Date.now() - call.__activeAt) } : {}),
    ...extra,
  };
}

let unloadReportInstalled = false;

function reportPageClose(event?: Event) {
  const call = currentCall;
  if (!call) return;
  const ccid = call.__clientCallId;
  if (ccid && !call.__reportedEnd) {
    call.__reportedEnd = true;
    call.__localHangup = true;
    sendEndOnUnload(endReport(call, ccid, { hangupCause: "page-closed" }));
  }
  if (event?.type !== "pagehide") return;
  try {
    call.__localHangup = true;
    void Promise.resolve(call.hangup()).catch(() => undefined);
  } catch {
    return;
  }
}

function installUnloadReport() {
  if (unloadReportInstalled || typeof window === "undefined") return;
  unloadReportInstalled = true;
  window.addEventListener("beforeunload", reportPageClose, true);
  window.addEventListener("pagehide", reportPageClose, true);
}

function reportAnswered(retry = 0) {
  const report = answerReport;
  if (!report || report.sent || !report.active || report.revision === undefined) return;
  if (report.sending && retry === 0) return;
  report.sending = true;
  void apiClient
    .post(`/api/crm/communications/calls/${report.callLogId}/answered`, answeredBody(report))
    .then(() => {
      report.sent = true;
      report.sending = false;
    })
    .catch(() => {
      if (answerReport !== report || retry >= ANSWERED_RETRIES) {
        report.sending = false;
        return;
      }
      setTimeout(() => reportAnswered(retry + 1), ANSWERED_RETRY_MS);
    });
}

function answeredBody(report: { callLogId: string; revision?: number | null }): Record<string, unknown> {
  const body: Record<string, unknown> = typeof report.revision === "number" ? { revision: report.revision } : {};
  const marks = answerMarks;
  if (!marks || marks.callLogId !== report.callLogId) return body;
  const network = networkType();
  const legId = currentCall?.__callLogId === report.callLogId ? currentCall?.telnyxIDs?.telnyxLegId : undefined;
  return {
    ...body,
    timings: answerTimings(marks),
    lineReused: marks.reused,
    resumed: marks.resumed,
    ...(network ? { network } : {}),
    ...(typeof legId === "string" && legId ? { legId } : {}),
  };
}

function scheduleQualityReports(call: SdkCall) {
  if (call.__qualityScheduled || typeof window === "undefined") return;
  call.__qualityScheduled = true;
  for (const seconds of QUALITY_SAMPLE_SECONDS) setTimeout(() => void sendCallQuality(call, seconds), seconds * 1000);
}

async function sendCallQuality(call: SdkCall, seconds: number) {
  if (["hangup", "destroy"].includes(call.state)) return;
  const callLogId = call.__callLogId || (currentCall === call ? getCommState().activeCall?.callLogId : undefined);
  const peer = call.peer?.instance;
  if (!callLogId || typeof peer?.getStats !== "function") return;
  try {
    const report = await peer.getStats();
    const summary = summarizeCallQuality(Array.from(report.values()));
    if (!summary) return;
    const network = networkType();
    await apiClient.post(`/api/crm/communications/calls/${callLogId}/quality`, {
      at: seconds,
      direction: call.direction === "outbound" ? "outbound" : "inbound",
      ...summary,
      ...(network ? { network } : {}),
    });
  } catch {
    return;
  }
}

function watchForLeg(pending: { callLogId: string; until: number }) {
  setTimeout(() => {
    if (pendingAnswer !== pending) return;
    pendingAnswer = null;
    if (answerReport?.callLogId === pending.callLogId) answerReport = null;
    refuseInvitesUntil = Date.now() + LATE_LEG_REFUSE_MS;
    const active = getCommState().activeCall;
    if (active?.callLogId !== pending.callLogId || active.phase === "active") return;
    commActions.setActiveCall(null);
    commActions.showCallNotice(CALL_FAILED_HERE_NOTICE);
  }, Math.max(0, pending.until - Date.now()) + 500);
}

interface LoggedCall {
  call?: {
    _id?: string;
    from?: string;
    lineLabel?: string;
    callbackPermission?: { attempt?: number; maxAttempts?: number; expiresAt?: string } | null;
  };
  correlation?: Record<string, unknown>;
}

async function startCallLog(body: Record<string, unknown>): Promise<LoggedCall> {
  for (let attempt = 0; ; attempt += 1) {
    let failure: { status?: number; data?: { message?: string } } | undefined;
    try {
      const response = await apiClient.post(CALL_LOG_PATH, body);
      const logged: LoggedCall | undefined = response.data?.data;
      if (logged?.call?._id) return logged;
      failure = { status: 500 };
    } catch (err) {
      failure = (err as { response?: { status?: number; data?: { message?: string } } })?.response;
      if (failure?.status === 403 || failure?.status === 503) {
        throw softphoneError("CALL_NOT_ALLOWED", failure.data?.message || "This call can't be placed right now.");
      }
    }
    const retryable = !failure || failure.status === undefined || [429, 502, 504].includes(failure.status);
    if (attempt >= 1 || !retryable) {
      throw softphoneError("CALL_NOT_LOGGED", "Couldn't start the call. Please try again.");
    }
    await wait(START_RETRY_MS);
  }
}

function adoptRecoveredCall(call: { id?: unknown; state?: unknown; [key: string]: unknown }) {
  const previous = currentCall;
  if (!previous || previous === call || !previous.id || previous.id !== call.id) return;
  if (call.state === "hangup" || call.state === "destroy") return;
  for (const key of ["__clientCallId", "__callLogId", "__reportedAnswered", "__reportedEnd", "__activeAt", "__localHangup", "__reachedNetwork", "isMuted"]) {
    if (call[key] === undefined && previous[key] !== undefined) call[key] = previous[key];
  }
  previous.__replaced = true;
  call.__recovered = true;
  currentCall = call;
}

function lineBusy(): boolean {
  return Boolean(currentCall) || dialing || Boolean(pendingAnswer && Date.now() < pendingAnswer.until);
}

function handleNotification(notification: any) {
  if (notification.type !== "callUpdate" || !notification.call) return;
  const call = notification.call;
  adoptRecoveredCall(call);
  if (NETWORK_STATES.includes(call.state)) call.__reachedNetwork = true;

  switch (call.state) {
    case "ringing": {
      if (call.direction && call.direction !== "inbound") break;
      if (call.__recovered) break;
      const active = getCommState().activeCall;
      const headers = call.options?.customHeaders;
      if (pendingAnswer && Date.now() < pendingAnswer.until && active?.callLogId === pendingAnswer.callLogId) {
        const match = matchLeg(headers, pendingAnswer.callLogId);
        if (match === "other") {
          refuseLeg(call);
          break;
        }
        call.__callLogId = match === "match" || Date.now() >= refuseInvitesUntil ? pendingAnswer.callLogId : null;
        if (answerMarks?.callLogId === pendingAnswer.callLogId) answerMarks.leg = Date.now();
        pendingAnswer = null;
        currentCall = call;
        try {
          void Promise.resolve(call.answer()).catch(() => hangupFailedLeg(call));
        } catch {
          hangupFailedLeg(call);
        }
        commActions.patchActiveCall({ phase: "connecting" });
      } else if (pendingAnswer || Date.now() < refuseInvitesUntil) {
        pendingAnswer = null;
        refuseInvitesUntil = 0;
        abandonedAnswer = null;
        call.hangup();
      } else if (legCallId(headers)) {
        refuseLeg(call);
      }
      break;
    }
    case "active": {
      currentCall = call;
      if (!call.__activeAt) call.__activeAt = Date.now();
      if (answerMarks && call.__callLogId && answerMarks.callLogId === call.__callLogId && !answerMarks.active) answerMarks.active = call.__activeAt;
      scheduleQualityReports(call);
      commActions.patchActiveCall({ phase: "active", startedAt: getCommState().activeCall?.startedAt ?? Date.now() });
      const ccid = (call as any).__clientCallId;
      if (ccid && !call.__reportedAnswered) {
        call.__reportedAnswered = true;
        reportCall({ clientCallId: ccid, event: "answered" });
      }
      const report = answerReport;
      if (call.__callLogId && report && report.callLogId === call.__callLogId) {
        report.active = true;
        reportAnswered();
      }
      break;
    }
    case "hangup":
    case "destroy": {
      const ccid = (call as any).__clientCallId;
      const failedHere = currentCall === call && Boolean(call.__callLogId) && !call.__activeAt && !call.__localHangup && !call.__replaced
        && getCommState().activeCall?.callLogId === call.__callLogId;
      if (currentCall === call) {
        currentCall = null;
        commActions.setActiveCall(null);
      }
      if (failedHere && call.__failure) commActions.showCallNotice(call.__failure === "microphone" ? MICROPHONE_FAILED_NOTICE : CALL_FAILED_HERE_NOTICE);
      else if (failedHere) commActions.endedBeforeConnect(String(call.__callLogId));
      if (call.__replaced) break;
      if (call.__callLogId && answerReport?.callLogId === call.__callLogId) answerReport = null;
      if (ccid && !(call as any).__reportedEnd) {
        (call as any).__reportedEnd = true;
        if (!call.__reachedNetwork && !call.__localHangup) {
          void reportCall({ clientCallId: ccid, event: "failed", hangupCause: "call-not-started" });
          commActions.showCallNotice("The call couldn't start. Please try again.");
        } else {
          void reportCall(endReport(call, ccid));
        }
      }
      break;
    }
    default:
      break;
  }
}

async function disconnectClient(c: TelnyxRTC | null) {
  if (!c) return;
  try {
    await Promise.resolve(c.disconnect());
  } catch {
    return;
  }
}

function dropClient() {
  const old = client;
  client = null;
  clientTabKey = null;
  clientReadyAt = 0;
  if (!old) return;
  old.off("telnyx.notification", handleNotification);
  void disconnectClient(old);
}

async function createClient(): Promise<TelnyxRTC> {
  const key = await tabKey().catch(() => null);
  const { data } = await apiClient.post("/api/crm/communications/rtc/token", key ? { tabKey: key } : {});
  const payload = data?.data || data;
  callerNumber = payload.callerNumber || "";
  clearCopiedSession();
  installUnloadReport();

  const c = new TelnyxRTC({ login_token: payload.token });
  c.remoteElement = ensureAudioElement() as any;

  const gate: { settle?: (error?: Error) => void } = {};
  const ready = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => gate.settle?.(softphoneError("SOFTPHONE_NOT_READY", "Your phone line couldn't connect.")),
      READY_TIMEOUT_MS
    );
    gate.settle = (error?: Error) => {
      clearTimeout(timer);
      gate.settle = undefined;
      if (error) reject(error);
      else resolve();
    };
  });

  c.on("telnyx.ready", () => {
    gate.settle?.();
    if (client !== c) return;
    clientReadyAt = Date.now();
    commActions.setSoftphoneReady(true);
  });
  c.on("telnyx.error", (event: { callId?: string; error?: { code?: unknown } } | undefined) => {
    if (event?.callId) {
      if (currentCall?.id === event.callId) currentCall.__failure = isMicrophoneFailure(event.error?.code) ? "microphone" : "connection";
      return;
    }
    gate.settle?.(softphoneError("SOFTPHONE_NOT_READY", "Your phone line couldn't connect."));
    if (client !== c) return;
    commActions.setSoftphoneReady(false);
    if (lineBusy()) return;
    client = null;
    clientTabKey = null;
    void disconnectClient(c);
  });
  c.on("telnyx.socket.close", () => {
    gate.settle?.(softphoneError("SOFTPHONE_NOT_READY", "Your phone line couldn't connect."));
    if (client !== c || lineBusy()) return;
    client = null;
    clientTabKey = null;
    void disconnectClient(c);
  });
  c.on("telnyx.notification", handleNotification);

  try {
    await c.connect();
    await ready;
  } catch (error) {
    await disconnectClient(c);
    throw error;
  }
  client = c;
  clientTabKey = typeof payload.tabKey === "string" && payload.tabKey ? payload.tabKey : null;
  clientStartedAt = Date.now();
  clientReadyAt = clientStartedAt;
  commActions.setSoftphoneReady(true);
  const micId = savedMicrophoneId();
  if (micId) await c.setAudioSettings({ micId }).catch(() => undefined);
  return c;
}

export async function switchCallMicrophone(micId: string) {
  rememberMicrophone(micId);
  if (client && micId) await client.setAudioSettings({ micId }).catch(() => undefined);
  if (currentCall?.setAudioInDevice && micId) {
    await Promise.resolve(currentCall.setAudioInDevice(micId, Boolean(currentCall.isMuted))).catch(() => undefined);
  }
}

async function ensureClient(fresh = false): Promise<TelnyxRTC> {
  if (connecting) return connecting;
  if (client && !currentCall && (fresh || !client.connected || Date.now() - clientStartedAt > CLIENT_MAX_AGE_MS)) dropClient();
  if (client) return client;
  connecting = createClient().finally(() => {
    connecting = null;
  });
  return connecting;
}

export function prepareCallLine(): void {
  if (typeof window === "undefined") return;
  installLineWatch();
  if (currentCall || dialing || connecting || getCommState().activeCall) return;
  if (Date.now() - prepareFailedAt < PREPARE_RETRY_MS) return;
  const refresh = lineNeedsRefresh();
  if (client && client.connected && !refresh) return;
  void ensureClient(refresh).catch(() => {
    prepareFailedAt = Date.now();
  });
}

async function claimCall(callLogId: string) {
  const send = async () => {
    const sentTabKey = clientTabKey;
    const response = await apiClient.post(`/api/crm/communications/calls/${callLogId}/claim`, sentTabKey ? { tabKey: sentTabKey } : {});
    const data = response.data?.data || {};
    return { call: data.call, sentTabKey, usedTabKey: typeof data.tabKey === "string" ? data.tabKey : null };
  };
  try {
    return await send();
  } catch (err) {
    if ((err as { response?: { status?: number } })?.response?.status !== 428) throw err;
    await ensureClient(true);
    return send();
  }
}

async function ensureMicrophone(outbound = false): Promise<string> {
  const stillRinging = outbound ? "" : " The call is still ringing for your teammates.";
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw softphoneError("MIC_UNAVAILABLE", `This browser can't use a microphone for calls.${stillRinging}`);
  }
  try {
    const opened = await openMicrophone(savedMicrophoneId());
    opened.stream.getTracks().forEach((track) => track.stop());
    if (opened.fellBack && opened.deviceId && client) {
      await client.setAudioSettings({ micId: opened.deviceId }).catch(() => undefined);
    }
    return opened.deviceId;
  } catch (error) {
    const problem = microphoneProblem(error);
    throw softphoneError(
      problem === "blocked" ? "MIC_BLOCKED" : `MIC_${problem.toUpperCase()}`,
      `${MICROPHONE_PROBLEM_MESSAGES[problem]}${stillRinging}`
    );
  }
}

export function useTelnyxRTC() {
  useEffect(() => {
    const signedOut = () => {
      if (!currentCall) dropClient();
    };
    installUnloadReport();
    installLineWatch();
    window.addEventListener("suprah:clear-private-cache", signedOut);
    return () => window.removeEventListener("suprah:clear-private-cache", signedOut);
  }, []);

  /** Outbound call from the customer profile. */
  const dial = useCallback(
    async (rawNumber: string, opts?: { customerId?: string; leadId?: string; displayName?: string }) => {
      if (getCommState().activeCall) throw softphoneError("ALREADY_ON_CALL", "You're already on a call.");
      if (dialing) throw softphoneError("ALREADY_ON_CALL", "Your call is already starting.");
      const phoneNumber = toDialable(rawNumber);
      if (!phoneNumber) {
        throw softphoneError("BAD_NUMBER", "Enter the full phone number with the area code.");
      }
      dialing = true;
      try {
        const workingMicId = await ensureMicrophone(true);
        const c = await ensureClient().catch(() => {
          commActions.setSoftphoneReady(false);
          throw softphoneError("SOFTPHONE_NOT_READY", "Your phone line couldn't connect. Check your internet connection and try again.");
        });
        const clientCallId = newClientCallId();

        commActions.setActiveCall({
          kind: "outbound",
          phase: "ringing",
          phoneNumber,
          displayName: opts?.displayName,
          muted: false,
          clientCallId,
        });

        let logged: LoggedCall;
        try {
          logged = await startCallLog({
            clientCallId,
            event: "start",
            toPhone: phoneNumber,
            customerId: opts?.customerId,
            leadId: opts?.leadId,
          });
        } catch (err) {
          if (getCommState().activeCall?.clientCallId === clientCallId) commActions.setActiveCall(null);
          if ((err as { code?: string })?.code === "CALL_NOT_LOGGED") void reportCall({ clientCallId, event: "failed", hangupCause: "not-logged" });
          throw err;
        }

        if (getCommState().activeCall?.clientCallId !== clientCallId) {
          void reportCall({ clientCallId, event: "end", hangupCause: "ended-before-dial", localHangup: true });
          throw softphoneError("CALL_ENDED", "The call was canceled.");
        }

        const callback = logged.call?.callbackPermission;
        if (callback?.attempt && callback.maxAttempts && callback.expiresAt) {
          toast.info("Calling back a Do Not Contact customer", {
            description: `Allowed because they called you. Try ${callback.attempt} of ${callback.maxAttempts}, until ${fmtShortDateTimeMDT(callback.expiresAt)}.`,
          });
        }

        const fromNumber = logged.call?.from || callerNumber;
        if (logged.call?._id) commActions.patchActiveCall({ callLogId: logged.call._id, fromNumber, lineLabel: logged.call.lineLabel });

        try {
          const micId = workingMicId || savedMicrophoneId();
          const call = c.newCall({
            destinationNumber: phoneNumber,
            callerNumber: fromNumber,
            audio: true,
            video: false,
            ...(micId ? { micId } : {}),
            ...(logged.correlation ? { clientState: btoa(JSON.stringify({ kind: 'recording-outbound', ...logged.correlation })) } : {}),
          });
          (call as any).__clientCallId = clientCallId;
          currentCall = call;
        } catch {
          commActions.setActiveCall(null);
          void reportCall({ clientCallId, event: "failed", hangupCause: "call-not-started" });
          throw softphoneError("CALL_NOT_STARTED", "Couldn't start the call. Please try again.");
        }
      } finally {
        dialing = false;
      }
    },
    []
  );

  /** Claim + auto-answer an inbound ringing call. */
  const answerInbound = useCallback(async (callLogId: string, meta: { phoneNumber: string; displayName?: string; fromNumber?: string; lineLabel?: string }) => {
    if (getCommState().activeCall) throw softphoneError("ALREADY_ON_CALL", "You're already on a call.");
    if (dialing) throw softphoneError("ALREADY_ON_CALL", "Your call is already starting.");
    installLineWatch();
    const tappedAt = Date.now();
    const marks: NonNullable<typeof answerMarks> = {
      callLogId,
      tap: tappedAt,
      reused: false,
      resumed: pageShownAt > 0 && tappedAt - pageShownAt < RESUMED_WINDOW_MS,
    };
    answerMarks = marks;
    commActions.setActiveCall({
      kind: "inbound",
      phase: "connecting",
      phoneNumber: meta.phoneNumber,
      displayName: meta.displayName,
      muted: false,
      callLogId,
      fromNumber: meta.fromNumber,
      lineLabel: meta.lineLabel,
      claiming: true,
    });
    try {
      const workingMicId = await ensureMicrophone();
      marks.mic = Date.now();
      const refresh = lineNeedsRefresh();
      marks.reused = Boolean(client?.connected) && !refresh && !connecting;
      const line = await ensureClient(refresh).catch(() => {
        commActions.setSoftphoneReady(false);
        throw softphoneError(
          "SOFTPHONE_NOT_READY",
          "Your phone line couldn't connect. Check your internet connection and try again. The call is still ringing for your teammates."
        );
      });
      marks.line = Date.now();
      if (workingMicId && workingMicId !== savedMicrophoneId()) {
        await line.setAudioSettings({ micId: workingMicId }).catch(() => undefined);
      }
    } catch (err) {
      if (getCommState().activeCall?.callLogId === callLogId) commActions.setActiveCall(null);
      commActions.finishClaim(callLogId);
      throw err;
    }
    if (getCommState().activeCall?.callLogId !== callLogId) {
      commActions.finishClaim(callLogId);
      return;
    }
    const pending = { callLogId, until: Date.now() + ANSWER_WINDOW_MS };
    pendingAnswer = pending;
    answerReport = { callLogId, active: false, sent: false };
    watchForLeg(pending);
    try {
      const claim = await claimCall(callLogId);
      marks.claim = Date.now();
      const revision = claim.call?.routing?.revision;
      if (claim.sentTabKey && claim.usedTabKey !== claim.sentTabKey && !currentCall) dropClient();
      if (answerReport?.callLogId === callLogId) {
        answerReport.revision = typeof revision === "number" ? revision : null;
        reportAnswered();
      }
      commActions.removeIncoming(callLogId);
      commActions.finishClaim(callLogId, typeof revision === "number" ? revision : undefined);
    } catch (err: any) {
      if (pendingAnswer?.callLogId === callLogId) pendingAnswer = null;
      if (currentCall?.__callLogId === callLogId && !["hangup", "destroy"].includes(currentCall.state)) {
        commActions.removeIncoming(callLogId);
        commActions.finishClaim(callLogId, undefined, false);
        return;
      }
      if (answerReport?.callLogId === callLogId) answerReport = null;
      if (abandonedAnswer === callLogId) {
        abandonedAnswer = null;
        refuseInvitesUntil = 0;
      }
      if (getCommState().activeCall?.callLogId === callLogId) commActions.setActiveCall(null);
      const taken = [403, 409].includes(err?.response?.status);
      if (taken) commActions.removeIncoming(callLogId);
      commActions.finishClaim(callLogId, undefined, !taken);
      throw err;
    }
  }, []);

  const hangup = useCallback(() => {
    if (currentCall) {
      try {
        currentCall.__localHangup = true;
        currentCall.hangup();
      } catch {
        currentCall = null;
      }
    } else if (pendingAnswer) {
      abandonedAnswer = pendingAnswer.callLogId;
      pendingAnswer = null;
      answerReport = null;
      refuseInvitesUntil = Date.now() + ANSWER_WINDOW_MS;
    }
    commActions.setActiveCall(null);
  }, []);

  const toggleMute = useCallback(() => {
    if (!currentCall) return;
    try {
      const next = !(getCommState().activeCall?.muted ?? false);
      next ? currentCall.muteAudio() : currentCall.unmuteAudio();
      currentCall.isMuted = next;
      commActions.patchActiveCall({ muted: next });
    } catch {
      /* noop */
    }
  }, []);

  /** Hold/resume the live call. Returns false when no call can be held. */
  const toggleHold = useCallback((hold: boolean): boolean => {
    if (!currentCall) return false;
    try {
      hold ? currentCall.hold() : currentCall.unhold();
      commActions.patchActiveCall({ onHold: hold });
      return true;
    } catch {
      return false;
    }
  }, []);

  const sendDigit = useCallback((digit: string): boolean => {
    if (!currentCall) return false;
    try {
      currentCall.dtmf(digit);
      return true;
    } catch {
      return false;
    }
  }, []);

  return { dial, answerInbound, hangup, toggleMute, toggleHold, sendDigit };
}
