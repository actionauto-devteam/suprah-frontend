"use client";

import { useSyncExternalStore } from "react";
import type { Socket } from "socket.io-client";
import { getSocket } from "@/lib/socket.client";
import { CALL_ENDED_EARLY_NOTICE, CALL_MOVED_NOTICE, ENDED_EARLY_REFINE_MS, connectingCallNotice, registerCallBusyCheck } from "@/lib/incomingCallPhone";

export type MessageStatus = "queued" | "sent" | "delivered" | "failed" | "received";

export interface CommMessage {
  _id: string;
  conversationId: string;
  customerId?: string | null;
  leadId?: string | null;
  direction: "inbound" | "outbound";
  body: string;
  from: string;
  to: string;
  status: MessageStatus;
  sentBy?: { userId: string; name?: string; email?: string } | null;
  createdAt: string;
}

export interface CommCall {
  routing?: { selectedLabel?: string; language?: string; stage?: string; type?: string; revision?: number };
  _id: string;
  customerId?: string | null;
  leadId?: string | null;
  direction: "inbound" | "outbound";
  from: string;
  to: string;
  status:
    | "ringing"
    | "ivr"
    | "answering"
    | "in-progress"
    | "completed"
    | "missed"
    | "failed"
    | "canceled";
  answeredBy?: { userId: string; name?: string } | null;
  placedBy?: { userId: string; name?: string } | null;
  startedAt?: string;
  answeredAt?: string;
  endedAt?: string;
  durationSec?: number;
  customerName?: string;
  lineLabel?: string;
  clientCallId?: string;
  abandonedAt?: string | null;
  createdAt: string;
}

export interface ActiveCallState {
  kind: "inbound" | "outbound";
  phase: "connecting" | "ringing" | "active" | "ended";
  phoneNumber: string;
  displayName?: string;
  startedAt?: number; // ms epoch when answered — drives the timer
  muted: boolean;
  onHold?: boolean;
  clientCallId?: string;
  callLogId?: string;
  fromNumber?: string;
  lineLabel?: string;
  claiming?: boolean;
  claimedRevision?: number;
}

interface CommState {
  messagesByConversation: Record<string, CommMessage[]>;
  callsByCustomer: Record<string, CommCall[]>;
  incomingCalls: CommCall[]; // ringing, unclaimed
  activeCall: ActiveCallState | null;
  softphoneReady: boolean;
  callNotice: string | null;
}

let state: CommState = {
  messagesByConversation: {},
  callsByCustomer: {},
  incomingCalls: [],
  activeCall: null,
  softphoneReady: true,
  callNotice: null,
};

const listeners = new Set<() => void>();
registerCallBusyCheck(() => Boolean(state.activeCall) || state.incomingCalls.length > 0);
const DISMISSED_CALLS_KEY = "suprah-dismissed-calls";
const dismissedCalls = new Set<string>(readDismissedCalls());

