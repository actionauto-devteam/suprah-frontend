"use client";

import * as React from "react";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { CalendarDays, Car, Loader2, MessagesSquare, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { roomRequest, useRoomKey, visitTime, type RoomMe, type RoomPrepItem, type RoomThread, type RoomThreads } from "@/lib/one-room";
import { userErrorMessage } from "@/lib/user-error";
import { cn } from "@/lib/utils";
import { PrepStatus } from "./PrepStatus";
import { Problem } from "./Problem";
import { RoomTab, RoomTabsList } from "./RoomTabs";

type Open = (id: string, kind?: "thread" | "lead") => void;

const SCROLL = "min-h-0 flex-1 overflow-y-auto p-2 max-md:pb-14 [scrollbar-width:thin]";
const ROW = "w-full rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring";

export function ChatList({ me, openId, onOpen }: { me: RoomMe; openId: string | null; onOpen: Open }) {
  const prep = useQuery({ queryKey: useRoomKey("prep"), queryFn: () => roomRequest<RoomPrepItem[]>("/prep"), refetchInterval: 60_000 });
  const toPrep = prep.data?.filter((item) => item.status === "needed").length || 0;

  return (
    <Tabs defaultValue={me.features.join() === "lot" ? "prep" : "chats"} className="h-full min-h-0 gap-0">
      <div className="space-y-2 border-b border-border p-3">
        <h1 className="text-lg font-semibold">One Room</h1>
        <RoomTabsList label="One Room lists">
          <RoomTab value="chats" icon={MessagesSquare}>Chats</RoomTab>
          <RoomTab value="prep" icon={Car}>
            Vehicle Prep
            {toPrep > 0 && (
              <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 text-black">
                {toPrep}
                <span className="sr-only"> to prepare</span>
              </span>
            )}
          </RoomTab>
        </RoomTabsList>
      </div>
      <TabsContent value="chats" className="flex min-h-0 flex-col">
        <Chats openId={openId} onOpen={onOpen} />
      </TabsContent>
      <TabsContent value="prep" className={SCROLL}>
        {prep.isPending ? (
          <Loading />
        ) : !prep.data ? (
          <Problem message={userErrorMessage(prep.error, "load the vehicles to prepare")} onRetry={() => void prep.refetch()} />
        ) : !prep.data.length ? (
          <p className="p-4 text-sm text-muted-foreground">No vehicles to prepare. They show here when an appointment is booked with a vehicle.</p>
        ) : (
          <ul className="space-y-2">
            {prep.data.map((item) => (
              <li key={item.id} className="rounded-lg border border-border bg-card p-3">
                <button type="button" onClick={() => onOpen(item.threadId)} className="block w-full text-left focus-visible:outline-2 focus-visible:outline-ring">
                  <span className="block text-sm font-semibold [overflow-wrap:anywhere]">{item.vehicle}</span>
                  <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">{[item.stock && `Stock ${item.stock}`, item.customer].filter(Boolean).join(" · ")}</span>
                  <span className="mt-1 block text-xs font-medium">{visitTime(item.appointmentAt)}</span>
                </button>
                <div className="mt-2">
                  <PrepStatus prep={item} vehicle={item.vehicle} canConfirm={me.features.includes("lot")} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </TabsContent>
    </Tabs>
  );
}

function Chats({ openId, onOpen }: { openId: string | null; onOpen: Open }) {
  const [text, setText] = React.useState("");
  const [search, setSearch] = React.useState("");
  React.useEffect(() => {
    const timer = window.setTimeout(() => setSearch(text.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [text]);

  const list = useInfiniteQuery({
    queryKey: useRoomKey("threads", search),
    queryFn: ({ pageParam }) => roomRequest<RoomThreads>(`/threads?${new URLSearchParams({ search, before: pageParam })}`),
    initialPageParam: "",
    getNextPageParam: (page) => (page.more ? page.threads.at(-1)?.lastActivityAt : undefined),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const [first] = list.data?.pages || [];
  const threads = list.data?.pages.flatMap((page) => page.threads) || [];

  return (
    <>
      <div className="relative p-2 pb-0">
        <Search className="pointer-events-none absolute left-5 top-1/2 mt-1 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder="Search customers" aria-label="Search customers" className="h-11 pl-9 text-base md:h-9 md:text-sm" />
      </div>
      <div className={SCROLL} aria-busy={list.isPlaceholderData}>
        {list.isPending ? (
          <Loading />
        ) : !first ? (
          <Problem message={userErrorMessage(list.error, "load the chats")} onRetry={() => void list.refetch()} />
        ) : (
          <>
            {!search && (
              <>
                <Row open={first.team.id === openId} unread={first.team.unread} onClick={() => onOpen(first.team.id)} name={first.team.name}>
                  <Users className="size-3.5 shrink-0" aria-hidden /> Everyone in One Room
                </Row>
                <h2 className="mt-2 border-t border-border px-3 pb-1 pt-3 text-xs font-semibold text-muted-foreground">Customers</h2>
              </>
            )}
            {threads.map((thread) => (
              <Row key={thread.id} open={thread.id === openId} unread={thread.unread} onClick={() => onOpen(thread.id)} name={thread.name}>
                <ThreadFacts thread={thread} />
              </Row>
            ))}
            {list.hasNextPage && (
              <Button variant="ghost" className="mt-1 h-11 w-full md:h-9" onClick={() => void list.fetchNextPage()} disabled={list.isFetchingNextPage}>
                {list.isFetchingNextPage && <Loader2 className="animate-spin" aria-hidden />} Show more
              </Button>
            )}
            {first.customers.length > 0 && (
              <>
                <h2 className="px-3 pb-1 pt-4 text-xs font-semibold text-muted-foreground">Start a new chat about</h2>
                {first.customers.map((customer) => (
                  <Row key={customer.leadId} onClick={() => onOpen(customer.leadId, "lead")} name={customer.name} />
                ))}
              </>
            )}
            {!threads.length && !first.customers.length && (
              <p className="p-4 text-sm text-muted-foreground">
                {search ? `No customer matches “${search}”. Check the spelling, or search by last name.` : "No customer chats yet. A chat opens here when an appointment is booked."}
              </p>
            )}
          </>
        )}
      </div>
    </>
  );
}

function ThreadFacts({ thread }: { thread: RoomThread }) {
  if (!thread.nextVisit && !thread.prep) return null;
  return (
    <>
      {thread.nextVisit && (
        <span className="inline-flex items-center gap-1">
          <CalendarDays className="size-3.5 shrink-0" aria-hidden /> {visitTime(thread.nextVisit)}
        </span>
      )}
      {thread.prep === "needed" && <span className="font-medium text-amber-700 dark:text-amber-400">Needs prep</span>}
      {thread.prep === "ready" && <span className="font-medium text-emerald-700 dark:text-emerald-400">Vehicle ready</span>}
    </>
  );
}

function Row({ name, open, unread, onClick, children }: { name: string; open?: boolean; unread?: boolean; onClick: () => void; children?: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-current={open || undefined} className={cn(ROW, open && "bg-muted")}>
      <span className="flex items-start justify-between gap-2">
        <span className={cn("min-w-0 text-sm [overflow-wrap:anywhere]", unread ? "font-bold" : "font-medium")}>{name}</span>
        {unread && (
          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-emerald-500">
            <span className="sr-only">New messages</span>
          </span>
        )}
      </span>
      {children && <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">{children}</span>}
    </button>
  );
}

function Loading() {
  return (
    <div role="status" aria-label="Loading" className="space-y-2 p-1">
      {[0, 1, 2, 3].map((row) => (
        <Skeleton key={row} className="h-14 rounded-lg" />
      ))}
    </div>
  );
}
