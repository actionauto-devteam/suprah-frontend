"use client"

import * as React from "react"
import { toast } from "sonner"
import { AlertCircle, CheckCircle2, ClipboardCheck, Loader2, UserX } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { apiClient } from "@/lib/api-client"
import { FOLLOW_UP_DAYS } from "@/lib/appointment-follow-up"
import { silentCloseFields } from "@/lib/appointment-pay-period"
import { useAuth } from "@/providers/AuthProvider"

/**
 * Appointments page → Follow up (2026-12-12): appointments that ended in the
 * last 30 days but were never marked Completed or No-show. Marking one here
 * works like the appointment's own screen (outcome notes are required) and
 * moves it to History.
 */

type Outcome = "completed" | "no-show"

const MESSAGES_OFF_HINT = "Messages to this customer are off for this appointment, so nothing goes out."

const OUTCOMES: Record<Outcome, { label: string; done: string; hint: string }> = {
  completed: {
    label: "Completed",
    done: "Marked completed",
    hint: "If review requests are turned on, the customer gets one about an hour after you save.",
  },
  "no-show": {
    label: "No-show",
    done: "Marked no-show",
    hint: "If it was in the last 3 days, the customer may get a text to book a new time.",
  },
}

type FollowUpItem = {
  _id?: unknown
  startTime?: unknown
  /** Automatic messages to the customer are off for this one (2026-12-19). */
  customerMessagesOff?: unknown
}

function requestMessage(error: unknown): string | null {
  const message = (error as { response?: { data?: { message?: unknown } } } | null)?.response?.data?.message
  return typeof message === "string" && message.trim() ? message.trim() : null
}

