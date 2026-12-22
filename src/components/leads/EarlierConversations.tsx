"use client";

import * as React from "react";
import { ChevronDown, History, Layers, Loader2, Lock, Mail, MessageCircle, MessageSquare, Phone, ClipboardList } from "lucide-react";
import { cn } from "@/lib/utils";
import { linkifyText } from "@/lib/chatFormat";
import {
  fetchEarlierConversation,
  type ConversationItem,
  type EarlierConversations as EarlierInfo,
  type LeadCombineInfo,
} from "@/lib/api/leadConversation";
import { errorMessage, undoLeadCombine } from "@/lib/api/leadIntake";
import { MDT_TZ } from "@/lib/timezone";
import { useAssistantSenders } from "@/hooks/useAssistantSenders";
import { AssistantSenderTag } from "@/components/leads/AssistantSenderTag";

const dateFormat = new Intl.DateTimeFormat("en-US", { timeZone: MDT_TZ, month: "short", day: "numeric", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat("en-US", { timeZone: MDT_TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });

const formatDate = (value?: string) => {
  const date = new Date(value || "");
  return Number.isNaN(date.getTime()) ? "" : dateFormat.format(date);
};

const formatTime = (value?: string) => {
  const date = new Date(value || "");
  return Number.isNaN(date.getTime()) ? "" : timeFormat.format(date);
};

const CHANNEL_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  sms: MessageSquare,
  email: Mail,
  webchat: MessageCircle,
  call: Phone,
  inquiry: ClipboardList,
};

const CHANNEL_NAME: Record<string, string> = {
  sms: "Text",
  email: "Email",
  webchat: "Web Chat",
  call: "Call",
  inquiry: "Inquiry",
};

function EarlierItems({ items }: { items: ConversationItem[] }) {
  const isAssistantSender = useAssistantSenders();
  const visible = items.filter((item) => item.kind !== "note");
  if (!visible.length) {
    return <p className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">No messages in this conversation.</p>;
  }
  return (
    <ul className="space-y-1.5 px-3 py-2">
      {visible.map((item) => {
        const Icon = CHANNEL_ICON[item.channel] || MessageSquare;
        const outbound = item.direction === "outbound";
        const assistantSent = outbound && item.author.kind === "staff" && isAssistantSender(item.author);
        const text = item.kind === "call" ? `${item.body} · ${item.call?.label || ""}` : item.body || item.subject || "";
        return (
          <li key={item.id} className="flex items-start gap-2 text-[12px] leading-snug">
            <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                {CHANNEL_NAME[item.channel] || "Message"} · {outbound ? item.author.name : item.author.kind === "customer" ? "Customer" : item.author.name}
                {assistantSent && <AssistantSenderTag className="mx-1 align-middle" />}
                {assistantSent ? "· " : " · "}
                {formatTime(item.occurredAt)}
              </p>
              <p className={cn("whitespace-pre-wrap [overflow-wrap:anywhere]", outbound ? "text-slate-600 dark:text-slate-300" : "text-slate-800 dark:text-slate-100")}>
                {item.kind !== "call" && item.body ? linkifyText(text, `${item.id}-earlier`) : text || "No message text"}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function CombineNotice({
  leadId,
  combine,
  onUndone,
}: {
  leadId: string;
  combine: LeadCombineInfo | null | undefined;
  onUndone?: () => void;
}) {
  const [confirming, setConfirming] = React.useState(false);
  const [working, setWorking] = React.useState(false);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    setConfirming(false);
    setError("");
  }, [leadId]);

  if (!combine?.combined && !combine?.combinedInto) return null;

  const when = formatDate(combine.combined?.at || combine.combinedInto?.at);
  const text = combine.combined
    ? `${combine.combined.count} duplicate ${combine.combined.count === 1 ? "lead was" : "leads were"} combined into this lead${when ? ` on ${when}` : ""}. ${combine.combined.count === 1 ? "Its" : "Their"} messages and notes are shown in this conversation.`
    : combine.combinedInto?.via === "link"
      ? `This chat was added to ${combine.combinedInto.name || "the customer's lead"}${when ? ` on ${when}` : ""}. Its messages and new messages are there.`
      : `This lead was combined into ${combine.combinedInto?.name || "the customer's newest lead"}${when ? ` on ${when}` : ""}. New messages from the same phone or email go there.`;

  const undo = async () => {
    setWorking(true);
    setError("");
    try {
      await undoLeadCombine(leadId);
      setConfirming(false);
      onUndone?.();
    } catch (err) {
      setError(errorMessage(err, "Couldn't undo. Please try again."));
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="mb-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-[11.5px] text-sky-900 dark:border-sky-400/20 dark:bg-sky-400/10 dark:text-sky-100" data-testid="combine-notice">
      <div className="flex flex-wrap items-center gap-2">
        <Layers className="h-3.5 w-3.5 shrink-0" />
        <p className="min-w-0 flex-1 leading-snug">{text}</p>
        {combine.canUndo && !confirming && (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="rounded-md px-1.5 py-0.5 font-semibold underline-offset-2 hover:underline"
          >
            Undo combine
          </button>
        )}
      </div>
      {confirming && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1">Undo? The combined leads open again with their earlier status.</span>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={working}
            className="rounded-md border border-sky-300 px-2.5 py-1 font-semibold dark:border-sky-400/30"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void undo()}
            disabled={working}
            className="flex items-center gap-1.5 rounded-md bg-sky-600 px-2.5 py-1 font-semibold text-white hover:bg-sky-500 disabled:opacity-60"
          >
            {working && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Yes, undo
          </button>
        </div>
      )}
      {error && <p className="mt-1.5 text-red-600 dark:text-red-300">{error}</p>}
    </div>
  );
}

export function EarlierConversations({ leadId, earlier }: { leadId: string; earlier: EarlierInfo | null | undefined }) {
  const [open, setOpen] = React.useState(false);
  const [expandedId, setExpandedId] = React.useState<string | null>(null);
  const [loaded, setLoaded] = React.useState<Record<string, ConversationItem[]>>({});
  const [loadingId, setLoadingId] = React.useState<string | null>(null);
  const [errorId, setErrorId] = React.useState<string | null>(null);

  React.useEffect(() => {
    setOpen(false);
    setExpandedId(null);
    setLoaded({});
    setErrorId(null);
  }, [leadId]);

  const entries = React.useMemo(() => {
    if (!earlier?.available) return [];
    const list = earlier.leads.filter((entry) => !entry.combined).map((entry) => ({
      id: entry._id,
      title: `${entry.closed ? "Closed lead" : "Open lead"} · ${entry.status}`,
      detail: [entry.source, formatDate(entry.createdAt)].filter(Boolean).join(" · "),
    }));
    if (earlier.unlinkedCount > 0) {
      list.push({
        id: "unlinked",
        title: "Messages not linked to any lead",
        detail: `${earlier.unlinkedCount} older ${earlier.unlinkedCount === 1 ? "message" : "messages"} for this phone number`,
      });
    }
    return list;
  }, [earlier]);

  if (!entries.length) return null;

  const toggleEntry = async (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);
    if (loaded[id]) return;
    setLoadingId(id);
    setErrorId(null);
    try {
      const data = await fetchEarlierConversation(leadId, id);
      setLoaded((previous) => ({ ...previous, [id]: data?.items || [] }));
    } catch {
      setErrorId(id);
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="mb-3 rounded-lg border border-slate-200 bg-white dark:border-emerald-400/15 dark:bg-[#0f1f19]">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left"
        aria-expanded={open}
      >
        <History className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        <span className="min-w-0 flex-1 text-[12px] font-semibold text-slate-700 dark:text-slate-200">
          Earlier conversations with this customer ({entries.length})
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-slate-400 transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="border-t border-slate-100 dark:border-emerald-400/10">
          <p className="flex items-center gap-1.5 px-3.5 pt-2 text-[11px] text-slate-400 dark:text-slate-500">
            <Lock className="h-3 w-3" />
            Read only. These messages belong to other leads and are shown for history.
          </p>
          <ul className="divide-y divide-slate-100 dark:divide-emerald-400/10">
            {entries.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => void toggleEntry(entry.id)}
                  className="flex w-full items-center gap-2 px-3.5 py-2 text-left hover:bg-slate-50 dark:hover:bg-emerald-400/5"
                  aria-expanded={expandedId === entry.id}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-medium text-slate-700 dark:text-slate-200">{entry.title}</p>
                    {entry.detail && <p className="truncate text-[11px] text-slate-400 dark:text-slate-500">{entry.detail}</p>}
                  </div>
                  {loadingId === entry.id ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-400" />
                  ) : (
                    <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-slate-400 transition", expandedId === entry.id && "rotate-180")} />
                  )}
                </button>
                {expandedId === entry.id && (
                  <div className="bg-slate-50/70 dark:bg-black/10">
                    {errorId === entry.id ? (
                      <p className="px-3 py-2 text-xs text-red-500">These messages couldn&apos;t be loaded. Try again in a moment.</p>
                    ) : loaded[entry.id] ? (
                      <EarlierItems items={loaded[entry.id]} />
                    ) : null}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