function readDismissedCalls(): string[] {
  try {
    if (typeof window === "undefined") return [];
    const parsed = JSON.parse(window.sessionStorage.getItem(DISMISSED_CALLS_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string").slice(-50) : [];
  } catch {
    return [];
  }
}

function saveDismissedCalls() {
  try {
    if (typeof window === "undefined") return;
    window.sessionStorage.setItem(DISMISSED_CALLS_KEY, JSON.stringify(Array.from(dismissedCalls).slice(-50)));
  } catch {
    return;
  }
}
const ringingReceivedAt = new Map<string, number>();
const ringingClosedAt = new Map<string, number>();

const ringsWhileClaiming = new Map<string, CommCall>();

const dismissKey = (call: Pick<CommCall, "_id" | "routing">) =>
  typeof call.routing?.revision === "number" ? `${call._id}:${call.routing.revision}` : call._id;

function staleRingForAnswer(active: ActiveCallState | null, call: CommCall): boolean {
  if (!active || active.kind !== "inbound" || active.callLogId !== call._id || active.phase === "active") return false;
  if (call.status !== "ringing") return false;
  if (active.claiming) return true;
  if (typeof active.claimedRevision !== "number") return false;
  return typeof call.routing?.revision !== "number" || call.routing.revision <= active.claimedRevision;
}

const CALL_ENDED_NOTICES: Record<string, string> = {
  missed: "The call couldn't connect to your browser, so it was marked as missed.",
  canceled: "The caller hung up before the call connected.",
  failed: "The call couldn't be connected. Please call the customer back.",
  completed: "The call ended.",
  ringing: "The call couldn't connect to your browser, so it is ringing for your teammates again.",
};

const CALLER_LEFT_NOTICE = "The caller hung up before you were connected.";
const REFINED_STATUSES = new Set(["missed", "canceled", "failed", "ringing"]);

let endedEarly: { callId: string; at: number } | null = null;

const endedEarlyFor = (callId: string) =>
  Boolean(endedEarly && endedEarly.callId === callId && Date.now() - endedEarly.at < ENDED_EARLY_REFINE_MS);

function emitChange() {
  listeners.forEach((l) => l());
}

function setState(partial: Partial<CommState>) {
  state = { ...state, ...partial };
  emitChange();
}

/* ------------------------------- selectors ------------------------------ */

export function getCommState(): CommState {
  return state;
}

export function useCommStore(): CommState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => state
  );
}

/* -------------------------------- actions ------------------------------- */

