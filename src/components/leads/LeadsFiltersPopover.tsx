"use client";

import * as React from "react";
import { ArrowLeftRight, ArrowUpDown, CalendarClock, CalendarDays, Check, ChevronDown, Globe, Hash, Headset, MapPin, MapPinned, MessageSquareDot, SlidersHorizontal, Tag, UserRound } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTheme } from "@/context/ThemeContext";
import {
  LEAD_STATUS_CATEGORY_LABEL,
  LEAD_LIST_CATEGORY_ORDER,
  LEAD_STATUS_CATEGORIES,
  MY_LEADS_CLOSED_STATUSES,
  MY_LEADS_OPEN_STATUSES,
  NOT_A_LEAD_STATUSES,
  getLeadStatusStyle,
  isNotALeadStatus,
  type LeadStatusCategory,
  type MyLeadsBucket,
} from "@/lib/leadStatus";
import {
  REPORTABLE_LEAD_SOURCE_VALUES,
  UNMAPPED_LEAD_SOURCE_LABEL,
} from "@/lib/leadSource";
import { LEAD_TYPE_GROUPS, isCampaignLeadType, leadTypeLabel } from "@/lib/leadType";
import { CUSTOMER_AREA_FILTER_OPTIONS, customerAreaFilterLabel } from "@/lib/customerArea";

export type LeadDatePreset =
  | "all"
  | "today"
  | "yesterday"
  | "last7"
  | "last30"
  | "thisMonth"
  | "custom";

export interface LeadDateFilterValue {
  preset: LeadDatePreset;
  from: string;
  to: string;
}

export interface LeadAssigneeFilterControl {
  value: string | null;
  currentUserId: string | null;
  members: Array<{ _id: string; name: string }>;
  onChange: (userId: string | null) => void;
}

export interface LeadLocationFilterControl {
  value: string | null;
  options: Array<{ key: string | null; label: string }>;
  counts: Record<string, number>;
  onChange: (key: string | null) => void;
}

export interface LeadTypeFilterControl {
  value: string | null;
  counts: Record<string, number>;
  onChange: (value: string | null) => void;
}

export interface LeadCustomerAreaFilterControl {
  value: string | null;
  onChange: (value: string | null) => void;
}

export const UNASSIGNED_FILTER_VALUE = "unassigned";

export const ASSIGNED_FILTER_VALUE = "assigned";

export interface LeadRepFilterControl {
  value: string | null;
  currentUserId: string | null;
  showMe: boolean;
  members: Array<{ _id: string; name: string }>;
  onChange: (value: string | null) => void;
}

export function repFilterLabel(
  value: string | null | undefined,
  currentUserId: string | null | undefined,
  members: Array<{ _id: string; name: string }>,
) {
  if (!value) return null;
  if (value === UNASSIGNED_FILTER_VALUE) return "Not assigned";
  if (value === ASSIGNED_FILTER_VALUE) return "Assigned";
  if (currentUserId && value === currentUserId) return "Me";
  return members.find((member) => member._id === value)?.name || "Team member";
}

export interface LeadStockLetterFilterControl {
  value: string | null;
  counts: Record<string, number>;
  onChange: (value: string | null) => void;
}

export interface LeadNeedsReplyFilterControl {
  value: boolean;
  onChange: (value: boolean) => void;
}

export interface LeadAppointmentDatesValue {
  appointmentFrom: string;
  appointmentTo: string;
  bookedFrom: string;
  bookedTo: string;
}

export const EMPTY_APPOINTMENT_DATES: LeadAppointmentDatesValue = {
  appointmentFrom: "",
  appointmentTo: "",
  bookedFrom: "",
  bookedTo: "",
};

export interface LeadAppointmentFilterControl {
  value: LeadAppointmentDatesValue;
  onChange: (value: LeadAppointmentDatesValue) => void;
}

const shortDay = (value: string) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(date);
};

export function dayRangeLabel(from: string, to: string) {
  if (from && to) return from === to ? shortDay(from) : `${shortDay(from)} to ${shortDay(to)}`;
  if (from) return `from ${shortDay(from)}`;
  if (to) return `until ${shortDay(to)}`;
  return "";
}

export interface LeadMyLeadsStatusControl {
  bucket: MyLeadsBucket;
  counts: Record<string, number>;
  allLabel?: string;
  onBucket: (bucket: MyLeadsBucket) => void;
}

const MY_LEADS_PINNED_STATUSES = ["New", "Contacted", "Attempted to Contact", "Contact in Future", "Follow Up"];

const MY_LEADS_BUCKET_LABEL: Record<MyLeadsBucket, string> = {
  open: "Open leads",
  closed: "Closed leads",
  all: "All my leads",
};

export interface LeadSortFilterControl {
  value: string;
  defaultValue: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}

