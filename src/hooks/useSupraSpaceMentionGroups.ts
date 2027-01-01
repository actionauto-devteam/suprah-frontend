'use client';

import * as React from 'react';
import { apiClient } from '@/lib/api-client';
import {
  SUPRA_SPACE_MENTION_GROUPS_PATH,
  normalizeMentionGroup,
  unwrapMentionGroupsPayload,
  type SupraSpaceMentionGroup,
} from '@/lib/supraspace-mention-groups';

function authHeaders(token?: string | null) {
  const resolved = token || (typeof window !== 'undefined' ? localStorage.getItem('crm_token') : null);
  return resolved ? { headers: { Authorization: `Bearer ${resolved}` } } : undefined;
}

export function useSupraSpaceMentionGroups(token?: string | null) {
  const [groups, setGroups] = React.useState<SupraSpaceMentionGroup[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [unavailable, setUnavailable] = React.useState(false);

  const refresh = React.useCallback(async () => {
    const headers = authHeaders(token);
    if (!headers) return;
    setLoading(true);
    try {
      const response = await apiClient.get(SUPRA_SPACE_MENTION_GROUPS_PATH, headers);
      setGroups(unwrapMentionGroupsPayload(response.data));
      setError(null);
      setUnavailable(false);
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404) {
        setGroups([]);
        setUnavailable(true);
        setError(null);
      } else {
        setError('Could not load mention groups.');
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const createGroup = React.useCallback(async (payload: { name: string; handle?: string; description?: string; memberIds: string[] }) => {
    const headers = authHeaders(token);
    const response = await apiClient.post(SUPRA_SPACE_MENTION_GROUPS_PATH, payload, headers);
    const created = normalizeMentionGroup(response.data?.data || response.data);
    await refresh();
    return created;
  }, [refresh, token]);

  const updateGroup = React.useCallback(async (id: string, payload: { name?: string; handle?: string; description?: string; memberIds?: string[] }) => {
    const headers = authHeaders(token);
    const response = await apiClient.patch(`${SUPRA_SPACE_MENTION_GROUPS_PATH}/${id}`, payload, headers);
    const updated = normalizeMentionGroup(response.data?.data || response.data);
    await refresh();
    return updated;
  }, [refresh, token]);

  const deleteGroup = React.useCallback(async (id: string) => {
    const headers = authHeaders(token);
    await apiClient.delete(`${SUPRA_SPACE_MENTION_GROUPS_PATH}/${id}`, headers);
    await refresh();
  }, [refresh, token]);

  return { groups, loading, error, unavailable, refresh, createGroup, updateGroup, deleteGroup };
}
