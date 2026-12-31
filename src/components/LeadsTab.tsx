"use client";

import * as React from "react"
import {
  ALargeSmall,
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  CheckSquare,
  CircleDollarSign,
  ChevronDown,
  CreditCard,
  ExternalLink,
  Inbox,
  ListChecks,
  Mail,
  MessageSquare,
  MessageSquareDot,
  CircleDot,
  Moon,
  MoreHorizontal,
  Plus,
  Loader2,
  RefreshCw,
  Search,
  Sun,
  UserX,
  X,
} from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { useEmbedMode } from "@/components/layout/useEmbedMode"
import { LEAD_INBOX_SCOPE, useLeads, useLeadStatusCounts, useLeadLocationCounts, useLeadTypeCounts, useLeadStockCounts, useAssignedNewCount, useNeedsReplyCount, useLeadMentionCount, useCompleteLeadMentions, Lead, type SplitRep, type LeadMentionItem, type LeadMentionStatus } from "@/hooks/useLeads"
import { isCampaignLeadType, leadTypeLabel } from "@/lib/leadType"
import { customerAreaFilterLabel } from "@/lib/customerArea"
import { needsReplyCountLabel } from "@/lib/needsReply"
import { ACTIVE_CALLS_KEY, useActiveCalls } from "@/hooks/useActiveCalls"
import { DialPadDialog } from "@/components/communications/DialPadDialog"
import { useQueryClient } from "@tanstack/react-query"
import { initializeSocket, onSocketChange } from "@/lib/socket.client"
import { toast } from "sonner"
import { useSuprahPaySettings } from "@/hooks/useSuprahPay"
import { formatCurrency } from "@/lib/suprahpay-money"
import { PAYMENT_PURPOSES } from "@/lib/payment-purpose"
import { PHONE_FORMAT_HELP, paymentContactProblem, paymentLinkGoesTo, paymentPhoneProblem, tidyPaymentPhone } from "@/lib/payment-request"
import { useAiOperatingModes } from "@/hooks/useAiOperatingModes"
import { useAiAgentIdentity } from "@/hooks/useAiAgentIdentity"
import { useTeamMembers } from "@/hooks/useTeamPulse"
import { useRepSlots } from "@/hooks/useRepSlots"
import { useIsMobile } from "@/hooks/use-mobile"
import { useAuth } from "@/providers/AuthProvider"
import { apiClient } from "@/lib/api-client"
import { ShippingQuoteModal } from "@/components/shipping-quote-modal"
import { Vehicle } from "@/types/inventory"
import { useTheme } from "@/context/ThemeContext"
import { injectLeadDetailsPanelStyles, injectSS4Styles } from "@/lib/ss4-styles"
import { ConversationWorkspace } from "@/components/conversation-workspace/ConversationWorkspace"
import { injectConversationWorkspaceStyles } from "@/components/conversation-workspace/workspace-styles"
import { cn, decodeHtmlEntities } from "@/lib/utils"
import type { CreatePaymentData } from "@/types/billing"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  DEFAULT_SUPRASPACE_MESSAGE_TEXT_SIZE,
  getSupraSpaceMessageTextSizeOptions,
  isSupraSpaceMessageTextSize,
  type SupraSpaceMessageTextSize,
} from "@/lib/supraspace-message-text-size"

// Atomic & Modular Components
import { SyncStatus } from "./leads/atomic/SyncStatus";
import { ToastStack, Toast } from "./leads/atomic/ToastStack";
import { AiAgentStatusChip } from "./leads/AiAgentStatusChip";
import {
  LEAD_STATUS_CATEGORY_LABEL,
  LEAD_STATUS_CATEGORY_ORDER,
  LEAD_STATUS_CATEGORIES,
  MY_LEADS_CLOSED_STATUSES,
  NOT_A_LEAD_REASONS,
  NOT_A_LEAD_STATUS,
  NOT_A_LEAD_STATUSES,
  REASON_REQUIRED_STATUSES,
  TEST_LEAD_STATUS,
  getLeadStatusStyle,
  isContactRestrictedStatus,
  isNotALeadStatus,
  isTestLeadReason,
  isTestLeadStatus,
  notALeadReason,
  type LeadStatusCategory,
  type MyLeadsBucket,
} from "@/lib/leadStatus";
import { StatusReasonModal } from "./leads/StatusReasonModal";
import { fmtTimeMDT, todayStrMDT } from "@/lib/timezone";
import { LeadsList, LEADS_PAGE_SIZE_MAX } from "./leads/LeadsList";
import { MentionsList } from "./leads/MentionsList";
import { MyTasksList, useFollowUpCounts } from "./leads/MyTasksList";
import {
  EMPTY_APPOINTMENT_DATES,
  LEAD_DATE_PRESET_OPTIONS,
  LeadsFiltersPopover,
  UNASSIGNED_FILTER_VALUE,
  dayRangeLabel,
  repFilterLabel,
  type LeadAppointmentDatesValue,
  type LeadDateFilterValue,
  type LeadDatePreset,
} from "./leads/LeadsFiltersPopover";
import { LeadsActiveFilters, type LeadsActiveFilterChip } from "./leads/LeadsActiveFilters";
import { LimitedInboxHint } from "./leads/LimitedInboxHint";
import { LeadsLocationDropdown } from "./leads/LeadsLocationDropdown";
import { ConversationView } from "./leads/ConversationView";
import { LeadDetailsPanel } from "./leads/LeadDetailsPanel";
import { assigneeIdOf, useConfirmedAssign } from "./leads/useConfirmedAssign";
import { LeadActionBar } from "./leads/LeadActionBar";
import { ReplySection } from "./leads/ReplySection";
import { CreateAppointmentModal } from "@/components/CreateAppointmentModal";
import { AppointmentDetailsModal } from "@/components/AppointmentDetailsModal";
import { ReschedulePickerDialog } from "@/components/leads/ReschedulePickerDialog";
import { Appointment } from "@/types/appointment";
import { AddLeadModal } from "@/components/leads/AddLeadModal";
import { NewLeadMenu, type NewLeadAction } from "@/components/leads/NewLeadMenu";
import { BulkTextDialog } from "@/components/leads/BulkTextDialog";
import { ClosedLeadComposer } from "@/components/leads/ClosedLeadComposer";
import { LeadReviewDialog } from "@/components/leads/LeadReviewDialog";
import { LinkLeadDialog } from "@/components/leads/LinkLeadDialog";
import { MergeLeadDialog } from "@/components/leads/MergeLeadDialog";
import type { PickedLead } from "@/components/leads/LeadSearchPicker";
import {
  DELIVERY_LABELS,
  conversationItemsToNotes,
  conversationItemsToThread,
  fetchLeadConversation,
  laterStatus,
  liveThreadMessage,
  mergeThreadStatuses,
  olderTimelineEntries,
  prependTimelineEntries,
  type LeadConversationMeta,
  type TimelineNote,
} from "@/lib/api/leadConversation";
import { markLeadOpened } from "@/lib/api/leadHandlers";
import { getLeadReviewCount, type IntakeMode } from "@/lib/api/leadIntake";
import {
  RECIPIENT_CHANGED_CODE,
  SEND_IN_PROGRESS_CODE,
  SEND_UNCERTAIN_CODE,
  fetchLeadReplyOptions,
  formatSmsRecipient,
  newClientRequestId,
  noServerAnswerMessage,
  type ComposerChannel,
  type LeadReplyOptions,
} from "@/lib/api/leadComposer";
import {
  BulkReplyModal,
  BulkReplyRecipient,
} from "@/components/leads/BulkReplyModal";

// External Components
import { userErrorMessage } from "@/lib/user-error";
import { readableOptions } from "@/lib/readable-toast";
import { InboundCallsTab } from "@/components/inbound-calls/InboundCallsTab";
import { WorkspaceEmptyState } from "@/components/conversation-workspace/WorkspaceEmptyState";
import { resolveCustomerEmail, resolveReplyRecipientEmail } from "@/components/conversation-workspace/customer-email";
import { smsPhoneProblem } from "@/lib/smsPhone";
import { readSmsConsentBadge } from "@/lib/sms-consent";
import { prepareTextFiles } from "@/lib/textAttachments";
import { announceLeadShipmentsChanged } from "@/lib/lead-shipping";


// Constants
const LEADS_SOURCE_EMAIL = "leads@dealerscloud.com";
const DEFAULT_LEADS_PER_PAGE = 25;
const THREAD_POLL_INTERVAL_MS = 15_000;

type LeadNote = NonNullable<Lead["notes"]>[number];
type LeadDetails = {
  updatedAt?: string;
  fields: Pick<Lead, "parsedContent" | "comments" | "notes" | "statusHistory" | "aiSummary" | "smsConsent">;
};
const LEAD_DETAILS_KEPT = 20;

function leadDetails(lead: Lead): LeadDetails {
  return {
    updatedAt: lead.updatedAt,
    fields: {
      parsedContent: lead.parsedContent,
      comments: lead.comments,
      notes: lead.notes,
      statusHistory: lead.statusHistory,
      aiSummary: lead.aiSummary,
      smsConsent: lead.smsConsent,
    },
  };
}

function rememberLeadDetails(kept: Map<string, LeadDetails>, leadId: string, details: LeadDetails) {
  kept.delete(leadId);
  kept.set(leadId, details);
  if (kept.size > LEAD_DETAILS_KEPT) kept.delete(kept.keys().next().value as string);
}

function withLeadDetails(lead: Lead, details: LeadDetails | undefined, savedNotes: LeadNote[] = []) {
  const fields = details
    ? { ...details.fields, smsConsent: details.fields.smsConsent ?? lead.smsConsent }
    : undefined;
  const base = fields ? { ...lead, ...fields } : lead;
  const notes = Array.isArray(base.notes) ? base.notes : [];
  const pendingNotes = savedNotes.filter((note) => !notes.some((item) => String(item?._id) === String(note?._id)));
  return { lead: pendingNotes.length ? { ...base, notes: [...notes, ...pendingNotes] } : base, pendingNotes };
}

const LIVE_THREAD_REFRESH_DELAY_MS = 400;
const LEADS_LIVE_REFRESH_MS = 30_000;
const LIVE_LIST_REFRESH_DELAY_MS = 1_500;

type LiveLeadEvent = { leadId?: string; _id?: string; lead?: { _id?: string }; call?: { leadId?: string } };

const phoneTail = (value: unknown): string => String(value || "").replace(/\D/g, "").slice(-10);
const DRAFT_STORAGE_KEY = "crm-appointment-draft";

const isMongoObjectId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f\d]{24}$/i.test(value.trim());

/*
 * SMS-channel detection: a lead with any usable phone number is always an
 * SMS lead, even when it also has an email on file — matches the backend's
 * own channel-priority rule (phone always wins over email).
 */
const isSmsLead = (lead: Lead | null | undefined): boolean => {
  if (!lead) return false;
  const channel = String(lead.channel || "").toLowerCase();
  if (channel === "webchat") return false;
  if (channel === "sms" || channel === "phone") return true;
  return Boolean(lead.phone && lead.phone.replace(/\D/g, "").length >= 7);
};

const isWebchatLead = (lead: Lead | null | undefined): boolean =>
  String(lead?.channel || "").toLowerCase() === "webchat";

const NO_VALID_PHONE_MESSAGE =
  "This lead has no valid phone number, so a text can't be sent. Add a phone number in the contact details.";
const SMS_OPTED_OUT_MESSAGE =
  "This customer replied STOP, so texting is turned off. Texting turns back on only after they reply START.";
const PHONE_EXTENSION_MESSAGE =
  "This lead's phone number includes an extension or other characters, so a text can't be sent. Edit the phone number in the contact details so it only has the phone digits.";
const UNCONFIRMED_EMAIL_MESSAGE =
  "This lead only has the original sender address, which isn't confirmed as the customer's email. Add the customer's email in the contact details before replying.";
const NO_CUSTOMER_EMAIL_MESSAGE =
  "This lead has no customer email on file. Add the customer's email in the contact details before replying by email.";
const NO_REPLY_CHANNEL_MESSAGE =
  "This lead has no valid phone number or confirmed customer email, so a reply can't be sent. Add one in the contact details.";

type ReplyRoute = "webchat" | "sms" | "email";

interface ReplyState {
  route: ReplyRoute;
  reason: string | null;
  smsReason: string | null;
  emailReason: string | null;
  recipientEmail: string;
  recipientPhone: string;
}

const REFRESH_OPTION_CODES = new Set([
  RECIPIENT_CHANGED_CODE,
  "SMS_OPTED_OUT",
  "SMS_INVALID_DESTINATION",
  "CONTACT_RESTRICTED",
  "CONTACT_RESTRICTION_UNAVAILABLE",
  "lead_closed",
  "NO_CUSTOMER_EMAIL",
]);

const sendErrorCode = (data: unknown): string | undefined => {
  const payload = (data || {}) as { code?: unknown; errors?: Array<{ code?: unknown }> };
  const listed = Array.isArray(payload.errors)
    ? payload.errors.find((item) => typeof item?.code === "string")?.code
    : undefined;
  if (typeof listed === "string") return listed;
  return typeof payload.code === "string" ? payload.code : undefined;
};

interface WebchatContactPolicy {
  restricted: boolean;
  lookupUnavailable: boolean;
  restrictedSince: string | null;
  windowMinutes: number;
}

const WEBCHAT_DNC_CLOSED_MESSAGE =
  "This customer is marked Do Not Contact. You can reply in this chat only within 30 minutes of a new message from them.";
const WEBCHAT_DNC_UNAVAILABLE_MESSAGE =
  "We couldn't confirm this customer can be contacted, so replies are paused. Try again in a moment.";

function webchatReplyWindow(
  policy: WebchatContactPolicy | null | undefined,
  messages: Array<{ direction?: string; createdAt?: string }> | undefined,
  now: number,
): { reason: string | null; note: string | null } {
  if (!policy?.restricted) return { reason: null, note: null };
  if (policy.lookupUnavailable) return { reason: WEBCHAT_DNC_UNAVAILABLE_MESSAGE, note: null };
  const latestInbound = (messages || [])
    .filter((message) => message?.direction === "inbound" && message?.createdAt)
    .map((message) => new Date(message.createdAt as string).getTime())
    .filter((time) => !Number.isNaN(time))
    .reduce((latest, time) => Math.max(latest, time), 0);
  const restrictedSince = policy.restrictedSince ? new Date(policy.restrictedSince).getTime() : null;
  const windowEnds = latestInbound + policy.windowMinutes * 60 * 1000;
  if (!latestInbound || restrictedSince === null || latestInbound <= restrictedSince || windowEnds <= now) {
    return { reason: WEBCHAT_DNC_CLOSED_MESSAGE, note: null };
  }
  return {
    reason: null,
    note: `This customer is marked Do Not Contact. You can reply here until ${fmtTimeMDT(new Date(windowEnds))}, only about what they asked. Don't offer to call, text, or email them.`,
  };
}

const isEmailLead = (lead: Lead | null | undefined): boolean => {
  if (!lead) return false;
  if (isWebchatLead(lead) || isSmsLead(lead)) return false;
  return Boolean(lead.email);
};

type LeadSortOption = "latest_activity" | "customer_activity" | "oldest" | "waiting_longest" | "last_attempt";

const LEAD_SORT_STORAGE_KEY = "crm-leads-sort-activity";
const LEAD_TEXT_SIZE_STORAGE_KEY = "crm-leads-text-size";
const LEAD_PAGE_SIZE_STORAGE_KEY = "crm-leads-page-size";
const LEAD_TEXT_SIZE_OPTIONS = getSupraSpaceMessageTextSizeOptions();
const DEFAULT_LEAD_SORT: LeadSortOption = "customer_activity";
const LEAD_SORT_OPTIONS: Array<{ value: LeadSortOption; label: string }> = [
  { value: "latest_activity", label: "Recent" },
  { value: "customer_activity", label: "Newest" },
  { value: "oldest", label: "Oldest first" },
  { value: "waiting_longest", label: "Longest waiting" },
  { value: "last_attempt", label: "Last attempt" },
];
type LeadsViewportMode = "narrow" | "compact" | "wide";

/** leadId: the lead it's sent from, so One Room shows it in that customer's chat (2026-12-08). */
type LeadPaymentForm = CreatePaymentData & { customerPhone?: string; purpose?: string; taxRate?: string; leadId?: string };

const EMPTY_PAYMENT_FORM: LeadPaymentForm = {
  customerName: "",
  customerEmail: "",
  customerPhone: "",
  amount: 0,
  description: "",
  dueDate: "",
  notes: "",
  purpose: "other",
  taxRate: "",
};

/**
 * Request Payment's tax (2026-11-23, decision B7): starts at the dealership's
 * default sales tax and staff can change it, 0 included. Empty sends nothing,
 * so the server uses the default. Returns null when what's typed isn't 0–100.
 */
function leadPaymentTax(form: LeadPaymentForm): { rate: number | undefined; tax: number; total: number } | null {
  const typed = (form.taxRate ?? "").trim();
  const rate = typed === "" ? undefined : Number(typed);
  if (rate !== undefined && (!Number.isFinite(rate) || rate < 0 || rate > 100)) return null;
  const amount = Number(form.amount) > 0 ? Number(form.amount) : 0;
  const tax = Math.round(amount * (rate ?? 0)) / 100;
  return { rate, tax, total: Math.round((amount + tax) * 100) / 100 };
}

const resolveLeadDateFilterRange = (
  filter: LeadDateFilterValue,
): { from: string | null; to: string | null } => {
  const today = todayStrMDT();
  switch (filter.preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const value = todayStrMDT(-1);
      return { from: value, to: value };
    }
    case "last7":
      return { from: todayStrMDT(-6), to: today };
    case "last30":
      return { from: todayStrMDT(-29), to: today };
    case "thisMonth":
      return { from: `${today.slice(0, 8)}01`, to: today };
    case "custom":
      return {
        from: filter.from || null,
        to: filter.to || null,
      };
    case "all":
    default:
      return { from: null, to: null };
  }
};

export interface LeadsTabPendingNav {
  leadId?: string;
  leadSearch?: string;
}

const LEAD_ID_PATTERN = /^[a-f0-9]{24}$/i;

function LeadLinkWatcher({ onChange }: { onChange: (search: string) => void }) {
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const firstRef = React.useRef(true);
  React.useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    onChange(search);
  }, [search, onChange]);
  return null;
}

