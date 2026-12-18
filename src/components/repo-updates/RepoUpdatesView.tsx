"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertCircle, GitCommitHorizontal, Loader2, RefreshCw, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RepoUpdateCard } from "@/components/repo-updates/RepoUpdateCard";
import { RelativeTime } from "@/components/repo-updates/RelativeTime";
import { TrackedRepositoriesDialog } from "@/components/repo-updates/TrackedRepositoriesDialog";
import {
  useRepoUpdatesFeed,
  useSyncRepoUpdates,
  useTrackedRepositories,
} from "@/hooks/useRepoUpdates";
import { useNow } from "@/hooks/useNow";
import { userErrorMessage } from "@/lib/user-error";
import {
  categoryLabel,
  categoryPresentation,
  collectBranches,
  collectCategories,
  latestSyncedAt,
  repositoryOptionValue,
  unionSorted,
  updateIdentity,
  type RepoUpdateFilters,
  type RepoUpdateItem,
} from "@/lib/repo-updates";
import { cn } from "@/lib/utils";

function FeedSkeleton() {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="rounded-2xl border border-border/70 bg-card/60 p-4 sm:p-5">
          <div className="flex gap-3">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2.5">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-4 w-full max-w-md" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function RepoUpdatesView() {
  const now = useNow(30_000);
  const topRef = useRef<HTMLDivElement>(null);
  const [category, setCategory] = useState("all");
  const [repo, setRepo] = useState("all");
  const [branchInput, setBranchInput] = useState("");
  const [branch, setBranch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [knownBranches, setKnownBranches] = useState<string[]>([]);
  const branchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (branchTimer.current) clearTimeout(branchTimer.current);
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, []);

  const filters = useMemo<RepoUpdateFilters>(
    () => ({
      category: category === "all" ? undefined : category,
      repo: repo === "all" ? undefined : repo,
      branch: branch.trim() || undefined,
      search: search.trim() || undefined,
    }),
    [branch, category, repo, search],
  );

  const feed = useRepoUpdatesFeed(filters);
  const repoQuery = useTrackedRepositories();
  const sync = useSyncRepoUpdates();

  const items = useMemo(() => {
    const seen = new Set<string>();
    const list: RepoUpdateItem[] = [];
    for (const page of feed.data?.pages ?? []) {
      for (const item of page.data ?? []) {
        const id = updateIdentity(item);
        if (seen.has(id)) continue;
        seen.add(id);
        list.push(item);
      }
    }
    return list;
  }, [feed.data]);

  const metaRepositories = feed.data?.pages?.[0]?.meta?.repositories;
  const repositories = repoQuery.data ?? metaRepositories ?? [];
  const categories = collectCategories(repositories, items);
  const discoveredBranches = collectBranches(repositories, items);
  const branchOptions = unionSorted(knownBranches, discoveredBranches);
  if (branchOptions.length !== knownBranches.length) {
    setKnownBranches(branchOptions);
  }
  if (
    repo !== "all" &&
    repoQuery.isSuccess &&
    !repositories.some((item) => repositoryOptionValue(item) === repo)
  ) {
    setRepo("all");
  }

  const freshIds = useMemo(() => new Set(feed.freshIds), [feed.freshIds]);
  const total = feed.data?.pages?.[0]?.pagination?.total ?? items.length;
  const lastSyncedAt = latestSyncedAt([
    sync.data?.lastSyncedAt,
    feed.data?.pages?.[0]?.meta?.lastSyncedAt,
    ...repositories.map((item) => item.lastSyncedAt),
  ]);
  const hasFilters = category !== "all" || repo !== "all" || branchInput !== "" || searchInput !== "";

  const scheduleBranch = (value: string) => {
    setBranchInput(value);
    if (branchTimer.current) clearTimeout(branchTimer.current);
    branchTimer.current = setTimeout(() => setBranch(value.trim()), 300);
  };

  const scheduleSearch = (value: string) => {
    setSearchInput(value);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const trimmed = value.trim();
    if (!trimmed) {
      setSearch("");
      return;
    }
    searchTimer.current = setTimeout(() => setSearch(trimmed), 300);
  };

  const clearFilters = () => {
    if (branchTimer.current) clearTimeout(branchTimer.current);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    setCategory("all");
    setRepo("all");
    setBranchInput("");
    setBranch("");
    setSearchInput("");
    setSearch("");
  };

  const syncNow = async () => {
    try {
      const result = await sync.mutateAsync();
      toast.success(
        result.syncedCount > 0
          ? `Synced ${result.syncedCount} ${result.syncedCount === 1 ? "update" : "updates"}.`
          : "Repositories are already up to date.",
      );
    } catch (error) {
      toast.error(userErrorMessage(error, "sync repository updates"));
    }
  };

  const acknowledge = () => {
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    feed.acknowledgeArrivals();
  };

  return (
    <TooltipProvider delayDuration={200}>
      <div
        ref={topRef}
        data-testid="repo-update-page"
        className="container mx-auto min-h-full max-w-4xl animate-in space-y-5 p-3 pb-24 fade-in duration-500 sm:space-y-6 sm:p-6 md:pb-12 lg:p-8"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Badge
              variant="outline"
              className="mb-1.5 gap-1 border-primary/20 bg-primary/5 px-2 py-0.5 text-[9px] font-black tracking-widest text-primary uppercase"
            >
              Platform
            </Badge>
            <h1 className="text-xl font-black tracking-tight text-foreground sm:text-3xl lg:text-4xl">
              Repo <span className="text-primary">Update</span>
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Push activity across tracked repositories, newest first.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {feed.arrivedCount > 0 ? (
              <button
                type="button"
                onClick={acknowledge}
                aria-live="polite"
                aria-label={`${feed.arrivedCount} new ${feed.arrivedCount === 1 ? "update" : "updates"}. Jump to the latest.`}
                className={liveClassName(feed.connected, feed.livePulse, true)}
              >
                <LiveStatusLabel connected={feed.connected} arrivedCount={feed.arrivedCount} />
              </button>
            ) : (
              <span aria-live="polite" className={liveClassName(feed.connected, feed.livePulse, false)}>
                <LiveStatusLabel connected={feed.connected} arrivedCount={0} />
              </span>
            )}

            {lastSyncedAt ? (
              <RelativeTime
                value={lastSyncedAt}
                now={now}
                prefix="Synced"
                withExact={false}
                className="text-xs text-muted-foreground"
              />
            ) : (
              <span className="text-xs text-muted-foreground">Not synced yet</span>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={syncNow}
              disabled={sync.isPending}
              data-testid="repo-update-sync"
            >
              <RefreshCw className={cn("size-3.5", sync.isPending && "animate-spin")} />
              Sync now
            </Button>
            <TrackedRepositoriesDialog repositories={repositories} now={now} sync={sync} />
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Repository category">
            <CategoryPill active={category === "all"} onClick={() => setCategory("all")}>
              All
            </CategoryPill>
            {categories.map((value) => {
              const presentation = categoryPresentation(value);
              return (
                <CategoryPill key={value} active={category === value} onClick={() => setCategory(value)}>
                  <span className={cn("size-1.5 rounded-full", presentation.dotClass)} aria-hidden />
                  {categoryLabel(value)}
                </CategoryPill>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground/50" />
              <Input
                value={searchInput}
                onChange={(event) => scheduleSearch(event.target.value)}
                placeholder="Search commits, authors, files, or SHA"
                aria-label="Search repository updates"
                data-testid="repo-update-search"
                className="h-9 rounded-lg pr-9 pl-9"
              />
              {searchInput ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground/50 hover:text-foreground"
                  onClick={() => scheduleSearch("")}
                >
                  <X className="size-4" />
                </button>
              ) : null}
            </div>

            <Select value={repo} onValueChange={setRepo}>
              <SelectTrigger className="h-9 w-full rounded-lg sm:w-56" aria-label="Repository">
                <SelectValue placeholder="All repositories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All repositories</SelectItem>
                {repositories.map((item) => {
                  const value = repositoryOptionValue(item);
                  if (!value) return null;
                  return (
                    <SelectItem key={value} value={value}>
                      {item.displayName || item.fullName}
                      {item.enabled ? "" : " (paused)"}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>

            <Input
              value={branchInput}
              onChange={(event) => scheduleBranch(event.target.value)}
              placeholder="Branch"
              aria-label="Filter by branch"
              list="repo-update-branches"
              className="h-9 w-full rounded-lg sm:w-40"
            />
            <datalist id="repo-update-branches">
              {branchOptions.map((value) => (
                <option key={value} value={value} />
              ))}
            </datalist>

            {hasFilters ? (
              <Button type="button" variant="ghost" size="sm" className="h-9 gap-1 text-xs" onClick={clearFilters}>
                <X className="size-3.5" />
                Clear filters
              </Button>
            ) : null}
          </div>
        </div>

        {feed.isError && items.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm">
            <span>{userErrorMessage(feed.error, "refresh repository updates")}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void feed.refetch()}>
              Try again
            </Button>
          </div>
        ) : null}

        {feed.isLoading ? (
          <FeedSkeleton />
        ) : feed.isError && items.length === 0 ? (
          <div className="rounded-3xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center">
            <AlertCircle className="mx-auto mb-3 size-8 text-destructive/70" />
            <p className="text-lg font-black tracking-tight">Couldn&apos;t load updates</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
              {userErrorMessage(feed.error, "load repository updates")}
            </p>
            <Button type="button" variant="outline" size="sm" className="mt-4" onClick={() => void feed.refetch()}>
              Try again
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-3xl border border-border/40 bg-card/30 px-6 py-16 text-center">
            <GitCommitHorizontal className="mx-auto mb-3 size-8 text-primary/40" />
            <p className="text-lg font-black tracking-tight">
              {hasFilters ? "No matching pushes" : "No pushes yet"}
            </p>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
              {hasFilters
                ? "Try another category, repository, branch, or search."
                : "Pushes from tracked repositories will show up here. Use Sync now to pull the latest commits."}
            </p>
            {hasFilters ? (
              <Button type="button" variant="outline" size="sm" className="mt-4 gap-1.5" onClick={clearFilters}>
                <X className="size-3.5" />
                Clear filters
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3" data-testid="repo-update-feed" aria-busy={feed.isFetching}>
            <p className="text-xs text-muted-foreground">
              <span className="font-medium tabular-nums text-foreground">{items.length}</span>
              {total > items.length ? (
                <>
                  {" "}
                  of <span className="tabular-nums">{total}</span>
                </>
              ) : null}{" "}
              {total === 1 ? "update" : "updates"}
              {feed.isFetching && !feed.isFetchingNextPage ? " · Updating" : null}
            </p>
            {items.map((item) => (
              <RepoUpdateCard
                key={updateIdentity(item)}
                item={item}
                now={now}
                fresh={freshIds.has(updateIdentity(item))}
              />
            ))}
            {feed.hasNextPage ? (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => void feed.fetchNextPage()}
                disabled={feed.isFetchingNextPage}
              >
                {feed.isFetchingNextPage ? <Loader2 className="size-4 animate-spin" /> : null}
                {feed.isFetchNextPageError ? "Try again" : "Load older updates"}
              </Button>
            ) : null}
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}

function liveClassName(connected: boolean, pulse: boolean, actionable: boolean) {
  return cn(
    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-widest uppercase",
    connected
      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
      : "border-border bg-muted/50 text-muted-foreground",
    pulse && "ring-2 ring-emerald-500/40",
    actionable && "cursor-pointer hover:bg-emerald-500/15",
  );
}

function LiveStatusLabel({ connected, arrivedCount }: { connected: boolean; arrivedCount: number }) {
  return (
    <>
      <span
        className={cn("size-1.5 rounded-full", connected ? "animate-pulse bg-emerald-500" : "bg-muted-foreground/50")}
        aria-hidden
      />
      {connected ? "Live" : "Polling"}
      {arrivedCount > 0 ? <span className="tracking-normal normal-case">· {arrivedCount} new</span> : null}
    </>
  );
}

function CategoryPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
