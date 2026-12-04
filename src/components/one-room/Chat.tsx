"use client";

import * as React from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Car, Handshake, Info, Loader2, Mail, MessagesSquare, Truck } from "lucide-react";
import { AttachmentLightbox, type LightboxAttachment } from "@/components/chat/AttachmentLightbox";
import { AttachmentView } from "@/components/dispatch-chat/DispatchChatDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { roomRequest, splitMentions, subjectText, useRoomKey, useSending, type CustomerMessage, type Draft, type RoomDetails, type RoomFile, type RoomMe, type RoomMessage, type RoomPage, type RoomSubject } from "@/lib/one-room";
import { fmtShortDateTimeMDT } from "@/lib/timezone";
import { userErrorMessage } from "@/lib/user-error";
import { cn } from "@/lib/utils";
import { MessageBox } from "./MessageBox";
import { Problem } from "./Problem";
import { RoomTab, RoomTabsList } from "./RoomTabs";
import { VisitDetails } from "./VisitDetails";

const SUBJECT_ICONS = { appointment: CalendarDays, vehicle: Car, transfer: Truck, deal: Handshake };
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
      <div className="flex min-h-14 items-center gap-2 border-b border-border px-3 py-2">
        <Button variant="ghost" size="icon-lg" className="shrink-0 md:hidden" onClick={onBack} aria-label="Back to the chats">
          <ArrowLeft aria-hidden />
        </Button>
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
            <aside aria-label="Visit details" className={cn("overflow-y-auto border-border p-4 [scrollbar-width:thin] @max-2xl:flex-1 @2xl:w-80 @2xl:shrink-0 @2xl:border-l", !showDetails && "@max-2xl:hidden")}>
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

/** Newest at the bottom. The list stays where you are when older or newer messages load. */
function Messages<T extends { id: string }>({ query, empty, scroll, unsent = [], children }: { query: ReturnType<typeof useMessages<T>>; empty: string; scroll?: React.Ref<HTMLDivElement>; unsent?: React.ReactNode[]; children: (message: T) => React.ReactNode }) {
  if (query.isPending) return <Loading />;
  if (!query.data) return <Problem message={userErrorMessage(query.error, "load the messages")} onRetry={() => void query.refetch()} />;
  const messages = [...query.data.pages].reverse().flatMap((page) => page.messages);
  return (
    <div ref={scroll} tabIndex={0} role="group" aria-label="Messages" className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto px-3 [scrollbar-width:thin]">
      <div className="flex flex-col gap-3 py-3">
        {query.hasNextPage && (
          <Button variant="ghost" className="h-11 self-center md:h-9" onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>
            {query.isFetchingNextPage && <Loader2 className="animate-spin" aria-hidden />} Show earlier messages
          </Button>
        )}
        {messages.map(children)}
        {unsent}
        {!messages.length && !unsent.length && <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>}
      </div>
    </div>
  );
}

function Bubble({ mine, head, children, foot }: { mine: boolean; head: React.ReactNode; children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className={cn("max-w-[88%] sm:max-w-[75%]", mine ? "self-end" : "self-start")}>
      <p className={cn("mb-1 text-xs text-muted-foreground [overflow-wrap:anywhere]", mine && "text-right")}>{head}</p>
      <div className={cn("whitespace-pre-wrap rounded-2xl border px-3.5 py-2 text-sm [overflow-wrap:anywhere]", mine ? "rounded-tr-sm border-emerald-600/30 bg-emerald-500/10" : "rounded-tl-sm border-border bg-card")}>{children}</div>
      {foot}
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
        unsent={unsent.map(({ message, error }) => (
          <Bubble
            key={message.id}
            mine
            head={error ? "Not sent" : "Sending"}
            foot={
              error && (
                <div role="alert" className="mt-1 text-right text-xs text-destructive">
                  <p>{userErrorMessage(error, "send your message")}</p>
                  <Button variant="outline" className="mt-1 h-11 text-foreground md:h-8" onClick={() => send(message)}>
                    Try Again
                  </Button>
                  <Button variant="ghost" className="mt-1 ml-1 h-11 text-foreground md:h-8" onClick={() => remove(message.id)}>
                    Delete
                  </Button>
                </div>
              )
            }
          >
            <Content message={message} onView={setViewing} />
          </Bubble>
        ))}
      >
        {(message) => {
          if (!message.author) return <Update key={message.id} message={message} />;
          const mine = message.author.id === me.id;
          return (
            <Bubble key={message.id} mine={mine} head={[!mine && message.author.name, fmtShortDateTimeMDT(message.at)].filter(Boolean).join(" · ")}>
              <Content message={message} onView={setViewing} />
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

function Content({ message, onView }: { message: RoomMessage; onView: (file: LightboxAttachment) => void }) {
  return (
    <>
      {message.about && <About subject={message.about} />}
      {splitMentions(message.body, message.mentions).map((part, index) => (part.name ? <strong key={index} className="text-emerald-700 dark:text-emerald-400">{part.text}</strong> : part.text))}
      {message.attachments.map((file, index) => (
        <Attachment key={index} file={file} onView={onView} />
      ))}
    </>
  );
}

/** Links are renewed each time the chat refreshes. A picture or video keeps its first one, so it doesn't load again or stop playing. */
function Attachment({ file, onView }: { file: RoomFile; onView: (file: LightboxAttachment) => void }) {
  const [first, setFirst] = React.useState(file.url);
  const url = (/^(image|video)\//.test(file.mimeType) && first) || file.url;
  return (
    <div onErrorCapture={() => setFirst(file.url)}>
      <AttachmentView attachment={{ ...file, url }} mine={false} onOpenMedia={onView} />
    </div>
  );
}

/** An automatic update, such as "Prep needed". */
function Update({ message }: { message: RoomMessage }) {
  return (
    <div className="mx-auto max-w-[95%] rounded-xl border border-dashed border-border px-3 py-1.5 text-center text-xs text-muted-foreground [overflow-wrap:anywhere]">
      <span className="font-semibold text-foreground">{message.body}</span>
      {message.about && <About subject={message.about} centered />}
      <span className="block">{fmtShortDateTimeMDT(message.at)}</span>
    </div>
  );
}

function About({ subject, centered }: { subject: RoomSubject; centered?: boolean }) {
  const Icon = SUBJECT_ICONS[subject.type];
  const className = cn("flex items-start gap-1 text-xs font-medium text-muted-foreground", centered ? "justify-center" : "mb-1");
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
            key={message.id}
            mine={!message.fromCustomer}
            head={[message.author, CHANNELS[message.channel], fmtShortDateTimeMDT(message.at)].filter(Boolean).join(" · ")}
            foot={!message.fromCustomer && message.status && <p className="mt-0.5 text-right text-xs text-muted-foreground">{message.status}</p>}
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
