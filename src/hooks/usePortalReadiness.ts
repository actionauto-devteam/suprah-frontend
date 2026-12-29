"use client"

import { useQuery } from "@tanstack/react-query"
import { getPortalSections } from "@/lib/api/customer-launch"
import type { PortalReadiness } from "@/lib/customer-launch"

export const PORTAL_READINESS_QUERY_KEY = ["customer-portal-sections"]

export function usePortalReadiness() {
  return useQuery<PortalReadiness | null>({
    queryKey: PORTAL_READINESS_QUERY_KEY,
    queryFn: async () => {
      try {
        return await getPortalSections()
      } catch {
        // Backend not deployed yet: keep the current in-development behavior.
        return null
      }
    },
    staleTime: 1000 * 60 * 5,
    retry: 0,
  })
}
