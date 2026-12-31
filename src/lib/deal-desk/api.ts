import { request, getDealDeskToken, apiBase, DEAL_DESK_PREFIX, DealDeskError } from './http';
import type {
  Bootstrap,
  DealDetail,
  DealEvent,
  DealMessage,
  DealPermissions,
  DealScope,
  DealSummary,
  DealDeskSettings,
  DeclineReason,
  FmPresence,
  FmNote,
  Lender,
  LenderRule,
  LenderRuleHistoryEntry,
  Person,
  QueueMetrics,
  QuoteResult,
  RateGuide,
  StockCheckResult,
  DcHandoff,
  DcHandoffListItem,
  DcHandoffStatus,
  DealersCloudRef,
  AutoAdvance,
  AutoAdvanceHold,
  DealStage,
  LikelyDuplicateGroup,
} from './types';

export interface DealPayload {
  worksheet?: Record<string, unknown>;
  customer?: Record<string, unknown>;
  coBuyer?: Record<string, unknown>;
  vehicle?: Record<string, unknown>;
  tradeIn?: Record<string, unknown>;
  /** Sent only while bootstrap `features.multiTrade` is on. Replaces the list. */
  trades?: Record<string, unknown>[];
  fourSquare?: Record<string, unknown>;
  creditApp?: Record<string, unknown>;
  /** Working / Deposit: amount, method, note; received:true records who/when */
  deposit?: { amount?: number | ''; method?: string; note?: string; received?: boolean };
  salespersonId?: string;
}

export interface DealBundle {
  deal: DealDetail;
  messages: DealMessage[];
  events: DealEvent[];
  permissions: DealPermissions;
}

