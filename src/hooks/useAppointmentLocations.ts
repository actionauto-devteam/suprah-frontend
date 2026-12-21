import { useQuery } from "@tanstack/react-query"
import { apiClient } from "@/lib/api-client"
import { readAppointmentLocations } from "@/lib/appointment-place"
import { useAuth } from "@/providers/AuthProvider"

/** The stores (with their Online booking address) and whether Suprah Meet rooms can be made (2026-12-11). */
export function useAppointmentLocations(enabled: boolean) {
  const { getToken, isLoaded, isSignedIn } = useAuth()
  return useQuery({
    queryKey: ["appointment-locations"],
    queryFn: async () => {
      const token = await getToken()
      const response = await apiClient.get("/api/crm/calendar/appointment-locations", {
        headers: { Authorization: `Bearer ${token}` },
      })
      return readAppointmentLocations(response.data)
    },
    enabled: enabled && isLoaded && Boolean(isSignedIn),
    staleTime: 60_000,
    retry: 1,
  })
}
