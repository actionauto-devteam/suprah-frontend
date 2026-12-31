"use client"

import * as React from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "sonner"
import { apiClient } from "@/lib/api-client"
import { useAuth } from "@/providers/AuthProvider"
import { Loader2, ScanBarcode } from "lucide-react"
import { isAxiosError } from "axios"
import { DriverLicenseScanDialog, type LicenseAppliedValues } from "@/components/leads/DriverLicenseScanDialog"
import { formatSmsRecipient, type ComposerChannel } from "@/lib/api/leadComposer"
import { last10 } from "@/lib/phoneDialing"
import { probeTestDriveAgreementAvailable } from "@/lib/api/testDriveAgreement"

interface AddLeadModalProps {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  startWithScan?: boolean
  mode?: "add" | "message"
  onOpenLead?: (leadId: string, channel: ComposerChannel) => void
  onBookAppointment?: (leadId: string, date: Date, time: string) => void
  onCreatedForAgreement?: (leadId: string) => void
}

const utahToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(new Date())

type ContactLead = { _id: string; firstName?: string; lastName?: string; phone?: string; email?: string; status?: string }

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const contactName = (lead: ContactLead) => [lead.firstName, lead.lastName].filter(Boolean).join(" ").trim() || "No name"

type DuplicateMatch = { id: string; name: string; status: string; assignedRepName: string | null; matchedOn: "phone" | "email" }

type ShownMatch = { id: string; name: string; status?: string; detail: string; byPhone: boolean }

type PossibleMatch = {
  kind: "lead" | "customer"
  id: string
  name: string
  status: string | null
  email: string
  phone: string
  address: string
  sameAddress: boolean | null
}

const matchLabel = (match: PossibleMatch) =>
  match.sameAddress === true ? "Same name and address" : match.sameAddress === false ? "Same name, different address" : "Same name"

