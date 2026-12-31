"use client"

import * as React from "react"
import { UserCog, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { useQueryClient } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { PasteDateInput } from "@/components/ui/paste-date-input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { apiClient } from "@/lib/api-client"
import { DEPARTMENTS } from "@/lib/departments"
import { useCrmUser } from "@/hooks/useCrmUser"
import { refreshAssistantSenders } from "@/hooks/useAssistantSenders"
import { assignedLocationIdFrom, locationAddressText, type CrmLocation } from "@/lib/crmLocations"


interface EditUserForm {
  fullName: string
  email: string
  role: string

  hireDate: string
  birthday: string
  gender: string
  department: string
  screenshotExempt: boolean
  locationRequiredOverride: "default" | "required" | "exempt"
  monitoringModeOverride: "default" | "off" | "always" | "switching"
  trayDeviceAuthOverride: "default" | "on" | "off"
  deviceSwitchOverride: "default" | "on" | "off"
  autoSwitchOverride: "default" | "on" | "off"
  desktopLocationOverride: "default" | "on" | "off"
  payrollLocation: "" | "Utah" | "Philippines"
  hourlyTrackingExempt: boolean
  otWarningExempt: boolean
  payrollAccess: boolean
  isAssistant: boolean
  assignedLocationId: string
}

interface FormErrors {
  fullName?: string
  email?: string
  role?: string
  department?: string
}

interface EditUserModalProps {
  open: boolean
  onClose: () => void
  token: string
  user: {
    _id: string
    fullName: string
    email: string
    role: string

    hireDate?: string
    birthday?: string
    gender?: string | null
    department?: string | null
    screenshotExempt?: boolean
    locationRequiredOverride?: "default" | "required" | "exempt"
    monitoringModeOverride?: "default" | "off" | "always" | "switching"
    trayDeviceAuthOverride?: "default" | "on" | "off"
    deviceSwitchOverride?: "default" | "on" | "off"
    autoSwitchOverride?: "default" | "on" | "off"
    desktopLocationOverride?: "default" | "on" | "off"
    payrollLocation?: "Utah" | "Philippines" | null
    hourlyTrackingExempt?: boolean
    otWarningExempt?: boolean
    payrollAccess?: boolean
    isAssistant?: boolean
    assignedLocationId?: string | null
  } | null
  onUpdated?: () => void
  previewLocations?: CrmLocation[]
}


const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validate(form: EditUserForm): FormErrors {
  const errors: FormErrors = {}
  if (!form.fullName.trim()) errors.fullName = "Full name is required."
  if (!form.email.trim()) {
    errors.email = "Email is required."
  } else if (!EMAIL_RE.test(form.email.trim())) {
    errors.email = "Enter a valid email address."
  }
  if (!form.role) errors.role = "Please select a role."
  if (!form.department) errors.department = "Please select a department."
  return errors
}


export function EditUserModal({ open, onClose, token, user, onUpdated, previewLocations }: EditUserModalProps) {
  const [submitting, setSubmitting] = React.useState(false)
  const { user: actor } = useCrmUser()
  const queryClient = useQueryClient()
  const isSelf = !!actor?.email && !!user?.email && actor.email.toLowerCase() === user.email.toLowerCase()
  const canGrantPayroll = !!actor?.payrollAccess && !isSelf
  const [errors, setErrors] = React.useState<FormErrors>({})
  const [stores, setStores] = React.useState<CrmLocation[]>(previewLocations || [])
  const [storesError, setStoresError] = React.useState<string | null>(null)
  const [form, setForm] = React.useState<EditUserForm>({
    fullName: "",
    email: "",
    role: "",

    hireDate: "",
    birthday: "",
    gender: "",
    department: "",
    screenshotExempt: false,
    locationRequiredOverride: "default",
    monitoringModeOverride: "default",
    trayDeviceAuthOverride: "default",
    deviceSwitchOverride: "default",
    autoSwitchOverride: "default",
    desktopLocationOverride: "default",
    payrollLocation: "",
    hourlyTrackingExempt: false,
    otWarningExempt: false,
    payrollAccess: false,
    isAssistant: false,
    assignedLocationId: "",
  })

  React.useEffect(() => {
    if (previewLocations) {
      setStores(previewLocations)
      setStoresError(null)
      return
    }
    if (!open || !token) return
    let cancelled = false
    const load = async () => {
      try {
        const res = await apiClient.get("/api/crm/locations?status=active", { headers: { Authorization: `Bearer ${token}` } })
        const data = res.data?.data || res.data
        if (!cancelled) {
          setStores(Array.isArray(data?.locations) ? data.locations : [])
          setStoresError(null)
        }
      } catch {
        if (!cancelled) {
          setStores([])
          setStoresError("Could not load stores.")
        }
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [open, token, previewLocations])

  React.useEffect(() => {
    if (user) {
      setForm({
        fullName: user.fullName,
        email: user.email,
        role: user.role,

        hireDate: user.hireDate?.split("T")[0] ?? "",
        birthday: user.birthday?.split("T")[0] ?? "",
        gender: user.gender ?? "",
        department: user.department ?? "",
        screenshotExempt: !!user.screenshotExempt,
        locationRequiredOverride: user.locationRequiredOverride ?? "default",
        monitoringModeOverride: user.monitoringModeOverride ?? "default",
        trayDeviceAuthOverride: user.trayDeviceAuthOverride ?? "default",
        deviceSwitchOverride: user.deviceSwitchOverride ?? "default",
        autoSwitchOverride: user.autoSwitchOverride ?? "default",
        desktopLocationOverride: user.desktopLocationOverride ?? "default",
        payrollLocation: user.payrollLocation ?? "",
        hourlyTrackingExempt: !!user.hourlyTrackingExempt,
        otWarningExempt: !!user.otWarningExempt,
        payrollAccess: !!user.payrollAccess,
        isAssistant: !!user.isAssistant,
        assignedLocationId: assignedLocationIdFrom(user.assignedLocationId) || "",
      })
      setErrors({})
    }
  }, [user])

  const handleClose = () => {
    if (submitting) return
    setErrors({})
    onClose()
  }

  const setField = (k: keyof EditUserForm) =>
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setForm((p) => ({ ...p, [k]: e.target.value }))
      if (k in errors) setErrors((p) => ({ ...p, [k]: undefined }))
    }

  const setRole = (v: string) => {
    setForm((p) => ({ ...p, role: v }))
    if (errors.role) setErrors((p) => ({ ...p, role: undefined }))
  }

  const handleSubmit = async () => {
    if (submitting || !user) return

    const fieldErrors = validate(form)
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors)
      return
    }

    setSubmitting(true)
    try {
      await apiClient.patch(
        `/api/crm/users/${user._id}`,
        {
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          role: form.role,
          hireDate: form.hireDate || undefined,
          birthday: form.birthday || undefined,

          gender: form.gender || undefined,
          department: form.department,
          screenshotExempt: form.screenshotExempt,
          locationRequiredOverride: form.locationRequiredOverride,
          monitoringModeOverride: form.monitoringModeOverride,
          trayDeviceAuthOverride: form.trayDeviceAuthOverride,
          deviceSwitchOverride: form.deviceSwitchOverride,
          autoSwitchOverride: form.autoSwitchOverride,
          desktopLocationOverride: form.desktopLocationOverride,
          payrollLocation: form.payrollLocation || null,
          hourlyTrackingExempt: form.hourlyTrackingExempt,
          otWarningExempt: form.otWarningExempt,
          ...(canGrantPayroll && { payrollAccess: form.payrollAccess }),
          isAssistant: form.isAssistant,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      )

      const previousStore = assignedLocationIdFrom(user.assignedLocationId) || ""
      if (form.assignedLocationId !== previousStore) {
        await apiClient.patch(
          `/api/crm/users/${user._id}/assigned-location`,
          { locationId: form.assignedLocationId || null },
          { headers: { Authorization: `Bearer ${token}` } },
        )
      }

      toast.success("User updated successfully")
      if (form.isAssistant !== !!user.isAssistant) void refreshAssistantSenders(queryClient)
      onUpdated?.()
      handleClose()
    } catch (err: any) {
      const msg = err?.response?.data?.message || "Failed to update user. Try again."
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md max-h-[92dvh] sm:max-h-[85dvh] rounded-2xl p-0 overflow-hidden gap-0 flex flex-col">

        {/* Header — pinned */}
        <DialogHeader className="shrink-0 px-6 pt-6 pb-5 border-b border-border/40 space-y-2">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-blue-500/10 flex items-center justify-center">
              <UserCog className="h-4 w-4 text-blue-500" />
            </div>
            <div>
              <DialogTitle className="text-sm font-bold">Edit User</DialogTitle>
              <DialogDescription className="text-[11px] text-muted-foreground/50 mt-0.5">
                Update account details and role.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Form — the single scroll owner between the pinned header and footer */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">

          {/* Full Name */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground/60 uppercase tracking-wider">
              Full Name
            </Label>
            <Input
              placeholder="e.g. Juan dela Cruz"
              value={form.fullName}
              onChange={setField("fullName")}
              className={`h-10 rounded-xl text-sm border-border/50 focus-visible:ring-blue-500/30 ${errors.fullName ? "border-red-400 focus-visible:ring-red-400/30" : ""}`}
            />
            {errors.fullName && (
              <p className="text-[11px] text-red-500">{errors.fullName}</p>
            )}
          </div>

          {/* Email */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground/60 uppercase tracking-wider">
              Email
            </Label>
            <Input
              type="email"
              placeholder="juan@actionauto.com"
              value={form.email}
              onChange={setField("email")}
              className={`h-10 rounded-xl text-sm border-border/50 focus-visible:ring-blue-500/30 ${errors.email ? "border-red-400 focus-visible:ring-red-400/30" : ""}`}
            />
            {errors.email && (
              <p className="text-[11px] text-red-500">{errors.email}</p>
            )}
          </div>

          {/* Role */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground/60 uppercase tracking-wider">
              Role
            </Label>
            <Select value={form.role} onValueChange={setRole}>
              <SelectTrigger className={`h-10 rounded-xl text-sm border-border/50 focus:ring-blue-500/30 ${errors.role ? "border-red-400 focus:ring-red-400/30" : ""}`}>
                <SelectValue placeholder="Select a role" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="employee" className="rounded-lg text-sm">
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Employee
                  </div>
                </SelectItem>
                <SelectItem value="manager" className="rounded-lg text-sm">
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                    Manager
                  </div>
                </SelectItem>
                <SelectItem value="admin" className="rounded-lg text-sm">
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />
                    Admin
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
            {errors.role && (
              <p className="text-[11px] text-red-500">{errors.role}</p>
            )}
          </div>

          {/* Hire Date + Birthday row */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-muted-foreground/60 uppercase tracking-wider flex items-center gap-1.5">
                Hire Date
                <span className="text-[9px] font-bold text-muted-foreground/40 bg-muted/30 px-1.5 py-0.5 rounded-full normal-case tracking-normal">
                  Optional
                </span>
              </Label>
              <PasteDateInput
                value={form.hireDate}
                onChange={(v) => setForm((p) => ({ ...p, hireDate: v }))}
                className="h-10 rounded-xl text-sm border-border/50 focus-visible:ring-blue-500/30"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-muted-foreground/60 uppercase tracking-wider flex items-center gap-1.5">
                Birthday
                <span className="text-[9px] font-bold text-muted-foreground/40 bg-muted/30 px-1.5 py-0.5 rounded-full normal-case tracking-normal">
                  Optional
                </span>
              </Label>
              <PasteDateInput
                value={form.birthday}
                onChange={(v) => setForm((p) => ({ ...p, birthday: v }))}
                className="h-10 rounded-xl text-sm border-border/50 focus-visible:ring-blue-500/30"
              />
            </div>
          </div>

          {/* Gender + Department row */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-muted-foreground/60 uppercase tracking-wider flex items-center gap-1.5">
                Gender
                <span className="text-[9px] font-bold text-muted-foreground/40 bg-muted/30 px-1.5 py-0.5 rounded-full normal-case tracking-normal">
                  Optional
                </span>
              </Label>
              <Select value={form.gender} onValueChange={(v) => setForm((p) => ({ ...p, gender: v }))}>
                <SelectTrigger className="h-10 rounded-xl text-sm border-border/50 focus:ring-blue-500/30">
                  <SelectValue placeholder="Select gender" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="male" className="rounded-lg text-sm">Male</SelectItem>
                  <SelectItem value="female" className="rounded-lg text-sm">Female</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-muted-foreground/60 uppercase tracking-wider">
                Department <span className="text-red-500">*</span>
              </Label>
              <Select value={form.department} onValueChange={(v) => { setForm((p) => ({ ...p, department: v })); setErrors((p) => ({ ...p, department: undefined })) }}>
                <SelectTrigger className={`h-10 rounded-xl text-sm border-border/50 focus:ring-blue-500/30 ${errors.department ? "border-red-400 focus:ring-red-400/30" : ""}`}>
                  <SelectValue placeholder="Select dept." />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {DEPARTMENTS.map((d) => (
                    <SelectItem key={d.key} value={d.key} className="rounded-lg text-sm">{d.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.department && (
                <p className="text-[11px] text-red-500">{errors.department}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground/60 uppercase tracking-wider">
              Assigned Store
            </Label>
            <p className="text-[11px] text-muted-foreground/60">Default store for this person&apos;s test drive agreements. They can still switch stores before sending.</p>
            <Select
              value={form.assignedLocationId || "unassigned"}
              onValueChange={(value) => setForm((p) => ({ ...p, assignedLocationId: value === "unassigned" ? "" : value }))}
            >
              <SelectTrigger className="h-10 rounded-xl text-sm border-border/50 focus:ring-blue-500/30" data-testid="edit-user-assigned-store">
                <SelectValue placeholder="Select a store" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="unassigned" className="rounded-lg text-sm">No assigned store</SelectItem>
                {form.assignedLocationId && !stores.some((store) => store.id === form.assignedLocationId) && (
                  <SelectItem value={form.assignedLocationId} className="rounded-lg text-sm">Current store</SelectItem>
                )}
                {stores.map((store) => (
                  <SelectItem key={store.id} value={store.id} className="rounded-lg text-sm">
                    {store.name}{locationAddressText(store) ? ` · ${locationAddressText(store)}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {storesError && <p className="text-[11px] text-red-500">{storesError}</p>}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-border/50 p-3">
            <div>
              <Label htmlFor="edit-user-assistant" className="text-xs font-semibold text-foreground">Assistant / BDC Account</Label>
              <p className="text-[11px] text-muted-foreground/60 mt-0.5">Messages from this account show an Assistant tag. Their texts, calls and emails don&apos;t count as rep credit on the Leaderboard or By Salesperson, and leads they answer first are not assigned to them.</p>
            </div>
            <Switch
              id="edit-user-assistant"
              data-testid="edit-user-assistant-switch"
              checked={form.isAssistant}
              onCheckedChange={(checked) => setForm((p) => ({ ...p, isAssistant: checked }))}
            />
          </div>

          {/* Screenshot Exemption */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border/50 p-3">
            <div>
              <Label className="text-xs font-semibold text-foreground">Exempt from Screenshot Monitoring</Label>
              <p className="text-[11px] text-muted-foreground/60 mt-0.5">Tray app will not capture screenshots for this account, regardless of department.</p>
            </div>
            <Switch
              checked={form.screenshotExempt}
              onCheckedChange={(checked) => setForm((p) => ({ ...p, screenshotExempt: checked }))}
            />
          </div>

          {/* Hourly Tracking Exemption — commission-based roles (sales, finance managers, etc.) */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border/50 p-3">
            <div>
              <Label className="text-xs font-semibold text-foreground">Exempt from Hourly Tracking Reports</Label>
              <p className="text-[11px] text-muted-foreground/60 mt-0.5">Hides this account from the Payroll Status report — for commission-based roles that don&apos;t clock in/out.</p>
            </div>
            <Switch
              checked={form.hourlyTrackingExempt}
              onCheckedChange={(checked) => setForm((p) => ({ ...p, hourlyTrackingExempt: checked }))}
            />
          </div>

          {canGrantPayroll && (form.role === "admin" || form.role === "manager") && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/50 p-3">
              <div>
                <Label className="text-xs font-semibold text-foreground">View Users Access</Label>
                <p className="text-[11px] text-muted-foreground/60 mt-0.5">Shows the View Users button in Timeproof. Lets this person see everyone&apos;s time records, screenshots, idle recordings, Payout Calculator, hourly rate, Payroll Status, and OT Report. Their own Timeproof is always visible to them.</p>
              </div>
              <Switch
                checked={form.payrollAccess}
                onCheckedChange={(checked) => setForm((p) => ({ ...p, payrollAccess: checked }))}
              />
            </div>
          )}

          {/* OT Warning Flag Exemption — hides the 43h heads-up badge only, OT pay still computes normally */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border/50 p-3">
            <div>
              <Label className="text-xs font-semibold text-foreground">Exempt from OT Warning Flag</Label>
              <p className="text-[11px] text-muted-foreground/60 mt-0.5">Hides the 43h+ overtime warning badge on Payroll Status for this person. Their overtime pay still calculates and pays out normally — this only silences the heads-up alert.</p>
            </div>
            <Switch
              checked={form.otWarningExempt}
              onCheckedChange={(checked) => setForm((p) => ({ ...p, otWarningExempt: checked }))}
            />
          </div>

          {/* Location Requirement Override */}
          <div className="rounded-xl border border-border/50 p-3 space-y-2">
            <div>
              <Label className="text-xs font-semibold text-foreground">Location Requirement</Label>
              <p className="text-[11px] text-muted-foreground/60 mt-0.5">
                Overrides this account&apos;s department setting for TimeProof location sharing — use only for exceptions.
              </p>
            </div>
            <Select
              value={form.locationRequiredOverride}
              onValueChange={(v) => setForm((p) => ({ ...p, locationRequiredOverride: v as EditUserForm["locationRequiredOverride"] }))}
            >
              <SelectTrigger className="rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="default" className="rounded-lg text-sm">Follow Department Default</SelectItem>
                <SelectItem value="required" className="rounded-lg text-sm">Always Required</SelectItem>
                <SelectItem value="exempt" className="rounded-lg text-sm">Always Exempt</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Monitoring Mode Override */}
          <div className="rounded-xl border border-border/50 p-3 space-y-2">
            <div>
              <Label className="text-xs font-semibold text-foreground">Monitoring Mode</Label>
              <p className="text-[11px] text-muted-foreground/60 mt-0.5">
                Overrides this account&apos;s department monitoring mode. Switching = screenshots on desktop, GPS location on mobile.
              </p>
            </div>
            <Select
              value={form.monitoringModeOverride}
              onValueChange={(v) => setForm((p) => ({ ...p, monitoringModeOverride: v as EditUserForm["monitoringModeOverride"] }))}
            >
              <SelectTrigger className="rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="default" className="rounded-lg text-sm">Follow Department Default</SelectItem>
                <SelectItem value="off" className="rounded-lg text-sm">Screenshots Only</SelectItem>
                <SelectItem value="always" className="rounded-lg text-sm">Mobile / GPS Only</SelectItem>
                <SelectItem value="switching" className="rounded-lg text-sm">Switching (Desktop + Mobile)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-xl border border-border/50 p-3 space-y-2">
            <div>
              <Label className="text-xs font-semibold text-foreground">Tray App Sign-in</Label>
              <p className="text-[11px] text-muted-foreground/60 mt-0.5">
                Lets this account&apos;s TimeProof tray app sign in on its own from a registered computer. Choose On to try it for one person before it is rolled out to everyone.
              </p>
            </div>
            <Select
              value={form.trayDeviceAuthOverride}
              onValueChange={(v) => setForm((p) => ({ ...p, trayDeviceAuthOverride: v as EditUserForm["trayDeviceAuthOverride"] }))}
            >
              <SelectTrigger className="rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="default" className="rounded-lg text-sm">Follow Server Setting</SelectItem>
                <SelectItem value="on" className="rounded-lg text-sm">On</SelectItem>
                <SelectItem value="off" className="rounded-lg text-sm">Off</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-xl border border-border/50 p-3 space-y-2">
            <div>
              <Label className="text-xs font-semibold text-foreground">Switch Monitoring Between Devices</Label>
              <p className="text-[11px] text-muted-foreground/60 mt-0.5">
                For Switching accounts: shows a Switch button so the employee chooses whether their computer or their phone is being monitored. Choose On to try it for one person first.
              </p>
            </div>
            <Select
              value={form.deviceSwitchOverride}
              onValueChange={(v) => setForm((p) => ({ ...p, deviceSwitchOverride: v as EditUserForm["deviceSwitchOverride"] }))}
            >
              <SelectTrigger className="rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="default" className="rounded-lg text-sm">Follow Server Setting</SelectItem>
                <SelectItem value="on" className="rounded-lg text-sm">On</SelectItem>
                <SelectItem value="off" className="rounded-lg text-sm">Off</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-xl border border-border/50 p-3 space-y-2">
            <div>
              <Label className="text-xs font-semibold text-foreground">Auto-Switch When Leaving a Work Site</Label>
              <p className="text-[11px] text-muted-foreground/60 mt-0.5">
                Needs Switch Monitoring Between Devices to be on. When the employee&apos;s phone leaves every place marked as a Work Site in the Team Pulse locator for about a minute, monitoring moves to their phone by itself, and switching back to the computer is blocked until the phone is at a Work Site again. Choose On to try it for one person first.
              </p>
            </div>
            <Select
              value={form.autoSwitchOverride}
              onValueChange={(v) => setForm((p) => ({ ...p, autoSwitchOverride: v as EditUserForm["autoSwitchOverride"] }))}
            >
              <SelectTrigger className="rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="default" className="rounded-lg text-sm">Follow Server Setting</SelectItem>
                <SelectItem value="on" className="rounded-lg text-sm">On</SelectItem>
                <SelectItem value="off" className="rounded-lg text-sm">Off</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-xl border border-border/50 p-3 space-y-2">
            <div>
              <Label className="text-xs font-semibold text-foreground">Desktop Location (Tray App)</Label>
              <p className="text-[11px] text-muted-foreground/60 mt-0.5">
                Lets the TimeProof tray app keep reporting this person&apos;s location from their computer while the browser tab is in the background, so working in another tab is not flagged as location stopped. Choose On to try it for one person first.
              </p>
            </div>
            <Select
              value={form.desktopLocationOverride}
              onValueChange={(v) => setForm((p) => ({ ...p, desktopLocationOverride: v as EditUserForm["desktopLocationOverride"] }))}
            >
              <SelectTrigger className="rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="default" className="rounded-lg text-sm">Follow Server Setting</SelectItem>
                <SelectItem value="on" className="rounded-lg text-sm">On</SelectItem>
                <SelectItem value="off" className="rounded-lg text-sm">Off</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Payroll Location */}
          <div className="rounded-xl border border-border/50 p-3 space-y-2">
            <div>
              <Label className="text-xs font-semibold text-foreground">Payroll Team</Label>
              <p className="text-[11px] text-muted-foreground/60 mt-0.5">
                Utah (ADP) or Philippines/Online (PayPal) — drives Live Shift Board team tabs and payroll reports.
              </p>
            </div>
            <Select
              value={form.payrollLocation || "unset"}
              onValueChange={(v) => setForm((p) => ({ ...p, payrollLocation: v === "unset" ? "" : v as EditUserForm["payrollLocation"] }))}
            >
              <SelectTrigger className="rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="unset" className="rounded-lg text-sm">Not Set</SelectItem>
                <SelectItem value="Utah" className="rounded-lg text-sm">Utah</SelectItem>
                <SelectItem value="Philippines" className="rounded-lg text-sm">Philippines / Online</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Role hint */}
          {form.role && (
            <div className={`rounded-xl p-3 text-xs border ${
              form.role === "admin"
                ? "bg-violet-500/5 border-violet-500/15 text-violet-600"
                : form.role === "manager"
                ? "bg-blue-500/5 border-blue-500/15 text-blue-600"
                : "bg-emerald-500/5 border-emerald-500/15 text-emerald-600"
            }`}>
              {form.role === "admin" && (
                <><p className="font-bold">Admin Access</p><p className="opacity-70 mt-0.5">Full access to settings, user management, and all CRM features.</p></>
              )}
              {form.role === "manager" && (
                <><p className="font-bold">Manager Access</p><p className="opacity-70 mt-0.5">Can manage appointments, leads, and view team performance.</p></>
              )}
              {form.role === "employee" && (
                <><p className="font-bold">Employee Access</p><p className="opacity-70 mt-0.5">Standard access to appointments, time clock, and personal profile.</p></>
              )}
            </div>
          )}
        </div>

        {/* Footer — pinned, always visible regardless of how tall the form gets */}
        <div className="shrink-0 border-t border-border/40 px-6 py-4 flex gap-2">
          <Button
            variant="outline"
            onClick={handleClose}
            disabled={submitting}
            className="flex-1 h-10 rounded-xl text-sm font-semibold border-border/50"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting}
            className="flex-1 h-10 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold shadow-md shadow-blue-600/15 gap-2 disabled:opacity-40"
          >
            {submitting ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</>
            ) : (
              <><UserCog className="h-4 w-4" /> Save Changes</>
            )}
          </Button>
        </div>

      </DialogContent>
    </Dialog>
  )
}
