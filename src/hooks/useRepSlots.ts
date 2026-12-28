import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/AuthProvider";

export type RepSlot = "sales" | "online";

interface RepSlotsData {
  onlineRepIds: string[];
  mySlot: RepSlot;
  limitedInbox: boolean;
}

export function useRepSlots(): {
  ready: boolean;
  mySlot: RepSlot | null;
  onlineRepIds: string[];
  hasOnlineTeam: boolean;
  isOnlineRep: (id: string | null | undefined) => boolean;
  limitedInbox: boolean;
} {
  const { getToken, isLoaded, isSignedIn, orgId, userId } = useAuth();
  const query = useQuery<RepSlotsData>({
    queryKey: ["lead-rep-slots", orgId || "", userId || ""],
    queryFn: async ({ signal }) => {
      const token = await getToken();
      const res = await apiClient.get("/api/leads/rep-slots", {
        headers: { Authorization: `Bearer ${token}` },
        signal,
      });
      const data = res.data?.data || res.data || {};
      const ids: string[] = Array.isArray(data.onlineRepIds)
        ? data.onlineRepIds.map((id: unknown) => String(id ?? "")).filter(Boolean)
        : [];
      const mySlot: RepSlot = data.mySlot === "online" ? "online" : "sales";
      return { onlineRepIds: ids, mySlot, limitedInbox: data.limitedInbox === true };
    },
    enabled: Boolean(isLoaded && isSignedIn),
    staleTime: 60_000,
  });
  const data = query.data;
  return React.useMemo(() => {
    const onlineRepIds = data?.onlineRepIds || [];
    const idSet = new Set(onlineRepIds);
    return {
      ready: Boolean(data),
      mySlot: data ? data.mySlot : null,
      onlineRepIds,
      hasOnlineTeam: onlineRepIds.length > 0,
      isOnlineRep: (id: string | null | undefined) => Boolean(id) && idSet.has(String(id)),
      limitedInbox: Boolean(data?.limitedInbox),
    };
  }, [data]);
}
