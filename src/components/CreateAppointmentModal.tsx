"use client"

import * as React from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import {
  AlertCircle, MapPin, Link as LinkIcon, Loader2,
  Calendar, Clock, Users, Car, StickyNote, CalendarPlus, X, Video,
} from "lucide-react"
import { Conversation, EntryType } from "@/types/appointment"
import { UserSearch } from "@/components/UserSearch"
import { GuestEmailInput } from "@/components/GuestEmailInput"
import { CustomerBookingForm } from "@/components/CustomerBookingForm"
import { DatePicker } from "@/components/ui/date-picker"
import { TimePicker } from "@/components/ui/time-picker"
import { VehiclePickerModal } from "@/components/VehiclePickerModal"
import { usePrepareVehiclePicker } from "@/hooks/useVehiclePickerCars"
import type { Vehicle } from "@/types/inventory"
import { cn } from "@/lib/utils"
import { useUser } from "@/providers/AuthProvider"
import { useAppointmentLocations } from "@/hooks/useAppointmentLocations"
import {
  MEET_ROOM, NO_LOCATION, OTHER_LOCATION,
  draftLocationChoice, placePayload, storeAddressText, storeChoice, storeCodeOf,
} from "@/lib/appointment-place"
import { appointmentEnd, isDoubleBooking } from "@/lib/appointment-times"
import { isTodayMDT, mdtCalendarDate, mdtWallTimeToUtc } from "@/lib/timezone"
import { Checkbox } from "@/components/ui/checkbox"
import { useTeamMembers } from "@/hooks/useTeamPulse"
import { CustomerMessagesField } from "@/components/appointments/CustomerMessagesField"
import { RemoveVehicleDialog, type RemovedVehicle, type VehicleRemoval } from "@/components/appointments/RemoveVehicleDialog"
import { VisitResultField } from "@/components/appointments/VisitResultField"
import { FOLLOW_UP_DAYS } from "@/lib/appointment-follow-up"
import { bookingFields, isVisitOver, type VisitResult } from "@/lib/appointment-messages"
import { DUPLICATE_APPOINTMENT_MESSAGE, duplicateAppointmentMessage } from "@/lib/appointment-pay-period"

// ─── Types ────────────────────────────────────────────────────────────────────

interface CreateAppointmentModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreateAppointment: (data: Record<string, unknown>) => Promise<void>
  conversations: Conversation[]
  preselectedConversation?: string
  preselectedDate?: Date
  preselectedTime?: string
  initialCustomerBooking?: {
    firstName?: string
    lastName?: string
    email?: string
    phone?: string
  }
  forceCustomerBooking?: boolean
  extraPayload?: Record<string, unknown>
  entryTypeLock?: EntryType
  initialSalespersonId?: string | null
}

const NO_SALESPERSON = "none"

/** Today in Utah, not the computer's own date (2026-12-19). */
const todayInUtah = () => mdtCalendarDate(new Date())

