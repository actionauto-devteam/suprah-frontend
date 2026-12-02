"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, CalendarClock, Loader2, MapPin, Save } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { apiClient } from "@/lib/api-client"
import { useAuth } from "@/providers/AuthProvider"
import { CrmSettingsNav } from "@/components/crm/settings/CrmSettingsNav"
import { HubCard } from "@/components/crm/aiHub/ShadowStatusBadge"
import { cn } from "@/lib/utils"

interface CrmUserData {
  _id: string
  fullName: string
  role: string
}

type Hours = { day: number; open: string; close: string }
type StoreSetting = { code: string; name: string; address: string; hours: Hours[]; ready: boolean }
type BookingSettings = {
  slotMinutes: number
  daysAhead: number
  minNoticeMinutes: number
  stores: StoreSetting[]
  canEdit: boolean
  updatedAt: string | null
  updatedBy: { name?: string } | null
}

const DAYS: { day: number; label: string }[] = [
  { day: 1, label: "Monday" },
  { day: 2, label: "Tuesday" },
  { day: 3, label: "Wednesday" },
  { day: 4, label: "Thursday" },
  { day: 5, label: "Friday" },
  { day: 6, label: "Saturday" },
  { day: 0, label: "Sunday" },
]
const NOTICE_OPTIONS = [
  { value: 0, label: "No minimum" },
  { value: 60, label: "1 hour" },
  { value: 120, label: "2 hours" },
  { value: 240, label: "4 hours" },
  { value: 1440, label: "1 day" },
]
const canView = (role?: string) => role === "admin" || role === "manager" || role === "super_admin"
const fieldClass = "h-10 w-full rounded-lg border border-input bg-background px-2.5 text-sm disabled:opacity-60"
const TIME_OPTIONS = Array.from({ length: 96 }, (_, index) => {
  const hours = String(Math.floor(index / 4)).padStart(2, "0")
  const minutes = String((index % 4) * 15).padStart(2, "0")
  return `${hours}:${minutes}`
})

