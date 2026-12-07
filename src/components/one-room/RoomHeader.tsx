"use client";

import * as React from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Check, ChevronDown, MapPin, MessagesSquare, Moon, RefreshCw, Search, Sun } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useTheme } from "@/context/ThemeContext";
import { roomRequest, useRoomAttention, useRoomKey, useRoomThreads } from "@/lib/one-room";
import { fmtShortDateTimeMDT } from "@/lib/timezone";
import { userErrorMessage } from "@/lib/user-error";
import { cn } from "@/lib/utils";
import { Problem } from "./Problem";

/** The same font and colors as the CRM's leads. */
export const ROOM_STYLE = "ss4 [--muted-foreground:var(--text-secondary)] dark:[--background:#0a1410] dark:[--border:#34d39926] dark:[--card:#0f1f19] dark:[--muted:#34d3991a]";

const BUTTON = "ss4-pill-btn inline-flex shrink-0 items-center justify-center gap-1.5 px-2.5 font-medium focus-visible:outline-2 focus-visible:outline-ring";
const COUNT = "rounded-full px-1.5 text-xs font-bold leading-5 tabular-nums";

/** Laid out like the header of the CRM's leads. */
export function RoomHeader({ location, onLocation, attention, className }: { location: string | null; onLocation: (name: string | null) => void; attention: React.ReactNode; className?: string }) {
  const queryClient = useQueryClient();
  const { theme, toggleTheme } = useTheme();
  const [refreshing, setRefreshing] = React.useState(false);
  const total = useRoomThreads().data?.total;
  const themeLabel = theme === "dark" ? "Use light mode" : "Use dark mode";

  const refresh = async () => {
    setRefreshing(true);
    await queryClient.invalidateQueries({ predicate: ({ queryKey }) => String(queryKey[0]).startsWith("one-room") });
    setRefreshing(false);
  };

  return (
    <header className={cn("ss4-topbar flex min-h-14 items-center justify-between gap-2 px-3 py-2 sm:px-5", className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="ss4-logo-mark flex size-8 shrink-0 items-center justify-center max-[359px]:hidden">
          {/* The same icon as One Room in the app's menu. */}
          <MessagesSquare className="size-4 text-white" aria-hidden />
        </span>
        <h1 className="ss4-display text-[17px] font-bold leading-tight tracking-tight">One Room</h1>
        {Boolean(total) && (
          <span className={cn(COUNT, "bg-emerald-700 text-white max-[419px]:hidden")}>
            {total}
            <span className="sr-only"> customer chats</span>
          </span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5 [&>button]:h-11 [&>button]:min-w-11 [&>button]:max-w-none [&>button]:text-[13px] md:[&>button]:h-9 md:[&>button]:min-w-9">
        <LocationPicker value={location} total={total} onChange={onLocation} />
        {attention}
        <button type="button" className={BUTTON} onClick={() => void refresh()} disabled={refreshing} title="Refresh One Room" aria-label="Refresh One Room">
          <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} aria-hidden />
          <span className="hidden @5xl/room:inline">Refresh</span>
        </button>
        <button type="button" className={BUTTON} onClick={toggleTheme} title={themeLabel} aria-label={themeLabel}>
          {theme === "dark" ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
        </button>
      </div>
    </header>
  );
}

type Store = { name: string; count: number };

/**
 * The location filter, with each location's number of chats. Counted again when
 * a chat is added. Not under "one-room", so a new message doesn't count them again.
 */
function LocationPicker({ value, total, onChange }: { value: string | null; total?: number; onChange: (name: string | null) => void }) {
  const { theme } = useTheme();
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState("");
  const roomKey = useRoomKey();
  const stores = useQuery({
    queryKey: ["one-room-locations", ...roomKey, total],
    queryFn: () => roomRequest<Store[]>("/locations"),
    enabled: total !== undefined,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const label = value || "All Locations";
  const words = text.trim().toLowerCase();
  const matches = (name: string) => name.toLowerCase().includes(words);
  const shown = (stores.data || []).filter((store) => matches(store.name));
  const showAll = matches("All Locations");

  const toggle = (next: boolean) => {
    setOpen(next);
    if (!next) setText("");
  };
  const choose = (name: string | null) => {
    onChange(name);
    toggle(false);
  };

  return (
    <Popover open={open} onOpenChange={toggle}>
      <PopoverTrigger asChild>
        <button type="button" className={cn(BUTTON, "relative h-auto! min-h-11 max-w-64! py-1 text-left leading-tight md:min-h-9")} title={label} aria-label={`Filter by location: ${label}`}>
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="hidden min-w-0 [overflow-wrap:anywhere] @3xl/room:inline">{label}</span>
          <ChevronDown className="hidden size-3.5 shrink-0 @3xl/room:block" aria-hidden />
          {value && <span aria-hidden className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-emerald-500 @3xl/room:hidden" />}
        </button>
      </PopoverTrigger>
      <PopoverContent data-theme={theme} align="end" sideOffset={6} collisionPadding={8} aria-label="Filter by location" className={cn(ROOM_STYLE, "w-[min(22rem,calc(100vw-1rem))] rounded-xl border-border bg-card! p-2")}>
        <label className="relative block">
          <span className="sr-only">Search locations</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Search locations"
            className="h-11 w-full rounded-lg border border-(--input-border) bg-(--input-bg) pl-9 pr-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-10 md:text-[15px]"
          />
        </label>
        <div className="mt-2 max-h-[min(60dvh,24rem)] space-y-2 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
          {showAll && (
            <ul className="overflow-hidden rounded-lg border border-border">
              <StoreOption name="All Locations" count={total} selected={!value} onClick={() => choose(null)} />
            </ul>
          )}
          {stores.data ? (
            shown.length > 0 && (
              <ul aria-label="Locations" className="divide-y divide-border overflow-hidden rounded-lg border border-border">
                {shown.map((store) => (
                  <StoreOption key={store.name} name={store.name} count={store.count} selected={value === store.name} onClick={() => choose(store.name)} />
                ))}
              </ul>
            )
          ) : stores.isError ? (
            <Problem message={userErrorMessage(stores.error, "load the locations")} onRetry={() => void stores.refetch()} />
          ) : (
            <p role="status" className="px-2.5 py-2 text-[15px] text-muted-foreground">Loading locations</p>
          )}
          {stores.data && !shown.length && !showAll && <p className="px-2.5 py-2 text-[15px] text-muted-foreground">No location matches “{text.trim()}”.</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function StoreOption({ name, count, selected, onClick }: { name: string; count?: number; selected: boolean; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-pressed={selected}
        className={cn(
          "flex min-h-11 w-full items-center gap-2.5 px-3 py-2.5 text-left text-[15px] leading-snug focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
          selected ? "bg-emerald-500/10 font-semibold text-emerald-800 dark:text-emerald-300" : "font-medium hover:bg-muted",
        )}
      >
        <Check className={cn("size-4 shrink-0", !selected && "invisible")} aria-hidden />
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{name}</span>
        {count !== undefined && (
          <span className={cn(COUNT, "shrink-0 bg-muted text-muted-foreground")}>
            {count}
            <span className="sr-only"> chats</span>
          </span>
        )}
      </button>
    </li>
  );
}

/** Messages that mention this person, and the customers they handle. Each one opens its chat. */
export function NeedsAttention({ open, onOpenChange, onChoose }: { open: boolean; onOpenChange: (open: boolean) => void; onChoose: (threadId: string, messageId?: string) => void }) {
  const { theme } = useTheme();
  const list = useRoomAttention();
  const count = list.data?.count || 0;
  const choose = (threadId: string, messageId?: string) => {
    onOpenChange(false);
    onChoose(threadId, messageId);
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button type="button" className={cn(BUTTON, "relative")} title="Needs attention" aria-label={`Needs attention${count ? `, ${count} new` : ""}`}>
          <BellRing className="size-3.5" aria-hidden />
          <span className="hidden @5xl/room:inline">Needs Attention</span>
          {count > 0 && <span className={cn(COUNT, "bg-amber-500 text-black @max-5xl/room:absolute @max-5xl/room:-right-1 @max-5xl/room:-top-1.5")}>{count > 99 ? "99+" : count}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent data-theme={theme} align="end" sideOffset={6} collisionPadding={8} aria-label="Needs attention" className={cn(ROOM_STYLE, "max-h-[min(70dvh,34rem)] w-[min(24rem,calc(100vw-1rem))] overflow-y-auto overscroll-contain rounded-xl border-border bg-card! p-2 [scrollbar-width:thin]")}>
        {list.data ? (
          <>
            <Group title="You were mentioned" empty="No one has mentioned you in the last 30 days.">
              {list.data.mentions.map((item) => (
                <Item key={item.messageId} name={item.name} isNew={item.isNew} at={item.at} onClick={() => choose(item.threadId, item.messageId)}>
                  <span className="font-medium">{item.by || "Someone"}:</span> {item.text}
                </Item>
              ))}
            </Group>
            <Group title="Customers you handle" empty="None of your open customers had activity here in the last 30 days.">
              {list.data.customers.map((item) => (
                <Item key={item.threadId} name={item.name} isNew={item.isNew} at={item.at} onClick={() => choose(item.threadId)} />
              ))}
            </Group>
          </>
        ) : list.isError ? (
          <Problem message={userErrorMessage(list.error, "load what needs your attention")} onRetry={() => void list.refetch()} />
        ) : (
          <p role="status" className="p-4 text-[15px] text-muted-foreground">Loading</p>
        )}
      </PopoverContent>
    </Popover>
  );
}

function Group({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <section className="not-first:mt-2 not-first:border-t not-first:border-border not-first:pt-2">
      <h2 className="px-2.5 py-1.5 text-sm font-semibold text-muted-foreground">{title}</h2>
      {children.length ? <ul>{children}</ul> : <p className="px-2.5 pb-2 text-[15px] text-muted-foreground">{empty}</p>}
    </section>
  );
}

function Item({ name, isNew, at, onClick, children }: { name: string; isNew: boolean; at: string; onClick: () => void; children?: React.ReactNode }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="block w-full rounded-lg px-2.5 py-2 text-left [overflow-wrap:anywhere] hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
        <span className="flex items-start gap-2">
          <span className={cn("min-w-0 flex-1 text-base leading-snug", isNew ? "font-bold" : "font-semibold")}>{name}</span>
          {isNew && <span className={cn(COUNT, "shrink-0 bg-emerald-700 text-white")}>New</span>}
        </span>
        {children && <span className="mt-0.5 block text-[15px] leading-snug">{children}</span>}
        <span className="mt-0.5 block text-[13px] text-muted-foreground">{fmtShortDateTimeMDT(at)}</span>
      </button>
    </li>
  );
}