export function LeadsTab({
  pendingNav,
  onNavConsumed,
}: {
  pendingNav?: LeadsTabPendingNav | null;
  onNavConsumed?: () => void;
} = {}) {
  const { getToken, userId: currentUserId } = useAuth();
  const aiAgentIdentity = useAiAgentIdentity();
  const { theme, toggleTheme } = useTheme();

  // Load the base styles first, then the Leads workspace overrides.
  React.useEffect(() => {
    injectSS4Styles();
    injectLeadDetailsPanelStyles();
    injectConversationWorkspaceStyles();
  }, []);

  // -- Filters & Pagination --
  const [statusFilter, setStatusFilter] = React.useState<string | null>(null);
  const [activeStatusCategory, setActiveStatusCategory] = React.useState<LeadStatusCategory | null>(null);
  const [sortBy, setSortBy] = React.useState<LeadSortOption>(DEFAULT_LEAD_SORT);
  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LEAD_SORT_STORAGE_KEY);
      if (saved === "latest_activity" || saved === "oldest" || saved === "waiting_longest" || saved === "last_attempt") setSortBy(saved);
    } catch {}
  }, []);
  React.useEffect(() => {
    try {
      window.localStorage.setItem(LEAD_SORT_STORAGE_KEY, sortBy);
    } catch {}
  }, [sortBy]);
  const [leadTextSize, setLeadTextSize] = React.useState<SupraSpaceMessageTextSize>(DEFAULT_SUPRASPACE_MESSAGE_TEXT_SIZE);
  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LEAD_TEXT_SIZE_STORAGE_KEY);
      if (isSupraSpaceMessageTextSize(saved)) setLeadTextSize(saved);
    } catch {}
  }, []);
  const changeLeadTextSize = React.useCallback((value: string) => {
    if (!isSupraSpaceMessageTextSize(value)) return;
    setLeadTextSize(value);
    try {
      window.localStorage.setItem(LEAD_TEXT_SIZE_STORAGE_KEY, value);
    } catch {}
  }, []);
  React.useEffect(() => {
    window.dispatchEvent(new Event("crm-leads:text-size"));
  }, [leadTextSize]);
  const leadTextScale = LEAD_TEXT_SIZE_OPTIONS.find((option) => option.value === leadTextSize)?.scale ?? 1;
  const [searchQuery, setSearchQuery] = React.useState("");
  const [currentPage, setCurrentPage] = React.useState(1);
  const currentPageRef = React.useRef(currentPage);
  React.useEffect(() => {
    currentPageRef.current = currentPage;
  }, [currentPage]);
  const [leadsPerPage, setLeadsPerPage] = React.useState(DEFAULT_LEADS_PER_PAGE);
  React.useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(LEAD_PAGE_SIZE_STORAGE_KEY));
      if (Number.isInteger(saved) && saved >= 1 && saved <= LEADS_PAGE_SIZE_MAX) setLeadsPerPage(saved);
    } catch {}
  }, []);
  const changeLeadsPerPage = React.useCallback((value: number) => {
    if (!Number.isFinite(value)) return;
    const next = Math.min(LEADS_PAGE_SIZE_MAX, Math.max(1, Math.round(value)));
    setLeadsPerPage(next);
    try {
      window.localStorage.setItem(LEAD_PAGE_SIZE_STORAGE_KEY, String(next));
    } catch {}
  }, []);
  const [isChatHovered, setIsChatHovered] = React.useState(false);
  const [viewportMode, setViewportMode] =
    React.useState<LeadsViewportMode>("wide");
  const [isInboxSummaryExpanded, setIsInboxSummaryExpanded] =
    React.useState(false);

  const rootRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const inset = rootRef.current?.closest<HTMLElement>('[data-slot="sidebar-inset"]') || null;
    const updateViewportMode = () => {
      const reserved = inset ? parseFloat(window.getComputedStyle(inset).paddingRight) || 0 : 0;
      const width = window.innerWidth - reserved;

      if (width < 1024) {
        setViewportMode("narrow");
        return;
      }

      if (width < 1440) {
        setViewportMode("compact");
        return;
      }

      setViewportMode("wide");
    };

    updateViewportMode();
    window.addEventListener("resize", updateViewportMode);
    const observer = inset && typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateViewportMode) : null;
    if (inset) observer?.observe(inset);

    return () => {
      window.removeEventListener("resize", updateViewportMode);
      observer?.disconnect();
    };
  }, []);

  React.useEffect(() => {
    if (viewportMode === "narrow") {
      setIsInboxSummaryExpanded(false);
    }
  }, [viewportMode]);

  const [assignmentFilter, setAssignmentFilter] = React.useState<"mine" | "all">("all");
  const [inboxView, setInboxView] = React.useState<"leads" | "mentioned" | "others" | "tasks">("leads");
  const othersView = inboxView === "others";
  const [myLeadsBucket, setMyLeadsBucket] = React.useState<MyLeadsBucket>("open");
  const waitingBucketRef = React.useRef(false);
  const linkedSearchBucketRef = React.useRef(false);
  const myLeadsBucketRef = React.useRef(myLeadsBucket);
  React.useEffect(() => {
    myLeadsBucketRef.current = myLeadsBucket;
  }, [myLeadsBucket]);
  const myLeadsView = inboxView === "leads" && assignmentFilter === "mine";
  const statusCategory = myLeadsView ? null : activeStatusCategory;
  const [highlight, setHighlight] = React.useState<{ leadId: string; noteId: string; seq: number } | null>(null);
  const highlightSeqRef = React.useRef(0);
  const [selectedMention, setSelectedMention] = React.useState<{ id: string; leadId: string } | null>(null);
  const [mentionStatus, setMentionStatus] = React.useState<LeadMentionStatus>("new");
  const [mentionPage, setMentionPage] = React.useState(1);
  const [mentionSearch, setMentionSearch] = React.useState("");
  const pendingMentionCompleteRef = React.useRef<{ leadId: string; mentionId?: string; noteId?: string } | null>(null);
  const stayOnLeadIdRef = React.useRef<string | null>(null);
  const [salesRepFilter, setSalesRepFilter] = React.useState<string | null>(null);
  const [onlineRepFilter, setOnlineRepFilter] = React.useState<string | null>(null);
  const [handledByFilterId, setHandledByFilterId] = React.useState<string | null>(null);
  const [customerAreaFilter, setCustomerAreaFilter] = React.useState<string | null>(null);
  const [stockLetterFilter, setStockLetterFilter] = React.useState<string | null>(null);
  const [needsReplyFilter, setNeedsReplyFilter] = React.useState(false);
  const [noReplyBusyId, setNoReplyBusyId] = React.useState<string | null>(null);
  const isMobile = useIsMobile();
  const { data: teamMembers = [] } = useTeamMembers();
  const { mySlot, hasOnlineTeam, isOnlineRep } = useRepSlots();
  const salesMembers = React.useMemo(
    () => teamMembers.filter((member) => !isOnlineRep(member._id)),
    [teamMembers, isOnlineRep],
  );
  const onlineMembers = React.useMemo(
    () => teamMembers.filter((member) => isOnlineRep(member._id)),
    [teamMembers, isOnlineRep],
  );
  const [locationFilter, setLocationFilter] = React.useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = React.useState<string | null>(null);
  const [leadTypeFilter, setLeadTypeFilter] = React.useState<string | null>(null);
  const [dateFilter, setDateFilter] = React.useState<LeadDateFilterValue>({
    preset: "all",
    from: "",
    to: "",
  });
  const resolvedDateFilter = React.useMemo(
    () => resolveLeadDateFilterRange(dateFilter),
    [dateFilter],
  );
  const [appointmentDates, setAppointmentDates] = React.useState<LeadAppointmentDatesValue>(EMPTY_APPOINTMENT_DATES);

  const leadsQuery: NonNullable<Parameters<typeof useLeads>[0]> = {
    limit: leadsPerPage,
    search: searchQuery,
    status: othersView ? null : statusFilter,
    statusGroup: othersView
      ? "NotALead"
      : statusFilter
        ? null
        : statusCategory ?? (myLeadsBucket !== "all" ? myLeadsBucket : null),
    sortBy: othersView ? DEFAULT_LEAD_SORT : sortBy,
    assignedTo: othersView ? null : assignmentFilter === "mine" ? currentUserId : null,
    salesRep: othersView ? null : salesRepFilter,
    onlineRep: othersView ? null : onlineRepFilter,
    handledBy: othersView ? null : handledByFilterId,
    customerArea: othersView ? null : customerAreaFilter,
    stockLetter: othersView ? null : stockLetterFilter,
    needsReply: othersView ? false : needsReplyFilter,
    location: othersView ? null : locationFilter,
    source: othersView ? null : sourceFilter,
    leadType: othersView ? null : leadTypeFilter,
    dateFrom: othersView ? null : resolvedDateFilter.from,
    dateTo: othersView ? null : resolvedDateFilter.to,
    appointmentFrom: othersView ? null : appointmentDates.appointmentFrom || null,
    appointmentTo: othersView ? null : appointmentDates.appointmentTo || null,
    bookedFrom: othersView ? null : appointmentDates.bookedFrom || null,
    bookedTo: othersView ? null : appointmentDates.bookedTo || null,
    liveRefreshMs: LEADS_LIVE_REFRESH_MS,
    listScope: LEAD_INBOX_SCOPE,
  };
  const leadsQueryKey = JSON.stringify(leadsQuery);
  const [pagedQueryKey, setPagedQueryKey] = React.useState(leadsQueryKey);
  if (pagedQueryKey !== leadsQueryKey) {
    setPagedQueryKey(leadsQueryKey);
    if (currentPage !== 1) setCurrentPage(1);
  }

  const {
    leads,
    isLoading,
    isPlaceholderData,
    isError: leadsLoadFailed,
    total,
    page: shownLeadPage,
    pages: leadPages,
    updateLeadStatus,
    assignLead,
    setOnlineRep,
    markAsRead,
    addLeadNote,
    isAddingNote,
    refetch,
    sync,
    isSyncing: isWorkerSyncing,
    bulkReply,
    isBulkReplying,
  } = useLeads({ ...leadsQuery, page: currentPage });

  React.useEffect(() => {
    if (!isPlaceholderData && !leadsLoadFailed && currentPage > leadPages) setCurrentPage(leadPages);
  }, [currentPage, isPlaceholderData, leadsLoadFailed, leadPages]);

  const { counts: leadStatusCounts, isLoading: leadStatusCountsLoading } = useLeadStatusCounts(LEADS_LIVE_REFRESH_MS, { listScope: LEAD_INBOX_SCOPE });
  const { counts: myLeadStatusCounts } = useLeadStatusCounts(LEADS_LIVE_REFRESH_MS, { mine: true, enabled: myLeadsView });
  const { counts: leadLocationCounts } = useLeadLocationCounts(LEADS_LIVE_REFRESH_MS, LEAD_INBOX_SCOPE);
  const { counts: leadTypeCounts } = useLeadTypeCounts(LEADS_LIVE_REFRESH_MS, LEAD_INBOX_SCOPE);
  const { counts: leadStockCounts } = useLeadStockCounts(LEADS_LIVE_REFRESH_MS, LEAD_INBOX_SCOPE);
  const assignedLeads = useAssignedNewCount(Boolean(currentUserId), LEADS_LIVE_REFRESH_MS);
  const assignedNewCount = assignedLeads.count;
  const needsReplyCount = useNeedsReplyCount(Boolean(currentUserId), LEADS_LIVE_REFRESH_MS);
  const mentionCount = useLeadMentionCount(Boolean(currentUserId), LEADS_LIVE_REFRESH_MS);
  const followUpCounts = useFollowUpCounts(Boolean(currentUserId));
  const completeMentions = useCompleteLeadMentions();
  const completeMentionsRef = React.useRef(completeMentions);
  React.useEffect(() => {
    completeMentionsRef.current = completeMentions;
  }, [completeMentions]);
  const queryClient = useQueryClient();
  const activeCalls = useActiveCalls();
  const [liveUpdates, setLiveUpdates] = React.useState<boolean | null>(null);
  const [dialerOpen, setDialerOpen] = React.useState(false);
  const embedded = useEmbedMode();
  const [noteToggleRequest, setNoteToggleRequest] = React.useState(0);
  const [closedNoteRequest, setClosedNoteRequest] = React.useState(0);
  const [composerNoteMode, setComposerNoteMode] = React.useState(false);
  const handleComposerModeChange = React.useCallback((mode: "reply" | "note") => {
    setComposerNoteMode(mode === "note");
  }, []);
  const refreshLeadCounts = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["leads", "status-counts"] });
    void queryClient.invalidateQueries({ queryKey: ["leads", "assigned-new"] });
    void queryClient.invalidateQueries({ queryKey: ["leads", "location-counts"] });
    void queryClient.invalidateQueries({ queryKey: ["leads", "lead-type-counts"] });
  }, [queryClient]);

  const locationFilterTabs = React.useMemo(() => {
    const knownLocations = Object.keys(leadLocationCounts)
      .filter((key) => key !== "Unknown Location")
      .sort((a, b) => a.localeCompare(b));
    const tabs = [
      { key: null, label: "All Locations" },
      ...knownLocations.map((loc) => ({ key: loc, label: loc })),
    ];
    if (leadLocationCounts["Unknown Location"]) {
      tabs.push({ key: "Unknown Location", label: "Unknown Location" });
    }
    return tabs;
  }, [leadLocationCounts]);

  const newLeadsCount = Number(leadStatusCounts?.New) || 0;

  const inboxTabTotals = React.useMemo(() => {
    let open = 0;
    for (const [status, count] of Object.entries(leadStatusCounts || {})) {
      if (!isNotALeadStatus(status) && !MY_LEADS_CLOSED_STATUSES.includes(status)) open += Number(count) || 0;
    }
    const others = NOT_A_LEAD_STATUSES.reduce((sum, status) => sum + (Number(leadStatusCounts?.[status]) || 0), 0);
    return { open, others };
  }, [leadStatusCounts]);

  const categoryTabCounts = React.useMemo(() => {
    const totals: Record<string, number> = {};
    for (const category of LEAD_STATUS_CATEGORY_ORDER) {
      totals[category] = LEAD_STATUS_CATEGORIES[category].reduce(
        (sum, status) => sum + (leadStatusCounts?.[status] || 0),
        0,
      );
    }
    return totals;
  }, [leadStatusCounts]);

  const handleSourceFilterChange = React.useCallback((source: string | null) => {
    setSourceFilter(source);
    setCurrentPage(1);
  }, []);

  const handleDatePresetChange = React.useCallback((preset: LeadDatePreset) => {
    setDateFilter((current) => ({
      preset,
      from: preset === "custom" ? current.from : "",
      to: preset === "custom" ? current.to : "",
    }));
    setCurrentPage(1);
  }, []);

  const handleCustomDateChange = React.useCallback((range: { from: string; to: string }) => {
    if (range.from && range.to && range.from > range.to) return;
    setDateFilter({ preset: "custom", from: range.from, to: range.to });
    setCurrentPage(1);
  }, []);

  const handleClearDateFilter = React.useCallback(() => {
    setDateFilter({ preset: "all", from: "", to: "" });
    setCurrentPage(1);
  }, []);

  // -- Pending deep-link lead (from ?leadId= or ?leadSearch= URL param) --
  const [pendingLeadId, setPendingLeadId] = React.useState<string | null>(null);
  const combinedHopsRef = React.useRef(0);
  const [autoSelectOnSingleResult, setAutoSelectOnSingleResult] =
    React.useState(false);
  const autoSelectSearchRef = React.useRef<string | null>(null);
  const cancelAutoSelect = () => {
    autoSelectSearchRef.current = null;
    setAutoSelectOnSingleResult(false);
  };

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const leadId = params.get("leadId");
    const leadSearch = params.get("leadSearch");
    const urlLeadId = params.get("lead");
    const noteId = params.get("note");

    if (leadId || leadSearch) {
      const url = new URL(window.location.href);
      url.searchParams.delete("leadId");
      url.searchParams.delete("leadSearch");
      url.searchParams.delete("tab");
      url.searchParams.delete("note");
      const newSearch = url.searchParams.toString();
      window.history.replaceState(
        {},
        "",
        url.pathname + (newSearch ? `?${newSearch}` : ""),
      );
    }

    if (leadId) {
      setPendingLeadId(leadId);
      if (noteId) {
        highlightSeqRef.current += 1;
        setHighlight({ leadId, noteId, seq: highlightSeqRef.current });
        pendingMentionCompleteRef.current = { leadId, noteId };
        stayOnLeadIdRef.current = leadId;
      }
    } else if (leadSearch) {
      if (myLeadsBucketRef.current !== "all") linkedSearchBucketRef.current = true;
      setMyLeadsBucket("all");
      const decodedSearch = decodeURIComponent(leadSearch);
      setSearchQuery(decodedSearch);
      autoSelectSearchRef.current = decodedSearch;
      setAutoSelectOnSingleResult(true);
    } else if (urlLeadId) {
      setPendingLeadId(urlLeadId);
    }

    if (params.get("review") === "1") {
      const url = new URL(window.location.href);
      url.searchParams.delete("review");
      const remaining = url.searchParams.toString();
      window.history.replaceState({}, "", url.pathname + (remaining ? `?${remaining}` : ""));
      setReviewOpen(true);
    }
  }, []);

  // -- React to pendingNav prop (same-page navigation from CustomerCredentials) --
  React.useEffect(() => {
    if (!pendingNav) return;
    onNavConsumed?.();
    if (pendingNav.leadId) {
      setPendingLeadId(pendingNav.leadId);
    } else if (pendingNav.leadSearch) {
      if (myLeadsBucketRef.current !== "all") linkedSearchBucketRef.current = true;
      setMyLeadsBucket("all");
      setSearchQuery(pendingNav.leadSearch);
      autoSelectSearchRef.current = pendingNav.leadSearch;
      setAutoSelectOnSingleResult(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingNav]);

  // -- Local UI State --
  const [selectedLead, _setSelectedLead] = React.useState<Lead | null>(null);
  const [showLeadDetails, setShowLeadDetails] = React.useState(true);

  React.useEffect(() => {
    const pending = pendingMentionCompleteRef.current;
    if (!pending || !selectedLead || selectedLead._id !== pending.leadId) return;
    pendingMentionCompleteRef.current = null;
    void completeMentionsRef.current(pending.mentionId ? { mentionId: pending.mentionId } : { noteId: pending.noteId }).catch(() => undefined);
  }, [selectedLead]);

  const openLeadId = selectedLead?._id;
  React.useEffect(() => {
    if (!openLeadId) return;
    setHighlight((current) => (current && current.leadId !== openLeadId ? null : current));
  }, [openLeadId]);

  const scheduleFirstName = selectedLead?.firstName || "";
  const scheduleLastName = selectedLead?.lastName || "";
  const scheduleEmail = selectedLead?.email || "";
  const schedulePhone = selectedLead?.phone || "";
  const scheduleCustomer = React.useMemo(
    () => (openLeadId
      ? { firstName: scheduleFirstName, lastName: scheduleLastName, email: scheduleEmail, phone: schedulePhone }
      : undefined),
    [openLeadId, scheduleFirstName, scheduleLastName, scheduleEmail, schedulePhone],
  );

  /*
   * Match Suprah Space panel priority:
   * - Wide: list + conversation + details
   * - Compact with active lead: conversation + details
   * - Narrow with active lead: conversation first; details starts collapsed
   *
   * The user can still expand/collapse details after the automatic change.
   */
  React.useEffect(() => {
    if (!selectedLead) {
      setShowLeadDetails(false);
      return;
    }

    setShowLeadDetails(viewportMode !== "narrow");
  }, [selectedLead?._id, viewportMode]);

  const historyLeadRef = React.useRef(false);
  const historyDetailsRef = React.useRef(false);
  const viewportModeRef = React.useRef(viewportMode);
  const [lastViewedLeadId, setLastViewedLeadId] = React.useState<string | null>(null);

  React.useEffect(() => {
    viewportModeRef.current = viewportMode;
  }, [viewportMode]);

  React.useEffect(() => {
    if (selectedLead?._id) setLastViewedLeadId(selectedLead._id);
  }, [selectedLead?._id]);

  React.useEffect(() => {
    const id = selectedLead?._id || null;
    if (!id && pendingLeadId) return;
    const url = new URL(window.location.href);
    const current = url.searchParams.get("lead");
    if (viewportMode === "wide") {
      if (id === current) return;
      if (id) url.searchParams.set("lead", id);
      else url.searchParams.delete("lead");
      url.searchParams.delete("panel");
      const rest = url.searchParams.toString();
      window.history.replaceState(null, "", url.pathname + (rest ? `?${rest}` : ""));
      return;
    }
    if (id && current !== id) {
      url.searchParams.set("lead", id);
      url.searchParams.delete("panel");
      const next = `${url.pathname}?${url.searchParams.toString()}`;
      if (current) {
        window.history.replaceState(null, "", next);
      } else {
        window.history.pushState(null, "", next);
        historyLeadRef.current = true;
      }
      historyDetailsRef.current = false;
      return;
    }
    if (!id && current) {
      const steps = (historyLeadRef.current ? 1 : 0) + (historyDetailsRef.current ? 1 : 0);
      historyLeadRef.current = false;
      historyDetailsRef.current = false;
      if (steps > 0) {
        window.history.go(-steps);
        return;
      }
      url.searchParams.delete("lead");
      url.searchParams.delete("panel");
      const rest = url.searchParams.toString();
      window.history.replaceState(null, "", url.pathname + (rest ? `?${rest}` : ""));
    }
  }, [selectedLead?._id, viewportMode, pendingLeadId]);

  React.useEffect(() => {
    if (viewportMode !== "narrow" || !selectedLead?._id) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("lead") !== selectedLead._id) return;
    const hasPanel = url.searchParams.get("panel") === "details";
    if (showLeadDetails && !hasPanel) {
      url.searchParams.set("panel", "details");
      window.history.pushState(null, "", `${url.pathname}?${url.searchParams.toString()}`);
      historyDetailsRef.current = true;
    } else if (!showLeadDetails && hasPanel) {
      if (historyDetailsRef.current) {
        historyDetailsRef.current = false;
        window.history.back();
      } else {
        url.searchParams.delete("panel");
        window.history.replaceState(null, "", `${url.pathname}?${url.searchParams.toString()}`);
      }
    }
  }, [showLeadDetails, selectedLead?._id, viewportMode]);

  React.useEffect(() => {
    const onPopState = () => {
      if (viewportModeRef.current === "wide") return;
      const params = new URLSearchParams(window.location.search);
      if (!params.get("lead")) {
        historyLeadRef.current = false;
        historyDetailsRef.current = false;
        _setSelectedLead((current) => (current ? null : current));
        return;
      }
      if (params.get("panel") !== "details") {
        historyDetailsRef.current = false;
        setShowLeadDetails(false);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const selectedLeadIdRef = React.useRef<string | null>(null);
  const pendingLeadIdRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    selectedLeadIdRef.current = selectedLead?._id || null;
  }, [selectedLead?._id]);
  React.useEffect(() => {
    pendingLeadIdRef.current = pendingLeadId;
  }, [pendingLeadId]);

  const handleUrlChange = React.useCallback((search: string) => {
    const params = new URLSearchParams(search);
    const linkedId = params.get("leadId");
    const linkedSearch = params.get("leadSearch");
    const linkedNote = params.get("note");
    if (linkedId || linkedSearch) {
      const url = new URL(window.location.href);
      url.searchParams.delete("leadId");
      url.searchParams.delete("leadSearch");
      url.searchParams.delete("tab");
      url.searchParams.delete("note");
      const sameLeadOnPhone = Boolean(linkedId) && !linkedNote && linkedId === selectedLeadIdRef.current && viewportModeRef.current === "narrow";
      if (sameLeadOnPhone) {
        const steps = historyDetailsRef.current ? 2 : 1;
        historyDetailsRef.current = false;
        setStatusFilter((current) => (current === "Inbound Calls" ? null : current));
        setShowLeadDetails(false);
        window.history.go(-steps);
        return;
      }
      const rest = url.searchParams.toString();
      window.history.replaceState(null, "", url.pathname + (rest ? `?${rest}` : ""));
      if (linkedId) {
        if (linkedNote) {
          highlightSeqRef.current += 1;
          setHighlight({ leadId: linkedId, noteId: linkedNote, seq: highlightSeqRef.current });
          pendingMentionCompleteRef.current = { leadId: linkedId, noteId: linkedNote };
          stayOnLeadIdRef.current = linkedId;
        }
        setStatusFilter((current) => (current === "Inbound Calls" ? null : current));
        if (linkedNote || linkedId !== selectedLeadIdRef.current) setPendingLeadId(linkedId);
      } else if (linkedSearch) {
        if (myLeadsBucketRef.current !== "all") linkedSearchBucketRef.current = true;
        setMyLeadsBucket("all");
        setSearchQuery(linkedSearch);
        autoSelectSearchRef.current = linkedSearch;
        setAutoSelectOnSingleResult(true);
      }
      return;
    }
    const urlLead = params.get("lead");
    if (urlLead && urlLead !== selectedLeadIdRef.current && urlLead !== pendingLeadIdRef.current) {
      setPendingLeadId(urlLead);
    }
  }, []);
  const [localIsSyncing, setLocalIsSyncing] = React.useState(false);
  const [centralConnected, setCentralConnected] = React.useState(false);
  const [centralStatusLoaded, setCentralStatusLoaded] = React.useState(false);
  const [centralEmail, setCentralEmail] = React.useState("");
  const [lastSyncTime, setLastSyncTime] = React.useState<Date | null>(null);

  const [replyDrafts, setReplyDrafts] = React.useState<Record<string, string>>({});
  const [subjectDrafts, setSubjectDrafts] = React.useState<Record<string, string>>({});
  const [smsOptOutByLead, setSmsOptOutByLead] = React.useState<Record<string, boolean>>({});
  const [webchatContactPolicy, setWebchatContactPolicy] = React.useState<Record<string, WebchatContactPolicy | null>>({});
  const [policyClock, setPolicyClock] = React.useState(() => Date.now());
  const [channelByLead, setChannelByLead] = React.useState<Record<string, ComposerChannel>>({});
  const [replyOptionsByLead, setReplyOptionsByLead] = React.useState<Record<string, LeadReplyOptions | null>>({});
  const [replyOptionsLoading, setReplyOptionsLoading] = React.useState<Record<string, boolean>>({});
  const [uncertainSendByDraft, setUncertainSendByDraft] = React.useState<Record<string, boolean>>({});
  const sendRequestIdsRef = React.useRef<Record<string, { id: string; signature: string }>>({});
  const sendingRef = React.useRef(false);
  const selectedLeadId = selectedLead?._id;
  const selectedReplyOptions = selectedLeadId ? replyOptionsByLead[selectedLeadId] : undefined;
  const directLeadSelected = Boolean(selectedLead) && !isWebchatLead(selectedLead);
  const activeChannel: ComposerChannel | "webchat" =
    !selectedLead || isWebchatLead(selectedLead)
      ? "webchat"
      : channelByLead[selectedLead._id] ||
        selectedReplyOptions?.defaultChannel ||
        (isSmsLead(selectedLead) ? "sms" : "email");
  const draftKey = selectedLeadId ? `${selectedLeadId}:${activeChannel}` : null;
  const replyMessage = draftKey ? replyDrafts[draftKey] ?? "" : "";

  const setLeadDraft = React.useCallback((key: string, value: string) => {
    setReplyDrafts((previous) => {
      if (value) return { ...previous, [key]: value };
      if (!(key in previous)) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  }, []);

  const setReplyMessage = React.useCallback(
    (value: string) => {
      if (draftKey) setLeadDraft(draftKey, value);
    },
    [draftKey, setLeadDraft],
  );

  const sendRequestIdFor = React.useCallback((key: string, parts: unknown[]) => {
    const signature = JSON.stringify(parts);
    const existing = sendRequestIdsRef.current[key];
    if (existing && existing.signature === signature) return existing.id;
    const id = newClientRequestId();
    sendRequestIdsRef.current[key] = { id, signature };
    return id;
  }, []);

  const clearSendRequest = React.useCallback((key: string) => {
    delete sendRequestIdsRef.current[key];
    setUncertainSendByDraft((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  }, []);

  const loadReplyOptions = React.useCallback(async (leadId: string) => {
    setReplyOptionsLoading((previous) => ({ ...previous, [leadId]: true }));
    try {
      const options = await fetchLeadReplyOptions(leadId);
      setReplyOptionsByLead((previous) => ({ ...previous, [leadId]: options || null }));
    } catch (error) {
      console.error("Failed to check reply options:", error);
      setReplyOptionsByLead((previous) => ({ ...previous, [leadId]: null }));
    } finally {
      setReplyOptionsLoading((previous) => ({ ...previous, [leadId]: false }));
    }
  }, []);

  const replyOptionsKey =
    selectedLead && !isWebchatLead(selectedLead)
      ? [selectedLead._id, selectedLead.status, selectedLead.phone, selectedLead.email].join("|")
      : null;

  React.useEffect(() => {
    if (!replyOptionsKey || !selectedLeadId) return;
    void loadReplyOptions(selectedLeadId);
  }, [replyOptionsKey, selectedLeadId, loadReplyOptions]);

  const replyState = React.useMemo<ReplyState>(() => {
    if (!selectedLead || isWebchatLead(selectedLead)) {
      return { route: "webchat", reason: null, smsReason: null, emailReason: null, recipientEmail: "", recipientPhone: "" };
    }
    const route: ReplyRoute = activeChannel === "email" ? "email" : "sms";
    const optedOut = Boolean(smsOptOutByLead[selectedLead._id]);
    const options = replyOptionsByLead[selectedLead._id];
    if (options && options.mode === "direct") {
      const smsReason = !options.sms.available
        ? options.sms.reason || NO_VALID_PHONE_MESSAGE
        : optedOut
          ? SMS_OPTED_OUT_MESSAGE
          : null;
      const emailReason = options.email.available ? null : options.email.reason || NO_CUSTOMER_EMAIL_MESSAGE;
      return {
        route,
        reason: route === "sms" ? smsReason : emailReason,
        smsReason,
        emailReason,
        recipientEmail: options.email.recipient || "",
        recipientPhone: options.sms.recipient || "",
      };
    }
    const recipientEmail = resolveReplyRecipientEmail(selectedLead);
    const emailReason = recipientEmail
      ? null
      : resolveCustomerEmail(selectedLead)
        ? UNCONFIRMED_EMAIL_MESSAGE
        : NO_CUSTOMER_EMAIL_MESSAGE;
    const phoneProblem = smsPhoneProblem(selectedLead.phone);
    const smsReason =
      phoneProblem === "extension"
        ? PHONE_EXTENSION_MESSAGE
        : phoneProblem
          ? recipientEmail
            ? NO_VALID_PHONE_MESSAGE
            : NO_REPLY_CHANNEL_MESSAGE
          : optedOut
            ? SMS_OPTED_OUT_MESSAGE
            : null;
    return {
      route,
      reason: route === "sms" ? smsReason : emailReason,
      smsReason,
      emailReason,
      recipientEmail,
      recipientPhone: phoneProblem ? "" : String(selectedLead.phone || ""),
    };
  }, [selectedLead, smsOptOutByLead, activeChannel, replyOptionsByLead]);

  const chooseReplyChannel = React.useCallback((leadId: string, channel: ComposerChannel) => {
    setChannelByLead((previous) => (previous[leadId] === channel ? previous : { ...previous, [leadId]: channel }));
  }, []);
  const lastTypingPingRef = React.useRef(0);

  const pingWebchatTyping = React.useCallback((lead: Lead | null) => {
    if (!lead || !isWebchatLead(lead)) return;
    const now = Date.now();
    if (now - lastTypingPingRef.current < 3000) return;
    lastTypingPingRef.current = now;
    void apiClient.post(`/api/crm/webchat/leads/${lead._id}/typing`, {}).catch(() => {});
  }, []);
  const [isSending, setIsSending] = React.useState(false);
  const [apptOpen, setApptOpen] = React.useState(false);
  const [apptPreset, setApptPreset] = React.useState<{ leadId: string; date: Date; time: string; shown: boolean } | null>(null);
  const [addLeadOpen, setAddLeadOpen] = React.useState(false);
  const [agreementLeadId, setAgreementLeadId] = React.useState<string | null>(null);
  const [newAction, setNewAction] = React.useState<NewLeadAction | null>(null);
  const [addLeadMode, setAddLeadMode] = React.useState<"scan" | "message">("scan");
  const [isLoadingReschedule, setIsLoadingReschedule] = React.useState(false);
  const [reschedulePickerOpen, setReschedulePickerOpen] = React.useState(false);
  const [rescheduleCandidates, setRescheduleCandidates] = React.useState<Appointment[]>([]);
  const [rescheduleTarget, setRescheduleTarget] = React.useState<Appointment | null>(null);
  const [doNotContactRemoval, setDoNotContactRemoval] = React.useState<{ status: string; lead: Lead } | null>(null);
  const [detailsStatusRequest, setDetailsStatusRequest] = React.useState<{ status: string; lead: Lead } | null>(null);
  const [contactReasonRequest, setContactReasonRequest] = React.useState<{ resolve: (reason: string | null) => void } | null>(null);
  const [rescheduleModalOpen, setRescheduleModalOpen] = React.useState(false);
  const [toasts, setToasts] = React.useState<Toast[]>([]);
  const [isClosed, setIsClosed] = React.useState(false);
  const [threads, setThreads] = React.useState<Record<string, any[]>>({});
  const [conversationMeta, setConversationMeta] = React.useState<Record<string, LeadConversationMeta & { status?: string }>>({});
  const [combinedNotes, setCombinedNotes] = React.useState<Record<string, TimelineNote[]>>({});
  const [threadLoadState, setThreadLoadState] = React.useState<Record<string, "loading" | "ready" | "error">>({});
  const [reviewOpen, setReviewOpen] = React.useState(false);
  const [reviewSummary, setReviewSummary] = React.useState<{ pending: number; canResolve: boolean; canMerge?: boolean; canCombine?: boolean; intakeMode: IntakeMode } | null>(null);
  const [linkLeadOpen, setLinkLeadOpen] = React.useState(false);
  const [mergeLeadOpen, setMergeLeadOpen] = React.useState(false);
  const [mergeInitialOther, setMergeInitialOther] = React.useState<PickedLead | null>(null);
  const refreshReviewSummary = React.useCallback(() => {
    getLeadReviewCount().then(setReviewSummary).catch(() => undefined);
  }, []);
  React.useEffect(() => {
    refreshReviewSummary();
    const intervalId = window.setInterval(refreshReviewSummary, 60000);
    return () => window.clearInterval(intervalId);
  }, [refreshReviewSummary]);
  const selectedWebchatPolicy = selectedLead && isWebchatLead(selectedLead) ? webchatContactPolicy[selectedLead._id] : null;
  const selectedWebchatMessages = selectedLead ? threads[selectedLead._id] : undefined;

  React.useEffect(() => {
    if (!selectedWebchatPolicy?.restricted) return;
    setPolicyClock(Date.now());
    const timer = window.setInterval(() => setPolicyClock(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [selectedWebchatPolicy]);

  const webchatWindow = React.useMemo(
    () => webchatReplyWindow(selectedWebchatPolicy, selectedWebchatMessages, policyClock),
    [selectedWebchatPolicy, selectedWebchatMessages, policyClock],
  );
  const replyUnavailableReason = replyState.reason || webchatWindow.reason;
  const selectedCombineTarget = selectedLead ? conversationMeta[selectedLead._id]?.combine?.combinedInto : undefined;
  const linkedChatTarget = selectedCombineTarget?.via === "link" && selectedCombineTarget.leadId
    ? { leadId: String(selectedCombineTarget.leadId), name: selectedCombineTarget.name || "" }
    : selectedLead?.combinedInto?.via === "link" && selectedLead.combinedInto.leadId
      ? { leadId: String(selectedLead.combinedInto.leadId), name: "" }
      : null;
  const [aiAgentStatus, setAiAgentStatus] = React.useState<
    Record<string, { paused: boolean; pausedBy?: string; autoPausedUntil?: string } | undefined>
  >({});
  const { data: aiModesData } = useAiOperatingModes(getToken);

  const toggleAiAgent = React.useCallback(
    async (lead: Lead | null) => {
      if (!lead) return;
      const isWebchat = isWebchatLead(lead);
      const isSms = isSmsLead(lead);
      const isEmail = !isWebchat && !isSms && isEmailLead(lead);
      if (!isWebchat && !isSms && !isEmail) return;

      const status = aiAgentStatus[lead._id];
      const isAutoPausedNow =
        Boolean(status?.autoPausedUntil) && new Date(status!.autoPausedUntil as string) > new Date();
      const currentlyPaused = Boolean(status?.paused) || isAutoPausedNow;
      const action = currentlyPaused ? "ai-resume" : "ai-pause";
      const url = isEmail
        ? `/api/leads/${lead._id}/${action}`
        : `${isWebchat ? "/api/crm/webchat" : "/api/crm/communications"}/leads/${lead._id}/${action}`;
      try {
        const res = await apiClient.post(url, {});
        const paused = Boolean(res.data?.data?.paused);
        setAiAgentStatus((previous) => ({ ...previous, [lead._id]: { paused } }));
      } catch (error) {
        console.error("Failed to toggle AI agent:", error);
        const message = userErrorMessage(error, currentlyPaused ? "turn the AI back on for this lead" : "pause the AI for this lead");
        toast.error(message, readableOptions("error", message));
      }
    },
    [aiAgentStatus],
  );


  const loadedThreadIdsRef = React.useRef<Set<string>>(new Set());
  const selectedLeadRef = React.useRef<Lead | null>(null);
  const fetchThreadRef = React.useRef<((lead: Lead) => Promise<void>) | null>(null);
  const refreshNeedsReplyRef = React.useRef<((leadId: string) => Promise<void>) | null>(null);
  const needsReplyTurnRef = React.useRef(0);
  const liveThreadRefreshTimerRef = React.useRef<number | null>(null);

  const leadsRef = React.useRef<Lead[]>([]);
  const listedSelectedIdRef = React.useRef<string | null>(null);
  const threadFetchSeqRef = React.useRef<Map<string, number>>(new Map());
  const olderCursorsRef = React.useRef<Map<string, string | null>>(new Map());
  const combineKeysRef = React.useRef<Map<string, string>>(new Map());
  const timelineGenRef = React.useRef<Map<string, number>>(new Map());
  const openedLeadIdsRef = React.useRef<Set<string>>(new Set());

  React.useEffect(() => {
    selectedLeadRef.current = selectedLead;
  }, [selectedLead]);

  React.useEffect(() => {
    leadsRef.current = leads;
  }, [leads]);

  const refreshSelectedNeedsReply = React.useCallback(
    async (leadId: string) => {
      const turn = ++needsReplyTurnRef.current;
      try {
        const token = await getToken();
        const response = await apiClient.get(`/api/leads/${leadId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const fresh = response.data?.data;
        if (!fresh?._id || turn !== needsReplyTurnRef.current) return;
        const since: string | null = fresh.needsReplySince ?? null;
        _setSelectedLead((current) =>
          current && current._id === leadId && (current.needsReplySince ?? null) !== since
            ? { ...current, needsReplySince: since }
            : current,
        );
      } catch {}
    },
    [getToken],
  );

  React.useEffect(() => {
    refreshNeedsReplyRef.current = refreshSelectedNeedsReply;
  }, [refreshSelectedNeedsReply]);

  const [highlightedLeadIds, setHighlightedLeadIds] = React.useState<
    Set<string>
  >(new Set());
  const [shippingOpen, setShippingOpen] = React.useState(false);
  const [paymentOpen, setPaymentOpen] = React.useState(false);
  const [isCreatingPayment, setIsCreatingPayment] = React.useState(false);
  // Why the last payment request failed, shown inside its window (a toast
  // would sit behind the window's backdrop).
  const [paymentError, setPaymentError] = React.useState<string | null>(null);
  const [paymentForm, setPaymentForm] =
    React.useState<LeadPaymentForm>(EMPTY_PAYMENT_FORM);
  const { data: suprahPay } = useSuprahPaySettings();

  // The shipping modal expects inventory-style Vehicle objects with an `id`.
  // A CRM lead usually stores only a partial vehicle snapshot, so normalize it
  // before passing it to the quote dropdown.
  const quoteVehicle = React.useMemo<Vehicle | null>(() => {
    const vehicle = selectedLead?.vehicle as any;
    if (!vehicle) return null;

    /*
     * CRM leads can contain either:
     * - a real MongoDB vehicle ID, or
     * - only a stock number such as "L22575".
     *
     * Never treat the stock number as the database vehicle ID. The backend
     * uses Vehicle.findById(), which only accepts a 24-character ObjectId.
     */
    const rawVehicleId =
      vehicle.vehicleId?._id ||
      vehicle.vehicleId ||
      vehicle.inventoryVehicleId?._id ||
      vehicle.inventoryVehicleId ||
      vehicle._id ||
      vehicle.id;

    const databaseVehicleId = isMongoObjectId(String(rawVehicleId || ""))
      ? String(rawVehicleId).trim()
      : undefined;

    // The modal still needs a stable value for its dropdown, even when this
    // lead only has a vehicle snapshot and no inventory database ID.
    const displayId =
      databaseVehicleId ||
      String(
        vehicle.stockNumber ||
        vehicle.stock ||
        `lead-vehicle-${selectedLead?._id || "unknown"}`,
      );

    return {
      ...vehicle,
      id: displayId,
      ...(databaseVehicleId ? { _id: databaseVehicleId } : {}),
      year: Number(vehicle.year) || new Date().getFullYear(),
      make: vehicle.make || "Unknown",
      model: vehicle.model || vehicle.modelName || "Vehicle",
      stockNumber: vehicle.stockNumber || vehicle.stock || "N/A",
      vin: vehicle.vin || vehicle.VIN || vehicle.vinNumber || "",
      location: vehicle.location || "Unknown Location",
      image: vehicle.image || vehicle.imageUrl || "",
      price: Number(vehicle.price) || 0,
    } as Vehicle;
  }, [selectedLead?._id, selectedLead?.vehicle]);

  const quoteVehicles = React.useMemo<Vehicle[]>(
    () => (quoteVehicle ? [quoteVehicle] : []),
    [quoteVehicle],
  );

  const router = useRouter();

  // -- Bulk reply: select mode + selection --
  const [selectMode, setSelectMode] = React.useState(false);
  const [selectedLeadIds, setSelectedLeadIds] = React.useState<Set<string>>(
    new Set(),
  );
  const [bulkModalOpen, setBulkModalOpen] = React.useState(false);

  // Group currently loaded leads by vehicle stock # to power the
  // "N other inquiries for this vehicle" nudge in the conversation view.
  const leadsByVehicleStock = React.useMemo(() => {
    const map = new Map<string, Lead[]>();
    for (const l of leads) {
      const stock = (l.vehicle as any)?.stock;
      if (!stock) continue;
      const arr = map.get(stock) || [];
      arr.push(l);
      map.set(stock, arr);
    }
    return map;
  }, [leads]);

  const toggleSelectMode = () => {
    setSelectMode((prev) => {
      if (prev) setSelectedLeadIds(new Set());
      return !prev;
    });
  };

  const toggleLeadSelected = (lead: Lead) => {
    setSelectedLeadIds((prev) => {
      const next = new Set(prev);
      if (next.has(lead._id)) next.delete(lead._id);
      else next.add(lead._id);
      return next;
    });
  };

  const seenLeadRecipientsRef = React.useRef(new Map<string, BulkReplyRecipient>());
  const bulkRecipients: BulkReplyRecipient[] = React.useMemo(() => {
    const seen = seenLeadRecipientsRef.current;
    for (const l of leads) {
      seen.set(l._id, {
        _id: l._id,
        firstName: l.firstName,
        lastName: l.lastName,
        email: l.email,
      });
    }
    return Array.from(selectedLeadIds)
      .map((id) => seen.get(id))
      .filter((recipient): recipient is BulkReplyRecipient => Boolean(recipient));
  }, [leads, selectedLeadIds]);

  const handleBulkSend = async (message: string) => {
    const leadIds = bulkRecipients.map((recipient) => recipient._id);
    try {
      const result = await bulkReply({ leadIds, message });
      addToast(
        result.failed.length === 0 ? "success" : "error",
        result.failed.length === 0
          ? `Reply sent to ${result.sent} customer${result.sent === 1 ? "" : "s"}`
          : `Sent to ${result.sent}, ${result.failed.length} failed`,
      );
      setBulkModalOpen(false);
      setSelectedLeadIds(new Set());
      setSelectMode(false);
    } catch {
      addToast("error", "Failed to send bulk reply");
    }
  };

  const openBulkReplyForSiblings = (
    vehicleStock: string,
    includeLeadId?: string,
  ) => {
    const siblings = leadsByVehicleStock.get(vehicleStock) || [];
    const ids = new Set(siblings.map((l) => l._id));
    if (includeLeadId) ids.add(includeLeadId);
    setSelectedLeadIds(ids);
    setBulkModalOpen(true);
  };

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const stored = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!stored) return;

    try {
      const draft = JSON.parse(stored) as any;
      const leadId = draft?.meta?.extraPayload?.leadId;
      if (draft?.resume && leadId) {
        setApptOpen(true);
        sessionStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({ ...draft, resume: false }),
        );
      }
    } catch {
      // ignore invalid draft
    }
  }, []);

  const savedNotesRef = React.useRef<Map<string, LeadNote[]>>(new Map());
  const leadDetailsRef = React.useRef<Map<string, LeadDetails>>(new Map());

  const showSavedNote = React.useCallback((leadId: string, saved: { data?: { note?: LeadNote } } | undefined) => {
    const note = saved?.data?.note;
    if (!note?._id) return;
    const pending = savedNotesRef.current.get(leadId) || [];
    if (!pending.some((item) => String(item?._id) === String(note._id))) {
      savedNotesRef.current.set(leadId, [...pending, note]);
    }
    _setSelectedLead((current) => {
      if (!current || current._id !== leadId) return current;
      const notes = Array.isArray(current.notes) ? current.notes : [];
      if (notes.some((item) => String(item?._id) === String(note._id))) return current;
      return { ...current, notes: [...notes, note] };
    });
  }, []);

  // 1. Reliability Sync: Keep selectedLead in sync with master leads list
  React.useEffect(() => {
    if (!selectedLead) return;
    const listed = leads.find((l) => l._id === selectedLead._id);
    if (!listed) {
      if (listedSelectedIdRef.current === selectedLead._id) {
        listedSelectedIdRef.current = null;
        void fetchThreadRef.current?.(selectedLead);
      }
      return;
    }
    listedSelectedIdRef.current = listed._id;
    const { lead: merged, pendingNotes } = withLeadDetails(
      listed,
      leadDetailsRef.current.get(listed._id),
      savedNotesRef.current.get(listed._id),
    );
    const updated =
      merged.smsConsent == null && selectedLead.smsConsent
        ? { ...merged, smsConsent: selectedLead.smsConsent }
        : merged;
    if (pendingNotes.length) savedNotesRef.current.set(listed._id, pendingNotes);
    else savedNotesRef.current.delete(listed._id);
    if (JSON.stringify(updated) !== JSON.stringify(selectedLead)) {
      _setSelectedLead(updated);
      if (updated.status === "Closed") setIsClosed(true);
      else if ((updated.status as string) !== "Closed") setIsClosed(false);
    }
  }, [leads, selectedLead]);

  const selectedLeadUpdatedAt = selectedLead?.updatedAt;
  React.useEffect(() => {
    if (!selectedLeadId) return;
    const kept = leadDetailsRef.current.get(selectedLeadId);
    const hasConsent = Boolean(
      readSmsConsentBadge(selectedLead?.smsConsent) || readSmsConsentBadge(kept?.fields.smsConsent),
    );
    if (
      hasConsent &&
      kept &&
      new Date(kept.updatedAt || 0).getTime() >= new Date(selectedLeadUpdatedAt || 0).getTime()
    ) return;
    let cancelled = false;
    void (async () => {
      try {
        const token = await getToken();
        const response = await apiClient.get(`/api/leads/${selectedLeadId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const fresh: Lead | undefined = response.data?.data;
        if (cancelled || fresh?._id !== selectedLeadId) return;
        const details = leadDetails(fresh);
        rememberLeadDetails(leadDetailsRef.current, selectedLeadId, details);
        _setSelectedLead((current) =>
          current && current._id === selectedLeadId
            ? withLeadDetails(current, details, savedNotesRef.current.get(selectedLeadId)).lead
            : current,
        );
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedLeadId, selectedLeadUpdatedAt, selectedLead?.smsConsent, getToken]);

  // 1b-ii. Auto-select if email search produces exactly one result
  React.useEffect(() => {
    if (!autoSelectOnSingleResult || isLoading || isPlaceholderData) return;
    if (searchQuery !== autoSelectSearchRef.current) return;
    autoSelectSearchRef.current = null;
    setAutoSelectOnSingleResult(false);
    if (leads.length !== 1) return;
    setSelectedLead(leads[0]); // eslint-disable-line react-hooks/exhaustive-deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leads, isLoading, isPlaceholderData, searchQuery, autoSelectOnSingleResult]);

  // 1b. Deep-link: fetch lead by ID directly, bypassing pagination
  React.useEffect(() => {
    if (!pendingLeadId) return;
    let cancelled = false;
    const failed = (title: string, description: string) => {
      combinedHopsRef.current = 0;
      if (pendingMentionCompleteRef.current?.leadId === pendingLeadId) pendingMentionCompleteRef.current = null;
      if (stayOnLeadIdRef.current === pendingLeadId) stayOnLeadIdRef.current = null;
      setHighlight((current) => (current && current.leadId === pendingLeadId ? null : current));
      setPendingLeadId(null);
      const url = new URL(window.location.href);
      if (url.searchParams.get("lead") === pendingLeadId) {
        url.searchParams.delete("lead");
        url.searchParams.delete("panel");
        const rest = url.searchParams.toString();
        window.history.replaceState(null, "", url.pathname + (rest ? `?${rest}` : ""));
      }
      toast.error(title, { description });
    };
    const notFound = () =>
      failed(
        "This conversation could not be opened",
        "The link may be old, the lead may have been removed, or it belongs to another dealership.",
      );
    (async () => {
      if (!LEAD_ID_PATTERN.test(pendingLeadId)) {
        notFound();
        return;
      }
      try {
        const token = await getToken();
        const res = await apiClient.get(`/api/leads/${pendingLeadId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (cancelled) return;
        const lead: Lead = res.data?.data;
        const survivor = lead?.combinedInto?.leadId ? String(lead.combinedInto.leadId) : "";
        const stayOnLead = stayOnLeadIdRef.current === pendingLeadId;
        stayOnLeadIdRef.current = null;
        if (survivor && survivor !== pendingLeadId && !stayOnLead && combinedHopsRef.current < 3) {
          combinedHopsRef.current += 1;
          if (lead?.combinedInto?.via === "link") {
            toast.info("This chat was added to the customer's lead", { description: "Opening that lead." });
          } else {
            toast.info("This lead was combined into another lead", {
              description: "Opening the lead it was combined into.",
            });
          }
          setPendingLeadId(survivor);
          return;
        }
        combinedHopsRef.current = 0;
        if (lead?._id) {
          const fetchedNotes = Array.isArray(lead.notes) ? lead.notes : [];
          if (stayOnLead && fetchedNotes.length) {
            const kept = savedNotesRef.current.get(lead._id) || [];
            const keptIds = new Set(kept.map((item) => String(item?._id)));
            savedNotesRef.current.set(lead._id, [...kept, ...fetchedNotes.filter((item) => item?._id && !keptIds.has(String(item._id)))]);
          }
          setPendingLeadId(null);
          rememberLeadDetails(leadDetailsRef.current, lead._id, leadDetails(lead));
          setSelectedLead(lead); // eslint-disable-line react-hooks/exhaustive-deps
        } else {
          notFound();
        }
      } catch (error) {
        if (cancelled) return;
        const status = (error as { response?: { status?: number } })?.response?.status;
        if (status === 404 || status === 400) notFound();
        else if (status === 403) failed("You don't have access to this lead", "Ask your manager if you need it.");
        else failed("Could not open this conversation", "Check your connection and open the link again.");
      }
    })();
    return () => {
      cancelled = true;
    };
    // setSelectedLead intentionally omitted — render-scope fn, not a stable ref
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingLeadId, getToken]);

  const liveRefreshTimerRef = React.useRef<number | null>(null);
  const liveRefreshWantedRef = React.useRef<{ list: boolean; calls: boolean } | null>(null);

  const runLiveRefresh = React.useCallback(() => {
    if (liveRefreshTimerRef.current) {
      window.clearTimeout(liveRefreshTimerRef.current);
      liveRefreshTimerRef.current = null;
    }
    const wanted = liveRefreshWantedRef.current;
    if (!wanted || document.hidden) return;
    liveRefreshWantedRef.current = null;
    if (wanted.calls) void queryClient.invalidateQueries({ queryKey: ACTIVE_CALLS_KEY });
    if (wanted.list) void refetch();
    else refreshLeadCounts();
  }, [queryClient, refetch, refreshLeadCounts]);

  const requestLiveRefresh = React.useCallback(
    (options: { list?: boolean; calls?: boolean; leadId?: string | null } = {}) => {
      const wanted = liveRefreshWantedRef.current;
      liveRefreshWantedRef.current = {
        list: Boolean(wanted?.list) || options.list !== false,
        calls: Boolean(wanted?.calls) || Boolean(options.calls),
      };
      if (document.hidden) return;
      const openLeadId = selectedLeadRef.current?._id;
      if (options.leadId && openLeadId && String(options.leadId) === openLeadId) {
        runLiveRefresh();
        return;
      }
      if (liveRefreshTimerRef.current) return;
      liveRefreshTimerRef.current = window.setTimeout(runLiveRefresh, LIVE_LIST_REFRESH_DELAY_MS);
    },
    [runLiveRefresh],
  );

  React.useEffect(() => {
    const catchUp = () => {
      if (!document.hidden) runLiveRefresh();
    };
    document.addEventListener("visibilitychange", catchUp);
    return () => {
      document.removeEventListener("visibilitychange", catchUp);
      if (liveRefreshTimerRef.current) {
        window.clearTimeout(liveRefreshTimerRef.current);
        liveRefreshTimerRef.current = null;
      }
    };
  }, [runLiveRefresh]);

  // 2. Real-Time WebSocket Implementation
  React.useEffect(() => {
    let socket: any = null;
    let cancelled = false;
    let stopWatchingSocket: (() => void) | null = null;
    let connectTimer: number | null = null;
    const registered: Array<[string, (...args: never[]) => void]> = [];
    const listen = (event: string, handler: (...args: never[]) => void) => {
      registered.push([event, handler]);
      socket.on(event, handler);
    };
    const setupSocket = async () => {
      const token = await getToken();
      if (!token || cancelled) return;
      socket = initializeSocket(token);
      if (socket.connected) setLiveUpdates(true);
      connectTimer = window.setTimeout(() => {
        if (!cancelled && !socket?.connected) setLiveUpdates(false);
      }, 5000);
      listen("connect", () => setLiveUpdates(true));
      listen("disconnect", () => setLiveUpdates(false));
      listen("connect_error", () => setLiveUpdates(false));

      listen("lead:new", (newLead: any) => {
        requestLiveRefresh({ list: currentPageRef.current === 1 });
        if (currentPageRef.current === 1) {
          setHighlightedLeadIds((prev) => new Set(prev).add(newLead._id));
          setTimeout(() => {
            setHighlightedLeadIds((prev) => {
              const next = new Set(prev);
              next.delete(newLead._id);
              return next;
            });
          }, 10000);
        }
      });
      const scheduleSelectedRefresh = (leadId?: string | null) => {
        const current = selectedLeadRef.current;
        if (!current || !leadId || String(leadId) !== current._id) return;
        if (liveThreadRefreshTimerRef.current) window.clearTimeout(liveThreadRefreshTimerRef.current);
        liveThreadRefreshTimerRef.current = window.setTimeout(() => {
          liveThreadRefreshTimerRef.current = null;
          if (selectedLeadRef.current?._id !== current._id) return;
          void fetchThreadRef.current?.(current);
          void refreshNeedsReplyRef.current?.(current._id);
        }, LIVE_THREAD_REFRESH_DELAY_MS);
      };

      listen("lead:update", (data?: LiveLeadEvent) => {
        const leadId = data?.leadId || data?._id;
        requestLiveRefresh({ calls: true, leadId });
        scheduleSelectedRefresh(leadId);
      });
      listen("lead:assigned", (data?: LiveLeadEvent) => {
        requestLiveRefresh({ leadId: data?.leadId });
      });
      listen("comm:call:incoming", (data?: LiveLeadEvent) => {
        void queryClient.invalidateQueries({ queryKey: ACTIVE_CALLS_KEY });
        scheduleSelectedRefresh(data?.call?.leadId);
      });
      listen("comm:call:update", (data?: LiveLeadEvent) => {
        void queryClient.invalidateQueries({ queryKey: ACTIVE_CALLS_KEY });
        scheduleSelectedRefresh(data?.call?.leadId);
      });
      listen("lead:review", () => {
        getLeadReviewCount().then(setReviewSummary).catch(() => undefined);
      });

      /*
       * Shared SMS pipeline: when any teammate's message (or an inbound
       * customer text) lands, append it to that lead's cached thread so
       * every open Leads workspace updates live without a refetch.
       */
      listen("comm:message:new", (data: any) => {
        const message = data?.message;
        if (!message) return;
        const leadId = message?.leadId;
        if (leadId) {
          setThreads((previous) => {
            const existing = previous[leadId];
            if (!existing) return previous;
            if (existing.some((m: any) => m?._id === message._id)) return previous;
            return { ...previous, [leadId]: [...existing, liveThreadMessage(message, "sms")] };
          });
        }

        const current = selectedLeadRef.current;
        const messagePhone =
          data?.conversation?.customerPhone ||
          (message.direction === "inbound" ? message.from : message.to);
        const currentTail = phoneTail(current?.phone);
        if (!current || !currentTail || currentTail !== phoneTail(messagePhone)) return;
        if (liveThreadRefreshTimerRef.current) window.clearTimeout(liveThreadRefreshTimerRef.current);
        liveThreadRefreshTimerRef.current = window.setTimeout(() => {
          liveThreadRefreshTimerRef.current = null;
          if (selectedLeadRef.current?._id !== current._id) return;
          void fetchThreadRef.current?.(current);
          void refreshNeedsReplyRef.current?.(current._id);
        }, LIVE_THREAD_REFRESH_DELAY_MS);
      });

      listen(
        "webchat:message",
        (data: { leadId?: string; message?: { _id?: string; leadId?: string } }) => {
          const message = data?.message;
          const leadId = data?.leadId || message?.leadId;
          if (!message || !leadId) return;
          setThreads((previous) => {
            const existing = previous[leadId];
            if (!existing) return previous;
            if (existing.some((m: { _id?: string }) => m?._id === message._id)) {
              return previous;
            }
            return { ...previous, [leadId]: [...existing, liveThreadMessage(message, "webchat")] };
          });
        },
      );

      listen("comm:message:status", (data: any) => {
        const { messageId, status } = data || {};
        if (!messageId) return;
        setThreads((previous) => {
          let changed = false;
          const next: Record<string, any[]> = {};
          for (const [leadId, messages] of Object.entries(previous)) {
            const idx = messages.findIndex((m: any) => m?._id === messageId);
            if (idx >= 0) {
              changed = true;
              next[leadId] = messages.map((m: any) => {
                if (m?._id !== messageId) return m;
                const nextStatus = laterStatus(m?.status, status) || status;
                return { ...m, status: nextStatus, statusLabel: DELIVERY_LABELS[nextStatus as keyof typeof DELIVERY_LABELS] || m?.statusLabel };
              });
            } else {
              next[leadId] = messages;
            }
          }
          return changed ? next : previous;
        });
      });
      listen("lead:delete", (data?: LiveLeadEvent | string) => {
        requestLiveRefresh();
        const deletedId = typeof data === "string" ? data : String(data?.leadId || data?._id || data?.lead?._id || "");
        if (deletedId && deletedId === selectedLeadRef.current?._id) setSelectedLead(null);
      });

      const handleAiPaused = (data: {
        leadId?: string;
        paused?: boolean;
        pausedBy?: string;
        autoPausedUntil?: string;
      }) => {
        const leadId = data?.leadId;
        if (!leadId) return;
        setAiAgentStatus((previous) => ({
          ...previous,
          [leadId]: {
            paused: Boolean(data?.paused),
            pausedBy: data?.pausedBy,
            autoPausedUntil: data?.autoPausedUntil,
          },
        }));
      };
      listen("webchat:ai_paused", handleAiPaused);
      listen("comm:ai_paused", handleAiPaused);
      listen("email:ai_paused", handleAiPaused);
      listen("email:message:new", (data?: LiveLeadEvent) => {
        const leadId = data?.leadId || data?.lead?._id;
        requestLiveRefresh({ leadId });
        scheduleSelectedRefresh(leadId);
      });

      stopWatchingSocket = onSocketChange((next) => {
        if (cancelled || next === socket) return;
        registered.forEach(([event, handler]) => socket.off(event, handler));
        socket = next;
        registered.forEach(([event, handler]) => socket.on(event, handler));
        setLiveUpdates(Boolean(next.connected));
        requestLiveRefresh();
      });
    };
    setupSocket();
    return () => {
      cancelled = true;
      stopWatchingSocket?.();
      if (connectTimer) window.clearTimeout(connectTimer);
      if (liveThreadRefreshTimerRef.current) {
        window.clearTimeout(liveThreadRefreshTimerRef.current);
        liveThreadRefreshTimerRef.current = null;
      }
      if (socket) {
        registered.forEach(([event, handler]) => socket.off(event, handler));
      }
    };
  }, [getToken, requestLiveRefresh, queryClient]);

  // 3. Central Status Fetch
  React.useEffect(() => {
    (async () => {
      try {
        const token = await getToken();
        const res = await apiClient.get("/api/org-lead/config", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const d = res.data?.data;
        setCentralConnected(d?.gmailConnected || false);
        setCentralEmail(d?.gmailAddress || "");
        const lastSyncAt = d?.lastSyncAt ? new Date(d.lastSyncAt) : null;
        if (lastSyncAt && !Number.isNaN(lastSyncAt.getTime())) setLastSyncTime(lastSyncAt);
      } catch {
        setCentralConnected(false);
      } finally {
        setCentralStatusLoaded(true);
      }
    })();
  }, [getToken]);

  // 4. Sync & Refresh Logic (Refined)
  const syncAndRefresh = React.useCallback(async () => {
    if (isWorkerSyncing || localIsSyncing) return;
    setLocalIsSyncing(true);
    try {
      const token = await getToken();
      if (!token) return;
      await refetch();
      if (!centralStatusLoaded || !centralConnected) return;

      const r = await sync();
      const n = r?.data?.leads?.synced ?? 0;
      if (n > 0) addToast("success", `${n} new lead${n > 1 ? "s" : ""} added`);
      setLastSyncTime(new Date());
    } catch {
      try {
        await refetch();
      } catch { }
    } finally {
      setLocalIsSyncing(false);
    }
  }, [
    getToken,
    centralConnected,
    centralStatusLoaded,
    refetch,
    sync,
    isWorkerSyncing,
    localIsSyncing,
  ]);

  // 5. Safety Sync (Background only, no 1s timer)
  const syncOrgCalendar = React.useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) return;
      await apiClient.post(
        "/api/org-lead/sync",
        { calendarOnly: true },
        { headers: { Authorization: `Bearer ${token}` } },
      );
    } catch { }
  }, [getToken]);

  React.useEffect(() => {
    if (!centralStatusLoaded || !centralConnected) return;
    void syncOrgCalendar();
    const timer = setInterval(() => void syncOrgCalendar(), 20 * 60 * 1000);
    return () => clearInterval(timer);
  }, [centralStatusLoaded, centralConnected, syncOrgCalendar]);

  // 6. Thread Refresh
  const buildLeadFallbackMessage = React.useCallback((lead: Lead) => {
    let content =
      lead.parsedContent?.trim() ||
      lead.body?.trim() ||
      lead.comments?.trim() ||
      lead.subject?.trim();

    /*
     * SAFEGUARD: the customer's actual message (lead.comments) must always
     * be visible. If the pre-rendered parsedContent was generated without a
     * Customer Comments section (older parser missed vehicle-level comments)
     * but the comments field itself holds text, append it as its own section
     * so the person's message is never hidden.
     */
    const customerComments = lead.comments?.trim();
    if (
      content &&
      customerComments &&
      customerComments !== content &&
      !content.includes(customerComments)
    ) {
      content = `${content}\n\n— Customer Comments —\n${customerComments}`;
    }

    if (!content) return [];

    const decodedContent = decodeHtmlEntities(content);

    return [
      {
        _id: `lead-inquiry-${lead._id}`,
        direction: "inbound",
        body: decodedContent,
        text: decodedContent,
        subject: lead.subject,
        createdAt: lead.createdAt,
        from: lead.senderEmail || lead.email,
        senderName:
          lead.senderName ||
          `${lead.firstName || ""} ${lead.lastName || ""}`.trim(),
        isLeadFallback: true,
      },
    ];
  }, []);

  const fetchThread = React.useCallback(
    async (lead: Lead) => {
      const fetchSeq = (threadFetchSeqRef.current.get(lead._id) || 0) + 1;
      threadFetchSeqRef.current.set(lead._id, fetchSeq);
      const fallbackMessages =
        buildLeadFallbackMessage(lead);

      /*
       * Immediately seed the conversation with the inquiry stored
       * on the lead. This prevents ConversationView from rendering
       * an empty state while the latest Gmail thread is loading.
       *
       * Do not overwrite a previously cached thread.
       */
      setThreads((previous) => {
        if (previous[lead._id]) {
          return previous;
        }

        return {
          ...previous,
          [lead._id]: fallbackMessages,
        };
      });

      setThreadLoadState((previous) =>
        previous[lead._id] === "ready" ? previous : { ...previous, [lead._id]: "loading" },
      );
      try {
        const data = await fetchLeadConversation(lead._id);
        if (data?.items) {
          const combineKey = JSON.stringify(data.combine?.combined || null);
          const previousCombineKey = combineKeysRef.current.get(lead._id);
          combineKeysRef.current.set(lead._id, combineKey);
          if (previousCombineKey !== undefined && previousCombineKey !== combineKey) {
            olderCursorsRef.current.delete(lead._id);
            timelineGenRef.current.set(lead._id, (timelineGenRef.current.get(lead._id) || 0) + 1);
          }
          const keepOlder = olderCursorsRef.current.has(lead._id);
          const edge = data.items[0];
          const mapped = conversationItemsToThread(data.items, lead._id);
          const pageNotes = conversationItemsToNotes(data.items);
          loadedThreadIdsRef.current.add(lead._id);
          setThreads((previous) => ({
            ...previous,
            [lead._id]: mergeThreadStatuses(
              previous[lead._id],
              keepOlder ? prependTimelineEntries(olderTimelineEntries(previous[lead._id], edge), mapped) : mapped,
            ),
          }));
          setCombinedNotes((previous) => ({
            ...previous,
            [lead._id]: keepOlder ? prependTimelineEntries(olderTimelineEntries(previous[lead._id], edge), pageNotes) : pageNotes,
          }));
          setConversationMeta((previous) => ({
            ...previous,
            [lead._id]: {
              composer: data.composer,
              earlier: data.earlier,
              combine: data.combine || null,
              unavailableSources: data.unavailableSources || [],
              unverified: Boolean(data.lead?.unverified),
              nextCursor: keepOlder ? olderCursorsRef.current.get(lead._id) ?? null : data.nextCursor,
              status: data.lead?.status,
            },
          }));
          const fresh = data.lead;
          if (
            fresh?.status &&
            threadFetchSeqRef.current.get(lead._id) === fetchSeq &&
            !leadsRef.current.some((item) => item._id === lead._id)
          ) {
            const freshLink = data.combine?.combinedInto?.leadId
              ? { leadId: data.combine.combinedInto.leadId, at: data.combine.combinedInto.at, via: data.combine.combinedInto.via }
              : null;
            _setSelectedLead((current) => {
              if (!current || current._id !== lead._id) return current;
              const sameStatus = current.status === fresh.status;
              const sameIdentity = (current.intakeIdentity === "unverified") === Boolean(fresh.unverified);
              const sameLink = String(current.combinedInto?.leadId || "") === String(freshLink?.leadId || "");
              if (sameStatus && sameIdentity && sameLink) return current;
              return {
                ...current,
                status: fresh.status as Lead["status"],
                intakeIdentity: fresh.unverified ? "unverified" : undefined,
                combinedInto: freshLink,
              };
            });
            if (selectedLeadRef.current?._id === lead._id) setIsClosed(fresh.status === "Closed");
          }
          const channelState = data.channelState;
          if (channelState) {
            setSmsOptOutByLead((previous) =>
              previous[lead._id] === channelState.sms.optedOut
                ? previous
                : { ...previous, [lead._id]: channelState.sms.optedOut },
            );
            const pause = isWebchatLead(lead)
              ? channelState.webchat
              : isSmsLead(lead)
                ? channelState.sms
                : channelState.email;
            setAiAgentStatus((previous) => ({
              ...previous,
              [lead._id]: {
                paused: Boolean(pause?.aiPausedAt),
                pausedBy: pause?.aiPausedBy?.name,
                autoPausedUntil: pause?.aiAutoPausedUntil || undefined,
              },
            }));
            if (isWebchatLead(lead)) {
              setWebchatContactPolicy((previous) => ({
                ...previous,
                [lead._id]: (channelState.webchat?.contactPolicy as WebchatContactPolicy | null) || null,
              }));
            }
          }
          setThreadLoadState((previous) => ({ ...previous, [lead._id]: "ready" }));
          return;
        }
      } catch (error) {
        console.error("Failed to load the full conversation; using the channel thread:", error);
        setThreadLoadState((previous) => ({ ...previous, [lead._id]: "error" }));
      }

      if (isWebchatLead(lead)) {
        try {
          const chatResponse = await apiClient.get(
            `/api/crm/webchat/leads/${lead._id}/messages`,
          );
          const chatMessages = chatResponse.data?.data?.messages || [];
          loadedThreadIdsRef.current.add(lead._id);
          setThreads((previous) => ({
            ...previous,
            [lead._id]: chatMessages,
          }));
          setAiAgentStatus((previous) => ({
            ...previous,
            [lead._id]: {
              paused: Boolean(chatResponse.data?.data?.aiPausedAt),
              pausedBy: chatResponse.data?.data?.aiPausedBy?.name,
              autoPausedUntil: chatResponse.data?.data?.aiAutoPausedUntil || undefined,
            },
          }));
          setWebchatContactPolicy((previous) => ({
            ...previous,
            [lead._id]: chatResponse.data?.data?.contactPolicy || null,
          }));
        } catch (error) {
          console.error("Failed to load web chat thread:", error);
        }
        return;
      }

      /*
       * SMS/phone leads: load the shared communications thread by phone
       * instead of Gmail. Messages carry direction/body/createdAt, which is
       * exactly what ConversationView renders.
       */
      if (isSmsLead(lead)) {
        if (!lead.phone) return;
        try {
          const smsResponse = await apiClient.get(
            "/api/crm/communications/threads/by-phone",
            {
              params: { phone: lead.phone, leadId: lead._id },
            },
          );
          const smsMessages =
            smsResponse.data?.data?.messages || [];
          const smsConversation = smsResponse.data?.data?.conversation;
          const smsOptedOut = Boolean(smsResponse.data?.data?.smsOptedOut);
          setSmsOptOutByLead((previous) =>
            previous[lead._id] === smsOptedOut
              ? previous
              : { ...previous, [lead._id]: smsOptedOut },
          );
          setAiAgentStatus((previous) => ({
            ...previous,
            [lead._id]: {
              paused: Boolean(smsConversation?.aiPausedAt),
              pausedBy: smsConversation?.aiPausedBy?.name,
              autoPausedUntil: smsConversation?.aiAutoPausedUntil || undefined,
            },
          }));
          if (smsMessages.length > 0) {
            loadedThreadIdsRef.current.add(lead._id);
            /*
             * MERGE, don't replace: the customer's ORIGINAL inquiry lives on
             * the lead itself (it arrived through the DealersCloud pipeline,
             * not through Telnyx), so it must stay at the top of the thread.
             * Replacing the seed with only SMS-pipeline messages made the
             * customer's first message disappear once an employee replied.
             */
            setThreads((previous) => {
              const smsIds = new Set(
                smsMessages.map((m: any) => m?._id).filter(Boolean),
              );
              const preserved = (previous[lead._id] || fallbackMessages).filter(
                (m: any) => m?.isLeadFallback && !smsIds.has(m?._id),
              );
              const seed =
                preserved.length > 0 ? preserved : fallbackMessages;
              return {
                ...previous,
                [lead._id]: [...seed, ...smsMessages],
              };
            });
          }
        } catch (error) {
          console.error("Failed to load SMS thread:", error);
        }
        return;
      }

      setAiAgentStatus((previous) => ({
        ...previous,
        [lead._id]: {
          paused: Boolean(lead.aiPausedAt),
          pausedBy: lead.aiPausedBy?.name,
          autoPausedUntil: lead.aiAutoPausedUntil || undefined,
        },
      }));

      try {
        const token = await getToken();

        if (!token) {
          return;
        }

        const startedAt = performance.now();

        const response = await apiClient.get(
          `/api/leads/${lead._id}/thread`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );

        console.log(
          `Thread request took ${Math.round(performance.now() - startedAt)
          } ms`
        );

        console.log(
          `[THREAD] ${lead._id} loaded in ${Math.round(
            performance.now() - startedAt,
          )}ms`,
        );

        const syncedMessages =
          response.data?.data?.messages ||
          response.data?.messages ||
          [];

        /*
        * Replace the temporary fallback only when the backend
        * returns real synced messages.
        */
        if (syncedMessages.length > 0) {
          // Mark this lead as having a fully loaded thread
          loadedThreadIdsRef.current.add(lead._id);

          /*
           * MERGE, don't replace (same fix as the SMS path): the customer's
           * ORIGINAL inquiry (ADF/website leads) exists only on the lead —
           * it is NOT in the Gmail thread — so it must stay at the top when
           * the synced Gmail messages (staff replies + customer replies)
           * load underneath it.
           */
          setThreads((previous) => {
            const syncedIds = new Set(
              syncedMessages
                .map((m: any) => m?._id || m?.id)
                .filter(Boolean),
            );
            const preserved = (previous[lead._id] || fallbackMessages).filter(
              (m: any) =>
                m?.isLeadFallback && !syncedIds.has(m?._id || m?.id),
            );
            const seed = preserved.length > 0 ? preserved : fallbackMessages;
            return {
              ...previous,
              [lead._id]: [...seed, ...syncedMessages],
            };
          });
        }
      } catch (error) {
        /*
         * Keep the immediate fallback visible if the request fails.
         * Do not replace the conversation with an empty array.
         */
        console.error(
          "Failed to load lead thread:",
          error,
        );
      }
    },
    [getToken, buildLeadFallbackMessage],
  );

  React.useEffect(() => {
    fetchThreadRef.current = fetchThread;
  }, [fetchThread]);

  const loadOlderConversation = React.useCallback(async (leadId: string, cursor: string) => {
    const generation = timelineGenRef.current.get(leadId) || 0;
    if (!olderCursorsRef.current.has(leadId)) olderCursorsRef.current.set(leadId, cursor);
    const data = await fetchLeadConversation(leadId, { before: cursor });
    if (!data?.items || (timelineGenRef.current.get(leadId) || 0) !== generation) return;
    const nextCursor = data.nextCursor ?? null;
    olderCursorsRef.current.set(leadId, nextCursor);
    const mapped = conversationItemsToThread(data.items, leadId);
    const olderNotes = conversationItemsToNotes(data.items);
    setThreads((previous) => ({ ...previous, [leadId]: prependTimelineEntries(mapped, previous[leadId]) }));
    if (olderNotes.length) {
      setCombinedNotes((previous) => ({ ...previous, [leadId]: prependTimelineEntries(olderNotes, previous[leadId]) }));
    }
    setConversationMeta((previous) =>
      previous[leadId] ? { ...previous, [leadId]: { ...previous[leadId], nextCursor } } : previous,
    );
  }, []);

  const callLeadId = selectedLead?._id || "";
  const selectedCall = callLeadId ? activeCalls.get(callLeadId) : undefined;
  const selectedCallKey = selectedCall ? `${selectedCall.callId}:${selectedCall.status}` : "";
  const lastCallKeyRef = React.useRef({ leadId: "", key: "" });

  React.useEffect(() => {
    const previous = lastCallKeyRef.current;
    lastCallKeyRef.current = { leadId: callLeadId, key: selectedCallKey };
    if (!selectedLeadRef.current || previous.leadId !== callLeadId || previous.key === selectedCallKey) return;
    void fetchThreadRef.current?.(selectedLeadRef.current)?.finally(() => {
      window.dispatchEvent(new Event("crm-leads:keep-conversation-bottom"));
    });
  }, [callLeadId, selectedCallKey]);

  React.useEffect(() => {
    if (!selectedLead) return;

    const currentLead = selectedLead;
    const leadId = currentLead._id;

    let cancelled = false;

    // Only fetch immediately when no cached entry exists.
    if (!loadedThreadIdsRef.current.has(leadId)) {
      void fetchThread(currentLead);
    }

    const intervalId = window.setInterval(() => {
      if (!cancelled) {
        void fetchThread(currentLead);
      }
    }, THREAD_POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [
    selectedLead?._id,
    fetchThread,
  ]);

  // Hide the floating mobile bottom nav while a lead conversation is open,
  // matching the SupraSpace convention, so it doesn't sit over the reply composer.
  React.useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("crm-leads:convo-state", {
        detail: { active: !!selectedLead },
      }),
    );
  }, [selectedLead]);

  React.useEffect(() => {
    return () => {
      window.dispatchEvent(
        new CustomEvent("crm-leads:convo-state", {
          detail: { active: false },
        }),
      );
    };
  }, []);

  // Helpers
  const addToast = (type: Toast["type"], msg: string) => {
    if (toasts.some((t) => t.message === msg)) return;
    const id = Math.random().toString(36);
    setToasts((p) => [...p, { id, type, message: msg, ts: new Date() }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 5000);
  };

  const handleStatus = async (
    status: string,
    reason?: string,
    targetLead?: Lead | string,
  ) => {
    const leadToUpdate =
      typeof targetLead === "string"
        ? selectedLead?._id === targetLead
          ? selectedLead
          : leads.find((lead) => lead._id === targetLead)
        : targetLead || selectedLead;
    if (!leadToUpdate) return;
    if (isContactRestrictedStatus(leadToUpdate.status) && !isContactRestrictedStatus(status) && !reason?.trim()) {
      setDoNotContactRemoval({ status, lead: leadToUpdate });
      return;
    }
    try {
      await updateLeadStatus({ id: leadToUpdate._id, status, reason });
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      addToast("error", message || "The status could not be changed");
      return;
    }
    threadFetchSeqRef.current.set(leadToUpdate._id, (threadFetchSeqRef.current.get(leadToUpdate._id) || 0) + 1);
    _setSelectedLead((p) => {
      if (!p || p._id !== leadToUpdate._id) return p;
      if (p.status === status) return p;
      const savedReason = reason?.trim() || (status === NOT_A_LEAD_STATUS ? "Not a lead" : status === TEST_LEAD_STATUS ? "Test Lead" : undefined);
      const statusHistory = [
        ...(Array.isArray(p.statusHistory) ? p.statusHistory : []),
        { from: String(p.status || ""), to: status, changedAt: new Date().toISOString(), reason: savedReason },
      ];
      return { ...p, status: status as Lead["status"], statusHistory };
    });
    if (leadToUpdate._id === selectedLead?._id) {
      if (status === "Closed") setIsClosed(true);
      else setIsClosed(false);
    }
    addToast(
      "success",
      status === TEST_LEAD_STATUS
        ? "Marked as Test Lead"
        : status === NOT_A_LEAD_STATUS
          ? "Moved to Others"
          : isNotALeadStatus(leadToUpdate.status)
            ? "Moved back to leads"
            : `Marked as ${status}`,
    );
  };

  const handleDetailsStatus = (status: string) => {
    if (!selectedLead || status === selectedLead.status) return;
    if (REASON_REQUIRED_STATUSES.includes(status) || selectedLead.status === "Closed") {
      setDetailsStatusRequest({ status, lead: selectedLead });
      return;
    }
    void handleStatus(status);
  };

  const detailsReasonProps: { title: string; description: string; confirmLabel: string; quickReasons?: string[] } | null = !detailsStatusRequest
    ? null
    : detailsStatusRequest.status === TEST_LEAD_STATUS
      ? {
          title: "Mark as Test Lead",
          description: "This is a test lead, so it won't count in lead numbers or get automatic texts or emails. You can move it back anytime.",
          confirmLabel: "Mark as Test Lead",
        }
      : detailsStatusRequest.status === NOT_A_LEAD_STATUS
      ? {
          title: "Move to Others",
          description: "This is not a lead, so it won't count in lead numbers or get automatic texts or emails. You can move it back anytime.",
          confirmLabel: "Move to Others",
          quickReasons: NOT_A_LEAD_REASONS,
        }
      : !REASON_REQUIRED_STATUSES.includes(detailsStatusRequest.status)
        ? {
            title: "Reopen this ticket",
            description: `Why is this inquiry being reopened? This is logged on the ticket for the team to see later. The status will change to "${detailsStatusRequest.status}".`,
            confirmLabel: "Reopen",
          }
        : {
            title: `Move to "${detailsStatusRequest.status}"`,
            description: "Why is this lead moving to this status? This is logged on the ticket for the team to see later.",
            confirmLabel: "Confirm",
          };

  const setSelectedLead = (lead: Lead | null) => {
    if (!lead) {
      _setSelectedLead(null);
      setShowLeadDetails(true);
      return;
    }

    /*
     * Seed the message cache before selecting the lead.
     * React can then render the lead and its first message together.
     */
    setThreads((previous) => {
      if (previous[lead._id]) {
        return previous;
      }

      return {
        ...previous,
        [lead._id]: buildLeadFallbackMessage(lead),
      };
    });

    _setSelectedLead(lead);
    setShowLeadDetails(viewportMode !== "narrow");
    setIsClosed(lead.status === "Closed");

    // Run this in the background so it cannot delay opening.
    const unseenAssignment = Boolean(currentUserId) && lead.assignmentUnseenBy === currentUserId;
    if (!lead.isRead || unseenAssignment) {
      void markAsRead(lead._id)
        .then(() => {
          if (unseenAssignment) void queryClient.invalidateQueries({ queryKey: ["leads", "assigned-new"] });
        })
        .catch((error) => {
          console.error("Failed to mark lead as read:", error);
        });
    }

    const openedAlready = openedLeadIdsRef.current.has(lead._id) || Boolean(currentUserId && lead.openedBy?.some((entry) => entry?.userId === currentUserId));
    if (Array.isArray(lead.openedBy) && !openedAlready) {
      const openedId = lead._id;
      openedLeadIdsRef.current.add(openedId);
      void markLeadOpened(openedId)
        .then((recorded) => {
          if (recorded) void queryClient.invalidateQueries({ queryKey: ["lead-handlers", openedId] });
        })
        .catch(() => {
          openedLeadIdsRef.current.delete(openedId);
        });
    }
  };

  const openLeadById = (leadId: string) => {
    dropPendingOpen();
    const found = leads.find((lead) => lead._id === leadId);
    if (found) setSelectedLead(found);
    else setPendingLeadId(leadId);
  };

  const handleNewAction = (action: NewLeadAction) => {
    if (action === "scan" || action === "sms") {
      setAddLeadMode(action === "scan" ? "scan" : "message");
      setAddLeadOpen(true);
      return;
    }
    setNewAction(action);
  };

  const closeNewAction = (open: boolean) => {
    if (!open) setNewAction(null);
  };

  const openLeadInChannel = (leadId: string, channel: ComposerChannel) => {
    chooseReplyChannel(leadId, channel);
    openLeadById(leadId);
    void refetch();
  };

  const bookNewLeadAppointment = (leadId: string, date: Date, time: string) => {
    setApptPreset({ leadId, date, time, shown: false });
    openLeadById(leadId);
    void refetch();
  };

  const selectedLeadIdForPreset = selectedLead?._id;
  React.useEffect(() => {
    if (!apptPreset || apptPreset.shown || selectedLeadIdForPreset !== apptPreset.leadId) return;
    setApptPreset({ ...apptPreset, shown: true });
    setApptOpen(true);
  }, [apptPreset, selectedLeadIdForPreset]);

  const handleApptOpenChange = (open: boolean) => {
    setApptOpen(open);
    if (!open) setApptPreset(null);
  };
  const apptPresetForLead = apptPreset && apptPreset.leadId === selectedLead?._id ? apptPreset : null;

  const showLeadAnswered = (leadId: string) => {
    needsReplyTurnRef.current += 1;
    void queryClient.cancelQueries({
      queryKey: ["leads"],
      predicate: (query) => Array.isArray((query.state.data as { leads?: unknown } | undefined)?.leads),
    });
    queryClient.setQueriesData({ queryKey: ["leads"] }, (data: unknown) => {
      const listed = data as { leads?: Lead[] } | null | undefined;
      if (!listed || !Array.isArray(listed.leads)) return data;
      if (!listed.leads.some((lead) => lead._id === leadId && lead.needsReplySince)) return data;
      return {
        ...listed,
        leads: listed.leads.map((lead) => (lead._id === leadId ? { ...lead, needsReplySince: null } : lead)),
      };
    });
    _setSelectedLead((current) =>
      current && current._id === leadId && current.needsReplySince ? { ...current, needsReplySince: null } : current,
    );
    void queryClient.invalidateQueries({ queryKey: ["leads", "needs-reply"] });
  };

  const updateLeadEverywhere = (leadId: string, change: (lead: Lead) => Lead) => {
    queryClient.setQueriesData({ queryKey: ["leads"] }, (data: unknown) => {
      const listed = data as { leads?: Lead[] } | null | undefined;
      if (!listed || !Array.isArray(listed.leads)) return data;
      if (!listed.leads.some((lead) => lead._id === leadId)) return data;
      return { ...listed, leads: listed.leads.map((lead) => (lead._id === leadId ? change(lead) : lead)) };
    });
    _setSelectedLead((current) => (current && current._id === leadId ? change(current) : current));
  };

  const showAutoAssignment = (
    leadId: string,
    assignment: { assignedTo?: unknown; assignedAt?: unknown; onlineRep?: unknown } | null | undefined,
  ) => {
    const assignedTo = assignment?.assignedTo ? String(assignment.assignedTo) : "";
    const onlineRep = assignment?.onlineRep ? String(assignment.onlineRep) : "";
    if (!assignedTo && !onlineRep) return;
    const assignedAt = assignment?.assignedAt ? String(assignment.assignedAt) : new Date().toISOString();
    updateLeadEverywhere(leadId, (lead) => {
      const fillSales = Boolean(assignedTo) && !lead.assignedTo;
      const fillOnline = Boolean(onlineRep) && !lead.onlineRep;
      if (!fillSales && !fillOnline) return lead;
      return {
        ...lead,
        ...(fillSales ? { assignedTo, assignedAt } : {}),
        ...(fillOnline ? { onlineRep } : {}),
      };
    });
  };

  const saveSplit = async (userId: string | null) => {
    const leadId = selectedLead?._id;
    if (!leadId) return;
    const token = await getToken();
    const res = await apiClient.patch(`/api/leads/${leadId}/split`, { userId }, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const splitRep = (res.data?.data?.splitRep || null) as SplitRep | null;
    updateLeadEverywhere(leadId, (lead) => ({ ...lead, splitRep }));
    if (LEAD_STATUS_CATEGORIES.Sold.includes(String(res.data?.data?.status || ""))) await refreshLeadReps(leadId);
    if (res.data?.message !== "No change") addToast("success", splitRep ? "Split deal saved" : "Split deal removed");
  };

  const handleNoReplyNeeded = async () => {
    const leadId = selectedLead?._id;
    if (!leadId || noReplyBusyId === leadId) return;
    setNoReplyBusyId(leadId);
    try {
      const token = await getToken();
      await apiClient.patch(`/api/leads/${leadId}/no-reply-needed`, {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      showLeadAnswered(leadId);
      await refetch();
      addToast("success", "Marked as no reply needed");
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      addToast("error", message || "This could not be saved. Please try again.");
    } finally {
      setNoReplyBusyId((current) => (current === leadId ? null : current));
    }
  };

  const handleSend = async (
    attachments: File[] = [],
  ) => {
    if (
      !selectedLead ||
      (!replyMessage.trim() &&
        attachments.length === 0)
    ) {
      return;
    }

    if (replyUnavailableReason) {
      addToast("error", replyUnavailableReason);
      return;
    }

    if (!draftKey) return;
    if (sendingRef.current) throw new Error("A message is already being sent");
    sendingRef.current = true;
    const sendingLeadId = selectedLead._id;
    const sendingDraftKey = draftKey;
    const sendingBody = replyMessage.trim();
    setIsSending(true);

    try {
      const token = await getToken();

      if (!token) {
        addToast("error", "Auth required");
        throw new Error("Authentication required");
      }

      if (isWebchatLead(selectedLead)) {
        if (attachments.length > 0) {
          addToast(
            "error",
            "Attachments aren't supported for web chat replies yet",
          );
          throw new Error("Attachments unsupported for web chat");
        }

        const chatResponse = await apiClient.post(
          `/api/crm/webchat/leads/${selectedLead._id}/messages`,
          { body: replyMessage.trim() },
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );

        const sentChatMessage = chatResponse.data?.data?.message;
        if (sentChatMessage) {
          setThreads((previous) => {
            const existing = previous[selectedLead._id] || [];
            if (existing.some((m: { _id?: string }) => m?._id === sentChatMessage._id)) {
              return previous;
            }
            return {
              ...previous,
              [selectedLead._id]: [...existing, sentChatMessage],
            };
          });
        }

        setLeadDraft(sendingDraftKey, "");
        addToast("success", "Chat message sent");
        showLeadAnswered(sendingLeadId);

        if (!LEAD_STATUS_CATEGORIES.Sold.includes(String(selectedLead.status || ""))) {
          await updateLeadStatus({
            id: selectedLead._id,
            status: "Contacted",
            afterReply: true,
          });
        }

        await refetch();
        return;
      }

      /*
       * SMS Reply: text-channel leads go out through the shared company
       * number. The reply is saved on the org-wide conversation with the
       * sending user, and every teammate's workspace updates via socket.
       */
      if (replyState.route === "sms") {
        if (!selectedLead.phone) {
          addToast("error", "This lead has no phone number on file");
          throw new Error("Missing phone number");
        }
        const smsRecipient = replyState.recipientPhone || selectedLead.phone;
        const smsFields: Record<string, string> = {
          toPhone: smsRecipient,
          body: sendingBody,
          leadId: selectedLead._id,
          customerName: `${selectedLead.firstName || ""} ${selectedLead.lastName || ""}`.trim(),
          clientRequestId: sendRequestIdFor(sendingDraftKey, [
            "sms",
            smsRecipient,
            sendingBody,
            ...attachments.map((file) => `${file.name}:${file.size}:${file.lastModified}`),
          ]),
        };
        let smsPayload: Record<string, string> | FormData = smsFields;
        if (attachments.length > 0) {
          const form = new FormData();
          Object.entries(smsFields).forEach(([key, value]) => form.append(key, value));
          for (const file of await prepareTextFiles(attachments)) form.append("files", file, file.name);
          smsPayload = form;
        }
        const smsResponse = await apiClient.post(
          "/api/crm/communications/messages",
          smsPayload,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );

        const sentMessage =
          smsResponse.data?.data?.message;
        if (sentMessage) {
          setThreads((previous) => {
            const existing = previous[selectedLead._id] || [];
            if (existing.some((m: any) => m?._id === sentMessage._id)) {
              return previous;
            }
            return {
              ...previous,
              [selectedLead._id]: [...existing, sentMessage],
            };
          });
        }

        clearSendRequest(sendingDraftKey);
        setLeadDraft(sendingDraftKey, "");
        addToast(
          "success",
          smsResponse.data?.data?.duplicate ? "This text was already sent" : "Text message sent",
        );
        showLeadAnswered(sendingLeadId);
        showAutoAssignment(sendingLeadId, smsResponse.data?.data?.assignment);

        if (!LEAD_STATUS_CATEGORIES.Sold.includes(String(selectedLead.status || ""))) {
          await updateLeadStatus({
            id: selectedLead._id,
            status: "Contacted",
            afterReply: true,
          });
        }

        await refetch();
        return;
      }

      const formData = new FormData();

      formData.append(
        "message",
        sendingBody,
      );

      attachments.forEach((file) => {
        formData.append(
          "attachments",
          file,
        );
      });

      const emailOptions = replyOptionsByLead[sendingLeadId];
      const emailSubject =
        emailOptions && !emailOptions.email.subjectLocked
          ? subjectDrafts[sendingLeadId] ?? emailOptions.email.subject
          : undefined;
      if (emailSubject !== undefined) formData.append("subject", emailSubject);
      formData.append(
        "clientRequestId",
        sendRequestIdFor(sendingDraftKey, [
          "email",
          sendingBody,
          emailSubject ?? "",
          attachments.map((file) => [file.name, file.size, file.lastModified]),
        ]),
      );

      const emailResponse = await apiClient.post(
        `/api/leads/${selectedLead._id}/reply`,
        formData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      clearSendRequest(sendingDraftKey);
      setLeadDraft(sendingDraftKey, "");
      setSubjectDrafts((previous) => {
        if (!(sendingLeadId in previous)) return previous;
        const next = { ...previous };
        delete next[sendingLeadId];
        return next;
      });
      void loadReplyOptions(sendingLeadId);
      addToast("success", emailResponse.data?.duplicate ? "This email was already sent" : "Reply sent");
      showLeadAnswered(sendingLeadId);
      showAutoAssignment(sendingLeadId, emailResponse.data?.data);

      if (!LEAD_STATUS_CATEGORIES.Sold.includes(String(selectedLead.status || ""))) {
        await updateLeadStatus({
          id: selectedLead._id,
          status: "Contacted",
          afterReply: true,
        });
      }

      window.setTimeout(() => {
        void fetchThread(selectedLead);
      }, 1000);

      await refetch();
    } catch (error: any) {
      const requestUrl = String(error?.config?.url || "");
      const failedOnSend =
        String(error?.config?.method || "").toLowerCase() === "post" &&
        /\/(messages|reply)(\?|$)/.test(requestUrl);
      const noAnswer = failedOnSend ? noServerAnswerMessage(error) : null;
      const message =
        error?.response?.data?.message ||
        noAnswer ||
        "Failed to send reply";

      const responseErrors = error?.response?.data?.errors;
      if (
        Array.isArray(responseErrors) &&
        responseErrors.some((item: { code?: string }) => item?.code === "SMS_OPTED_OUT")
      ) {
        setSmsOptOutByLead((previous) => ({ ...previous, [sendingLeadId]: true }));
      }

      const code = sendErrorCode(error?.response?.data);
      if (code === SEND_UNCERTAIN_CODE || noAnswer) {
        setUncertainSendByDraft((previous) => ({ ...previous, [sendingDraftKey]: true }));
        void fetchThread(selectedLead);
      } else if (code === SEND_IN_PROGRESS_CODE) {
        window.setTimeout(() => {
          void fetchThread(selectedLead);
        }, 1500);
      }
      if (code === RECIPIENT_CHANGED_CODE) clearSendRequest(sendingDraftKey);
      if (code && REFRESH_OPTION_CODES.has(code)) void loadReplyOptions(sendingLeadId);

      addToast("error", message);
      throw error;
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  };

  const handleAppt = async (appointmentData: Record<string, unknown>) => {
    const hasLeadId = Boolean((appointmentData as any)?.leadId);
    if (!selectedLead && !hasLeadId) {
      throw new Error("Please select a lead first.");
    }
    try {
      const token = await getToken();
      if (!token) throw new Error("Authentication required.");

      await apiClient.post("/api/crm/calendar/appointments", appointmentData, {
        headers: { Authorization: `Bearer ${token}` },
      });

      addToast("success", new Date(String(appointmentData.startTime)) < new Date() ? "Past visit saved" : "Appointment scheduled");
      await refetch();
    } catch (err: any) {
      const status = err?.response?.status;
      const backendMessage =
        err?.response?.data?.message || err?.response?.data?.data?.message;
      let message = backendMessage || "Failed to save appointment";

      if (status === 401) {
        message = "Google Calendar not connected. Please go to Settings.";
      } else if (status === 409) {
        message =
          backendMessage ||
          "An appointment for this customer at that time already exists.";
      } else if (status === 400) {
        message =
          backendMessage ||
          "Time Slot Unavailable: You have a conflicting appointment.";
      }

      addToast("error", message);
      throw new Error(message);
    }
  };

  const handleRescheduleClick = async () => {
    if (!selectedLead?._id || isLoadingReschedule) return;

    setIsLoadingReschedule(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("Authentication required.");

      const res = await apiClient.get(
        `/api/leads/${selectedLead._id}/appointments`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      const resData = res.data?.data || res.data;
      const candidates: Appointment[] = resData?.appointments || [];

      if (candidates.length === 0) {
        addToast("info", "This lead has no upcoming appointments to reschedule.");
      } else if (candidates.length === 1) {
        setRescheduleTarget(candidates[0]);
        setRescheduleModalOpen(true);
      } else {
        setRescheduleCandidates(candidates);
        setReschedulePickerOpen(true);
      }
    } catch {
      addToast("error", "Failed to load appointments for this lead");
    } finally {
      setIsLoadingReschedule(false);
    }
  };

  const handleRescheduleUpdate = async (id: string, data: Record<string, unknown>) => {
    const token = await getToken();
    if (!token) throw new Error("Authentication required.");

    const response = await apiClient.put(`/api/crm/calendar/appointments/${id}`, data, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return response.data?.data;
  };

  const openQuoteModal = () => {
    if (!selectedLead) {
      addToast("error", "Please select a lead first");
      return;
    }

    setShippingOpen(true);
  };

  const openPaymentRequest = () => {
    if (!selectedLead) {
      addToast("error", "Please select a lead first");
      return;
    }
    // SuprahPay must be on, and sending needs Finance access (2026-11-21).
    if (suprahPay && !suprahPay.enabled) {
      toast.info("SuprahPay is coming soon for your dealership", {
        description: "Payment requests open once Suprah turns SuprahPay on for you.",
      });
      return;
    }
    if (suprahPay && !suprahPay.canManagePayments) {
      toast.info("Payment requests need Finance access", {
        description: "Ask your dealership's admin to give you Finance access on the Members page.",
      });
      return;
    }

    const customerName =
      [selectedLead.firstName, selectedLead.lastName]
        .filter(Boolean)
        .join(" ") ||
      selectedLead.senderName ||
      "";

    // The customer's own email. A marketplace lead can hold the address of the
    // service that sent it instead: that one is left out, so the private link
    // to pay never goes there (2026-12-16).
    const customerEmail = selectedLead.identityEmailExcluded ? "" : resolveCustomerEmail(selectedLead);

    const vehicleDescription = [
      selectedLead.vehicle?.year,
      selectedLead.vehicle?.make,
      selectedLead.vehicle?.model,
    ]
      .filter(Boolean)
      .join(" ");

    setPaymentForm({
      customerName,
      customerEmail,
      customerPhone: tidyPaymentPhone(selectedLead.phone),
      amount: 0,
      description: vehicleDescription
        ? `Payment for ${vehicleDescription}`
        : "Payment request",
      dueDate: "",
      notes: selectedLead._id
        ? `Created from CRM lead ${selectedLead._id}`
        : "Created from CRM Leads",
      purpose: "other",
      taxRate: suprahPay ? String(suprahPay.defaultTaxRate ?? 0) : "",
      leadId: selectedLead._id || undefined,
    });
    setPaymentError(null);
    setPaymentOpen(true);
  };

  const handleCreateAndRequestPayment = async () => {
    if (isCreatingPayment) return;
    setPaymentError(null);

    const customerName = paymentForm.customerName.trim();
    const customerEmail = paymentForm.customerEmail.trim();
    const description = paymentForm.description.trim();
    const amount = Number(paymentForm.amount);

    if (!customerName || !description || amount <= 0) {
      setPaymentError("Add the customer's name, an amount and a description, then try again.");
      return;
    }
    const customerPhone = tidyPaymentPhone(paymentForm.customerPhone);
    const contactProblem = paymentContactProblem({
      email: customerEmail,
      phone: customerPhone,
      textsOn: suprahPay?.invoiceTexts === true,
    });
    if (contactProblem) {
      setPaymentError(contactProblem);
      return;
    }
    const tax = leadPaymentTax(paymentForm);
    if (!tax) {
      setPaymentError("Enter a tax rate from 0% to 100%, or 0 for no tax.");
      return;
    }

    setIsCreatingPayment(true);

    try {
      const token = await getToken();
      if (!token) throw new Error("Your session has ended. Please sign in again.");

      const createResponse = await apiClient.post(
        "/api/payments",
        {
          customerName,
          customerEmail: customerEmail || undefined,
          customerPhone: customerPhone || undefined,
          // One item for the amount, so the request shows its tax like an
          // invoice: the server adds the tax and works out the total.
          lineItems: [{ label: description.slice(0, 200), kind: "product", quantity: 1, unitPrice: amount }],
          taxRate: tax.rate,
          currency: "usd",
          description,
          dueDate: paymentForm.dueDate || undefined,
          notes: paymentForm.notes?.trim() || undefined,
          purpose: paymentForm.purpose || "other",
          leadId: paymentForm.leadId || undefined,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      const payment = createResponse.data?.data;
      const paymentId = payment?._id || payment?.id;

      if (!paymentId) {
        throw new Error("Payment was created without an ID");
      }

      // The invoice goes to the customer's email (and phone, if there is one)
      // with a private link to pay, so they don't need an account (2026-12-09).
      // The server says how it went out, or why it couldn't.
      try {
        const sent = await apiClient.post(
          `/api/payments/${paymentId}/request`,
          {},
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );
        const sentMessage = typeof sent.data?.message === "string" && sent.data.message ? sent.data.message : "Invoice sent.";
        addToast("success", `Payment created. ${sentMessage}`);
      } catch (requestError: unknown) {
        addToast(
          "error",
          `Payment created. ${userErrorMessage(requestError, "send this invoice")} You can send it again from the Payments page.`,
        );
      }

      setPaymentOpen(false);
      setPaymentForm(EMPTY_PAYMENT_FORM);
    } catch (error: unknown) {
      // The window stays open with what was typed, and says what to fix.
      setPaymentError(userErrorMessage(error, "create this payment request"));
    } finally {
      setIsCreatingPayment(false);
    }
  };

  const handleCalculateQuote = async (formData: any) => {
    try {
      const token = await getToken();
      if (!token) {
        throw new Error("Your session has ended. Please sign in again.");
      }

      const leadVehicle = selectedLead?.vehicle as any;

      const quoteVehicleWithId = quoteVehicle as Vehicle & {
        _id?: string;
      };

      const rawVehicleId =
        leadVehicle?.vehicleId?._id ||
        leadVehicle?.vehicleId ||
        leadVehicle?.inventoryVehicleId?._id ||
        leadVehicle?.inventoryVehicleId ||
        leadVehicle?._id ||
        leadVehicle?.id ||
        quoteVehicleWithId?._id ||
        quoteVehicleWithId?.id;

      const databaseVehicleId = isMongoObjectId(String(rawVehicleId || ""))
        ? String(rawVehicleId).trim()
        : undefined;

      const vehicleName = [
        quoteVehicle?.year,
        quoteVehicle?.make,
        quoteVehicle?.model,
      ]
        .filter(Boolean)
        .join(" ");

      /*
       * Send a MongoDB ID only when it is valid. Also include the vehicle
       * snapshot directly so VIN and vehicle details are not lost when a CRM
       * lead only contains a stock number instead of an inventory ObjectId.
       */
      const payload = {
        ...formData,
        ...(databaseVehicleId ? { vehicleId: databaseVehicleId } : {}),
        vehicleName: vehicleName || undefined,
        vin:
          quoteVehicle?.vin ||
          leadVehicle?.vin ||
          leadVehicle?.VIN ||
          leadVehicle?.vinNumber ||
          undefined,
        stockNumber:
          quoteVehicle?.stockNumber ||
          leadVehicle?.stockNumber ||
          leadVehicle?.stock ||
          undefined,
        vehicleLocation:
          quoteVehicle?.location ||
          leadVehicle?.location ||
          undefined,
        vehiclePrice:
          Number(quoteVehicle?.price || leadVehicle?.price) || undefined,
        toZip: formData.zipCode,
        toAddress: formData.fullAddress,
        // Links the quote to this exact lead, not another lead with the same email.
        ...(selectedLead?._id ? { leadId: selectedLead._id } : {}),
      };

      await apiClient.post("/api/quotes", payload, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (selectedLead?._id) announceLeadShipmentsChanged(selectedLead._id);
      addToast("success", "Shipping Quote Calculated & Saved");
      setShippingOpen(false);
    } catch (error: unknown) {
      // The quote window shows this inside itself and keeps what was typed.
      throw new Error(userErrorMessage(error, "create this shipping quote"));
    }
  };

  const handleUpdateSelectedLeadDetails = async (changes: any) => {
    if (!selectedLead?._id) {
      throw new Error("No lead selected");
    }

    const lastDigits = (value: unknown) => String(value || "").replace(/\D/g, "").slice(-10);
    const restrictedContactChange =
      isContactRestrictedStatus(selectedLead.status) &&
      ((changes.email !== undefined &&
        String(changes.email || "").trim().toLowerCase() !== String(selectedLead.email || "").trim().toLowerCase()) ||
        (changes.phone !== undefined && lastDigits(changes.phone) !== lastDigits(selectedLead.phone)));
    if (restrictedContactChange && !changes.restrictionReason) {
      const restrictionReason = await new Promise<string | null>((resolve) => setContactReasonRequest({ resolve }));
      if (!restrictionReason) throw new Error("Contact change cancelled");
      changes = { ...changes, restrictionReason };
    }

    try {
      const token = await getToken();
      if (!token) throw new Error("Authentication required");

      const response = await apiClient.patch(
        `/api/leads/${selectedLead._id}/details`,
        changes,
        { headers: { Authorization: `Bearer ${token}` } },
      );

      const updatedLead =
        response.data?.data?.lead ||
        response.data?.data ||
        response.data?.lead ||
        response.data;

      if (updatedLead?._id) {
        const smsConsent = updatedLead.smsConsent ?? selectedLead.smsConsent;
        const nextLead = { ...updatedLead, smsConsent };
        rememberLeadDetails(leadDetailsRef.current, updatedLead._id, leadDetails(nextLead));
        _setSelectedLead(nextLead);
      }

      await refetch();
      addToast("success", "Lead details updated");
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        "Lead details could not be updated";
      addToast("error", message);
      throw error;
    }
  };

  const addToastRef = React.useRef(addToast);
  const updateLeadEverywhereRef = React.useRef(updateLeadEverywhere);
  React.useEffect(() => {
    addToastRef.current = addToast;
    updateLeadEverywhereRef.current = updateLeadEverywhere;
  });
  const refreshLeadReps = React.useCallback(
    async (leadId: string) => {
      try {
        const token = await getToken();
        const response = await apiClient.get(`/api/leads/${leadId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const fresh = response.data?.data;
        if (fresh?._id !== leadId) return;
        updateLeadEverywhereRef.current(leadId, (lead) => ({
          ...lead,
          assignedTo: fresh.assignedTo ? String(fresh.assignedTo) : null,
          assignedAt: fresh.assignedAt ?? null,
          onlineRep: fresh.onlineRep ? String(fresh.onlineRep) : null,
          splitRep: (fresh.splitRep || null) as SplitRep | null,
          soldCredit: fresh.soldCredit ?? null,
        }));
      } catch {}
    },
    [getToken],
  );
  const refreshRepsAfterConflict = React.useCallback(
    async (leadId: string, error: unknown) => {
      if ((error as { response?: { status?: number } })?.response?.status === 409) await refreshLeadReps(leadId);
    },
    [refreshLeadReps],
  );
  const selectedSalesRepId = assigneeIdOf(selectedLead?.assignedTo);
  const selectedOnlineRepId = assigneeIdOf(selectedLead?.onlineRep);
  const selectedLeadCombined = Boolean(selectedLead?.combinedInto?.leadId);
  const assignSelectedLead = React.useCallback(
    async (userId: string | null) => {
      if (!selectedLeadId) {
        throw new Error("No lead selected");
      }
      let saved;
      try {
        saved = await assignLead({ id: selectedLeadId, assignedTo: userId, expectedAssignedTo: selectedSalesRepId });
      } catch (error) {
        await refreshRepsAfterConflict(selectedLeadId, error);
        throw error;
      }
      const fresh = saved?.data;
      const nextOwner = fresh ? (fresh.assignedTo ? String(fresh.assignedTo) : null) : userId || null;
      _setSelectedLead((current) =>
        current && current._id === selectedLeadId
          ? {
              ...current,
              assignedTo: nextOwner,
              assignedAt: nextOwner ? fresh?.assignedAt ?? new Date().toISOString() : null,
              assignmentHistory: Array.isArray(fresh?.assignmentHistory) ? fresh.assignmentHistory : current.assignmentHistory,
              splitRep: fresh ? ((fresh.splitRep || null) as SplitRep | null) : current.splitRep,
              onlineRep: fresh ? (fresh.onlineRep ? String(fresh.onlineRep) : null) : current.onlineRep,
              soldCredit: fresh ? (fresh.soldCredit ?? null) : current.soldCredit,
            }
          : current,
      );
    },
    [selectedLeadId, selectedSalesRepId, assignLead, refreshRepsAfterConflict],
  );
  const saveOnlineRep = React.useCallback(
    async (userId: string | null) => {
      if (!selectedLeadId) {
        throw new Error("No lead selected");
      }
      let saved;
      try {
        saved = await setOnlineRep({ id: selectedLeadId, userId, expectedUserId: selectedOnlineRepId });
      } catch (error) {
        await refreshRepsAfterConflict(selectedLeadId, error);
        throw error;
      }
      const data = saved?.data;
      const nextOnlineRep = data ? (data.onlineRep ? String(data.onlineRep) : null) : userId || null;
      updateLeadEverywhereRef.current(selectedLeadId, (lead) => ({
        ...lead,
        onlineRep: nextOnlineRep,
        ...(data
          ? {
              assignedTo: data.assignedTo ? String(data.assignedTo) : null,
              splitRep: (data.splitRep || null) as SplitRep | null,
            }
          : {}),
      }));
      if (saved?.message !== "No change") {
        addToastRef.current("success", nextOnlineRep ? "Online rep saved" : "Online rep removed");
      }
    },
    [selectedLeadId, selectedOnlineRepId, setOnlineRep, refreshRepsAfterConflict],
  );
  const salesConfirm = useConfirmedAssign(selectedLead?.assignedTo, assignSelectedLead, "sales");
  const onlineConfirm = useConfirmedAssign(selectedLead?.onlineRep, saveOnlineRep, "online");
  const salesAssign = salesConfirm.assign;
  const onlineAssign = onlineConfirm.assign;
  const selectedSplitId = selectedLead?.splitRep?.userId ? String(selectedLead.splitRep.userId) : null;
  const salesMemberFilter = React.useCallback(
    (memberId: string) => !isOnlineRep(memberId) && memberId !== selectedOnlineRepId,
    [isOnlineRep, selectedOnlineRepId],
  );
  const onlineMemberFilter = React.useCallback(
    (memberId: string) => isOnlineRep(memberId) && memberId !== selectedSalesRepId && memberId !== selectedSplitId,
    [isOnlineRep, selectedSalesRepId, selectedSplitId],
  );
  const actionBarOnline = mySlot === "online";
  const meInSalesSpot = Boolean(currentUserId) && (salesConfirm.isMine || selectedSplitId === currentUserId);
  const soldAssignLocked = Boolean(
    selectedLead && LEAD_STATUS_CATEGORIES.Sold.includes(String(selectedLead.status || "")) && !reviewSummary?.canMerge,
  );
  const assignSelectedLeadToMe = React.useMemo(() => {
    if (!currentUserId || !selectedLeadId || selectedLeadCombined) return undefined;
    if (mySlot === "online") return onlineConfirm.isMine || meInSalesSpot ? undefined : () => onlineAssign(currentUserId);
    if (mySlot === "sales") return salesConfirm.isMine ? undefined : () => salesAssign(currentUserId);
    return undefined;
  }, [currentUserId, selectedLeadId, selectedLeadCombined, mySlot, onlineConfirm.isMine, meInSalesSpot, onlineAssign, salesConfirm.isMine, salesAssign]);

  const showLeadsPanel =
    !selectedLead || viewportMode === "wide";

  const handleRepFilter = (spot: "sales" | "online", value: string | null) => {
    if (value) setAssignmentFilter("all");
    if (spot === "online") {
      setOnlineRepFilter(value);
    } else {
      setSalesRepFilter(value);
    }
    setCurrentPage(1);
    cancelAutoSelect();
    setSelectedLead(null);
  };

  const handleHandledByFilter = (userId: string | null) => {
    setHandledByFilterId(userId);
    setCurrentPage(1);
    cancelAutoSelect();
    setSelectedLead(null);
  };

  const handleCustomerAreaFilter = (area: string | null) => {
    setCustomerAreaFilter(area);
    setCurrentPage(1);
    cancelAutoSelect();
    setSelectedLead(null);
  };

  const handleStockLetterFilter = (letter: string | null) => {
    setStockLetterFilter(letter);
    setCurrentPage(1);
    cancelAutoSelect();
    setSelectedLead(null);
  };

  const handleAppointmentDatesFilter = (value: LeadAppointmentDatesValue) => {
    if (value.appointmentFrom && value.appointmentTo && value.appointmentFrom > value.appointmentTo) return;
    if (value.bookedFrom && value.bookedTo && value.bookedFrom > value.bookedTo) return;
    setAppointmentDates(value);
    setCurrentPage(1);
    cancelAutoSelect();
    setSelectedLead(null);
  };

  const handleNeedsReplyFilter = (value: boolean) => {
    setNeedsReplyFilter(value);
    if (!value && waitingBucketRef.current) {
      waitingBucketRef.current = false;
      setMyLeadsBucket("open");
    }
    setCurrentPage(1);
    cancelAutoSelect();
    setSelectedLead(null);
  };

  const showMyWaitingCustomers = () => {
    setActiveStatusCategory(null);
    setStatusFilter(null);
    handleSourceFilterChange(null);
    handleClearDateFilter();
    setLocationFilter(null);
    setLeadTypeFilter(null);
    setHandledByFilterId(null);
    setCustomerAreaFilter(null);
    setStockLetterFilter(null);
    setAppointmentDates(EMPTY_APPOINTMENT_DATES);
    setSearchQuery("");
    setAssignmentFilter("mine");
    setSalesRepFilter(null);
    setOnlineRepFilter(null);
    setMyLeadsBucket("all");
    waitingBucketRef.current = true;
    linkedSearchBucketRef.current = false;
    handleNeedsReplyFilter(true);
  };

  const dateFilterActive = dateFilter.preset !== "all" || Boolean(dateFilter.from) || Boolean(dateFilter.to);
  const salesRepFilterName = repFilterLabel(salesRepFilter, currentUserId, teamMembers);
  const onlineRepFilterName = repFilterLabel(onlineRepFilter, currentUserId, teamMembers);
  const handledByFilterName = handledByFilterId
    ? handledByFilterId === currentUserId
      ? "Me"
      : teamMembers.find((member: { _id: string; name: string }) => member._id === handledByFilterId)?.name || "Team member"
    : null;
  const activeFilterChips: LeadsActiveFilterChip[] = [
    ...(statusFilter && statusFilter !== "Inbound Calls"
      ? [{
          key: "status",
          label: `Status: ${getLeadStatusStyle(statusFilter).label}`,
          onRemove: () => {
            setActiveStatusCategory(null);
            setStatusFilter(null);
            setCurrentPage(1);
            setSelectedLead(null);
          },
        }]
      : !statusFilter && statusCategory
        ? [{
            key: "status-group",
            label: `Status: ${LEAD_STATUS_CATEGORY_LABEL[statusCategory]}`,
            onRemove: () => {
              setActiveStatusCategory(null);
              setCurrentPage(1);
              setSelectedLead(null);
            },
          }]
        : []),
    ...(salesRepFilterName
      ? [{ key: "sales-rep", label: `Sales rep: ${salesRepFilterName}`, onRemove: () => handleRepFilter("sales", null) }]
      : []),
    ...(onlineRepFilterName
      ? [{ key: "online-rep", label: `Online rep: ${onlineRepFilterName}`, onRemove: () => handleRepFilter("online", null) }]
      : []),
    ...(handledByFilterName ? [{ key: "handled-by", label: `Handled by: ${handledByFilterName}`, onRemove: () => handleHandledByFilter(null) }] : []),
    ...(customerAreaFilter ? [{ key: "customer-area", label: `Area: ${customerAreaFilterLabel(customerAreaFilter)}`, onRemove: () => handleCustomerAreaFilter(null) }] : []),
    ...(stockLetterFilter ? [{ key: "stock-letter", label: `Stock: ${stockLetterFilter}`, onRemove: () => handleStockLetterFilter(null) }] : []),
    ...(needsReplyFilter ? [{ key: "needs-reply", label: "Needs reply", onRemove: () => handleNeedsReplyFilter(false) }] : []),
    ...(appointmentDates.appointmentFrom || appointmentDates.appointmentTo
      ? [{
          key: "appointment-date",
          label: `Appt: ${dayRangeLabel(appointmentDates.appointmentFrom, appointmentDates.appointmentTo)}`,
          onRemove: () => handleAppointmentDatesFilter({ ...appointmentDates, appointmentFrom: "", appointmentTo: "" }),
        }]
      : []),
    ...(appointmentDates.bookedFrom || appointmentDates.bookedTo
      ? [{
          key: "appointment-booked",
          label: `Booked: ${dayRangeLabel(appointmentDates.bookedFrom, appointmentDates.bookedTo)}`,
          onRemove: () => handleAppointmentDatesFilter({ ...appointmentDates, bookedFrom: "", bookedTo: "" }),
        }]
      : []),
    ...(leadTypeFilter
      ? [{
          key: "lead-type",
          label: `Type: ${leadTypeLabel(leadTypeFilter)}`,
          onRemove: () => {
            setLeadTypeFilter(null);
            setCurrentPage(1);
            setSelectedLead(null);
          },
        }]
      : []),
    ...(sourceFilter
      ? [{
          key: "source",
          label: `Source: ${sourceFilter}`,
          onRemove: () => {
            handleSourceFilterChange(null);
            setSelectedLead(null);
          },
        }]
      : []),
    ...(locationFilter
      ? [{
          key: "location",
          label: `Location: ${locationFilter}`,
          onRemove: () => {
            setLocationFilter(null);
            setCurrentPage(1);
            setSelectedLead(null);
          },
        }]
      : []),
    ...(dateFilterActive
      ? [{
          key: "date",
          label: `Date: ${LEAD_DATE_PRESET_OPTIONS.find((option) => option.value === dateFilter.preset)?.label || "Custom"}`,
          onRemove: () => {
            handleClearDateFilter();
            setSelectedLead(null);
          },
        }]
      : []),
    ...(isMobile && sortBy !== DEFAULT_LEAD_SORT
      ? [{
          key: "sort",
          label: `Sort: ${LEAD_SORT_OPTIONS.find((option) => option.value === sortBy)?.label || sortBy}`,
          onRemove: () => {
            setSortBy(DEFAULT_LEAD_SORT);
            setCurrentPage(1);
          },
        }]
      : []),
  ];

  if (!statusFilter && myLeadsBucket !== "open") {
    activeFilterChips.unshift({
      key: "my-leads-bucket",
      label: myLeadsBucket === "closed" ? "Status: Closed leads" : myLeadsView ? "Status: All my leads" : "Status: All leads",
      onRemove: () => {
        waitingBucketRef.current = false;
        linkedSearchBucketRef.current = false;
        setMyLeadsBucket("open");
        setCurrentPage(1);
        setSelectedLead(null);
      },
    });
  }

  const clearAllFilters = () => {
    setActiveStatusCategory(null);
    setStatusFilter(null);
    setMyLeadsBucket("open");
    linkedSearchBucketRef.current = false;
    handleSourceFilterChange(null);
    handleClearDateFilter();
    setLocationFilter(null);
    setLeadTypeFilter(null);
    setSalesRepFilter(null);
    setOnlineRepFilter(null);
    setHandledByFilterId(null);
    setCustomerAreaFilter(null);
    setStockLetterFilter(null);
    setNeedsReplyFilter(false);
    setAppointmentDates(EMPTY_APPOINTMENT_DATES);
    if (isMobile) setSortBy(DEFAULT_LEAD_SORT);
    setCurrentPage(1);
    setSelectedLead(null);
  };

  const selectedMentionId = selectedMention && selectedLead?._id === selectedMention.leadId ? selectedMention.id : null;

  const openMention = (mention: LeadMentionItem) => {
    setSelectedMention({ id: mention.id, leadId: mention.leadId });
    highlightSeqRef.current += 1;
    setHighlight({ leadId: mention.leadId, noteId: mention.noteId, seq: highlightSeqRef.current });
    pendingMentionCompleteRef.current = mention.completedAt ? null : { leadId: mention.leadId, mentionId: mention.id };
    stayOnLeadIdRef.current = mention.leadId;
    setPendingLeadId(mention.leadId);
  };

  const openTask = (leadId: string) => {
    dropPendingOpen();
    const found = leads.find((lead) => lead._id === leadId);
    if (found) setSelectedLead(found);
    else setPendingLeadId(leadId);
  };

  const dropPendingOpen = () => {
    cancelAutoSelect();
    pendingMentionCompleteRef.current = null;
    stayOnLeadIdRef.current = null;
    combinedHopsRef.current = 0;
    setPendingLeadId(null);
    setHighlight(null);
    setSelectedMention(null);
  };

  const selectLeadFromList = (lead: Lead | null) => {
    dropPendingOpen();
    setSelectedLead(lead);
  };

  const unassignedView =
    inboxView === "leads" &&
    assignmentFilter === "all" &&
    salesRepFilter === UNASSIGNED_FILTER_VALUE &&
    statusFilter !== "Inbound Calls";

  const toggleUnassigned = () => {
    dropPendingOpen();
    if (unassignedView) {
      handleRepFilter("sales", null);
      return;
    }
    setInboxView("leads");
    setStatusFilter((current) => (current === "Inbound Calls" ? null : current));
    handleRepFilter("sales", UNASSIGNED_FILTER_VALUE);
  };

  const inboxTabList = currentUserId ? (
    <div
      role="tablist"
      aria-label="Lead lists"
      className="col-span-2 flex min-w-0 gap-0.5 rounded-xl p-1 min-[360px]:gap-1"
      style={{ background: "var(--input-bg)", border: "1px solid var(--input-border)" }}
    >
      {(["mine", "all", "mentioned", "others", "tasks"] as const).map((key) => {
        const selected =
          key === "mentioned" || key === "others" || key === "tasks"
            ? inboxView === key
            : inboxView === "leads" && assignmentFilter === key && !(key === "all" && (salesRepFilter || onlineRepFilter));
        const label = key === "mine" ? "My Leads" : key === "all" ? "All Leads" : key === "mentioned" ? "Mentioned" : key === "tasks" ? "My Tasks" : "Others";
        const newCount = key === "mine" ? assignedNewCount : key === "mentioned" ? mentionCount : key === "tasks" ? followUpCounts.due : 0;
        const total = key === "all" ? inboxTabTotals.open : key === "others" ? inboxTabTotals.others : key === "mine" ? assignedLeads.open ?? assignedLeads.total : key === "tasks" ? followUpCounts.open : null;
        const newLabel =
          key === "mine"
            ? `${newCount} new lead${newCount === 1 ? "" : "s"} assigned to you`
            : key === "tasks"
              ? `${newCount} task${newCount === 1 ? "" : "s"} due now`
              : `${newCount} new mention${newCount === 1 ? "" : "s"}`;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => {
              dropPendingOpen();
              setSelectedLead(null);
              window.requestAnimationFrame(() => {
                document.querySelector<HTMLElement>(`[data-testid="inbox-tab-${key}"]`)?.focus();
              });
              if (key === "mentioned") {
                setInboxView("mentioned");
                return;
              }
              if (key === "tasks") {
                setInboxView("tasks");
                setSelectMode(false);
                setSelectedLeadIds(new Set());
                return;
              }
              if (key === "others") {
                setInboxView("others");
                setSelectMode(false);
                setSelectedLeadIds(new Set());
                setCurrentPage(1);
                return;
              }
              setInboxView("leads");
              setAssignmentFilter(key);
              setSalesRepFilter(null);
              setOnlineRepFilter(null);
              setCurrentPage(1);
            }}
            title={key === "others" ? "Emails and contacts marked Not a lead or Test Lead" : undefined}
            className={cn(
              "flex min-h-11 min-w-0 flex-auto flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1 outline-none min-[360px]:px-1 transition-colors focus-visible:ring-2 focus-visible:ring-emerald-500/50 md:min-h-10",
              selected
                ? "bg-emerald-600 text-white shadow-sm dark:bg-[#1f6644]"
                : "hover:bg-slate-900/5 dark:hover:bg-white/5",
            )}
            style={selected ? undefined : { color: "var(--text-secondary)" }}
            data-testid={`inbox-tab-${key}`}
          >
            <span className={cn("max-w-full truncate text-[10px] leading-tight min-[360px]:text-[12px] md:text-[11px]", selected ? "font-bold" : "font-semibold")}>
              {label}
            </span>
            {total !== null ? (
              leadStatusCountsLoading && key !== "mine" && key !== "tasks" ? (
                <span className="h-4" aria-hidden />
              ) : (
                <span
                  className={cn("flex h-4 max-w-full items-center overflow-hidden whitespace-nowrap text-[11px] font-medium leading-4 tabular-nums", selected ? "text-white/80" : "")}
                  style={selected ? undefined : { color: "var(--text-tertiary)" }}
                  aria-label={key === "others" ? `${total} in Others` : key === "mine" ? `${total} open leads assigned to you` : key === "tasks" ? `${total} open tasks` : `${total} open leads`}
                  data-testid={`inbox-tab-${key}-count`}
                >
                  {total >= 10000 ? `${Math.floor(total / 1000)}k` : total.toLocaleString("en-US")}
                  {(key === "mine" || key === "tasks") && newCount > 0 && (
                    <span
                      className={cn(
                        "ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none",
                        selected ? "bg-white/25 text-white" : key === "tasks" ? "bg-red-500 text-white" : "bg-emerald-500 text-white",
                      )}
                      aria-label={newLabel}
                      title={newLabel}
                      data-testid={key === "tasks" ? "my-tasks-due-count" : "my-leads-new-count"}
                    >
                      {newCount > 99 ? "99+" : newCount}
                    </span>
                  )}
                </span>
              )
            ) : newCount > 0 ? (
              <span
                className={cn(
                  "inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1.5 text-[10px] font-bold leading-none tabular-nums",
                  selected ? "bg-white/25 text-white" : key === "mine" ? "bg-emerald-500 text-white" : "bg-blue-500 text-white",
                )}
                aria-label={newLabel}
                data-testid={key === "mine" ? "my-leads-new-count" : "mentioned-new-count"}
              >
                {newCount > 99 ? "99+" : newCount}
              </span>
            ) : (
              <span
                className={cn("h-4 text-[11px] font-medium leading-4 tabular-nums", selected ? "text-white/80" : "")}
                style={selected ? undefined : { color: "var(--text-tertiary)" }}
                aria-label={key === "mine" ? "No new leads assigned to you" : "No new mentions"}
              >
                0
              </span>
            )}
          </button>
        );
      })}
    </div>
  ) : null;

  const showConversationPanel =
    Boolean(selectedLead) || viewportMode === "wide";

  const narrowActions = viewportMode === "narrow" && Boolean(selectedLead);
  const replyComposerShown =
    Boolean(selectedLead) &&
    !(
      linkedChatTarget ||
      isNotALeadStatus(selectedLead?.status) ||
      (selectedLead &&
        conversationMeta[selectedLead._id]?.composer?.blocked &&
        conversationMeta[selectedLead._id]?.status === selectedLead.status)
    );
  const closedNoteShown = Boolean(selectedLead) && !replyComposerShown;

  const showDetailsPanel =
    Boolean(selectedLead) && showLeadDetails;

  const leadTextSizeItems = (
    <>
      <DropdownMenuLabel className="text-xs text-muted-foreground">Text size</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={leadTextSize} onValueChange={changeLeadTextSize} aria-label="Text size">
        {LEAD_TEXT_SIZE_OPTIONS.map((option) => (
          <DropdownMenuRadioItem key={option.value} value={option.value} data-testid={`lead-text-size-${option.value}`}>
            <span style={{ fontSize: `${Math.round(14 * option.scale)}px` }}>{option.label}</span>
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );

  return (
    <div
      ref={rootRef}
      className={cn("ss4 flex h-full min-h-0 flex-col")}
      data-theme={theme}
      data-viewport-mode={viewportMode}
      data-has-active-lead={selectedLead ? "true" : "false"}
      data-details-expanded={showLeadDetails ? "true" : "false"}
      data-lead-text={leadTextSize}
      style={{ "--lead-text-scale": leadTextScale } as React.CSSProperties}
    >
      <React.Suspense fallback={null}>
        <LeadLinkWatcher onChange={handleUrlChange} />
      </React.Suspense>
      {/* ── TOPBAR ── */}
      {/* The mobile version stays compact by default. Full sync information is
          available on demand instead of permanently taking vertical space. */}
      <header
        className={cn(
          "ss4-topbar shrink-0",
          selectedLead && "hidden lg:block",
        )}
      >
        <div
          className={cn(
            "@container flex min-h-12 items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-5",
            selectedLead ? "sm:min-h-11 sm:py-1.5" : "sm:min-h-13 sm:py-3",
          )}
          data-testid="lead-inbox-topbar"
        >
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <div className="ss4-logo-mark flex h-8 w-8 shrink-0 items-center justify-center max-[359px]:hidden sm:max-lg:@max-[30rem]:hidden lg:@max-[45.75rem]:hidden xl:@max-[49.75rem]:hidden">
              <Mail className="h-3.5 w-3.5" style={{ color: "#fff" }} />
            </div>

            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-2">
                <h1
                  className="ss4-display truncate font-bold leading-tight tracking-tight"
                  style={{ fontSize: 17, color: "var(--text-primary)" }}
                >
                  Lead Inbox
                </h1>

                {total > 0 && (
                  <span
                    className="ss4-badge inline-flex shrink-0 items-center tabular-nums"
                    style={{ borderRadius: 10 }}
                  >
                    {total}
                  </span>
                )}

                {liveUpdates !== null && (
                  <span
                    role="status"
                    data-testid="leads-live-updates"
                    aria-label={liveUpdates ? "Live updates on" : "Reconnecting live updates"}
                    title={liveUpdates
                      ? "New leads and messages show up here as they arrive."
                      : "Reconnecting. New leads still show within 30 seconds."}
                    className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold"
                    style={{ color: liveUpdates ? "var(--accent-text)" : "#d97706" }}
                  >
                    <span
                      className={cn("h-1.5 w-1.5 rounded-full", !liveUpdates && "animate-pulse")}
                      style={{ background: liveUpdates ? "var(--accent)" : "#f59e0b" }}
                    />
                    <span className="max-[420px]:sr-only lg:max-xl:sr-only">{liveUpdates ? "Live updates" : "Reconnecting…"}</span>
                  </span>
                )}
              </div>

              {/* Compact status on phones */}
              <button
                type="button"
                onClick={() =>
                  setIsInboxSummaryExpanded((expanded) => !expanded)
                }
                className="mt-0.5 flex max-w-full items-center gap-1.5 text-left sm:hidden"
                aria-expanded={isInboxSummaryExpanded}
                aria-label="Show lead inbox sync information"
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{
                    background: centralConnected
                      ? "var(--accent)"
                      : "var(--text-tertiary)",
                  }}
                />
                <span
                  className="truncate text-[11px] font-medium"
                  style={{
                    color: centralConnected
                      ? "var(--accent-text)"
                      : "var(--text-tertiary)",
                  }}
                >
                  {centralConnected ? "Live sync" : "Gmail sync off"}
                </span>
                <ChevronDown
                  className={cn(
                    "h-3 w-3 shrink-0 transition-transform",
                    isInboxSummaryExpanded && "rotate-180",
                  )}
                  style={{ color: "var(--text-tertiary)" }}
                />
              </button>

              {/* Full status remains visible from the sm breakpoint upward */}
              <div className={cn("mt-0.5 hidden", !selectedLead && "sm:block")}>
                <SyncStatus
                  connected={centralConnected}
                  email={centralEmail}
                  sourceEmail={LEADS_SOURCE_EMAIL}
                  lastSyncTime={lastSyncTime}
                  statusLoaded={centralStatusLoaded}
                />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <div className="hidden sm:block">
              <LeadsLocationDropdown
                value={locationFilter}
                options={locationFilterTabs}
                counts={leadLocationCounts}
                onChange={(key) => {
                  setLocationFilter(key);
                  setCurrentPage(1);
                  setSelectedLead(null);
                }}
              />
            </div>

            <button
              type="button"
              onClick={toggleUnassigned}
              aria-pressed={unassignedView}
              className="ss4-pill-btn hidden h-8 w-8 items-center justify-center p-0 text-[12px] font-medium transition-all sm:flex lg:@max-[45.75rem]:hidden xl:@max-[49.75rem]:hidden @min-[62.25rem]:w-auto @min-[62.25rem]:gap-1.5 @min-[62.25rem]:px-2.5"
              style={unassignedView ? { background: "var(--accent-muted)", borderColor: "var(--accent)", color: "var(--accent-text)" } : undefined}
              title="Show leads with no sales rep yet"
              aria-label="Show leads with no sales rep yet"
              data-testid="unassigned-toggle-topbar"
            >
              <UserX className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
              <span className="hidden @min-[62.25rem]:inline">No sales rep</span>
            </button>

            <NewLeadMenu onSelect={handleNewAction} />

            {((reviewSummary?.pending || 0) > 0 || reviewSummary?.canResolve) && (
              <button
                onClick={() => setReviewOpen(true)}
                className="ss4-pill-btn relative flex h-9 w-9 items-center justify-center p-0 text-[12px] font-medium transition-all sm:h-8 sm:w-8 lg:w-auto lg:gap-1.5 lg:px-2.5"
                title="Needs review"
                aria-label="Needs review"
              >
                <ListChecks className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                <span className="hidden lg:inline">Needs review</span>
                {(reviewSummary?.pending || 0) > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white lg:static lg:h-4">
                    {reviewSummary!.pending > 99 ? "99+" : reviewSummary!.pending}
                  </span>
                )}
              </button>
            )}

            <button
              onClick={syncAndRefresh}
              data-testid="leads-refresh-button"
              disabled={!centralConnected || isWorkerSyncing || localIsSyncing}
              className="ss4-pill-btn hidden h-8 w-8 items-center justify-center p-0 text-[12px] font-medium transition-all disabled:cursor-not-allowed disabled:opacity-30 sm:flex sm:h-8 lg:w-auto lg:gap-1.5 lg:px-2.5"
              title="Refresh leads"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 sm:h-3 sm:w-3 ${isWorkerSyncing || localIsSyncing ? "animate-spin" : ""
                  }`}
              />
              <span className="hidden lg:inline">
                {isWorkerSyncing || localIsSyncing ? "Syncing…" : "Refresh"}
              </span>
            </button>

            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="ss4-theme-btn hidden h-8 w-8 shrink-0 items-center justify-center sm:flex sm:h-7 sm:w-7"
                  title="Text size"
                  aria-label="Text size"
                  data-testid="lead-text-size-button"
                >
                  <ALargeSmall className="h-3.5 w-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48" data-testid="lead-text-size-menu">
                {leadTextSizeItems}
              </DropdownMenuContent>
            </DropdownMenu>

            <button
              onClick={toggleTheme}
              className="ss4-theme-btn hidden h-8 w-8 shrink-0 items-center justify-center sm:flex sm:h-7 sm:w-7"
              title="Toggle theme"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>

            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="ss4-pill-btn flex h-9 w-9 items-center justify-center p-0 sm:hidden"
                  title="More"
                  aria-label="More lead actions"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem
                  data-testid="leads-refresh-menu-item"
                  disabled={!centralConnected || isWorkerSyncing || localIsSyncing}
                  onSelect={() => void syncAndRefresh()}
                >
                  <RefreshCw />
                  {isWorkerSyncing || localIsSyncing ? "Syncing…" : "Refresh leads"}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={toggleTheme}>
                  {theme === "dark" ? <Sun /> : <Moon />}
                  {theme === "dark" ? "Light mode" : "Dark mode"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {leadTextSizeItems}
              </DropdownMenuContent>
            </DropdownMenu>

          </div>
        </div>

        {/* Expandable sync information for small screens */}
        {isInboxSummaryExpanded && (
          <div
            className="border-t px-3 py-2 sm:hidden"
            style={{
              borderColor: "var(--border-1)",
              background: "var(--bg-elevated)",
            }}
          >
            <SyncStatus
              connected={centralConnected}
              email={centralEmail}
              sourceEmail={LEADS_SOURCE_EMAIL}
              lastSyncTime={lastSyncTime}
              statusLoaded={centralStatusLoaded}
            />
          </div>
        )}
      </header>

      <div className="relative z-50 h-0">
        <ToastStack
          toasts={toasts}
          dismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))}
          className={cn(
            "absolute inset-x-3 sm:left-auto sm:right-5 sm:w-full sm:max-w-sm",
            selectedLead ? "top-[3.75rem]" : "top-2",
            "lg:fixed lg:left-auto lg:right-5 lg:top-auto lg:bottom-5",
          )}
        />
      </div>

      {/* ── BODY ── */}
      {statusFilter === "Inbound Calls" ? (
        <div
          className="flex-1 overflow-auto p-6"
          style={{ background: "var(--bg-base)" }}
        >
          {embedded ? (
            <div className="mx-auto flex max-w-sm flex-col items-center gap-3 text-center" data-testid="inbound-calls-embedded">
              <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                Calls open in a full Suprah tab, where you can answer, hang up, mute and hold.
              </p>
              <button
                type="button"
                onClick={() => window.open("/crm/leads", "_blank", "noopener,noreferrer")}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <ExternalLink className="h-4 w-4" />
                Open Suprah to see calls
              </button>
            </div>
          ) : (
            <InboundCallsTab />
          )}
        </div>
      ) : (
        <ConversationWorkspace
          viewportMode={viewportMode}
          hasSelection={Boolean(selectedLead)}
          detailsExpanded={showLeadDetails}
          className="bg-(--bg-base)"
        >
          {/* SHARED CONVERSATION LIST PANEL */}
          {showLeadsPanel && (
            <aside
              className="cw-list-slot flex min-h-0 min-w-0 shrink-0 flex-col border-r"
              style={{
                background: "var(--bg-elevated)",
                borderColor: "var(--border-1)",
              }}
            >
              {inboxView === "mentioned" && currentUserId ? (
                <MentionsList
                  enabled
                  newCount={mentionCount}
                  tabs={inboxTabList}
                  selectedMentionId={selectedMentionId}
                  status={mentionStatus}
                  onStatusChange={setMentionStatus}
                  page={mentionPage}
                  onPageChange={setMentionPage}
                  search={mentionSearch}
                  onSearchChange={setMentionSearch}
                  onOpen={openMention}
                  onCompleteAll={(asOf) => completeMentions({ all: true, ...(asOf ? { before: asOf } : {}) })}
                />
              ) : inboxView === "tasks" && currentUserId ? (
                <MyTasksList tabs={inboxTabList} selectedLeadId={selectedLead?._id ?? null} onOpen={openTask} />
              ) : (
              <LeadsList
                activeCalls={activeCalls}
                timeMode={othersView ? "customer" : sortBy === "latest_activity" ? "all" : sortBy === "last_attempt" ? "attempt" : sortBy === "oldest" ? "created" : "customer"}
                currentUserId={currentUserId}
                showCampaign={!othersView && isCampaignLeadType(leadTypeFilter)}
                title={othersView ? "Others" : "Inquiries & Leads"}
                subtitle={othersView ? "Not a lead" : "Lead Inbox"}
                emptyTitle={othersView ? "Nothing in Others" : undefined}
                emptyHint={othersView ? "Emails and contacts marked Not a lead or Test Lead show up here. They don't count as leads." : undefined}
                leads={leads}
                isLoading={isLoading}
                loadFailed={leadsLoadFailed && leads.length === 0}
                onRetry={() => void refetch()}
                total={total}
                page={currentPage}
                shownPage={shownLeadPage}
                pages={leadPages}
                pageSize={leadsPerPage}
                onPageChange={setCurrentPage}
                onPageSizeChange={changeLeadsPerPage}
                isPageLoading={isPlaceholderData}
                selectedLeadId={selectedLead?._id}
                searchQuery={searchQuery}
                onSearchChange={(query) => {
                  cancelAutoSelect();
                  setSearchQuery(query);
                  setCurrentPage(1);
                  if (!query.trim() && linkedSearchBucketRef.current) {
                    linkedSearchBucketRef.current = false;
                    setMyLeadsBucket("open");
                  }
                }}
                onLeadSelect={selectLeadFromList}
                focusLeadId={selectedLead ? null : lastViewedLeadId}
                highlightedLeadIds={highlightedLeadIds}
                sourceEmail={LEADS_SOURCE_EMAIL}
                selectMode={selectMode}
                selectedIds={selectedLeadIds}
                onToggleSelect={toggleLeadSelected}
                headerAction={othersView ? undefined : (
                  <button
                    type="button"
                    onClick={toggleSelectMode}
                    className="ss4-icon-btn h-9 w-9"
                    title={selectMode ? "Cancel select mode" : "Select conversations"}
                    aria-label={selectMode ? "Cancel select mode" : "Select conversations"}
                  >
                    {selectMode ? (
                      <X className="h-4 w-4" />
                    ) : (
                      <CheckSquare className="h-4 w-4" />
                    )}
                  </button>
                )}
                topContent={othersView ? (
                  <div className="flex min-w-0 shrink-0 flex-col gap-2 pt-2.5 md:pt-3">
                    {inboxTabList}
                    <p className="px-0.5 text-[12px] leading-snug" style={{ color: "var(--text-tertiary)" }} data-testid="others-hint">
                      Marked Not a lead or Test Lead by the team, or sorted here automatically. Open one and use Move back to leads if it is a real customer.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="flex min-w-0 shrink-0 flex-col gap-2 pt-2.5 md:pt-3">
                      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-1.5 md:grid-cols-2 md:gap-2">
                        {inboxTabList}

                          <LeadsFiltersPopover
                            activeCategory={statusCategory}
                            statusFilter={statusFilter}
                            statusCounts={leadStatusCounts}
                            categoryCounts={categoryTabCounts}
                            sourceFilter={sourceFilter}
                            dateFilter={dateFilter}
                            onAllStatuses={() => {
                              setActiveStatusCategory(null);
                              setStatusFilter(null);
                              setCurrentPage(1);
                              setSelectedLead(null);
                            }}
                            onInboundCalls={() => {
                              setActiveStatusCategory(null);
                              setStatusFilter("Inbound Calls");
                              setCurrentPage(1);
                              setSelectedLead(null);
                            }}
                            onCategory={(category) => {
                              setActiveStatusCategory(category);
                              setStatusFilter(null);
                              setCurrentPage(1);
                              setSelectedLead(null);
                            }}
                            onStatus={(status) => {
                              setStatusFilter(status);
                              setCurrentPage(1);
                              setSelectedLead(null);
                            }}
                            myLeads={{
                              bucket: myLeadsBucket,
                              counts: myLeadsView ? myLeadStatusCounts : leadStatusCounts,
                              allLabel: myLeadsView ? "All my leads" : "All leads",
                              onBucket: (bucket) => {
                                waitingBucketRef.current = false;
                                linkedSearchBucketRef.current = false;
                                setMyLeadsBucket(bucket);
                                setActiveStatusCategory(null);
                                setStatusFilter(null);
                                setCurrentPage(1);
                                setSelectedLead(null);
                              },
                            }}
                            onSource={(source) => {
                              handleSourceFilterChange(source);
                              setSelectedLead(null);
                            }}
                            onDatePreset={(preset) => {
                              handleDatePresetChange(preset);
                              setSelectedLead(null);
                            }}
                            onCustomDateChange={(range) => {
                              handleCustomDateChange(range);
                              setSelectedLead(null);
                            }}
                            onClearDate={() => {
                              handleClearDateFilter();
                              setSelectedLead(null);
                            }}
                            salesRep={{
                              value: salesRepFilter,
                              currentUserId,
                              showMe: mySlot === "sales",
                              members: salesMembers.map((member) => ({ _id: member._id, name: member.name })),
                              onChange: (value) => handleRepFilter("sales", value),
                            }}
                            onlineRep={hasOnlineTeam ? {
                              value: onlineRepFilter,
                              currentUserId,
                              showMe: mySlot === "online",
                              members: onlineMembers.map((member) => ({ _id: member._id, name: member.name })),
                              onChange: (value) => handleRepFilter("online", value),
                            } : undefined}
                            handledBy={{
                              value: handledByFilterId,
                              currentUserId,
                              members: teamMembers.map((member: { _id: string; name: string }) => ({ _id: member._id, name: member.name })),
                              onChange: handleHandledByFilter,
                            }}
                            customerArea={{ value: customerAreaFilter, onChange: handleCustomerAreaFilter }}
                            stockLetter={{ value: stockLetterFilter, counts: leadStockCounts, onChange: handleStockLetterFilter }}
                            needsReply={{ value: needsReplyFilter, onChange: handleNeedsReplyFilter }}
                            appointment={{ value: appointmentDates, onChange: handleAppointmentDatesFilter }}
                            location={{
                              value: locationFilter,
                              options: locationFilterTabs,
                              counts: leadLocationCounts,
                              onChange: (key) => {
                                setLocationFilter(key);
                                setCurrentPage(1);
                                setSelectedLead(null);
                              },
                            }}
                            leadType={{
                              value: leadTypeFilter,
                              counts: leadTypeCounts,
                              onChange: (value) => {
                                setLeadTypeFilter(value);
                                setCurrentPage(1);
                                setSelectedLead(null);
                              },
                            }}
                            sort={{
                              value: sortBy,
                              defaultValue: DEFAULT_LEAD_SORT,
                              options: LEAD_SORT_OPTIONS,
                              onChange: (value) => {
                                setSortBy(value as LeadSortOption);
                                setCurrentPage(1);
                              },
                            }}
                          />

                          <button
                            type="button"
                            onClick={toggleUnassigned}
                            aria-pressed={unassignedView}
                            className="flex h-10 min-w-0 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold outline-none transition sm:hidden"
                            style={{
                              background: unassignedView ? "var(--accent-muted)" : "var(--input-bg)",
                              border: `1px solid ${unassignedView ? "var(--accent)" : "var(--input-border)"}`,
                              color: unassignedView ? "var(--accent-text)" : "var(--text-primary)",
                            }}
                            title="Show leads with no sales rep yet"
                            aria-label="Show leads with no sales rep yet"
                            data-testid="unassigned-toggle"
                          >
                            <UserX className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">No sales rep</span>
                          </button>

                          <label className="relative hidden min-w-0 md:block">
                            <ArrowUpDown
                              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 sm:left-3"
                              style={{ color: "var(--text-tertiary)" }}
                            />
                            <select
                              value={sortBy}
                              onChange={(event) => {
                                setSortBy(event.target.value as LeadSortOption);
                                setCurrentPage(1);
                              }}
                              className="h-9 w-full appearance-none rounded-lg pl-8 pr-7 text-[12px] font-medium outline-none sm:h-10 sm:pl-9 sm:pr-8 sm:text-[13px]"
                              style={{
                                background: "var(--input-bg)",
                                border: "1px solid var(--input-border)",
                                color: "var(--text-primary)",
                              }}
                              aria-label="Sort conversations"
                            >
                              {LEAD_SORT_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                            <ChevronDown
                              className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 sm:right-2.5"
                              style={{ color: "var(--text-tertiary)" }}
                            />
                          </label>
                      </div>

                      <LeadsActiveFilters chips={activeFilterChips} onClearAll={clearAllFilters} />

                      <LimitedInboxHint searching={Boolean(searchQuery.trim())} className="px-0.5 text-[12px]" />

                      {needsReplyCount > 0 && !(needsReplyFilter && assignmentFilter === "mine") ? (
                        <button
                          type="button"
                          onClick={showMyWaitingCustomers}
                          className="flex min-h-9 w-full min-w-0 items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-left text-[12px] font-semibold text-red-700 dark:text-red-300"
                          data-testid="needs-reply-cue"
                        >
                          <MessageSquareDot className="h-3.5 w-3.5 shrink-0" />
                          <span className="min-w-0 flex-1 leading-snug">{needsReplyCountLabel(needsReplyCount)}</span>
                          <span className="shrink-0 underline underline-offset-2">Show</span>
                        </button>
                      ) : null}

                      {newLeadsCount > 0 && statusFilter !== "New" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveStatusCategory(null);
                            setStatusFilter("New");
                            setCurrentPage(1);
                            setSelectedLead(null);
                          }}
                          className="flex min-h-9 w-full min-w-0 items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1.5 text-left text-[12px] font-semibold text-sky-700 dark:text-sky-300"
                          data-testid="new-leads-cue"
                        >
                          <CircleDot className="h-3.5 w-3.5 shrink-0" />
                          <span className="min-w-0 flex-1 leading-snug">
                            {newLeadsCount.toLocaleString("en-US")} {newLeadsCount === 1 ? "lead is" : "leads are"} still New (not contacted yet)
                          </span>
                          <span className="shrink-0 underline underline-offset-2">Show</span>
                        </button>
                      ) : null}
                    </div>

                    {isPlaceholderData && !isLoading ? (
                      <div
                        className="shrink-0 px-3 py-1 text-[11px]"
                        style={{ color: "var(--text-tertiary)" }}
                      >
                        Updating…
                      </div>
                    ) : null}

                    {selectMode ? (
                      <div
                        className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2"
                        style={{
                          borderColor: "var(--border-1)",
                          background: "var(--bg-elevated)",
                        }}
                      >
                        <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                          {selectedLeadIds.size} selected
                        </span>
                        <button
                          onClick={() => setBulkModalOpen(true)}
                          disabled={selectedLeadIds.size === 0}
                          className="ss4-pill-btn h-8 px-3 text-[12px] font-medium disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          Reply to all
                        </button>
                      </div>
                    ) : null}
                  </>
                )}
              />
              )}
            </aside>
          )}

          {/* PODIUM-LIKE CENTER CONVERSATION PANEL */}
          {showConversationPanel && (
            <main
              className="cw-center-slot relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
              style={{
                background: "var(--bg-base)",
              }}
              onMouseEnter={() => setIsChatHovered(true)}
              onMouseLeave={() => setIsChatHovered(false)}
            >
              {selectedLead ? (
                <>
                  <ConversationView
                    lead={selectedLead}
                    highlightNoteId={highlight && highlight.leadId === selectedLead._id ? highlight.noteId : null}
                    highlightRequest={highlight && highlight.leadId === selectedLead._id ? highlight.seq : 0}
                    onHighlightShown={() => {
                      const shown = highlight;
                      window.setTimeout(() => setHighlight((current) => (current === shown ? null : current)), 8000);
                    }}
                    threads={threads[selectedLead._id] || []}
                    hideConversationChrome={viewportMode === "wide" && isChatHovered}
                    onClose={() => setSelectedLead(null)}
                    onBack={viewportMode !== "wide" ? () => setSelectedLead(null) : undefined}
                    onShowDetails={!showLeadDetails ? () => setShowLeadDetails(true) : undefined}
                    actionBar={
                      narrowActions ? (
                        <LeadActionBar
                          status={selectedLead.status || "New"}
                          assignedTo={actionBarOnline ? selectedLead.onlineRep : selectedLead.assignedTo}
                          memberFilter={actionBarOnline ? onlineMemberFilter : salesMemberFilter}
                          selfAllowed={mySlot !== null && !(actionBarOnline && meInSalesSpot)}
                          onStatusChange={handleDetailsStatus}
                          onAssign={actionBarOnline ? onlineAssign : salesAssign}
                          assignDisabled={soldAssignLocked || (actionBarOnline && selectedLeadCombined)}
                          onSchedule={() => setApptOpen(true)}
                          onNote={
                            replyComposerShown
                              ? () => setNoteToggleRequest((value) => value + 1)
                              : closedNoteShown
                                ? () => setClosedNoteRequest((value) => value + 1)
                                : undefined
                          }
                          noteActive={replyComposerShown && composerNoteMode}
                          onCall={() => setDialerOpen(true)}
                          canCall={Boolean(String(selectedLead.phone || "").replace(/[^\d+]/g, ""))}
                        />
                      ) : undefined
                    }
                    sourceEmail={LEADS_SOURCE_EMAIL}
                    siblingCount={
                      (selectedLead.vehicle as any)?.stock
                        ? leadsByVehicleStock
                          .get((selectedLead.vehicle as any).stock)
                          ?.filter(
                            (lead) =>
                              lead._id !== selectedLead._id,
                          ).length || 0
                        : 0
                    }
                    onReplyToSiblings={() =>
                      openBulkReplyForSiblings(
                        (selectedLead.vehicle as any).stock,
                        selectedLead._id,
                      )
                    }
                    conversationMeta={conversationMeta[selectedLead._id] || null}
                    combinedNotes={combinedNotes[selectedLead._id]}
                    onLoadOlder={(cursor) => loadOlderConversation(selectedLead._id, cursor)}
                    loadState={threadLoadState[selectedLead._id] || "ready"}
                    onRetryLoad={() => void fetchThread(selectedLead)}
                    onLinkUnverified={reviewSummary?.canResolve ? () => setLinkLeadOpen(true) : undefined}
                    onCombineUndone={() => {
                      refetch();
                      void fetchThread(selectedLead);
                    }}
                    onNoReplyNeeded={() => void handleNoReplyNeeded()}
                    noReplyBusy={noReplyBusyId === selectedLead._id}
                  />

                  {linkedChatTarget ||
                  isNotALeadStatus(selectedLead.status) ||
                  (conversationMeta[selectedLead._id]?.composer?.blocked &&
                  conversationMeta[selectedLead._id]?.status === selectedLead.status) ? (
                    <ClosedLeadComposer
                      leadId={selectedLead._id}
                      status={selectedLead.status}
                      testLead={isTestLeadStatus(selectedLead.status) || isTestLeadReason(notALeadReason(selectedLead))}
                      onOpenLead={openLeadById}
                      onReopen={(reason) => handleStatus(isNotALeadStatus(selectedLead.status) ? "New" : "Pending", reason)}
                      onNotice={addToast}
                      linkedTo={linkedChatTarget}
                      onAddNote={async ({ text, mentionedUserIds, mentionedGroupIds }) => {
                        const noteLeadId = selectedLead._id;
                        const saved = await addLeadNote({
                          id: noteLeadId,
                          note: text,
                          mentionedUserIds,
                          mentionedGroupIds,
                        });
                        showSavedNote(noteLeadId, saved);
                        addToast("success", "Note saved");
                      }}
                      isSavingNote={isAddingNote}
                      noteOpenRequest={closedNoteRequest}
                    />
                  ) : (
                  <ReplySection
                    isClosed={isClosed}
                    aiStatusChip={
                      isSmsLead(selectedLead) || isWebchatLead(selectedLead) || isEmailLead(selectedLead) ? (
                        <AiAgentStatusChip
                          status={{
                            ...(aiAgentStatus[selectedLead._id] || { paused: false }),
                            mode: aiModesData?.effective[
                              isWebchatLead(selectedLead) ? "webchat" : isSmsLead(selectedLead) ? "sms" : "email"
                            ],
                          }}
                          agentName={aiAgentIdentity.displayName}
                          onToggle={() => toggleAiAgent(selectedLead)}
                        />
                      ) : null
                    }
                    replyMessage={replyMessage}
                    setReplyMessage={(value) => {
                      setReplyMessage(value);
                      pingWebchatTyping(selectedLead);
                    }}
                    onSend={handleSend}
                    isSending={isSending}
                    onStatusChange={handleStatus}
                    onApptOpen={() => setApptOpen(true)}
                    onReschedule={handleRescheduleClick}
                    onQuoteShipping={openQuoteModal}
                    onReopen={(reason) =>
                      handleStatus("Pending", reason)
                    }
                    selectedLeadStatus={selectedLead.status}
                    leadId={selectedLead._id}
                    replyUnavailableReason={replyUnavailableReason}
                    replyNoticeAction={null}
                    replyRecipientNote={webchatWindow.note ? { text: webchatWindow.note } : null}
                    draftChannel={activeChannel}
                    aiAgent={{
                      name: aiAgentIdentity.name,
                      loading: aiAgentIdentity.loading,
                      failed: aiAgentIdentity.failed,
                    }}
                    channelSelector={
                      directLeadSelected
                        ? {
                            value: replyState.route === "email" ? "email" : "sms",
                            onChange: (channel) => chooseReplyChannel(selectedLead._id, channel),
                            loading:
                              Boolean(replyOptionsLoading[selectedLead._id]) &&
                              replyOptionsByLead[selectedLead._id] === undefined,
                            sms: {
                              available: !replyState.smsReason,
                              reason: replyState.smsReason,
                              recipientLabel: replyState.recipientPhone
                                ? formatSmsRecipient(replyState.recipientPhone)
                                : null,
                              senderLabel: selectedReplyOptions?.sms?.sender?.label || null,
                            },
                            email: {
                              available: !replyState.emailReason,
                              reason: replyState.emailReason,
                              recipientLabel: replyState.recipientEmail || null,
                            },
                          }
                        : null
                    }
                    emailSubject={
                      directLeadSelected && replyState.route === "email" && selectedReplyOptions
                        ? {
                            value: subjectDrafts[selectedLead._id] ?? selectedReplyOptions.email.subject,
                            onChange: (value) =>
                              setSubjectDrafts((previous) => ({ ...previous, [selectedLead._id]: value })),
                            locked: selectedReplyOptions.email.subjectLocked,
                          }
                        : null
                    }
                    sendNotice={
                      draftKey && uncertainSendByDraft[draftKey]
                        ? {
                            text:
                              replyState.route === "email"
                                ? "We couldn't confirm whether your last email went out. Check the conversation first. If it isn't there, choose Send again."
                                : "We couldn't confirm whether your last text went out. Check the conversation first. If it isn't there, choose Send again.",
                            actionLabel: "Send again",
                            onAction: () => clearSendRequest(draftKey),
                            resend: true,
                          }
                        : null
                    }
                    leadContext={{
                      firstName: selectedLead.firstName,
                      lastName: selectedLead.lastName,
                      vehicle: [
                        selectedLead.vehicle?.year,
                        selectedLead.vehicle?.make,
                        selectedLead.vehicle?.model,
                      ]
                        .filter(Boolean)
                        .join(" "),
                    }}
                    onAddNote={async ({ text, mentionedUserIds, mentionedGroupIds }) => {
                      if (!selectedLead?._id) return;
                      const noteLeadId = selectedLead._id;
                      const saved = await addLeadNote({
                        id: noteLeadId,
                        note: text,
                        mentionedUserIds,
                        mentionedGroupIds,
                      });
                      showSavedNote(noteLeadId, saved);
                    }}
                    isSavingNote={isAddingNote}
                    onAssignToMe={soldAssignLocked ? undefined : assignSelectedLeadToMe}
                    hideBarActions={narrowActions}
                    noteToggleRequest={noteToggleRequest}
                    onComposerModeChange={handleComposerModeChange}
                  />
                  )}
                </>
              ) : (
                <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-8 sm:py-8">
                  <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 lg:max-w-3xl">
                    <div className="flex items-start gap-4">
                      <div className="relative shrink-0">
                        <div className="ss4-empty-icon flex h-14 w-14 items-center justify-center">
                          <MessageSquare className="h-6 w-6" style={{ color: 'var(--accent)', opacity: 0.55 }} />
                        </div>
                        <div className="absolute -bottom-1.5 -right-1.5 h-6 w-6 ss4-logo-mark flex items-center justify-center">
                          <Mail className="h-3 w-3" style={{ color: '#fff' }} />
                        </div>
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold" style={{ fontSize: 18, color: 'var(--text-primary)' }}>Select a lead to start</p>
                        <p className="mt-1 max-w-xl leading-relaxed" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                          Pick a lead from the inbox to view the full inquiry, reply, schedule an appointment, or ask Autrix for follow-up help.
                        </p>
                        <p className="ss4-mono mt-2" style={{ fontSize: 11, color: 'var(--text-disabled)' }}>{LEADS_SOURCE_EMAIL}</p>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <button
                        type="button"
                        onClick={() => { setInboxView("leads"); setStatusFilter("New"); setCurrentPage(1); }}
                        className="rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md"
                        style={{ background: 'var(--surface-1)', borderColor: 'var(--border-1)' }}
                      >
                        <Inbox className="mb-3 h-4 w-4" style={{ color: 'var(--accent)' }} />
                        <p className="font-semibold" style={{ fontSize: 14, color: 'var(--text-primary)' }}>Review new leads</p>
                        <p className="mt-1" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Jump to fresh inquiries that need attention.</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => { setInboxView("leads"); setStatusFilter(null); waitingBucketRef.current = false; linkedSearchBucketRef.current = false; setMyLeadsBucket("all"); setSearchQuery(''); setCurrentPage(1); }}
                        className="rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md"
                        style={{ background: 'var(--surface-1)', borderColor: 'var(--border-1)' }}
                      >
                        <Search className="mb-3 h-4 w-4" style={{ color: 'var(--accent)' }} />
                        <p className="font-semibold" style={{ fontSize: 14, color: 'var(--text-primary)' }}>Search all leads</p>
                        <p className="mt-1" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Clear filters and browse the complete inbox.</p>
                      </button>
                      <button
                        type="button"
                        onClick={refetch}
                        className="rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md"
                        style={{ background: 'var(--surface-1)', borderColor: 'var(--border-1)' }}
                      >
                        <RefreshCw className="mb-3 h-4 w-4" style={{ color: 'var(--accent)' }} />
                        <p className="font-semibold" style={{ fontSize: 14, color: 'var(--text-primary)' }}>Refresh inbox</p>
                        <p className="mt-1" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Pull the latest synced lead activity.</p>
                      </button>
                    </div>

                    {leads.length > 0 && currentPage === 1 && (
                      <div className="rounded-2xl border p-4" style={{ background: 'var(--surface-1)', borderColor: 'var(--border-1)' }}>
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <p className="font-semibold" style={{ fontSize: 14, color: 'var(--text-primary)' }}>Recent conversations</p>
                          <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Select one to open</span>
                        </div>
                        <div className="grid gap-2">
                          {leads.slice(0, 3).map((lead) => (
                            <button
                              key={lead._id}
                              type="button"
                              onClick={() => setSelectedLead(lead)}
                              className="flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition hover:bg-black/5 dark:hover:bg-white/5"
                              style={{ borderColor: 'var(--border-1)' }}
                            >
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-bold text-white" style={{ background: 'var(--accent)', fontSize: 12 }}>
                                {`${lead.firstName?.[0] || ''}${lead.lastName?.[0] || ''}` || 'L'}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-semibold" style={{ fontSize: 14, color: 'var(--text-primary)' }}>
                                  {[lead.firstName, lead.lastName].filter(Boolean).join(' ') || lead.email || 'Unknown lead'}
                                </p>
                                <p className="truncate" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                                  {lead.email || lead.phone || lead.status}
                                </p>
                              </div>
                              <span className="rounded-full px-2 py-1 font-semibold" style={{ fontSize: 11, color: 'var(--accent)', background: 'var(--accent-muted)' }}>{lead.status}</span>
                              <ArrowRight className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-tertiary)' }} />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="rounded-2xl border px-4 py-3" style={{ background: 'var(--accent-muted)', borderColor: 'rgba(91,124,246,0.18)' }}>
                      <p className="font-semibold" style={{ fontSize: 13, color: 'var(--accent-text)' }}>Autrix is standing by</p>
                      <p className="mt-1" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        Select a lead to give Autrix the right customer context for summaries, reply drafts, and follow-up suggestions.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </main>
          )}

          {/* PODIUM-LIKE RIGHT DETAILS PANEL */}
          {showDetailsPanel && (
            <div
              className={cn(
                "cw-details-slot",
                viewportMode === "narrow" &&
                "cw-details-overlay",
              )}
            >
              <LeadDetailsPanel
                onOpenDialer={() => setDialerOpen(true)}
                lead={selectedLead}
                sourceEmail={LEADS_SOURCE_EMAIL}
                onClose={() =>
                  setShowLeadDetails(false)
                }
                onStatusChange={handleDetailsStatus}
                onAppointment={() =>
                  setApptOpen(true)
                }
                onCalculateQuote={openQuoteModal}
                onRequestPayment={openPaymentRequest}
                onAddNote={async (note) => {
                  if (!selectedLead?._id) {
                    throw new Error(
                      "No lead selected",
                    );
                  }

                  const noteLeadId = selectedLead._id;
                  const saved = await addLeadNote({
                    id: noteLeadId,
                    note,
                  });
                  showSavedNote(noteLeadId, saved);
                }}
                onUpdateDetails={handleUpdateSelectedLeadDetails}
                onAssign={soldAssignLocked ? undefined : salesAssign}
                onOnlineRep={soldAssignLocked || selectedLeadCombined ? undefined : onlineAssign}
                onSplit={selectedLead && !isNotALeadStatus(selectedLead.status) && !selectedLead.combinedInto?.leadId ? saveSplit : undefined}
                canManageSplit={Boolean(reviewSummary?.canMerge)}
                composerBeside={viewportMode !== "narrow"}
                onMerge={
                  (reviewSummary?.canCombine || reviewSummary?.canMerge || reviewSummary?.canResolve) &&
                  selectedLead &&
                  !selectedLead.combinedInto?.leadId &&
                  (reviewSummary?.canMerge || !LEAD_STATUS_CATEGORIES.Sold.includes(String(selectedLead.status || "")))
                    ? (initialOther) => {
                        setMergeInitialOther(initialOther || null);
                        setMergeLeadOpen(true);
                      }
                    : undefined
                }
                autoOpenTestDriveAgreement={Boolean(selectedLead?._id && agreementLeadId === selectedLead._id)}
                onAutoOpenTestDriveAgreement={() => setAgreementLeadId(null)}
              />
            </div>
          )}
        </ConversationWorkspace>
      )}

      {salesConfirm.dialog}
      {onlineConfirm.dialog}
      <AddLeadModal
        isOpen={addLeadOpen}
        onOpenChange={setAddLeadOpen}
        startWithScan={addLeadMode === "scan"}
        mode={addLeadMode === "message" ? "message" : "add"}
        onOpenLead={openLeadInChannel}
        onBookAppointment={bookNewLeadAppointment}
        onCreatedForAgreement={(leadId) => {
          setAgreementLeadId(leadId);
          setShowLeadDetails(true);
          openLeadById(leadId);
          void refetch();
        }}
      />
      <DialPadDialog open={newAction === "call"} onOpenChange={closeNewAction} />
      <BulkTextDialog open={newAction === "bulk"} onOpenChange={closeNewAction} onSent={() => void refetch()} />
      <DialPadDialog
        open={dialerOpen}
        onOpenChange={setDialerOpen}
        phone={selectedLead?.phone}
        name={[selectedLead?.firstName, selectedLead?.lastName].filter(Boolean).join(" ").trim() || undefined}
        leadId={selectedLead?._id}
      />
      <LeadReviewDialog
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        onOpenLead={openLeadById}
        onChanged={() => {
          refreshReviewSummary();
          refetch();
        }}
      />
      {selectedLead && (
        <MergeLeadDialog
          open={mergeLeadOpen}
          onOpenChange={setMergeLeadOpen}
          leadId={selectedLead._id}
          leadName={[selectedLead.firstName, selectedLead.lastName].filter(Boolean).join(" ").trim() || "this lead"}
          initialOther={mergeInitialOther}
          onMerged={() => {
            addToast("success", "Cards merged. The other card's messages and notes now show in this conversation.");
            refetch();
            void fetchThread(selectedLead);
          }}
        />
      )}
      {selectedLead && (
        <LinkLeadDialog
          open={linkLeadOpen}
          onOpenChange={setLinkLeadOpen}
          leadId={selectedLead._id}
          onLinked={(targetLeadId) => {
            addToast("success", "Chat linked to the lead.");
            refetch();
            openLeadById(targetLeadId);
          }}
        />
      )}

      <StatusReasonModal
        open={Boolean(contactReasonRequest)}
        onOpenChange={(open) => {
          if (!open && contactReasonRequest) {
            contactReasonRequest.resolve(null);
            setContactReasonRequest(null);
          }
        }}
        title="Change Do Not Contact details"
        description="Only an organization admin can do this. Why is this customer's phone or email changing? The old details stay blocked, and this is saved on the lead."
        confirmLabel="Save change"
        onConfirm={(reason) => {
          const request = contactReasonRequest;
          setContactReasonRequest(null);
          request?.resolve(reason);
        }}
      />

      <StatusReasonModal
        open={Boolean(detailsStatusRequest)}
        onOpenChange={(open) => {
          if (!open) setDetailsStatusRequest(null);
        }}
        title={detailsReasonProps?.title || ""}
        description={detailsReasonProps?.description || ""}
        confirmLabel={detailsReasonProps?.confirmLabel || "Confirm"}
        quickReasons={detailsReasonProps?.quickReasons}
        onConfirm={(reason) => {
          const request = detailsStatusRequest;
          setDetailsStatusRequest(null);
          if (request) void handleStatus(request.status, reason, request.lead);
        }}
      />

      <StatusReasonModal
        open={Boolean(doNotContactRemoval)}
        onOpenChange={(open) => {
          if (!open) setDoNotContactRemoval(null);
        }}
        title="Remove Do Not Contact"
        description={`Only an admin can do this. Why can this customer be contacted again? This is saved on the lead. The status will change to "${doNotContactRemoval?.status || ""}".`}
        confirmLabel="Remove Do Not Contact"
        onConfirm={(reason) => {
          const request = doNotContactRemoval;
          setDoNotContactRemoval(null);
          if (request) void handleStatus(request.status, reason, request.lead);
        }}
      />

      <CreateAppointmentModal
        open={apptOpen}
        onOpenChange={handleApptOpenChange}
        preselectedDate={apptPresetForLead?.date}
        preselectedTime={apptPresetForLead?.time}
        onCreateAppointment={handleAppt}
        conversations={[]}
        initialCustomerBooking={scheduleCustomer}
        forceCustomerBooking={true}
        initialSalespersonId={selectedLead?.assignedTo || null}
        extraPayload={selectedLead ? { leadId: selectedLead._id } : undefined}
        entryTypeLock="appointment"
      />

      <ReschedulePickerDialog
        open={reschedulePickerOpen}
        onOpenChange={setReschedulePickerOpen}
        appointments={rescheduleCandidates}
        onSelect={(appointment) => {
          setRescheduleTarget(appointment);
          setReschedulePickerOpen(false);
          setRescheduleModalOpen(true);
        }}
      />

      <AppointmentDetailsModal
        open={rescheduleModalOpen}
        onOpenChange={setRescheduleModalOpen}
        appointment={rescheduleTarget}
        onUpdate={handleRescheduleUpdate}
      />

      <LeadPaymentDialog
        open={paymentOpen}
        form={paymentForm}
        isCreating={isCreatingPayment}
        onOpenChange={(open) => {
          if (!isCreatingPayment) {
            setPaymentOpen(open);
          }
        }}
        onFormChange={setPaymentForm}
        onSubmit={() => void handleCreateAndRequestPayment()}
        error={paymentError}
        textsOn={suprahPay?.invoiceTexts === true}
      />

      <ShippingQuoteModal
        open={shippingOpen}
        onOpenChange={setShippingOpen}
        vehicles={quoteVehicles}
        onCalculate={handleCalculateQuote}
        defaultVehicle={quoteVehicle}
        initialData={
          selectedLead
            ? {
              firstName: selectedLead.firstName || "",
              lastName: selectedLead.lastName || "",
              email:
                selectedLead.email ||
                selectedLead.senderEmail ||
                "",
              phone: selectedLead.phone || "",
            }
            : undefined
        }
      />

      <BulkReplyModal
        open={bulkModalOpen}
        onOpenChange={setBulkModalOpen}
        recipients={bulkRecipients}
        onRemoveRecipient={(id) =>
          setSelectedLeadIds((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          })
        }
        onSend={handleBulkSend}
        isSending={isBulkReplying}
      />
    </div>
  );
}

function LeadPaymentDialog({
  open,
  form,
  isCreating,
  onOpenChange,
  onFormChange,
  onSubmit,
  error,
  textsOn,
}: {
  open: boolean;
  form: LeadPaymentForm;
  isCreating: boolean;
  onOpenChange: (open: boolean) => void;
  onFormChange: (form: LeadPaymentForm) => void;
  onSubmit: () => void;
  /** Why the last try failed, in plain English. */
  error?: string | null;
  /** Invoice texts are on, so a phone number is enough (2026-12-16). */
  textsOn: boolean;
}) {
  const contact = { email: form.customerEmail, phone: form.customerPhone ?? "", textsOn };
  const contactProblem = paymentContactProblem(contact);
  // What the customer pays with the tax typed (null when the tax isn't 0–100).
  const taxPreview = leadPaymentTax(form);
  const fieldClass =
    "w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none ring-offset-background transition placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="!z-[2147483000] bg-black/70 backdrop-blur-[4px]"
        className="z-2147483001! w-[calc(100vw-1.5rem)] sm:w-full sm:max-w-125 max-h-[90dvh] overflow-y-auto custom-scrollbar bg-card border-border text-card-foreground"
      >

        <div className="space-y-3 border-b border-border pb-4">
          <DialogTitle className="text-lg font-bold text-foreground">
            Request Payment
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Create a pending payment and send the request to this lead.
          </DialogDescription>
        </div>

        <div className="space-y-6 pt-4">
          <section className="space-y-4">
            <div className="flex items-center gap-2 text-primary">
              <CircleDollarSign className="h-4 w-4" />
              <span className="text-sm font-semibold">Customer Information</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <PaymentField label="Customer name" required>
                <input
                  value={form.customerName}
                  onChange={(event) =>
                    onFormChange({ ...form, customerName: event.target.value })
                  }
                  className={fieldClass}
                  placeholder="Full name"
                  disabled={isCreating}
                />
              </PaymentField>

              <PaymentField label="Email" required={!textsOn}>
                <input
                  type="email"
                  aria-describedby="lead-payment-contact"
                  value={form.customerEmail}
                  onChange={(event) =>
                    onFormChange({ ...form, customerEmail: event.target.value })
                  }
                  className={fieldClass}
                  placeholder="customer@example.com"
                  disabled={isCreating}
                />
              </PaymentField>
            </div>

            <PaymentPhoneField
              value={form.customerPhone ?? ""}
              onChange={(customerPhone) => onFormChange({ ...form, customerPhone })}
              required={textsOn && !form.customerEmail.trim()}
              disabled={isCreating}
              className={fieldClass}
            />

            <p id="lead-payment-contact" className="text-xs text-muted-foreground break-words">
              {contactProblem ?? paymentLinkGoesTo(contact)}
            </p>
          </section>

          <section className="space-y-4">
            <div className="flex items-center gap-2 text-primary">
              <CreditCard className="h-4 w-4" />
              <span className="text-sm font-semibold">Payment Details</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <PaymentField label="Amount before tax (USD)" required>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.amount ? String(form.amount) : ""}
                  onChange={(event) =>
                    onFormChange({
                      ...form,
                      amount: Number.parseFloat(event.target.value) || 0,
                    })
                  }
                  className={fieldClass}
                  placeholder="0.00"
                  disabled={isCreating}
                />
              </PaymentField>

              <PaymentField label="Tax (%)">
                <input
                  inputMode="decimal"
                  autoComplete="off"
                  value={form.taxRate ?? ""}
                  onChange={(event) => onFormChange({ ...form, taxRate: event.target.value })}
                  className={fieldClass}
                  placeholder="Your dealership's default"
                  aria-invalid={taxPreview === null || undefined}
                  aria-describedby="lead-payment-total"
                  disabled={isCreating}
                />
              </PaymentField>
            </div>

            <p id="lead-payment-total" className="text-xs text-muted-foreground break-words">
              {taxPreview === null
                ? "Enter a tax rate from 0% to 100%, or 0 for no tax."
                : Number(form.amount) > 0 && taxPreview.rate === undefined
                  ? `The customer pays ${formatCurrency(Number(form.amount))} plus your dealership's default sales tax.`
                  : Number(form.amount) > 0
                  ? `The customer pays ${formatCurrency(taxPreview.total)}${taxPreview.tax > 0 ? ` (includes ${formatCurrency(taxPreview.tax)} tax)` : " (no tax)"}.`
                  : "Starts at your dealership's default sales tax. Change it for this request, or enter 0 for no tax."}
            </p>

            <PaymentField label="Due date">
              <input
                type="date"
                value={form.dueDate || ""}
                onChange={(event) =>
                  onFormChange({ ...form, dueDate: event.target.value })
                }
                className={fieldClass}
                disabled={isCreating}
              />
            </PaymentField>

            <PaymentField label="What it's for">
              <select
                value={form.purpose || "other"}
                onChange={(event) => onFormChange({ ...form, purpose: event.target.value })}
                className={fieldClass}
                disabled={isCreating}
              >
                {PAYMENT_PURPOSES.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </PaymentField>

            <PaymentField label="Description" required>
              <input
                value={form.description}
                onChange={(event) =>
                  onFormChange({ ...form, description: event.target.value })
                }
                className={fieldClass}
                placeholder="Payment description"
                disabled={isCreating}
              />
            </PaymentField>

            <PaymentField label="Notes">
              <textarea
                rows={4}
                value={form.notes || ""}
                onChange={(event) =>
                  onFormChange({ ...form, notes: event.target.value })
                }
                className="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none ring-offset-background transition placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                placeholder="Optional internal notes"
                disabled={isCreating}
              />
            </PaymentField>
          </section>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{error}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onSubmit}
            disabled={
              isCreating ||
              !form.customerName.trim() ||
              contactProblem !== null ||
              Number(form.amount) <= 0 ||
              !form.description.trim()
            }
            className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isCreating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Creating and sending…
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                Create and request payment
              </>
            )}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PaymentField({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-medium text-foreground">
        {label}
        {required ? <span className="ml-1 text-primary">*</span> : null}
      </span>
      {children}
    </label>
  );
}

/**
 * The phone number for a payment request (2026-12-16). Leaving the box puts it
 * in the format texts need; when that can't be done, it says what to fix.
 */
function PaymentPhoneField({
  value,
  onChange,
  required,
  disabled,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  required: boolean;
  disabled: boolean;
  className: string;
}) {
  const input = React.useRef<HTMLInputElement>(null);
  // Nothing is called wrong while it's still being typed.
  const [typing, setTyping] = React.useState(false);
  const problem = typing ? null : paymentPhoneProblem(value);
  const suggestion = problem?.suggestion;

  return (
    <div className="space-y-2">
      <PaymentField label="Phone" required={required}>
        <input
          ref={input}
          type="tel"
          aria-describedby="lead-payment-phone lead-payment-contact"
          aria-invalid={problem ? true : undefined}
          value={value}
          onFocus={() => setTyping(true)}
          onBlur={() => {
            setTyping(false);
            onChange(tidyPaymentPhone(value));
          }}
          onChange={(event) => onChange(event.target.value)}
          className={cn(className, problem && "border-destructive")}
          placeholder="(801) 555-0100"
          disabled={disabled}
        />
      </PaymentField>
      <p
        id="lead-payment-phone"
        aria-live="polite"
        className={cn("text-xs break-words", problem ? "text-destructive" : "text-muted-foreground")}
      >
        {problem?.message ?? PHONE_FORMAT_HELP}
      </p>
      {suggestion && (
        <button
          type="button"
          onClick={() => {
            onChange(suggestion);
            input.current?.focus();
          }}
          disabled={disabled}
          className="inline-flex min-h-11 items-center rounded-md border border-primary px-3 py-2 text-left text-sm font-medium text-primary transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
        >
          {`Use ${suggestion} (Philippines)`}
        </button>
      )}
    </div>
  );
}
