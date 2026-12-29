"use client"

/**
 * Appointments page → "Send my appointments to Google Calendar" (2026-12-28).
 * Shown only to someone whose Google Calendar is connected. It sends the
 * appointments they booked, from 3 months back on (all but cancelled ones,
 * 2026-12-29), that Google doesn't have yet; the
 * server decides which ones, from the sign-in alone. Connecting sends them by
 * itself too (2026-12-29); this is for any left over.
 */
import * as React from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import { AlertCircle, CalendarArrowUp, CheckCircle2, Info, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { apiClient } from "@/lib/api-client"
import { GOOGLE_CALENDAR_CHANGED, readSendResult, sendResultText, sendResultTone } from "@/lib/appointment-google-send"
import { userErrorMessage } from "@/lib/user-error"
import { cn } from "@/lib/utils"

/** Shared with nothing else: whether this person's Google Calendar is connected. */
export const GOOGLE_CONNECTED_QUERY_KEY = ["appointments-google-connected"] as const

const TONE_STYLE = {
  done: { icon: CheckCircle2, className: "text-emerald-700 dark:text-emerald-400" },
  problem: { icon: AlertCircle, className: "text-destructive" },
  info: { icon: Info, className: "text-muted-foreground" },
} as const

export function AppointmentGoogleSend({
  getAuthHeaders,
  className,
}: {
  getAuthHeaders: () => Promise<{ headers: Record<string, string> }>
  className?: string
}) {
  const hintId = React.useId()
  // Checked again when someone comes back to the tab, e.g. after connecting in Google's window.
  const { data: connected = false, refetch } = useQuery({
    queryKey: GOOGLE_CONNECTED_QUERY_KEY,
    queryFn: async () => {
      const response = await apiClient.get("/api/crm/calendar/status", await getAuthHeaders())
      const data = response.data?.data ?? response.data
      return Boolean(data?.connected)
    },
    staleTime: 10_000,
    refetchOnWindowFocus: true,
    retry: false,
  })
  // Google's sign-in window on a computer leaves this tab in view: the page only
  // gets its focus back when that window closes, so it's checked again then.
  React.useEffect(() => {
    if (connected) return
    const checkAgain = () => void refetch()
    window.addEventListener("focus", checkAgain)
    return () => window.removeEventListener("focus", checkAgain)
  }, [connected, refetch])
  const send = useMutation({
    mutationFn: async () => {
      // The server stops starting new ones after 20 seconds; this waits long enough for its answer.
      const response = await apiClient.post("/api/crm/calendar/appointments/send-to-google", {}, { ...(await getAuthHeaders()), timeout: 60_000 })
      return readSendResult(response.data)
    },
    // Disconnected meanwhile, for example: the button goes away with the next check.
    onError: () => void refetch(),
  })
  // Disconnect on this page hides it at once, without the last answer (2026-12-29).
  const { reset } = send
  React.useEffect(() => {
    const disconnected = () => { reset(); void refetch() }
    window.addEventListener(GOOGLE_CALENDAR_CHANGED, disconnected)
    return () => window.removeEventListener(GOOGLE_CALENDAR_CHANGED, disconnected)
  }, [reset, refetch])

  const answer = send.isError
    ? { text: userErrorMessage(send.error, "send your appointments to Google Calendar"), tone: "problem" as const }
    : send.data
      ? { text: sendResultText(send.data), tone: sendResultTone(send.data) }
      : null
  if (!connected && !answer) return null
  const Tone = answer ? TONE_STYLE[answer.tone].icon : null

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {connected && (
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-auto min-h-11 max-w-full gap-1.5 whitespace-normal py-2 text-left sm:min-h-9"
            onClick={() => send.mutate()}
            disabled={send.isPending}
            aria-busy={send.isPending || undefined}
            aria-describedby={hintId}
          >
            {send.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <CalendarArrowUp className="size-4" aria-hidden />}
            {send.isPending ? "Sending to Google Calendar…" : "Send my appointments to Google Calendar"}
          </Button>
          <p id={hintId} className="min-w-0 flex-1 basis-56 text-xs text-muted-foreground [overflow-wrap:anywhere]">
            Connecting sends the appointments you booked from the last 3 months on, all but cancelled ones; this adds any that are missing. Nobody gets an invitation.
            Moving or deleting one in Google Calendar also moves or cancels it here, and the customer isn&apos;t messaged. A Completed or No-show one stays as it is here.
          </p>
        </div>
      )}
      <p aria-live="polite" className={cn("min-w-0 text-sm [overflow-wrap:anywhere]", answer ? "flex items-start gap-1.5" : "sr-only", answer && TONE_STYLE[answer.tone].className)}>
        {Tone && <Tone className="mt-0.5 size-4 shrink-0" aria-hidden />}
        {answer?.text}
      </p>
    </div>
  )
}
