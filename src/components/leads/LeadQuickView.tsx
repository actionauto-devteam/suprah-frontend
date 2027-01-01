"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ExternalLink,
  Globe,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  RefreshCw,
  Send,
  UserRound,
} from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { ConversationView } from "@/components/leads/ConversationView";
import { injectConversationWorkspaceStyles } from "@/components/conversation-workspace/workspace-styles";
import { useTheme } from "@/context/ThemeContext";
import type { Lead } from "@/hooks/useLeads";
import { useTeamMembers } from "@/hooks/useTeamPulse";
import { apiClient } from "@/lib/api-client";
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
  conversationItemsToThread,
  fetchLeadConversation,
  type LeadConversationData,
  type LeadConversationMeta,
} from "@/lib/api/leadConversation";
import { isSendShortcut, usePrefersEnterToSend } from "@/lib/enterToSend";
import {
  LEAD_STATUS_CATEGORIES,
  getLeadStatusStyle,
  isContactRestrictedStatus,
  isNotALeadStatus,
  isTestLeadStatus,
} from "@/lib/leadStatus";
import { toast } from "@/lib/readable-toast";
import { injectLeadDetailsPanelStyles, injectSS4Styles } from "@/lib/ss4-styles";
import { cn } from "@/lib/utils";
import { useAuth } from "@/providers/AuthProvider";

const TestDriveAgreementCard = dynamic(() => import("@/components/leads/TestDriveAgreementCard"), { ssr: false });

const POLL_MS = 20_000;
const LEADS_SOURCE_EMAIL = "leads@dealerscloud.com";

const NO_VALID_PHONE_MESSAGE =
  "This lead has no valid phone number, so a text can't be sent. Add a phone number in the contact details.";
const SMS_OPTED_OUT_MESSAGE =
  "This customer replied STOP, so texting is turned off. Texting turns back on only after they reply START.";
const NO_CUSTOMER_EMAIL_MESSAGE =
  "This lead has no customer email on file. Add the customer's email in the contact details before replying by email.";
const NO_REPLY_CHANNEL_MESSAGE =
  "This lead has no valid phone number or confirmed customer email, so a reply can't be sent. Add one in the contact details.";

const REFRESH_OPTION_CODES = new Set([
  RECIPIENT_CHANGED_CODE,
  "SMS_OPTED_OUT",
  "SMS_INVALID_DESTINATION",
  "CONTACT_RESTRICTED",
  "CONTACT_RESTRICTION_UNAVAILABLE",
  "lead_closed",
  "NO_CUSTOMER_EMAIL",
]);

const CHANNEL_LABELS: Record<ComposerChannel, string> = { sms: "Text", email: "Email" };

type LeadsListData = { leads?: Lead[] };

type SendError = {
  config?: { url?: unknown; method?: unknown };
  response?: { status?: number; data?: { message?: unknown; code?: unknown; errors?: Array<{ code?: unknown }> } };
};

const sendErrorCode = (data: unknown): string | undefined => {
  const payload = (data || {}) as { code?: unknown; errors?: Array<{ code?: unknown }> };
  const listed = Array.isArray(payload.errors)
    ? payload.errors.find((item) => typeof item?.code === "string")?.code
    : undefined;
  if (typeof listed === "string") return listed;
  return typeof payload.code === "string" ? payload.code : undefined;
};

const errorStatus = (error: unknown) => (error as SendError | null)?.response?.status;

const isWebchatLead = (lead: Lead | null | undefined): boolean =>
  String(lead?.channel || "").toLowerCase() === "webchat";

const isSmsLead = (lead: Lead | null | undefined): boolean => {
  if (!lead) return false;
  const channel = String(lead.channel || "").toLowerCase();
  if (channel === "webchat") return false;
  if (channel === "sms" || channel === "phone") return true;
  return Boolean(lead.phone && lead.phone.replace(/\D/g, "").length >= 7);
};

const noReplyReason = (options: LeadReplyOptions): string => {
  const reachable = [options.sms, options.email].filter((option) => option.recipient && option.reason);
  if (reachable.length) return Array.from(new Set(reachable.map((option) => String(option.reason)))).join(" ");
  return options.sms.reason && options.sms.reason === options.email.reason ? options.sms.reason : NO_REPLY_CHANNEL_MESSAGE;
};

const inboxHref = (leadId: string) => `/crm/leads?leadId=${encodeURIComponent(leadId)}`;
const resolveInboxHref = (leadId: string, href?: string) => href || inboxHref(leadId);