function OutcomeActions({ appointmentId, startTime, messagesOff, onMarked }: { appointmentId: string; startTime?: unknown; messagesOff: boolean; onMarked: () => Promise<unknown> | void }) {
  const { getToken } = useAuth()
  const [outcome, setOutcome] = React.useState<Outcome | null>(null)
  const [notes, setNotes] = React.useState("")
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const notesRef = React.useRef<HTMLTextAreaElement>(null)
  const ids = {
    form: `follow-up-form-${appointmentId}`,
    notes: `follow-up-notes-${appointmentId}`,
    hint: `follow-up-hint-${appointmentId}`,
  }

  React.useEffect(() => {
    if (outcome) notesRef.current?.focus()
  }, [outcome])

  const pick = (next: Outcome) => {
    setOutcome((current) => (current === next ? null : next))
    setError(null)
  }

  const save = async () => {
    if (!outcome || saving) return
    const outcomeNotes = notes.trim()
    if (!outcomeNotes) {
      setError(`Outcome notes are required when marking as ${OUTCOMES[outcome].label.toLowerCase()}.`)
      notesRef.current?.focus()
      return
    }
    setSaving(true)
    setError(null)
    try {
      const token = await getToken()
      await apiClient.post(
        `/api/crm/calendar/appointments/${encodeURIComponent(appointmentId)}/status`,
        { status: outcome, outcomeNotes, ...silentCloseFields(outcome, startTime) },
        { headers: { Authorization: `Bearer ${token}` } },
      )
      toast.success(OUTCOMES[outcome].done)
      setOutcome(null)
      setNotes("")
      await onMarked()
    } catch (err) {
      setError(requestMessage(err) || "Couldn't save. Check your connection and try again.")
      // Someone else may have changed it; show the latest list.
      if ((err as { response?: { status?: number } } | null)?.response?.status === 409) void onMarked()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-xl border border-dashed bg-muted/20 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">How did it go?</span>
        {(Object.keys(OUTCOMES) as Outcome[]).map((key) => (
          <Button
            key={key}
            type="button"
            size="sm"
            variant={outcome === key ? "default" : "outline"}
            className="h-11 gap-1.5 sm:h-9"
            aria-pressed={outcome === key}
            aria-expanded={outcome === key}
            aria-controls={ids.form}
            disabled={saving}
            onClick={() => pick(key)}
          >
            {key === "completed" ? <CheckCircle2 className="size-4" /> : <UserX className="size-4" />}
            {OUTCOMES[key].label}
          </Button>
        ))}
      </div>

      {outcome && (
        <div id={ids.form} className="mt-3 space-y-2">
          <Label htmlFor={ids.notes} className="text-xs font-semibold">
            Outcome notes<span className="ml-0.5 text-destructive">*</span>
          </Label>
          <Textarea
            ref={notesRef}
            id={ids.notes}
            rows={3}
            value={notes}
            placeholder="What was the result of this appointment?"
            aria-describedby={ids.hint}
            aria-invalid={Boolean(error)}
            className="resize-none text-base sm:text-sm"
            onChange={(event) => {
              setNotes(event.target.value)
              if (error) setError(null)
            }}
          />
          <p id={ids.hint} className="text-xs text-muted-foreground">{messagesOff ? MESSAGES_OFF_HINT : OUTCOMES[outcome].hint}</p>
          {error && (
            <p role="alert" className="flex items-start gap-1.5 text-xs text-destructive break-words">
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
              <span className="min-w-0">{error}</span>
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              className="h-11 sm:h-9"
              disabled={saving}
              onClick={() => {
                setOutcome(null)
                setError(null)
              }}
            >
              Cancel
            </Button>
            <Button type="button" className="h-11 gap-1.5 sm:h-9" disabled={saving} onClick={save}>
              {saving ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Saving…
                </>
              ) : (
                `Mark ${OUTCOMES[outcome].label.toLowerCase()}`
              )}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

/** A list that couldn't load: say so and offer Try again, never show it as empty (2026-12-14). */
export function AppointmentsLoadFailed({
  message,
  onRetry,
  retrying = false,
  compact = false,
}: {
  message: string
  onRetry: () => void
  retrying?: boolean
  compact?: boolean
}) {
  return (
    <div
      role="alert"
      className={`flex flex-col items-center gap-3 rounded-2xl border border-dashed bg-muted/20 px-4 text-center ${compact ? "py-4" : "py-12"}`}
    >
      <AlertCircle className="size-5 text-destructive" />
      <p className="text-sm font-semibold [overflow-wrap:anywhere]">{message}</p>
      <Button type="button" variant="outline" className="h-11 gap-1.5 sm:h-9" onClick={onRetry} disabled={retrying}>
        {retrying ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Trying again…
          </>
        ) : (
          "Try again"
        )}
      </Button>
    </div>
  )
}

export function FollowUpPanel<T extends FollowUpItem>({
  appointments,
  loading,
  failed,
  onRetry,
  retrying = false,
  loadingView,
  renderCard,
  onMarked,
  emptyView,
}: {
  appointments: T[]
  loading: boolean
  failed: boolean
  onRetry: () => void
  retrying?: boolean
  loadingView: React.ReactNode
  renderCard: (appointment: T) => React.ReactNode
  onMarked: () => Promise<unknown> | void
  /** In place of "Nothing to follow up", for example when a search hides them all (2026-12-15). */
  emptyView?: React.ReactNode
}) {
  return (
    <div className="space-y-3">
      <div className="pb-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold">Follow up</h2>
          {appointments.length > 0 && (
            <Badge variant="secondary" className="h-5 rounded-full px-2 text-xs tabular-nums">
              {appointments.length}
            </Badge>
          )}
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Appointments from the last {FOLLOW_UP_DAYS}{" "}days that have ended but aren&apos;t marked Completed or No-show yet.
          Mark each one so it moves to History.
        </p>
      </div>

      {loading ? (
        loadingView
      ) : failed ? (
        <AppointmentsLoadFailed message="Couldn't load the appointments." onRetry={onRetry} retrying={retrying} />
      ) : appointments.length === 0 && emptyView ? (
        emptyView
      ) : appointments.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed bg-muted/20 px-4 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted">
            <ClipboardCheck className="h-5 w-5 text-muted-foreground" />
          </div>
          <div>
            <p className="text-sm font-semibold">Nothing to follow up</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Every appointment from the last {FOLLOW_UP_DAYS} days is marked.
            </p>
          </div>
        </div>
      ) : (
        appointments.map((appointment) => {
          const id = String(appointment._id ?? "")
          return (
            <div key={id} className="space-y-2">
              {renderCard(appointment)}
              {id && <OutcomeActions appointmentId={id} startTime={appointment.startTime} messagesOff={appointment.customerMessagesOff === true} onMarked={onMarked} />}
            </div>
          )
        })
      )}
    </div>
  )
}
