"use client";

import * as React from "react";
import { keepPreviousData, useMutationState, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { toFormData } from "axios";
import type { Socket } from "socket.io-client";
import { apiClient } from "@/lib/api-client";
import type { SavedInvoiceLine } from "@/lib/invoice-lines";
import { getSocket, onSocketChange } from "@/lib/socket.client";
import { fmtTimeMDT, fmtWeekdayDateMDT } from "@/lib/timezone";
import { useAuth } from "@/providers/AuthProvider";

/**
 * One Room (2026-12-04): one page and one chat per customer for the CRM, Lot
 * Techs and Deal Desk, with the customer's SuprahPay payments for people with
 * Finance access (2026-12-08). The server checks access again on every request and
 * only sends what this person may see.
 */

export const ONE_ROOM_FEATURES = [
  { key: "crm", name: "Leads & Appointments" },
  { key: "lot", name: "Lot Techs" },
  { key: "dealDesk", name: "Deal Desk" },
] as const;
export type OneRoomFeature = (typeof ONE_ROOM_FEATURES)[number]["key"];

export interface RoomMe {
  id: string | null;
  features: OneRoomFeature[];
  open: boolean;
  /** SuprahPay's Finance access: sees the customers' payments (2026-12-08). */
  finance?: boolean;
}
export interface RoomPerson { id: string; name: string }
export interface RoomThread { id: string; name: string; unread: boolean; closed: boolean; nextVisit: string | null; prep: "needed" | "ready" | null }
export interface RoomThreads {
  team: { id: string; name: string; unread: boolean };
  threads: RoomThread[];
  page: number;
  pages: number;
  total: number;
  perPage: number;
  /** Customers found by the search who don't have a chat yet. */
  customers: { leadId: string; name: string }[];
}
export interface RoomPrep { id: string; status: "needed" | "ready"; readyAt: string | null; readyBy: string | null }
export interface RoomCar { id: string; name: string; stock: string | null }
/** A vehicle chosen a moment ago has no `transfer` until it's loaded. */
export interface RoomVisitCar extends RoomCar { prep: RoomPrep | null; transfer?: { id: string; text: string } | null }
export interface RoomVisit { id: string; startTime: string; status: string; location: string | null; salesperson: string | null; canChooseCar: boolean; cars: RoomVisitCar[] }
/** What a message is about. */
export interface RoomSubject { type: "appointment" | "vehicle" | "transfer" | "deal" | "payment"; id: string; label?: string; at?: string }
/** One of the customer's SuprahPay payments. */
export interface RoomPayment {
  id: string;
  number: string | null;
  /** e.g. "$500.00 · Deposit to hold a car · INV-202612-0001" */
  label: string;
  purpose: string | null;
  amount: number;
  status: string;
  refundedAmount: number;
  disputeStatus: "open" | "won" | "lost" | null;
  createdAt: string;
  paidAt: string | null;
}
export interface RoomPaymentDetails extends RoomPayment {
  description: string;
  lines: SavedInvoiceLine[];
  subtotal: number | null;
  taxRate: number;
  taxAmount: number;
  refundedAt: string | null;
  dueDate: string | null;
  dispute: { status: "open" | "won" | "lost"; amount: number; at: string | null; closedAt: string | null } | null;
}
export interface RoomDetails {
  id: string;
  name: string;
  team: boolean;
  leadId: string | null;
  /** The lead's status when it's closed in the CRM. The chat is then locked. */
  closed: string | null;
  canReadCustomerMessages: boolean;
  suggestedCar: RoomCar | null;
  visits: RoomVisit[];
  deals: { id: string; number: string | number; stage: string }[];
  /** Only for people with Finance access. */
  payments?: RoomPayment[];
  subjects: RoomSubject[];
}
export interface RoomFile { url: string; available?: boolean; originalName: string; mimeType: string; size: number }
export interface RoomMessage { id: string; author: { id: string; name: string } | null; body: string; attachments: RoomFile[]; mentions: string[]; about: RoomSubject | null; at: string }
export interface RoomPage<T> { messages: T[]; before: string | null; incomplete?: boolean }
/** A file that's still on this computer or phone. */
export interface NewFile extends RoomFile { file: File }
/** A message that's still being sent. */
export interface NewMessage extends RoomMessage { attachments: NewFile[]; mentionIds: string[] }
/** What's written and attached in a chat's message box, kept while other chats are open. */
export interface Draft { body: string; files: NewFile[] }
export interface CustomerMessage { id: string; channel: string; fromCustomer: boolean; author: string; subject: string | null; body: string; at: string; status: string | null }
export interface RoomPrepItem extends RoomPrep { appointmentAt: string; vehicle: string; stock: string | null; threadId: string; customer: string }

/** What needs this person. `count` is how many chats have something new. */
export interface RoomAttention {
  mentions: { messageId: string; threadId: string; name: string; by: string | null; text: string; at: string; isNew: boolean }[];
  customers: { threadId: string; name: string; at: string; isNew: boolean }[];
  count: number;
}

export async function roomRequest<T>(path: string, method: "get" | "post" | "put" = "get", body?: object): Promise<T> {
  const url = `/api/crm/one-room${path}`;
  // Large videos need longer than the usual 30 seconds.
  const options = body instanceof FormData ? { timeout: 10 * 60_000 } : undefined;
  const response = method === "get" ? await apiClient.get(url) : await apiClient[method](url, body, options);
  return response.data.data;
}

/** One account's One Room data never shows for another account on the same computer. */
export function useRoomKey(...parts: unknown[]) {
  const { userId, orgId } = useAuth();
  return ["one-room", userId, orgId, ...parts];
}

/** What this person can use in One Room. An empty list means they can't enter. */
export function useOneRoomAccess(enabled = true) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: useRoomKey("me"),
    queryFn: () => roomRequest<RoomMe>("/me"),
    enabled: enabled && Boolean(userId),
    // Access can be given or removed at any time.
    staleTime: 0,
    retry: 1,
  });
}

