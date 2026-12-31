"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, ExternalLink, Eye, Inbox, Phone, RefreshCw, Search, X } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar } from "@/components/leads/atomic/Avatar";
import { StatusPill } from "@/components/leads/atomic/StatusPill";
import { leadVehicle, relativeActivity, shortStoreName } from "@/components/leads/atomic/leadRowParts";
import { LeadQuickViewSheet } from "@/components/leads/LeadQuickView";
import { LimitedInboxHint } from "@/components/leads/LimitedInboxHint";
import { DialPadDialog } from "@/components/communications/DialPadDialog";
import { LEAD_INBOX_SCOPE, useLeadLocationCounts, useLeads, type Lead } from "@/hooks/useLeads";
import { useRepSlots } from "@/hooks/useRepSlots";
import { useTeamMembers } from "@/hooks/useTeamPulse";
import { formatSmsRecipient } from "@/lib/api/leadComposer";
import { REPORTABLE_LEAD_SOURCE_VALUES, UNMAPPED_LEAD_SOURCE_LABEL } from "@/lib/leadSource";
import { CustomerSourceIcon } from "@/components/customer-source/CustomerSourceIcon";
import { MY_LEADS_CLOSED_STATUSES, MY_LEADS_OPEN_STATUSES, NOT_A_LEAD_STATUSES, getLeadStatusStyle, type MyLeadsBucket } from "@/lib/leadStatus";
import { leadTypeOf } from "@/lib/leadType";
import { fmtFullDateTimeMDT } from "@/lib/timezone";
import { cn } from "@/lib/utils";

type LeadRow = Lead & {
  followUp?: {
    lastEngagementAt?: string | null;
    lastCustomerActivityAt?: string | null;
  } | null;
};

type TeamMemberOption = { _id: string; name: string };

const UNASSIGNED_VALUE = "unassigned";
const ASSIGNED_VALUE = "assigned";
const UNKNOWN_LOCATION = "Unknown Location";
const LIVE_REFRESH_MS = 30_000;
const PAGE_SIZES = [25, 50, 100];
const DEFAULT_PAGE_SIZE = 25;
const PARAM_DEFAULTS: Record<string, string> = { page: "1", leadStatus: "open", size: String(DEFAULT_PAGE_SIZE) };

const STATUS_BUCKETS: Array<{ value: MyLeadsBucket; label: string }> = [
  { value: "open", label: "Open leads" },
  { value: "closed", label: "Closed leads" },
  { value: "all", label: "All leads" },
];

const STATUS_GROUPS: Array<{ label: string; statuses: string[] }> = [
  { label: "Open statuses", statuses: MY_LEADS_OPEN_STATUSES },
  { label: "Closed statuses", statuses: MY_LEADS_CLOSED_STATUSES },
  { label: "Others", statuses: NOT_A_LEAD_STATUSES },
];

const SOURCE_OPTIONS: string[] = [...REPORTABLE_LEAD_SOURCE_VALUES, UNMAPPED_LEAD_SOURCE_LABEL];

const GRID =
  "@4xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1.3fr)_9rem_6.5rem_5rem_7.5rem_7rem] @5xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1.3fr)_10.5rem_6.5rem_5rem_7.5rem_7rem]";

const fieldClass =
  "h-11 w-full min-w-0 rounded-lg border bg-background px-2 text-base text-foreground outline-none transition focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/15 sm:h-10 sm:text-sm";

const actionClass =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border bg-card px-3 text-xs font-medium text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 @4xl:h-8 @4xl:w-8 @4xl:px-0";

const readPage = (value: string | null) => {
  const page = Number.parseInt(value || "1", 10);
  return Number.isFinite(page) && page > 0 ? page : 1;
};

const readSize = (value: string | null) => {
  const size = Number.parseInt(value || "", 10);
  return PAGE_SIZES.includes(size) ? size : DEFAULT_PAGE_SIZE;
};

const readLeadStatus = (value: string | null): string => {
  if (value === "closed" || value === "all") return value;
  if (value && (MY_LEADS_OPEN_STATUSES.includes(value) || MY_LEADS_CLOSED_STATUSES.includes(value) || NOT_A_LEAD_STATUSES.includes(value))) return value;
  return "open";
};

const isMemberId = (value: string | null | undefined): value is string => Boolean(value && /^[a-f\d]{24}$/i.test(value));

