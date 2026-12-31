"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Calendar, Car, Clock, MapPin, Users, Video, Phone, Mail,
  Edit2, Save, X, Trash2, Ban, CheckCircle, AlertCircle, Eye,
  Link as LinkIcon, RefreshCw, History, UserRound, MessageSquare,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTeamMembers } from "@/hooks/useTeamPulse"

const NO_SALESPERSON = "none"
// Dropdowns fill their field and wrap a long name inside it instead of running past the edge (2026-12-15).
const FIELD_SELECT_FIT = "w-full min-h-9 data-[size=default]:h-auto whitespace-normal text-left [overflow-wrap:anywhere] *:data-[slot=select-value]:line-clamp-none *:data-[slot=select-value]:min-w-0"
const HISTORY_LABEL: Record<string, string> = {
  created: "Booked",
  updated: "Changed",
  cancelled: "Cancelled",
  status: "Status changed",
  deleted: "Deleted",
}
import { Appointment, AppointmentSmsNotice, AppointmentSmsNoticeStatus } from "@/types/appointment"
import { fmtLongDateMDT, fmtTimeMDT, fmtLongDateTimeMDT, mdtCalendarDate, mdtTimePickerSeed, mdtWallTimeToUtc } from "@/lib/timezone"
import { useAuth, useUser } from "@/providers/AuthProvider"
import { apiClient } from "@/lib/api-client"
import { readableDescription } from "@/lib/appointment-description"
import { DatePicker } from "@/components/ui/date-picker"
import { TimePicker } from "@/components/ui/time-picker"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { UserSearch } from "@/components/UserSearch"
import { GuestEmailInput } from "@/components/GuestEmailInput"
import { appointmentEnd, doubleBookingText, isDoubleBooking, isStartOnly } from "@/lib/appointment-times"
import { useAppointmentAccess } from "@/hooks/useAppointmentAccess"
import { useAppointmentPolling } from "@/hooks/useAppointmentPolling"
import { useAppointmentCars } from "@/hooks/useAppointmentCars"
import { useAppointmentLocations } from "@/hooks/useAppointmentLocations"
import { useNotifications } from "@/context/NotificationContext"
import { cn } from "@/lib/utils"
import { useAlert } from "@/components/AlertDialog"
import { AppointmentActivitySection } from "@/components/appointments/AppointmentActivitySection"
import { AppointmentCarsSection } from "@/components/appointments/AppointmentCarsSection"
import { EditClashNotice } from "@/components/appointments/EditClashNotice"
import { AppointmentPlaceField, CustomerNote } from "@/components/appointments/AppointmentPlaceField"
import { CustomerMessagesField } from "@/components/appointments/CustomerMessagesField"
import { carChanges, type AppointmentCarDetail } from "@/lib/appointment-cars"
import {
  MEET_ROOM, NO_LOCATION, OTHER_LOCATION,
  backOnNote, editPlacePayload, newAddressNote, placeChanged, savedPlace, storeAddressText, storeCodeOf,
  type AppointmentPlace,
} from "@/lib/appointment-place"
import { appointmentLeadLink } from "@/lib/appointment-lead-link"
import { editMessageFields } from "@/lib/appointment-messages"
import { changedDetails, deletedText, keptEdits, lastSeenChange, readEditClashes, type EditClash } from "@/lib/appointment-edit"
import { silentCloseFields } from "@/lib/appointment-pay-period"
import {
  getAppointmentStatusStyle,
  getEntryTypeStyle,
  GUEST_STATUS_CONFIG,
} from "@/lib/appointmentStatus"

// ─── Types ────────────────────────────────────────────────────────────────────

interface AppointmentDetailsModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  appointment: Appointment | null
  // All handlers are optional — when absent the modal is read-only (e.g. dashboard)
  onUpdate?: (id: string, data: any) => Promise<Partial<Appointment> | void>
  onCancel?: (id: string, options?: { textCustomer?: boolean }) => Promise<void>
  onDelete?: (id: string) => Promise<void>
}

// ─── Style helpers ────────────────────────────────────────────────────────────

const GUEST_STATUS_STYLE: Record<string, string> = {
  accepted: GUEST_STATUS_CONFIG.accepted.badge,
  declined: GUEST_STATUS_CONFIG.declined.badge,
  pending: GUEST_STATUS_CONFIG.pending.badge,
}

function getStatusBadge(status: string) {
  return getAppointmentStatusStyle(status).badge
}

