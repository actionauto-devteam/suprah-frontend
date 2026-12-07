"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useTheme } from "@/context/ThemeContext";
import { roomRequest, useOneRoomAccess, useRoomUpdates, type Draft } from "@/lib/one-room";
import { injectSS4Styles } from "@/lib/ss4-styles";
import { userErrorMessage } from "@/lib/user-error";
import { cn } from "@/lib/utils";
import { Chat } from "./Chat";
import { ChatList } from "./ChatList";
import { Problem } from "./Problem";
import { NeedsAttention, ROOM_STYLE, RoomHeader } from "./RoomHeader";
import { StartScreen } from "./StartScreen";

export function OneRoomView() {
  const params = useSearchParams();
  const access = useOneRoomAccess();
  const { theme } = useTheme();
  useRoomUpdates();
  // The same font and colors as the CRM's leads, with Suprah Space's text sizes.
  React.useEffect(injectSS4Styles, []);
  // Unsent messages stay while you look at other chats.
  const [drafts] = React.useState(() => new Map<string, Draft>());

  const [list, setList] = React.useState<string | null>(null);
  const [location, setLocation] = React.useState<string | null>(null);
  const [showAttention, setShowAttention] = React.useState(false);

  const threadId = params.get("thread");
  const leadId = params.get("lead");
  const customerId = params.get("customer");
  const openChat = (id: string | null, kind: "thread" | "lead" = "thread") => {
    window.history.pushState(null, "", id ? `/crm/one-room?${kind}=${id}` : "/crm/one-room");
  };
  const openMessage = (id: string, messageId?: string) => openChat(messageId ? `${id}&message=${messageId}` : id);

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
    <div data-theme={theme} className={cn(ROOM_STYLE, "@container/room flex h-full min-h-0 flex-col")}>
      <RoomHeader
        location={location}
        onLocation={(name) => {
          setLocation(name);
          setList("chats");
        }}
        attention={<NeedsAttention open={showAttention} onOpenChange={setShowAttention} onChoose={openMessage} />}
        className={cn("shrink-0", threadId && "@max-2xl/room:hidden")}
      />
      <div className="flex min-h-0 flex-1">
        <div className={cn("flex w-full min-w-0 flex-col border-r border-border bg-white dark:bg-[#0a1410] @2xl/room:w-72 @2xl/room:shrink-0 @5xl/room:w-80", threadId && "@max-2xl/room:hidden")}>
          <ChatList me={me} list={list || (me.features.join() === "lot" ? "prep" : "chats")} onList={setList} location={location} openId={threadId} onOpen={openChat} />
        </div>
        <div className={cn("relative min-w-0 flex-1", !threadId && "@max-2xl/room:hidden")}>
          {threadId ? (
            <Chat
              key={threadId}
              id={threadId}
              messageId={params.get("message")}
              onMessageShown={() => window.history.replaceState(null, "", `/crm/one-room?thread=${threadId}`)}
              me={me}
              drafts={drafts}
              onBack={() => openChat(null)}
            />
          ) : leadId || customerId ? (
            <Waiting />
          ) : (
            <StartScreen onOpen={openChat} onPrep={() => setList("prep")} onAttention={() => setShowAttention(true)} />
          )}
        </div>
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
