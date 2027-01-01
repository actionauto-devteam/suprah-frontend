"use client";

/**
 * LeadsList — modern, self-contained inbox list (Suprah emerald language).
 * Drops the ConversationListPanel dependency; same props as before, so
 * LeadsTab needs no changes. Light + dark via Tailwind variants.
 */

import * as React from "react";
import { Search, Inbox, CheckSquare, Phone, TriangleAlert, Loader2, ChevronLeft, ChevronRight, FlaskConical, CalendarClock } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "./atomic/Avatar";
import {
  AssigneeChip,
  StatusDot,
  leadVehicle,
  relativeActivity,
  shortStoreName,
  type ActivityTime,
  type LeadListIdentity,
} from "./atomic/leadRowParts";
import { CustomerAreaChip } from "./atomic/CustomerAreaChip";
import { NeedsReplyChip } from "./atomic/NeedsReplyChip";
import { SupraLeoReadButton } from "@/components/supra-leo-ai/SupraLeoReadButton";
import { useEmbedMode } from "@/components/layout/useEmbedMode";
import { useTeamMembers } from "@/hooks/useTeamPulse";
import { formatSmsRecipient } from "@/lib/api/leadComposer";
import { MDT_TZ, isTodayMDT } from "@/lib/timezone";
import { liveCallLabel, type ActiveLeadCall } from "@/hooks/useActiveCalls";
import { campaignKindLabel } from "@/lib/leadType";
import { isOnlyTestLeadReason, isTestLeadReason, isTestLeadStatus, notALeadReason } from "@/lib/leadStatus";
import { NO_CONTACT_HINT, NO_CONTACT_LABEL, leadHasNoContact } from "@/lib/leadContact";
import { CustomerSourceIcon } from "@/components/customer-source/CustomerSourceIcon";

interface LeadsListProps {
  leads: any[];
  isLoading: boolean;
  loadFailed?: boolean;
  onRetry?: () => void;
  total: number;
  page?: number;
  shownPage?: number;
  pages?: number;
  pageSize?: number;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  isPageLoading?: boolean;
  selectedLeadId?: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onLeadSelect: (lead: any) => void;
  highlightedLeadIds: Set<string>;
  sourceEmail: string;
  selectMode?: boolean;
  selectedIds?: Set<string>;
  onToggleSelect?: (lead: any) => void;
  title?: string;
  subtitle?: string;
  headerAction?: React.ReactNode;
  topContent?: React.ReactNode;
  focusLeadId?: string | null;
  activeCalls?: Map<string, ActiveLeadCall>;
  timeMode?: LeadTimeMode;
  currentUserId?: string | null;
  showCampaign?: boolean;
  emptyTitle?: string;
  emptyHint?: string;
}

const listTime = (value: any) => {
  const date = new Date(value || 0);
  if (Number.isNaN(date.getTime())) return "";
  if (isTodayMDT(date)) {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: MDT_TZ,
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  }
  return new Intl.DateTimeFormat("en-US", {
    timeZone: MDT_TZ,
    month: "short",
    day: "numeric",
  }).format(date);
};

type LeadTimeMode = "all" | "customer" | "attempt" | "created";

type LeadActivitySource = {
  createdAt?: ActivityTime;
  followUp?: { lastCustomerActivityAt?: ActivityTime; lastRepResponseAt?: ActivityTime; lastAttemptAt?: ActivityTime; lastActivityAt?: ActivityTime } | null;
} | null | undefined;

const latestActivity = (lead: LeadActivitySource) => {
  const created = new Date(lead?.createdAt || 0).getTime();
  const candidates = [lead?.followUp?.lastCustomerActivityAt, lead?.followUp?.lastRepResponseAt, lead?.followUp?.lastActivityAt]
    .map((value) => new Date(value || 0).getTime())
    .filter((time) => Number.isFinite(time) && time > 0);
  const latest = candidates.length ? Math.max(...candidates) : 0;
  return latest > created + 60000 ? latest : 0;
};