/** Also loads again when someone comes back to the page: a lead may have been closed in the CRM. */
export const LIVE = { staleTime: 0, refetchOnWindowFocus: true, refetchInterval: 60_000 } as const;

export function useRoomThreads(filters: Record<string, string> = {}) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();
  return useQuery({ queryKey: useRoomKey("threads", query), queryFn: () => roomRequest<RoomThreads>(`/threads?${query}`), placeholderData: keepPreviousData, ...LIVE });
}

/** One payment, to look at. */
export function useRoomPayment(roomId: string, paymentId: string | null) {
  return useQuery({
    queryKey: useRoomKey("payment", roomId, paymentId),
    queryFn: () => roomRequest<RoomPaymentDetails>(`/threads/${encodeURIComponent(roomId)}/payments/${encodeURIComponent(paymentId || "")}`),
    enabled: Boolean(paymentId),
    ...LIVE,
    retry: 1,
  });
}

export function useRoomPrep() {
  return useQuery({ queryKey: useRoomKey("prep"), queryFn: () => roomRequest<RoomPrepItem[]>("/prep"), ...LIVE });
}

export function useRoomAttention() {
  return useQuery({ queryKey: useRoomKey("attention"), queryFn: () => roomRequest<RoomAttention>("/attention"), ...LIVE });
}

/** Live updates arrive without content, so each page reads only what its person may see. */
export function useRoomUpdates() {
  const queryClient = useQueryClient();
  React.useEffect(() => {
    let socket: Socket | null = null;
    let waiting: ReturnType<typeof setTimeout> | undefined;
    // Updates that arrive together reload the lists once.
    const refresh = () => {
      waiting ??= setTimeout(() => {
        waiting = undefined;
        void queryClient.invalidateQueries({ queryKey: ["one-room"] });
      }, 300);
    };
    const listenTo = (next: Socket | null) => {
      socket?.off("one_room:changed", refresh).off("connect", refresh);
      socket = next?.on("one_room:changed", refresh).on("connect", refresh) ?? null;
    };
    listenTo(getSocket());
    const stop = onSocketChange(listenTo);
    return () => {
      stop();
      listenTo(null);
      clearTimeout(waiting);
    };
  }, [queryClient]);
}

/* ───────────────────────── sending ───────────────────────── */

/** The server checks these too, and refuses more than 50 MB in one go. */
export const FILE_TYPES = [".jpg", ".jpeg", ".png", ".gif", ".webp", ".mp4", ".mov", ".webm", ".pdf", ".txt", ".csv", ".docx", ".xlsx", ".pptx", ".zip"];
export const FILE_LIMIT = "Up to 5 files, 25 MB each";
const MB = 1024 * 1024;

/** The files that can be added, and why the others can't. */
export function chooseFiles<T extends { name: string; size: number }>(added: { size: number }[], chosen: T[]): { files: T[]; problem: string | null } {
  const files: T[] = [];
  let problem: string | null = null;
  for (const file of chosen) {
    const total = [...added, ...files, file].reduce((sum, entry) => sum + entry.size, 0);
    if (!FILE_TYPES.some((type) => file.name.toLowerCase().endsWith(type))) problem = `${file.name} can't be sent here. You can send pictures, videos, PDF, Word, Excel, PowerPoint, text and ZIP files.`;
    else if (file.size > 25 * MB) problem = `${file.name} is larger than 25 MB. Choose a smaller file.`;
    else if (added.length + files.length >= 5) problem = "You can send up to 5 files at once. Send the rest in another message.";
    else if (total > 45 * MB) problem = "These files are too large to send together. Send some of them in another message.";
    else files.push(file);
  }
  return { files, problem };
}

