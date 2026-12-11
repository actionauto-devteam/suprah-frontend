import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/AuthProvider";

export interface CannedReply {
  _id: string;
  organizationId: string;
  title: string;
  body: string;
  category?: string;
  createdBy: string;
  isShared: boolean;
  sharedWithTeam?: boolean;
  mine?: boolean;
  canEdit?: boolean;
  /** The maker, a manager, an admin, or staff with Finance access for team templates (2026-12-11). */
  canDelete?: boolean;
  /** The name of the person who added it (2026-12-11); null when that account is gone. */
  createdByName?: string | null;
  /** Who last edited it and when (2026-12-11); empty until someone edits it. */
  lastEditedAt?: string | null;
  lastEditedByName?: string | null;
  lastEditedByYou?: boolean;
  usageCount: number;
  sortOrder?: number;
  /** Pinned by the person viewing, so it shows as a button above the lead message box. */
  pinned?: boolean;
  pinnedAt?: string | null;
  /** How often the person viewing used it (the list comes with their most used first). */
  myUsageCount?: number;
  createdAt: string;
  updatedAt: string;
}

export type CannedReplyScope = "mine" | "all";

export function cannedReplyList(data: unknown): CannedReply[] {
  const inner = (data as { data?: unknown } | null)?.data ?? data;
  return Array.isArray(inner) ? (inner as CannedReply[]) : [];
}

export const useCannedReplies = (options: { scope?: CannedReplyScope } = {}) => {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();
  const userKey = userId || "signed-out";
  const scope: CannedReplyScope = options.scope === "all" ? "all" : "mine";

  const getAuthHeaders = async () => {
    const token = await getToken();
    return { headers: { Authorization: `Bearer ${token}` } };
  };

  const { data, isLoading } = useQuery({
    queryKey: ["canned-replies", userKey, scope],

    queryFn: async () => {
      const headers = await getAuthHeaders();
      const url = scope === "all" ? "/api/crm/canned-replies?scope=all" : "/api/crm/canned-replies";
      const response = await apiClient.get(url, headers);
      return cannedReplyList(response.data);
    },

    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const { data: access } = useQuery({
    queryKey: ["canned-replies-access", userKey],

    queryFn: async () => {
      const headers = await getAuthHeaders();
      const response = await apiClient.get("/api/crm/canned-replies/access", headers);
      const resData = response.data?.data || response.data;
      return { canShareWithTeam: resData?.canShareWithTeam === true, canSeeAllReplies: resData?.canSeeAllReplies === true };
    },

    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["canned-replies"] });

  const createMutation = useMutation({
    mutationFn: async (payload: { title: string; body: string; category?: string; sharedWithTeam?: boolean }) => {
      const headers = await getAuthHeaders();
      const response = await apiClient.post("/api/crm/canned-replies", payload, headers);
      return response.data;
    },
    onSuccess: invalidate,
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      ...changes
    }: {
      id: string;
      title?: string;
      body?: string;
      category?: string;
      sharedWithTeam?: boolean;
    }) => {
      const headers = await getAuthHeaders();
      const response = await apiClient.patch(`/api/crm/canned-replies/${id}`, changes, headers);
      return response.data;
    },
    onSuccess: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const headers = await getAuthHeaders();
      const response = await apiClient.delete(`/api/crm/canned-replies/${id}`, headers);
      return response.data;
    },
    onSuccess: invalidate,
  });

  const pinMutation = useMutation({
    mutationFn: async ({ id, pinned }: { id: string; pinned: boolean }) => {
      const headers = await getAuthHeaders();
      const response = await apiClient.put(`/api/crm/canned-replies/${id}/pin`, { pinned }, headers);
      return response.data;
    },
    onSuccess: invalidate,
  });

  const recordUsage = (id: string) => {
    void getAuthHeaders().then((headers) =>
      apiClient.post(`/api/crm/canned-replies/${id}/use`, {}, headers).catch(() => {}),
    );
  };

  return {
    replies: data || [],
    isLoading,
    canShareWithTeam: access?.canShareWithTeam === true,
    canSeeAllReplies: access?.canSeeAllReplies === true,

    createReply: createMutation.mutateAsync,
    isCreating: createMutation.isPending,

    updateReply: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,

    deleteReply: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,

    setPinned: pinMutation.mutateAsync,
    isPinning: pinMutation.isPending,

    recordUsage,
  };
};