const lastCustomerTime = (lead: LeadActivitySource) => {
  const created = new Date(lead?.createdAt || 0).getTime();
  const customer = new Date(lead?.followUp?.lastCustomerActivityAt || 0).getTime();
  return Number.isFinite(customer) && customer > created ? customer : lead?.createdAt;
};

const lastAttemptTime = (lead: LeadActivitySource) => lead?.followUp?.lastAttemptAt || lead?.followUp?.lastRepResponseAt || null;

const denverYear = (date: Date) =>
  new Intl.DateTimeFormat("en-US", { timeZone: MDT_TZ, year: "numeric" }).format(date);

const createdTime = (value: ActivityTime) => {
  const date = new Date(value || 0);
  if (Number.isNaN(date.getTime()) || date.getTime() <= 0) return "";
  if (denverYear(date) === denverYear(new Date())) return listTime(date);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: MDT_TZ,
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
};

const rowTime = (lead: LeadActivitySource, timeMode: LeadTimeMode) => {
  if (timeMode === "created") return createdTime(lead?.createdAt);
  if (timeMode === "attempt") {
    const attempt = lastAttemptTime(lead);
    return attempt ? `Tried ${listTime(attempt)}` : "Not tried yet";
  }
  return listTime(timeMode === "all" ? lastAnyTime(lead) : lastCustomerTime(lead));
};

const lastAnyTime = (lead: LeadActivitySource) => {
  const times = [lead?.createdAt, lead?.followUp?.lastCustomerActivityAt, lead?.followUp?.lastActivityAt]
    .map((value) => new Date(value || 0).getTime())
    .filter((time) => Number.isFinite(time) && time > 0);
  return times.length ? Math.max(...times) : lead?.createdAt;
};

const leadName = (lead: any) =>
  [lead?.firstName, lead?.lastName].filter(Boolean).join(" ") ||
  lead?.senderName ||
  lead?.email ||
  "Unknown";

const leadNameKey = (lead: LeadListIdentity) =>
  leadName(lead).trim().toLocaleLowerCase();

const inquiryIdentifier = (lead: LeadListIdentity) => {
  const details = [lead?.email, leadVehicle(lead)].filter(Boolean);
  const id = typeof lead?._id === "string" ? lead._id.slice(-6) : "";

  if (id) details.push(`Inquiry #${id}`);
  return details.join(" · ");
};

const validDate = (value: unknown) => {
  if (!value) return null;
  const date = new Date(value as string);
  return Number.isNaN(date.getTime()) ? null : date;
};

const appointmentDay = (date: Date) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: MDT_TZ,
    month: "short",
    day: "numeric",
    ...(denverYear(date) === denverYear(new Date()) ? {} : { year: "numeric" as const }),
  }).format(date);

const appointmentTime = (date: Date) =>
  new Intl.DateTimeFormat("en-US", { timeZone: MDT_TZ, hour: "numeric", minute: "2-digit" }).format(date);

const APPOINTMENT_STATUS_LABEL: Record<string, string> = {
  scheduled: "Scheduled",
  confirmed: "Confirmed",
  completed: "Completed",
  "no-show": "No-show",
};

