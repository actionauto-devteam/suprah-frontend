"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { CalendarDays, Car, Handshake, Loader2, MessagesSquare } from "lucide-react";
import { toast } from "sonner";
import { useTheme } from "@/context/ThemeContext";
import { roomRequest, useOneRoomAccess, useRoomUpdates, type Draft } from "@/lib/one-room";
import { injectSS4Styles } from "@/lib/ss4-styles";
import { userErrorMessage } from "@/lib/user-error";
import { cn } from "@/lib/utils";
import { Chat } from "./Chat";
import { ChatList } from "./ChatList";
import { Problem } from "./Problem";

const STEPS = [
  { icon: CalendarDays, title: "A customer books an appointment", text: "Their chat opens here with the visit and the vehicle." },
  { icon: Car, title: "A lot tech preps the vehicle", text: "One press of Ready for Appointment tells everyone on the visit." },
  { icon: Handshake, title: "Deal Desk structures the deal", text: "Its progress shows here for people who can see the deal." },
  { icon: MessagesSquare, title: "Everyone follows it in one chat", text: "Only your team sees these messages. Customers never do." },
];

export function OneRoomView() {
  const params = useSearchParams();
  const access = useOneRoomAccess();
  const { theme } = useTheme();
  useRoomUpdates();
  // The same font and colors as the CRM's leads, with Suprah Space's text sizes.
  React.useEffect(injectSS4Styles, []);
  // Unsent messages stay while you look at other chats.
  const [drafts] = React.useState(() => new Map<string, Draft>());

  const threadId = params.get("thread");
  const leadId = params.get("lead");
  const customerId = params.get("customer");
  const openChat = (id: string | null, kind: "thread" | "lead" = "thread") => {
    window.history.pushState(null, "", id ? `/crm/one-room?${kind}=${id}` : "/crm/one-room");
  };

  const canEnter = Boolean(access.data?.features.length);
  // Opened from a lead or a customer record: find their chat.
  React.useEffect(() => {
    if (!canEnter || !(leadId || customerId)) return;
    let stopped = false;
    roomRequest<{ id: string }>("/threads", "post", { leadId, customerId })
      .then(({ id }) => `/crm/one-room?thread=${id}`)
      .catch((error) => {
        if (!stopped) toast.error(userErrorMessage(error, "open this customer's chat"));
        return "/crm/one-room";
      })
      .then((url) => {
        if (!stopped) window.history.replaceState(null, "", url);
      });
    return () => {
      stopped = true;
    };
  }, [canEnter, leadId, customerId]);

  if (!canEnter) {
    if (access.isFetching) return <Waiting />;
    return access.isError ? (
      <Problem message={userErrorMessage(access.error, "open One Room")} onRetry={() => void access.refetch()} />
    ) : (
      <Problem message={access.data?.open ? "You don't have access to One Room. Ask one of your dealership's admins if you need it." : "One Room is being tested and isn't open to everyone yet."} />
    );
  }
  const me = access.data!;

  return (
    <div data-theme={theme} className="ss4 @container/room flex h-full min-h-0 [--muted-foreground:var(--text-secondary)] dark:[--background:#0a1410] dark:[--border:#34d39926] dark:[--card:#0f1f19] dark:[--muted:#34d3991a]">
      <div className={cn("flex w-full min-w-0 flex-col border-r border-border bg-white dark:bg-[#0a1410] @2xl/room:w-72 @2xl/room:shrink-0 @5xl/room:w-80", threadId && "@max-2xl/room:hidden")}>
        <ChatList me={me} openId={threadId} onOpen={openChat} />
      </div>
      <div className={cn("relative min-w-0 flex-1", !threadId && "@max-2xl/room:hidden")}>
        {threadId ? (
          <Chat key={threadId} id={threadId} me={me} drafts={drafts} onBack={() => openChat(null)} />
        ) : leadId || customerId ? (
          <Waiting />
        ) : (
          <div className="h-full overflow-y-auto p-6">
            <div className="mx-auto max-w-2xl py-6">
              <h2 className="text-2xl font-semibold">Every team, one conversation</h2>
              <p className="mt-1 text-base text-muted-foreground">Choose a chat to see the customer&apos;s visit, vehicle and deal, and talk with your team.</p>
              <ol className="mt-6 grid gap-3 lg:grid-cols-2">
                {STEPS.map(({ icon: Icon, title, text }, index) => (
                  <li key={title} className="rounded-xl border border-border bg-card p-4">
                    <span className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                      <Icon className="size-4" aria-hidden /> Step {index + 1}
                    </span>
                    <p className="mt-2 text-base font-semibold">{title}</p>
                    <p className="mt-1 text-[15px] text-muted-foreground">{text}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Waiting() {
  return (
    <p role="status" className="flex h-full items-center justify-center gap-2 p-6 text-base text-muted-foreground">
      <Loader2 className="size-4 animate-spin" aria-hidden /> Opening One Room…
    </p>
  );
}