const leadQueryKey = (leadId: string) => ["lead-quick-view", leadId, "lead"] as const;
const conversationQueryKey = (leadId: string) => ["lead-quick-view", leadId, "conversation"] as const;

const leadName = (lead: Lead) =>
  [lead.firstName, lead.lastName].map((part) => String(part || "").trim()).filter(Boolean).join(" ") || "Unnamed lead";

const inboxLinkClass =
  "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50 dark:border-emerald-400/20 dark:bg-transparent dark:text-emerald-300 dark:hover:bg-emerald-400/10 sm:h-9";

function StatusPill({ status }: { status: string }) {
  const style = getLeadStatusStyle(status);
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium", style.bg, style.text, style.border)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", style.dot)} />
      {style.label || status}
    </span>
  );
}

function InboxLink({ leadId, href, onNavigate }: { leadId: string; href?: string; onNavigate?: () => void }) {
  return (
    <Link href={resolveInboxHref(leadId, href)} onClick={onNavigate} className={inboxLinkClass} data-testid="lead-quick-view-open-inbox">
      Open in Lead Inbox
      <ExternalLink className="h-3.5 w-3.5" />
    </Link>
  );
}

function FooterNotice({
  text,
  leadId,
  inboxHref: leadHref,
  onNavigate,
  action,
  showLink = true,
  busy = false,
}: {
  text: string;
  leadId: string;
  inboxHref?: string;
  onNavigate?: () => void;
  action?: React.ReactNode;
  showLink?: boolean;
  busy?: boolean;
}) {
  return (
    <div
      role="status"
      className="flex shrink-0 flex-wrap items-center gap-2 border-t border-slate-200 bg-white px-3 py-2.5 text-[12px] leading-snug text-slate-600 dark:border-emerald-400/15 dark:bg-[#0f1f19] dark:text-slate-300 sm:px-4"
      data-testid="lead-quick-view-notice"
    >
      {busy ? (
        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-400" />
      ) : (
        <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
      )}
      <span className="min-w-0 flex-1 basis-40">{text}</span>
      {action}
      {showLink && <InboxLink leadId={leadId} href={leadHref} onNavigate={onNavigate} />}
    </div>
  );
}

function QuickViewHeader({
  lead,
  leadId,
  salesRepName,
  onlineRepName,
  variant,
  inboxHref: leadHref,
  onNavigate,
}: {
  lead: Lead;
  leadId: string;
  salesRepName: string;
  onlineRepName: string;
  variant: "sheet" | "panel";
  inboxHref?: string;
  onNavigate?: () => void;
}) {
  const store = String(lead.storeName || lead.location || "").trim();
  const phone = lead.phone ? formatSmsRecipient(lead.phone) : "";
  return (
    <header
      className={cn(
        "shrink-0 border-b border-slate-200 bg-white px-3 py-2.5 dark:border-emerald-400/15 dark:bg-[#0f1f19] sm:px-4",
        variant === "sheet" && "pr-14 sm:pr-14",
      )}
    >
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h2 className="min-w-0 truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{leadName(lead)}</h2>
            {lead.status && <StatusPill status={String(lead.status)} />}
          </div>
          <div className="mt-1 flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex min-w-0 items-center gap-1" title="Sales rep" data-testid="quick-view-sales-rep">
              <UserRound className="h-3 w-3 shrink-0" />
              <span className="truncate">{salesRepName ? `Sales rep: ${salesRepName}` : "No sales rep"}</span>
            </span>
            {onlineRepName && (
              <span className="inline-flex min-w-0 items-center gap-1" title="Online rep" data-testid="quick-view-online-rep">
                <Globe className="h-3 w-3 shrink-0" />
                <span className="truncate">Online rep: {onlineRepName}</span>
              </span>
            )}
            {store && (
              <span className="inline-flex min-w-0 items-center gap-1" title="Store">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate">{store}</span>
              </span>
            )}
            {phone && (
              <span className="inline-flex shrink-0 items-center gap-1" title="Phone">
                <Phone className="h-3 w-3 shrink-0" />
                {phone}
              </span>
            )}
            {lead.email && (
              <span className="inline-flex min-w-0 items-center gap-1 [overflow-wrap:anywhere]" title="Email">
                <Mail className="h-3 w-3 shrink-0" />
                {lead.email}
              </span>
            )}
          </div>
        </div>
        <InboxLink leadId={leadId} href={leadHref} onNavigate={onNavigate} />
      </div>
    </header>
  );
}

