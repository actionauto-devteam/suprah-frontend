"use client";

import * as React from "react";
import { MessageSafetyActions } from "@/components/app-safety/MessageSafetyActions";
import {
  ArrowDown,
  ArrowLeft,
  Mail,
  MessageSquare,
  PanelRightOpen,
  Users,
  Phone,
  PhoneOff,
  X,
  ChevronDown,
  ClipboardList,
  Bot,
  AlertTriangle,
  Link2,
  Loader2,
  Merge,
  MessageCircle,
  Paperclip,
  RefreshCw,
  ShieldAlert,
  Zap,
} from "lucide-react";
import { cn, decodeHtmlEntities } from "@/lib/utils";
import { linkifyText } from "@/lib/chatFormat";
import { useOrg } from "@/hooks/useOrg";
import { useAssistantSenders } from "@/hooks/useAssistantSenders";
import { AssistantSenderTag } from "./AssistantSenderTag";
import { Avatar } from "./atomic/Avatar";
import { CustomerAreaChip } from "./atomic/CustomerAreaChip";
import { NeedsReplyBanner } from "./atomic/NeedsReplyBanner";
import { CallCard } from "./CallCard";
import { CoachAiPopover } from "./CoachAiPopover";
import { visibleThreadEntries } from "@/lib/messageIdentity";
import { CombineNotice, EarlierConversations } from "./EarlierConversations";
import { CopyConversationLinkButton } from "./CopyConversationLinkButton";
import { EmailAttachmentButton, TextMessageMedia, type MessageMediaItem } from "./MessageMedia";
import type { LeadConversationMeta, TimelineNote } from "@/lib/api/leadConversation";
import { NO_CONTACT_HINT, NO_CONTACT_LABEL, leadHasNoContact } from "@/lib/leadContact";
import { LeadPhoneWithConsent } from "./LeadPhoneWithConsent";
import { CustomerSourceIcon } from "@/components/customer-source/CustomerSourceIcon";
import { MDT_TZ, isTodayMDT, isYesterdayMDT, mdtDateKey } from "@/lib/timezone";

interface ConversationViewProps {
  lead: any;
  threads?: any[];
  hideConversationChrome?: boolean;
  onClose: () => void;
  sourceEmail: string;
  siblingCount?: number;
  onReplyToSiblings?: () => void;
  conversationMeta?: LeadConversationMeta | null;
  combinedNotes?: TimelineNote[];
  onLoadOlder?: (cursor: string) => Promise<void>;
  loadState?: "loading" | "ready" | "error";
  onRetryLoad?: () => void;
  onLinkUnverified?: () => void;
  onCombineUndone?: () => void;
  onBack?: () => void;
  onShowDetails?: () => void;
  actionBar?: React.ReactNode;
  onNoReplyNeeded?: () => void;
  noReplyBusy?: boolean;
  highlightNoteId?: string | null;
  highlightRequest?: number;
  onHighlightShown?: () => void;
}

const CHANNEL_LABELS: Record<string, string> = {
  sms: "Text",
  email: "Email",
  webchat: "Web Chat",
};

const channelOf = (
  message: { channel?: unknown; conversationId?: unknown; sessionId?: unknown; fromTimeline?: unknown } | null | undefined,
  lead: { channel?: unknown } | null | undefined,
) => {
  if (message?.channel) return String(message.channel);
  if (message?.conversationId) return "sms";
  if (message?.sessionId) return "webchat";
  if (message?.fromTimeline) return "";
  const leadChannel = String(lead?.channel || "").toLowerCase();
  return leadChannel === "webchat" ? "webchat" : "";
};

interface InquiryField {
  label: string;
  value: React.ReactNode;
}

interface InquirySection {
  title: string;
  fields: InquiryField[];
}

const getLeadName = (lead: any) =>
  [lead?.firstName, lead?.lastName]
    .filter(Boolean)
    .join(" ") ||
  lead?.senderName ||
  "Unknown";

const getMessageText = (message: any) =>
  message?.body ||
  message?.text ||
  message?.snippet ||
  message?.content ||
  "";

const isOutboundMessage = (
  message: any,
  sourceEmail: string,
) => {
  const direction = String(
    message?.direction || "",
  ).toLowerCase();

  if (direction) {
    return (
      direction === "outbound" ||
      direction === "sent"
    );
  }

  const from = String(
    message?.from ||
    message?.sender ||
    message?.senderEmail ||
    "",
  ).toLowerCase();

  return Boolean(
    from &&
    sourceEmail &&
    from.includes(sourceEmail.toLowerCase()),
  );
};

