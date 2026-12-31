"use client"

import { useQuery } from "@tanstack/react-query"
import { getMembershipCard } from "@/lib/api/customer-launch"
import { isLaunchApiMissing, type MembershipCardToken } from "@/lib/customer-launch"

export const MEMBERSHIP_CARD_QUERY_KEY = ["membership", "card"]

export function useMembershipCard(enabled = true) {
  return useQuery<MembershipCardToken | null>({
    queryKey: MEMBERSHIP_CARD_QUERY_KEY,
    queryFn: async () => {
      try {
        return await getMembershipCard()
      } catch (error) {
        if (isLaunchApiMissing(error)) return null
        throw error
      }
    },
    enabled,
    staleTime: 1000 * 60 * 10,
    retry: 0,
  })
}
