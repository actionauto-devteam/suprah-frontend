'use client';

/**
 * Vehicle Transfers — client API + live board hook.
 * Same base URL, token and socket namespace as the Deal Desk.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { request } from './http';
import { useDealDeskEvents } from './hooks';

export type TransferStatus = 'waiting' | 'in_progress' | 'done' | 'cancelled';

export interface Transfer {
  id: string;
  number: number;
  vehicleRef: string;
  refType: 'vin' | 'stock';
  vehicleLabel: string | null;
  keySource: string;
  locationKey: string;
  locationName: string;
  notes: string | null;
  urgent: boolean;
  priority: number;
  status: TransferStatus;
  requestedBy: { id: string | null; name: string } | null;
  tech: { id: string; name: string } | null;
  dealId: string | null;
  requestedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
}

export interface TransferLocation {
  key: string;
  name: string;
  active?: boolean;
}

export interface TransferSettings {
  locations: (TransferLocation & { active: boolean })[];
  techIds: string[];
  managerIds: string[];
  keySources: string[];
  targetWaitMinutes: number;
  targetTransferMinutes: number;
}

export interface TransferRoles {
  isTech: boolean;
  isManager: boolean;
  isAdmin: boolean;
}

export interface TransferBoard {
  actor: { id: string; name: string };
  roles: TransferRoles;
  settings: TransferSettings;
  locations: TransferLocation[];
  active: Transfer[];
  recent: Transfer[];
  serverTime: string;
}

export interface TransferStats {
  range: string;
  completed: number;
  cancelled: number;
  avgWaitMin: number;
  avgTransferMin: number;
  medianTransferMin: number;
  targetWaitMinutes: number;
  targetTransferMinutes: number;
  techs: { techId: string; name: string; count: number; avgTransferMin: number; medianTransferMin: number; fastestMin: number; slowestMin: number; overTarget: number }[];
  locations: { key: string; started: number; avgWaitMin: number }[];
}

export interface TransferRequest {
  vehicleRef: string;
  refType?: 'vin' | 'stock';
  vehicleLabel?: string;
  keySource: string;
  locationKey: string;
  notes?: string;
  urgent?: boolean;
  dealId?: string;
}

const T = '/transfers';
type One = { transfer: Transfer };

export const transfersApi = {
  board: () => request<TransferBoard>(T),
  request: (body: TransferRequest) => request<One>(T, { body }),
  upNext: (locationKey: string) => request<{ transfer: Transfer | null }>(`${T}/up-next`, { body: { locationKey } }),
  start: (id: string, techId?: string) => request<One>(`${T}/${id}/start`, { body: { techId } }),
  complete: (id: string) => request<One>(`${T}/${id}/complete`, { body: {} }),
  release: (id: string, note?: string) => request<One>(`${T}/${id}/release`, { body: { note } }),
  cancel: (id: string, reason?: string) => request<One>(`${T}/${id}/cancel`, { body: { reason } }),
  move: (id: string, direction: 'up' | 'down' | 'top' | 'bottom') => request<One>(`${T}/${id}/move`, { body: { direction } }),
  update: (id: string, body: Partial<Pick<Transfer, 'urgent' | 'keySource' | 'notes' | 'vehicleLabel' | 'locationKey'>>) => request<One>(`${T}/${id}`, { method: 'PATCH', body }),
  stats: (range: string, location?: string) =>
    request<TransferStats>(`${T}/stats?range=${encodeURIComponent(range)}&tzOffset=${new Date().getTimezoneOffset()}${location ? `&location=${encodeURIComponent(location)}` : ''}`),
  saveSettings: (body: Partial<Omit<TransferSettings, 'locations'>> & { locations?: { key?: string; name: string; active: boolean }[] }) =>
    request<{ settings: TransferSettings }>(`${T}/settings`, { method: 'PUT', body }),
  people: () => request<{ people: { id: string; name: string; email?: string; role?: string; department?: string }[] }>(`${T}/people`),
};

/* ───────────────────────── ordering (mirrors the server) ───────────────────────── */

const ms = (d: string | null | undefined) => (d ? new Date(d).getTime() : 0);

export function compareTransfers(a: Transfer, b: Transfer) {
  const rank = (x: Transfer) => (x.status === 'in_progress' ? 0 : x.status === 'waiting' ? 1 : 2);
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (a.status === 'in_progress') return ms(a.startedAt) - ms(b.startedAt);
  if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
  if (a.priority !== b.priority) return a.priority - b.priority;
  return ms(a.requestedAt) - ms(b.requestedAt);
}

/** Waiting/transfer clock for one row. */
export function clockFor(t: Transfer, now: number) {
  if (t.status === 'waiting') return { kind: 'wait' as const, ms: now - ms(t.requestedAt) };
  if (t.status === 'in_progress') return { kind: 'transfer' as const, ms: now - ms(t.startedAt) };
  if (t.status === 'done') return { kind: 'transfer' as const, ms: ms(t.completedAt) - ms(t.startedAt) };
  return { kind: 'wait' as const, ms: ms(t.cancelledAt) - ms(t.requestedAt) };
}

export function clockTone(elapsedMs: number, targetMin: number): 'ok' | 'warn' | 'late' {
  const m = elapsedMs / 60000;
  return m < targetMin ? 'ok' : m < targetMin * 2 ? 'warn' : 'late';
}

export function mmss(msVal: number) {
  const s = Math.max(0, Math.floor(msVal / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

/* ───────────────────────── live board ───────────────────────── */

export function useTransferBoard() {
  const [board, setBoard] = useState<TransferBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<Record<string, number>>({});
  const loading = useRef(false);

  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      const b = await transfersApi.board();
      setBoard(b);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      loading.current = false;
    }
  }, []);

  useEffect(() => {
    load();
    // safety net if a socket event is missed while the tab sleeps
    const onVis = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [load]);

  /** Apply a change locally (from the socket or our own action). */
  const apply = useCallback((t: Transfer) => {
    setBoard((b) => {
      if (!b) return b;
      const open = t.status === 'waiting' || t.status === 'in_progress';
      const active = b.active.filter((x) => x.id !== t.id);
      const recent = b.recent.filter((x) => x.id !== t.id);
      if (open) active.push(t);
      else recent.unshift(t);
      return { ...b, active: active.sort(compareTransfers), recent: recent.slice(0, 40) };
    });
    setFlash((f) => ({ ...f, [t.id]: Date.now() }));
  }, []);

  useDealDeskEvents({
    'transfer:upsert': ({ transfer }: { transfer: Transfer }) => apply(transfer),
    // who is a lot tech may have changed — reload so roles are right
    'transfer:settings': () => load(),
    connect: () => load(),
  });

  return { board, error, reload: load, apply, flash, setBoard };
}