export const commActions = {
  seedMessages(conversationId: string, messages: CommMessage[]) {
    setState({
      messagesByConversation: {
        ...state.messagesByConversation,
        [conversationId]: messages,
      },
    });
  },

  upsertMessage(message: CommMessage) {
    const list = state.messagesByConversation[message.conversationId] || [];
    const idx = list.findIndex((m) => m._id === message._id);
    const next = idx >= 0 ? [...list.slice(0, idx), message, ...list.slice(idx + 1)] : [...list, message];
    setState({
      messagesByConversation: {
        ...state.messagesByConversation,
        [message.conversationId]: next,
      },
    });
  },

  patchMessageStatus(conversationId: string, messageId: string, status: MessageStatus) {
    const list = state.messagesByConversation[conversationId];
    if (!list) return;
    setState({
      messagesByConversation: {
        ...state.messagesByConversation,
        [conversationId]: list.map((m) => (m._id === messageId ? { ...m, status } : m)),
      },
    });
  },

  seedCalls(customerId: string, calls: CommCall[]) {
    setState({ callsByCustomer: { ...state.callsByCustomer, [customerId]: calls } });
  },

  upsertCall(call: CommCall) {
    const superseded = ringsWhileClaiming.get(call._id);
    if (superseded && superseded !== call && typeof call.routing?.revision === "number" && call.routing.revision >= (superseded.routing?.revision ?? -1)) {
      ringsWhileClaiming.delete(call._id);
    }
    const staleRing = staleRingForAnswer(state.activeCall, call);
    if (staleRing && state.activeCall?.claiming && typeof call.routing?.revision === "number") {
      const held = ringsWhileClaiming.get(call._id);
      if (!held || (held.routing?.revision ?? -1) < call.routing.revision) ringsWhileClaiming.set(call._id, call);
    }
    // incoming ringing list
    let incoming = state.incomingCalls.filter((c) => c._id !== call._id);
    if (call.status === "ringing" && call.direction === "inbound" && !staleRing && !dismissedCalls.has(dismissKey(call))) {
      incoming = [call, ...incoming];
      ringingClosedAt.delete(call._id);
      if (!ringingReceivedAt.has(call._id)) ringingReceivedAt.set(call._id, Date.now());
    } else {
      ringingReceivedAt.delete(call._id);
      ringingClosedAt.set(call._id, Date.now());
    }

    // per-customer history
    let callsByCustomer = state.callsByCustomer;
    const key = call.customerId || call.leadId;
    if (key) {
      const list = callsByCustomer[key] || [];
      const idx = list.findIndex((c) => c._id === call._id);
      const next = idx >= 0 ? [...list.slice(0, idx), call, ...list.slice(idx + 1)] : [call, ...list];
      callsByCustomer = { ...callsByCustomer, [key]: next };
    }

    let activeCall = state.activeCall;
    let callNotice = state.callNotice;
    if (
      activeCall?.kind === "inbound" &&
      activeCall.callLogId === call._id &&
      activeCall.phase !== "active" &&
      CALL_ENDED_NOTICES[call.status] &&
      !staleRing
    ) {
      activeCall = null;
      callNotice = call.status === "missed" && call.abandonedAt ? CALLER_LEFT_NOTICE : CALL_ENDED_NOTICES[call.status];
    } else {
      const moved = connectingCallNotice(activeCall, call);
      if (moved) {
        activeCall = null;
        callNotice = moved;
      }
    }
    if (!activeCall && REFINED_STATUSES.has(call.status) && endedEarlyFor(call._id)) {
      callNotice = call.status === "missed" && call.abandonedAt ? CALLER_LEFT_NOTICE : CALL_ENDED_NOTICES[call.status];
      endedEarly = null;
    }

    setState({ incomingCalls: incoming, callsByCustomer, activeCall, callNotice });
  },

  replaceRinging(calls: CommCall[], requestedAt: number) {
    Array.from(ringingClosedAt.entries()).forEach(([id, at]) => {
      if (Date.now() - at > 120_000) ringingClosedAt.delete(id);
    });
    const fromServer = calls.filter(
      (call) =>
        call.status === "ringing" &&
        call.direction === "inbound" &&
        !dismissedCalls.has(dismissKey(call)) &&
        !staleRingForAnswer(state.activeCall, call) &&
        (ringingClosedAt.get(call._id) || 0) < requestedAt
    );
    const serverIds = new Set(fromServer.map((call) => call._id));
    const arrivedDuringRequest = state.incomingCalls.filter(
      (call) => !serverIds.has(call._id) && (ringingReceivedAt.get(call._id) || 0) >= requestedAt
    );
    const next = [...arrivedDuringRequest, ...fromServer];
    const keep = new Set(next.map((call) => call._id));
    Array.from(ringingReceivedAt.keys()).forEach((id) => {
      if (!keep.has(id)) ringingReceivedAt.delete(id);
    });
    fromServer.forEach((call) => {
      if (!ringingReceivedAt.has(call._id)) ringingReceivedAt.set(call._id, Date.now());
    });
    const active = state.activeCall;
    const rerouted = Boolean(active && active.kind === "inbound" && active.phase !== "active" && fromServer.some((call) => call._id === active.callLogId));
    setState(rerouted ? { incomingCalls: next, activeCall: null, callNotice: CALL_ENDED_NOTICES.ringing } : { incomingCalls: next });
  },

  finishClaim(callId: string, revision?: number, replay = true) {
    const held = ringsWhileClaiming.get(callId);
    ringsWhileClaiming.delete(callId);
    const active = state.activeCall;
    const mine = active?.callLogId === callId;
    if (active && mine) {
      setState({ activeCall: { ...active, claiming: false, ...(typeof revision === "number" ? { claimedRevision: revision } : {}) } });
    }
    if (!held || !replay) return;
    if (mine && active?.phase === "active") return;
    if (typeof revision === "number" && (held.routing?.revision ?? -1) <= revision) return;
    commActions.upsertCall(held);
  },

  dismissIncoming(callId: string, revision?: number) {
    const ringing = state.incomingCalls.find((c) => c._id === callId);
    dismissedCalls.add(typeof revision === "number" ? `${callId}:${revision}` : ringing ? dismissKey(ringing) : callId);
    saveDismissedCalls();
    ringingReceivedAt.delete(callId);
    setState({ incomingCalls: state.incomingCalls.filter((c) => c._id !== callId) });
  },

  removeIncoming(callId: string) {
    ringingReceivedAt.delete(callId);
    ringingClosedAt.set(callId, Date.now());
    if (!state.incomingCalls.some((c) => c._id === callId)) return;
    setState({ incomingCalls: state.incomingCalls.filter((c) => c._id !== callId) });
  },

  callMovedAway(callId: string) {
    const active = state.activeCall;
    if (active && active.kind === "inbound" && active.callLogId === callId && active.phase !== "active" && !active.claiming) {
      setState({ activeCall: null, callNotice: CALL_MOVED_NOTICE });
      return;
    }
    if (active || !endedEarlyFor(callId)) return;
    endedEarly = null;
    setState({ callNotice: CALL_MOVED_NOTICE });
  },

  endedBeforeConnect(callId: string) {
    endedEarly = { callId, at: Date.now() };
    setState({ callNotice: CALL_ENDED_EARLY_NOTICE });
  },

  showCallNotice(callNotice: string) {
    setState({ callNotice });
  },

  clearCallNotice() {
    if (state.callNotice) setState({ callNotice: null });
  },

  setActiveCall(activeCall: ActiveCallState | null) {
    if (activeCall) endedEarly = null;
    setState({ activeCall });
  },

  patchActiveCall(patch: Partial<ActiveCallState>) {
    if (!state.activeCall) return;
    setState({ activeCall: { ...state.activeCall, ...patch } });
  },

  setSoftphoneReady(softphoneReady: boolean) {
    setState({ softphoneReady });
  },
};