interface LeadsFiltersPopoverProps {
  activeCategory: LeadStatusCategory | null;
  statusFilter: string | null;
  statusCounts: Record<string, number>;
  categoryCounts: Record<string, number>;
  sourceFilter: string | null;
  dateFilter: LeadDateFilterValue;
  onAllStatuses: () => void;
  onInboundCalls: () => void;
  onCategory: (category: LeadStatusCategory) => void;
  onStatus: (status: string) => void;
  onSource: (source: string | null) => void;
  onDatePreset: (preset: LeadDatePreset) => void;
  onCustomDateChange: (range: { from: string; to: string }) => void;
  onClearDate: () => void;
  salesRep?: LeadRepFilterControl;
  onlineRep?: LeadRepFilterControl;
  handledBy?: LeadAssigneeFilterControl;
  customerArea?: LeadCustomerAreaFilterControl;
  stockLetter?: LeadStockLetterFilterControl;
  needsReply?: LeadNeedsReplyFilterControl;
  location?: LeadLocationFilterControl;
  leadType?: LeadTypeFilterControl;
  sort?: LeadSortFilterControl;
  myLeads?: LeadMyLeadsStatusControl;
  appointment?: LeadAppointmentFilterControl;
}

type FilterType = "sort" | "status" | "needsReply" | "salesRep" | "onlineRep" | "handledBy" | "customerArea" | "stockLetter" | "leadType" | "source" | "location" | "date" | "appointment";

const optionClass =
  "flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] font-medium transition";

export const LEAD_DATE_PRESET_OPTIONS: Array<{ value: LeadDatePreset; label: string }> = [
  { value: "all", label: "All time" },
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last7", label: "Last 7 days" },
  { value: "last30", label: "Last 30 days" },
  { value: "thisMonth", label: "This month" },
  { value: "custom", label: "Custom range" },
];

function OptionButton({
  selected,
  onClick,
  children,
  count,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(optionClass, "max-sm:min-h-11", selected ? "ring-1" : "")}
      style={{
        background: selected ? "var(--accent-muted)" : "transparent",
        color: selected ? "var(--accent-text)" : "var(--text-secondary)",
      }}
    >
      <Check className={cn("h-3.5 w-3.5 shrink-0", !selected && "opacity-0")} />
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {count !== undefined && (
        <span className="shrink-0 rounded-full px-1.5 text-[10px] leading-4" style={{ background: "var(--input-bg)", color: "var(--text-tertiary)" }}>
          {count}
        </span>
      )}
    </button>
  );
}

function SectionHeader({ title, onClear }: { title: string; onClear?: (() => void) | null }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3">
      <p className="text-[11px] font-semibold" style={{ color: "var(--text-tertiary)" }}>
        {title}
      </p>
      {onClear && (
        <button type="button" onClick={onClear} className="min-h-8 text-[11px] font-semibold" style={{ color: "var(--accent-text)" }}>
          Clear
        </button>
      )}
    </div>
  );
}

function RepFilterOptions({
  title,
  emptyHint,
  control,
  query,
  onQuery,
  testId,
}: {
  title: string;
  emptyHint: string;
  control: LeadRepFilterControl;
  query: string;
  onQuery: (value: string) => void;
  testId: string;
}) {
  const term = query.trim().toLowerCase();
  const people = control.members.filter(
    (member) =>
      !(control.showMe && member._id === control.currentUserId) &&
      member.name.toLowerCase().includes(term),
  );
  return (
    <>
      <SectionHeader title={title} onClear={control.value ? () => control.onChange(null) : null} />
      {control.members.length > 8 && (
        <input
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="Search team members"
          aria-label="Search team members"
          className="mb-2 h-9 w-full rounded-lg px-3 text-[13px] outline-none max-sm:h-11"
          style={{ background: "var(--input-bg)", border: "1px solid var(--input-border)", color: "var(--text-primary)" }}
        />
      )}
      <div className="space-y-1" data-testid={testId}>
        <OptionButton selected={!control.value} onClick={() => control.onChange(null)}>All</OptionButton>
        <OptionButton selected={control.value === ASSIGNED_FILTER_VALUE} onClick={() => control.onChange(ASSIGNED_FILTER_VALUE)}>
          Assigned
        </OptionButton>
        <OptionButton selected={control.value === UNASSIGNED_FILTER_VALUE} onClick={() => control.onChange(UNASSIGNED_FILTER_VALUE)}>
          <span className="block truncate">Not assigned</span>
          <span className="mt-0.5 block whitespace-normal text-[11px] font-normal leading-snug" style={{ color: "var(--text-tertiary)" }}>
            {emptyHint}
          </span>
        </OptionButton>
        {control.showMe && control.currentUserId && (
          <OptionButton selected={control.value === control.currentUserId} onClick={() => control.onChange(control.currentUserId)}>
            Me
          </OptionButton>
        )}
        {people.map((member) => (
          <OptionButton key={member._id} selected={control.value === member._id} onClick={() => control.onChange(member._id)}>
            {member.name}
          </OptionButton>
        ))}
        {people.length === 0 && term && (
          <p className="px-2.5 py-2 text-[12px]" style={{ color: "var(--text-tertiary)" }}>No team members match.</p>
        )}
      </div>
    </>
  );
}