/** What the "Remove this vehicle?" question shows. */
const asRemoved = (vehicle: Vehicle): RemovedVehicle => ({
  id: vehicle.id,
  name: [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(" ") || "Vehicle",
  stockNumber: vehicle.stockNumber,
})

// ─── Draft persistence ────────────────────────────────────────────────────────

const DRAFT_STORAGE_KEY = "crm-appointment-draft"

type AppointmentDraft = {
  version: 1
  resume?: boolean
  formData: {
    title: string
    description: string
    startDate: string
    startTime: string
    endDate: string
    endTime: string
    location: string
    /** Store, Suprah Meet room or typed address (2026-12-11); older drafts have none. */
    locationChoice?: string
    type: string
    customTypeDetails: string
    entryType: EntryType
    conversationId: string
    participants: string[]
    guestEmails: string[]
    meetingLink: string
    notes: string
    isCustomerBooking: boolean
    customerBooking: { firstName: string; lastName: string; email: string; phone: string }
  }
  selectedVehicles?: Vehicle[]
  meta?: {
    initialCustomerBooking?: { firstName?: string; lastName?: string; email?: string; phone?: string }
    forceCustomerBooking?: boolean
    extraPayload?: Record<string, unknown>
  }
}

// ─── Entry type config ────────────────────────────────────────────────────────

const ENTRY_TYPES: { id: EntryType; label: string; color: string }[] = [
  { id: "appointment", label: "Appointment", color: "text-violet-600 dark:text-violet-400" },
  { id: "event",       label: "Event",       color: "text-blue-600 dark:text-blue-400"     },
  { id: "task",        label: "Task",        color: "text-orange-600 dark:text-orange-400" },
  { id: "reminder",    label: "Reminder",    color: "text-pink-600 dark:text-pink-400"     },
]

// ─── Section wrapper ──────────────────────────────────────────────────────────

function FormSection({ title, icon, children }: {
  title: string
  icon?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="space-y-3 pt-4 border-t border-border first:pt-0 first:border-0">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">
        {icon && <span className="opacity-70">{icon}</span>}
        {title}
      </div>
      {children}
    </div>
  )
}

// ─── Field label ──────────────────────────────────────────────────────────────

// Dropdowns fill their field and wrap a long name inside it instead of running past the edge (2026-12-15).
const FIELD_SELECT_FIT = "w-full min-h-9 data-[size=default]:h-auto whitespace-normal text-left [overflow-wrap:anywhere] *:data-[slot=select-value]:line-clamp-none *:data-[slot=select-value]:min-w-0"

function FieldLabel({ htmlFor, children, required }: { htmlFor?: string; children: React.ReactNode; required?: boolean }) {
  return (
    <Label htmlFor={htmlFor} className="text-xs font-semibold text-foreground/70">
      {children}{required && <span className="ml-0.5 text-destructive">*</span>}
    </Label>
  )
}

function getAppointmentRequestErrorMessage(err: any): string {
  const responseMessage = err?.response?.data?.message
  if (typeof responseMessage === "string" && responseMessage.trim()) {
    return responseMessage.trim()
  }

  const nestedMessage = err?.response?.data?.error?.message
  if (typeof nestedMessage === "string" && nestedMessage.trim()) {
    return nestedMessage.trim()
  }

  if (typeof err?.message === "string" && err.message.trim()) {
    return err.message.trim()
  }

  return "Failed to create appointment. Please try again."
}

function isExpectedAppointmentSchedulingConflict(err: any, message: string): boolean {
  if (err?.response?.status !== 409) return false

  return (
    isDoubleBooking(message) ||
    /time slot is no longer available/i.test(message) ||
    Boolean(duplicateAppointmentMessage(err?.response?.status, message))
  )
}

type AppointmentErrorPresentation = {
  title: string
  message: string
  hint?: string
}

const CUSTOMER_DETAILS_ERROR = "Please check the customer details below"

function getAppointmentErrorPresentation(error: string): AppointmentErrorPresentation {
  const message = error.trim()

  if (isDoubleBooking(message)) {
    return {
      title: "Schedule conflict",
      message: message.replace(/^double-booking conflict:\s*/i, ""),
      hint: "Choose another time, or book anyway if they can meet both customers.",
    }
  }

  if (/time slot is no longer available/i.test(message)) {
    return {
      title: "Time slot unavailable",
      message,
      hint: "Choose another available time before creating the appointment.",
    }
  }

  if (/already exists|already booked|duplicate/i.test(message) || message === DUPLICATE_APPOINTMENT_MESSAGE) {
    return {
      title: "Appointment already exists",
      message: message || DUPLICATE_APPOINTMENT_MESSAGE,
      hint: "Open the existing appointment, or pick a different time.",
    }
  }

  return {
    title: "Unable to create appointment",
    message,
    hint: "Review the details below and try again.",
  }
}

// ─── Main component ───────────────────────────────────────────────────────────

export function CreateAppointmentModal({
  open,
  onOpenChange,
  onCreateAppointment,
  conversations,
  preselectedConversation,
  preselectedDate,
  preselectedTime,
  initialCustomerBooking,
  forceCustomerBooking = false,
  extraPayload,
  entryTypeLock,
  initialSalespersonId,
}: CreateAppointmentModalProps) {
  const { data: teamMembers = [] } = useTeamMembers()
  usePrepareVehiclePicker(open)
  const [salespersonId,   setSalespersonId]   = React.useState("")
  React.useEffect(() => {
    if (open) setSalespersonId(initialSalespersonId ? String(initialSalespersonId) : "")
  }, [open, initialSalespersonId])
  const [isSubmitting,    setIsSubmitting]    = React.useState(false)
  const [textCustomer,    setTextCustomer]    = React.useState(true)
  // Every automatic message about this appointment, and how a past visit went (2026-12-19).
  const [messagesOn,      setMessagesOn]      = React.useState(true)
  const [visitResult,     setVisitResult]     = React.useState<VisitResult>("")
  const [visitNotes,      setVisitNotes]      = React.useState("")
  const resetVisitChoices = () => {
    setTextCustomer(true)
    setMessagesOn(true)
    setVisitResult("")
    setVisitNotes("")
  }
  const bookAnywayRef = React.useRef(false)
  const errorBoxRef = React.useRef<HTMLDivElement>(null)
  const [error,           setError]           = React.useState<string | null>(null)
  React.useEffect(() => {
    if (error) errorBoxRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }, [error])
  const [pickerModalOpen, setPickerModalOpen] = React.useState(false)  // senior dev: inline vehicle picker
  const { user: currentUser } = useUser()
  const locationsQuery = useAppointmentLocations(open)
  const locationStores = locationsQuery.data?.stores ?? []

  const [formData, setFormData] = React.useState({
    title:            "",
    description:      "",
    startDate:        preselectedDate || todayInUtah(),
    startTime:        "",
    endDate:          preselectedDate || todayInUtah(),
    endTime:          "",
    location:         "",
    locationChoice:   NO_LOCATION,
    type:             "in-person",
    customTypeDetails: "",      // senior dev: label shown when type === "other"
    entryType:        (entryTypeLock || "appointment") as EntryType,
    conversationId:   preselectedConversation || "",
    participants:     [] as string[],
    guestEmails:      [] as string[],
    meetingLink:      "",
    notes:            "",
    isCustomerBooking: false,
    customerBooking:  { firstName: "", lastName: "", email: "", phone: "" },
  })

  const [customerErrors, setCustomerErrors] = React.useState<{
    firstName?: string; lastName?: string; email?: string; phone?: string;
  }>({})

  // senior dev: multiple vehicles (replaces single selectedVehicle)
  const [selectedVehicles, setSelectedVehicles] = React.useState<Vehicle[]>([])
  const [vehicleRemoval,   setVehicleRemoval]   = React.useState<VehicleRemoval | null>(null)
  const [draftMeta,         setDraftMeta]         = React.useState<AppointmentDraft["meta"] | null>(null)
  const draftLoadedRef = React.useRef(false)

  // ── Initializers ─────────────────────────────────────────────────────────────

  React.useEffect(() => {
    if (!open || draftLoadedRef.current) return
    // Today is read each time it opens: past dates can be saved now, so a page left open overnight must not keep yesterday's.
    const date = preselectedDate || todayInUtah()
    setFormData((prev) => ({ ...prev, startDate: date, endDate: date }))
  }, [open, preselectedDate])

  React.useEffect(() => {
    if (!open || draftLoadedRef.current || !preselectedTime) return
    const [hours, minutes] = preselectedTime.split(":").map(Number)
    if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return
    const start = new Date()
    start.setHours(hours, minutes, 0, 0)
    const end = new Date(start.getTime() + 60 * 60 * 1000)
    if (end.getDate() !== start.getDate()) end.setTime(new Date(start).setHours(23, 59, 0, 0))
    setFormData((prev) => ({ ...prev, startTime: start.toISOString(), endTime: end.toISOString() }))
  }, [open, preselectedTime])

  React.useEffect(() => {
    if (!open || draftLoadedRef.current) return
    if (preselectedConversation) setFormData((prev) => ({ ...prev, conversationId: preselectedConversation }))
  }, [open, preselectedConversation])

  React.useEffect(() => {
    if (!open) return
    if (!initialCustomerBooking && !forceCustomerBooking) return
    setFormData((prev) => ({
      ...prev,
      isCustomerBooking: forceCustomerBooking || prev.isCustomerBooking,
      // senior dev: auto-set type to test-drive for customer bookings
      type: (forceCustomerBooking || prev.isCustomerBooking) ? "test-drive" : prev.type,
      customerBooking: {
        firstName: initialCustomerBooking?.firstName || prev.customerBooking.firstName,
        lastName:  initialCustomerBooking?.lastName  || prev.customerBooking.lastName,
        email:     initialCustomerBooking?.email     || prev.customerBooking.email,
        phone:     initialCustomerBooking?.phone     || prev.customerBooking.phone,
      },
    }))
  }, [open, initialCustomerBooking, forceCustomerBooking])

  React.useEffect(() => {
    if (!entryTypeLock) return
    setFormData((prev) => ({ ...prev, entryType: entryTypeLock }))
  }, [entryTypeLock])

  // ── Draft persistence ─────────────────────────────────────────────────────

  const readDraft = React.useCallback((): AppointmentDraft | null => {
    if (typeof window === "undefined") return null
    const stored = sessionStorage.getItem(DRAFT_STORAGE_KEY)
    if (!stored) return null
    try {
      const parsed = JSON.parse(stored) as AppointmentDraft
      return parsed?.formData ? parsed : null
    } catch { return null }
  }, [])

  const clearDraft = React.useCallback(() => {
    if (typeof window === "undefined") return
    sessionStorage.removeItem(DRAFT_STORAGE_KEY)
    draftLoadedRef.current = false
  }, [])

  React.useEffect(() => {
    if (!open) { draftLoadedRef.current = false; setDraftMeta(null); return }
    const draft = readDraft()
    if (draft?.formData) {
      draftLoadedRef.current = true
      setFormData({
        ...draft.formData,
        locationChoice: draftLocationChoice(draft.formData.locationChoice, draft.formData.location),
        startDate: new Date(draft.formData.startDate),
        endDate: new Date(draft.formData.endDate),
      })
      setSelectedVehicles(draft.selectedVehicles || [])
      setDraftMeta(draft.meta || null)
    } else {
      draftLoadedRef.current = false
      setDraftMeta(null)
      setSelectedVehicles([])
    }
  }, [open, readDraft])

  // A hidden Dialog stays mounted, so clear request/validation state whenever
  // it is closed. This prevents a previous 409 (or validation error) from
  // leaking into the next create attempt, even if the parent closes it.
  React.useEffect(() => {
    if (open) return
    setError(null)
    setCustomerErrors({})
    setIsSubmitting(false)
    setPickerModalOpen(false)
    setVehicleRemoval(null)
  }, [open])

  // senior dev: auto-populate the current user as a default internal participant
  const autoPopulatedRef = React.useRef(false)

  React.useEffect(() => {
    if (!open) { autoPopulatedRef.current = false; return }
    if (autoPopulatedRef.current) return
    if (draftLoadedRef.current) { autoPopulatedRef.current = true; return }
    if (!currentUser?.id) return
    autoPopulatedRef.current = true
    setFormData((prev) =>
      prev.participants.includes(currentUser.id)
        ? prev
        : { ...prev, participants: [...prev.participants, currentUser.id] }
    )
  }, [open, currentUser?.id])

  // ── Helpers ───────────────────────────────────────────────────────────────

  // senior dev: toggle customer booking and auto-set meeting type
  const handleToggleCustomerBooking = (checked: boolean) => {
    setFormData((prev) => ({
      ...prev,
      isCustomerBooking:  checked,
      type:               checked ? "test-drive" : "in-person",
      customTypeDetails:  "",
      locationChoice:     prev.locationChoice === MEET_ROOM ? NO_LOCATION : prev.locationChoice,
    }))
  }

  // A Suprah Meet room is always a video call; its link is made on save.
  const handleLocationChoice = (value: string) => {
    setFormData((prev) => ({
      ...prev,
      locationChoice: value,
      ...(value === MEET_ROOM ? { type: "video", meetingLink: "", customTypeDetails: "" } : {}),
    }))
  }

  // Taking a vehicle off asks first, with the X or in the vehicle window (2026-12-19).
  const handleRemoveVehicle = (vehicle: Vehicle) => setVehicleRemoval({
    removed: [asRemoved(vehicle)],
    added: [],
    onKeep: () => undefined,
    onRemove: () => setSelectedVehicles((prev) => prev.filter((v) => v.id !== vehicle.id)),
  })

  const handlePickedVehicles = (vehicles: Vehicle[]) => {
    const dropped = selectedVehicles.filter((vehicle) => !vehicles.some((picked) => picked.id === vehicle.id))
    if (dropped.length === 0) { setSelectedVehicles(vehicles); return }
    const added = vehicles.filter((vehicle) => !selectedVehicles.some((current) => current.id === vehicle.id))
    setVehicleRemoval({
      removed: dropped.map(asRemoved),
      added: added.map(asRemoved),
      onKeep: () => setSelectedVehicles([...selectedVehicles, ...added]),
      onRemove: () => setSelectedVehicles(vehicles),
    })
  }

  // A new time or salesperson is checked again, so an earlier conflict (and its
  // Book anyway button) no longer applies (2026-12-15).
  const clearConflict = () => setError((current) => (isDoubleBooking(current) ? null : current))

  // ── Validation ────────────────────────────────────────────────────────────

  const validateCustomerBooking = (): boolean => {
    if (!formData.isCustomerBooking) return true
    const errors: typeof customerErrors = {}
    let valid = true
    if (!formData.customerBooking.firstName.trim()) { errors.firstName = "First name is required"; valid = false }
    if (!formData.customerBooking.lastName.trim())  { errors.lastName  = "Last name is required";  valid = false }
    const email = formData.customerBooking.email.trim()
    const phone = formData.customerBooking.phone.trim()
    const phoneDigits = phone.replace(/\D/g, "")
    const leadPhone = (initialCustomerBooking?.phone || "").trim()
    if (!email && !phone) { errors.phone = "Add a phone number, an email, or both."; valid = false }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { errors.email = "Enter a full email address."; valid = false }
    if (phone && phone !== leadPhone && phoneDigits.length !== 10 && !(phoneDigits.length === 11 && phoneDigits.startsWith("1"))) {
      errors.phone = "Enter a 10-digit phone number."; valid = false
    }
    setCustomerErrors(errors)
    return valid
  }

  const combineDateTime = (date: Date, timeString: string): string => {
    if (!timeString) return date.toISOString()
    const time = new Date(timeString)
    return mdtWallTimeToUtc(
      date.getFullYear(), date.getMonth() + 1, date.getDate(),
      time.getHours(), time.getMinutes(),
    ).toISOString()
  }

  // ── Submit ────────────────────────────────────────────────────────────────

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault()
    const allowDoubleBooking = bookAnywayRef.current
    bookAnywayRef.current = false
    setIsSubmitting(true)
    setError(null)

    try {
      if (formData.isCustomerBooking && !validateCustomerBooking()) {
        setError(CUSTOMER_DETAILS_ERROR)
        setIsSubmitting(false); return
      }
      // Appointments only ask for a start and last one hour (2026-12-15).
      const resolvedEntryType = entryTypeLock || formData.entryType
      const startOnly = resolvedEntryType === "appointment"
      if (!formData.startTime || (!startOnly && !formData.endTime)) {
        setError(startOnly ? "Please select a start time" : "Please select both start and end times")
        setIsSubmitting(false); return
      }

      const startDateTime = combineDateTime(formData.startDate, formData.startTime)
      const endDateTime   = startOnly ? appointmentEnd(startDateTime) : combineDateTime(formData.endDate, formData.endTime)

      if (new Date(endDateTime) <= new Date(startDateTime)) {
        setError("End time must be after start time"); setIsSubmitting(false); return
      }
      // A visit that already happened can be saved too, with how it went (2026-12-19).
      const visitTime = { passed: new Date(startDateTime) < new Date(), today: isTodayMDT(startDateTime) }
      if (formData.isCustomerBooking && visitTime.passed && visitResult && !visitNotes.trim()) {
        setError(`Outcome notes are required when marking as ${visitResult}.`); setIsSubmitting(false); return
      }
      if (!formData.isCustomerBooking && formData.participants.length === 0 && formData.guestEmails.length === 0) {
        setError("Please add at least one participant or guest"); setIsSubmitting(false); return
      }

      const resolvedExtraPayload = extraPayload  || draftMeta?.extraPayload

      const appointmentData: Record<string, unknown> = {
        title:             formData.title,
        description:       formData.description       || undefined,
        startTime:         startDateTime,
        endTime:           endDateTime,
        ...placePayload(formData.locationChoice, formData.location),
        type:              formData.type,
        // senior dev: attach customTypeDetails when type is "other"
        customTypeDetails: formData.type === "other"
          ? formData.customTypeDetails.trim() || undefined
          : undefined,
        entryType:         resolvedEntryType,
        conversationId:    formData.conversationId    || undefined,
        participants:      formData.isCustomerBooking ? [] : formData.participants,
        guestEmails:       formData.isCustomerBooking ? [] : (formData.guestEmails.length > 0 ? formData.guestEmails : undefined),
        meetingLink:       formData.locationChoice === MEET_ROOM ? undefined : formData.meetingLink || undefined,
        notes:             formData.notes             || undefined,
        // senior dev: multiple vehicle IDs
        vehicleIds:        selectedVehicles.map((v) => v.id),
        ...(resolvedExtraPayload || {}),
        ...(allowDoubleBooking ? { allowDoubleBooking: true } : {}),
      }

      if (formData.isCustomerBooking) {
        appointmentData.customerBooking = {
          firstName:         formData.customerBooking.firstName.trim(),
          lastName:          formData.customerBooking.lastName.trim(),
          email:             formData.customerBooking.email.toLowerCase().trim(),
          phone:             formData.customerBooking.phone.trim(),
          isCustomerBooking: true,
        }
        if (salespersonId) appointmentData.salespersonUserId = salespersonId
        Object.assign(appointmentData, bookingFields({
          time: visitTime, result: visitResult, notes: visitNotes, messagesOn, textBooked: textCustomer,
        }))
      }

      await onCreateAppointment(appointmentData)
      onOpenChange(false)

      setFormData({
        title: "", description: "", startDate: todayInUtah(), startTime: "", endDate: todayInUtah(), endTime: "",
        location: "", locationChoice: NO_LOCATION, type: "in-person", customTypeDetails: "", entryType: entryTypeLock || "appointment",
        conversationId: "", participants: [], guestEmails: [], meetingLink: "", notes: "",
        isCustomerBooking: false, customerBooking: { firstName: "", lastName: "", email: "", phone: "" },
      })
      setSelectedVehicles([])
      resetVisitChoices()
      clearDraft()
      setError(null)
      setCustomerErrors({})
    } catch (err: any) {
      // Known scheduling conflicts are an expected business-rule response, not
      // an application crash. Keep the rejected request so this modal can show
      // the backend's actionable message, but avoid console.error because the
      // Next.js development overlay treats logged Axios errors as runtime errors.
      const backendMessage = getAppointmentRequestErrorMessage(err)
      const requestErrorMessage =
        err?.response?.status === 409 && !isDoubleBooking(backendMessage) && !/time slot is no longer available/i.test(backendMessage)
          ? (typeof err?.response?.data?.message === "string" && err.response.data.message.trim()
              ? err.response.data.message.trim()
              : DUPLICATE_APPOINTMENT_MESSAGE)
          : backendMessage
      if (!isExpectedAppointmentSchedulingConflict(err, requestErrorMessage)) {
        console.error("Failed to create appointment:", err)
      }
      setError(requestErrorMessage)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      clearDraft()
      setError(null)
      setCustomerErrors({})
      setIsSubmitting(false)
      setPickerModalOpen(false)
      setSelectedVehicles([])
      resetVisitChoices()
      setDraftMeta(null)
      setFormData({
        title: "", description: "", startDate: todayInUtah(), startTime: "", endDate: todayInUtah(), endTime: "",
        location: "", locationChoice: NO_LOCATION, type: "in-person", customTypeDetails: "", entryType: entryTypeLock || "appointment",
        conversationId: "", participants: [], guestEmails: [], meetingLink: "", notes: "",
        isCustomerBooking: false, customerBooking: { firstName: "", lastName: "", email: "", phone: "" },
      })
    }
    onOpenChange(nextOpen)
  }

  const entryLabel = (entryTypeLock || formData.entryType).charAt(0).toUpperCase() +
    (entryTypeLock || formData.entryType).slice(1)
  const errorPresentation = error ? getAppointmentErrorPresentation(error) : null
  const pickedStart = formData.startTime ? new Date(combineDateTime(formData.startDate, formData.startTime)) : null
  const pickedStartPassed = Boolean(pickedStart && pickedStart < new Date())
  const visitOver = Boolean(pickedStart) && isVisitOver({ passed: pickedStartPassed, today: isTodayMDT(pickedStart!) }, visitResult)

  // The customer hears nothing about this one, so the notes under Location don't promise an email or text.
  const quiet = formData.isCustomerBooking && (visitOver || !messagesOn)

  return (
    <>
      <Dialog open={open} onOpenChange={handleDialogOpenChange}>
        <DialogContent className="flex w-[calc(100vw-1rem)] flex-col sm:max-w-2xl max-h-[90dvh] overflow-hidden p-0 gap-0 z-200">

          {/* ── Header ── */}
          <div className="flex shrink-0 items-center gap-3 px-4 pr-12 sm:px-6 sm:pr-12 pt-5 pb-4 border-b border-border bg-muted/20">
            <DialogHeader>
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                  <CalendarPlus className="h-4 w-4 text-primary" />
                </div>
                <DialogTitle className="text-lg font-bold [overflow-wrap:anywhere]">
                  Schedule New {entryLabel}
                </DialogTitle>
              </div>
            </DialogHeader>
          </div>

          {/* ── Scrollable body: takes the room left between header and footer, so the buttons are never cut off (2026-12-14) ── */}
          <div className="min-h-0 flex-1 overflow-y-auto modal-scrollbar px-4 sm:px-6 py-5">
            <form id="create-apt-form" onSubmit={handleSubmit} className="space-y-0">

              {errorPresentation && (
                <div
                  ref={errorBoxRef}
                  role="alert"
                  aria-live="assertive"
                  className="mb-4 w-full rounded-xl border border-destructive/35 bg-destructive/10 p-4 text-left"
                >
                  <div className="flex w-full items-start gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-destructive/15 text-destructive">
                      <AlertCircle className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold leading-5 text-destructive">
                        {errorPresentation.title}
                      </p>
                      <p className="mt-1 w-full whitespace-normal break-words text-sm leading-6 text-foreground">
                        {errorPresentation.message}
                      </p>
                      {errorPresentation.hint && (
                        <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                          {errorPresentation.hint}
                        </p>
                      )}
                      {errorPresentation.title === "Schedule conflict" && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="mt-3 h-9"
                          disabled={isSubmitting}
                          data-testid="book-anyway"
                          onClick={(event) => {
                            bookAnywayRef.current = true
                            event.currentTarget.form?.requestSubmit()
                          }}
                        >
                          Book anyway
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ── Entry Type ── */}
              <FormSection title="Entry Type" icon={<Calendar className="size-3.5" />}>
                {entryTypeLock ? (
                  <Badge variant="secondary" className="capitalize px-3 py-1 text-sm font-medium">
                    {entryTypeLock.replace("-", " ")}
                  </Badge>
                ) : (
                  <div className="grid grid-cols-2 gap-1 rounded-xl border bg-muted/50 p-1 xs:grid-cols-4">
                    {ENTRY_TYPES.map(({ id, label, color }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setFormData({ ...formData, entryType: id })}
                        className={cn(
                          "min-h-9 min-w-0 rounded-lg px-2 py-1.5 text-xs sm:text-sm font-medium transition-all [overflow-wrap:anywhere]",
                          formData.entryType === id
                            ? `bg-card shadow-sm ring-1 ring-border/60 ${color}`
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </FormSection>

              {/* ── Customer Booking toggle ── */}
              {formData.entryType === "appointment" && (
                <FormSection title="Booking Type" icon={<Users className="size-3.5" />}>
                  <CustomerBookingForm
                    isCustomerBooking={formData.isCustomerBooking}
                    onToggle={handleToggleCustomerBooking}
                    customerData={formData.customerBooking}
                    onChange={(field, value) => {
                      setFormData({ ...formData, customerBooking: { ...formData.customerBooking, [field]: value } })
                      setCustomerErrors((prev) =>
                        field === "email" || field === "phone"
                          ? { ...prev, email: undefined, phone: undefined }
                          : { ...prev, [field]: undefined },
                      )
                      setError((prev) => (prev === CUSTOMER_DETAILS_ERROR ? null : prev))
                    }}
                    errors={customerErrors}
                  />
                </FormSection>
              )}

              {/* ── Basic Info ── */}
              <FormSection title="Basic Info" icon={<StickyNote className="size-3.5" />}>
                <div className="space-y-1.5">
                  <FieldLabel htmlFor="title" required>Title</FieldLabel>
                  <Input
                    id="title"
                    placeholder={
                      formData.entryType === "appointment" ? "e.g. Vehicle Inspection" :
                      formData.entryType === "event"       ? "e.g. Team Meeting"       :
                      formData.entryType === "task"        ? "e.g. Complete Report"    :
                      "e.g. Call Client"
                    }
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    required
                    className="font-medium"
                  />
                </div>
                <div className="space-y-1.5">
                  <FieldLabel htmlFor="description">Description</FieldLabel>
                  <Textarea
                    id="description"
                    placeholder="Add details or agenda…"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    rows={2}
                    className="resize-none"
                  />
                </div>
              </FormSection>

              {/* ── Vehicles (senior dev: multiple, inline picker) ── */}
              <FormSection title="Vehicles" icon={<Car className="size-3.5" />}>
                <div className="space-y-2">
                  {selectedVehicles.map((vehicle) => (
                    <div key={vehicle.id} className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2.5 text-sm">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Car className="h-4 w-4 shrink-0 text-primary" />
                        <div className="min-w-0">
                          <p className="font-medium [overflow-wrap:anywhere]">{vehicle.year} {vehicle.make} {vehicle.model}</p>
                          <p className="text-xs text-muted-foreground">Stock #{vehicle.stockNumber}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveVehicle(vehicle)}
                        className="ml-2 shrink-0 h-11 w-11 sm:h-8 sm:w-8 flex items-center justify-center rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                        aria-label={`Remove ${asRemoved(vehicle).name}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => setPickerModalOpen(true)}
                    className="w-full rounded-lg border border-dashed border-border bg-muted/20 px-4 py-3 text-left transition-all hover:border-primary/50 hover:bg-muted/40"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium">
                          {selectedVehicles.length > 0 ? "Add more vehicles" : "Add vehicles"}
                        </p>
                        <p className="text-xs text-muted-foreground">Browse inventory and add cars to this appointment</p>
                      </div>
                      <Badge variant="secondary" className="text-[10px] shrink-0">Browse</Badge>
                    </div>
                  </button>
                </div>
              </FormSection>

              {/* ── Schedule ── */}
              <FormSection title="Schedule" icon={<Clock className="size-3.5" />}>
                {/* One field per row on phones, two from tablet width, so each field has room for its date (2026-12-15). */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <FieldLabel required>Start Date</FieldLabel>
                    <DatePicker
                      value={formData.startDate}
                      onChange={(date) => { if (date) { setFormData({ ...formData, startDate: date }); clearConflict() } }}
                      disablePastDates={false}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <FieldLabel required>Start Time</FieldLabel>
                    <TimePicker
                      value={formData.startTime}
                      onChange={(time) => { setFormData({ ...formData, startTime: time }); clearConflict() }}
                      placeholder="Select start time"
                    />
                  </div>
                  {/* Appointments last one hour, so they don't ask for an end (2026-12-15). */}
                  {(entryTypeLock || formData.entryType) !== "appointment" && (
                    <>
                      <div className="space-y-1.5">
                        <FieldLabel required>End Date</FieldLabel>
                        <DatePicker
                          value={formData.endDate}
                          onChange={(date) => date && setFormData({ ...formData, endDate: date })}
                          disablePastDates={false}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <FieldLabel required>End Time</FieldLabel>
                        <TimePicker
                          value={formData.endTime}
                          onChange={(time) => setFormData({ ...formData, endTime: time })}
                          placeholder="Select end time"
                        />
                      </div>
                    </>
                  )}
                </div>
                {formData.isCustomerBooking && pickedStartPassed && (
                  <VisitResultField
                    value={visitResult}
                    onChange={setVisitResult}
                    notes={visitNotes}
                    onNotesChange={setVisitNotes}
                    over={visitOver}
                    old={Boolean(pickedStart) && Date.now() - pickedStart!.getTime() > FOLLOW_UP_DAYS * 24 * 60 * 60 * 1000}
                  />
                )}
                {!formData.isCustomerBooking && pickedStartPassed && (
                  <p className="text-xs text-muted-foreground" data-testid="appointment-past-note">This time already passed. You can still save it.</p>
                )}
              </FormSection>

              {formData.isCustomerBooking && (
                <FormSection title="Salesperson" icon={<Users className="size-3.5" />}>
                  <div className="space-y-1.5">
                    <FieldLabel htmlFor="appointment-salesperson">Who will meet this customer?</FieldLabel>
                    <Select
                      value={salespersonId || NO_SALESPERSON}
                      onValueChange={(value) => { setSalespersonId(value === NO_SALESPERSON ? "" : value); clearConflict() }}
                    >
                      <SelectTrigger id="appointment-salesperson" data-testid="appointment-salesperson" className={FIELD_SELECT_FIT}><SelectValue /></SelectTrigger>
                      <SelectContent className="z-300">
                        <SelectItem value={NO_SALESPERSON}>No salesperson yet</SelectItem>
                        {salespersonId && !teamMembers.some((member) => member._id === salespersonId) && (
                          <SelectItem value={salespersonId}>Assigned rep</SelectItem>
                        )}
                        {teamMembers.map((member) => (
                          <SelectItem key={member._id} value={member._id}>{member.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-[11px] text-muted-foreground">
                      Times are checked against this salesperson&apos;s calendar, so two salespeople can each have a customer at the same time.
                    </p>
                  </div>
                </FormSection>
              )}

              {/* ── Participants & Guests ── */}
              {!formData.isCustomerBooking && (
                <FormSection title="Participants & Guests" icon={<Users className="size-3.5" />}>
                  <UserSearch
                    selectedUsers={formData.participants}
                    onSelectUsers={(ids) => setFormData({ ...formData, participants: ids })}
                    label="Internal Participants (Registered Users)"
                    placeholder="Search and select participants…"
                    multiple
                    knownUsers={currentUser ? [{
                      _id:      currentUser.id,
                      name:     currentUser.fullName,
                      fullName: currentUser.fullName,
                      email:    currentUser.primaryEmailAddress?.emailAddress || "",
                      avatar:   currentUser.imageUrl,
                    }] : []}
                  />
                  <GuestEmailInput
                    emails={formData.guestEmails}
                    onChange={(emails) => setFormData({ ...formData, guestEmails: emails })}
                  />
                </FormSection>
              )}

              {/* ── Meeting Details ── */}
              <FormSection title="Meeting Details" icon={<MapPin className="size-3.5" />}>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5 col-span-2 sm:col-span-1">
                    <FieldLabel htmlFor="type">Meeting Type</FieldLabel>
                    {/* senior dev: customer bookings get extra types (test-drive, meeting) */}
                    <Select
                      value={formData.type}
                      onValueChange={(value) => {
                        // The dropdown answers with an empty choice while its list changes; that blanked the type (2026-12-19).
                        if (!value) return
                        setFormData({
                          ...formData,
                          type: value,
                          customTypeDetails: "",
                          ...(formData.locationChoice === MEET_ROOM && value !== "video" ? { locationChoice: NO_LOCATION } : {}),
                        })
                      }}
                    >
                      <SelectTrigger id="type" className={FIELD_SELECT_FIT}><SelectValue /></SelectTrigger>
                      <SelectContent className="z-300">
                        {formData.isCustomerBooking ? (
                          <>
                            <SelectItem value="test-drive">Test Drive</SelectItem>
                            <SelectItem value="phone">Phone Call</SelectItem>
                            <SelectItem value="video-walkaround">Video Walkaround</SelectItem>
                            <SelectItem value="meeting">Meeting</SelectItem>
                            <SelectItem value="in-person">In-Person</SelectItem>
                            <SelectItem value="video">Video Call</SelectItem>
                            <SelectItem value="other">Other</SelectItem>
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
                  </div>

                  <div className="space-y-1.5 col-span-2 sm:col-span-1 min-w-0">
                    <FieldLabel htmlFor="appointment-location">Location</FieldLabel>
                    <Select value={formData.locationChoice} onValueChange={handleLocationChoice}>
                      <SelectTrigger id="appointment-location" data-testid="appointment-location" className={FIELD_SELECT_FIT}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="z-300">
                        <SelectItem value={NO_LOCATION}>Not set</SelectItem>
                        {storeCodeOf(formData.locationChoice) && !locationStores.some((store) => storeChoice(store.code) === formData.locationChoice) && (
                          <SelectItem value={formData.locationChoice}>{storeCodeOf(formData.locationChoice)}</SelectItem>
                        )}
                        {locationStores.map((store) => (
                          <SelectItem key={store.code} value={storeChoice(store.code)}>{store.name}</SelectItem>
                        ))}
                        {formData.isCustomerBooking && (locationsQuery.data?.meetRooms || formData.locationChoice === MEET_ROOM) && (
                          <SelectItem value={MEET_ROOM}>Suprah Meet room (video call)</SelectItem>
                        )}
                        <SelectItem value={OTHER_LOCATION}>Other address</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {locationsQuery.isLoading && (
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
                    <Loader2 className="size-3.5 animate-spin" /> Loading your stores…
                  </p>
                )}
                {locationsQuery.isError && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground" role="status">
                    <span>Couldn&apos;t load your stores. You can still pick Other address and type it.</span>
                    <Button type="button" variant="outline" size="sm" className="h-8" onClick={() => locationsQuery.refetch()}>
                      Try again
                    </Button>
                  </div>
                )}

                {(() => {
                  const code = storeCodeOf(formData.locationChoice)
                  const store = code ? locationStores.find((item) => item.code === code) : null
                  if (!store) return null
                  return store.address ? (
                    <p className="rounded-lg border bg-muted/30 px-3 py-2 text-xs leading-5 text-muted-foreground break-words" data-testid="appointment-store-address">
                      <MapPin className="mr-1 inline size-3.5 align-[-2px] text-primary" />
                      {quiet ? "Address:" : <>The customer&apos;s email and texts will show:</>}{" "}
                      <span className="font-medium text-foreground">{storeAddressText(store)}</span>
                    </p>
                  ) : (
                    <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs leading-5 text-amber-800 dark:text-amber-300 break-words" data-testid="appointment-store-address">
                      No address is saved for {store.name} yet, so only the store name will be sent. A manager can add it in Online booking settings.
                    </p>
                  )
                })()}

                {formData.locationChoice === OTHER_LOCATION && (
                  <div className="space-y-1.5">
                    <FieldLabel htmlFor="location">Address</FieldLabel>
                    <div className="relative">
                      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                      <Input
                        id="location"
                        placeholder="Street, city"
                        className="pl-9"
                        maxLength={300}
                        value={formData.location}
                        onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                        aria-describedby="location-hint"
                      />
                    </div>
                    <p id="location-hint" className="text-[11px] text-muted-foreground">
                      {quiet ? "Saved on the appointment for your team." : <>The customer&apos;s email and texts will show this address.</>}
                    </p>
                  </div>
                )}

                {formData.locationChoice === MEET_ROOM && (
                  <p className="rounded-lg border bg-muted/30 px-3 py-2 text-xs leading-5 text-muted-foreground break-words" data-testid="appointment-meet-note">
                    <Video className="mr-1 inline size-3.5 align-[-2px] text-primary" />
                    {pickedStartPassed ? (
                      "This time already passed, so no Suprah Meet room is made. The appointment only shows that it was a video call."
                    ) : (
                      <>
                        A private Suprah Meet room is made when you save, and its link is added to the customer&apos;s email and texts.
                        The customer waits in the lobby until {salespersonId ? "the salesperson lets" : "you let"} them in.
                      </>
                    )}
                  </p>
                )}

                {/* senior dev: custom type details when "other" is selected */}
                {formData.type === "other" && (
                  <div className="space-y-1.5">
                    <FieldLabel htmlFor="customTypeDetails" required>Specify Meeting Type</FieldLabel>
                    <Input
                      id="customTypeDetails"
                      placeholder="e.g. At Customer Showroom, Roadside Assist…"
                      value={formData.customTypeDetails}
                      onChange={(e) => setFormData({ ...formData, customTypeDetails: e.target.value })}
                      required
                    />
                  </div>
                )}

                {formData.isCustomerBooking && !visitOver && (
                  <CustomerMessagesField on={messagesOn} onChange={setMessagesOn}>
                    {messagesOn && (
                      <div className="flex items-start gap-3 border-t border-border pt-3" data-testid="appointment-text-customer">
                        <Checkbox
                          id="appointment-text-customer"
                          checked={textCustomer && !pickedStartPassed}
                          disabled={pickedStartPassed}
                          onCheckedChange={(checked) => setTextCustomer(checked === true)}
                          className="mt-0.5"
                        />
                        <div className="space-y-0.5">
                          <Label htmlFor="appointment-text-customer" className="text-sm font-normal leading-snug cursor-pointer">
                            Text the customer that they&apos;re booked
                          </Label>
                          <p className="text-[11px] text-muted-foreground" data-testid="appointment-text-customer-hint">
                            {pickedStartPassed
                              ? "This time already passed, so no booked text or reminder goes out."
                              : textCustomer
                                ? "Sends the booked text with the appointment type and time."
                                : "No booked text. Reminder texts before the visit still go out."}
                          </p>
                        </div>
                      </div>
                    )}
                  </CustomerMessagesField>
                )}

                {formData.type === "video-walkaround" && (
                  <p className="rounded-lg border bg-muted/30 px-3 py-2 text-xs leading-5 text-muted-foreground" data-testid="appointment-walkaround-note">
                    The customer is told their sales agent will send the video walkaround at this time. No dealership visit is implied.
                  </p>
                )}

                {formData.type === "video" && formData.locationChoice !== MEET_ROOM && (
                  <div className="space-y-1.5">
                    <FieldLabel htmlFor="meetingLink">Meeting Link</FieldLabel>
                    <div className="relative">
                      <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                      <Input
                        id="meetingLink"
                        type="url"
                        placeholder="https://zoom.us/j/… or Google Meet"
                        className="pl-9"
                        value={formData.meetingLink}
                        onChange={(e) => setFormData({ ...formData, meetingLink: e.target.value })}
                      />
                    </div>
                  </div>
                )}
              </FormSection>

              {/* ── Additional ── */}
              <FormSection title="Additional" icon={<StickyNote className="size-3.5" />}>
                {!formData.isCustomerBooking && (
                  <div className="space-y-1.5">
                    <FieldLabel htmlFor="conversation">Link to Conversation</FieldLabel>
                    <Select
                      value={formData.conversationId || "none"}
                      onValueChange={(value) =>
                        setFormData({ ...formData, conversationId: value === "none" ? "" : value })
                      }
                    >
                      <SelectTrigger id="conversation" className={FIELD_SELECT_FIT}>
                        <SelectValue placeholder="Select a conversation" />
                      </SelectTrigger>
                      <SelectContent className="z-300">
                        <SelectItem value="none">None</SelectItem>
                        {conversations.map((conv) => (
                          <SelectItem key={conv._id} value={conv._id}>
                            {conv.type === "group"
                              ? conv.name
                              : `Chat with ${conv.participants[0]?.fullName || conv.participants[0]?.name}`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="space-y-1.5">
                  <FieldLabel htmlFor="notes">Notes</FieldLabel>
                  <Textarea
                    id="notes"
                    placeholder="Additional notes or agenda items…"
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    rows={2}
                    className="resize-none"
                  />
                </div>
              </FormSection>

            </form>
          </div>

          {/* ── Footer ── */}
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border px-4 sm:px-6 py-4 bg-muted/10">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleDialogOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-apt-form"
              disabled={isSubmitting}
              className="bg-primary hover:bg-primary/90 gap-1.5 min-w-35"
            >
              {isSubmitting ? (
                <><Loader2 className="size-4 animate-spin" /> Creating…</>
              ) : (
                <><CalendarPlus className="size-4" /> Create {entryLabel}</>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* senior dev: inline VehiclePickerModal (replaces page navigation) */}
      <VehiclePickerModal
        open={pickerModalOpen}
        onOpenChange={setPickerModalOpen}
        initialSelectedVehicles={selectedVehicles}
        onConfirmSelection={handlePickedVehicles}
      />
      <RemoveVehicleDialog request={vehicleRemoval} onClose={() => setVehicleRemoval(null)} />
    </>
  )
}