/* ----------------------------- socket wiring ----------------------------- */
/** Call once with your existing Socket.io client instance (the one YapLine
 *  uses) after the user is authenticated. */
let wiredSocket: Socket | null = null;
let wiredOrgId = "";
let unwireSocket: (() => void) | null = null;
const reconnectListeners = new Set<() => void>();

export function onCommunicationReconnect(listener: () => void): () => void {
  reconnectListeners.add(listener);
  if (wiredSocket?.connected) listener();
  return () => {
    reconnectListeners.delete(listener);
  };
}

/** Wire the platform's existing Socket.io client (lib/socket.client) into the
 *  store. Backend emits globally with orgId on the payload, so events for
 *  other orgs are filtered out here. Safe to call more than once. */
export function connectCommunicationSocket(socket: any, orgId: string) {
  const target = getSocket() || socket;
  if (!target) return;
  wiredOrgId = String(orgId);
  if (wiredSocket === target) return;
  unwireSocket?.();
  wiredSocket = target;
  const mine = (data: any) => !data?.orgId || String(data.orgId) === wiredOrgId;

  const handlers = {
    "comm:message:new": (data: any) => {
      if (mine(data) && data?.message) commActions.upsertMessage(data.message);
    },
    "comm:message:status": (data: any) => {
      if (mine(data) && data?.messageId)
        commActions.patchMessageStatus(data.conversationId, data.messageId, data.status);
    },
    "comm:call:incoming": (data: any) => {
      if (mine(data) && data?.call) commActions.upsertCall(data.call);
    },
    "comm:call:update": (data: any) => {
      if (mine(data) && data?.call) commActions.upsertCall(data.call);
    },
    "comm:call:removed": (data: { orgId?: string; callId?: string }) => {
      if (!mine(data) || !data.callId) return;
      commActions.removeIncoming(data.callId);
      commActions.callMovedAway(data.callId);
    },
    connect: () => {
      reconnectListeners.forEach((listener) => listener());
    },
  };

  Object.entries(handlers).forEach(([event, handler]) => target.on(event, handler));
  unwireSocket = () => {
    Object.entries(handlers).forEach(([event, handler]) => target.off(event, handler));
  };
  if (target.connected) reconnectListeners.forEach((listener) => listener());
}
