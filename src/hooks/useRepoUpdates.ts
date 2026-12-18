"use client";

import { useEffect, useRef, useState } from "react";
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { useAuth } from "@/providers/AuthProvider";
import { getSocket, initializeSocket, onSocketChange } from "@/lib/socket.client";
import type { Socket } from "socket.io-client";
import {
  addTrackedRepository,
  listRepoUpdates,
  listTrackedRepositories,
  syncRepoUpdates,
} from "@/lib/api/repo-updates";
import {
  matchesRepoUpdateFilters,
  mergeRepoUpdates,
  updateIdentity,
  type RepoUpdateFilters,
  type RepoUpdateLiveEvent,
  type RepoUpdatesResponse,
} from "@/lib/repo-updates";

export const REPO_UPDATES_ROOT = ["repo-updates"] as const;
export const TRACKED_REPOSITORIES_KEY = [...REPO_UPDATES_ROOT, "repositories"] as const;
export const REPO_UPDATES_PAGE_SIZE = 20;

export function repoUpdatesFeedKey(filters: RepoUpdateFilters) {
  return [...REPO_UPDATES_ROOT, "feed", filters] as const;
}

export function useTrackedRepositories() {
  return useQuery({
    queryKey: TRACKED_REPOSITORIES_KEY,
    queryFn: listTrackedRepositories,
    staleTime: 60_000,
  });
}

export function useSyncRepoUpdates() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: syncRepoUpdates,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: REPO_UPDATES_ROOT });
    },
  });
}

export function useAddTrackedRepository() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: addTrackedRepository,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: REPO_UPDATES_ROOT });
    },
  });
}

function prependLiveUpdates(
  queryClient: ReturnType<typeof useQueryClient>,
  filters: RepoUpdateFilters,
  updates: RepoUpdateLiveEvent["updates"],
) {
  const matching = updates.filter((item) => matchesRepoUpdateFilters(item, filters));
  if (matching.length === 0) return [];
  const key = repoUpdatesFeedKey(filters);
  const previous = queryClient.getQueryData<InfiniteData<RepoUpdatesResponse>>(key);
  const existing = new Set(
    (previous?.pages ?? []).flatMap((page) => page.data.map((item) => updateIdentity(item))),
  );
  const novel = matching.filter((item) => !existing.has(updateIdentity(item)));

  if (previous?.pages?.length) {
    queryClient.setQueryData<InfiniteData<RepoUpdatesResponse>>(key, (current) => {
      if (!current?.pages?.length) return current;
      const first = current.pages[0];
      const merged = mergeRepoUpdates(matching, first.data);
      const added = Math.max(0, merged.length - first.data.length);
      return {
        ...current,
        pages: [
          {
            ...first,
            data: merged,
            pagination: {
              ...first.pagination,
              total: first.pagination.total + added,
            },
          },
          ...current.pages.slice(1),
        ],
      };
    });
  }

  return novel.map((item) => updateIdentity(item));
}

/**
 * Activity feed with a 30s polling fallback. Socket.IO `repo-update:new`
 * events are prepended immediately, then the query is invalidated so the
 * server remains the source of truth.
 */
export function useRepoUpdatesFeed(filters: RepoUpdateFilters) {
  const queryClient = useQueryClient();
  const { getToken, isSignedIn } = useAuth();
  const filtersRef = useRef(filters);
  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);
  const [connected, setConnected] = useState(() => getSocket()?.connected ?? false);
  const [livePulse, setLivePulse] = useState(false);
  const [arrivedCount, setArrivedCount] = useState(0);
  const [freshIds, setFreshIds] = useState<string[]>([]);

  const query = useInfiniteQuery({
    queryKey: repoUpdatesFeedKey(filters),
    queryFn: ({ pageParam }) =>
      listRepoUpdates({
        ...filters,
        page: pageParam,
        limit: REPO_UPDATES_PAGE_SIZE,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.pagination.page < lastPage.pagination.totalPages ? lastPage.pagination.page + 1 : undefined,
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  useEffect(() => {
    if (!isSignedIn) return;
    let cancelled = false;
    let detach: (() => void) | null = null;
    let pulseTimer: number | undefined;
    let invalidateTimer: number | undefined;

    const attach = (socket: Socket) => {
      detach?.();
      const onNew = (payload: RepoUpdateLiveEvent) => {
        const updates = Array.isArray(payload?.updates) ? payload.updates : [];
        if (updates.length === 0) return;
        const novelIds = prependLiveUpdates(queryClient, filtersRef.current, updates);
        setLivePulse(true);
        if (pulseTimer) window.clearTimeout(pulseTimer);
        pulseTimer = window.setTimeout(() => setLivePulse(false), 4000);
        if (novelIds.length > 0) {
          setFreshIds(novelIds);
          setArrivedCount((count) => count + novelIds.length);
        }
        if (invalidateTimer) window.clearTimeout(invalidateTimer);
        invalidateTimer = window.setTimeout(() => {
          queryClient.invalidateQueries({ queryKey: REPO_UPDATES_ROOT });
        }, 600);
      };
      const onConnect = () => setConnected(true);
      const onDisconnect = () => setConnected(false);
      socket.on("repo-update:new", onNew);
      socket.on("connect", onConnect);
      socket.on("disconnect", onDisconnect);
      setConnected(socket.connected);
      detach = () => {
        socket.off("repo-update:new", onNew);
        socket.off("connect", onConnect);
        socket.off("disconnect", onDisconnect);
      };
    };

    const setup = async () => {
      try {
        const token = await getToken();
        if (!token || cancelled) return;
        attach(initializeSocket(token));
      } catch {
        if (!cancelled) setConnected(false);
      }
    };

    void setup();
    const stopWatching = onSocketChange((next) => {
      if (!cancelled) attach(next);
    });

    return () => {
      cancelled = true;
      stopWatching();
      detach?.();
      if (pulseTimer) window.clearTimeout(pulseTimer);
      if (invalidateTimer) window.clearTimeout(invalidateTimer);
    };
  }, [getToken, isSignedIn, queryClient]);

  const filtersKey = JSON.stringify(filters);
  const [seenFilters, setSeenFilters] = useState(filtersKey);
  if (seenFilters !== filtersKey) {
    setSeenFilters(filtersKey);
    setArrivedCount(0);
  }

  return {
    ...query,
    connected,
    livePulse,
    arrivedCount,
    freshIds,
    acknowledgeArrivals: () => setArrivedCount(0),
  };
}
