import { useQuery } from "@tanstack/react-query"
import { apiClient } from "@/lib/api-client"
import { readAppointmentCars } from "@/lib/appointment-cars"
import { useAuth } from "@/providers/AuthProvider"

/** An appointment's cars with a photo, price and where each one is for that visit (2026-12-15). */
export function useAppointmentCars(appointmentId: string | null | undefined, enabled: boolean) {
  const { getToken, isLoaded, isSignedIn } = useAuth()
  return useQuery({
    queryKey: ["appointment-cars", appointmentId],
    queryFn: async () => {
      const token = await getToken()
      const response = await apiClient.get(`/api/crm/calendar/appointments/${encodeURIComponent(String(appointmentId))}/cars`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      return readAppointmentCars(response.data)
    },
    enabled: enabled && Boolean(appointmentId) && isLoaded && Boolean(isSignedIn),
    // Someone else may have just changed them, so ask again each time the window opens.
    staleTime: 0,
    // Not while someone is changing them, though.
    refetchOnWindowFocus: false,
    retry: 1,
  })
}