function DayRangeInputs({
  from,
  to,
  onChange,
  testId,
}: {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
  testId: string;
}) {
  const inputClass = "mt-1 h-9 w-full rounded-lg px-2 text-[13px] outline-none max-sm:h-11";
  const inputStyle = { background: "var(--input-bg)", border: "1px solid var(--input-border)", color: "var(--text-primary)" };
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="min-w-0 text-[11px] font-semibold" style={{ color: "var(--text-tertiary)" }}>
        From
        <input
          type="date"
          value={from}
          max={to || undefined}
          onChange={(event) => onChange({ from: event.target.value, to })}
          className={inputClass}
          style={inputStyle}
          data-testid={`${testId}-from`}
        />
      </label>
      <label className="min-w-0 text-[11px] font-semibold" style={{ color: "var(--text-tertiary)" }}>
        To
        <input
          type="date"
          value={to}
          min={from || undefined}
          onChange={(event) => onChange({ from, to: event.target.value })}
          className={inputClass}
          style={inputStyle}
          data-testid={`${testId}-to`}
        />
      </label>
    </div>
  );
}

function MyLeadsStatusOptions({
  control,
  statusFilter,
  onStatus,
  onInboundCalls,
  active,
}: {
  control: LeadMyLeadsStatusControl;
  statusFilter: string | null;
  onStatus: (status: string) => void;
  onInboundCalls: () => void;
  active: boolean;
}) {
  const sum = (statuses: string[]) => statuses.reduce((total, status) => total + (Number(control.counts[status]) || 0), 0);
  const openTotal = Object.entries(control.counts).reduce(
    (total, [status, count]) => (MY_LEADS_CLOSED_STATUSES.includes(status) || isNotALeadStatus(status) ? total : total + (Number(count) || 0)),
    0,
  );
  const closedTotal = sum(MY_LEADS_CLOSED_STATUSES);
  const shown = (statuses: string[]) =>
    statuses.filter((status) => (Number(control.counts[status]) || 0) > 0 || statusFilter === status || MY_LEADS_PINNED_STATUSES.includes(status));
  const bucketSelected = (bucket: MyLeadsBucket) => !statusFilter && control.bucket === bucket;
  const groups = [
    ...(control.bucket !== "closed" ? [{ key: "open", title: "Open statuses", statuses: shown(MY_LEADS_OPEN_STATUSES) }] : []),
    ...(control.bucket !== "open" ? [{ key: "closed", title: "Closed statuses", statuses: shown(MY_LEADS_CLOSED_STATUSES) }] : []),
    { key: "others", title: "Others", statuses: NOT_A_LEAD_STATUSES },
  ].filter((group) => group.statuses.length > 0);

  return (
    <>
      <SectionHeader title="Status" onClear={active ? () => control.onBucket("open") : null} />
      <div className="mb-3 space-y-1">
        <OptionButton selected={bucketSelected("open")} onClick={() => control.onBucket("open")} count={openTotal}>
          Open leads
        </OptionButton>
        <OptionButton selected={bucketSelected("closed")} onClick={() => control.onBucket("closed")} count={closedTotal}>
          Closed leads
        </OptionButton>
        <OptionButton selected={bucketSelected("all")} onClick={() => control.onBucket("all")} count={openTotal + closedTotal}>
          {control.allLabel ?? MY_LEADS_BUCKET_LABEL.all}
        </OptionButton>
        <OptionButton selected={statusFilter === "Inbound Calls"} onClick={onInboundCalls}>Inbound Calls</OptionButton>
      </div>
      <p className="mb-2 px-1 text-[12px] leading-snug" style={{ color: "var(--text-tertiary)" }}>
        Closed leads are Sold, In Finance, Online Financing, Bought Elsewhere, Bad Lead, Do Not Contact, Closed, Missed Opportunity, Declined and No Longer Interested.
      </p>
      {groups.map((group) => (
        <div key={group.key} className="mb-3 space-y-1 border-t pt-3" style={{ borderColor: "var(--border-1)" }}>
          <p className="px-1 text-[11px] font-semibold" style={{ color: "var(--text-tertiary)" }}>
            {group.title}
          </p>
          {group.statuses.map((status) => (
            <OptionButton
              key={status}
              selected={statusFilter === status}
              onClick={() => onStatus(status)}
              count={Number(control.counts[status]) || 0}
            >
              {getLeadStatusStyle(status).label}
            </OptionButton>
          ))}
        </div>
      ))}
    </>
  );
}