function AppointmentChip({
  at,
  bookedAt,
  status,
  leadStatus,
}: {
  at?: string | null;
  bookedAt?: string | null;
  status?: string | null;
  leadStatus?: string;
}) {
  const when = validDate(at);
  if (when) {
    const booked = validDate(bookedAt);
    const statusLabel = status ? APPOINTMENT_STATUS_LABEL[status] || "" : "";
    const title = [
      `Appointment ${appointmentDay(when)}, ${appointmentTime(when)} (Denver time)`,
      booked ? `Booked ${appointmentDay(booked)}, ${appointmentTime(booked)}` : "",
      statusLabel,
    ].filter(Boolean).join(". ");
    return (
      <span
        className="inline-flex max-w-full flex-wrap items-center gap-x-1 rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-px text-[10px] font-semibold text-indigo-700 dark:text-indigo-300"
        title={title}
        data-testid="lead-appointment-chip"
      >
        <span className="inline-flex items-center gap-1 whitespace-nowrap" data-testid="lead-appointment-time">
          <CalendarClock className="h-3 w-3 shrink-0" aria-hidden="true" />
          Appt {appointmentDay(when)}, {appointmentTime(when)}
        </span>
        {booked && (
          <span className="whitespace-nowrap font-medium" data-testid="lead-appointment-booked">
            · booked {appointmentDay(booked)}
          </span>
        )}
      </span>
    );
  }
  if (at === null && leadStatus === "Appointment Set") {
    return (
      <span
        className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-dashed border-slate-400/50 px-1.5 py-px text-[10px] font-medium text-slate-500 dark:text-slate-400"
        title="This lead is marked Appointment Set, but no appointment time is saved. Book the appointment from the lead so the time shows here."
        data-testid="lead-appointment-missing"
      >
        <CalendarClock className="h-3 w-3 shrink-0" aria-hidden="true" />
        Appt. Set, no time saved
      </span>
    );
  }
  return null;
}

interface LeadsListHeaderProps {
  title: string;
  total: number;
  subtitle?: string;
  headerAction?: React.ReactNode;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchPlaceholder?: string;
  searchLabel?: string;
  children?: React.ReactNode;
}

