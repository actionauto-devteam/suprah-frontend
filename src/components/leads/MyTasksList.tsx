"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Check, ChevronDown, Loader2, RotateCcw } from "lucide-react";
import { LeadsListHeader } from "@/components/leads/LeadsList";
import { errorMessage } from "@/lib/api/leadIntake";
import {
  FOLLOW_UPS_KEY,
  followUpDueLabel,
  listFollowUps,
  markFollowUpDone,
  type FollowUpStatus,
} from "@/lib/api/leadFollowUps";
import { fmtShortDateTimeMDT } from "@/lib/timezone";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 50;

export function useFollowUpCounts(enabled: boolean) {
  const { data } = useQuery({
    queryKey: [...FOLLOW_UPS_KEY, "counts"],
    enabled,
    queryFn: ({ signal }) => listFollowUps({ status: "open", limit: 1 }, signal),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
  return { open: data?.total ?? 0, due: data?.due ?? 0 };
}

export function MyTasksList({
  tabs,
  selectedLeadId,
  onOpen,
}: {
  tabs: React.ReactNode;
  selectedLeadId?: string | null;
  onOpen: (leadId: string) => void;
}) {
  const queryClient = useQueryClient();
  const [status, setStatus] = React.useState<FollowUpStatus>("open");
  const [page, setPage] = React.useState(1);
  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState("");

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: [...FOLLOW_UPS_KEY, "mine", status, page, debouncedSearch],
    queryFn: ({ signal }) =>
      listFollowUps({ status, page, limit: PAGE_SIZE, ...(debouncedSearch ? { q: debouncedSearch } : {}) }, signal),
    staleTime: 15_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    placeholderData: (previous) => previous,
  });

  React.useEffect(() => {
    if (!isFetching && !isError && data && data.page !== page) setPage(data.page);
  }, [isFetching, isError, data, page]);

  const items = data?.items || [];

  const toggle = async (id: string, done: boolean) => {
    setBusyId(id);
    setActionError("");
    try {
      await markFollowUpDone(id, done);
      await queryClient.invalidateQueries({ queryKey: FOLLOW_UPS_KEY });
    } catch (err) {
      setActionError(errorMessage(err, "Couldn't change the task. Please try again."));
    } finally {
      setBusyId(null);
    }
  };

  const total = data?.total ?? 0;
  const pages = data?.pages ?? 1;
  const due = data?.due ?? 0;

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col bg-white dark:bg-[#0a1410]" data-testid="my-tasks">
      <LeadsListHeader
        title="My Tasks"
        total={total}
        subtitle="Your reminders, soonest first"
        searchQuery={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        searchPlaceholder="Search name or note…"
        searchLabel="Search my tasks"
      >
        <div className="flex min-w-0 flex-col gap-2 pt-2.5 md:pt-3">
          {tabs}
          <label className="relative min-w-0">
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as FollowUpStatus);
                setPage(1);
              }}
              className="h-10 w-full appearance-none truncate rounded-lg pl-3 pr-8 text-[12px] font-semibold outline-none sm:text-[13px]"
              style={{ background: "var(--input-bg)", border: "1px solid var(--input-border)", color: "var(--text-primary)" }}
              aria-label="Show tasks"
              data-testid="my-tasks-status"
            >
              <option value="open">To do{due > 0 ? ` (${due > 99 ? "99+" : due} due now)` : ""}</option>
              <option value="done">Done</option>
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
              style={{ color: "var(--text-tertiary)" }}
            />
          </label>
          {isError || actionError ? (
            <div
              role="alert"
              className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[12px] font-medium text-red-700 dark:text-red-300"
            >
              <span className="min-w-0">{actionError || "Couldn't load your tasks."}</span>
              {isError ? (
                <button type="button" onClick={() => void refetch()} className="shrink-0 underline underline-offset-2">
                  Try again
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </LeadsListHeader>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {isLoading ? (
          <p className="flex items-center justify-center gap-2 py-10 text-[13px] text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-[13px] text-slate-500 dark:text-slate-400">
            <BellRing className="h-5 w-5 text-slate-300 dark:text-slate-600" />
            {debouncedSearch
              ? "No tasks match your search."
              : status === "open"
                ? "No tasks yet. Open a lead and tap \"Remind me\" to add one."
                : "Nothing marked as done yet."}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-emerald-400/10" data-testid="my-tasks-list">
            {items.map((item) => {
              const selected = selectedLeadId === item.leadId;
              return (
                <li
                  key={item.id}
                  className={cn("flex items-start gap-2 px-3 py-2.5", selected && "bg-emerald-500/10")}
                  data-testid="my-task-row"
                >
                  <button
                    type="button"
                    onClick={() => onOpen(item.leadId)}
                    disabled={item.leadMissing}
                    className="min-w-0 flex-1 text-left disabled:cursor-not-allowed"
                  >
                    <p className="truncate text-[13px] font-semibold text-slate-800 dark:text-slate-100">{item.customerName}</p>
                    <p
                      className={cn(
                        "text-[12px] font-medium",
                        item.status === "open" && item.overdue ? "text-red-600 dark:text-red-400" : "text-slate-500 dark:text-slate-400",
                      )}
                    >
                      {item.status === "done"
                        ? `Done ${item.doneAt ? fmtShortDateTimeMDT(item.doneAt) : ""}`.trim()
                        : `${item.overdue ? "Due now · " : ""}${followUpDueLabel(item.dueAt)}`}
                    </p>
                    {item.note && (
                      <p className="line-clamp-2 text-[12px] text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">{item.note}</p>
                    )}
                    {item.leadMissing && <p className="text-[12px] text-slate-400">This lead can&apos;t be opened anymore.</p>}
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggle(item.id, item.status === "open")}
                    disabled={busyId === item.id}
                    className="flex h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-[12px] font-semibold text-slate-600 hover:border-emerald-500/40 hover:bg-emerald-500/[0.06] hover:text-emerald-700 disabled:opacity-60 dark:border-emerald-400/15 dark:text-slate-300 dark:hover:text-emerald-300 sm:h-8"
                    data-testid={item.status === "open" ? "my-task-done" : "my-task-undo"}
                  >
                    {busyId === item.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : item.status === "open" ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <RotateCcw className="h-3.5 w-3.5" />
                    )}
                    {item.status === "open" ? "Done" : "Undo"}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 text-[12px] text-slate-500">
            <button type="button" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="rounded-lg px-2 py-1 font-semibold disabled:opacity-40">
              Previous
            </button>
            <span>
              Page {page} of {pages}
            </span>
            <button type="button" disabled={page >= pages} onClick={() => setPage((value) => Math.min(pages, value + 1))} className="rounded-lg px-2 py-1 font-semibold disabled:opacity-40">
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
