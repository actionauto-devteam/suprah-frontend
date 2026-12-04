"use client";

import * as React from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Car, ClipboardList, Handshake, Info, Loader2, Mail, MessagesSquare, Truck } from "lucide-react";
import { AttachmentLightbox, type LightboxAttachment } from "@/components/chat/AttachmentLightbox";
import { AttachmentView } from "@/components/dispatch-chat/DispatchChatDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { roomRequest, splitMentions, subjectText, useRoomKey, useSending, type CustomerMessage, type Draft, type RoomDetails, type RoomFile, type RoomMe, type RoomMessage, type RoomPage, type RoomSubject } from "@/lib/one-room";
import { getInitials } from "@/lib/lead-utils";
import { fmtShortDateTimeMDT, fmtWeekdayDateMDT, isTodayMDT, isYesterdayMDT } from "@/lib/timezone";
import { userErrorMessage } from "@/lib/user-error";
import { cn } from "@/lib/utils";
import { Face } from "./Face";
import { MessageBox } from "./MessageBox";
import { Problem } from "./Problem";
import { RoomTab, RoomTabsList } from "./RoomTabs";
import { VisitDetails } from "./VisitDetails";

const SUBJECT_ICONS = { appointment: CalendarDays, vehicle: Car, transfer: Truck, deal: Handshake };
const UPDATES = { appointment: "Appointment", vehicle: "Vehicle prep", transfer: "Vehicle transfer", deal: "Deal Desk" };
const CHANNELS: Record<string, string> = { sms: "Text", email: "Email", webchat: "Website chat", inquiry: "Inquiry" };

