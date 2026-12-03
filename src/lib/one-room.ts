"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Socket } from "socket.io-client";
import { apiClient } from "@/lib/api-client";
import { getSocket, onSocketChange } from "@/lib/socket.client";
import { fmtTimeMDT, fmtWeekdayDateMDT } from "@/lib/timezone";
import { useAuth } from "@/providers/AuthProvider";

/**
 * One Room (2026-12-04): one page and one chat per customer for the CRM, Lot
 * Techs and Deal Desk. The server checks access again on every request and
 * only sends what this person may see.
 */

export const ONE_ROOM_FEATURES = [
  { key: "crm", name: "Leads & Appointments" },
  { key: "lot", name: "Lot Techs" },
  { key: "dealDesk", name: "Deal Desk" },
] as const;
export type OneRoomFeature = (typeof ONE_ROOM_FEATURES)[number]["key"];

export interface RoomMe { id: string | null; features: OneRoomFeature[]; open: boolean }
export interface RoomPerson { id: string; name: string }
export interface RoomThread { id: string; name: string; unread: boolean; lastActivityAt: string; nextVisit: string | null; prep: "needed" | "ready" | null }
export interface RoomThreads {
  team: { id: string; name: string; unread: boolean };
  threads: RoomThread[];
  more: boolean;
  /** Customers found by the search who don't have a chat yet. */
  customers: { leadId: string; name: string }[];
}
export interface RoomPrep { id: string; status: "needed" | "ready"; readyAt: string | null; readyBy: string | null }
export interface RoomCar { id: string; name: string; stock: string | null }
export interface RoomVisitCar extends RoomCar { prep: RoomPrep | null; transfer: { id: string; text: string } | null }
export interface RoomVisit { id: string; startTime: string; status: string; location: string | null; salesperson: string | null; canChooseCar: boolean; cars: RoomVisitCar[] }
/** What a message is about. */
export interface RoomSubject { type: "appointment" | "vehicle" | "transfer" | "deal"; id: string; label?: string; at?: string }
export interface RoomDetails {
  id: string;
  name: string;
  team: boolean;
  leadId: string | null;
  canReadCustomerMessages: boolean;
  suggestedCar: RoomCar | null;
  visits: RoomVisit[];
  deals: { id: string; number: string | number; stage: string }[];
  subjects: RoomSubject[];
}
export interface RoomMessage { id: string; author: { id: string; name: string } | null; body: string; mentions: string[]; about: RoomSubject | null; at: string }
export interface CustomerMessage { id: string; channel: string; fromCustomer: boolean; author: string; subject: string | null; body: string; at: string; status: string | null }
export interface RoomPrepItem extends RoomPrep { appointmentAt: string; vehicle: string; stock: string | null; threadId: string; customer: string }

export async function roomRequest<T>(path: string, method: "get" | "post" | "put" = "get", body?: object): Promise<T> {
  const url = `/api/crm/one-room${path}`;
  const response = method === "get" ? await apiClient.get(url) : await apiClient[method](url, body);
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

/** Live updates arrive without content, so each page reads only what its person may see. */
export function useRoomUpdates() {
  const queryClient = useQueryClient();
  React.useEffect(() => {
    let socket: Socket | null = null;
    const refresh = () => void queryClient.invalidateQueries({ queryKey: ["one-room"] });
    const listenTo = (next: Socket | null) => {
      socket?.off("one_room:changed", refresh).off("connect", refresh);
      socket = next?.on("one_room:changed", refresh).on("connect", refresh) ?? null;
    };
    listenTo(getSocket());
    const stop = onSocketChange(listenTo);
    return () => {
      stop();
      listenTo(null);
    };
  }, [queryClient]);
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
