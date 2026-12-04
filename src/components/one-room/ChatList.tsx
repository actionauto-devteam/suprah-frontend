"use client";

import * as React from "react";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { CalendarDays, Car, Loader2, MessagesSquare, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { roomRequest, useRoomKey, visitTime, type RoomMe, type RoomPrepItem, type RoomThread, type RoomThreads } from "@/lib/one-room";
import { userErrorMessage } from "@/lib/user-error";
import { cn } from "@/lib/utils";
import { Face } from "./Face";
import { PrepStatus } from "./PrepStatus";
import { Problem } from "./Problem";
import { RoomTab, RoomTabsList } from "./RoomTabs";

type Open = (id: string, kind?: "thread" | "lead") => void;

const SCROLL = "min-h-0 flex-1 overflow-y-auto p-2 max-md:pb-14 [scrollbar-width:thin]";

export function ChatList({ me, openId, onOpen }: { me: RoomMe; openId: string | null; onOpen: Open }) {
  const prep = useQuery({ queryKey: useRoomKey("prep"), queryFn: () => roomRequest<RoomPrepItem[]>("/prep"), refetchInterval: 60_000 });
  const toPrep = prep.data?.filter((item) => item.status === "needed").length || 0;

  return (
    <Tabs defaultValue={me.features.join() === "lot" ? "prep" : "chats"} className="h-full min-h-0 gap-0">
      <div className="space-y-2 border-b border-border p-3">
        <h1 className="text-[17px] font-semibold">One Room</h1>
        <RoomTabsList label="One Room lists">
          <RoomTab value="chats" icon={MessagesSquare}>Chats</RoomTab>
          <RoomTab value="prep" icon={Car}>
            Vehicle Prep
            {toPrep > 0 && (
              <span className="ml-1.5 inline-block rounded-full bg-amber-500 px-1.5 text-black">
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
          <p className="p-4 text-[15px] text-muted-foreground">No vehicles to prepare. They show here when an appointment is booked with a vehicle.</p>
        ) : (
          <ul className="space-y-2">
            {prep.data.map((item) => (
              <li key={item.id} className="rounded-lg border border-border bg-card p-3">
                <button type="button" onClick={() => onOpen(item.threadId)} className="block w-full text-left focus-visible:outline-2 focus-visible:outline-ring">
                  <span className="block text-base font-semibold leading-snug [overflow-wrap:anywhere]">{item.vehicle}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground [overflow-wrap:anywhere]">{[item.stock && `Stock ${item.stock}`, item.customer].filter(Boolean).join(" · ")}</span>
                  <span className="mt-1 block text-sm font-medium">{visitTime(item.appointmentAt)}</span>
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
        <Input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder="Search customers" aria-label="Search customers" className="h-11 rounded-2xl border-border bg-card pl-9 text-base shadow-none md:text-[15px] dark:bg-card" />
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
                <Row open={first.team.id === openId} unread={first.team.unread} onClick={() => onOpen(first.team.id)} name={first.team.name} team>
                  Everyone in One Room
                </Row>
                <h2 className="mt-2 border-t border-border px-3 pb-1.5 pt-3 text-sm font-semibold text-muted-foreground">Customers</h2>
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
                <h2 className="px-3 pb-1.5 pt-4 text-sm font-semibold text-muted-foreground">Start a new chat about</h2>
                {first.customers.map((customer) => (
                  <Row key={customer.leadId} onClick={() => onOpen(customer.leadId, "lead")} name={customer.name} />
                ))}
              </>
            )}
            {!threads.length && !first.customers.length && (
              <p className="p-4 text-[15px] text-muted-foreground">
                {search ? `No customer matches “${search}”. Check the spelling, or search by last name.` : "No customer chats yet. A chat opens here when an appointment is booked."}
              </p>
            )}
          </>
        )}
      </div>
    </>
  );
}

const BADGE = "rounded-md border px-1.5 text-[13px] font-semibold";

function ThreadFacts({ thread }: { thread: RoomThread }) {
  if (!thread.nextVisit && !thread.prep) return null;
  return (
    <>
      {thread.nextVisit && (
        <span className="inline-flex items-center gap-1">
          <CalendarDays className="size-3.5 shrink-0" aria-hidden /> {visitTime(thread.nextVisit)}
        </span>
      )}
      {thread.prep === "needed" && <span className={cn(BADGE, "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400")}>Needs prep</span>}
      {thread.prep === "ready" && <span className={cn(BADGE, "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300")}>Vehicle ready</span>}
    </>
  );
}

function Row({ name, team, open, unread, onClick, children }: { name: string; team?: boolean; open?: boolean; unread?: boolean; onClick: () => void; children?: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={open || undefined}
      className={cn(
        "relative mb-1 flex w-full items-start gap-2.5 rounded-xl border px-2.5 py-2.5 text-left transition focus-visible:outline-2 focus-visible:outline-ring",
        open ? "border-emerald-500/40 bg-emerald-500/[0.06] dark:border-emerald-400/30 dark:bg-emerald-400/[0.07]" : "border-transparent hover:border-border hover:bg-emerald-500/[0.06]",
      )}
    >
      {open && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-gradient-to-b from-emerald-500 to-cyan-500" />}
      <span className="relative shrink-0">
        <Face name={name} team={team} />
        {unread && (
          <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0a1410]">
            <span className="sr-only">New messages</span>
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-base leading-snug [overflow-wrap:anywhere] md:text-[17px]", unread ? "font-bold" : "font-semibold")}>{name}</span>
        {children && <span className={cn("mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm", unread ? "font-semibold" : "text-muted-foreground")}>{children}</span>}
      </span>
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