const readRep = (value: string | null) =>
  value === ASSIGNED_VALUE || value === UNASSIGNED_VALUE || isMemberId(value) ? value : null;

const readSource = (value: string | null) => (value && SOURCE_OPTIONS.includes(value) ? value : null);

const readText = (value: string | null) => value?.trim() || null;

const statusQuery = (value: string): { status: string | null; statusGroup: string | null } => {
  if (value === "open" || value === "closed") return { status: null, statusGroup: value };
  if (value === "all") return { status: null, statusGroup: null };
  return { status: value, statusGroup: null };
};

const leadDisplayName = (lead: LeadRow) =>
  [lead.firstName, lead.lastName].filter(Boolean).join(" ").trim() ||
  lead.senderName ||
  lead.email ||
  (lead.phone ? formatSmsRecipient(lead.phone) || lead.phone : "") ||
  "Unknown";

const lastEngagementOf = (lead: LeadRow) => lead.followUp?.lastEngagementAt ?? lead.followUp?.lastCustomerActivityAt ?? null;

const denverTime = (value: string | null | undefined) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.getTime() > 0 ? `${fmtFullDateTimeMDT(date)} (Denver time)` : "";
};

const leadAge = (createdAt: string | null | undefined) => {
  const text = relativeActivity(createdAt);
  if (!text) return "";
  return text === "just now" ? "Just now" : text.replace(/ ago$/, " old");
};

const repLabel = (repId: string | null | undefined, members: TeamMemberOption[], membersLoaded: boolean) => {
  if (!repId) return null;
  const member = members.find((candidate) => candidate._id === String(repId));
  if (member) return { text: member.name, known: true };
  return { text: membersLoaded ? "Former team member" : "Team member", known: false };
};

