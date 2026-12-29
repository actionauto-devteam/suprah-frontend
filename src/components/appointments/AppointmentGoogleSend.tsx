"use client"

/**
 * Appointments page → "Send my appointments to Google Calendar" (2026-12-28).
 * Shown only to someone whose Google Calendar is connected. It sends the
 * appointments they booked, from 3 months back on (all but cancelled ones,
 * 2026-12-29), that Google doesn't have yet; the
 * server decides which ones, from the sign-in alone. Connecting sends them by
 * itself too (2026-12-29); this is for any left over.
 * It sits beside Sync Calendar in the header; its note shows on hover or
 * keyboard focus, and each answer is a pop-up message (2026-12-30).
 */
import * as React from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import { CalendarArrowUp, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { apiClient } from "@/lib/api-client"
import { GOOGLE_CALENDAR_CHANGED, readSendResult, sendResultText, sendResultTone, type SendResultTone } from "@/lib/appointment-google-send"
import { toast } from "@/lib/readable-toast"
import { userErrorMessage } from "@/lib/user-error"
import { cn } from "@/lib/utils"

/** Shared with nothing else: whether this person's Google Calendar is connected. */
export const GOOGLE_CONNECTED_QUERY_KEY = ["appointments-google-connected"] as const

/** One id, so a new answer replaces the last one. */
const SEND_TOAST_ID = "appointments-google-send"

const SHOW_ANSWER: Record<SendResultTone, (text: string) => void> = {
  done: text => void toast.success(text, { id: SEND_TOAST_ID }),
  problem: text => void toast.error(text, { id: SEND_TOAST_ID }),
  info: text => void toast.info(text, { id: SEND_TOAST_ID }),
}

export function AppointmentGoogleSend({
  getAuthHeaders,
  compact = false,
  className,
}: {
  getAuthHeaders: () => Promise<{ headers: Record<string, string> }>
  /** In a header row: only the icon below 1024 px, "Send to Google" up to 1536 px, then the full words. */
  compact?: boolean
  className?: string
}) {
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
  // The answers are set here, not on the press, so they still show if the
  // button goes away meanwhile (full screen switched, or disconnected).
  const send = useMutation({
    mutationFn: async () => {
      // The server stops starting new ones after 20 seconds; this waits long enough for its answer.
      const response = await apiClient.post("/api/crm/calendar/appointments/send-to-google", {}, { ...(await getAuthHeaders()), timeout: 60_000 })
      return readSendResult(response.data)
    },
    onSuccess: result => SHOW_ANSWER[sendResultTone(result)](sendResultText(result)),
    onError: error => {
      SHOW_ANSWER.problem(userErrorMessage(error, "send your appointments to Google Calendar"))
      // Disconnected meanwhile, for example: the button goes away with the next check.
      void refetch()
    },
  })
  // Disconnect on this page hides it at once, and takes its last answer away (2026-12-29).
  React.useEffect(() => {
    const disconnected = () => { toast.dismiss(SEND_TOAST_ID); void refetch() }
    window.addEventListener(GOOGLE_CALENDAR_CHANGED, disconnected)
    return () => window.removeEventListener(GOOGLE_CALENDAR_CHANGED, disconnected)
  }, [refetch])

  if (!connected) return null

  // In a header the words fit only from 1024 px; below that screen readers still get them.
  const label = compact
    ? send.isPending
      ? <span className="sr-only lg:not-sr-only">Sending<span className="hidden 2xl:inline"> to Google Calendar</span>…</span>
      : <span className="sr-only lg:not-sr-only">Send<span className="hidden 2xl:inline"> my appointments</span> to Google<span className="hidden 2xl:inline"> Calendar</span></span>
    : <span>{send.isPending ? "Sending to Google Calendar…" : "Send my appointments to Google Calendar"}</span>

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn("gap-1.5", compact ? "px-2.5 lg:px-4" : "px-3 sm:px-4", className)}
          onClick={() => send.mutate()}
          disabled={send.isPending}
          aria-busy={send.isPending || undefined}
        >
          {send.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <CalendarArrowUp className="size-4" aria-hidden />}
          {label}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6} collisionPadding={8} className="max-w-xs text-left [overflow-wrap:anywhere]">
        Connecting sends the appointments you booked from the last 3 months on, all but cancelled ones; this adds any that are missing. Nobody gets an invitation.
        Moving or deleting one in Google Calendar also moves or cancels it here, and the customer isn&apos;t messaged. A Completed or No-show one stays as it is here.
      </TooltipContent>
    </Tooltip>
  )
}
