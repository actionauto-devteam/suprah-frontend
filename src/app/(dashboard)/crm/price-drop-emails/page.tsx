"use client"

import * as React from "react"
import { Loader2, Mail, MessageSquareText, TrendingDown } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { useAlert } from "@/components/AlertDialog"
import { apiClient } from "@/lib/api-client"
import { useAuth } from "@/providers/AuthProvider"
import { cn } from "@/lib/utils"
import { fmtLongDateTimeMDT } from "@/lib/timezone"

const STATUS_TABS = ["ALL", "sent", "skipped", "failed"] as const
type StatusTab = (typeof STATUS_TABS)[number]

const CHANNEL_TABS = [
  { value: "all", label: "All" },
  { value: "email", label: "Emails" },
  { value: "sms", label: "Texts" },
] as const
type ChannelTab = (typeof CHANNEL_TABS)[number]["value"]

interface PriceDropLog {
  id: string
  channel?: "email" | "sms"
  vehicleLabel: string
  leadEmail?: string
  leadPhone?: string
  message?: string
  previousPrice: number
  newPrice: number
  matchMethod: "vin" | "stock" | "fuzzy"
  status: "sending" | "sent" | "skipped" | "failed"
  skippedReason?: string
  failureReason?: string
  sentAt?: string
  createdAt: string
}

interface PriceDropSettings {
  textsEnabled: boolean
  canEdit: boolean
  updatedAt?: string | null
  updatedByName?: string | null
  automationOn?: boolean
}

function getErrorMessage(error: unknown, fallback: string) {
  return (error as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback
}

const STATUS_STYLE: Record<PriceDropLog["status"], string> = {
  sending: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  sent: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  failed: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
  skipped: "border-muted-foreground/30 bg-muted text-muted-foreground",
}

function formatPrice(value: number) {
  return `$${Math.round(value).toLocaleString("en-US")}`
}

function LogRow({ log }: { log: PriceDropLog }) {
  const isText = log.channel === "sms"
  const contact = isText ? log.leadPhone : log.leadEmail

  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold">{log.vehicleLabel}</h3>
          <Badge variant="outline" className={cn("capitalize", STATUS_STYLE[log.status])}>
            {log.status}
          </Badge>
          <Badge variant="outline" className="text-[10px] uppercase">
            {isText ? <MessageSquareText /> : <Mail />}
            {isText ? "Text" : "Email"}
          </Badge>
          <Badge variant="outline" className="text-[10px] uppercase">
            {log.matchMethod} match
          </Badge>
        </div>
        <p className="mt-1 break-words text-xs text-muted-foreground">
          {contact || "No contact on file"} · <span className="line-through">{formatPrice(log.previousPrice)}</span>{" "}
          <span className="font-semibold text-foreground">{formatPrice(log.newPrice)}</span>
        </p>
        {isText && log.message && (
          <p title={log.message} className="mt-1.5 line-clamp-2 whitespace-pre-line break-words text-xs text-muted-foreground">
            {log.message}
          </p>
        )}
        {log.status === "failed" && log.failureReason && (
          <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">Failed: {log.failureReason}</p>
        )}
        {log.status === "skipped" && log.skippedReason && (
          <p className="mt-1.5 text-xs text-muted-foreground">Skipped: {log.skippedReason}</p>
        )}
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          {fmtLongDateTimeMDT(log.sentAt || log.createdAt)}
        </p>
      </div>
    </div>
  )
}