function timeLabel(value: string) {
  const [hours, minutes] = value.split(":").map(Number)
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return value
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`
}

function TimeSelect({ value, label, disabled, onChange }: { value: string; label: string; disabled: boolean; onChange: (value: string) => void }) {
  const options = TIME_OPTIONS.includes(value) ? TIME_OPTIONS : [...TIME_OPTIONS, value].sort()
  return (
    <select aria-label={label} className={cn(fieldClass, "w-[7.5rem]")} disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((option) => (
        <option key={option} value={option}>
          {timeLabel(option)}
        </option>
      ))}
    </select>
  )
}

function errorText(err: unknown, fallback: string) {
  const failure = err as { response?: { data?: { message?: unknown } }; message?: unknown } | null
  const message = failure?.response?.data?.message ?? failure?.message
  return typeof message === "string" && message ? message : fallback
}

export default function OnlineBookingSettingsPage() {
  const router = useRouter()
  const { getToken } = useAuth()
  const [user, setUser] = React.useState<CrmUserData | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [settings, setSettings] = React.useState<BookingSettings | null>(null)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState(false)

  const authHeaders = React.useCallback(async () => {
    const crmToken = typeof window !== "undefined" ? localStorage.getItem("crm_token") : null
    return { Authorization: `Bearer ${crmToken || (await getToken())}` }
  }, [getToken])

  React.useEffect(() => {
    const check = async () => {
      const token = localStorage.getItem("crm_token")
      if (!token) {
        router.replace("/crm")
        return
      }
      try {
        const res = await apiClient.get("/api/crm/me", { headers: { Authorization: `Bearer ${token}` } })
        setUser((res.data?.data || res.data) as CrmUserData)
      } catch {
        router.replace("/crm")
      } finally {
        setIsLoading(false)
      }
    }
    void check()
  }, [router])

  const allowed = canView(user?.role)

  const load = React.useCallback(async () => {
    setLoadError(null)
    try {
      const res = await apiClient.get("/api/crm/booking/settings", { headers: await authHeaders() })
      setSettings(res.data?.data as BookingSettings)
    } catch (err) {
      setLoadError(errorText(err, "Could not load online booking."))
    }
  }, [authHeaders])

  React.useEffect(() => {
    if (allowed) void load()
  }, [allowed, load])

  const editable = Boolean(settings?.canEdit)

  const updateStore = (code: string, change: (store: StoreSetting) => StoreSetting) => {
    setSettings((current) => current ? { ...current, stores: current.stores.map((store) => (store.code === code ? change(store) : store)) } : current)
  }

  const setDay = (code: string, day: number, next: Hours | null) => {
    updateStore(code, (store) => {
      const others = store.hours.filter((h) => h.day !== day)
      return { ...store, hours: next ? [...others, next].sort((a, b) => a.day - b.day) : others }
    })
  }

  const save = async () => {
    if (!settings) return
    setSaving(true)
    try {
      const res = await apiClient.put(
        "/api/crm/booking/settings",
        {
          slotMinutes: settings.slotMinutes,
          daysAhead: settings.daysAhead,
          minNoticeMinutes: settings.minNoticeMinutes,
          stores: settings.stores.map((store) => ({ code: store.code, address: store.address, hours: store.hours })),
        },
        { headers: await authHeaders() },
      )
      setSettings(res.data?.data as BookingSettings)
      toast.success("Online booking saved")
    } catch (err) {
      toast.error("Could not save online booking", { description: errorText(err, "Please try again.") })
    } finally {
      setSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-emerald-500" aria-label="Loading" />
      </div>
    )
  }
  if (!user) return null

  return (
    <div className="min-h-screen w-full bg-background">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex items-center gap-3 sm:gap-4">
          <Button variant="ghost" size="sm" onClick={() => router.push("/crm/dashboard")} className="h-9 w-9 p-0 rounded-xl border border-border/40 hover:bg-muted/50 shrink-0" aria-label="Back to dashboard">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight truncate">Online booking</h1>
            <p className="text-xs text-muted-foreground/70 mt-0.5 truncate">Store hours for the booking links your team texts to customers</p>
          </div>
          <Badge variant="outline" className="text-[10px] h-5 px-2 rounded-full capitalize font-semibold ml-auto hidden sm:inline-flex shrink-0">
            {user.role}
          </Badge>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-3">
            <CrmSettingsNav role={user.role} />
          </div>

          <div className="lg:col-span-9 min-w-0 space-y-4">
            {!allowed ? (
              <HubCard title="Online booking" icon={<CalendarClock className="h-4 w-4 text-primary" />}>
                <p className="text-xs text-muted-foreground">Only managers and admins can view online booking.</p>
              </HubCard>
            ) : loadError ? (
              <HubCard title="Online booking" icon={<CalendarClock className="h-4 w-4 text-primary" />}>
                <p className="text-sm text-red-600">{loadError}</p>
                <Button size="sm" variant="outline" className="mt-3 h-9" onClick={() => void load()}>Try again</Button>
              </HubCard>
            ) : !settings ? (
              <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-emerald-500" aria-label="Loading" /></div>
            ) : (
              <>
                <HubCard
                  title="How booking links work"
                  description="A rep taps the calendar button in the text reply box. The customer gets a link, picks an open time and the visit is booked for that rep. Times when the rep already has an appointment are hidden."
                  icon={<CalendarClock className="h-4 w-4 text-primary" />}
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <label className="space-y-1 text-xs font-medium">
                      Visit length
                      <select
                        className={fieldClass}
                        disabled={!editable}
                        value={settings.slotMinutes}
                        onChange={(e) => setSettings({ ...settings, slotMinutes: Number(e.target.value) })}
                        data-testid="booking-slot-minutes"
                      >
                        {[15, 30, 45, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}
                      </select>
                    </label>
                    <label className="space-y-1 text-xs font-medium">
                      Customers can book up to
                      <select
                        className={fieldClass}
                        disabled={!editable}
                        value={settings.daysAhead}
                        onChange={(e) => setSettings({ ...settings, daysAhead: Number(e.target.value) })}
                      >
                        {[3, 7, 14, 21, 30, 60].map((d) => <option key={d} value={d}>{d} days ahead</option>)}
                      </select>
                    </label>
                    <label className="space-y-1 text-xs font-medium">
                      Shortest notice
                      <select
                        className={fieldClass}
                        disabled={!editable}
                        value={settings.minNoticeMinutes}
                        onChange={(e) => setSettings({ ...settings, minNoticeMinutes: Number(e.target.value) })}
                      >
                        {NOTICE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </label>
                  </div>
                  {!editable && <p className="mt-3 text-[11px] text-muted-foreground">Only admins and managers can change these.</p>}
                </HubCard>

                {settings.stores.length === 0 ? (
                  <HubCard title="Stores" icon={<MapPin className="h-4 w-4 text-primary" />}>
                    <p className="text-xs text-muted-foreground">Add your stores in Settings, Locations first.</p>
                  </HubCard>
                ) : (
                  settings.stores.map((store) => {
                    const ready = Boolean(store.address.trim() && store.hours.length)
                    return (
                      <HubCard
                        key={store.code}
                        title={store.name}
                        description={ready ? "Ready for booking links." : "Add the address and at least one open day to use booking links for this store."}
                        icon={<MapPin className="h-4 w-4 text-primary" />}
                        action={<Badge variant="outline" className={cn("text-[10px]", ready ? "border-emerald-500/50 text-emerald-700 dark:text-emerald-300" : "border-amber-400/50 text-amber-700 dark:text-amber-300")}>{ready ? "Ready" : "Not set up"}</Badge>}
                      >
                        <div className="space-y-4" data-testid={`booking-store-${store.code}`}>
                          <label className="block space-y-1 text-xs font-medium">
                            Address (used for directions)
                            <input
                              className={fieldClass}
                              disabled={!editable}
                              value={store.address}
                              maxLength={200}
                              placeholder="Street, city, state ZIP"
                              onChange={(e) => updateStore(store.code, (s) => ({ ...s, address: e.target.value }))}
                            />
                          </label>
                          <div className="space-y-2">
                            <p className="text-xs font-medium">Open hours (Utah time)</p>
                            {DAYS.map(({ day, label }) => {
                              const hours = store.hours.find((h) => h.day === day)
                              return (
                                <div key={day} className="flex flex-wrap items-center gap-2 rounded-lg border border-border/40 px-3 py-2">
                                  <label className="flex min-h-10 min-w-[8.5rem] flex-1 items-center gap-2 text-sm">
                                    <input
                                      type="checkbox"
                                      className="h-4 w-4 accent-emerald-600"
                                      disabled={!editable}
                                      checked={Boolean(hours)}
                                      onChange={(e) => setDay(store.code, day, e.target.checked ? { day, open: "09:00", close: "18:00" } : null)}
                                    />
                                    {label}
                                  </label>
                                  {hours ? (
                                    <div className="flex items-center gap-2">
                                      <TimeSelect
                                        label={`${label} opens`}
                                        disabled={!editable}
                                        value={hours.open}
                                        onChange={(open) => setDay(store.code, day, { ...hours, open })}
                                      />
                                      <span className="text-xs text-muted-foreground">to</span>
                                      <TimeSelect
                                        label={`${label} closes`}
                                        disabled={!editable}
                                        value={hours.close}
                                        onChange={(close) => setDay(store.code, day, { ...hours, close })}
                                      />
                                    </div>
                                  ) : (
                                    <span className="text-xs text-muted-foreground">Closed</span>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      </HubCard>
                    )
                  })
                )}

                {editable && settings.stores.length > 0 && (
                  <div className="flex justify-end">
                    <Button className="h-10 w-full sm:w-auto" disabled={saving} onClick={() => void save()} data-testid="booking-settings-save">
                      {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                      Save online booking
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
