import * as React from "react";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/AuthProvider";

const ASSISTANT_SENDERS_QUERY_KEY = ["crm", "assistant-senders"] as const;

interface AssistantSendersData {
  ids: string[];
  emails: string[];
}

const emailKey = (value: unknown): string => String(value ?? "").trim().toLowerCase();

export function useAssistantSenders(): (sentBy: unknown) => boolean {
  const { getToken, isLoaded, isSignedIn, orgId, userId } = useAuth();
  const query = useQuery<AssistantSendersData>({
    queryKey: [...ASSISTANT_SENDERS_QUERY_KEY, orgId || "", userId || ""],
    queryFn: async () => {
      const token = await getToken();
      const res = await apiClient.get("/api/crm/users/assistants", { headers: { Authorization: `Bearer ${token}` } });
      const data = res.data?.data || {};
      return {
        ids: Array.isArray(data.ids) ? data.ids.map(String) : [],
        emails: Array.isArray(data.emails) ? data.emails.map(emailKey).filter(Boolean) : [],
      };
    },
    enabled: Boolean(isLoaded && isSignedIn),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
  const data = query.data;
  return React.useMemo(() => {
    const ids = new Set(data?.ids || []);
    const emails = new Set(data?.emails || []);
    return (sentBy: unknown) => {
      if (!sentBy || typeof sentBy !== "object") return false;
      const { userId: senderId, email } = sentBy as { userId?: unknown; email?: unknown };
      if (senderId != null && ids.has(String(senderId))) return true;
      const key = emailKey(email);
      return Boolean(key && emails.has(key));
    };
  }, [data]);
}

export function refreshAssistantSenders(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: ASSISTANT_SENDERS_QUERY_KEY });
}