function QuickComposer({
  lead,
  options,
  onOptedOut,
  onRefreshConversation,
  onRefreshLead,
  onRefreshOptions,
}: {
  lead: Lead;
  options: LeadReplyOptions;
  onOptedOut: () => void;
  onRefreshConversation: () => void;
  onRefreshLead: () => void;
  onRefreshOptions: () => void;
}) {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const enterSends = usePrefersEnterToSend();
  const subjectId = React.useId();
  const messageId = React.useId();
  const preferred: ComposerChannel = options.defaultChannel || (isSmsLead(lead) ? "sms" : "email");
  const other: ComposerChannel = preferred === "sms" ? "email" : "sms";
  const startChannel = options[preferred].available || !options[other].available ? preferred : other;
  const [chosenChannel, setChosenChannel] = React.useState<ComposerChannel | null>(null);
  const channel = chosenChannel || startChannel;
  const [drafts, setDrafts] = React.useState<Record<ComposerChannel, string>>({ sms: "", email: "" });
  const [subjectDraft, setSubjectDraft] = React.useState<string | null>(null);
  const [isSending, setIsSending] = React.useState(false);
  const [uncertainByKey, setUncertainByKey] = React.useState<Record<string, boolean>>({});
  const sendingRef = React.useRef(false);
  const mountedRef = React.useRef(true);
  const sendRequestIdsRef = React.useRef<Record<string, { id: string; signature: string }>>({});

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const draftKey = `${lead._id}:${channel}`;
  const draft = drafts[channel];
  const smsReason = options.sms.available ? null : options.sms.reason || NO_VALID_PHONE_MESSAGE;
  const emailReason = options.email.available ? null : options.email.reason || NO_CUSTOMER_EMAIL_MESSAGE;
  const channelReason = channel === "sms" ? smsReason : emailReason;
  const recipientLabel =
    channel === "sms" ? (options.sms.recipient ? formatSmsRecipient(options.sms.recipient) : "") : options.email.recipient || "";
  const senderLabel = channel === "sms" ? options.sms.sender?.label || "" : "";
  const subjectValue = subjectDraft ?? options.email.subject;
  const plainEnterSends = channel !== "email";
  const uncertain = Boolean(uncertainByKey[draftKey]);

  const setDraftFor = (target: ComposerChannel, value: string) =>
    setDrafts((previous) => (previous[target] === value ? previous : { ...previous, [target]: value }));

  const sendRequestIdFor = (key: string, parts: unknown[]) => {
    const signature = JSON.stringify(parts);
    const existing = sendRequestIdsRef.current[key];
    if (existing && existing.signature === signature) return existing.id;
    const id = newClientRequestId();
    sendRequestIdsRef.current[key] = { id, signature };
    return id;
  };

  const clearSendRequest = (key: string) => {
    delete sendRequestIdsRef.current[key];
    setUncertainByKey((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  };

  const showLeadAnswered = (leadId: string) => {
    void queryClient.cancelQueries({
      queryKey: ["leads"],
      predicate: (query) => Array.isArray((query.state.data as LeadsListData | undefined)?.leads),
    });
    queryClient.setQueriesData({ queryKey: ["leads"] }, (data: unknown) => {
      const listed = data as LeadsListData | null | undefined;
      if (!listed || !Array.isArray(listed.leads)) return data;
      if (!listed.leads.some((item) => item._id === leadId && item.needsReplySince)) return data;
      return {
        ...listed,
        leads: listed.leads.map((item) => (item._id === leadId ? { ...item, needsReplySince: null } : item)),
      };
    });
    queryClient.setQueryData<Lead | null>(leadQueryKey(leadId), (current) =>
      current && current.needsReplySince ? { ...current, needsReplySince: null } : current,
    );
    void queryClient.invalidateQueries({ queryKey: ["leads", "needs-reply"] });
  };

  const showAutoAssignment = (
    leadId: string,
    assignment: { assignedTo?: unknown; assignedAt?: unknown; onlineRep?: unknown } | null | undefined,
  ) => {
    const assignedTo = assignment?.assignedTo ? String(assignment.assignedTo) : "";
    const onlineRep = assignment?.onlineRep ? String(assignment.onlineRep) : "";
    if (!assignedTo && !onlineRep) return;
    const assignedAt = assignment?.assignedAt ? String(assignment.assignedAt) : new Date().toISOString();
    const change = (item: Lead): Lead => {
      const fillSales = Boolean(assignedTo) && !item.assignedTo;
      const fillOnline = Boolean(onlineRep) && !item.onlineRep;
      if (!fillSales && !fillOnline) return item;
      return {
        ...item,
        ...(fillSales ? { assignedTo, assignedAt } : {}),
        ...(fillOnline ? { onlineRep } : {}),
      };
    };
    queryClient.setQueriesData({ queryKey: ["leads"] }, (data: unknown) => {
      const listed = data as LeadsListData | null | undefined;
      if (!listed || !Array.isArray(listed.leads)) return data;
      if (!listed.leads.some((item) => item._id === leadId)) return data;
      return { ...listed, leads: listed.leads.map((item) => (item._id === leadId ? change(item) : item)) };
    });
    queryClient.setQueryData<Lead | null>(leadQueryKey(leadId), (current) => (current ? change(current) : current));
  };

  const markContacted = async (leadId: string, status: unknown) => {
    if (LEAD_STATUS_CATEGORIES.Sold.includes(String(status || ""))) return;
    const token = await getToken();
    await apiClient.patch(
      `/api/leads/${leadId}`,
      { status: "Contacted", afterReply: true },
      { headers: { Authorization: `Bearer ${token}` } },
    );
  };

  const refreshLists = () => {
    void queryClient.invalidateQueries({ queryKey: ["leads"] });
  };

  const send = async () => {
    const sendingBody = draft.trim();
    if (!sendingBody) return;

    if (channelReason) {
      toast.error(channelReason);
      return;
    }

    if (sendingRef.current) return;
    sendingRef.current = true;
    const sendingLeadId = lead._id;
    const sendingStatus = lead.status;
    const sendingChannel = channel;
    const sendingDraftKey = draftKey;
    setIsSending(true);

    try {
      const token = await getToken();

      if (!token) {
        toast.error("Auth required");
        throw new Error("Authentication required");
      }

      if (sendingChannel === "sms") {
        if (!lead.phone) {
          toast.error("This lead has no phone number on file");
          throw new Error("Missing phone number");
        }
        const smsRecipient = options.sms.recipient || "";
        if (!smsRecipient) {
          toast.error(NO_VALID_PHONE_MESSAGE);
          throw new Error("Missing text recipient");
        }
        const smsFields: Record<string, string> = {
          toPhone: smsRecipient,
          body: sendingBody,
          leadId: sendingLeadId,
          customerName: `${lead.firstName || ""} ${lead.lastName || ""}`.trim(),
          clientRequestId: sendRequestIdFor(sendingDraftKey, ["sms", smsRecipient, sendingBody]),
        };
        const smsResponse = await apiClient.post("/api/crm/communications/messages", smsFields, {
          headers: { Authorization: `Bearer ${token}` },
        });

        clearSendRequest(sendingDraftKey);
        setDraftFor(sendingChannel, "");
        toast.success(smsResponse.data?.data?.duplicate ? "This text was already sent" : "Text message sent");
        showLeadAnswered(sendingLeadId);
        showAutoAssignment(sendingLeadId, smsResponse.data?.data?.assignment);
        onRefreshConversation();

        await markContacted(sendingLeadId, sendingStatus);

        refreshLists();
        onRefreshLead();
        return;
      }

      const formData = new FormData();
      formData.append("message", sendingBody);
      const emailSubject = !options.email.subjectLocked ? subjectDraft ?? options.email.subject : undefined;
      if (emailSubject !== undefined) formData.append("subject", emailSubject);
      formData.append(
        "clientRequestId",
        sendRequestIdFor(sendingDraftKey, ["email", sendingBody, emailSubject ?? "", []]),
      );

      const emailResponse = await apiClient.post(`/api/leads/${sendingLeadId}/reply`, formData, {
        headers: { Authorization: `Bearer ${token}` },
      });

      clearSendRequest(sendingDraftKey);
      setDraftFor(sendingChannel, "");
      setSubjectDraft(null);
      onRefreshOptions();
      toast.success(emailResponse.data?.duplicate ? "This email was already sent" : "Reply sent");
      showLeadAnswered(sendingLeadId);
      showAutoAssignment(sendingLeadId, emailResponse.data?.data);

      await markContacted(sendingLeadId, sendingStatus);

      window.setTimeout(() => {
        if (mountedRef.current) onRefreshConversation();
      }, 1000);

      refreshLists();
      onRefreshLead();
      onRefreshConversation();
    } catch (error) {
      const failure = (error || {}) as SendError;
      const requestUrl = String(failure.config?.url || "");
      const failedOnSend =
        String(failure.config?.method || "").toLowerCase() === "post" && /\/(messages|reply)(\?|$)/.test(requestUrl);
      const noAnswer = failedOnSend ? noServerAnswerMessage(error) : null;
      const serverMessage = failure.response?.data?.message;
      const message =
        (typeof serverMessage === "string" && serverMessage) || noAnswer || "Failed to send reply";

      const responseErrors = failure.response?.data?.errors;
      if (Array.isArray(responseErrors) && responseErrors.some((item) => item?.code === "SMS_OPTED_OUT")) {
        onOptedOut();
      }

      const code = sendErrorCode(failure.response?.data);
      if (code === SEND_UNCERTAIN_CODE || noAnswer) {
        setUncertainByKey((previous) => ({ ...previous, [sendingDraftKey]: true }));
        onRefreshConversation();
      } else if (code === SEND_IN_PROGRESS_CODE) {
        window.setTimeout(() => {
          if (mountedRef.current) onRefreshConversation();
        }, 1500);
      }
      if (code === RECIPIENT_CHANGED_CODE) clearSendRequest(sendingDraftKey);
      if (code && REFRESH_OPTION_CODES.has(code)) onRefreshOptions();

      toast.error(message);
    } finally {
      sendingRef.current = false;
      if (mountedRef.current) setIsSending(false);
    }
  };

  const canSend = !isSending && !channelReason && Boolean(draft.trim());

  return (
    <div
      className="shrink-0 border-t border-slate-200 bg-white px-3 pb-3 pt-2 dark:border-emerald-400/15 dark:bg-[#0f1f19] sm:px-4"
      data-testid="lead-quick-composer"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div
          role="radiogroup"
          aria-label="Send as"
          className="inline-flex shrink-0 rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-emerald-400/15 dark:bg-[#0a1410]"
        >
          {(["sms", "email"] as const).map((option) => {
            const selected = channel === option;
            const available = option === "sms" ? options.sms.available : options.email.available;
            const reason = option === "sms" ? smsReason : emailReason;
            const ChannelIcon = option === "sms" ? MessageSquare : Mail;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={isSending || (!selected && !available)}
                title={available ? `Send by ${CHANNEL_LABELS[option].toLowerCase()}` : reason || undefined}
                onClick={() => {
                  if (!selected) setChosenChannel(option);
                }}
                className={
                  selected
                    ? "inline-flex h-9 items-center gap-1.5 rounded-md bg-white px-3 text-[12px] font-semibold text-emerald-700 shadow-sm dark:bg-[#153426] dark:text-emerald-300 sm:h-7"
                    : "inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-[12px] font-medium text-slate-500 transition hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-45 dark:text-slate-400 dark:hover:text-slate-200 sm:h-7"
                }
              >
                <ChannelIcon className="h-3.5 w-3.5" />
                {CHANNEL_LABELS[option]}
              </button>
            );
          })}
        </div>
        {recipientLabel && (
          <span className="min-w-0 flex-1 basis-40 text-[12px] leading-snug text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">
            To <span className="font-semibold text-slate-800 dark:text-slate-100">{recipientLabel}</span>
            {senderLabel && (
              <>
                {" "}from <span className="font-semibold text-slate-800 dark:text-slate-100">{senderLabel}</span>
              </>
            )}
          </span>
        )}
      </div>

      {channelReason && (
        <div
          role="status"
          className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] leading-snug text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 flex-1">{channelReason}</span>
        </div>
      )}

      {uncertain && (
        <div
          role="status"
          className="mt-2 flex flex-wrap items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] leading-snug text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 flex-1 basis-48">
            {channel === "email"
              ? "We couldn't confirm whether your last email went out. Check the conversation first. If it isn't there, choose Send again."
              : "We couldn't confirm whether your last text went out. Check the conversation first. If it isn't there, choose Send again."}
          </span>
          <button
            type="button"
            onClick={() => {
              clearSendRequest(draftKey);
              void send();
            }}
            disabled={isSending}
            className="min-h-8 shrink-0 rounded-md border border-amber-400/60 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50 dark:border-amber-400/30 dark:bg-transparent dark:text-amber-200 dark:hover:bg-amber-400/10"
          >
            Send again
          </button>
        </div>
      )}

      {channel === "email" && (
        <div className="mt-2">
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 dark:border-emerald-400/15">
            <label htmlFor={subjectId} className="shrink-0 text-[12px] font-medium text-slate-500 dark:text-slate-400">
              Subject
            </label>
            <input
              id={subjectId}
              type="text"
              value={subjectValue}
              maxLength={200}
              readOnly={options.email.subjectLocked}
              disabled={Boolean(channelReason)}
              onChange={(event) => setSubjectDraft(event.target.value)}
              placeholder="Email subject"
              className="h-10 min-w-0 flex-1 bg-transparent text-base text-slate-800 outline-none placeholder:text-slate-400 read-only:text-slate-500 disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-100 dark:read-only:text-slate-400 sm:h-9 sm:text-sm"
            />
          </div>
          {options.email.subjectLocked && (
            <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
              This reply stays in the same email thread, so the subject stays the same.
            </p>
          )}
        </div>
      )}

      <div className="mt-2 flex items-end gap-2">
        <label htmlFor={messageId} className="sr-only">
          {channel === "sms" ? "Text message" : "Email message"}
        </label>
        <textarea
          id={messageId}
          value={draft}
          onChange={(event) => setDraftFor(channel, event.target.value)}
          onKeyDown={(event) => {
            if (isSendShortcut(event, plainEnterSends)) {
              event.preventDefault();
              void send();
            }
          }}
          readOnly={isSending}
          disabled={Boolean(channelReason)}
          rows={2}
          placeholder={
            enterSends && plainEnterSends
              ? "Write a reply… (Enter to send, Shift+Enter for a new line)"
              : "Write a reply…"
          }
          className="max-h-40 min-h-[44px] w-full min-w-0 flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-base leading-snug text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/15 disabled:cursor-not-allowed disabled:opacity-60 dark:border-emerald-400/15 dark:bg-[#0a1410] dark:text-slate-100 dark:placeholder:text-slate-500 sm:text-sm"
          data-testid="lead-quick-composer-input"
        />
        <button
          type="button"
          onClick={() => void send()}
          disabled={!canSend}
          aria-label={channel === "sms" ? "Send text" : "Send email"}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45 sm:px-4"
          data-testid="lead-quick-composer-send"
        >
          {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          <span className="max-sm:sr-only">Send</span>
        </button>
      </div>
    </div>
  );
}

function QuickReplyArea({
  lead,
  leadId,
  conversation,
  conversationSettled,
  onRefreshConversation,
  onRefreshLead,
  inboxHref: leadHref,
  onNavigate,
}: {
  lead: Lead;
  leadId: string;
  conversation: LeadConversationData | null;
  conversationSettled: boolean;
  onRefreshConversation: () => void;
  onRefreshLead: () => void;
  inboxHref?: string;
  onNavigate?: () => void;
}) {
  const [localOptOut, setLocalOptOut] = React.useState(false);
  const webchat = isWebchatLead(lead);
  const optionsQuery = useQuery({
    queryKey: ["lead-quick-view", leadId, "reply-options", String(lead.status || ""), String(lead.phone || ""), String(lead.email || "")],
    queryFn: async () => (await fetchLeadReplyOptions(leadId)) ?? null,
    enabled: !webchat,
    staleTime: 0,
    refetchOnMount: "always",
    placeholderData: keepPreviousData,
    retry: 1,
  });
  const options = optionsQuery.data ?? null;
  const refetchOptions = optionsQuery.refetch;
  const refreshOptions = React.useCallback(() => {
    void refetchOptions();
  }, [refetchOptions]);

  const optedOut =
    localOptOut || Boolean(conversation?.channelState?.sms?.optedOut) || options?.sms?.code === "SMS_OPTED_OUT";

  let blockedReason: string | null = null;
  if (webchat || options?.mode === "webchat") {
    blockedReason = "Web chat replies are sent from the Lead Inbox.";
  } else if (lead.combinedInto?.leadId || conversation?.combine?.combinedInto?.leadId) {
    blockedReason = "This lead was combined into another lead, so replies go there.";
  } else if (isTestLeadStatus(lead.status)) {
    blockedReason = "This lead is marked Test Lead.";
  } else if (isNotALeadStatus(lead.status)) {
    blockedReason = "This lead is marked Not a lead.";
  } else if (isContactRestrictedStatus(lead.status)) {
    blockedReason = "This customer is marked Do Not Contact.";
  } else if (conversation?.composer?.closed || conversation?.composer?.blocked) {
    blockedReason = "This lead is closed.";
  } else if (optedOut) {
    blockedReason = SMS_OPTED_OUT_MESSAGE;
  } else if (options && options.mode === "direct" && !options.sms.available && !options.email.available) {
    blockedReason = noReplyReason(options);
  }

  if (blockedReason) {
    return <FooterNotice text={blockedReason} leadId={leadId} inboxHref={leadHref} onNavigate={onNavigate} />;
  }

  if (!conversationSettled || (optionsQuery.isPending && !options)) {
    return <FooterNotice text="Checking how this customer can be reached…" leadId={leadId} inboxHref={leadHref} showLink={false} busy />;
  }

  if (!options || options.mode !== "direct") {
    return (
      <FooterNotice
        text="We couldn't check how to reach this customer."
        leadId={leadId}
        inboxHref={leadHref}
        onNavigate={onNavigate}
        action={
          <button
            type="button"
            onClick={refreshOptions}
            disabled={optionsQuery.isFetching}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-emerald-400/20 dark:text-slate-300 dark:hover:bg-emerald-400/10 sm:h-9"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", optionsQuery.isFetching && "animate-spin")} />
            Try again
          </button>
        }
      />
    );
  }

  return (
    <QuickComposer
      lead={lead}
      options={options}
      onOptedOut={() => setLocalOptOut(true)}
      onRefreshConversation={onRefreshConversation}
      onRefreshLead={onRefreshLead}
      onRefreshOptions={refreshOptions}
    />
  );
}