function TextSwitchCard({
  settings,
  saving,
  onChange,
}: {
  settings: PriceDropSettings
  saving: boolean
  onChange: (enabled: boolean) => void
}) {
  return (
    <section className="rounded-xl border bg-card p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <MessageSquareText className="h-4 w-4 text-primary" />
            Also send a text
            <Badge
              variant="outline"
              className={cn(
                "text-[10px]",
                settings.textsEnabled
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "text-muted-foreground",
              )}
            >
              {settings.textsEnabled ? "On" : "Off"}
            </Badge>
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Off by default. When on, leads matched to a price drop also get a short text from the dealership number, not just the email.
            Texts skip people who replied STOP, people marked Do Not Contact, and numbers that can&apos;t get texts. They only go out
            9 AM to 8 PM Mountain time, and each phone number gets at most one price drop text every 7 days.
          </p>
          {settings.automationOn && (
            <p className="mt-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
              An active automation already messages leads when a price drops, so these texts are paused while that automation is on.
            </p>
          )}
          {settings.updatedByName && settings.updatedAt && (
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              Turned {settings.textsEnabled ? "on" : "off"} by {settings.updatedByName} on {fmtLongDateTimeMDT(settings.updatedAt)}
            </p>
          )}
          {!settings.canEdit && <p className="mt-1.5 text-[11px] text-muted-foreground">Only an admin can change this.</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2 pt-0.5">
          {saving && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
          <Switch
            checked={settings.textsEnabled}
            disabled={!settings.canEdit || saving}
            onCheckedChange={onChange}
            aria-label="Also send price drop texts"
          />
        </div>
      </div>
    </section>
  )
}

export default function PriceDropEmailsPage() {
  const { getToken } = useAuth()
  const { confirm, AlertComponent } = useAlert()

  const [tab, setTab] = React.useState<StatusTab>("ALL")
  const [channel, setChannel] = React.useState<ChannelTab>("all")
  const [logs, setLogs] = React.useState<PriceDropLog[]>([])
  const [counts, setCounts] = React.useState<Record<string, number>>({})
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState("")
  const [settings, setSettings] = React.useState<PriceDropSettings | null>(null)
  const [saving, setSaving] = React.useState(false)

  const loadLogs = React.useCallback(async () => {
    try {
      const t = await getToken()
      const params: Record<string, string> = {}
      if (tab !== "ALL") params.status = tab
      if (channel !== "all") params.channel = channel
      const res = await apiClient.get("/api/crm/price-drop-emails", {
        params,
        headers: { Authorization: `Bearer ${t}` },
      })
      const data = res.data?.data || res.data
      setLogs(data?.data || [])
      setCounts(data?.counts || {})
      setError("")
    } catch (err) {
      setError(getErrorMessage(err, "Could not load price drop alerts."))
    } finally {
      setLoading(false)
    }
  }, [getToken, tab, channel])

  React.useEffect(() => {
    setLoading(true)
    void loadLogs()
    const interval = window.setInterval(() => void loadLogs(), 15000)
    return () => window.clearInterval(interval)
  }, [loadLogs])

  React.useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const t = await getToken()
        const res = await apiClient.get("/api/crm/price-drop-emails/settings", { headers: { Authorization: `Bearer ${t}` } })
        const data = res.data?.data || res.data
        if (!cancelled && typeof data?.textsEnabled === "boolean") setSettings(data)
      } catch {
        if (!cancelled) setSettings(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [getToken])

  const saveTexts = async (enabled: boolean) => {
    setSaving(true)
    try {
      const t = await getToken()
      const res = await apiClient.put(
        "/api/crm/price-drop-emails/settings",
        { textsEnabled: enabled },
        { headers: { Authorization: `Bearer ${t}` } },
      )
      const data = res.data?.data || res.data
      if (typeof data?.textsEnabled === "boolean") setSettings(data)
      toast.success(enabled ? "Price drop texts are on." : "Price drop texts are off.")
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't save. Please try again."))
    } finally {
      setSaving(false)
    }
  }

  const handleSwitch = (enabled: boolean) => {
    if (!enabled) {
      void saveTexts(false)
      return
    }
    void confirm(
      "Turn on price drop texts?",
      "Leads matched to a price drop will also get a text from the dealership number, 9 AM to 8 PM Mountain time. You can turn this off anytime.",
      () => saveTexts(true),
      "Turn on",
      "Keep off",
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-semibold">
          <TrendingDown className="h-5 w-5 text-emerald-500" />
          Price Drop Alerts
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Automated emails to leads when the vehicle they asked about gets a price cut, plus texts when they are turned on.
        </p>
      </div>

      {settings && <TextSwitchCard settings={settings} saving={saving} onChange={handleSwitch} />}

      <div className="space-y-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show emails or texts">
          {CHANNEL_TABS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setChannel(option.value)}
              aria-pressed={channel === option.value}
              className={cn(
                "rounded-lg border px-3 py-1 text-xs font-semibold transition-colors",
                channel === option.value ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setTab(value)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold capitalize transition-colors",
                tab === value ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {value === "ALL" ? "All" : value} ({counts[value] ?? 0})
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}

      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : logs.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Nothing here yet.</p>
      ) : (
        <div className="space-y-3">
          {logs.map((log) => (
            <LogRow key={`${log.channel || "email"}-${log.id}`} log={log} />
          ))}
        </div>
      )}

      <AlertComponent />
    </div>
  )
}