const formatTimestamp = (value: any) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return new Intl.DateTimeFormat("en-US", {
    timeZone: MDT_TZ,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
};

const cleanValue = (value: unknown) => {
  const text = String(value || "").trim();

  if (
    !text ||
    text.toLowerCase() === "undefined" ||
    text.toLowerCase() === "null" ||
    text.toLowerCase() === "not provided"
  ) {
    return "";
  }

  return text;
};

const getFieldFromText = (
  text: string,
  labels: string[],
) => {
  for (const label of labels) {
    const expression = new RegExp(
      `(?:^|\\n)\\s*${label}\\s*:\\s*(.+)`,
      "i",
    );

    const match = text.match(expression);

    if (match?.[1]) {
      return cleanValue(match[1]);
    }
  }

  return "";
};

const getCoApplicantSections = (text: string): InquirySection[] =>
  text
    .split(/\r?\n[ \t]*—[ \t]*Co-applicant[ \t]*—[ \t]*\r?\n/i)
    .slice(1)
    .map((block) => {
      const details = block.split(/\r?\n[ \t]*(?:\r?\n|—)/)[0];
      return [
        { label: "Name", value: getFieldFromText(details, ["Name"]) },
        { label: "Email", value: getFieldFromText(details, ["Email"]) },
        { label: "Phone", value: getFieldFromText(details, ["Phone"]) },
      ].filter((field) => field.value);
    })
    .filter((fields) => fields.length > 0)
    .map((fields, index) => ({ title: index ? `Co-applicant ${index + 1}` : "Co-applicant", fields }));

const buildInquirySections = (
  lead: any,
  message: any,
): InquirySection[] => {
  const text = getMessageText(message);

  const name =
    cleanValue(
      [lead?.firstName, lead?.lastName]
        .filter(Boolean)
        .join(" "),
    ) ||
    cleanValue(lead?.senderName) ||
    getFieldFromText(text, ["Name"]);

  const email =
    cleanValue(lead?.email) ||
    cleanValue(lead?.senderEmail) ||
    getFieldFromText(text, ["Email"]);

  const phone =
    cleanValue(lead?.phone) ||
    getFieldFromText(text, ["Phone"]);

  const address =
    cleanValue(lead?.address) ||
    getFieldFromText(text, ["Address"]);

  const vehicle =
    cleanValue(
      [
        lead?.vehicle?.year,
        lead?.vehicle?.make,
        lead?.vehicle?.model,
      ]
        .filter(Boolean)
        .join(" "),
    ) ||
    getFieldFromText(text, ["Vehicle"]);

  const condition =
    cleanValue(lead?.vehicle?.condition) ||
    getFieldFromText(text, ["Condition"]);

  const vin =
    cleanValue(lead?.vehicle?.vin) ||
    getFieldFromText(text, ["VIN"]);

  const stock =
    cleanValue(lead?.vehicle?.stock) ||
    getFieldFromText(text, ["Stock", "Stock #"]);

  const dealer =
    cleanValue(lead?.dealerVendor) ||
    cleanValue(lead?.dealerName) ||
    getFieldFromText(text, [
      "Dealer/Vendor",
      "Dealer",
    ]);

  const requestDate =
    cleanValue(lead?.requestDate) ||
    getFieldFromText(text, ["Request Date"]) ||
    cleanValue(lead?.createdAt);

  const contactFields: InquiryField[] = [
    { label: "Name", value: name || "Unknown" },
    { label: "Email", value: email },
    {
      label: "Phone",
      value: phone ? (
        <LeadPhoneWithConsent leadId={lead?._id} phone={phone} consent={lead?.smsConsent} />
      ) : (
        phone
      ),
    },
    { label: "Address", value: address },
  ].filter((field) => field.value);

  const vehicleFields: InquiryField[] = [
    { label: "Vehicle", value: vehicle },
    { label: "Condition", value: condition },
    { label: "VIN", value: vin },
    { label: "Stock #", value: stock },
  ].filter((field) => field.value);

  const leadFields: InquiryField[] = [
    { label: "Dealer/Vendor", value: dealer },
    {
      label: "Request Date",
      value: requestDate
        ? formatTimestamp(requestDate)
        : "",
    },
  ].filter((field) => field.value);

  return [
    {
      title: "Contact Information",
      fields: contactFields,
    },
    ...getCoApplicantSections(text),
    {
      title: "Vehicle Interest",
      fields: vehicleFields,
    },
    {
      title: "Lead Details",
      fields: leadFields,
    },
  ].filter((section) => section.fields.length > 0);
};

/*
 * FIX: the customer's actual message was NEVER rendered by the inquiry card.
 * buildInquirySections only produces Contact/Vehicle/Lead-Details fields, so
 * the person's typed inquiry — even when present on the lead — was dropped
 * at render time. This extractor finds the message from, in order:
 *   1. lead.comments (set at ingestion / by the backfill script)
 *   2. a "— Customer Comments —" section inside the message text
 *   3. a labeled block in the raw text ("SHOPPER COMMENT:", "Comments:", …)
 */
/*
 * Aggregator summaries (DealersCloud forwarding CarGurus/Autotrader) arrive
 * as one pipe-delimited line full of metadata. When such text reaches the
 * UI, pull out just the human message. IMPORTANT: customers often include
 * their own email/phone INSIDE the message ("You can reach me at ..."), so
 * a segment is only rejected for containing an email when it does NOT read
 * like a sentence.
 */
const AGGREGATOR_MARKERS =
  /view shopper signals|cargurus imv|likelihood to buy|deal rating|shopper signals/i;

const looksLikeSentence = (text: string) =>
  /[.!?]/.test(text) && text.split(/\s+/).length >= 6;

const cleanAggregatorText = (raw: string): string => {
  const text = (raw || "").replace(/\s+/g, " ").trim();
  if (!text || !AGGREGATOR_MARKERS.test(text)) return (raw || "").trim();

  const METADATA_PREFIXES = [
    "view shopper signals", "likelihood to buy", "cargurus", "deal rating",
    "is from shippable", "delivery cost", "price + delivery", "vin:",
    "stock#", "stock #", "sales lead", "switch opportunity", "lead type",
    "tracking", "pixall", "tcpaoptin",
  ];
  const VIN_RE = /\b[A-HJ-NPR-Z0-9]{17}\b/;
  const EMAIL_RE = /[^\s]+@[^\s]+\.[^\s]+/;
  const URL_RE = /https?:\/\//i;

  for (const segment of text.split("|").map((part) => part.trim())) {
    const candidate = segment.replace(/\s*\([^)]*\)\s*$/, "").trim();
    if (candidate.length < 15 || candidate.length > 600) continue;

    const lower = candidate.toLowerCase();
    if (METADATA_PREFIXES.some((prefix) => lower.startsWith(prefix))) continue;
    if (URL_RE.test(candidate) || VIN_RE.test(candidate)) continue;
    if (EMAIL_RE.test(candidate) && !looksLikeSentence(candidate)) continue;
    if (!/[a-zA-Z]{3}/.test(candidate)) continue;
    if (candidate.split(" ").length < 4) continue;

    return candidate;
  }
  return text; // nothing better found — show the original rather than nothing
};

const HTML_MARKUP = /<\/?(?:br|div|p|b|strong|em|span|table|tbody|tr|td|th|font|a|li|ul|ol|h[1-6]|html|body|style|center|hr)\b[^>]*>/gi;
const ADF_MARKUP = /<\?xml|<\?adf|<adf[\s>]|<prospect[\s>]/i;

const hasMarkup = (text: string) => ADF_MARKUP.test(text) || (text.match(HTML_MARKUP) || []).length >= 2;