export function LeadsListHeader({
  title,
  total,
  subtitle,
  headerAction,
  searchQuery,
  onSearchChange,
  searchPlaceholder = "Search name, email, vehicle…",
  searchLabel = "Search leads",
  children,
}: LeadsListHeaderProps) {
  return (
    <div className="shrink-0 border-b border-slate-200 px-3 pb-2.5 pt-2.5 dark:border-emerald-400/15 md:px-3.5 md:pb-3 md:pt-3.5">
      <div className="hidden items-center gap-2 md:flex">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-[14px] font-semibold uppercase tracking-[0.08em] text-slate-800 dark:text-slate-100">
              {title}
            </h2>
            <span className="shrink-0 rounded-full bg-emerald-500/10 px-2 py-px text-[12px] font-semibold text-emerald-600 dark:text-emerald-400">
              {total}
            </span>
          </div>
          {subtitle && (
            <p className="mt-0.5 truncate text-[12px] text-slate-400 dark:text-slate-500">
              {subtitle}
            </p>
          )}
        </div>
        {headerAction}
      </div>

      <div className="flex items-center gap-2 md:mt-2.5">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            enterKeyHint="search"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchLabel}
            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-[16px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500/50 focus:bg-white focus:ring-2 focus:ring-emerald-500/15 dark:border-emerald-400/15 dark:bg-[#0f1f19] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900 md:text-[14px]"
          />
        </div>
        {headerAction ? <div className="shrink-0 md:hidden">{headerAction}</div> : null}
      </div>

      {children}
    </div>
  );
}

export const LEADS_PAGE_SIZE_OPTIONS = [25, 50, 75, 100];
export const LEADS_PAGE_SIZE_MAX = 200;

const pagerButtonClass =
  "flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent md:h-7 md:w-7 dark:border-emerald-400/15 dark:text-slate-300 dark:hover:bg-emerald-400/10";
const pagerFieldClass =
  "h-10 rounded-lg border border-slate-200 bg-white px-2 text-[16px] text-slate-600 outline-none focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/15 md:h-7 md:text-[11px] dark:border-emerald-400/15 dark:bg-[#0f1f19] dark:text-slate-300";

function LeadsPager({
  shown,
  total,
  page,
  shownPage,
  pages,
  pageSize,
  isPageLoading,
  onPageChange,
  onPageSizeChange,
}: {
  shown: number;
  total: number;
  page: number;
  shownPage: number;
  pages: number;
  pageSize: number;
  isPageLoading: boolean;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
}) {
  const [customOpen, setCustomOpen] = React.useState(false);
  const [customText, setCustomText] = React.useState("");
  const lastPage = Math.max(1, pages);
  const currentPage = Math.min(Math.max(1, page), lastPage);
  const rowsPage = Math.min(Math.max(1, shownPage), lastPage);
  const first = Math.min(total, (rowsPage - 1) * pageSize + 1);
  const last = Math.min(total, (rowsPage - 1) * pageSize + shown);
  const isPreset = LEADS_PAGE_SIZE_OPTIONS.includes(pageSize);

  const applyCustom = () => {
    const value = Math.round(Number(customText));
    setCustomOpen(false);
    if (!Number.isFinite(value) || value < 1) return;
    onPageSizeChange?.(Math.min(LEADS_PAGE_SIZE_MAX, value));
  };

  return (
    <div
      className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-slate-200 px-3 py-1.5 text-[11px] text-slate-500 max-md:pb-[calc(var(--mobile-bottom-nav-offset,0px)-3.75rem)] dark:border-emerald-400/15 dark:text-slate-400"
      data-testid="leads-pager"
    >
      <div className="flex min-w-0 flex-col leading-tight">
        <span className="flex items-center gap-1.5" data-testid="leads-list-count">
          {isPageLoading && <Loader2 className="h-3 w-3 animate-spin" />}
          Showing {first.toLocaleString()}–{last.toLocaleString()} of {total.toLocaleString()}
        </span>
        <span className="text-[10px] text-slate-400 dark:text-slate-500" data-testid="leads-page-indicator">
          Page {rowsPage.toLocaleString()} of {lastPage.toLocaleString()}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        {onPageSizeChange ? (
          customOpen ? (
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={LEADS_PAGE_SIZE_MAX}
              autoFocus
              value={customText}
              onChange={(event) => setCustomText(event.target.value)}
              onBlur={applyCustom}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  applyCustom();
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  setCustomOpen(false);
                }
              }}
              placeholder={`Up to ${LEADS_PAGE_SIZE_MAX}`}
              aria-label={`Leads per page, up to ${LEADS_PAGE_SIZE_MAX}`}
              title={`Type how many leads to show on each page, up to ${LEADS_PAGE_SIZE_MAX}. Press Enter to apply.`}
              className={cn(pagerFieldClass, "w-24")}
              data-testid="leads-page-size-custom"
            />
          ) : (
            <select
              value={isPreset ? String(pageSize) : "current"}
              onChange={(event) => {
                const value = event.target.value;
                if (value === "custom") {
                  setCustomText(String(pageSize));
                  setCustomOpen(true);
                  return;
                }
                if (value !== "current") onPageSizeChange(Number(value));
              }}
              aria-label="Leads per page"
              title="Leads per page"
              className={pagerFieldClass}
              data-testid="leads-page-size"
            >
              {LEADS_PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size} per page
                </option>
              ))}
              {!isPreset && <option value="current">{pageSize} per page</option>}
              <option value="custom">Custom…</option>
            </select>
          )
        ) : null}
        {onPageChange ? (
          <>
            <button
              type="button"
              onClick={() => onPageChange(currentPage - 1)}
              disabled={currentPage <= 1}
              aria-label="Previous page"
              title="Previous page"
              className={pagerButtonClass}
              data-testid="leads-page-prev"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onPageChange(currentPage + 1)}
              disabled={currentPage >= lastPage}
              aria-label="Next page"
              title="Next page"
              className={pagerButtonClass}
              data-testid="leads-page-next"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}

