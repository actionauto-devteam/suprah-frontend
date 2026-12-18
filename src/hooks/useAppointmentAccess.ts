import { useQuery } from "@tanstack/react-query"
import { apiClient } from "@/lib/api-client"
import { useAuth } from "@/providers/AuthProvider"

export interface AppointmentAccess {
  /** Edit it, or mark it Completed or No-show. */
  canChange: boolean
  canCancel: boolean
  /** Delete it for good. */
  canRemove: boolean
}

/**
 * What the signed-in staff member may do with an appointment: everyone can
 * change and cancel a customer's appointment (2026-12-19); deleting it is for
 * the person who booked it, the person it's assigned to, and managers. The
 * server makes the decision, and checks it again on every change.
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
      return { canChange: data?.canChange === true, canCancel: data?.canCancel === true, canRemove: data?.canRemove === true }
    },
    enabled: enabled && Boolean(appointmentId) && isLoaded && Boolean(isSignedIn),
    // Someone may have just been assigned, so ask again each time the window opens.
    staleTime: 0,
    retry: 1,
  })
}