export function AddLeadModal({ isOpen, onOpenChange, startWithScan = false, mode = "add", onOpenLead, onBookAppointment, onCreatedForAgreement }: AddLeadModalProps) {
  const { getToken } = useAuth()

  const [firstName, setFirstName] = React.useState("")
  const [lastName, setLastName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [phone, setPhone] = React.useState("")
  const [address, setAddress] = React.useState("")
  const [scanOpen, setScanOpen] = React.useState(false)
  const [scanApplied, setScanApplied] = React.useState(false)
  const [vehicleYear, setVehicleYear] = React.useState("")
  const [vehicleMake, setVehicleMake] = React.useState("")
  const [vehicleModel, setVehicleModel] = React.useState("")
  const [location, setLocation] = React.useState("")
  const [comments, setComments] = React.useState("")
  const [apptDate, setApptDate] = React.useState("")
  const [apptTime, setApptTime] = React.useState("")
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [vehicleLocations, setVehicleLocations] = React.useState<string[]>([])
  const [matchResult, setMatchResult] = React.useState<{ key: string; matches: PossibleMatch[] } | null>(null)
  const [contactResult, setContactResult] = React.useState<{ key: string; leads: ContactLead[] } | null>(null)
  const [duplicateResult, setDuplicateResult] = React.useState<{ key: string; matches: DuplicateMatch[] } | null>(null)
  const duplicateBoxRef = React.useRef<HTMLDivElement>(null)
  const messaging = mode === "message"
  const [agreementAvailable, setAgreementAvailable] = React.useState(false)

  const matchFirst = firstName.trim()
  const matchLast = lastName.trim()
  const matchAddress = address.trim()
  const matchKey = `${matchFirst.toLowerCase()}|${matchLast.toLowerCase()}|${matchAddress.toLowerCase()}`
  const visibleMatches = scanApplied && matchResult?.key === matchKey ? matchResult.matches : []

  React.useEffect(() => {
    if (!isOpen || !scanApplied || !matchFirst || !matchLast) return
    let cancelled = false
    const timer = window.setTimeout(async () => {
      try {
        const token = await getToken()
        const res = await apiClient.get("/api/leads/possible-matches", {
          params: { firstName: matchFirst, lastName: matchLast, address: matchAddress || undefined },
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = res.data?.data || res.data
        if (!cancelled) setMatchResult({ key: matchKey, matches: Array.isArray(data?.matches) ? data.matches : [] })
      } catch {
        if (!cancelled) setMatchResult({ key: matchKey, matches: [] })
      }
    }, 400)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [isOpen, scanApplied, matchFirst, matchLast, matchAddress, matchKey, getToken])

  React.useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const token = await getToken()
        const res = await apiClient.get("/api/vehicles/filters", {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = res.data?.data || res.data
        if (!cancelled && Array.isArray(data?.locations)) {
          setVehicleLocations(data.locations)
        }
      } catch {}
    })()
    return () => {
      cancelled = true
    }
  }, [getToken])

  React.useEffect(() => {
    if (!isOpen || messaging || !onCreatedForAgreement) {
      setAgreementAvailable(false)
      return
    }
    let cancelled = false
    probeTestDriveAgreementAvailable()
      .then((available) => {
        if (!cancelled) setAgreementAvailable(available)
      })
      .catch(() => {
        if (!cancelled) setAgreementAvailable(false)
      })
    return () => {
      cancelled = true
    }
  }, [isOpen, messaging, onCreatedForAgreement])

  React.useEffect(() => {
    if (!isOpen) {
      setTimeout(() => {
        setFirstName("")
        setLastName("")
        setEmail("")
        setPhone("")
        setAddress("")
        setScanOpen(false)
        setScanApplied(false)
        setMatchResult(null)
        setContactResult(null)
        setDuplicateResult(null)
        setVehicleYear("")
        setVehicleMake("")
        setVehicleModel("")
        setLocation("")
        setComments("")
        setApptDate("")
        setApptTime("")
        setIsSubmitting(false)
      }, 300)
    }
  }, [isOpen])

  React.useEffect(() => {
    if (isOpen && startWithScan) setScanOpen(true)
  }, [isOpen, startWithScan])

  const trimmedEmail = email.trim()
  const trimmedPhone = phone.trim()
  const phoneDigits = trimmedPhone.replace(/\D/g, "")
  const phoneOk = !trimmedPhone || phoneDigits.length === 10 || (phoneDigits.length === 11 && phoneDigits.startsWith("1"))
  const emailOk = !trimmedEmail || EMAIL_PATTERN.test(trimmedEmail)
  const hasContact = Boolean(trimmedEmail || trimmedPhone)
  const wantsAppointment = Boolean(apptDate && apptTime)
  const apptHalfFilled = Boolean(apptDate) !== Boolean(apptTime)
  const apptInPast = Boolean(apptDate) && apptDate < utahToday()
  const isValid = Boolean(firstName.trim()) && hasContact && phoneOk && emailOk && !apptHalfFilled && !apptInPast

  const phoneKey = trimmedPhone && phoneOk ? last10(trimmedPhone) : ""
  const emailKey = trimmedEmail && emailOk ? trimmedEmail.toLowerCase() : ""
  const contactKey = `${phoneKey}|${emailKey}`
  const contactMatches = contactResult?.key === contactKey ? contactResult.leads : []
  const contactSearching = Boolean(phoneKey || emailKey) && contactResult?.key !== contactKey
  const serverMatches = duplicateResult?.key === contactKey ? duplicateResult.matches : []
  const shownMatches: ShownMatch[] = serverMatches.length
    ? serverMatches.map((match) => ({
        id: match.id,
        name: match.name,
        status: match.status,
        detail: `${match.assignedRepName ? `Rep: ${match.assignedRepName}` : "No rep yet"} · Same ${match.matchedOn}`,
        byPhone: match.matchedOn === "phone",
      }))
    : contactMatches.map((lead) => ({
        id: lead._id,
        name: contactName(lead),
        status: lead.status,
        detail: [formatSmsRecipient(lead.phone) || lead.phone, lead.email].filter(Boolean).join(" · "),
        byPhone: Boolean(phoneKey) && last10(lead.phone || "") === phoneKey,
      }))

  React.useEffect(() => {
    if (duplicateResult) duplicateBoxRef.current?.scrollIntoView?.({ block: "center", behavior: "smooth" })
  }, [duplicateResult])

  React.useEffect(() => {
    if (!isOpen || (!phoneKey && !emailKey)) return
    let cancelled = false
    const timer = window.setTimeout(async () => {
      const found = new Map<string, ContactLead>()
      for (const key of [phoneKey, emailKey].filter(Boolean)) {
        try {
          const token = await getToken()
          const res = await apiClient.get("/api/leads", {
            params: { search: key, limit: 10, page: 1 },
            headers: { Authorization: `Bearer ${token}` },
          })
          const leads: ContactLead[] = res.data?.data?.leads || []
          leads
            .filter((lead) => (key === phoneKey ? last10(lead.phone || "") === phoneKey : (lead.email || "").trim().toLowerCase() === emailKey))
            .forEach((lead) => found.set(lead._id, lead))
        } catch {}
      }
      if (!cancelled) setContactResult({ key: contactKey, leads: Array.from(found.values()).slice(0, 5) })
    }, 400)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [isOpen, phoneKey, emailKey, contactKey, getToken])

  const openExisting = (match: ShownMatch) => {
    onOpenChange(false)
    onOpenLead?.(match.id, match.byPhone ? "sms" : "email")
  }

  const applyLicenseScan = (values: LicenseAppliedValues) => {
    if (values.firstName !== undefined) setFirstName(values.firstName)
    if (values.lastName !== undefined) setLastName(values.lastName)
    if (values.address !== undefined) setAddress(values.address)
    setScanApplied(true)
  }

  const handleSubmit = async (addAnyway = false, sendAgreement = false) => {
    if (!isValid || isSubmitting || contactSearching) return
    if (sendAgreement && !trimmedPhone) {
      toast.error("Add a phone number so the test drive agreement can be texted.")
      return
    }
    setIsSubmitting(true)

    try {
      const token = await getToken()
      const res = await apiClient.post(
        "/api/leads/",
        {
          firstName: firstName.trim(),
          lastName: lastName.trim() || undefined,
          email: email.trim(),
          phone: phone.trim(),
          address: address.trim() || undefined,
          vehicle:
            vehicleYear.trim() || vehicleMake.trim() || vehicleModel.trim()
              ? { year: vehicleYear.trim(), make: vehicleMake.trim(), model: vehicleModel.trim() }
              : undefined,
          location: location.trim() || undefined,
          note: comments.trim() || undefined,
          duplicateCheck: true,
          ...(addAnyway ? { addAnyway: true } : {}),
        },
        { headers: { Authorization: `Bearer ${token}` } },
      )
      const created = res.data?.data
      toast.success(created?.assignedTo || created?.onlineRep ? "Lead added and assigned to you" : "Lead added")
      onOpenChange(false)
      const createdId: string | undefined = created?._id
      if (messaging && createdId) onOpenLead?.(createdId, trimmedPhone ? "sms" : "email")
      if (sendAgreement && createdId) onCreatedForAgreement?.(createdId)
      if (wantsAppointment && createdId) {
        const [year, month, day] = apptDate.split("-").map(Number)
        onBookAppointment?.(createdId, new Date(year, month - 1, day), apptTime)
      }
    } catch (err: unknown) {
      const data = isAxiosError<{ message?: string; code?: string; matches?: DuplicateMatch[] }>(err) ? err.response?.data : undefined
      if (data?.code === "possible_duplicate" && Array.isArray(data.matches) && data.matches.length > 0) {
        setDuplicateResult({ key: contactKey, matches: data.matches })
        return
      }
      const msg = data?.message || "Something went wrong. Please try again."
      toast.error(msg)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(90dvh)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{messaging ? "Message a customer" : "Add Lead"}</DialogTitle>
          <DialogDescription>
            {messaging
              ? "Add the customer's details, then write your message in their conversation."
              : "Manually add a customer to the CRM."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div className="space-y-1.5">
            <Button type="button" variant="outline" className="h-11 w-full sm:h-10" onClick={() => setScanOpen(true)}>
              <ScanBarcode className="h-4 w-4" />
              Scan driver&apos;s license
            </Button>
            {scanApplied && (
              <p role="status" className="text-xs text-emerald-700 dark:text-emerald-400">
                Name and address filled in from the license. Check them before adding the lead.
              </p>
            )}
            {visibleMatches.length > 0 && (
              <div
                role="status"
                data-testid="license-possible-matches"
                className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs dark:border-amber-500/40 dark:bg-amber-950/30"
              >
                <p className="font-semibold text-amber-900 dark:text-amber-200">This person may already be in the CRM</p>
                <p className="mt-0.5 text-amber-800 dark:text-amber-300">
                  Check these before adding a new lead. Nothing is combined for you.
                </p>
                <ul className="mt-2 space-y-1.5">
                  {visibleMatches.map((match) => (
                    <li
                      key={`${match.kind}-${match.id}`}
                      className="flex items-center justify-between gap-2 rounded-md bg-white/80 px-2.5 py-2 dark:bg-black/20"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">
                          {match.name}
                          <span className="font-normal text-muted-foreground">
                            {" "}
                            · {match.kind === "customer" ? "Customer record" : `Lead${match.status ? ` (${match.status})` : ""}`}
                          </span>
                        </p>
                        <p className="truncate text-muted-foreground">
                          {match.address || match.phone || match.email || "No contact details saved"}
                        </p>
                        <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">{matchLabel(match)}</p>
                      </div>
                      <a
                        href={match.kind === "customer" ? `/crm/customers/${match.id}` : `/crm/leads?leadId=${match.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 shrink-0 items-center rounded-md border bg-background px-3 font-medium text-foreground hover:bg-muted"
                      >
                        Open
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="add-lead-first-name">First name *</Label>
              <Input
                id="add-lead-first-name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Jordan"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="add-lead-last-name">Last name</Label>
              <Input
                id="add-lead-last-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Lee"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-lead-email">{trimmedPhone ? "Email (optional)" : "Email *"}</Label>
            <Input
              id="add-lead-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="jordan@example.com"
              aria-invalid={!emailOk}
            />
            {!emailOk && (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                Enter a full email address.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-lead-phone">{trimmedEmail ? "Phone (optional)" : "Phone *"}</Label>
            <Input
              id="add-lead-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(801) 555-0100"
              aria-invalid={!phoneOk}
            />
            {!phoneOk && (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                Enter a 10-digit phone number.
              </p>
            )}
            {!hasContact && (
              <p className="text-xs text-muted-foreground">Add a phone number, an email, or both.</p>
            )}
          </div>

          {shownMatches.length > 0 && (
            <div
              ref={duplicateBoxRef}
              role={serverMatches.length ? "alert" : "status"}
              data-testid={serverMatches.length ? "add-lead-duplicate-warning" : "add-lead-contact-matches"}
              className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs dark:border-amber-500/40 dark:bg-amber-950/30"
            >
              <p className="font-semibold text-amber-900 dark:text-amber-200">Already in your leads</p>
              <p className="mt-0.5 text-amber-800 dark:text-amber-300">
                {serverMatches.length
                  ? "This customer already has an open card. Open it instead, or add a new lead anyway."
                  : "Open their conversation instead of adding them again."}
              </p>
              <ul aria-label="Matching leads" className="mt-2 space-y-1.5">
                {shownMatches.map((match) => (
                  <li
                    key={match.id}
                    data-testid="add-lead-duplicate-match"
                    className="flex flex-col gap-2 rounded-md bg-white/80 px-2.5 py-2 sm:flex-row sm:items-center sm:justify-between dark:bg-black/20"
                  >
                    <div className="min-w-0">
                      <p className="break-words font-medium text-foreground sm:truncate">
                        {match.name}
                        {match.status && <span className="font-normal text-muted-foreground"> · {match.status}</span>}
                      </p>
                      <p className="break-words text-muted-foreground sm:truncate">{match.detail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openExisting(match)}
                      className="inline-flex h-9 w-full shrink-0 items-center justify-center rounded-md border bg-background px-3 font-medium text-foreground hover:bg-muted sm:w-auto"
                    >
                      Open conversation
                    </button>
                  </li>
                ))}
              </ul>
              {serverMatches.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleSubmit(true)}
                  disabled={isSubmitting}
                  className="mt-2 h-10 w-full"
                  data-testid="add-lead-anyway"
                >
                  {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add as a new lead anyway"}
                </Button>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="add-lead-address">Address</Label>
            <Input
              id="add-lead-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="123 Main St, Salt Lake City, UT 84101"
            />
          </div>

          <div className="grid grid-cols-[0.8fr_1fr_1fr] gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="add-lead-vehicle-year">Year</Label>
              <Input
                id="add-lead-vehicle-year"
                value={vehicleYear}
                onChange={(e) => setVehicleYear(e.target.value)}
                placeholder="2024"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="add-lead-vehicle-make">Make</Label>
              <Input
                id="add-lead-vehicle-make"
                value={vehicleMake}
                onChange={(e) => setVehicleMake(e.target.value)}
                placeholder="Toyota"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="add-lead-vehicle-model">Model</Label>
              <Input
                id="add-lead-vehicle-model"
                value={vehicleModel}
                onChange={(e) => setVehicleModel(e.target.value)}
                placeholder="Camry"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-lead-location">Location</Label>
            <Input
              id="add-lead-location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Orem"
              list="add-lead-location-options"
            />
            <datalist id="add-lead-location-options">
              {vehicleLocations.map((loc) => (
                <option key={loc} value={loc} />
              ))}
            </datalist>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-lead-comments">Note for the team</Label>
            <Textarea
              id="add-lead-comments"
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder="Optional. Only your team sees this, never the customer."
              rows={3}
              maxLength={5000}
            />
          </div>

          {onBookAppointment && (
            <div className="space-y-1.5">
              <Label htmlFor="add-lead-appt-date">Appointment (optional)</Label>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  id="add-lead-appt-date"
                  type="date"
                  value={apptDate}
                  min={utahToday()}
                  onChange={(e) => setApptDate(e.target.value)}
                  aria-label="Appointment date"
                  data-testid="add-lead-appt-date"
                />
                <Input
                  id="add-lead-appt-time"
                  type="time"
                  value={apptTime}
                  onChange={(e) => setApptTime(e.target.value)}
                  aria-label="Appointment time"
                  data-testid="add-lead-appt-time"
                />
              </div>
              <p className={apptHalfFilled || apptInPast ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
                {apptInPast
                  ? "Pick today or a later date."
                  : apptHalfFilled
                    ? "Add both a date and a time, or leave both empty."
                    : "Utah time. After you add the lead, you'll pick who meets the customer and save the appointment."}
              </p>
            </div>
          )}
        </div>

        {isValid && contactSearching && (
          <p role="status" className="text-xs text-muted-foreground" data-testid="add-lead-checking">
            Checking if this customer is already in your leads…
          </p>
        )}
        <Button onClick={() => void handleSubmit()} disabled={!isValid || isSubmitting || contactSearching} className="w-full" data-testid="add-lead-submit">
          {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : messaging ? "Add lead and open conversation" : "Add Lead"}
        </Button>
        {!messaging && onCreatedForAgreement && agreementAvailable ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleSubmit(false, true)}
            disabled={!isValid || isSubmitting || contactSearching}
            className="w-full"
            data-testid="add-lead-send-agreement"
          >
            Add lead and text test drive agreement
          </Button>
        ) : null}
        {!messaging && onCreatedForAgreement && agreementAvailable ? (
          <p className="text-xs text-muted-foreground" data-testid="add-lead-agreement-hint">
            Next you will confirm the test drive store and vehicles before the link is texted.
          </p>
        ) : null}

        <DriverLicenseScanDialog
          open={scanOpen}
          onOpenChange={setScanOpen}
          current={{ firstName, lastName, address }}
          onApply={applyLicenseScan}
          saveHint={messaging ? "Nothing is saved until you press Add lead and open conversation." : "Nothing is saved until you press Add Lead."}
        />
      </DialogContent>
    </Dialog>
  )
}