const qs = (o: Record<string, unknown>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const dealDeskApi = {
  bootstrap: () => request<Bootstrap>('/me'),

  listDeals: (params: { scope?: DealScope; stage?: string; source?: string; stock?: string; member?: string; q?: string; limit?: number; page?: number; vehicleSold?: boolean | string; movedOffMe?: boolean | string }, signal?: AbortSignal) =>
    request<{ deals: DealSummary[]; total: number; page: number; limit: number }>(`/deals${qs(params)}`, { signal }),
  /** Other deals on this stock number. `excludeDealId` while editing so a deal doesn't match itself. */
  stockCheck: (params: { stockNumber: string; excludeDealId?: string }, signal?: AbortSignal) =>
    request<StockCheckResult>(`/deals/stock-check${qs(params)}`, { signal }),
  getDeal: (id: string) => request<DealBundle>(`/deals/${id}`),
  /** Resolves a deal number for /crm/deal-desk/n/:dealNumber. */
  dealByNumber: (dealNumber: string | number) => request<{ id: string }>(`/deals/by-number/${encodeURIComponent(String(dealNumber))}`),
  /** Ask someone to type this deal into DealersCloud. 404 means the flag is off. */
  requestDcHandoff: (id: string) => request<{ dcHandoff: DcHandoff; entrySheet?: string }>(`/deals/${id}/dc-handoff`, { body: {} }),
  listDcHandoffs: (status: DcHandoffStatus, signal?: AbortSignal) =>
    request<{ handoffs: DcHandoffListItem[] }>(`/dc-handoffs${qs({ status })}`, { signal }),
  updateDcHandoff: (id: string, body: { status: 'entered'; dcDealId: string; dcUrl: string; note?: string } | { status: 'failed'; note: string }) =>
    request<{ dcHandoff: DcHandoff; entrySheet?: string; dealersCloud?: DealersCloudRef }>(`/deals/${id}/dc-handoff`, { method: 'PATCH', body }),
  /** Same shape as `autoAdvance` plus minReadiness, hold, and autoAdvanceHold. A 404 means the desk should hide it. */
  getAutoAdvance: (id: string) => request<AutoAdvance & { minReadiness?: number; autoAdvance?: AutoAdvance; autoAdvanceHold?: AutoAdvanceHold | null; hold?: AutoAdvanceHold | null; deal?: DealDetail }>(`/deals/${id}/auto-advance`),
  pauseAutoAdvance: (id: string) => request<AutoAdvance & { minReadiness?: number; autoAdvance?: AutoAdvance; autoAdvanceHold?: AutoAdvanceHold | null; hold?: AutoAdvanceHold | null; deal?: DealDetail }>(`/deals/${id}/auto-advance/pause`, { body: {} }),
  resumeAutoAdvance: (id: string) => request<AutoAdvance & { minReadiness?: number; autoAdvance?: AutoAdvance; autoAdvanceHold?: AutoAdvanceHold | null; hold?: AutoAdvanceHold | null; deal?: DealDetail }>(`/deals/${id}/auto-advance/resume`, { body: {} }),
  createDeal: (body: DealPayload & { override?: boolean }) => request<{ deal: DealDetail }>('/deals', { body }),
  startFromLead: (leadId: string, body?: { salespersonId?: string }) =>
    request<{ deal: DealDetail; reused: boolean; permissions: DealPermissions }>(`/deals/from-lead/${encodeURIComponent(leadId)}`, {
      body: body?.salespersonId ? { salespersonId: body.salespersonId } : {},
    }),
  updateDeal: (id: string, body: DealPayload & { override?: boolean }) => request<{ deal: DealDetail }>(`/deals/${id}`, { method: 'PATCH', body }),

  /** Drafts only. Removes the deal, its documents and its thread. */
  deleteDraft: (id: string) => request<{ dealId: string; dealNumber: number }>(`/deals/${id}`, { method: 'DELETE' }),
  submit: (id: string, body?: { override: true; overrideReason: string }) =>
    request<{ deal: DealDetail }>(`/deals/${id}/submit`, { body: body ?? {} }),
  pickup: (id: string) => request<{ deal: DealDetail }>(`/deals/${id}/pickup`, { body: {} }),
  returnToQueue: (id: string) => request<{ deal: DealDetail }>(`/deals/${id}/return`, { body: {} }),
  analyze: (id: string) => request<{ deal: DealDetail }>(`/deals/${id}/analyze`, { body: {} }),
  requestInfo: (id: string, note: string) => request<{ deal: DealDetail }>(`/deals/${id}/request-info`, { body: { note } }),
  approve: (id: string, override = false, note?: string) => request<{ deal: DealDetail }>(`/deals/${id}/approve`, { body: { override, note } }),
  claim: (id: string) => request<{ deal: DealDetail; permissions: DealPermissions }>(`/deals/${id}/claim`, { body: {} }),
  /** Salesperson takes an unassigned deal. Separate from Finance Manager `claim`. */
  takeSalesperson: (id: string) => request<{ deal: DealDetail; permissions: DealPermissions }>(`/deals/${id}/take-salesperson`, { body: {} }),
  acceptOffer: (id: string) => request<{ deal: DealDetail }>(`/deals/${id}/offer/accept`, { body: {} }),
  declineOffer: (id: string) => request<{ deal: DealDetail }>(`/deals/${id}/offer/decline`, { body: {} }),
  release: (id: string, reason?: string) => request<{ deal: DealDetail }>(`/deals/${id}/release`, { body: { reason } }),
  releaseHeldCar: (id: string) => request<{ deal: DealDetail; permissions: DealPermissions }>(`/deals/${id}/release-held-car`, { body: {} }),
  changeStage: (id: string, to: DealStage | string, reason?: string, dcDealNumber?: number, confirm?: { fmConfirmed: boolean }) =>
    request<{ deal: DealDetail; warning?: string; warnings?: { code: string; message: string }[] }>(`/deals/${id}/stage`, { body: { to, reason, ...(dcDealNumber != null ? { dcDealNumber } : {}), ...(confirm || {}) } }),
  /** Move to an earlier stage. Sets a manual-move-back lock so auto-advance will not re-advance. */
  moveStageBack: (id: string, body: { reason: string; to?: DealStage | string }) =>
    request<{ deal: DealDetail; permissions: DealPermissions }>(`/deals/${id}/stage/back`, { body }),
  decline: (id: string, reason: DeclineReason, note?: string) => request<{ deal: DealDetail }>(`/deals/${id}/decline`, { body: { reason, note } }),
  markSold: (id: string) => request<{ deal: DealDetail }>(`/deals/${id}/sold`, { body: {} }),
  /** Working / Deposit → In F&I. */
  startFi: (id: string, override = false) => request<{ deal: DealDetail; permissions: DealPermissions }>(`/deals/${id}/start-fi`, { body: override ? { override: true } : {} }),
  reassignOptions: (id: string, params?: { page?: number; limit?: number }, signal?: AbortSignal) =>
    request<Record<string, unknown>>(`/deals/${id}/reassign-options${qs(params || {})}`, { signal }),
  reassignVehicle: (id: string, body: { stockNumber?: string; vehicleId?: string }) =>
    request<{ deal: DealDetail }>(`/deals/${id}/reassign-vehicle`, { body }),
  turnCars: (id: string, params?: Record<string, unknown>, signal?: AbortSignal) =>
    request<Record<string, unknown>>(`/deals/${id}/turn-cars${qs(params || {})}`, { signal }),
  selectTurnCar: (id: string, body: { vehicleId: string; source?: 'staff' | 'customer_pick' }) =>
    request<{ deal: DealDetail }>(`/deals/${id}/turn-cars/select`, { body }),
  recalculateTurnCars: (id: string, body: Record<string, unknown>, preview = false) =>
    request<Record<string, unknown>>(`/deals/${id}/turn-cars/recalculate${preview ? '?preview=true' : ''}`, { body }),
  createTurnCarsLink: (id: string, body?: { showRates?: boolean; showCreditDetails?: boolean }) =>
    request<Record<string, unknown>>(`/deals/${id}/turn-cars-link`, { body: body || {} }),
  revokeTurnCarsLink: (id: string) => request<Record<string, unknown>>(`/deals/${id}/turn-cars-link`, { method: 'DELETE' }),
  recordTurnCarsShare: (id: string, method: 'text' | 'copy' | 'in_person') =>
    request<Record<string, unknown>>(`/deals/${id}/turn-cars-link/shared`, { body: { method } }),
  textTurnCars: (id: string, body?: { template?: 'default' | 'updated' }) =>
    request<Record<string, unknown>>(`/deals/${id}/turn-cars-text`, { body: body || {} }),
  /** Archive the deal as Dead — a reason is required. */
  markDead: (id: string, reason: string) => request<{ deal: DealDetail; permissions: DealPermissions }>(`/deals/${id}/dead`, { body: { reason } }),
  /** Bring a Dead deal back to the stage it was in. */
  restoreDead: (id: string, note?: string) => request<{ deal: DealDetail; permissions: DealPermissions }>(`/deals/${id}/restore`, { body: { note } }),
  closeAsDuplicate: (id: string, body: { keepDealNumber: number; reason?: string; mergeThread?: boolean }) =>
    request<{ deal: DealDetail; permissions: DealPermissions; keepDealNumber: number }>(`/deals/${id}/duplicate`, { body }),
  reopenDuplicate: (id: string, note?: string) =>
    request<{ deal: DealDetail; permissions: DealPermissions }>(`/deals/${id}/duplicate/reopen`, { body: { note } }),
  lookupDeals: (params: { q: string; excludeDealId?: string }, signal?: AbortSignal) =>
    request<{ deals: { id: string; dealNumber: number; stage: string; customerName: string }[] }>(`/deals/lookup${qs(params)}`, { signal }),
  likelyDuplicates: (signal?: AbortSignal) =>
    request<{ groups: LikelyDuplicateGroup[]; scanned: number }>('/duplicates/likely', { signal }),
  bulkCloseDuplicates: (body: { pairs: { dup: number; keep: number; reason?: string }[]; dryRun?: boolean }) =>
    request<{ dryRun: boolean; results: { dup: number; keep: number; ok: boolean; skipReason?: string; closed?: boolean }[] }>('/duplicates/close-bulk', { body }),
  /** Admin: a deal marked funded by mistake goes back to Signed. */
  undoFunded: (id: string, reason: string) => request<{ deal: DealDetail; permissions: DealPermissions }>(`/deals/${id}/undo-funded`, { body: { reason } }),
  revealSsn: (id: string) => request<{ ssn: string }>(`/deals/${id}/reveal-ssn`, { body: {} }),
  assign: (id: string, role: 'fm' | 'reviewer' | 'salesperson', userId: string, note?: string) =>
    request<{ deal: DealDetail; permissions: DealPermissions }>(`/deals/${id}/assign`, { body: { role, userId, note } }),
  clearFm: (id: string, note?: string) =>
    request<{ deal: DealDetail; permissions: DealPermissions }>(`/deals/${id}/clear-fm`, { body: { note } }),
  selectLender: (id: string, pick: { lenderId?: string; name?: string; note?: string; clear?: boolean; useAnyway?: boolean }) => request<{ deal: DealDetail }>(`/deals/${id}/select-lender`, { body: pick }),
  /** What the desk predicted, and every DealersCloud result recorded for this deal. `{enabled:false}` when the flag is off. */
  getOutcome: (id: string) => request<Record<string, unknown>>(`/deals/${id}/outcome`),
  /** Appends a version. `source` is always `fm` from this desk. */
  saveOutcome: (id: string, body: Record<string, unknown>) => request<Record<string, unknown>>(`/deals/${id}/outcome`, { body }),
  approvalAccuracy: (params: { from?: string; to?: string; lenderId?: string }) => request<Record<string, unknown>>(`/approval-accuracy${qs(params)}`),
  approvalAccuracySummary: (range = 'week') => request<Record<string, unknown>>(`/approval-accuracy/summary${qs({ range })}`),
  lenderTrackRecord: () => request<Record<string, unknown>>('/lenders/track-record'),
  backStep: (id: string, reason: string) => request<{ deal: DealDetail; permissions: DealPermissions }>(`/deals/${id}/back`, { body: { reason } }),
  /** Fetches the PDF with the Bearer token and saves/opens it. */
  downloadSummary: (id: string, dealNumber: number, open = false) => downloadSummaryPdf(id, dealNumber, open),
  quote: (body: Record<string, unknown>, signal?: AbortSignal) => request<QuoteResult>('/quote', { body, signal }),
  rateGuide: () => request<RateGuide>('/rate-guide'),

  uploadDocument: (id: string, file: File, kind: string, onProgress?: (pct: number) => void) =>
    uploadWithProgress<{ deal: DealDetail }>(`/deals/${id}/documents`, file, kind, onProgress),
  deleteDocument: (id: string, docId: string) => request<{ deal: DealDetail }>(`/deals/${id}/documents/${docId}`, { method: 'DELETE' }),

  listMessages: (id: string, before?: string) => request<{ messages: DealMessage[] }>(`/deals/${id}/messages${qs({ before })}`),
  /** `mentions` are user ids. `body` still contains the visible "@Name" text. */
  postMessage: (id: string, body: string, mentions: string[] = []) =>
    request<{ message: DealMessage }>(`/deals/${id}/messages`, { body: { body, mentions } }),

  metrics: (range: string) => request<QueueMetrics>(`/metrics${qs({ range, tzOffset: -new Date().getTimezoneOffset() })}`),
  fmClockScoreboard: () => request<{ day: string; hardDealDefinition: string; rows: Array<{ fmId: string; name: string; dealsWorked: number; hardDeals: number; reassignedAway: number; averageFirstResponseMs: number | null; medianFirstResponseMs: number | null }> }>('/fm-clock/scoreboard'),
  presence: () => request<{ presence: FmPresence[] }>('/fm'),
  setAvailability: (available: boolean) => request<{ available: boolean; activeDealCount: number }>('/fm/availability', { body: { available } }),

  getSettings: () => request<DealDeskSettings>('/settings'),
  saveSettings: (body: Partial<DealDeskSettings>) => request<DealDeskSettings>('/settings', { method: 'PUT', body }),
  people: () => request<{ people: Person[] }>('/people'),

  lenders: () => request<{ lenders: Lender[] }>('/lenders'),
  createLender: (body: Partial<Lender>) => request<{ lender: Lender }>('/lenders', { body }),
  updateLender: (id: string, body: Partial<Lender>) => request<{ lender: Lender }>(`/lenders/${id}`, { method: 'PUT', body }),
  deleteLender: (id: string) => request<null>(`/lenders/${id}`, { method: 'DELETE' }),
  importPartnerLenders: () => request<{ added: number; updated: number; total: number; lenders: Lender[] }>('/lenders/import-partners', { body: {} }),

  listLenderRules: (params?: { needsReview?: boolean }) =>
    request<{ rules: LenderRule[]; canApprove?: boolean }>(`/lender-rules${qs(params?.needsReview ? { needsReview: 'true' } : {})}`),
  /** Clears the needs-review flag after someone has looked at the rule. */
  clearLenderRuleReview: (ruleId: string) => request<{ rule?: LenderRule }>(`/lender-rules/${ruleId}/review-clear`, { body: {} }),
  getLenderRule: (ruleId: string) => request<{ rule: LenderRule }>(`/lender-rules/${ruleId}`),
  proposeLenderRule: (body: Record<string, unknown>) => request<{ rule: LenderRule }>('/lender-rules/proposals', { body }),
  updateLenderRule: (ruleId: string, body: Record<string, unknown>) => request<{ rule: LenderRule }>(`/lender-rules/${ruleId}`, { method: 'PATCH', body }),
  approveLenderRule: (ruleId: string, reason?: string) => request<{ rule: LenderRule }>(`/lender-rules/${ruleId}/approve`, { body: reason ? { reason } : {} }),
  rejectLenderRule: (ruleId: string, reason: string) => request<{ rule: LenderRule }>(`/lender-rules/${ruleId}/reject`, { body: { reason } }),
  expireLenderRule: (ruleId: string, reason: string) => request<{ rule: LenderRule }>(`/lender-rules/${ruleId}/expire`, { body: { reason } }),
  verifyLenderRule: (ruleId: string, reason?: string) => request<{ rule: LenderRule }>(`/lender-rules/${ruleId}/verify`, { body: reason ? { reason } : {} }),
  lenderRuleHistory: (ruleId: string) => request<{ history: LenderRuleHistoryEntry[] }>(`/lender-rules/${ruleId}/history`),
  deleteLenderRule: (ruleId: string) => request<{ rule?: LenderRule } | null>(`/lender-rules/${ruleId}`, { method: 'DELETE' }),

  listLenderNotes: (lenderId?: string) => request<{ notes: FmNote[] }>(`/lender-notes${qs({ lenderId })}`),
  createLenderNote: (body: { lenderId: string; text: string; tags?: string[] }) => request<{ note: FmNote }>('/lender-notes', { body }),
  updateLenderNote: (noteId: string, body: { text?: string; tags?: string[] }) => request<{ note: FmNote }>(`/lender-notes/${noteId}`, { method: 'PATCH', body }),
  deleteLenderNote: (noteId: string) => request<null>(`/lender-notes/${noteId}`, { method: 'DELETE' }),
};

/**
 * Documents are private: the API needs the Bearer token, which a plain
 * <a href> / new tab can't send (that was the "can't view the license" bug).
 * So we fetch the file here and hand back a Blob the page can show.
 */
export async function fetchDocumentBlob(dealId: string, docId: string): Promise<Blob> {
  const token = await getDealDeskToken();
  const res = await fetch(`${apiBase()}${DEAL_DESK_PREFIX}/deals/${dealId}/documents/${docId}`, {
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: 'no-store',
  });
  if (!res.ok) {
    let msg = `Couldn’t open the document (${res.status})`;
    try {
      msg = (await res.json())?.message || msg;
    } catch {
      /* not json */
    }
    throw new DealDeskError(msg, res.status);
  }
  return res.blob();
}

async function downloadSummaryPdf(id: string, dealNumber: number, open: boolean) {
  const token = await getDealDeskToken();
  const res = await fetch(`${apiBase()}${DEAL_DESK_PREFIX}/deals/${id}/summary.pdf${open ? '?inline=1' : ''}`, {
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: 'no-store',
  });
  if (!res.ok) {
    let msg = `Couldn’t build the PDF (${res.status})`;
    try {
      msg = (await res.json())?.message || msg;
    } catch {
      /* not json */
    }
    throw new DealDeskError(msg, res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  if (open) {
    window.open(url, '_blank', 'noopener');
  } else {
    const a = document.createElement('a');
    a.href = url;
    a.download = `deal-${dealNumber}-summary.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** XHR upload so the UI can show real progress on large PDFs/photos. */
async function uploadWithProgress<T>(path: string, file: File, kind: string, onProgress?: (pct: number) => void): Promise<T> {
  const token = await getDealDeskToken();
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${apiBase()}${DEAL_DESK_PREFIX}${path}`);
    xhr.withCredentials = true;
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let json: any = null;
      try {
        json = JSON.parse(xhr.responseText);
      } catch {
        /* ignore */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve((json?.data ?? json) as T);
      else reject(new DealDeskError(json?.message || `Upload failed (${xhr.status})`, xhr.status));
    };
    xhr.onerror = () => reject(new DealDeskError('Upload failed — check your connection.', 0));
    const form = new FormData();
    form.append('kind', kind);
    form.append('file', file);
    xhr.send(form);
  });
}