export function LeadsFiltersPopover({
  activeCategory,
  statusFilter,
  statusCounts,
  categoryCounts,
  sourceFilter,
  dateFilter,
  onAllStatuses,
  onInboundCalls,
  onCategory,
  onStatus,
  onSource,
  onDatePreset,
  onCustomDateChange,
  onClearDate,
  salesRep,
  onlineRep,
  handledBy,
  customerArea,
  stockLetter,
  needsReply,
  location,
  leadType,
  sort,
  myLeads,
  appointment,
}: LeadsFiltersPopoverProps) {
  const isMobile = useIsMobile();
  const { theme } = useTheme();
  const [open, setOpen] = React.useState(false);
  const [activeType, setActiveType] = React.useState<FilterType>("status");
  const [memberQuery, setMemberQuery] = React.useState("");
  const statusActive = Boolean(statusFilter || activeCategory || (myLeads && myLeads.bucket !== "open"));
  const dateActive = dateFilter.preset !== "all" || Boolean(dateFilter.from) || Boolean(dateFilter.to);
  const salesRepActive = Boolean(salesRep?.value);
  const onlineRepActive = Boolean(onlineRep?.value);
  const handledByActive = Boolean(handledBy?.value);
  const customerAreaActive = Boolean(customerArea?.value);
  const stockLetterActive = Boolean(stockLetter?.value);
  const needsReplyActive = Boolean(needsReply?.value);
  const locationActive = Boolean(location?.value);
  const leadTypeActive = Boolean(leadType?.value);
  const campaignDates = isCampaignLeadType(leadType?.value);
  const sortActive = isMobile && Boolean(sort) && sort?.value !== sort?.defaultValue;
  const appointmentDateActive = Boolean(appointment?.value.appointmentFrom || appointment?.value.appointmentTo);
  const bookedActive = Boolean(appointment?.value.bookedFrom || appointment?.value.bookedTo);
  const activeCount =
    (appointmentDateActive ? 1 : 0) +
    (bookedActive ? 1 : 0) +
    (statusActive ? 1 : 0) +
    (leadTypeActive ? 1 : 0) +
    (sourceFilter ? 1 : 0) +
    (dateActive ? 1 : 0) +
    (salesRepActive ? 1 : 0) +
    (onlineRepActive ? 1 : 0) +
    (handledByActive ? 1 : 0) +
    (customerAreaActive ? 1 : 0) +
    (stockLetterActive ? 1 : 0) +
    (needsReplyActive ? 1 : 0) +
    (isMobile && locationActive ? 1 : 0) +
    (sortActive ? 1 : 0);
  const selectedLabel =
    statusFilter === "Inbound Calls"
      ? "Inbound Calls"
      : statusFilter
        ? getLeadStatusStyle(statusFilter).label
        : activeCategory
          ? LEAD_STATUS_CATEGORY_LABEL[activeCategory]
          : myLeads
            ? myLeads.bucket === "all" && myLeads.allLabel ? myLeads.allLabel : MY_LEADS_BUCKET_LABEL[myLeads.bucket]
            : "All statuses";
  const statusOptions = activeCategory ? LEAD_STATUS_CATEGORIES[activeCategory] : [];
  const showExactStatuses = statusOptions.length > 1;
  const customRangeInvalid =
    Boolean(dateFilter.from && dateFilter.to) && dateFilter.from > dateFilter.to;
  const salesRepName = salesRep ? repFilterLabel(salesRep.value, salesRep.currentUserId, salesRep.members) : null;
  const onlineRepName = onlineRep ? repFilterLabel(onlineRep.value, onlineRep.currentUserId, onlineRep.members) : null;
  const stockLetterOptions = Object.entries(stockLetter?.counts || {})
    .filter(([, count]) => count > 0)
    .sort(([a], [b]) => a.localeCompare(b));
  const handledByName = handledBy?.value
    ? handledBy.value === handledBy.currentUserId
      ? "Me"
      : handledBy.members.find((member) => member._id === handledBy.value)?.name || "Team member"
    : null;
  const locationLabel = location?.value ? location.options.find((option) => option.key === location.value)?.label || location.value : null;
  const showLocation = Boolean(location) && isMobile;
  const showSort = Boolean(sort) && isMobile;

  const types: Array<{ key: FilterType; label: string; icon: React.ReactNode; active: boolean }> = [
    ...(showSort ? [{ key: "sort" as const, label: "Sort", icon: <ArrowUpDown className="h-3.5 w-3.5" />, active: sortActive }] : []),
    { key: "status", label: "Status", icon: <SlidersHorizontal className="h-3.5 w-3.5" />, active: statusActive },
    ...(needsReply ? [{ key: "needsReply" as const, label: "Needs reply", icon: <MessageSquareDot className="h-3.5 w-3.5" />, active: needsReplyActive }] : []),
    ...(salesRep ? [{ key: "salesRep" as const, label: "Sales rep", icon: <UserRound className="h-3.5 w-3.5" />, active: salesRepActive }] : []),
    ...(onlineRep ? [{ key: "onlineRep" as const, label: "Online rep", icon: <Globe className="h-3.5 w-3.5" />, active: onlineRepActive }] : []),
    ...(handledBy ? [{ key: "handledBy" as const, label: "Handled by", icon: <Headset className="h-3.5 w-3.5" />, active: handledByActive }] : []),
    ...(customerArea ? [{ key: "customerArea" as const, label: "Customer area", icon: <MapPinned className="h-3.5 w-3.5" />, active: customerAreaActive }] : []),
    ...(stockLetter ? [{ key: "stockLetter" as const, label: "Stock number", icon: <Hash className="h-3.5 w-3.5" />, active: stockLetterActive }] : []),
    ...(leadType ? [{ key: "leadType" as const, label: "Lead type", icon: <ArrowLeftRight className="h-3.5 w-3.5" />, active: leadTypeActive }] : []),
    { key: "source", label: "Source", icon: <Tag className="h-3.5 w-3.5" />, active: Boolean(sourceFilter) },
    ...(showLocation ? [{ key: "location" as const, label: "Location", icon: <MapPin className="h-3.5 w-3.5" />, active: locationActive }] : []),
    { key: "date", label: "Date range", icon: <CalendarDays className="h-3.5 w-3.5" />, active: dateActive },
    ...(appointment ? [{ key: "appointment" as const, label: "Appointments", icon: <CalendarClock className="h-3.5 w-3.5" />, active: appointmentDateActive || bookedActive }] : []),
  ];
  const currentType = types.some((type) => type.key === activeType) ? activeType : "status";

  const clearAll = () => {
    onAllStatuses();
    if (myLeads && myLeads.bucket !== "open") myLeads.onBucket("open");
    onSource(null);
    onClearDate();
    if (leadTypeActive) leadType?.onChange(null);
    if (salesRepActive) salesRep?.onChange(null);
    if (onlineRepActive) onlineRep?.onChange(null);
    if (handledByActive) handledBy?.onChange(null);
    if (customerAreaActive) customerArea?.onChange(null);
    if (stockLetterActive) stockLetter?.onChange(null);
    if (needsReplyActive) needsReply?.onChange(false);
    if (showLocation && location?.value) location.onChange(null);
    if (sortActive && sort) sort.onChange(sort.defaultValue);
    if (appointmentDateActive || bookedActive) appointment?.onChange(EMPTY_APPOINTMENT_DATES);
  };

  const summary = [
    `Status: ${selectedLabel}`,
    needsReplyActive ? "Needs reply" : "",
    salesRepName ? `Sales rep: ${salesRepName}` : "",
    onlineRepName ? `Online rep: ${onlineRepName}` : "",
    handledByName ? `Handled by: ${handledByName}` : "",
    customerAreaActive ? `Area: ${customerAreaFilterLabel(customerArea?.value)}` : "",
    stockLetterActive ? `Stock: ${stockLetter?.value}` : "",
    leadTypeActive ? `Type: ${leadTypeLabel(leadType?.value)}` : "",
    sourceFilter ? `Source: ${sourceFilter}` : "",
    showLocation && locationLabel ? `Location: ${locationLabel}` : "",
    dateActive ? `Date: ${LEAD_DATE_PRESET_OPTIONS.find((item) => item.value === dateFilter.preset)?.label || "Custom"}` : "",
    appointmentDateActive && appointment ? `Appt: ${dayRangeLabel(appointment.value.appointmentFrom, appointment.value.appointmentTo)}` : "",
    bookedActive && appointment ? `Booked: ${dayRangeLabel(appointment.value.bookedFrom, appointment.value.bookedTo)}` : "",
    sortActive && sort ? `Sort: ${sort.options.find((option) => option.value === sort.value)?.label || sort.value}` : "",
  ].filter(Boolean).join(" · ");

  const handledByMembers = (handledBy?.members || []).filter((member) =>
    member.name.toLowerCase().includes(memberQuery.trim().toLowerCase()),
  );

  const options = (
    <section className="min-w-0">
      {currentType === "sort" && sort && (
        <>
          <SectionHeader title="Sort leads" />
          <div className="space-y-1">
            {sort.options.map((option) => (
              <OptionButton key={option.value} selected={sort.value === option.value} onClick={() => sort.onChange(option.value)}>
                {option.label}
              </OptionButton>
            ))}
          </div>
        </>
      )}

      {currentType === "status" && myLeads && (
        <MyLeadsStatusOptions
          control={myLeads}
          statusFilter={statusFilter}
          onStatus={onStatus}
          onInboundCalls={onInboundCalls}
          active={statusActive}
        />
      )}

      {currentType === "status" && !myLeads && (
        <>
          <SectionHeader title="Status" onClear={statusActive || activeCategory ? onAllStatuses : null} />
          <div className="mb-3 space-y-1">
            <OptionButton selected={!statusFilter && !activeCategory} onClick={onAllStatuses}>All statuses</OptionButton>
            <OptionButton selected={statusFilter === "Inbound Calls"} onClick={onInboundCalls}>Inbound Calls</OptionButton>
          </div>
          <div className="space-y-3">
            <div className="space-y-1">
              {LEAD_LIST_CATEGORY_ORDER.map((category) => (
                <OptionButton
                  key={category}
                  selected={activeCategory === category && !statusFilter}
                  onClick={() => onCategory(category)}
                  count={categoryCounts[category] || 0}
                >
                  {LEAD_STATUS_CATEGORY_LABEL[category]}
                </OptionButton>
              ))}
            </div>
            {activeCategory && showExactStatuses ? (
              <div className="space-y-1 border-t pt-3" style={{ borderColor: "var(--border-1)" }}>
                <p className="px-1 text-[11px] font-semibold" style={{ color: "var(--text-tertiary)" }}>
                  Narrow {LEAD_STATUS_CATEGORY_LABEL[activeCategory]} to one status
                </p>
                {statusOptions.map((status) => (
                  <OptionButton
                    key={status}
                    selected={statusFilter === status}
                    onClick={() => onStatus(status)}
                    count={statusCounts[status] || 0}
                  >
                    {getLeadStatusStyle(status).label}
                  </OptionButton>
                ))}
              </div>
            ) : (
              !activeCategory && (
                <p className="px-1 text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                  Choose a group to see all of its leads, then narrow it to one status if you need to.
                </p>
              )
            )}
          </div>
        </>
      )}

      {currentType === "salesRep" && salesRep && (
        <RepFilterOptions
          title="Sales rep"
          emptyHint="Leads with no sales rep yet."
          control={salesRep}
          query={memberQuery}
          onQuery={setMemberQuery}
          testId="lead-filter-sales-rep-options"
        />
      )}

      {currentType === "onlineRep" && onlineRep && (
        <RepFilterOptions
          title="Online rep"
          emptyHint="Leads with no online rep yet."
          control={onlineRep}
          query={memberQuery}
          onQuery={setMemberQuery}
          testId="lead-filter-online-rep-options"
        />
      )}

      {currentType === "handledBy" && handledBy && (
        <>
          <SectionHeader title="Handled by" onClear={handledByActive ? () => handledBy.onChange(null) : null} />
          <p className="mb-2 px-1 text-[12px] leading-snug" style={{ color: "var(--text-tertiary)" }}>
            Leads this person worked on: texts, calls, emails, chats, notes, status changes, taking over from the AI, or being assigned.
          </p>
          {handledBy.members.length > 8 && (
            <input
              value={memberQuery}
              onChange={(event) => setMemberQuery(event.target.value)}
              placeholder="Search team members"
              aria-label="Search team members"
              className="mb-2 h-9 w-full rounded-lg px-3 text-[13px] outline-none max-sm:h-11"
              style={{ background: "var(--input-bg)", border: "1px solid var(--input-border)", color: "var(--text-primary)" }}
            />
          )}
          <div className="space-y-1">
            <OptionButton selected={!handledBy.value} onClick={() => handledBy.onChange(null)}>Anyone</OptionButton>
            {handledBy.currentUserId && (
              <OptionButton selected={handledBy.value === handledBy.currentUserId} onClick={() => handledBy.onChange(handledBy.currentUserId)}>
                Me
              </OptionButton>
            )}
            {handledByMembers
              .filter((member) => member._id !== handledBy.currentUserId)
              .map((member) => (
                <OptionButton key={member._id} selected={handledBy.value === member._id} onClick={() => handledBy.onChange(member._id)}>
                  {member.name}
                </OptionButton>
              ))}
            {handledByMembers.length === 0 && memberQuery && (
              <p className="px-2.5 py-2 text-[12px]" style={{ color: "var(--text-tertiary)" }}>No team members match.</p>
            )}
          </div>
        </>
      )}

      {currentType === "customerArea" && customerArea && (
        <>
          <SectionHeader title="Customer area" onClear={customerAreaActive ? () => customerArea.onChange(null) : null} />
          <p className="mb-2 px-1 text-[12px] leading-snug" style={{ color: "var(--text-tertiary)" }}>
            Where the customer seems to be, from their address or their phone&apos;s area code.
          </p>
          <div className="space-y-1" data-testid="customer-area-options">
            <OptionButton selected={!customerArea.value} onClick={() => customerArea.onChange(null)}>All areas</OptionButton>
            {CUSTOMER_AREA_FILTER_OPTIONS.map((option) => (
              <OptionButton
                key={option.value}
                selected={customerArea.value === option.value}
                onClick={() => customerArea.onChange(customerArea.value === option.value ? null : option.value)}
              >
                <span className="block truncate">{option.label}</span>
                <span className="mt-0.5 block whitespace-normal text-[11px] font-normal leading-snug" style={{ color: "var(--text-tertiary)" }}>
                  {option.hint}
                </span>
              </OptionButton>
            ))}
          </div>
        </>
      )}

      {currentType === "stockLetter" && stockLetter && (
        <>
          <SectionHeader title="Stock number" onClear={stockLetterActive ? () => stockLetter.onChange(null) : null} />
          <p className="mb-2 px-1 text-[12px] leading-snug" style={{ color: "var(--text-tertiary)" }}>
            Leads whose car has a stock number that starts with this letter.
          </p>
          <div className="space-y-1" data-testid="stock-letter-options">
            <OptionButton selected={!stockLetter.value} onClick={() => stockLetter.onChange(null)}>All stock numbers</OptionButton>
            {stockLetterOptions.map(([letter, count]) => (
              <OptionButton
                key={letter}
                selected={stockLetter.value === letter}
                onClick={() => stockLetter.onChange(stockLetter.value === letter ? null : letter)}
                count={count}
              >
                Starts with {letter}
              </OptionButton>
            ))}
            {stockLetterOptions.length === 0 && (
              <p className="px-2.5 py-2 text-[12px]" style={{ color: "var(--text-tertiary)" }}>No leads have a stock number yet.</p>
            )}
          </div>
        </>
      )}

      {currentType === "needsReply" && needsReply && (
        <>
          <SectionHeader title="Needs reply" onClear={needsReplyActive ? () => needsReply.onChange(false) : null} />
          <p className="mb-2 px-1 text-[12px] leading-snug" style={{ color: "var(--text-tertiary)" }}>
            Customers whose last text, email or web chat message has no answer yet.
          </p>
          <div className="space-y-1" data-testid="needs-reply-options">
            <OptionButton selected={!needsReply.value} onClick={() => needsReply.onChange(false)}>All leads</OptionButton>
            <OptionButton selected={needsReply.value} onClick={() => needsReply.onChange(!needsReply.value)}>
              <span className="block truncate">Waiting for a reply</span>
              <span className="mt-0.5 block whitespace-normal text-[11px] font-normal leading-snug" style={{ color: "var(--text-tertiary)" }}>
                Closed leads are left out.
              </span>
            </OptionButton>
          </div>
        </>
      )}

      {currentType === "leadType" && leadType && (
        <>
          <SectionHeader title="Lead type" onClear={leadTypeActive ? () => leadType.onChange(null) : null} />
          <div className="mb-3 space-y-1">
            <OptionButton selected={!leadType.value} onClick={() => leadType.onChange(null)}>All lead types</OptionButton>
          </div>
          <div className="space-y-3">
            {LEAD_TYPE_GROUPS.map((group) => (
              <div key={group.title} className="space-y-1 border-t pt-3" style={{ borderColor: "var(--border-1)" }} data-testid={`lead-type-group-${group.title.toLowerCase()}`}>
                <p className="px-1 text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>{group.title}</p>
                <p className="px-1 text-[11px]" style={{ color: "var(--text-tertiary)" }}>{group.hint}</p>
                {group.options.map((option) => (
                  <OptionButton
                    key={option.value}
                    selected={leadType.value === option.value}
                    onClick={() => leadType.onChange(leadType.value === option.value ? null : option.value)}
                    count={leadType.counts[option.value] ?? 0}
                  >
                    {option.label}
                  </OptionButton>
                ))}
              </div>
            ))}
          </div>
        </>
      )}

      {currentType === "source" && (
        <>
          <SectionHeader title="Lead Source" onClear={sourceFilter ? () => onSource(null) : null} />
          <div className="space-y-1">
            {[...REPORTABLE_LEAD_SOURCE_VALUES, UNMAPPED_LEAD_SOURCE_LABEL].map((source) => {
              const selected = sourceFilter === source;
              return (
                <OptionButton key={source} selected={selected} onClick={() => onSource(selected ? null : source)}>
                  {source}
                </OptionButton>
              );
            })}
          </div>
        </>
      )}

      {currentType === "location" && location && (
        <>
          <SectionHeader title="Location" onClear={locationActive ? () => location.onChange(null) : null} />
          <div className="space-y-1">
            {location.options.map((option) => (
              <OptionButton
                key={option.key || "all"}
                selected={location.value === option.key}
                onClick={() => location.onChange(option.key)}
                count={option.key ? location.counts[option.key] : undefined}
              >
                {option.label}
              </OptionButton>
            ))}
          </div>
        </>
      )}

      {currentType === "date" && (
        <>
          <SectionHeader title={campaignDates ? "Campaign sent" : "Lead entered CRM"} onClear={dateActive ? onClearDate : null} />
          <div className="space-y-1">
            {LEAD_DATE_PRESET_OPTIONS.map((option) => (
              <OptionButton key={option.value} selected={dateFilter.preset === option.value} onClick={() => onDatePreset(option.value)}>
                {option.label}
              </OptionButton>
            ))}
          </div>
          {dateFilter.preset === "custom" && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <label className="min-w-0 text-[11px] font-semibold" style={{ color: "var(--text-tertiary)" }}>
                From
                <input
                  type="date"
                  value={dateFilter.from}
                  max={dateFilter.to || undefined}
                  onChange={(event) => onCustomDateChange({ from: event.target.value, to: dateFilter.to })}
                  className="mt-1 h-9 w-full rounded-lg px-2 text-[13px] outline-none max-sm:h-11"
                  style={{ background: "var(--input-bg)", border: "1px solid var(--input-border)", color: "var(--text-primary)" }}
                />
              </label>
              <label className="min-w-0 text-[11px] font-semibold" style={{ color: "var(--text-tertiary)" }}>
                To
                <input
                  type="date"
                  value={dateFilter.to}
                  min={dateFilter.from || undefined}
                  onChange={(event) => onCustomDateChange({ from: dateFilter.from, to: event.target.value })}
                  className="mt-1 h-9 w-full rounded-lg px-2 text-[13px] outline-none max-sm:h-11"
                  style={{ background: "var(--input-bg)", border: "1px solid var(--input-border)", color: "var(--text-primary)" }}
                />
              </label>
              {customRangeInvalid && (
                <p className="sm:col-span-2 text-[11px]" style={{ color: "var(--danger, #ef4444)" }}>
                  Start date must be before the end date.
                </p>
              )}
            </div>
          )}
        </>
      )}

      {currentType === "appointment" && appointment && (
        <div data-testid="lead-filter-appointment-options">
          <SectionHeader
            title="Appointment date"
            onClear={appointmentDateActive ? () => appointment.onChange({ ...appointment.value, appointmentFrom: "", appointmentTo: "" }) : null}
          />
          <p className="mb-2 px-1 text-[12px] leading-snug" style={{ color: "var(--text-tertiary)" }}>
            When the customer is coming in.
          </p>
          <DayRangeInputs
            from={appointment.value.appointmentFrom}
            to={appointment.value.appointmentTo}
            onChange={(range) => appointment.onChange({ ...appointment.value, appointmentFrom: range.from, appointmentTo: range.to })}
            testId="lead-filter-appt"
          />
          <div className="mt-4 border-t pt-3" style={{ borderColor: "var(--border-1)" }}>
            <SectionHeader
              title="Booked on"
              onClear={bookedActive ? () => appointment.onChange({ ...appointment.value, bookedFrom: "", bookedTo: "" }) : null}
            />
            <p className="mb-2 px-1 text-[12px] leading-snug" style={{ color: "var(--text-tertiary)" }}>
              The day the appointment was made.
            </p>
            <DayRangeInputs
              from={appointment.value.bookedFrom}
              to={appointment.value.bookedTo}
              onChange={(range) => appointment.onChange({ ...appointment.value, bookedFrom: range.from, bookedTo: range.to })}
              testId="lead-filter-booked"
            />
          </div>
          <p className="mt-3 px-1 text-[11px] leading-snug" style={{ color: "var(--text-tertiary)" }}>
            Cancelled appointments are left out. Days are in Denver time.
          </p>
        </div>
      )}
    </section>
  );

  const typeButtons = (compact: boolean) => (
    <div className={compact ? "flex flex-wrap gap-1.5" : "space-y-1"} role={compact ? "tablist" : undefined} aria-label={compact ? "Filter type" : undefined}>
      {types.map((type) => {
        const selected = currentType === type.key;
        return (
          <button
            key={type.key}
            type="button"
            role={compact ? "tab" : undefined}
            aria-selected={compact ? selected : undefined}
            onClick={() => {
              if (type.key !== currentType) setMemberQuery("");
              setActiveType(type.key);
            }}
            data-testid={`lead-filter-type-${type.key}`}
            className={cn(
              compact
                ? "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold"
                : cn(optionClass, selected ? "ring-1" : ""),
            )}
            style={{
              background: selected ? "var(--accent-muted)" : "transparent",
              color: selected ? "var(--accent-text)" : "var(--text-secondary)",
              borderColor: compact ? (selected ? "transparent" : "var(--border-1)") : undefined,
            }}
          >
            {type.icon}
            <span className={compact ? "" : "min-w-0 flex-1 truncate"}>{type.label}</span>
            {type.active && (
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: "var(--accent)" }} aria-label="active" />
            )}
          </button>
        );
      })}
    </div>
  );

  const trigger = (
    <button
      type="button"
      className="flex h-9 min-w-0 items-center justify-between gap-2 rounded-lg px-3 text-[12px] font-semibold outline-none transition max-sm:h-10 sm:h-10 sm:text-[13px]"
      style={{
        background: activeCount > 0 ? "var(--accent-muted)" : "var(--input-bg)",
        border: "1px solid var(--input-border)",
        color: activeCount > 0 ? "var(--accent-text)" : "var(--text-primary)",
      }}
      aria-label="Open lead filters"
    >
      <span className="flex min-w-0 items-center gap-2">
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">Filters</span>
        {activeCount > 0 && (
          <span className="rounded-full px-1.5 text-[10px] leading-4" style={{ background: "var(--bg-elevated)", color: "var(--accent-text)" }}>
            {activeCount}
          </span>
        )}
      </span>
      <ChevronDown className="h-3.5 w-3.5 shrink-0 max-sm:hidden" style={{ color: "var(--text-tertiary)" }} />
    </button>
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent side="bottom" className="max-h-[88dvh] gap-0 overflow-hidden rounded-t-2xl border-0 p-0">
          <div
            className="ss4 flex max-h-[88dvh] min-h-0 flex-col"
            data-theme={theme}
            style={{ background: "var(--bg-elevated)", color: "var(--text-primary)" }}
          >
            <SheetHeader className="shrink-0 border-b px-4 py-3" style={{ borderColor: "var(--border-1)" }}>
              <SheetTitle className="text-[15px]" style={{ color: "var(--text-primary)" }}>Filters</SheetTitle>
              <SheetDescription className="truncate text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                {summary}
              </SheetDescription>
            </SheetHeader>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
              {typeButtons(true)}
              <div className="mt-3">{options}</div>
            </div>
            <div className="flex shrink-0 gap-2 border-t px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" style={{ borderColor: "var(--border-1)" }}>
              <button
                type="button"
                onClick={clearAll}
                disabled={activeCount === 0}
                className="h-11 flex-1 rounded-lg border text-[13px] font-semibold disabled:opacity-40"
                style={{ borderColor: "var(--border-1)", color: "var(--text-secondary)" }}
              >
                Clear all
              </button>
              <SheetClose asChild>
                <button
                  type="button"
                  className="h-11 flex-1 rounded-lg text-[13px] font-semibold text-white"
                  style={{ background: "var(--accent)" }}
                >
                  Done
                </button>
              </SheetClose>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="start"
        className="z-200 w-[min(26rem,calc(100vw-1rem))] p-0"
        sideOffset={6}
        collisionPadding={12}
      >
        <div
          className="max-h-[min(var(--radix-popover-content-available-height),34rem)] overflow-y-auto rounded-xl border p-3 shadow-xl"
          style={{
            background: "var(--bg-elevated)",
            borderColor: "var(--border-1)",
            color: "var(--text-primary)",
          }}
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12px] font-bold uppercase tracking-wide" style={{ color: "var(--text-secondary)" }}>
                Filters
              </p>
              <p className="truncate text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                {summary}
              </p>
            </div>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={clearAll}
                className="shrink-0 text-[11px] font-semibold"
                style={{ color: "var(--accent-text)" }}
              >
                Clear all
              </button>
            )}
          </div>

          <div className="grid gap-3 md:grid-cols-[0.9fr_1.1fr]">
            <section className="min-w-0">
              <p className="mb-1.5 text-[11px] font-semibold" style={{ color: "var(--text-tertiary)" }}>
                Filter type
              </p>
              {typeButtons(false)}
            </section>
            {options}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