const plainFromHtml = (text: string) =>
  decodeHtmlEntities(
    text
      .replace(/<(script|style|head)[^>]*>[\s\S]*?<\/\1>/gi, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const readableMarkup = (message: any, raw: string): string => {
  const text = getMessageText(message);
  if (message?.fromTimeline && text && !hasMarkup(text)) return text.trim();
  return ADF_MARKUP.test(raw) ? "" : plainFromHtml(raw);
};

const extractCustomerComments = (
  lead: any,
  message: any,
): string => {
  const direct = decodeHtmlEntities(cleanValue(lead?.comments));
  if (direct && hasMarkup(direct)) return readableMarkup(message, direct);
  if (direct) return cleanAggregatorText(direct);

  const text = getMessageText(message);
  if (!text) return "";
  if (hasMarkup(text)) return readableMarkup(message, text);

  const section = text.match(
    /—\s*Customer Comments\s*—\s*\n?([\s\S]*?)(?=\n\s*—\s|$)/i,
  );
  if (section?.[1]?.trim()) {
    return cleanAggregatorText(section[1].trim());
  }

  const labeled = text.match(
    /\b(?:shopper\s+comments?|customer\s+comments?|comments?|customer\s+message)\s*:\s*\n?([\s\S]{10,600}?)(?=\n\s*\n|\n[A-Z][A-Z0-9 \/#&'.-]{2,}:|$)/i,
  );
  const candidate = labeled?.[1]?.replace(/\s+/g, " ").trim() || "";
  if (
    candidate.length >= 10 &&
    !/^https?:\/\//i.test(candidate) &&
    !/\b[A-HJ-NPR-Z0-9]{17}\b/.test(candidate)
  ) {
    return cleanAggregatorText(candidate);
  }
  const fromRaw = cleanAggregatorText(text);
  return fromRaw !== text.replace(/\s+/g, " ").trim() ? fromRaw : "";
};

const isLeadInquiryMessage = (
  message: any,
  index: number,
) => {
  if (message?.fromTimeline) return Boolean(message?.isLeadFallback);
  const text = getMessageText(message).toLowerCase();

  return Boolean(
    message?.isLeadFallback ||
    index === 0 ||
    text.includes("new lead from credit application") ||
    text.includes("contact information") ||
    text.includes("vehicle interest"),
  );
};

/* ============================================================================
 * PODIUM-STYLE REDESIGN (conversation pane)
 * Light, airy inbox aesthetic: soft canvas, white inbound bubbles with a
 * hairline border, tinted outbound bubbles, small "Name · time" attributions,
 * centered day chips and system lines, and a card-based inquiry block.
 * All logic, props, and data fixes above are unchanged — this section is
 * presentation only, self-contained Tailwind with dark-mode variants.
 * ==========================================================================*/

const LOAD_OLDER_THRESHOLD_PX = 300;

const DAY_CHIP_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: MDT_TZ,
  weekday: "short",
  month: "short",
  day: "numeric",
});

const dayKeyOf = (value: any) => {
  const date = new Date(value || 0);
  return Number.isNaN(date.getTime()) ? "unknown" : mdtDateKey(date);
};

const dayChipLabel = (value: any) => {
  const date = new Date(value || 0);
  if (Number.isNaN(date.getTime())) return "";
  if (isTodayMDT(date)) return "Today";
  if (isYesterdayMDT(date)) return "Yesterday";
  return DAY_CHIP_FORMAT.format(date);
};

function DayChip({ label }: { label: string }) {
  if (!label) return null;
  return (
    <div className="my-4 flex items-center justify-center">
      <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-500 shadow-sm dark:border-emerald-400/20 dark:bg-[#0f1f19] dark:text-emerald-200/70">
        {label}
      </span>
    </div>
  );
}

function SectionTitle({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <p className="mb-1 mt-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400 first:mt-0 dark:text-slate-500">
      {children}
    </p>
  );
}

function InquiryFieldRow({
  field,
  isLast,
}: {
  field: InquiryField;
  isLast: boolean;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-[92px_minmax(0,1fr)] items-baseline gap-3 py-1.5",
        !isLast && "border-b border-slate-100 dark:border-emerald-400/10",
      )}
    >
      <span className="text-right text-xs text-slate-400 dark:text-slate-500">
        {field.label}
      </span>
      <span className="min-w-0 wrap-break-word text-[13px] font-medium text-slate-800 dark:text-slate-100">
        {field.value}
      </span>
    </div>
  );
}

/**
 * LeadInquiryDetails — the customer/vehicle/lead field grid, pinned as a
 * sticky collapsible strip at the top of the conversation (it no longer
 * lives inside the thread). Exported so it can also be mounted at the top
 * of LeadDetailsPanel if preferred.
 */
export function LeadInquiryDetails({
  lead,
  defaultExpanded = false,
}: {
  lead: any;
  defaultExpanded?: boolean;
}) {
  const [expanded, setExpanded] = React.useState(defaultExpanded);

  const sections = buildInquirySections(lead, {
    body: lead?.parsedContent || lead?.body || "",
  });
  if (sections.length === 0) return null;

  const vehicleLine = [
    lead?.vehicle?.year,
    lead?.vehicle?.make,
    lead?.vehicle?.model,
  ]
    .filter(Boolean)
    .join(" ");

  const vinTail = lead?.vehicle?.vin
    ? `VIN …${String(lead.vehicle.vin).slice(-6)}`
    : "";

  const Chip = ({ children }: { children: React.ReactNode }) => (
    <span className="inline-flex max-w-full items-center truncate rounded-full border border-emerald-500/20 bg-emerald-500/5 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/5 dark:text-emerald-300">
      {children}
    </span>
  );

  return (
    <div className="border-b border-slate-200 bg-white dark:border-emerald-400/10 dark:bg-[#0f1f19]/90">
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        className="flex w-full items-center gap-2 px-3.5 py-2 text-left transition hover:bg-emerald-500/[0.04] dark:hover:bg-emerald-400/[0.05]"
        aria-expanded={expanded}
      >
        <ClipboardList className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
        <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-600 dark:text-emerald-400">
          Lead details
        </span>

        {!expanded && (
          <span className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
            {vehicleLine && <Chip>{vehicleLine}</Chip>}
            {lead?.vehicle?.stock && <Chip>#{lead.vehicle.stock}</Chip>}
            {vinTail && (
              <span className="hidden sm:inline-flex">
                <Chip>{vinTail}</Chip>
              </span>
            )}
          </span>
        )}

        <ChevronDown
          className={cn(
            "ml-auto h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform",
            expanded && "rotate-180",
          )}
        />
      </button>

      {expanded && (
        <div
          className="grid max-h-[40vh] grid-cols-1 gap-x-8 overflow-y-auto overscroll-contain px-3.5 pb-2.5 lg:grid-cols-2"
          data-testid="lead-details-strip-body"
        >
          {sections.map((section) => (
            <section
              key={section.title}
              className={cn(
                "min-w-0",
                section.title === "Lead Details" && "lg:col-span-2",
              )}
            >
              <p className="mb-0.5 mt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 first:mt-0 dark:text-slate-500">
                {section.title}
              </p>
              <div
                className={cn(
                  section.title === "Lead Details" &&
                    "grid grid-cols-1 gap-x-8 md:grid-cols-2",
                )}
              >
                {section.fields.map((field) => (
                  <div
                    key={`${section.title}-${field.label}`}
                    className="grid grid-cols-[80px_minmax(0,1fr)] items-baseline gap-2.5 py-[3px]"
                  >
                    <span className="text-right text-[11px] text-slate-400 dark:text-slate-500">
                      {field.label}
                    </span>
                    <span className="min-w-0 wrap-break-word lead-text-12 font-medium text-slate-700 dark:text-slate-200">
                      {field.value}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export function ConversationView({
  lead,
  threads = [],
  hideConversationChrome = false,
  onClose,
  sourceEmail,
  siblingCount = 0,
  onReplyToSiblings,
  conversationMeta = null,
  combinedNotes,
  onLoadOlder,
  loadState = "ready",
  onRetryLoad,
  onLinkUnverified,
  onCombineUndone,
  onBack,
  onShowDetails,
  actionBar,
  onNoReplyNeeded,
  noReplyBusy = false,
  highlightNoteId = null,
  highlightRequest = 0,
  onHighlightShown,
}: ConversationViewProps) {
  const { organization } = useOrg();
  const isAssistantSender = useAssistantSenders();
  const messageAreaRef = React.useRef<HTMLDivElement | null>(null);
  const messageContentRef = React.useRef<HTMLDivElement | null>(null);
  const pinnedRef = React.useRef(true);
  const autoTopRef = React.useRef(0);
  const userScrollAtRef = React.useRef(0);
  const newestSeenRef = React.useRef<{ leadId: string | null; at: number }>({ leadId: null, at: 0 });
  const [newMessageFor, setNewMessageFor] = React.useState<string | null>(null);
  const highlightShownAtRef = React.useRef(0);
  const highlightWaitingRef = React.useRef(false);
  const onHighlightShownRef = React.useRef(onHighlightShown);
  const [expandedFailureKey, setExpandedFailureKey] = React.useState<string | null>(null);

  React.useEffect(() => {
    onHighlightShownRef.current = onHighlightShown;
  }, [onHighlightShown]);

  const findHighlightedNote = React.useCallback(() => {
    if (!highlightNoteId || !/^[a-f0-9]{24}$/i.test(highlightNoteId)) return null;
    return messageAreaRef.current?.querySelector<HTMLElement>(`[data-note-id="${highlightNoteId}"]`) || null;
  }, [highlightNoteId]);

  const showHighlightedNote = React.useCallback((element: HTMLElement) => {
    highlightWaitingRef.current = false;
    highlightShownAtRef.current = Date.now();
    element.scrollIntoView({ behavior: "smooth", block: "center" });
    onHighlightShownRef.current?.();
  }, []);

  const stickToBottom = React.useCallback((element: HTMLElement) => {
    element.scrollTop = element.scrollHeight;
    autoTopRef.current = element.scrollTop;
  }, []);

  const scrollToLatest = React.useCallback(() => {
    const element = messageAreaRef.current;
    pinnedRef.current = true;
    setNewMessageFor(null);
    if (element) stickToBottom(element);
  }, [stickToBottom]);

  React.useEffect(() => {
    highlightShownAtRef.current = 0;
    highlightWaitingRef.current = Boolean(highlightNoteId);
    if (!highlightNoteId) return;
    pinnedRef.current = false;
    let attempts = 0;
    let timer = 0;
    const seek = () => {
      if (!highlightWaitingRef.current) return;
      const element = findHighlightedNote();
      if (element) {
        showHighlightedNote(element);
        return;
      }
      attempts += 1;
      if (attempts < 12) timer = window.setTimeout(seek, 300);
      else {
        highlightWaitingRef.current = false;
        scrollToLatest();
        onHighlightShownRef.current?.();
      }
    };
    timer = window.setTimeout(seek, 150);
    return () => window.clearTimeout(timer);
  }, [highlightNoteId, highlightRequest, findHighlightedNote, showHighlightedNote, scrollToLatest, lead?._id]);

  React.useLayoutEffect(() => {
    pinnedRef.current = true;
    const element = messageAreaRef.current;
    if (element) stickToBottom(element);
  }, [lead?._id, stickToBottom]);

  React.useEffect(() => {
    const element = messageAreaRef.current;
    const content = messageContentRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (!pinnedRef.current || highlightWaitingRef.current) return;
      if (Date.now() - highlightShownAtRef.current < 8000) return;
      stickToBottom(element);
    });
    observer.observe(element);
    if (content) observer.observe(content);
    return () => observer.disconnect();
  }, [stickToBottom]);

  React.useEffect(() => {
    const keepConversationAtBottom = () => {
      const element = messageAreaRef.current;
      if (!element || highlightWaitingRef.current) return;
      if (Date.now() - highlightShownAtRef.current < 8000) return;
      pinnedRef.current = true;
      window.requestAnimationFrame(() => {
        stickToBottom(element);
      });
    };
    window.addEventListener(
      "crm-leads:keep-conversation-bottom",
      keepConversationAtBottom,
    );
    return () => {
      window.removeEventListener(
        "crm-leads:keep-conversation-bottom",
        keepConversationAtBottom,
      );
    };
  }, [stickToBottom]);

  const groupedThreads = React.useMemo(() => visibleThreadEntries(threads, lead), [threads, lead]);

  const leadNotes = lead?.notes;
  const leadCreatedAt = lead?.createdAt;

  const renderItems = React.useMemo(() => {
    const messageItems = groupedThreads.map((group) => {
      const stamp =
        group.message?.createdAt ||
        group.message?.date ||
        group.message?.timestamp ||
        leadCreatedAt;
      return {
        kind: "message" as const,
        ...group,
        stamp,
        sortKey: new Date(stamp || 0).getTime(),
      };
    });
    const ownNotes = Array.isArray(leadNotes) ? leadNotes : [];
    const ownNoteIds = new Set(ownNotes.map((note) => String(note?._id || "")).filter(Boolean));
    const otherLeadNotes = (combinedNotes || []).filter((note) => !ownNoteIds.has(String(note._id)));
    const noteItems = [...ownNotes, ...otherLeadNotes].map((note: any, noteIndex: number) => ({
      kind: "note" as const,
      note,
      noteIndex,
      stamp: note?.createdAt,
      sortKey: new Date(note?.createdAt || 0).getTime(),
    }));
    const merged = [...messageItems, ...noteItems].sort((a, b) => a.sortKey - b.sortKey);

    return merged.map((entry, entryIndex) => {
      const showDayChip =
        entryIndex === 0 ||
        dayKeyOf(entry.stamp) !== dayKeyOf(merged[entryIndex - 1].stamp);
      return { ...entry, showDayChip };
    });
  }, [groupedThreads, leadNotes, combinedNotes, leadCreatedAt]);

  const currentLeadId = lead?._id ? String(lead._id) : null;
  const newestAt = renderItems.length ? renderItems[renderItems.length - 1].sortKey : 0;
  React.useEffect(() => {
    const seen = newestSeenRef.current;
    if (seen.leadId !== currentLeadId) {
      newestSeenRef.current = { leadId: currentLeadId, at: newestAt };
      setNewMessageFor(null);
      return;
    }
    if (!(newestAt > seen.at)) return;
    newestSeenRef.current = { leadId: currentLeadId, at: newestAt };
    if (!pinnedRef.current && !highlightWaitingRef.current && currentLeadId) setNewMessageFor(currentLeadId);
  }, [currentLeadId, newestAt]);

  const olderCursor = onLoadOlder ? conversationMeta?.nextCursor || null : null;
  const [loadingOlderFor, setLoadingOlderFor] = React.useState<string | null>(null);
  const loadingOlder = Boolean(currentLeadId) && loadingOlderFor === currentLeadId;
  const olderBusyRef = React.useRef<string | null>(null);
  const olderRetryAtRef = React.useRef(0);
  const olderAnchorRef = React.useRef<{ leadId: string; fromBottom: number } | null>(null);

  const loadOlder = () => {
    const element = messageAreaRef.current;
    if (!element || !onLoadOlder || !olderCursor || !currentLeadId) return;
    if (olderBusyRef.current === currentLeadId || Date.now() < olderRetryAtRef.current) return;
    const leadAtStart = currentLeadId;
    olderBusyRef.current = leadAtStart;
    olderAnchorRef.current = { leadId: leadAtStart, fromBottom: element.scrollHeight - element.scrollTop };
    setLoadingOlderFor(leadAtStart);
    onLoadOlder(olderCursor)
      .catch(() => {
        olderRetryAtRef.current = Date.now() + 3000;
      })
      .finally(() => {
        if (olderBusyRef.current === leadAtStart) olderBusyRef.current = null;
        setLoadingOlderFor((current) => (current === leadAtStart ? null : current));
      });
  };
  const loadOlderRef = React.useRef(loadOlder);
  React.useEffect(() => {
    loadOlderRef.current = loadOlder;
  });

  React.useLayoutEffect(() => {
    const anchor = olderAnchorRef.current;
    const element = messageAreaRef.current;
    if (!anchor || !element) return;
    if (anchor.leadId !== currentLeadId) {
      olderAnchorRef.current = null;
      return;
    }
    element.scrollTop = Math.max(0, element.scrollHeight - anchor.fromBottom);
    if (!loadingOlder) olderAnchorRef.current = null;
  }, [renderItems, loadingOlder, currentLeadId]);

  React.useEffect(() => {
    const element = messageAreaRef.current;
    if (!element || !olderCursor || loadingOlder) return;
    if (element.clientHeight > 0 && element.scrollHeight <= element.clientHeight + 4) loadOlderRef.current();
  }, [renderItems, olderCursor, loadingOlder]);

  const handleThreadScroll = () => {
    const element = messageAreaRef.current;
    if (!element) return;
    const top = element.scrollTop;
    const anchor = olderAnchorRef.current;
    if (anchor && anchor.leadId === currentLeadId) anchor.fromBottom = element.scrollHeight - top;
    if (element.scrollHeight - top - element.clientHeight <= 80) {
      pinnedRef.current = true;
      autoTopRef.current = top;
      if (newMessageFor) setNewMessageFor(null);
      return;
    }
    if (top < autoTopRef.current - 2 && Date.now() - userScrollAtRef.current < 1500) pinnedRef.current = false;
    if (!pinnedRef.current && top <= LOAD_OLDER_THRESHOLD_PX) loadOlder();
  };

  const markUserScroll = () => {
    userScrollAtRef.current = Date.now();
  };

  const showNewMessage = Boolean(currentLeadId) && newMessageFor === currentLeadId;

  const firstStamp = renderItems.length ? renderItems[0].stamp : null;
  const conversationStart =
    conversationMeta?.combine?.combined && firstStamp && new Date(firstStamp).getTime() < new Date(lead?.createdAt || 0).getTime()
      ? firstStamp
      : lead?.createdAt;

  const renderCount = renderItems.length;
  React.useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      const element = findHighlightedNote();
      if (!element) return;
      if (highlightWaitingRef.current) showHighlightedNote(element);
      else if (highlightShownAtRef.current && Date.now() - highlightShownAtRef.current <= 8000) element.scrollIntoView({ block: "center" });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [renderCount, findHighlightedNote, showHighlightedNote]);

  const backButton = onBack && (
    <button
      type="button"
      onClick={onBack}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:bg-slate-100 hover:text-slate-700 dark:border-emerald-400/15 dark:bg-[#0f1f19] dark:text-slate-300 dark:hover:bg-emerald-400/10"
      title="Back to leads"
      aria-label="Back to leads"
    >
      <ArrowLeft className="h-4 w-4" />
    </button>
  );

  const detailsButton = onShowDetails && (
    <button
      type="button"
      onClick={onShowDetails}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:bg-slate-100 hover:text-slate-700 dark:border-emerald-400/15 dark:bg-[#0f1f19] dark:text-slate-300 dark:hover:bg-emerald-400/10"
      title="Show lead details"
      aria-label="Show lead details"
    >
      <PanelRightOpen className="h-4 w-4" />
    </button>
  );

  const copyLinkButton = lead?._id ? (
    <CopyConversationLinkButton
      leadId={lead._id}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:bg-slate-100 hover:text-slate-700 dark:border-emerald-400/15 dark:bg-[#0f1f19] dark:text-slate-300 dark:hover:bg-emerald-400/10"
    />
  ) : null;

  return (
    <section className="suprah-conversation-shell suprah-center-conversation-content relative flex flex-1 min-h-0 flex-col overflow-hidden bg-slate-50 dark:bg-[#0a1410]">
      {hideConversationChrome && (backButton || detailsButton || copyLinkButton) && (
        <div className="pointer-events-none absolute inset-x-3 top-3 z-40 flex items-start justify-between gap-2">
          <div className="pointer-events-auto shrink-0">{backButton}</div>
          <div className="pointer-events-auto flex shrink-0 items-center gap-2">
            {copyLinkButton}
            {detailsButton}
          </div>
        </div>
      )}
      {!hideConversationChrome && (
        <header className="flex items-center gap-2 border-b border-slate-200 bg-white px-3 py-2.5 dark:border-emerald-400/15 dark:bg-[#0f1f19] sm:gap-3 sm:px-4 sm:py-3">
          {backButton}
          <Avatar first={lead?.firstName} last={lead?.lastName} size="sm" />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                {getLeadName(lead)}
              </h2>
              <CustomerSourceIcon source={lead?.source} sourceProvider={lead?.sourceProvider} />
              {lead?.status && (
                <span className="shrink-0 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-600 max-[359px]:hidden dark:text-emerald-400">
                  {lead.status}
                </span>
              )}
              {(conversationMeta?.unverified || lead?.intakeIdentity === "unverified") && (
                <span
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300"
                  title="This came from the website chat. The visitor typed their own phone and email, so it stays separate until someone merges it or the customer texts from that phone."
                >
                  <ShieldAlert className="h-3 w-3" />
                  <span className="max-sm:sr-only">Website chat</span>
                </span>
              )}
              {leadHasNoContact(lead) && (
                <span
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-700 max-sm:hidden dark:text-rose-300"
                  title={NO_CONTACT_HINT}
                  data-testid="conversation-no-contact"
                >
                  <PhoneOff className="h-3 w-3" />
                  {NO_CONTACT_LABEL}
                </span>
              )}
            </div>
            <p className="mt-0.5 flex min-w-0 items-center gap-1.5 truncate text-xs text-slate-400 dark:text-slate-500">
              {leadHasNoContact(lead) && (
                <>
                  <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-rose-600 sm:hidden dark:text-rose-300" data-testid="conversation-no-contact-phone">
                    <PhoneOff className="h-3 w-3" />
                    {NO_CONTACT_LABEL}
                  </span>
                  <span className="shrink-0 sm:hidden">·</span>
                </>
              )}
              {lead?.phone && (
                <>
                  <Phone className="h-3 w-3 shrink-0" />
                  <span className="shrink-0">{lead.phone}</span>
                  <span className="shrink-0">·</span>
                </>
              )}
              <CustomerAreaChip area={lead?.customerArea} className="min-w-0 truncate leading-3 max-[479px]:hidden" />
              <span className="min-w-0 flex-1 truncate">
                {lead?.source || "Lead Inbox"}
                {lead?.subject ? ` · ${lead.subject}` : ""}
              </span>
            </p>
          </div>

          {(conversationMeta?.unverified || lead?.intakeIdentity === "unverified") && onLinkUnverified && (
            <button
              type="button"
              onClick={onLinkUnverified}
              title="Link to a lead"
              aria-label="Link to a lead"
              className="flex h-9 w-9 shrink-0 items-center justify-center gap-1 rounded-lg border border-amber-300 text-[11px] font-semibold text-amber-700 transition hover:bg-amber-50 sm:h-auto sm:w-auto sm:rounded-full sm:px-2.5 sm:py-1 dark:border-amber-400/30 dark:text-amber-300 dark:hover:bg-amber-400/10"
            >
              <Merge className="h-4 w-4 sm:h-3 sm:w-3" />
              <span className="hidden sm:inline">Link to a lead</span>
            </button>
          )}

          {copyLinkButton}

          {detailsButton}

          {!onBack && (
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-emerald-400/10 dark:hover:text-slate-300"
              aria-label="Close conversation"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </header>
      )}

      {/* Sticky lead-details strip — always visible, never scrolls away */}
      {actionBar}

      <LeadInquiryDetails lead={lead} />

      <NeedsReplyBanner since={lead?.needsReplySince} onNoReplyNeeded={onNoReplyNeeded} busy={noReplyBusy} />

      {siblingCount > 0 && (
        <button
          type="button"
          onClick={onReplyToSiblings}
          className="flex items-center gap-2 border-b border-emerald-100 bg-emerald-50 px-4 py-2 text-[13px] text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/15"
        >
          <Users className="h-4 w-4 shrink-0" />
          <span>
            {siblingCount} other {siblingCount === 1 ? "inquiry" : "inquiries"} for this vehicle
          </span>
          <strong className="ml-auto font-semibold underline-offset-2 hover:underline">
            Reply together
          </strong>
        </button>
      )}

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={messageAreaRef}
          onScroll={handleThreadScroll}
          onWheel={markUserScroll}
          onTouchMove={markUserScroll}
          onPointerDown={markUserScroll}
          onKeyDown={markUserScroll}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 py-5 sm:px-6"
        >
          <div ref={messageContentRef} className="mx-auto w-full max-w-4xl">
            {lead?._id && <CombineNotice leadId={String(lead._id)} combine={conversationMeta?.combine} onUndone={onCombineUndone} />}
            {lead?._id && <EarlierConversations leadId={String(lead._id)} earlier={conversationMeta?.earlier} />}

            {loadState === "error" && (
              <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12px] text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1">We couldn&apos;t load the full conversation. Showing what we have.</span>
                {onRetryLoad && (
                  <button type="button" onClick={onRetryLoad} className="flex items-center gap-1 font-semibold underline-offset-2 hover:underline">
                    <RefreshCw className="h-3 w-3" />
                    Try again
                  </button>
                )}
              </div>
            )}

            {conversationMeta?.unavailableSources?.length ? (
              <div className="mb-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[12px] text-slate-600 dark:border-emerald-400/15 dark:bg-[#0f1f19] dark:text-slate-300">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                <span>
                  {conversationMeta.unavailableSources.includes("email")
                    ? "Email messages couldn't be loaded right now. Everything else is shown."
                    : conversationMeta.unavailableSources.includes("email_not_in_mailbox") && conversationMeta.unavailableSources.length === 1
                      ? "This lead's earlier emails are not in the connected email account, so they can't be shown here. New emails will show as usual."
                      : "Some messages couldn't be loaded right now. Everything else is shown."}
                </span>
              </div>
            ) : null}

            {/* Conversation start marker */}
            {olderCursor ? (
              <div className="mb-4 flex h-8 items-center justify-center" aria-live="polite" data-testid="conversation-load-older">
                {loadingOlder && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Loading earlier messages...
                  </span>
                )}
              </div>
            ) : (
              <div className="mb-6 flex flex-col items-center gap-2 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-500">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Beginning of lead conversation
                </h3>
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  {formatTimestamp(conversationStart) || "Conversation started"}
                </p>
              </div>
            )}

            {loadState === "loading" && renderItems.length === 0 ? (
              <div className="mx-auto w-full max-w-xl space-y-3" aria-busy="true" aria-label="Loading conversation">
                {[0, 1, 2].map((row) => (
                  <div key={row} className={cn("flex", row % 2 ? "justify-end" : "justify-start")}>
                    <div className="h-10 w-2/3 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-emerald-400/10" />
                  </div>
                ))}
              </div>
            ) : renderItems.length === 0 ? (
              <div className="mx-auto flex max-w-md items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-emerald-400/15 dark:bg-[#0f1f19]">
                <Mail className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
                <div>
                  <strong className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    No synced messages yet
                  </strong>
                  <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">
                    The lead inquiry is ready for your first response.
                  </p>
                </div>
              </div>
            ) : (
              <div className="w-full space-y-4">
                {renderItems.map((item) => {
                  if (item.kind === "note") {
                    const { note, noteIndex, stamp, showDayChip } = item;
                    const noteKey = note?._id || `note-${noteIndex}`;
                    const highlighted = Boolean(highlightNoteId) && String(note?._id || "") === highlightNoteId;

                    return (
                      <React.Fragment key={noteKey}>
                        {showDayChip && <DayChip label={dayChipLabel(stamp)} />}
                        <div
                          data-note-id={note?._id ? String(note._id) : undefined}
                          data-highlighted={highlighted ? "true" : undefined}
                          className={cn(
                            "mx-auto flex w-full max-w-2xl items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 lead-text-13 text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200",
                            highlighted && "ring-2 ring-amber-500 ring-offset-2 ring-offset-(--bg-base)",
                          )}
                        >
                          <ClipboardList className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 lead-text-11 font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-300">
                              <span>{note?.noteKind === "appointment" ? "Appointment" : note?.milestone ? "Milestone" : "Internal note"}</span>
                              {note?.authorType === "ai" && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold normal-case tracking-normal text-amber-700 dark:text-amber-200">
                                  <Bot className="h-2.5 w-2.5" />
                                  AI
                                </span>
                              )}
                              <span className="font-normal normal-case text-amber-500 dark:text-amber-400">
                                · {note?.authorName || "Team member"} · {formatTimestamp(stamp)}
                              </span>
                            </div>
                            <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere] lead-text-13 leading-relaxed text-amber-900 dark:text-amber-100">
                              {linkifyText(String(note?.text ?? ""), `${noteKey}-note`)}
                            </p>
                            <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-amber-500/80 dark:text-amber-400/70">
                              Only visible to your team
                            </p>
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  }

                  const { message, index, stamp, showDayChip } = item;
                  const outbound = isOutboundMessage(message, sourceEmail);
                  const key =
                    message?.timelineId ||
                    message?._id ||
                    message?.id ||
                    message?.messageId ||
                    `${lead?._id}-${index}`;

                  if (message?.timelineKind === "call" && message?.call) {
                    return (
                      <React.Fragment key={key}>
                        {showDayChip && <DayChip label={dayChipLabel(stamp)} />}
                        <CallCard
                          call={message.call}
                          outbound={outbound}
                          customerName={getLeadName(lead)}
                          timeLabel={formatTimestamp(stamp)}
                          onChanged={onRetryLoad}
                        />
                      </React.Fragment>
                    );
                  }

                  if (message?.timelineKind === "inquiry" && !message?.isLeadFallback) {
                    const vehicle = [message?.inquiry?.vehicle?.year, message?.inquiry?.vehicle?.make, message?.inquiry?.vehicle?.model]
                      .filter(Boolean)
                      .join(" ");
                    const source = [message?.inquiry?.source, message?.inquiry?.sourceProvider].filter(Boolean).join(" · ");
                    return (
                      <React.Fragment key={key}>
                        {showDayChip && <DayChip label={dayChipLabel(stamp)} />}
                        <div className="mx-auto w-full max-w-2xl rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 lead-text-13 text-sky-900 dark:border-sky-400/20 dark:bg-sky-400/10 dark:text-sky-100">
                          <div className="flex flex-wrap items-center gap-1.5 lead-text-11 font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-300">
                            <ClipboardList className="h-3.5 w-3.5" />
                            <span>New inquiry</span>
                            <span className="font-normal normal-case text-sky-600/80 dark:text-sky-300/80">
                              {[source, formatTimestamp(stamp)].filter(Boolean).join(" · ")}
                            </span>
                          </div>
                          {vehicle && <p className="mt-1 lead-text-12 font-medium">Vehicle: {vehicle}</p>}
                          {getMessageText(message) && (
                            <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere] leading-relaxed">{linkifyText(String(getMessageText(message)), `${key}-inquiry`)}</p>
                          )}
                        </div>
                      </React.Fragment>
                    );
                  }

                  if (!outbound && isLeadInquiryMessage(message, index)) {
                    /*
                     * The thread shows ONLY conversation content. The customer's
                     * message renders as a normal inbound bubble; the field grid
                     * lives in the sticky LeadInquiryDetails strip above.
                     */
                    const inquiryText = extractCustomerComments(lead, message);
                    return (
                      <React.Fragment key={key}>
                        {showDayChip && <DayChip label={dayChipLabel(stamp)} />}
                        {inquiryText ? (
                          <div className="flex w-full items-end justify-start gap-2.5">
                            <Avatar
                              first={lead?.firstName}
                              last={lead?.lastName}
                              size="sm"
                            />
                            <div className="flex min-w-0 max-w-[78%] flex-col items-start sm:max-w-[62%]">
                              <div className="min-w-0 max-w-full whitespace-pre-wrap [overflow-wrap:anywhere] rounded-2xl rounded-bl-md border border-slate-200 bg-white px-3.5 py-2.5 lead-text-14 leading-relaxed text-slate-800 shadow-[0_1px_2px_rgba(16,24,40,0.05)] dark:border-emerald-400/15 dark:bg-[#0f1f19] dark:text-slate-100">
                                {linkifyText(inquiryText, `${key}-comments`)}
                              </div>
                              <span className="mt-1 lead-text-11 text-slate-400 dark:text-slate-500">
                                {getLeadName(lead)} · {formatTimestamp(stamp)}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <p className="py-1 text-center text-xs text-slate-400 dark:text-slate-500">
                            {getLeadName(lead)} submitted an inquiry — details pinned above
                          </p>
                        )}
                      </React.Fragment>
                    );
                  }

                  const text = cleanAggregatorText(getMessageText(message));
                  const channelLabel = CHANNEL_LABELS[channelOf(message, lead)] || "";
                  const deliveryLabel =
                    message?.statusLabel && (outbound || channelOf(message, lead) === "email") && message?.status !== "failed"
                      ? message.statusLabel
                      : "";
                  const attachments: string[] = Array.isArray(message?.attachments) ? message.attachments : [];
                  const textMedia: MessageMediaItem[] = Array.isArray(message?.media) ? message.media : [];
                  const gmailAttachmentId =
                    message?.channel === "email" && message?.fromTimeline && message?._id && !String(message._id).startsWith("email:")
                      ? String(message._id)
                      : "";
                  const isAiAgentMessage = message?.sentBy?.userId === "ai-agent";
                  const isAutomationMessage = outbound && message?.sentBy?.userId === "system" && String(message?.sentBy?.name || "").startsWith("Automation - ");
                  const assistantSent = outbound && !isAiAgentMessage && isAssistantSender(message?.sentBy);
                  const aiMessageChannel =
                    message?.channel === "webchat" ||
                    String(lead?.channel || "").toLowerCase() === "webchat"
                      ? "webchat"
                      : "sms";
                  const senderLabel = outbound
                    ? message?.sentBy?.name ||
                      message?.senderName ||
                      message?.sender ||
                      organization?.name ||
                      "Your Dealership"
                    : getLeadName(lead);

                  return (
                    <React.Fragment key={key}>
                      {showDayChip && <DayChip label={dayChipLabel(stamp)} />}
                      <div
                        className={cn(
                          "flex w-full items-end gap-2.5",
                          outbound ? "justify-end" : "justify-start",
                        )}
                      >
                        {!outbound && (
                          <Avatar
                            first={lead?.firstName}
                            last={lead?.lastName}
                            size="sm"
                          />
                        )}

                        <div
                          className={cn(
                            "flex min-w-0 max-w-[78%] flex-col sm:max-w-[62%]",
                            outbound ? "items-end" : "items-start",
                          )}
                        >
                          <div
                            className={cn(
                              "min-w-0 max-w-full whitespace-pre-wrap [overflow-wrap:anywhere] rounded-2xl px-3.5 py-2.5 lead-text-14 leading-relaxed shadow-[0_1px_2px_rgba(16,24,40,0.05)]",
                              outbound
                                ? "rounded-br-md bg-gradient-to-br from-emerald-600 to-emerald-500 text-white shadow-emerald-500/20 dark:from-emerald-500 dark:to-cyan-600"
                                : "rounded-bl-md border border-slate-200 bg-white text-slate-800 dark:border-emerald-400/15 dark:bg-[#0f1f19] dark:text-slate-100",
                            )}
                          >
                            {message?.channel === "email" && message?.subject && (
                              <span className={cn("mb-1 block lead-text-12 font-semibold", outbound ? "text-white/90" : "text-slate-600 dark:text-slate-300")}>
                                {message.subject}
                              </span>
                            )}
                            {text ? linkifyText(text, `${key}-text`) : (attachments.length || textMedia.length ? "" : "Message content unavailable")}
                            {attachments.length > 0 && (
                              <span className={cn("mt-1.5 flex flex-wrap gap-1.5", text ? "" : "mt-0")}>
                                {attachments.map((name, attachmentIndex) => (
                                  gmailAttachmentId && lead?._id ? (
                                    <EmailAttachmentButton
                                      key={`${name}-${attachmentIndex}`}
                                      leadId={String(lead._id)}
                                      gmailId={gmailAttachmentId}
                                      index={attachmentIndex}
                                      name={name}
                                      outbound={outbound}
                                    />
                                  ) : (
                                    <span
                                      key={`${name}-${attachmentIndex}`}
                                      className={cn(
                                        "inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px]",
                                        outbound ? "bg-white/15 text-white" : "bg-slate-100 text-slate-600 dark:bg-emerald-400/10 dark:text-slate-300",
                                      )}
                                    >
                                      <Paperclip className="h-3 w-3 shrink-0" />
                                      <span className="truncate">{name}</span>
                                    </span>
                                  )
                                ))}
                              </span>
                            )}
                            {textMedia.length > 0 && (
                              <TextMessageMedia messageId={String(message?._id || "")} media={textMedia} outbound={outbound} />
                            )}
                          </div>
                          {(channelOf(message, lead) === "webchat") && (message?._id || message?.id) && (
                            <MessageSafetyActions
                              surface="webchat"
                              conversationId={String(lead?._id || "")}
                              messageId={String(message._id || message.id)}
                              senderId={message?.sentBy?.userId && message.sentBy.userId !== "ai-agent" ? String(message.sentBy.userId) : null}
                              senderName={senderLabel}
                              isOwn={outbound && !isAiAgentMessage}
                              isAi={isAiAgentMessage || assistantSent}
                              canBlock={Boolean(message?.sentBy?.userId && message.sentBy.userId !== "ai-agent" && !outbound)}
                            />
                          )}

                          <span className="mt-1 flex items-center gap-1 lead-text-11 text-slate-400 dark:text-slate-500">
                            {isAiAgentMessage && lead?._id && (message?._id || message?.id) && (
                              <>
                                <CoachAiPopover
                                  leadId={String(message?.sourceLeadId || lead._id)}
                                  messageId={String(message._id || message.id)}
                                  channel={aiMessageChannel}
                                />
                                <span>·</span>
                              </>
                            )}
                            <span>
                              {senderLabel}
                              {assistantSent && <AssistantSenderTag className="mx-1 align-middle" />}
                              {assistantSent ? "· " : " · "}
                              {formatTimestamp(stamp)}
                            </span>
                            {channelLabel && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-500/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                {channelLabel === "Email" ? <Mail className="h-2.5 w-2.5" /> : channelLabel === "Web Chat" ? <MessageCircle className="h-2.5 w-2.5" /> : <MessageSquare className="h-2.5 w-2.5" />}
                                {channelLabel}
                              </span>
                            )}
                            {deliveryLabel && (
                              <span
                                className={cn(
                                  "lead-text-10 font-medium",
                                  message?.status === "unconfirmed" ? "text-amber-600 dark:text-amber-400" : "text-slate-400 dark:text-slate-500",
                                )}
                              >
                                · {deliveryLabel}
                              </span>
                            )}
                            {isAiAgentMessage && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-fuchsia-500/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-fuchsia-600 dark:text-fuchsia-300">
                                <Bot className="h-2.5 w-2.5" />
                                AI
                              </span>
                            )}
                          </span>

                          {message?.inquiryScope === "shared" && (
                            <span
                              className="mt-1 inline-flex max-w-full items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300"
                              title="This message is from the customer's shared text thread and relates to a different vehicle inquiry."
                            >
                              <Link2 className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">
                                {message?.relatedVehicleLabel
                                  ? `Other inquiry: ${message.relatedVehicleLabel}`
                                  : "Shared thread"}
                              </span>
                            </span>
                          )}

                          {message?.status === "failed" && (
                            <div className="mt-1 max-w-full">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedFailureKey((current) => (current === key ? null : key))
                                }
                                className="flex items-center gap-1 lead-text-11 font-medium text-red-500 hover:text-red-600 dark:text-red-400"
                              >
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                {message?.smsFailureMessage || "This message could not be delivered"}
                              </button>
                              {expandedFailureKey === key && message?.errorDetail && (
                                <p className="mt-0.5 max-w-full break-words text-[10px] text-slate-400 dark:text-slate-500">
                                  {String(message.errorDetail).slice(0, 300)}
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        {outbound && (
                          <div className="flex h-7 w-7 shrink-0 select-none items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-cyan-500 text-[10px] font-bold text-white shadow-sm">
                            {isAutomationMessage ? (
                              <Zap className="h-3.5 w-3.5" aria-label="Automation" />
                            ) : (
                              (message?.sentBy?.name ||
                                message?.senderName ||
                                "AA")
                                .split(" ")
                                .map((part: string) => part[0])
                                .join("")
                                .slice(0, 2)
                                .toUpperCase()
                            )}
                          </div>
                        )}
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        {showNewMessage && (
          <button
            type="button"
            onClick={scrollToLatest}
            className="absolute bottom-3 left-1/2 z-20 inline-flex h-9 -translate-x-1/2 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-[13px] font-semibold text-white shadow-lg shadow-black/20 transition hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            data-testid="new-message-pill"
          >
            New message
            <ArrowDown className="h-4 w-4" />
          </button>
        )}
      </div>
    </section>
  );
}
