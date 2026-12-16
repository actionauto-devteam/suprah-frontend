import { useQuery } from "@tanstack/react-query"
import { apiClient } from "@/lib/api-client"
import { useAuth } from "@/providers/AuthProvider"

export interface AppointmentAccess {
  /** Edit it, or mark it Completed or No-show. */
  canChange: boolean
  /** Cancel or delete it. */
  canRemove: boolean
}

/**
 * What the signed-in staff member may do with an appointment (2026-12-15): the
 * person who booked it, the person it's assigned to, and managers can change
 * it; everyone else can only look. The server makes the decision, and checks
 * it again on every change.
 */
export function useAppointmentAccess(appointmentId: string | null | undefined, enabled: boolean) {
  const { getToken, isLoaded, isSignedIn } = useAuth()
  return useQuery({
    queryKey: ["appointment-access", appointmentId],
    queryFn: async (): Promise<AppointmentAccess> => {
      const token = await getToken()
      const response = await apiClient.get(`/api/crm/calendar/appointments/${encodeURIComponent(String(appointmentId))}/access`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = response.data?.data
      return { canChange: data?.canChange === true, canRemove: data?.canRemove === true }
    },
    enabled: enabled && Boolean(appointmentId) && isLoaded && Boolean(isSignedIn),
    // Someone may have just been assigned, so ask again each time the window opens.
    staleTime: 0,
    retry: 1,
  })
}