function LeadTableRow({
  lead,
  members,
  membersLoaded,
  active,
  onOpen,
  onCall,
}: {
  lead: LeadRow;
  members: TeamMemberOption[];
  membersLoaded: boolean;
  active: boolean;
  onOpen: (lead: LeadRow) => void;
  onCall: (lead: LeadRow) => void;
}) {
  const name = leadDisplayName(lead);
  const vehicle = leadVehicle(lead);
  const phone = lead.phone ? formatSmsRecipient(lead.phone) || lead.phone : "";
  const sourceLine = [lead.sourceProvider || lead.source, leadTypeOf(lead)].filter(Boolean).join(" · ");
  const salesRep = repLabel(lead.assignedTo, members, membersLoaded);
  const splitId =
    lead.assignedTo && lead.splitRep?.userId && String(lead.splitRep.userId) !== String(lead.assignedTo)
      ? String(lead.splitRep.userId)
      : null;
  const splitRep = repLabel(splitId, members, membersLoaded);
  const splitName = splitRep && !splitRep.known && lead.splitRep?.name ? lead.splitRep.name : splitRep?.text;
  const onlineRep = repLabel(lead.onlineRep, members, membersLoaded);
  const store = shortStoreName(lead.storeName);
  const age = leadAge(lead.createdAt);
  const createdFull = denverTime(lead.createdAt);
  const engagedAt = lastEngagementOf(lead);
  const engagement = relativeActivity(engagedAt);
  const stop = (event: React.SyntheticEvent) => event.stopPropagation();

  return (
    <li data-lead-id={lead._id} data-testid="leads-table-row">
      <div
        onClick={() => {
          if (typeof window !== "undefined" && window.getSelection()?.toString()) return;
          onOpen(lead);
        }}
        className={cn(
          "grid cursor-pointer gap-x-3 gap-y-2 rounded-xl border bg-card p-3 transition hover:bg-muted/60 @4xl:items-center @4xl:px-4",
          active && "border-emerald-500/50 bg-emerald-500/[0.05] dark:border-emerald-400/40 dark:bg-emerald-400/[0.06]",
          GRID,
        )}
      >
        <div className="flex min-w-0 items-start gap-3">
          <Avatar first={lead.firstName} last={lead.lastName} size="md" />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1">
              <button
                type="button"
                onClick={(event) => {
                  stop(event);
                  onOpen(lead);
                }}
                className="block max-w-full truncate rounded text-left text-sm font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title={name}
              >
                {name}
              </button>
              <CustomerSourceIcon source={lead.source} sourceProvider={lead.sourceProvider} />
            </div>
            <p className="truncate text-xs text-muted-foreground" title={vehicle || undefined}>
              {vehicle || "No vehicle listed"}
            </p>
            {sourceLine && (
              <p className="truncate text-[11px] text-muted-foreground/90" title={sourceLine} data-testid="leads-table-source">
                {sourceLine}
              </p>
            )}
          </div>
        </div>

        <div className="min-w-0 space-y-0.5 text-xs text-muted-foreground @max-4xl:pl-12">
          {lead.email && (
            <p className="truncate" title={lead.email}>
              {lead.email}
            </p>
          )}
          {phone && <p className="truncate">{phone}</p>}
          {!lead.email && !phone && <p className="italic">No contact on file</p>}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 whitespace-nowrap @max-4xl:pl-12 @4xl:flex-col @4xl:flex-nowrap @4xl:items-start">
          <span
            className={cn("max-w-full truncate text-xs", salesRep?.known ? "font-medium text-foreground" : "text-muted-foreground")}
            title={salesRep ? `Sales rep: ${salesRep.text}` : "No sales rep"}
            data-testid="leads-table-assignee"
          >
            {salesRep ? salesRep.text : "No sales rep"}
          </span>
          {splitRep && (
            <span
              className="max-w-full truncate text-xs text-muted-foreground"
              title={`Split deal: ${salesRep?.text || "The sales rep"} and ${splitName} each get half a sale`}
              data-testid="leads-table-split-rep"
            >
              Split: {splitName}
            </span>
          )}
          {onlineRep && (
            <span
              className="max-w-full truncate text-xs text-muted-foreground"
              title={`Online rep: ${onlineRep.text}`}
              data-testid="leads-table-online-rep"
            >
              Online: {onlineRep.text}
            </span>
          )}
          {lead.status && <StatusPill status={lead.status} />}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground @max-4xl:pl-12 @4xl:contents">
          <div className={cn("min-w-0", !store && "@max-4xl:hidden")}>
            {store ? (
              <span
                className="inline-block max-w-full truncate rounded border border-violet-500/30 bg-violet-500/10 px-1.5 py-px align-middle text-[10px] font-bold uppercase tracking-wide text-violet-700 dark:text-violet-300"
                title={`Store: ${lead.storeName}`}
              >
                {store}
              </span>
            ) : (
              <span className="hidden @4xl:inline">No store</span>
            )}
          </div>
          <p className="min-w-0 truncate" title={createdFull ? `Lead came in ${createdFull}` : undefined}>
            {age || "Unknown age"}
          </p>
          <p
            className="min-w-0 truncate"
            title={engagement ? `Last engagement ${denverTime(engagedAt)}` : undefined}
            data-testid="leads-table-last-engagement"
          >
            {engagement ? (
              <>
                <span className="@4xl:hidden">Last engagement </span>
                {engagement}
              </>
            ) : (
              "No messages yet"
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 @4xl:flex-nowrap @4xl:justify-end">
          <button
            type="button"
            onClick={(event) => {
              stop(event);
              onCall(lead);
            }}
            disabled={!lead.phone}
            aria-label={`Call ${name}`}
            title={phone ? `Call ${phone}` : "No phone number on file"}
            className={actionClass}
          >
            <Phone className="h-4 w-4 shrink-0" />
            <span className="@4xl:sr-only">Call</span>
          </button>
          <button
            type="button"
            onClick={(event) => {
              stop(event);
              onOpen(lead);
            }}
            aria-label={`View ${name}`}
            title="Quick look"
            className={actionClass}
          >
            <Eye className="h-4 w-4 shrink-0" />
            <span className="@4xl:sr-only">View</span>
          </button>
          <Link
            href={`/crm/leads?leadId=${encodeURIComponent(lead._id)}`}
            onClick={stop}
            aria-label="Open in Lead Inbox"
            title="Open in Lead Inbox"
            className={actionClass}
          >
            <ExternalLink className="h-4 w-4 shrink-0" />
            <span className="@4xl:sr-only">Open in Lead Inbox</span>
          </Link>
        </div>
      </div>
    </li>
  );
}

export function LeadsTableView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get("q") || "";
  const leadStatus = readLeadStatus(searchParams.get("leadStatus"));
  const salesRepFilter = readRep(searchParams.get("salesRep"));
  const onlineRepFilter = readRep(searchParams.get("onlineRep"));
  const store = readText(searchParams.get("store"));
  const source = readSource(searchParams.get("source"));
  const size = readSize(searchParams.get("size"));
  const page = readPage(searchParams.get("page"));
  const [input, setInput] = React.useState(urlSearch);
  const [quickLeadId, setQuickLeadId] = React.useState<string | null>(null);
  const [quickOpen, setQuickOpen] = React.useState(false);
  const [dialTarget, setDialTarget] = React.useState<{ phone: string; name: string; leadId: string } | null>(null);

  const updateParams = React.useCallback(
    (changes: Record<string, string | number | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(changes)) {
        if (value === null || value === "" || PARAM_DEFAULTS[key] === String(value)) next.delete(key);
        else next.set(key, String(value));
      }
      const query = next.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  React.useEffect(() => {
    setInput(urlSearch);
  }, [urlSearch]);

  React.useEffect(() => {
    const trimmed = input.trim();
    if (trimmed === urlSearch) return;
    const timer = window.setTimeout(() => updateParams({ q: trimmed || null, page: 1 }), 300);
    return () => window.clearTimeout(timer);
  }, [input, urlSearch, updateParams]);

  const { data: teamMemberData, isSuccess: membersLoaded } = useTeamMembers();
  const members = React.useMemo<TeamMemberOption[]>(
    () =>
      (teamMemberData || [])
        .filter((member) => member?._id && member?.name)
        .map((member) => ({ _id: String(member._id), name: member.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [teamMemberData],
  );
  const { hasOnlineTeam, isOnlineRep } = useRepSlots();
  const salesMembers = React.useMemo(() => members.filter((member) => !isOnlineRep(member._id)), [members, isOnlineRep]);
  const onlineMembers = React.useMemo(() => members.filter((member) => isOnlineRep(member._id)), [members, isOnlineRep]);
  const showOnlineFilter = hasOnlineTeam || Boolean(onlineRepFilter);
  const extraRepOption = (value: string | null, spotMembers: TeamMemberOption[]) => {
    if (!isMemberId(value) || spotMembers.some((member) => member._id === value)) return null;
    const name = members.find((member) => member._id === value)?.name;
    return { value, label: name || (membersLoaded ? "Former team member" : "Team member") };
  };
  const extraSalesOption = extraRepOption(salesRepFilter, salesMembers);
  const extraOnlineOption = extraRepOption(onlineRepFilter, onlineMembers);

  const { counts: locationCounts } = useLeadLocationCounts(0, LEAD_INBOX_SCOPE);
  const storeOptions = React.useMemo(() => {
    const known = Object.keys(locationCounts)
      .filter((key) => key !== UNKNOWN_LOCATION)
      .sort((a, b) => a.localeCompare(b));
    if (locationCounts[UNKNOWN_LOCATION]) known.push(UNKNOWN_LOCATION);
    if (store && !known.includes(store)) known.push(store);
    return known;
  }, [locationCounts, store]);

  const { leads, total, page: shownPage, pages, isLoading, isError, isPlaceholderData, refetch } = useLeads({
    page,
    limit: size,
    search: urlSearch,
    ...statusQuery(leadStatus),
    sortBy: "newest",
    salesRep: salesRepFilter,
    onlineRep: onlineRepFilter,
    location: store,
    source,
    liveRefreshMs: LIVE_REFRESH_MS,
    listScope: LEAD_INBOX_SCOPE,
  });
  const rows = leads as LeadRow[];
  const lastPage = Math.max(1, pages);

  React.useEffect(() => {
    if (isLoading || isPlaceholderData || isError) return;
    if (page > lastPage) updateParams({ page: lastPage });
  }, [isError, isLoading, isPlaceholderData, lastPage, page, updateParams]);

  const filtersActive = leadStatus !== "open" || Boolean(salesRepFilter || onlineRepFilter || store || source);
  const firstItem = total && rows.length ? (shownPage - 1) * size + 1 : 0;
  const lastItem = total && rows.length ? Math.min(total, firstItem + rows.length - 1) : 0;

  const openQuickView = React.useCallback((lead: LeadRow) => {
    setQuickLeadId(lead._id);
    setQuickOpen(true);
  }, []);

  const openDialer = React.useCallback((lead: LeadRow) => {
    if (!lead.phone) return;
    setDialTarget({ phone: lead.phone, name: leadDisplayName(lead), leadId: lead._id });
  }, []);

  const clearFilters = () =>
    updateParams({ leadStatus: null, salesRep: null, onlineRep: null, store: null, source: null, page: 1 });

  return (
    <div className="@container space-y-4 pb-14 md:pb-0" data-testid="leads-table">
      <div className="space-y-2">
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            enterKeyHint="search"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Search name, phone, or email"
            aria-label="Search leads"
            className="h-11 w-full rounded-lg border bg-background pl-9 pr-9 text-base outline-none transition focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/15 sm:h-10 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {input && (
            <button
              type="button"
              onClick={() => setInput("")}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className={cn("grid grid-cols-2 gap-2", showOnlineFilter ? "@2xl:grid-cols-3 @4xl:grid-cols-5" : "@2xl:grid-cols-4")}>
          <label className="flex min-w-0 flex-col gap-1 text-[11px] font-medium text-muted-foreground">
            Status
            <select
              value={leadStatus}
              onChange={(event) => updateParams({ leadStatus: event.target.value, page: 1 })}
              className={fieldClass}
              data-testid="leads-table-status"
            >
              {STATUS_BUCKETS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
              {STATUS_GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.statuses.map((status) => (
                    <option key={status} value={status}>
                      {getLeadStatusStyle(status).label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-[11px] font-medium text-muted-foreground">
            Sales rep
            <select
              value={salesRepFilter ?? ""}
              onChange={(event) => updateParams({ salesRep: event.target.value || null, page: 1 })}
              className={fieldClass}
              data-testid="leads-table-sales-rep"
            >
              <option value="">All</option>
              <option value={ASSIGNED_VALUE}>Assigned</option>
              <option value={UNASSIGNED_VALUE}>Not assigned</option>
              {salesMembers.map((member) => (
                <option key={member._id} value={member._id}>
                  {member.name}
                </option>
              ))}
              {extraSalesOption && <option value={extraSalesOption.value}>{extraSalesOption.label}</option>}
            </select>
          </label>
          {showOnlineFilter && (
            <label className="flex min-w-0 flex-col gap-1 text-[11px] font-medium text-muted-foreground">
              Online rep
              <select
                value={onlineRepFilter ?? ""}
                onChange={(event) => updateParams({ onlineRep: event.target.value || null, page: 1 })}
                className={fieldClass}
                data-testid="leads-table-online-rep-filter"
              >
                <option value="">All</option>
                <option value={ASSIGNED_VALUE}>Assigned</option>
                <option value={UNASSIGNED_VALUE}>Not assigned</option>
                {onlineMembers.map((member) => (
                  <option key={member._id} value={member._id}>
                    {member.name}
                  </option>
                ))}
                {extraOnlineOption && <option value={extraOnlineOption.value}>{extraOnlineOption.label}</option>}
              </select>
            </label>
          )}
          <label className="flex min-w-0 flex-col gap-1 text-[11px] font-medium text-muted-foreground">
            Store
            <select
              value={store ?? ""}
              onChange={(event) => updateParams({ store: event.target.value || null, page: 1 })}
              className={fieldClass}
              data-testid="leads-table-store"
            >
              <option value="">All stores</option>
              {storeOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-[11px] font-medium text-muted-foreground">
            Source
            <select
              value={source ?? ""}
              onChange={(event) => updateParams({ source: event.target.value || null, page: 1 })}
              className={fieldClass}
              data-testid="leads-table-source-filter"
            >
              <option value="">All sources</option>
              {SOURCE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex min-h-8 flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <p aria-live="polite" data-testid="leads-table-count">
            {isLoading ? "Loading leads…" : `${total.toLocaleString()} ${total === 1 ? "lead" : "leads"}`}
          </p>
          {filtersActive && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-9 items-center rounded-lg px-2 text-xs font-medium text-emerald-700 hover:bg-muted dark:text-emerald-300"
            >
              Clear filters
            </button>
          )}
        </div>
        <LimitedInboxHint searching={Boolean(urlSearch.trim())} className="text-xs" testId="leads-table-scope-hint" />
      </div>

      <div className={cn("hidden gap-x-3 px-4 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground @4xl:grid", GRID)} aria-hidden="true">
        <span>Customer</span>
        <span>Contact</span>
        <span>Reps</span>
        <span>Store</span>
        <span>Lead age</span>
        <span>Last engagement</span>
        <span />
      </div>

      {isLoading ? (
        <ul className="space-y-2" aria-label="Loading leads">
          {Array.from({ length: 6 }).map((_, index) => (
            <li key={index} className="flex items-center gap-3 rounded-xl border bg-card p-3">
              <Skeleton className="h-9 w-9 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-40" />
                <Skeleton className="h-3 w-56" />
              </div>
            </li>
          ))}
        </ul>
      ) : isError && rows.length === 0 ? (
        <div role="alert" className="rounded-xl border bg-card p-6 text-center" data-testid="leads-table-error">
          <p className="text-sm font-medium">Couldn&apos;t load leads.</p>
          <p className="mt-1 text-xs text-muted-foreground">Check your connection and try again.</p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-lg border px-4 text-sm font-medium hover:bg-muted"
          >
            <RefreshCw className="h-4 w-4" />
            Try again
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card p-6 text-center sm:p-8" data-testid="leads-table-empty">
          <Inbox className="mx-auto h-7 w-7 text-muted-foreground" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium">{urlSearch ? `No lead matches "${urlSearch}".` : "No leads to show."}</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
            {leadStatus === "open" && !filtersActive
              ? "Only open leads are shown. Pick All leads under Status to see closed ones too."
              : "Try a different search, or clear the filters."}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            {urlSearch && (
              <button
                type="button"
                onClick={() => setInput("")}
                className="inline-flex h-10 items-center rounded-lg border px-4 text-sm font-medium hover:bg-muted"
              >
                Clear search
              </button>
            )}
            {filtersActive && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-10 items-center rounded-lg border px-4 text-sm font-medium hover:bg-muted"
              >
                Clear filters
              </button>
            )}
            {leadStatus !== "all" && (
              <button
                type="button"
                onClick={() => updateParams({ leadStatus: "all", page: 1 })}
                className="inline-flex h-10 items-center rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700"
              >
                Show all leads
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {isError && (
            <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              Couldn&apos;t refresh the list. Showing the last leads we loaded.
            </p>
          )}
          <ul className={cn("space-y-2 transition-opacity", isPlaceholderData && "opacity-70")} aria-label="Leads">
            {rows.map((lead) => (
              <LeadTableRow
                key={lead._id}
                lead={lead}
                members={members}
                membersLoaded={membersLoaded}
                active={quickOpen && quickLeadId === lead._id}
                onOpen={openQuickView}
                onCall={openDialer}
              />
            ))}
          </ul>
        </>
      )}

      {!isLoading && rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground" data-testid="leads-table-pager">
          <span>
            Showing {firstItem.toLocaleString()}–{lastItem.toLocaleString()} of {total.toLocaleString()}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={size}
              onChange={(event) => updateParams({ size: Number(event.target.value), page: 1 })}
              aria-label="Leads per page"
              className="h-10 rounded-lg border bg-background px-2 text-base text-foreground sm:text-sm"
              data-testid="leads-table-page-size"
            >
              {PAGE_SIZES.map((option) => (
                <option key={option} value={option}>
                  {option} per page
                </option>
              ))}
            </select>
            {lastPage > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => updateParams({ page: page - 1 })}
                  disabled={page <= 1}
                  aria-label="Previous page"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border bg-card hover:bg-muted disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[5.5rem] text-center">
                  Page {shownPage.toLocaleString()} of {lastPage.toLocaleString()}
                </span>
                <button
                  type="button"
                  onClick={() => updateParams({ page: page + 1 })}
                  disabled={page >= lastPage}
                  aria-label="Next page"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border bg-card hover:bg-muted disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <LeadQuickViewSheet leadId={quickLeadId} open={quickOpen} onOpenChange={setQuickOpen} />

      {dialTarget && (
        <DialPadDialog
          open
          onOpenChange={(open) => {
            if (!open) setDialTarget(null);
          }}
          phone={dialTarget.phone}
          name={dialTarget.name}
          leadId={dialTarget.leadId}
        />
      )}
    </div>
  );
}