export function Chat({ id, me, drafts, onBack }: { id: string; me: RoomMe; drafts: Map<string, Draft>; onBack: () => void }) {
  const details = useQuery({ queryKey: useRoomKey("thread", id), queryFn: () => roomRequest<RoomDetails>(`/threads/${encodeURIComponent(id)}`), refetchInterval: 60_000, retry: 1 });
  const [showDetails, setShowDetails] = React.useState(false);
  const room = details.data;
  const hasDetails = Boolean(room && !room.team);

  // On phones the bottom menu would cover the message box, so it hides like it does in the CRM's chats.
  React.useEffect(() => {
    const tellMenu = (active: boolean) => {
      window.dispatchEvent(new CustomEvent("crm-leads:convo-state", { detail: { active } }));
    };
    tellMenu(true);
    return () => tellMenu(false);
  }, []);

  return (
    <div className="@container flex h-full min-h-0 flex-col">
      <div className="flex min-h-14 items-center gap-2 border-b border-border bg-card px-3 py-2">
        <Button variant="ghost" size="icon-lg" className="shrink-0 md:hidden" onClick={onBack} aria-label="Back to the chats">
          <ArrowLeft aria-hidden />
        </Button>
        {room && <Face name={room.name} team={room.team} />}
        <h2 className="min-w-0 flex-1 text-base font-semibold [overflow-wrap:anywhere]">{room?.name || "Chat"}</h2>
        {hasDetails && (
          <Button variant="outline" className="h-11 shrink-0 md:h-9 @2xl:hidden" onClick={() => setShowDetails(!showDetails)}>
            {showDetails ? <MessagesSquare aria-hidden /> : <Info aria-hidden />} {showDetails ? "Chat" : "Visit Details"}
          </Button>
        )}
      </div>
      {!room ? (
        details.isError ? (
          <Problem message={userErrorMessage(details.error, "open this chat")} onRetry={() => void details.refetch()} />
        ) : (
          <Loading />
        )
      ) : (
        <div className="flex min-h-0 flex-1">
          <div className={cn("flex min-w-0 flex-1 flex-col", showDetails && "@max-2xl:hidden")}>
            {room.canReadCustomerMessages ? (
              <Tabs defaultValue="team" className="min-h-0 flex-1 gap-0">
                <div className="px-3 pt-2">
                  <RoomTabsList label="Messages to show">
                    <RoomTab value="team" icon={MessagesSquare}>Team Chat</RoomTab>
                    <RoomTab value="customer" icon={Mail}>Customer Texts &amp; Emails</RoomTab>
                  </RoomTabsList>
                </div>
                <TabsContent value="team" className="flex min-h-0 flex-col">
                  <TeamMessages room={room} me={me} drafts={drafts} />
                </TabsContent>
                <TabsContent value="customer" className="flex min-h-0 flex-col">
                  <CustomerMessages room={room} />
                </TabsContent>
              </Tabs>
            ) : (
              <TeamMessages room={room} me={me} drafts={drafts} />
            )}
          </div>
          {hasDetails && (
            <aside aria-label="Visit details" className={cn("overflow-y-auto border-border bg-(--bg-elevated) p-4 [--border:var(--border-1)] [--card:var(--bg-subtle)] [scrollbar-width:thin] @max-2xl:flex-1 @2xl:w-80 @2xl:shrink-0 @2xl:border-l", !showDetails && "@max-2xl:hidden")}>
              <VisitDetails room={room} me={me} />
            </aside>
          )}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── messages ───────────────────────── */

function useMessages<T>(id: string, path: string) {
  return useInfiniteQuery({
    queryKey: useRoomKey(path, id),
    queryFn: ({ pageParam }) => roomRequest<RoomPage<T>>(`/threads/${id}/${path}?${new URLSearchParams({ before: pageParam })}`),
    initialPageParam: "",
    getNextPageParam: (page) => page.before,
    refetchInterval: 30_000,
    retry: 1,
  });
}

const dayOf = (at: string) => (isTodayMDT(at) ? "Today" : isYesterdayMDT(at) ? "Yesterday" : fmtWeekdayDateMDT(at));

/** Newest at the bottom. The list stays where you are when older or newer messages load. */
function Messages<T extends { id: string; at: string }>({ query, empty, scroll, unsent = [], children }: { query: ReturnType<typeof useMessages<T>>; empty: string; scroll?: React.Ref<HTMLDivElement>; unsent?: T[]; children: (message: T) => React.ReactNode }) {
  if (query.isPending) return <Loading />;
  if (!query.data) return <Problem message={userErrorMessage(query.error, "load the messages")} onRetry={() => void query.refetch()} />;
  const messages = [...[...query.data.pages].reverse().flatMap((page) => page.messages), ...unsent];
  const days = messages.map((message) => dayOf(message.at));
  return (
    <div ref={scroll} tabIndex={0} role="group" aria-label="Messages" className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto px-3 [scrollbar-width:thin]">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 py-4">
        {query.hasNextPage && (
          <Button variant="ghost" className="h-11 self-center md:h-9" onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>
            {query.isFetchingNextPage && <Loader2 className="animate-spin" aria-hidden />} Show earlier messages
          </Button>
        )}
        {messages.map((message, index) => (
          <React.Fragment key={message.id}>
            {days[index] !== days[index - 1] && <p className="self-center rounded-full border border-border bg-card px-3 py-1 text-[11px] font-medium text-muted-foreground">{days[index]}</p>}
            {children(message)}
          </React.Fragment>
        ))}
        {!messages.length && <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>}
      </div>
    </div>
  );
}

/** Colored like the CRM's lead conversations. */
function Bubble({ mine, name, info, foot, children }: { mine: boolean; name: string; info: React.ReactNode; foot?: React.ReactNode; children: React.ReactNode }) {
  const [first, ...rest] = name.trim().split(" ");
  return (
    <div className={cn("flex items-end gap-2.5", mine && "justify-end")}>
      {!mine && <Face name={name} />}
      <div className={cn("flex min-w-0 max-w-[78%] flex-col sm:max-w-[70%]", mine ? "items-end text-right" : "items-start")}>
        <div
          className={cn(
            "max-w-full whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-left text-sm leading-relaxed shadow-xs [overflow-wrap:anywhere]",
            mine ? "rounded-br-md bg-gradient-to-br from-emerald-600 to-emerald-500 text-white dark:from-emerald-500 dark:to-cyan-600" : "rounded-bl-md border border-border bg-card",
          )}
        >
          {children}
        </div>
        <p className="mt-1 text-[11px] text-muted-foreground [overflow-wrap:anywhere]">{info}</p>
        {foot}
      </div>
      {mine && name && (
        <span aria-hidden className="flex size-9 shrink-0 select-none items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-cyan-500 text-xs font-bold text-white">
          {getInitials(first, rest.at(-1))}
        </span>
      )}
    </div>
  );
}

function TeamMessages({ room, me, drafts }: { room: RoomDetails; me: RoomMe; drafts: Map<string, Draft> }) {
  const queryClient = useQueryClient();
  const scroll = React.useRef<HTMLDivElement>(null);
  const [viewing, setViewing] = React.useState<LightboxAttachment | null>(null);
  const { unsent, send, remove } = useSending(room.id);
  const query = useMessages<RoomMessage>(room.id, "messages");
  const newest = query.data?.pages[0].messages.at(-1)?.id;

  // Seen once it's on screen.
  React.useEffect(() => {
    if (!newest) return;
    const seen = () => {
      if (document.hidden) return;
      roomRequest(`/threads/${room.id}/read`, "post")
        .then(() => queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === "one-room" && queryKey.includes("threads") }))
        .catch(() => undefined); // Still shown as new; tried again with the next message.
    };
    seen();
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [newest, room.id, queryClient]);

  return (
    <>
      <Messages
        query={query}
        scroll={scroll}
        empty="No messages yet. Only your team sees what you write here."
        unsent={unsent.map(({ message }) => message)}
      >
        {(message) => {
          if (!message.author) return <Update message={message} />;
          const mine = message.author.id === me.id;
          const sending = unsent.find((entry) => entry.message.id === message.id);
          const error = sending?.error;
          return (
            <Bubble
              mine={mine}
              name={message.author.name}
              info={error ? "Not sent" : sending ? "Sending" : `${message.author.name} · ${fmtShortDateTimeMDT(message.at)}`}
              foot={
                error && (
                  <div role="alert" className="mt-1 text-xs text-destructive">
                    <p>{userErrorMessage(error, "send your message")}</p>
                    <Button variant="outline" className="mt-1 h-11 text-foreground md:h-8" onClick={() => send(sending.message)}>
                      Try Again
                    </Button>
                    <Button variant="ghost" className="mt-1 ml-1 h-11 text-foreground md:h-8" onClick={() => remove(message.id)}>
                      Delete
                    </Button>
                  </div>
                )
              }
            >
              <Content message={message} mine={mine} onView={setViewing} />
            </Bubble>
          );
        }}
      </Messages>
      <MessageBox
        room={room}
        me={me}
        drafts={drafts}
        onSend={(message) => {
          send(message);
          scroll.current?.scrollTo({ top: 0 });
        }}
      />
      {viewing && createPortal(<AttachmentLightbox attachment={viewing} onClose={() => setViewing(null)} />, document.body)}
    </>
  );
}

function Content({ message, mine, onView }: { message: RoomMessage; mine: boolean; onView: (file: LightboxAttachment) => void }) {
  return (
    <>
      {message.about && <About subject={message.about} mine={mine} />}
      {splitMentions(message.body, message.mentions).map((part, index) => (part.name ? <strong key={index} className={mine ? "underline underline-offset-2" : "text-emerald-700 dark:text-emerald-400"}>{part.text}</strong> : part.text))}
      {message.attachments.map((file, index) => (
        <Attachment key={index} file={file} mine={mine} onView={onView} />
      ))}
    </>
  );
}

/** Links are renewed each time the chat refreshes. A picture or video keeps its first one, so it doesn't load again or stop playing. */
function Attachment({ file, mine, onView }: { file: RoomFile; mine: boolean; onView: (file: LightboxAttachment) => void }) {
  const [first, setFirst] = React.useState(file.url);
  const url = (/^(image|video)\//.test(file.mimeType) && first) || file.url;
  return (
    <div onErrorCapture={() => setFirst(file.url)}>
      <AttachmentView attachment={{ ...file, url }} mine={mine} onOpenMedia={onView} />
    </div>
  );
}

/** An automatic update, such as "Prep needed". It looks like an appointment note in the CRM's leads. */
function Update({ message }: { message: RoomMessage }) {
  const subject = message.about;
  return (
    <div className="mx-auto flex w-full max-w-2xl items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-amber-900 [overflow-wrap:anywhere] dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-100">
      <ClipboardList className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-500" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-amber-700 dark:text-amber-400">
          <span className="font-semibold uppercase tracking-wide dark:text-amber-300">{subject ? UPDATES[subject.type] : "Update"}</span> · {fmtShortDateTimeMDT(message.at)}
        </p>
        <p className="mt-1 text-[13px] leading-relaxed">
          {message.body}
          {subject && ": "}
          {subject?.type === "deal" ? (
            <Link href={`/crm/deal-desk/${subject.id}`} className="underline underline-offset-2">
              {subjectText(subject)}
            </Link>
          ) : (
            subject && subjectText(subject)
          )}
        </p>
        <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-amber-700 dark:text-amber-400">Only visible to your team</p>
      </div>
    </div>
  );
}

/** What a message is about. */
function About({ subject, mine }: { subject: RoomSubject; mine: boolean }) {
  const Icon = SUBJECT_ICONS[subject.type];
  const className = cn("mb-1 flex items-start gap-1 text-xs font-medium", !mine && "text-muted-foreground");
  const content = (
    <>
      <Icon className="mt-px size-3.5 shrink-0" aria-hidden /> {subjectText(subject)}
    </>
  );
  return subject.type === "deal" ? (
    <Link href={`/crm/deal-desk/${subject.id}`} className={cn(className, "underline underline-offset-2")}>
      {content}
    </Link>
  ) : (
    <span className={className}>{content}</span>
  );
}

function CustomerMessages({ room }: { room: RoomDetails }) {
  const query = useMessages<CustomerMessage>(room.id, "customer-messages");
  return (
    <>
      {query.data?.pages.some((page) => page.incomplete) && <p role="status" className="px-3 pt-2 text-xs text-amber-700 dark:text-amber-400">Some messages couldn&apos;t load. Open the customer in the CRM to see them all.</p>}
      <Messages query={query} empty="No texts or emails with this customer yet.">
        {(message) => (
          <Bubble
            mine={!message.fromCustomer}
            name={message.author}
            info={[message.author, fmtShortDateTimeMDT(message.at), CHANNELS[message.channel], !message.fromCustomer && message.status].filter(Boolean).join(" · ")}
          >
            {message.subject && <span className="block font-semibold">{message.subject}</span>}
            {message.body}
          </Bubble>
        )}
      </Messages>
      <div className="border-t border-border bg-card p-3">
        <Button asChild className="h-11 w-full md:h-9">
          <Link href={`/crm/leads?leadId=${room.leadId}`}>Reply in the CRM</Link>
        </Button>
      </div>
    </>
  );
}

function Loading() {
  return (
    <div role="status" aria-label="Loading" className="flex-1 space-y-4 p-4">
      <Skeleton className="h-14 w-2/3 rounded-2xl" />
      <Skeleton className="ml-auto h-14 w-1/2 rounded-2xl" />
      <Skeleton className="h-14 w-3/5 rounded-2xl" />
    </div>
  );
}