function getEntryBadge(type: string) {
  return getEntryTypeStyle(type).badge
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

// Appointment records can arrive from more than one endpoint. Most detail
// queries return populated participant objects, while older/customer-booking
// responses may still contain raw ObjectId strings. Normalize both shapes so
// the details modal remains safe during rolling frontend/backend deployments.
function getParticipantId(participant: any): string {
  if (participant == null) return ""
  if (typeof participant === "string" || typeof participant === "number") {
    return String(participant)
  }

  const rawId = participant._id ?? participant.id
  if (rawId == null) return ""
  if (typeof rawId === "string" || typeof rawId === "number") return String(rawId)
  if (typeof rawId?.toString === "function") {
    const value = rawId.toString()
    return value === "[object Object]" ? "" : value
  }
  return ""
}

function getParticipantEmail(participant: any): string {
  return typeof participant === "object" && participant?.email
    ? String(participant.email)
    : ""
}

function getParticipantName(participant: any): string {
  if (typeof participant !== "object" || participant == null) return "Participant"
  return participant.fullName || participant.name || participant.email || "Participant"
}

const SMS_SENDING_STALE_MS = 10 * 60 * 1000

function textProblemAdvice(reason?: string | null): string {
  if (reason && /Do Not Contact/i.test(reason)) return "Don't call or message this customer unless an admin removes Do Not Contact."
  if (reason && /couldn't confirm this customer can be contacted/i.test(reason)) return "Check the lead before contacting this customer."
  return "Call the customer or use another way they have agreed to be contacted."
}

function currentSmsNotice(notice: AppointmentSmsNotice | undefined, startTime: string | undefined): AppointmentSmsNotice | null {
  if (!notice?.forStartTime || !startTime) return null
  if (new Date(notice.forStartTime).getTime() !== new Date(startTime).getTime()) return null
  const stale = notice.status === "sending" && notice.updatedAt && Date.now() - new Date(notice.updatedAt).getTime() > SMS_SENDING_STALE_MS
  return stale ? { ...notice, status: "unknown", reason: notice.reason || "We couldn't confirm whether this text went out." } : notice
}

const RESCHEDULE_TEXT_PROBLEMS: Partial<Record<AppointmentSmsNoticeStatus, string>> = {
  not_sent: "Customer was not texted about the new time",
  failed:   "The text about the new time could not be sent",
  unknown:  "We couldn't confirm the text about the new time went out",
}

const SMS_TEXT_PROGRESS: Partial<Record<AppointmentSmsNoticeStatus, string>> = {
  sending:   "sending…",
  accepted:  "sent to the carrier, delivery not confirmed yet",
  delivered: "delivered",
}

const REMINDER_TEXT_PROBLEMS: Partial<Record<AppointmentSmsNoticeStatus, string>> = {
  not_sent: "not sent",
  failed:   "could not be sent",
  unknown:  "may not have gone out",
}

function getLinkedLeadId(appointment: { leadId?: unknown } | null): string {
  const raw = appointment?.leadId
  if (!raw) return ""
  if (typeof raw === "string") return raw
  const id = (raw as { _id?: unknown })._id
  return id ? String(id) : ""
}

// ─── Editing ──────────────────────────────────────────────────────────────────

const getGuestEmail = (guest: unknown): string =>
  typeof guest === "string" ? guest : String((guest as { email?: unknown } | null)?.email || "")

/** An appointment as the edit form holds it. Location, vehicles and messages are kept apart. */
function formFrom(appointment: Appointment) {
  return {
    title:           appointment.title,
    description:     appointment.description || "",
    startDate:       mdtCalendarDate(appointment.startTime),
    startTime:       mdtTimePickerSeed(appointment.startTime),
    endDate:         mdtCalendarDate(appointment.endTime),
    endTime:         mdtTimePickerSeed(appointment.endTime),
    type:            appointment.type as string,
    // senior dev: custom type label for "other"
    customTypeDetails: (appointment as { customTypeDetails?: string }).customTypeDetails || "",
    status:          appointment.status as string,
    meetingLink:     appointment.meetingLink || "",
    notes:           appointment.notes || "",
    outcomeNotes:    appointment.outcomeNotes || "",
    salespersonId:   appointment.salesperson?.userId ? String(appointment.salesperson.userId) : "",
    participants:    (Array.isArray(appointment.participants) ? appointment.participants : []).map(getParticipantId).filter(Boolean),
    guestEmails:     (appointment.guestEmails || []).map(getGuestEmail).filter(Boolean),
  }
}

type EditForm = ReturnType<typeof formFrom>

interface SaveOptions {
  /** Save although this salesperson has another appointment then. */
  allowDoubleBooking?: boolean
  /** Set once "Cancel appointment?" was answered. */
  textCustomer?: boolean
  /** Set once a teammate's change was seen and mine was chosen. */
  seenHistoryId?: string
}

const sameList = (a: string[], b: string[]) => {
  const sorted = (list: string[]) => list.map((item) => item.toLowerCase()).sort().join(",")
  return sorted(a) === sorted(b)
}

// ─── Section wrapper ──────────────────────────────────────────────────────────

function Section({ title, icon, children }: {
  title: string
  icon?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">
        {icon && <span className="opacity-70">{icon}</span>}
        {title}
      </div>
      {children}
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export function AppointmentDetailsModal({
  open,
  onOpenChange,
  appointment: initialAppointment,
  onUpdate,
  onCancel,
  onDelete,
}: AppointmentDetailsModalProps) {
  const { user: currentUser } = useUser()
  const { getToken } = useAuth()
  const { fetchNotifications } = useNotifications()
  const { confirm, AlertComponent } = useAlert()
  const [appointment, setAppointment] = React.useState<Appointment | null>(initialAppointment)
  const [isEditing,    setIsEditing]    = React.useState(false)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [error,        setError]        = React.useState<string | null>(null)
  const errorBoxRef = React.useRef<HTMLDivElement>(null)
  const [editData,     setEditData]     = React.useState<EditForm>({} as EditForm)
  // A teammate changed the same detail first, and how to save mine instead (2026-12-22).
  const [clash,        setClash]        = React.useState<{ items: EditClash[]; retry: SaveOptions } | null>(null)
  // What was already answered, so "Save anyway" doesn't ask it again.
  const lastTryRef = React.useRef<SaveOptions>({})
  // Where it happens and its cars, once someone changes them; null means as saved (2026-12-15).
  const [placeDraft,   setPlaceDraft]   = React.useState<AppointmentPlace | null>(null)
  const [carDraft,     setCarDraft]     = React.useState<AppointmentCarDetail[] | null>(null)
  // Automatic messages about this appointment, and whether this one edit is told (2026-12-19).
  const [messagesOn,   setMessagesOn]   = React.useState(true)
  const [tellCustomer, setTellCustomer] = React.useState(true)
  const [cancelAsk,    setCancelAsk]    = React.useState(false)
  React.useEffect(() => {
    if (error || clash) errorBoxRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }, [error, clash])
  const [textOnCancel, setTextOnCancel] = React.useState(true)

  const handleAppointmentUpdate = React.useCallback((updated: Appointment) => {
    setAppointment(updated)
    fetchNotifications()
  }, [fetchNotifications])

  const handleAppointmentNotFound = React.useCallback(() => {
    // A 404 during live polling means this appointment no longer exists
    // (for example, it was just deleted here or by another user). Close the
    // stale details view instead of continuing to poll a deleted record.
    setAppointment(null)
    onOpenChange(false)
  }, [onOpenChange])

  useAppointmentPolling({
    appointmentId: appointment?._id || null,
    onUpdate: handleAppointmentUpdate,
    onNotFound: handleAppointmentNotFound,
    enabled: open && !isEditing,
    intervalMs: 10000,
  })

  React.useEffect(() => {
    if (initialAppointment) setAppointment(initialAppointment)
  }, [initialAppointment])

  // Its own cars, else the one on the customer's lead, with a photo, a price and where each one is (2026-12-15).
  const carsQuery = useAppointmentCars(appointment?._id, open)
  const locationsQuery = useAppointmentLocations(open && isEditing)

  const isRegisteredParticipant = React.useMemo(() => {
    if (!currentUser?.id || !Array.isArray(appointment?.participants)) return false
    const currentUserId    = String(currentUser.id)
    const currentUserEmail = currentUser.primaryEmailAddress?.emailAddress || currentUser.emailAddresses?.[0]?.emailAddress
    return appointment.participants.some((participant: any) => {
      const participantId    = getParticipantId(participant)
      const participantEmail = getParticipantEmail(participant)
      return (
        participantId === currentUserId ||
        (participantEmail && currentUserEmail && participantEmail.toLowerCase() === currentUserEmail.toLowerCase())
      )
    })
  }, [currentUser, appointment])

  const isCreator = React.useMemo(() => {
    if (!currentUser?.id || !appointment?.createdBy) return false
    const createdBy        = appointment.createdBy
    const creatorId        = createdBy._id || ""
    const creatorEmail     = createdBy.email || ""
    const currentUserId    = currentUser.id
    const currentUserEmail = currentUser.primaryEmailAddress?.emailAddress || currentUser.emailAddresses?.[0]?.emailAddress
    if (String(creatorId) === String(currentUserId)) return true
    if (currentUserEmail && creatorEmail && currentUserEmail.toLowerCase() === creatorEmail.toLowerCase()) return true
    return false
  }, [currentUser, appointment])

  // Only allow actions when the relevant handler is provided (read-only when used from dashboard)
  const isCustomerAppointment = Boolean(appointment?.customerBooking?.isCustomerBooking)
  const { data: teamMembers } = useTeamMembers()
  // Made once, so a long staff list isn't rebuilt with every date or word (2026-12-22).
  const staffOptions = React.useMemo(() => (teamMembers ?? []).map((member) => (
    <SelectItem key={member._id} value={member._id}>{member.name}</SelectItem>
  )), [teamMembers])
  const lastEdit = appointment?.changeHistory?.length ? appointment.changeHistory[appointment.changeHistory.length - 1] : null
  // The server says who may do what: everyone can change and cancel a customer's appointment, and the
  // booker, the assigned person or a manager can delete it (2026-12-19).
  // If that answer can't load, this shows the likely buttons and the server still decides.
  const queryClient = useQueryClient()
  const { data: access, isError: accessFailed } = useAppointmentAccess(appointment?._id, open)
  const mayChange = access ? access.canChange : accessFailed && (isCreator || isRegisteredParticipant || isCustomerAppointment)
  const mayCancel = access ? access.canCancel : accessFailed && (isCreator || isCustomerAppointment)
  const mayDelete = access ? access.canRemove : accessFailed && isCreator
  const canEdit   = !!onUpdate && mayChange
  const canCancel = !!onCancel && mayCancel && appointment?.status !== "cancelled"
  const canDelete = !!onDelete && mayDelete
  const viewOnly  = !!onUpdate && access?.canChange === false
  // Jump to the customer's lead (2026-12-14). Not on the Leads page, which already shows the lead.
  const pathname = usePathname()
  const leadLink = pathname?.startsWith("/crm/leads") ? null : appointmentLeadLink(appointment)

  const startEditsFrom = React.useCallback((appointment: Appointment) => {
    setPlaceDraft(null)
    setCarDraft(null)
    setMessagesOn(appointment.customerMessagesOff !== true)
    setTellCustomer(true)
    setEditData(formFrom(appointment))
    setIsEditing(false)
    setError(null)
    setClash(null)
  }, [])

  // Set while a teammate's change is taken into an open edit, so the rest of the edit stays.
  const keepEditingRef = React.useRef(false)
  React.useEffect(() => {
    if (keepEditingRef.current) keepEditingRef.current = false
    else if (appointment) startEditsFrom(appointment)
  }, [appointment, startEditsFrom])

  if (!appointment) return null

  const rescheduleNotice = currentSmsNotice(appointment.rescheduleNotice, appointment.startTime)
  const reminderSms = currentSmsNotice(appointment.reminderSms, appointment.startTime)
  const rescheduleProblem = rescheduleNotice ? RESCHEDULE_TEXT_PROBLEMS[rescheduleNotice.status] : undefined
  const reminderProblem = reminderSms ? REMINDER_TEXT_PROBLEMS[reminderSms.status] : undefined

  // senior dev: resolve display type — use customTypeDetails when type is "other"
  const resolvedDisplayType = appointment.type === "other" && (appointment as any).customTypeDetails
    ? (appointment as any).customTypeDetails
    : appointment.type

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "video":     return <Video className="size-4" />
      case "video-walkaround": return <Video className="size-4" />
      case "phone":     return <Phone className="size-4" />
      case "in-person": return <MapPin className="size-4" />
      default:          return <Calendar className="size-4" />
    }
  }

  // Appointments show and change only their start; they keep their length (2026-12-15).
  const startOnly = isStartOnly(appointment)
  const sameTime = isDoubleBooking(error)
  // A new time or salesperson is checked again, so the earlier conflict no longer applies.
  const changeForm = (change: Partial<EditForm>) => setEditData((current) => ({ ...current, ...change }))
  const changeWhen = (change: Partial<EditForm>) => {
    changeForm(change)
    if (sameTime) setError(null)
  }

  const editedStart = () => {
    const startTime = new Date(editData.startTime)
    return mdtWallTimeToUtc(
      editData.startDate.getFullYear(), editData.startDate.getMonth() + 1, editData.startDate.getDate(),
      startTime.getHours(), startTime.getMinutes(),
    )
  }

  // Its cars, as saved or as changed in this window.
  const savedCars = carsQuery.data ?? []
  const cars = carDraft ?? savedCars
  const pickedCarCount = (appointment.vehicleIds?.length ?? 0) || (appointment.vehicleId ? 1 : 0)
  const hasCars = pickedCarCount > 0 || (carsQuery.data ?? appointment.cars ?? []).length > 0
  const showCars = hasCars || (isEditing && appointment.entryType === "appointment")

  // Where it happens, picked from the same list as the Schedule form.
  const stores = locationsQuery.data?.stores ?? []
  const placeBefore = savedPlace(appointment, stores)
  const place = placeDraft ?? placeBefore
  const hasRoom = Boolean(appointment.meetingRoomCode)
  // The Suprah Meet room goes with a video call: picking one sets the other, and leaving one leaves both.
  const choosePlace = (next: AppointmentPlace) => {
    setPlaceDraft(next)
    if (!hasRoom || next.choice === place.choice) return
    if (next.choice === MEET_ROOM) {
      changeForm({ type: "video", customTypeDetails: "", meetingLink: appointment.meetingLink || "" })
    } else if (place.choice === MEET_ROOM) {
      changeForm({ type: editData.type === "video" ? "in-person" : editData.type, meetingLink: "" })
    }
  }
  const chooseType = (type: string) => {
    const roomChange = hasRoom && (type === "video") !== (place.choice === MEET_ROOM)
    changeForm({
      type, customTypeDetails: "",
      ...(roomChange ? { meetingLink: type === "video" ? appointment.meetingLink || "" : "" } : {}),
    })
    if (roomChange) setPlaceDraft({ ...place, choice: type === "video" ? MEET_ROOM : NO_LOCATION })
  }
  const hasNewAddress = placeChanged(placeBefore, place)
    && (Boolean(storeCodeOf(place.choice)) || (place.choice === OTHER_LOCATION && Boolean(place.typed.trim())))
  const messagesOff = isCustomerAppointment && appointment.customerMessagesOff === true
  // The customer hears about an edit only while the messages are on and the visit is still to come.
  // A cancellation asks about the customer on its own.
  const mayBeTold = isEditing && isCustomerAppointment && messagesOn && editData.status !== "cancelled" && editedStart().getTime() > Date.now()
  // Putting a cancelled one back on sends the booked message, which has the address too (2026-12-22).
  const reopening = isEditing && appointment.status === "cancelled" && ["scheduled", "confirmed"].includes(editData.status)
  const reopenNote = reopening && mayBeTold && tellCustomer ? backOnNote(appointment.customerBooking) : null
  const customerNote = !reopening && mayBeTold && tellCustomer && hasNewAddress
    && !["video", "phone", "video-walkaround"].includes(editData.type)
    && ["scheduled", "confirmed"].includes(editData.status)
    ? newAddressNote(appointment.customerBooking)
    : null

  const handleSave = async (options: SaveOptions = {}) => {
    if (!onUpdate) return
    if (!editData.title.trim()) { setError("Add a title."); return }
    if (placeChanged(placeBefore, place) && place.choice === OTHER_LOCATION && !place.typed.trim()) {
      setError("Type the address, or pick another location.")
      return
    }
    setError(null)
    setClash(null)
    try {
      const startDateTime = editedStart()

      const endTime = new Date(editData.endTime)
      const endDateTime = startOnly
        ? new Date(appointmentEnd(startDateTime, appointment))
        : mdtWallTimeToUtc(
            editData.endDate.getFullYear(), editData.endDate.getMonth() + 1, editData.endDate.getDate(),
            endTime.getHours(), endTime.getMinutes(),
          )

      if (endDateTime <= startDateTime) {
        setError("End time must be after start time"); return
      }
      // senior dev: customer bookings don't require participants
      if (editData.participants.length === 0 && editData.guestEmails.length === 0 && !appointment.customerBooking) {
        setError("At least one participant or guest is required"); return
      }
      if (["completed", "no-show"].includes(editData.status) && !editData.outcomeNotes?.trim()) {
        setError(`Outcome notes are required when marking as ${editData.status.replace("-", " ")}`); return
      }
      // Picking Cancelled asks what the Cancel button asks, then saves the whole edit (2026-12-22).
      if (cancelsByStatus && options.textCustomer === undefined) {
        askAboutCancel(); return
      }
      const saved = formFrom(appointment)
      // An empty link on a Suprah Meet call keeps the room; another location removes it.
      const meetingLink = place.choice === MEET_ROOM && !editData.meetingLink.trim() ? saved.meetingLink : editData.meetingLink
      // Only what changed, so an older window never undoes a teammate's change (2026-12-22).
      const details = changedDetails(
        { ...saved, startTime: appointment.startTime, endTime: appointment.endTime },
        { ...editData, meetingLink, startTime: startDateTime.toISOString(), endTime: endDateTime.toISOString() },
      )
      const placeFields = editPlacePayload(placeBefore, place)
      const carFields = carDraft ? carChanges(savedCars, carDraft) : {}
      const seenHistoryId = options.seenHistoryId ?? lastSeenChange(appointment.changeHistory)

      const update = {
        ...details,
        ...placeFields,
        ...carFields,
        ...(sameList(saved.participants, editData.participants) ? {} : { participants: editData.participants, seenParticipants: saved.participants }),
        ...(sameList(saved.guestEmails, editData.guestEmails) ? {} : {
          guestEmails: editData.guestEmails.map((email) =>
            appointment.guestEmails?.find((guest) => getGuestEmail(guest) === email) ?? { email, status: "pending" }),
          seenGuests: saved.guestEmails,
        }),
        ...(isCustomerAppointment && editData.salespersonId !== saved.salespersonId ? { salespersonUserId: editData.salespersonId || null } : {}),
        ...(isCustomerAppointment ? editMessageFields({ wasOff: messagesOff, messagesOn, mayBeTold, tellCustomer }) : {}),
        ...silentCloseFields(editData.status, appointment.startTime),
      }
      // Nothing to save, so nobody gets an update about it. Messages staying as they are isn't a change (2026-12-28).
      const unchanged = (field: string) => field === "notifyCustomer"
        || (field === "customerMessagesOff" && (update as Record<string, unknown>)[field] === Boolean(appointment.customerMessagesOff))
      if (Object.keys(update).every(unchanged)) {
        setIsEditing(false); return
      }

      setIsSubmitting(true)
      lastTryRef.current = options
      const answer = await onUpdate(appointment._id, {
        ...update,
        ...(options.allowDoubleBooking ? { allowDoubleBooking: true } : {}),
        ...(options.textCustomer === undefined ? {} : { textCustomer: options.textCustomer }),
        ...(seenHistoryId === undefined ? {} : { seenHistoryId }),
      })
      const store = stores.find((item) => item.code === placeFields.storeCode)
      setAppointment((current) => current ? {
        ...current,
        ...details,
        type:         editData.type as Appointment["type"],
        status:       editData.status as Appointment["status"],
        location:     store ? storeAddressText(store) : placeFields.location ?? current.location,
        ...(isCustomerAppointment ? { customerMessagesOff: !messagesOn || undefined } : {}),
        // The server's answer has the teammates' changes too, and the store's address or a removed room.
        ...(answer?._id ? {
          title: answer.title ?? current.title,
          description: answer.description,
          startTime: answer.startTime ?? startDateTime.toISOString(),
          endTime: answer.endTime ?? endDateTime.toISOString(),
          type: answer.type ?? current.type,
          status: answer.status ?? current.status,
          notes: answer.notes,
          outcomeNotes: answer.outcomeNotes,
          participants: answer.participants ?? current.participants,
          guestEmails: answer.guestEmails ?? current.guestEmails,
          salesperson: answer.salesperson,
          customerMessagesOff: answer.customerMessagesOff,
          changeHistory: answer.changeHistory ?? current.changeHistory,
          rescheduleNotice: answer.rescheduleNotice,
          reminderSms: answer.reminderSms,
          customerEmailNotice: answer.customerEmailNotice,
          location: answer.location,
          storeCode: answer.storeCode,
          locationTyped: answer.locationTyped,
          meetingRoomCode: answer.meetingRoomCode,
          meetingLink: answer.meetingLink,
          vehicleId: answer.vehicleId,
          vehicleIds: answer.vehicleIds,
          updatedAt: answer.updatedAt ?? current.updatedAt,
        } : {}),
      } : current)
      setIsEditing(false)
      // A new salesperson can change who may edit it.
      void queryClient.invalidateQueries({ queryKey: ["appointment-access", appointment._id] })
      void queryClient.invalidateQueries({ queryKey: ["appointment-cars", appointment._id] })
    } catch (err: any) {
      const items = readEditClashes(err)
      if (items.length) setClash({ items, retry: options })
      else setError(deletedText(err) || err?.response?.data?.message || err.message || "Failed to update")
    } finally {
      setIsSubmitting(false)
      // Closes once it was answered, not right after it was asked.
      if (options.textCustomer !== undefined) setCancelAsk(false)
    }
  }

  /** Takes the teammate's change; what I changed in other details stays in the form, ready to save. */
  const keepTheirs = async () => {
    if (!clash) return
    setIsSubmitting(true)
    try {
      const token = await getToken()
      const response = await apiClient.get(`/api/appointments/${encodeURIComponent(appointment._id)}`, { headers: { Authorization: `Bearer ${token}` } })
      const latest = (response.data?.data ?? response.data) as Appointment
      const taken = new Set(clash.items.filter((item) => item.same).map((item) => item.field))
      const { form, changed } = keptEdits({ before: formFrom(appointment), mine: editData, latest: formFrom(latest), clashes: clash.items })
      const keepPlace = placeDraft && !taken.has("location")
      const keepCars = carDraft && !taken.has("cars") && !taken.has("carPlaces")
      const keepMessages = messagesOn === messagesOff && !taken.has("customerMessages")
      if (changed || keepPlace || keepCars || keepMessages) {
        keepEditingRef.current = true
        setEditData(form)
        if (!keepPlace) setPlaceDraft(null)
        if (!keepCars) setCarDraft(null)
        if (!keepMessages) setMessagesOn(latest.customerMessagesOff !== true)
        setClash(null)
      }
      setAppointment(latest)
      void queryClient.invalidateQueries({ queryKey: ["appointment-cars", appointment._id] })
    } catch (err) {
      setClash(null)
      setError(deletedText(err) || "The latest details couldn't load. Check your connection and save again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  const saveMine = () => {
    if (clash) void handleSave({ ...clash.retry, seenHistoryId: clash.items[clash.items.length - 1].historyId })
  }

  // Cancelling from the Status list, or with the Cancel button.
  const cancelsByStatus = isEditing && editData.status === "cancelled" && appointment.status !== "cancelled"
  const quietCustomer = isCustomerAppointment && (isEditing ? !messagesOn : messagesOff)
  const canTextOnCancel = isCustomerAppointment
    && Boolean(appointment.customerBooking?.phone?.trim())
    && ["scheduled", "confirmed"].includes(String(appointment.status))
    && (cancelsByStatus ? editedStart() : new Date(appointment.startTime || 0)).getTime() > Date.now()

  const askAboutCancel = () => {
    // Their messages are off, so the text waits for someone to tick it.
    setTextOnCancel(canTextOnCancel && !quietCustomer)
    setCancelAsk(true)
  }

  const confirmCancel = async () => {
    const textCustomer = canTextOnCancel && textOnCancel
    if (cancelsByStatus) { await handleSave({ textCustomer }); return }
    if (!onCancel) return
    setIsSubmitting(true)
    try {
      await onCancel(appointment._id, { textCustomer })
      setCancelAsk(false)
      onOpenChange(false)
    } catch (err: any) {
      setCancelAsk(false)
      setError(err?.response?.data?.message || err.message || "Failed to cancel")
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!onDelete) return
    await confirm(
      "Delete appointment?",
      "Are you sure you want to delete this appointment? This action cannot be undone.",
      async () => {
        setIsSubmitting(true)
        try {
          await onDelete(appointment._id)
          onOpenChange(false)
        } catch (err: any) {
          setError(err.message || "Failed to delete")
        } finally {
          setIsSubmitting(false)
        }
      },
      "Delete",
    )
  }

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[calc(100vw-1rem)] flex-col sm:max-w-2xl p-0 overflow-hidden gap-0">

        {/* ── Status-tinted header ── */}
        <div className={cn(
          "shrink-0 px-4 sm:px-6 pt-5 pb-4 border-b border-border",
          appointment.status === "confirmed" ? "bg-emerald-500/5" :
          appointment.status === "cancelled" ? "bg-red-500/5"     :
          appointment.status === "completed" ? "bg-gray-500/5"    :
          appointment.status === "no-show"   ? "bg-amber-500/5"   :
          "bg-muted/20"
        )}>
          <DialogHeader>
            <div className="flex flex-wrap items-start justify-between gap-2 pr-8">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="outline" className={cn("text-[10px] font-bold uppercase tracking-wide", getEntryBadge(appointment.entryType))}>
                    {capitalize(appointment.entryType)}
                  </Badge>
                  <Badge variant="outline" className={cn("text-[10px] font-bold uppercase tracking-wide", getStatusBadge(appointment.status))}>
                    {appointment.status.replace("-", " ")}
                  </Badge>
                  {!isEditing && (
                    <span title="Live updates active">
                      <RefreshCw className="size-3 text-muted-foreground/50 animate-pulse" />
                    </span>
                  )}
                </div>
                <DialogTitle className="text-xl font-bold leading-tight [overflow-wrap:anywhere]">
                  {isEditing ? "Edit —" : ""} {appointment.title}
                </DialogTitle>
                {leadLink && !isEditing && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">
                    <Button asChild variant="outline" size="sm" className="h-11 gap-1.5 sm:h-8">
                      <Link href={leadLink.href} onClick={() => onOpenChange(false)}>
                        <UserRound className="size-4" />
                        {leadLink.label}
                      </Link>
                    </Button>
                    {leadLink.kind === "find" && (
                      <span className="min-w-0 text-left text-xs text-muted-foreground break-words">
                        No lead is linked yet, so this searches for the customer.
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </DialogHeader>
          <DialogDescription className="sr-only">
            View and manage appointment details including time, location, participants, and status.
          </DialogDescription>
        </div>

        {/* ── Scrollable body: takes the room left between header and footer, so a taller header never cuts the footer off (2026-12-14) ── */}
        <div className="min-h-0 flex-1 overflow-y-auto modal-scrollbar px-4 sm:px-6 py-5 space-y-6">

          {clash && (
            <div ref={errorBoxRef}>
              <EditClashNotice clashes={clash.items} busy={isSubmitting} onKeepTheirs={() => void keepTheirs()} onSaveMine={saveMine} />
            </div>
          )}

          {/* Error */}
          {error && (
            <Alert ref={errorBoxRef} variant="destructive" className="border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/50">
              <div className="col-span-2 flex items-start gap-3">
                <div className="mt-0.5 shrink-0 rounded-full bg-red-100 dark:bg-red-900 p-1">
                  <AlertCircle className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-red-900 dark:text-red-100">{sameTime ? "Schedule conflict" : "Error"}</p>
                  <AlertDescription className="text-sm text-red-800 dark:text-red-200">
                    {sameTime ? doubleBookingText(error) : error}
                  </AlertDescription>
                  {sameTime && isEditing && (
                    <>
                      <p className="mt-1.5 text-xs text-red-800 dark:text-red-200">
                        Choose another time, or save anyway if they can meet both customers.
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-3 h-11 sm:h-9"
                        disabled={isSubmitting}
                        data-testid="save-anyway"
                        onClick={() => void handleSave({ ...lastTryRef.current, allowDoubleBooking: true })}
                      >
                        Save anyway
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </Alert>
          )}

          {viewOnly && (
            <p role="note" data-testid="appointment-view-only" className="flex items-start gap-2 rounded-lg border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
              <Eye className="mt-0.5 size-4 shrink-0" />
              <span className="min-w-0">
                <span className="font-semibold text-foreground">View only.</span>{" "}Only the people on it can change it.
              </span>
            </p>
          )}

          {appointment.customerEmailNotice && (
            <Alert className="border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950 text-amber-900 dark:text-amber-100">
              <AlertCircle className="text-amber-600 dark:text-amber-400" />
              <AlertTitle className="line-clamp-none font-semibold">
                {`The appointment ${appointment.customerEmailNotice.emailType} email was not sent`}
              </AlertTitle>
              <AlertDescription className="text-amber-800 dark:text-amber-200">
                {`${appointment.customerEmailNotice.reason} `}{textProblemAdvice(appointment.customerEmailNotice.reason)}
              </AlertDescription>
            </Alert>
          )}

          {rescheduleNotice && rescheduleProblem && (
            <Alert className="border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950 text-amber-900 dark:text-amber-100">
              <AlertCircle className="text-amber-600 dark:text-amber-400" />
              <AlertTitle className="line-clamp-none font-semibold">{rescheduleProblem}</AlertTitle>
              <AlertDescription className="text-amber-800 dark:text-amber-200">
                {rescheduleNotice.reason ? `${rescheduleNotice.reason} ` : ""}{textProblemAdvice(rescheduleNotice.reason)}
              </AlertDescription>
            </Alert>
          )}

          {/* Title (edit mode only) */}
          {isEditing && (
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Title</Label>
              <Input value={editData.title} onChange={(e) => changeForm({ title: e.target.value })} className="font-medium" />
            </div>
          )}

          {/* Description */}
          {(isEditing || appointment.description) && (
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Description</Label>
              {isEditing ? (
                <Textarea value={editData.description} onChange={(e) => changeForm({ description: e.target.value })} rows={3} />
              ) : (
                <p className="text-sm text-muted-foreground leading-relaxed">{readableDescription(appointment.description)}</p>
              )}
            </div>
          )}

          {/* ── Vehicle of interest: staff can change the cars and where each one is for this visit (2026-12-15) ── */}
          {showCars && (
            <Section title="Vehicle of interest" icon={<Car className="size-3.5" />}>
              <AppointmentCarsSection
                cars={cars}
                onChange={setCarDraft}
                editing={isEditing}
                loading={carsQuery.isPending}
                failed={carsQuery.isError && !carsQuery.data}
                onRetry={() => void carsQuery.refetch()}
                missing={!carDraft && pickedCarCount > 0 && !savedCars.some((car) => car.source === "appointment")}
              />
            </Section>
          )}

          {/* ── Schedule ── */}
          <Section title="Schedule" icon={<Clock className="size-3.5" />}>
            {/* One field per row on phones, two from tablet width, so each field has room for its date (2026-12-15). */}
            <div className={cn("grid grid-cols-1 gap-4", !startOnly && "sm:grid-cols-2")}>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Start</Label>
                {isEditing ? (
                  <div className={cn("grid grid-cols-1 gap-2", startOnly && "sm:grid-cols-2 sm:gap-4")}>
                    <DatePicker value={editData.startDate} onChange={(d) => d && changeWhen({ startDate: d })} disablePastDates={false} />
                    <TimePicker value={editData.startTime} onChange={(t) => changeWhen({ startTime: t })} />
                  </div>
                ) : (
                  <div className="rounded-lg border bg-muted/30 px-3 py-2.5 space-y-0.5">
                    <p className="text-sm font-semibold">{fmtLongDateMDT(appointment.startTime)}</p>
                    <p className="text-xs text-muted-foreground">{fmtTimeMDT(appointment.startTime)}</p>
                  </div>
                )}
              </div>
              {!startOnly && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">End</Label>
                  {isEditing ? (
                    <div className="space-y-2">
                      <DatePicker value={editData.endDate} onChange={(d) => d && changeForm({ endDate: d })} disablePastDates={false} />
                      <TimePicker value={editData.endTime} onChange={(t) => changeForm({ endTime: t })} />
                    </div>
                  ) : (
                    <div className="rounded-lg border bg-muted/30 px-3 py-2.5 space-y-0.5">
                      <p className="text-sm font-semibold">{fmtLongDateMDT(appointment.endTime)}</p>
                      <p className="text-xs text-muted-foreground">{fmtTimeMDT(appointment.endTime)}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </Section>

          {/* ── Messages to the customer (2026-12-19) ── */}
          {isCustomerAppointment && !isEditing && (
            <Section title="Messages" icon={<MessageSquare className="size-3.5" />}>
              <p className="rounded-lg border bg-muted/30 px-3 py-2.5 text-sm" data-testid="appointment-messages-state">
                Notify customer: <span className="font-semibold">{messagesOff ? "Off" : "On"}</span>
              </p>
            </Section>
          )}

          {/* ── Details ── */}
          <Section title="Details" icon={<Calendar className="size-3.5" />}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Type</Label>
                {isEditing ? (
                  <Select value={editData.type} onValueChange={chooseType}>
                    <SelectTrigger className={FIELD_SELECT_FIT}><SelectValue /></SelectTrigger>
                    <SelectContent className="z-350">
                      {(appointment as any).customerBooking ? (
                        <>
                          <SelectItem value="test-drive">Test Drive</SelectItem>
                          <SelectItem value="phone">Phone Call</SelectItem>
                          <SelectItem value="video-walkaround">Video Walkaround</SelectItem>
                          <SelectItem value="meeting">Meeting</SelectItem>
                          <SelectItem value="in-person">In Person</SelectItem>
                          <SelectItem value="video">Video Call</SelectItem>
                          <SelectItem value="other">Others</SelectItem>
                        </>
                      ) : (
                        <>
                          <SelectItem value="in-person">In-Person</SelectItem>
                          <SelectItem value="video">Video Call</SelectItem>
                          <SelectItem value="phone">Phone Call</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </>
                      )}
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2.5">
                    <span className="text-muted-foreground">{getTypeIcon(appointment.type)}</span>
                    <span className="text-sm capitalize">{appointment.type === "video-walkaround" ? "Video Walkaround" : resolvedDisplayType.replace("-", " ")}</span>
                  </div>
                )}
                {isCustomerAppointment && isEditing && !["completed", "no-show", "cancelled"].includes(editData.status) && (
                  <div className="pt-2">
                    <CustomerMessagesField on={messagesOn} onChange={setMessagesOn} />
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Status</Label>
                {isEditing ? (
                  <Select value={editData.status} onValueChange={(v) => changeForm({ status: v })}>
                    <SelectTrigger className={FIELD_SELECT_FIT}><SelectValue /></SelectTrigger>
                    <SelectContent className="z-350">
                      <SelectItem value="scheduled">Scheduled</SelectItem>
                      <SelectItem value="confirmed">Confirmed</SelectItem>
                      {(mayCancel || appointment.status === "cancelled") && <SelectItem value="cancelled">Cancelled</SelectItem>}
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="no-show">No-Show</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2.5">
                    <Badge variant="outline" className={cn("text-[11px] font-semibold", getStatusBadge(appointment.status))}>
                      {appointment.status.replace("-", " ")}
                    </Badge>
                  </div>
                )}
              </div>
            </div>
            {reopenNote && <CustomerNote testId="appointment-reopen-notice">{reopenNote}</CustomerNote>}

            {/* senior dev: custom type details field */}
            {isEditing && editData.type === "other" && (
              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                  Specify Type <span className="text-destructive">*</span>
                </Label>
                <Input
                  placeholder="e.g. At Customer Showroom…"
                  value={editData.customTypeDetails}
                  onChange={(e) => changeForm({ customTypeDetails: e.target.value })}
                />
              </div>
            )}

            {isEditing ? (
              <AppointmentPlaceField
                value={place}
                onChange={choosePlace}
                stores={stores}
                loading={locationsQuery.isLoading}
                failed={locationsQuery.isError}
                onRetry={() => void locationsQuery.refetch()}
                hasRoom={hasRoom}
                savedLocation={appointment.location || ""}
                customerNote={customerNote}
                triggerClassName={FIELD_SELECT_FIT}
              />
            ) : appointment.location && (
              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
                  <MapPin className="size-3" /> Location
                </Label>
                <p className="flex items-start gap-2 rounded-lg border bg-muted/30 px-3 py-2.5 text-sm">
                  <MapPin className="mt-0.5 size-3.5 text-muted-foreground shrink-0" />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{appointment.location}</span>
                </p>
              </div>
            )}

            {(isEditing || appointment.meetingLink) && (
              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
                  <LinkIcon className="size-3" /> Meeting Link
                </Label>
                {isEditing ? (
                  <Input type="url" value={editData.meetingLink} onChange={(e) => changeForm({ meetingLink: e.target.value })} placeholder="https://…" />
                ) : (
                  <a href={appointment.meetingLink} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2 rounded-lg border bg-muted/30 px-3 py-2.5 text-sm text-primary hover:underline">
                    <LinkIcon className="mt-0.5 size-3.5 shrink-0" />
                    <span className="min-w-0 break-all">{appointment.meetingLink}</span>
                  </a>
                )}
              </div>
            )}
          </Section>

          {/* ── Participants ── */}
          <Section
            title={`Participants (${
              isEditing
                ? editData.participants.length
                : (Array.isArray(appointment.participants) ? appointment.participants.length : 0)
            })`}
            icon={<Users className="size-3.5" />}
          >
            {isEditing ? (
              <UserSearch
                selectedUsers={editData.participants}
                onSelectUsers={(ids) => changeForm({ participants: ids })}
                label=""
                placeholder="Search and select participants…"
                multiple
              />
            ) : (
              <div className="flex flex-wrap gap-2">
                {(Array.isArray(appointment.participants) ? appointment.participants : []).map((participant: any, index: number) => {
                  const participantId = getParticipantId(participant)
                  const participantEmail = getParticipantEmail(participant)
                  const participantName = getParticipantName(participant)
                  const participantAvatar = typeof participant === "object" && participant?.avatar
                    ? String(participant.avatar)
                    : ""
                  const creatorId = getParticipantId(appointment.createdBy as any)
                  const stableKey = participantId || participantEmail || `participant-${index}`

                  return (
                    <div key={stableKey} className="flex items-center gap-2 rounded-lg border bg-muted/30 px-2.5 py-1.5">
                      {participantAvatar ? (
                        <img src={participantAvatar} alt="" className="size-5 rounded-full object-cover" />
                      ) : (
                        <div className="size-5 rounded-full bg-primary/20 flex items-center justify-center text-[10px] font-bold text-primary">
                          {participantName.charAt(0).toUpperCase() || "?"}
                        </div>
                      )}
                      <span className="text-sm font-medium">{participantName}</span>
                      {participantId && creatorId && participantId === creatorId && (
                        <span className="text-[10px] font-medium text-muted-foreground bg-muted px-1.5 py-0.5 rounded">Organizer</span>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </Section>

          {/* ── External Guests ── */}
          {(isEditing || (appointment.guestEmails && appointment.guestEmails.length > 0)) && (
            <Section title={`External Guests (${isEditing ? editData.guestEmails.length : appointment.guestEmails?.length || 0})`} icon={<Mail className="size-3.5" />}>
              {isEditing ? (
                <GuestEmailInput
                  emails={editData.guestEmails}
                  onChange={(emails) => changeForm({ guestEmails: emails })}
                />
              ) : (
                <div className="space-y-2">
                  {appointment.guestEmails?.map((guest, index) => (
                    <div key={index} className="flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2.5 gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="min-w-0 text-sm font-medium break-all">{guest.email}</span>
                          {guest.guestName && <span className="text-xs text-muted-foreground">({guest.guestName})</span>}
                        </div>
                        {guest.guestPhone && (
                          <p className="flex items-center gap-1 mt-0.5 text-xs text-muted-foreground">
                            <Phone className="size-3" /> {guest.guestPhone}
                          </p>
                        )}
                        {guest.respondedAt && (
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            Responded {fmtLongDateTimeMDT(guest.respondedAt)}
                          </p>
                        )}
                      </div>
                      <Badge
                        variant="outline"
                        className={cn("shrink-0 text-[10px] font-semibold uppercase tracking-wide gap-1",
                          GUEST_STATUS_STYLE[guest.status] ?? GUEST_STATUS_STYLE.pending
                        )}
                      >
                        {guest.status === "accepted" && <CheckCircle className="size-3" />}
                        {guest.status === "declined" && <X className="size-3" />}
                        {guest.status === "pending"  && <Clock className="size-3" />}
                        {guest.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Section>
          )}

          {isCustomerAppointment && (
            <Section title="Salesperson" icon={<Users className="size-3.5" />}>
              {isEditing ? (
                <Select
                  value={editData.salespersonId || NO_SALESPERSON}
                  onValueChange={(value) => changeWhen({ salespersonId: value === NO_SALESPERSON ? "" : value })}
                >
                  <SelectTrigger data-testid="appointment-edit-salesperson" className={FIELD_SELECT_FIT}><SelectValue /></SelectTrigger>
                  <SelectContent className="z-350">
                    <SelectItem value={NO_SALESPERSON}>No salesperson yet</SelectItem>
                    {editData.salespersonId && !teamMembers?.some((member) => member._id === editData.salespersonId) && (
                      <SelectItem value={editData.salespersonId}>{appointment.salesperson?.name || "Current salesperson"}</SelectItem>
                    )}
                    {staffOptions}
                  </SelectContent>
                </Select>
              ) : (
                <div className="rounded-lg border bg-muted/30 px-3 py-2.5 text-sm" data-testid="appointment-salesperson-name">
                  {appointment.salesperson?.name || "No salesperson yet"}
                </div>
              )}
            </Section>
          )}

          {/* ── Notes ── */}
          {(isEditing || appointment.notes) && (
            <Section title="Notes">
              {isEditing ? (
                <Textarea value={editData.notes} onChange={(e) => changeForm({ notes: e.target.value })} rows={3} placeholder="Add internal notes…" />
              ) : (
                <div className="rounded-lg border bg-muted/20 px-3 py-2.5 text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                  {appointment.notes}
                </div>
              )}
            </Section>
          )}

          {/* ── Outcome Notes (terminal statuses) ── */}
          {(isEditing ? ["completed", "no-show"].includes(editData.status) : ["completed", "no-show"].includes(appointment.status)) && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/20 p-4 space-y-2">
              <Label className="text-xs font-bold uppercase tracking-widest text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <CheckCircle className="size-3.5" />
                Outcome Notes
                {isEditing && <span className="text-destructive ml-0.5">*</span>}
              </Label>
              {isEditing ? (
                <Textarea
                  placeholder="What was the result of this appointment?"
                  value={editData.outcomeNotes}
                  onChange={(e) => changeForm({ outcomeNotes: e.target.value })}
                  rows={3}
                  className="bg-white dark:bg-background border-amber-200 dark:border-amber-800"
                />
              ) : (
                <p className="text-sm text-amber-800 dark:text-amber-300 whitespace-pre-wrap leading-relaxed">
                  {appointment.outcomeNotes || "No outcome notes provided."}
                </p>
              )}
            </div>
          )}

          {/* ── Customer Booking Information (senior dev) ── */}
          {(appointment as any).customerBooking && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/50 bg-emerald-50 dark:bg-emerald-950/20 p-4 space-y-2">
              <p className="text-xs font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <Users className="size-3.5" /> Customer Booking Information
              </p>
              <div className="grid grid-cols-1 gap-2 text-xs [overflow-wrap:anywhere] xs:grid-cols-2">
                <p className="text-foreground/80"><span className="font-semibold">Name:</span> {(appointment as any).customerBooking.firstName} {(appointment as any).customerBooking.lastName}</p>
                <p className="text-foreground/80"><span className="font-semibold">Phone:</span> {(appointment as any).customerBooking.phone || "Not given"}</p>
                <p className="xs:col-span-2 text-foreground/80"><span className="font-semibold">Email:</span> {(appointment as any).customerBooking.email || "Not given"}</p>
              </div>
            </div>
          )}

          {(appointment.changeHistory?.length ?? 0) > 0 && (
            <Section title="Change history" icon={<History className="size-3.5" />}>
              <ol className="space-y-2" data-testid="appointment-change-history">
                {[...(appointment.changeHistory || [])].reverse().map((entry, index) => (
                  <li key={entry._id || `${entry.at}-${index}`} className="rounded-lg border bg-muted/20 px-3 py-2 text-[12px]">
                    <p className="font-semibold text-foreground">{HISTORY_LABEL[entry.action] || "Changed"} · {entry.byName}</p>
                    <p className="text-[11px] text-muted-foreground">{fmtLongDateTimeMDT(entry.at)}</p>
                    {entry.changes.length > 0 && (
                      <ul className="mt-1 space-y-0.5">
                        {entry.changes.map((change) => (
                          <li key={change.field} className="break-words text-muted-foreground">
                            <span className="font-medium text-foreground/80">{change.label}:</span> {change.from} → {change.to}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            </Section>
          )}

          {appointment.entryType === "appointment" && getLinkedLeadId(appointment) && (
            <AppointmentActivitySection
              leadId={getLinkedLeadId(appointment)}
              phone={appointment.customerBooking?.phone}
            />
          )}

          {/* ── Metadata ── */}
          <div className="rounded-lg border bg-muted/20 px-3 py-3 text-[11px] text-muted-foreground space-y-1">
            {/* Their account may be gone, or not come with the live update. */}
            {appointment.createdBy && (
              <p>Created by: <span className="font-medium text-foreground/70">{appointment.createdBy.fullName || appointment.createdBy.name}</span> ({appointment.createdBy.email})</p>
            )}
            <p>Created: {fmtLongDateTimeMDT(appointment.createdAt)}</p>
            {appointment.updatedAt !== appointment.createdAt && (
              <p>Last updated: {fmtLongDateTimeMDT(appointment.updatedAt)}</p>
            )}
            {lastEdit && (
              <p data-testid="appointment-last-edited">Last edited by: <span className="font-medium text-foreground/70">{lastEdit.byName}</span> · {fmtLongDateTimeMDT(lastEdit.at)}</p>
            )}
            <p>
              {appointment.reminderSent
                ? `Reminder sent: ${fmtLongDateTimeMDT(appointment.reminderSentAt || appointment.updatedAt)}`
                : messagesOff ? "No reminder to the customer: their messages are off" : "Reminder not yet sent"}
            </p>
            {reminderSms && (reminderProblem || SMS_TEXT_PROGRESS[reminderSms.status]) && (
              <p className={reminderProblem ? "text-amber-700 dark:text-amber-300" : undefined}>
                {reminderProblem
                  ? `Reminder text ${reminderProblem}${reminderSms.reason ? `: ${reminderSms.reason}` : ""}`
                  : `Reminder text: ${SMS_TEXT_PROGRESS[reminderSms.status]}`}
              </p>
            )}
            {rescheduleNotice && SMS_TEXT_PROGRESS[rescheduleNotice.status] && (
              <p>Text about the new time: {SMS_TEXT_PROGRESS[rescheduleNotice.status]}</p>
            )}
            {appointment.rescheduleStatedPreference ? (
              <p className="text-foreground/80">
                <span className="font-semibold">Customer&apos;s stated reschedule preference:</span> &quot;{appointment.rescheduleStatedPreference}&quot;
              </p>
            ) : appointment.rescheduleAwaitingReplyAt ? (
              <p>Waiting on the customer&apos;s preferred reschedule time…</p>
            ) : null}
            {appointment.status === "no-show" && appointment.customerBooking?.phone && (!messagesOff || appointment.noShowFollowUpSentAt) && (
              <p>
                {appointment.noShowFollowUpStatus === "processing"
                  ? "Rebooking text is being sent"
                  : appointment.noShowFollowUpStatus === "failed"
                    ? `Rebooking text failed${appointment.noShowFollowUpNextRetryAt ? `; retry scheduled ${fmtLongDateTimeMDT(appointment.noShowFollowUpNextRetryAt)}` : " after maximum attempts"}`
                    : appointment.noShowFollowUpStatus === "skipped"
                      ? `Rebooking text skipped${appointment.noShowFollowUpFailureReason ? `: ${appointment.noShowFollowUpFailureReason}` : ""}`
                      : appointment.noShowFollowUpSentAt
                        ? `Rebooking text sent: ${fmtLongDateTimeMDT(appointment.noShowFollowUpSentAt)}`
                        : "Rebooking text pending"}
              </p>
            )}
            {appointment.status === "completed" && appointment.customerBooking?.phone && (!messagesOff || appointment.reviewRequestSentAt) && (
              <p>
                {appointment.reviewRequestStatus === "processing"
                  ? "Review request is being sent"
                  : appointment.reviewRequestStatus === "failed"
                    ? `Review request failed${appointment.reviewRequestNextRetryAt ? `; retry scheduled ${fmtLongDateTimeMDT(appointment.reviewRequestNextRetryAt)}` : " after maximum attempts"}`
                    : appointment.reviewRequestStatus === "skipped"
                      ? `Review request skipped${appointment.reviewRequestFailureReason ? `: ${appointment.reviewRequestFailureReason}` : ""}`
                      : appointment.reviewRequestSentAt
                        ? `Review request sent: ${fmtLongDateTimeMDT(appointment.reviewRequestSentAt)}`
                        : "Review request pending"}
              </p>
            )}
            {appointment.status === "completed" && appointment.customerBooking?.email && (!messagesOff || appointment.reviewRequestEmailSentAt) && (
              <p>
                {appointment.reviewRequestEmailStatus === "processing"
                  ? "Review request email is being sent"
                  : appointment.reviewRequestEmailStatus === "failed"
                    ? `Review request email failed${appointment.reviewRequestEmailNextRetryAt ? `; retry scheduled ${fmtLongDateTimeMDT(appointment.reviewRequestEmailNextRetryAt)}` : " after maximum attempts"}`
                    : appointment.reviewRequestEmailStatus === "skipped"
                      ? `Review request email skipped${appointment.reviewRequestEmailFailureReason ? `: ${appointment.reviewRequestEmailFailureReason}` : ""}`
                      : appointment.reviewRequestEmailSentAt
                        ? `Review request email sent: ${fmtLongDateTimeMDT(appointment.reviewRequestEmailSentAt)}`
                        : "Review request email pending"}
              </p>
            )}
          </div>
        </div>

        {/* ── Footer ── Labels always show; on narrow screens the buttons wrap onto another row and are easier to tap (2026-12-14). */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border px-4 sm:px-6 py-3 sm:py-4 bg-muted/10">
          {mayBeTold && (
            <div className="flex w-full items-center gap-2.5" data-testid="appointment-tell-customer">
              <Checkbox id="appointment-tell-customer" checked={tellCustomer} onCheckedChange={(checked) => setTellCustomer(checked === true)} />
              <Label htmlFor="appointment-tell-customer" className="min-w-0 cursor-pointer py-1.5 text-sm font-normal leading-snug">
                Tell the customer about this change
              </Label>
            </div>
          )}
          <div className="flex gap-2 flex-wrap">
            {canDelete && !isEditing && (
              <Button variant="ghost" size="sm" onClick={handleDelete} disabled={isSubmitting}
                className="h-11 sm:h-8 text-destructive hover:text-destructive hover:bg-destructive/10 gap-1.5">
                <Trash2 className="size-4" />
                <span>Delete</span>
              </Button>
            )}
            {canCancel && !isEditing && (
              <Button variant="ghost" size="sm" onClick={askAboutCancel} disabled={isSubmitting}
                className="h-11 sm:h-8 text-muted-foreground hover:text-foreground gap-1.5">
                <Ban className="size-4" />
                <span>Cancel Appointment</span>
              </Button>
            )}
          </div>

          <div className="ml-auto flex flex-wrap justify-end gap-2">
            {isEditing ? (
              <>
                <Button variant="outline" size="sm" onClick={() => startEditsFrom(appointment)} disabled={isSubmitting} className="h-11 sm:h-8 gap-1.5">
                  <X className="size-4" />
                  <span>Discard</span>
                </Button>
                <Button size="sm" onClick={() => void handleSave()} disabled={isSubmitting} className="h-11 sm:h-8 bg-primary hover:bg-primary/90 gap-1.5">
                  <Save className="size-4" />
                  {isSubmitting ? "Saving…" : "Save Changes"}
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" size="sm" className="h-11 sm:h-8" onClick={() => onOpenChange(false)}>Close</Button>
                {canEdit && (
                  <Button size="sm" onClick={() => { setIsEditing(true); void carsQuery.refetch() }} className="h-11 sm:h-8 bg-primary hover:bg-primary/90 gap-1.5">
                    <Edit2 className="size-4" /> Edit
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
    <Dialog open={cancelAsk} onOpenChange={(next) => { if (!isSubmitting) setCancelAsk(next) }}>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel appointment?</DialogTitle>
          <DialogDescription>
            Are you sure you want to cancel this appointment?{cancelsByStatus && " Your other changes are saved with it."}
          </DialogDescription>
        </DialogHeader>
        {canTextOnCancel && (
          <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/30 p-3">
            <Checkbox
              id="text-customer-on-cancel"
              checked={textOnCancel}
              onCheckedChange={(checked) => setTextOnCancel(checked === true)}
              className="mt-0.5"
            />
            <Label htmlFor="text-customer-on-cancel" className="text-sm font-normal leading-snug cursor-pointer">
              Text the customer that it&apos;s cancelled, with a link to pick a new time
            </Label>
          </div>
        )}
        {quietCustomer && (
          <p className="text-xs text-muted-foreground" data-testid="cancel-messages-off">
            Messages to this customer are off, so they won&apos;t hear about it{canTextOnCancel ? " unless you tick the box" : ""}.
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" className="h-11 sm:h-9" onClick={() => setCancelAsk(false)} disabled={isSubmitting}>
            Keep Appointment
          </Button>
          <Button variant="destructive" className="h-11 sm:h-9" onClick={confirmCancel} disabled={isSubmitting}>
            Cancel Appointment
          </Button>
        </div>
      </DialogContent>
    </Dialog>
    <AlertComponent />
    </>
  )
}