/** Messages show in the chat straight away and are sent in the background. */
export function useSending(roomId: string) {
  const queryClient = useQueryClient();
  const sending = queryClient.getMutationCache();
  const messagesKey = useRoomKey("messages", roomId);
  const chatKey = useRoomKey("thread");
  const mutationKey = useRoomKey("sending", roomId);

  /** Still being sent, or not sent because of an error. */
  const unsent = useMutationState({
    filters: { mutationKey, predicate: ({ state }) => state.status !== "success" },
    select: ({ state }) => ({ message: state.variables as NewMessage, error: state.error }),
  });

  const remove = (id: string) =>
    sending
      .findAll({ mutationKey, predicate: ({ state }) => (state.variables as NewMessage).id === id })
      .forEach((entry) => sending.remove(entry));

  const send = (message: NewMessage) => {
    remove(message.id);
    sending
      .build<RoomMessage, Error, NewMessage, unknown>(queryClient, {
        mutationKey,
        // In order, but a long video doesn't hold up the texts after it.
        scope: { id: `${roomId}-${message.attachments.length ? "files" : "text"}` },
        retry: false,
        gcTime: Infinity,
        mutationFn: ({ id, body, mentionIds, about, attachments }) => {
          const details = { sendId: id, body, mentions: mentionIds, about: about && { type: about.type, id: about.id } };
          if (!attachments.length) return roomRequest<RoomMessage>(`/threads/${roomId}/messages`, "post", details);
          const form = toFormData(details, new FormData()) as FormData;
          attachments.forEach(({ file }) => form.append("files", file));
          return roomRequest<RoomMessage>(`/threads/${roomId}/messages`, "post", form);
        },
        onSuccess: async (sent) => {
          // The pictures already on screen stay, so they don't load again.
          const shown = { ...sent, attachments: sent.attachments.map((file, index) => ({ ...file, url: message.attachments[index]?.url || file.url })) };
          await queryClient.cancelQueries({ queryKey: messagesKey });
          queryClient.setQueryData<InfiniteData<RoomPage<RoomMessage>>>(messagesKey, (data) => {
            if (!data) return data;
            const [newest, ...earlier] = data.pages;
            return { ...data, pages: [{ ...newest, messages: [...newest.messages.filter((entry) => entry.id !== sent.id), shown] }, ...earlier] };
          });
          void queryClient.invalidateQueries({ queryKey: messagesKey });
        },
        // The chat may have just been locked.
        onError: () => void queryClient.invalidateQueries({ queryKey: chatKey }),
      })
      .execute(message)
      .catch(() => undefined); // It stays in the chat as not sent.
  };

  return { unsent, send, remove };
}

/** What the side panel shows this person, e.g. ["Visits", "Deals", "Payments"]. */
export function detailParts(me: Pick<RoomMe, "features" | "finance">): string[] {
  const deals = me.features.includes("crm") || me.features.includes("dealDesk");
  return ["Visits", ...(deals ? ["Deals"] : []), ...(me.finance ? ["Payments"] : [])];
}

const PAYMENT_STATES: Record<string, { label: string; tone: "paid" | "waiting" | "problem" | "closed" }> = {
  pending: { label: "Awaiting payment", tone: "waiting" },
  processing: { label: "Processing", tone: "waiting" },
  succeeded: { label: "Paid", tone: "paid" },
  failed: { label: "Failed", tone: "problem" },
  cancelled: { label: "Cancelled", tone: "closed" },
  refunded: { label: "Refunded", tone: "closed" },
};

/** A payment's state in plain words. Like SuprahPay, a disputed or partly refunded payment is still paid, so it says how it differs. */
export function paymentState(payment: Pick<RoomPayment, "status" | "refundedAmount" | "disputeStatus">) {
  if (payment.disputeStatus === "open") return { label: "Disputed", tone: "waiting" as const };
  if (payment.disputeStatus === "lost") return { label: "Dispute lost", tone: "problem" as const };
  if (payment.status === "succeeded" && payment.refundedAmount > 0) return { label: "Partly refunded", tone: "closed" as const };
  return PAYMENT_STATES[payment.status] || { label: payment.status.charAt(0).toUpperCase() + payment.status.slice(1), tone: "closed" as const };
}

export const visitTime = (at: string) => `${fmtWeekdayDateMDT(at)}, ${fmtTimeMDT(at)}`;
export const subjectText = (subject: RoomSubject) => (subject.type === "appointment" && subject.at ? `Visit on ${visitTime(subject.at)}` : subject.label || "");

/** Splits a message where someone is mentioned, e.g. "Thanks @Ann Lee!". */
export function splitMentions(text: string, names: string[]): { text: string; name?: string }[] {
  const escaped = [...names].sort((a, b) => b.length - a.length).map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!escaped.length) return [{ text }];
  return text
    .split(new RegExp(`(@(?:${escaped.join("|")})(?![\\p{L}\\p{N}]))`, "u"))
    .filter(Boolean)
    .map((part) => (part.startsWith("@") && names.includes(part.slice(1)) ? { text: part, name: part.slice(1) } : { text: part }));
}