function QuickViewBody({
  leadId,
  variant,
  inboxHref: leadHref,
  onClose,
  onNavigate,
}: {
  leadId: string;
  variant: "sheet" | "panel";
  inboxHref?: string;
  onClose: () => void;
  onNavigate?: () => void;
}) {
  const { getToken } = useAuth();
  const { theme } = useTheme();
  const { data: teamMembers = [], isSuccess: teamLoaded } = useTeamMembers();

  React.useEffect(() => {
    injectSS4Styles();
    injectLeadDetailsPanelStyles();
    injectConversationWorkspaceStyles();
  }, []);

  const leadQuery = useQuery({
    queryKey: leadQueryKey(leadId),
    queryFn: async () => {
      const token = await getToken();
      const res = await apiClient.get(`/api/leads/${leadId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return (res.data?.data ?? null) as Lead | null;
    },
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: POLL_MS,
    retry: (count, error) => ![403, 404].includes(errorStatus(error) || 0) && count < 1,
  });

  const conversationQuery = useQuery({
    queryKey: conversationQueryKey(leadId),
    queryFn: async () => (await fetchLeadConversation(leadId)) ?? null,
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: POLL_MS,
    retry: 1,
  });

  const refetchLead = leadQuery.refetch;
  const refetchConversation = conversationQuery.refetch;
  const refreshLead = React.useCallback(() => {
    void refetchLead();
  }, [refetchLead]);
  const refreshConversation = React.useCallback(() => {
    void refetchConversation();
  }, [refetchConversation]);

  const lead = leadQuery.data ?? null;
  const conversation = conversationQuery.data ?? null;
  const conversationItems = conversation?.items;
  const threads = React.useMemo(
    () => (Array.isArray(conversationItems) ? conversationItemsToThread(conversationItems, leadId) : []),
    [conversationItems, leadId],
  );
  const conversationMeta = React.useMemo<LeadConversationMeta | null>(
    () =>
      conversation
        ? {
            composer: conversation.composer,
            earlier: conversation.earlier,
            combine: conversation.combine ? { ...conversation.combine, canUndo: false } : null,
            unavailableSources: conversation.unavailableSources || [],
            unverified: Boolean(conversation.lead?.unverified),
            nextCursor: conversation.nextCursor,
          }
        : null,
    [conversation],
  );
  const loadState: "loading" | "ready" | "error" = conversation
    ? "ready"
    : conversationQuery.isError
      ? "error"
      : "loading";

  const repName = (repId: unknown) => {
    const id = repId ? String(repId) : "";
    if (!id) return "";
    return (
      (Array.isArray(teamMembers) ? teamMembers.find((member) => String(member._id) === id)?.name : "") ||
      (teamLoaded ? "Former team member" : "Team member")
    );
  };
  const salesRepName = repName(lead?.assignedTo);
  const onlineRepName = repName(lead?.onlineRep);

  const status = errorStatus(leadQuery.error);

  return (
    <div className="ss4 flex h-full min-h-0 flex-1 flex-col overflow-hidden" data-theme={theme} data-testid="lead-quick-view">
      {leadQuery.isPending ? (
        <div className="flex flex-1 flex-col gap-3 p-4" aria-busy="true" aria-label="Loading conversation">
          <div className="h-4 w-40 animate-pulse rounded bg-slate-200/70 dark:bg-emerald-400/10" />
          <div className="h-3 w-56 animate-pulse rounded bg-slate-200/70 dark:bg-emerald-400/10" />
          {[0, 1, 2].map((row) => (
            <div key={row} className={cn("flex", row % 2 ? "justify-end" : "justify-start")}>
              <div className="h-10 w-2/3 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-emerald-400/10" />
            </div>
          ))}
        </div>
      ) : !lead ? (
        <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <AlertTriangle className="h-5 w-5 text-amber-500" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            {status === 404
              ? "This lead wasn't found."
              : status === 403
                ? "You don't have access to this lead."
                : "Couldn't load this lead."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {status !== 404 && status !== 403 && (
              <button
                type="button"
                onClick={refreshLead}
                disabled={leadQuery.isFetching}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-emerald-400/20 dark:text-slate-300 dark:hover:bg-emerald-400/10 sm:h-9"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", leadQuery.isFetching && "animate-spin")} />
                Try again
              </button>
            )}
            <InboxLink leadId={leadId} href={leadHref} onNavigate={onNavigate} />
          </div>
        </div>
      ) : (
        <>
          <QuickViewHeader
            lead={lead}
            leadId={leadId}
            salesRepName={salesRepName}
            onlineRepName={onlineRepName}
            variant={variant}
            inboxHref={leadHref}
            onNavigate={onNavigate}
          />
          <div className="border-b px-3 py-2">
            <TestDriveAgreementCard leadId={leadId} />
          </div>
          <div className="relative flex min-h-0 flex-1 flex-col [&_.suprah-conversation-shell>header]:hidden">
            <ConversationView
              lead={lead}
              threads={threads}
              conversationMeta={conversationMeta}
              loadState={loadState}
              onClose={onClose}
              sourceEmail={LEADS_SOURCE_EMAIL}
            />
          </div>
          <QuickReplyArea
            lead={lead}
            leadId={leadId}
            conversation={conversation}
            conversationSettled={Boolean(conversation) || conversationQuery.isError}
            onRefreshConversation={refreshConversation}
            onRefreshLead={refreshLead}
            inboxHref={leadHref}
            onNavigate={onNavigate}
          />
        </>
      )}
    </div>
  );
}

const noop = () => undefined;

export function LeadQuickViewSheet({
  leadId,
  open,
  onOpenChange,
  wide = false,
  inboxHref: leadHref,
}: {
  leadId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  wide?: boolean;
  inboxHref?: string;
}): React.JSX.Element {
  const close = React.useCallback(() => onOpenChange(false), [onOpenChange]);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className={cn(
          "flex w-full flex-col gap-0 overflow-hidden p-0",
          wide ? "sm:max-w-3xl lg:max-w-4xl" : "sm:max-w-xl",
        )}
        data-testid="lead-quick-view-sheet"
        data-wide={wide ? "true" : "false"}
      >
        <SheetTitle className="sr-only">Conversation</SheetTitle>
        <SheetDescription className="sr-only">Read this lead&apos;s messages and send a quick reply.</SheetDescription>
        {leadId ? <QuickViewBody key={leadId} leadId={leadId} variant="sheet" inboxHref={leadHref} onClose={close} onNavigate={close} /> : null}
      </SheetContent>
    </Sheet>
  );
}

export function LeadQuickViewPanel({
  leadId,
  className,
  inboxHref: leadHref,
}: {
  leadId: string;
  className?: string;
  inboxHref?: string;
}): React.JSX.Element {
  return (
    <section
      className={cn("flex h-[600px] min-h-0 flex-col overflow-hidden rounded-xl border bg-card", className)}
      aria-label="Conversation"
      data-testid="lead-quick-view-panel"
    >
      <QuickViewBody key={leadId} leadId={leadId} variant="panel" inboxHref={leadHref} onClose={noop} />
    </section>
  );
}