export const LeadsList = React.memo(
  ({
    leads,
    isLoading,
    loadFailed,
    onRetry,
    total,
    page = 1,
    shownPage,
    pages = 1,
    pageSize,
    onPageChange,
    onPageSizeChange,
    isPageLoading = false,
    selectedLeadId,
    searchQuery,
    onSearchChange,
    onLeadSelect,
    highlightedLeadIds,
    sourceEmail,
    selectMode = false,
    selectedIds,
    onToggleSelect,
    title = "Inquiries & Leads",
    subtitle = sourceEmail,
    headerAction,
    topContent,
    focusLeadId = null,
    activeCalls,
    timeMode = "customer",
    currentUserId = null,
    showCampaign = false,
    emptyTitle = "No leads found",
    emptyHint = "Try a different search or clear your filters.",
  }: LeadsListProps) => {
    const { data: teamMembers = [] } = useTeamMembers();
    const embedded = useEmbedMode();
    const repeatedNames = React.useMemo(() => {
      const counts = new Map<string, number>();

      for (const lead of leads) {
        const key = leadNameKey(lead);
        counts.set(key, (counts.get(key) || 0) + 1);
      }

      return new Set(
        Array.from(counts.entries())
          .filter(([, count]) => count > 1)
          .map(([key]) => key),
      );
    }, [leads]);

    const rowsRef = React.useRef<HTMLDivElement | null>(null);
    React.useEffect(() => {
      if (rowsRef.current) rowsRef.current.scrollTop = 0;
    }, [page]);
    const focusedRef = React.useRef<string | null>(null);

    React.useEffect(() => {
      if (!focusLeadId || focusedRef.current === focusLeadId || isLoading) return;
      const container = rowsRef.current;
      const row = container?.querySelector<HTMLElement>(`[data-lead-id="${focusLeadId}"]`);
      if (!row) return;
      focusedRef.current = focusLeadId;
      row.scrollIntoView({ block: "nearest" });
    }, [focusLeadId, leads, isLoading]);

    return (
      <div className="flex h-full min-h-0 min-w-0 flex-col bg-white dark:bg-[#0a1410]">
        <LeadsListHeader
          title={title}
          total={total}
          subtitle={subtitle}
          headerAction={headerAction}
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
        >
          {topContent}
        </LeadsListHeader>

        {/* Rows */}
        <div ref={rowsRef} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-2 py-2 max-md:pb-6">
          {isLoading ? (
            <div className="space-y-2 px-1 pt-1">
              {Array.from({ length: 7 }).map((_, index) => (
                <div
                  key={index}
                  className="h-[74px] animate-pulse rounded-xl bg-slate-100 dark:bg-[#0f1f19]"
                />
              ))}
            </div>
          ) : loadFailed ? (
            <div role="alert" data-testid="leads-load-failed" className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
              <TriangleAlert className="h-7 w-7 text-amber-500" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                Couldn&apos;t load leads
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500">
                This is a connection problem, not an empty search.
              </p>
              <button
                type="button"
                onClick={onRetry}
                className="mt-1 inline-flex h-9 items-center rounded-lg border border-slate-200 px-3 text-[13px] font-medium text-slate-600 transition hover:bg-slate-100 dark:border-emerald-400/15 dark:text-slate-300 dark:hover:bg-emerald-400/10"
              >
                Try again
              </button>
            </div>
          ) : leads.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
              <Inbox className="h-7 w-7 text-slate-300 dark:text-slate-600" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                {emptyTitle}
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500">
                {emptyHint}
              </p>
            </div>
          ) : (
            <ul className="space-y-1">
              {leads.map((lead) => {
                const selected = lead._id === selectedLeadId;
                const highlighted = highlightedLeadIds?.has(lead._id);
                const checked = selectedIds?.has(lead._id);
                const unread = lead?.isRead === false;
                const identifier = inquiryIdentifier(lead);
                const hasRepeatedName = repeatedNames.has(leadNameKey(lead));
                const recent = !selected && focusLeadId === lead._id;
                const vehicle = leadVehicle(lead);
                const contactLine = lead?.phone ? formatSmsRecipient(lead.phone) : lead?.email || "";
                const activityAt = latestActivity(lead);
                const newForYou = Boolean(currentUserId) && lead?.assignmentUnseenBy === currentUserId;
                const notLeadWhy = notALeadReason(lead);
                const testLead = isTestLeadStatus(lead?.status) || isTestLeadReason(notLeadWhy);

                return (
                  <li key={lead._id} className="group relative" data-lead-id={lead._id}>
                    <button
                      type="button"
                      onClick={() =>
                        selectMode ? onToggleSelect?.(lead) : onLeadSelect(lead)
                      }
                      aria-current={selected ? "true" : undefined}
                      className={cn(
                        "relative flex w-full items-start gap-2.5 rounded-xl border px-2.5 py-2 text-left transition md:py-2.5",
                        selected
                          ? "border-emerald-500/40 bg-emerald-500/[0.06] dark:border-emerald-400/30 dark:bg-emerald-400/[0.07]"
                          : "border-transparent hover:border-slate-200 hover:bg-slate-50 dark:hover:border-white/10 dark:hover:bg-emerald-400/[0.06]",
                        highlighted &&
                          !selected &&
                          "border-emerald-500/30 bg-emerald-500/[0.04]",
                        recent && "border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-white/[0.03]",
                      )}
                    >
                      {/* Selected accent bar */}
                      {selected && (
                        <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-gradient-to-b from-emerald-500 to-cyan-500" />
                      )}

                      {selectMode && (
                        <span
                          className={cn(
                            "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition",
                            checked
                              ? "border-emerald-500 bg-emerald-500 text-white"
                              : "border-slate-300 dark:border-slate-600",
                          )}
                        >
                          {checked && <CheckSquare className="h-3 w-3" />}
                        </span>
                      )}

                      <div className="relative shrink-0">
                        <Avatar
                          first={lead?.firstName}
                          last={lead?.lastName}
                          size="sm"
                        />
                        {unread && (
                          <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0a1410]">
                            <span className="sr-only">Unread</span>
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1">
                            <p
                              className={cn(
                                "truncate lead-text-14 text-slate-800 dark:text-slate-100",
                                unread ? "font-semibold" : "font-medium",
                              )}
                            >
                              {leadName(lead)}
                            </p>
                            <CustomerSourceIcon
                              source={lead?.source}
                              sourceProvider={lead?.sourceProvider}
                              className="translate-y-px"
                            />
                          </div>
                          <time className="shrink-0 lead-text-11 text-slate-400 dark:text-slate-500">
                            {rowTime(lead, timeMode)}
                          </time>
                        </div>

                        {(contactLine || vehicle) && (
                          <p className="truncate lead-text-12 text-slate-500 dark:text-slate-400">
                            {contactLine}
                            {contactLine && vehicle ? " · " : ""}
                            {vehicle && <span className="text-slate-600 dark:text-slate-300">{vehicle}</span>}
                          </p>
                        )}

                        {hasRepeatedName && identifier && (
                          <p
                            className="mt-0.5 truncate lead-text-11 text-slate-400 dark:text-slate-500"
                            title={identifier}
                          >
                            {identifier}
                          </p>
                        )}

                        {activeCalls?.has(lead._id) && (
                          <p className="mt-0.5 flex items-center gap-1 lead-text-12 font-semibold text-emerald-600 dark:text-emerald-400">
                            <Phone className="h-3 w-3 shrink-0 motion-safe:animate-pulse" />
                            {liveCallLabel(activeCalls.get(lead._id)?.status)}
                          </p>
                        )}

                        {lead?.subject && (
                          <p className="mt-0.5 truncate lead-text-12 text-slate-400 dark:text-slate-500">
                            {lead.subject}
                          </p>
                        )}

                        {notLeadWhy && !isOnlyTestLeadReason(notLeadWhy) && (
                          <p className="mt-0.5 truncate lead-text-12 text-slate-500 dark:text-slate-400" data-testid="lead-not-a-lead-reason">
                            Why: {notLeadWhy}
                          </p>
                        )}

                        <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5 pr-7 md:pr-0">
                          {testLead && (
                            <span
                              className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-700 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900"
                              title="Marked as Test Lead. It's in Others and doesn't count as a lead."
                              data-testid="lead-test-badge"
                            >
                              <FlaskConical className="h-3 w-3 shrink-0" aria-hidden="true" />
                              Test Lead
                            </span>
                          )}
                          {newForYou && (
                            <span
                              className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300"
                              data-testid="lead-new-for-you"
                            >
                              New for you
                            </span>
                          )}
                          <NeedsReplyChip since={lead?.needsReplySince} />
                          {lead?.channel && (
                            <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400">
                              {lead.channel}
                            </span>
                          )}
                          {showCampaign && lead?.campaign && (
                            <span
                              className={cn(
                                "rounded border px-1.5 py-px text-[10px] font-bold uppercase tracking-wide",
                                lead.campaign.responded
                                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : "border-slate-400/40 bg-slate-400/10 text-slate-600 dark:text-slate-300",
                              )}
                              title={`${campaignKindLabel(lead.campaign.kind)} sent ${new Date(lead.campaign.sentAt).toLocaleString("en-US", { timeZone: MDT_TZ })}`}
                              data-testid="lead-campaign-response"
                            >
                              {campaignKindLabel(lead.campaign.kind)} · {lead.campaign.responded ? "Responded" : "No response"}
                            </span>
                          )}
                          {shortStoreName(lead?.storeName) && (
                            <span
                              className="rounded border border-violet-500/30 bg-violet-500/10 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-violet-700 dark:text-violet-300"
                              title={`Store: ${lead.storeName}`}
                              data-testid="lead-store"
                            >
                              {shortStoreName(lead.storeName)}
                            </span>
                          )}
                          <CustomerAreaChip area={lead?.customerArea} />
                          {lead?.intakeIdentity === "unverified" && (
                            <span
                              className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300"
                              title="This came from the website chat. The visitor typed their own phone and email."
                            >
                              Website chat
                            </span>
                          )}
                          {leadHasNoContact(lead) && (
                            <span
                              className="rounded border border-rose-500/30 bg-rose-500/10 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-rose-700 dark:text-rose-300"
                              title={NO_CONTACT_HINT}
                              data-testid="lead-no-contact"
                            >
                              {NO_CONTACT_LABEL}
                            </span>
                          )}
                          {(lead?.inquiryCount || 0) > 1 && (
                            <span className="rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300">
                              {lead.inquiryCount} inquiries
                            </span>
                          )}
                          <StatusDot status={lead?.status} />
                          <AppointmentChip
                            at={lead?.appointmentAt}
                            bookedAt={lead?.appointmentBookedAt}
                            status={lead?.appointmentStatus}
                            leadStatus={lead?.status}
                          />
                          <AssigneeChip
                            assignedTo={lead?.assignedTo}
                            splitRep={lead?.splitRep}
                            onlineRep={lead?.onlineRep ?? null}
                            members={teamMembers}
                          />
                          {activityAt > 0 && (
                            <span className="text-[10px] text-slate-400 dark:text-slate-500" title={new Date(activityAt).toLocaleString()}>
                              Active {relativeActivity(activityAt)}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                    {!embedded && (
                      <span className="absolute bottom-2 right-2 hidden [@media(hover:hover)]:block">
                        <span className="invisible group-hover:visible group-focus-within:visible">
                          <SupraLeoReadButton lead={lead} size="sm" />
                        </span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {!isLoading && leads.length > 0 && (
          <LeadsPager
            shown={leads.length}
            total={total || leads.length}
            page={page}
            shownPage={isPageLoading && shownPage ? shownPage : page}
            pages={pages}
            pageSize={pageSize ?? leads.length}
            isPageLoading={isPageLoading}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
          />
        )}
      </div>
    );
  },
);

LeadsList.displayName = "LeadsList";
