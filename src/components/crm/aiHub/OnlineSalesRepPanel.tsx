"use client"

import * as React from "react"
import { Loader2, MessageSquare, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { apiClient } from "@/lib/api-client"
import { AI_AGENT_NAME_MAX_LENGTH, cleanAiAgentName, isValidAiAgentName } from "@/lib/aiAgentIdentity"
import {
  SALES_REP_COACHING_MAX_LENGTH,
  SALES_REP_MANAGED_LINE,
  buildSalesRepCoachingBody,
  buildSalesRepPatch,
  readSalesRepCoachingList,
  readSalesRepCoachingRule,
  readSalesRepSettings,
  salesRepErrorMessage,
  salesRepSectionView,
  salesRepStatusLine,
  type SalesRepMode,
} from "@/lib/aiSalesRep"
import { useAiSalesRep } from "@/hooks/useAiSalesRep"
import { HubCard, HubState, formatHubDate } from "./ShadowStatusBadge"

const MODE_OPTIONS: Array<{ value: SalesRepMode; label: string; hint: string }> = [
  { value: "draft", label: "Draft", hint: "Writes a private draft. Nothing is sent to the customer." },
  { value: "live", label: "Live", hint: "Replies to customers on text and website chat." },
]

export function OnlineSalesRepPanel({ getToken }: { getToken: () => Promise<string | null> }) {
  const { settings, rules, canToggle, loading, error, reload, setSettings, setRules } = useAiSalesRep(getToken)
  const [displayName, setDisplayName] = React.useState("")
  const [instruction, setInstruction] = React.useState("")
  const [saving, setSaving] = React.useState(false)
  const [adding, setAdding] = React.useState(false)
  const [deletingId, setDeletingId] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (settings) setDisplayName(settings.salesRep.displayName)
  }, [settings])

  const view = settings ? salesRepSectionView({ canToggle, enabled: settings.salesRep.enabled }) : "edit"
  if (!loading && !error && settings && view === "hidden") return null

  const cleanedName = cleanAiAgentName(displayName)
  const nameInvalid = Boolean(cleanedName) && !isValidAiAgentName(cleanedName)
  const nameDirty = Boolean(settings) && cleanedName !== settings?.salesRep.displayName

  const patchSettings = async (patch: { enabled?: boolean; mode?: SalesRepMode; displayName?: string }) => {
    const built = buildSalesRepPatch(patch)
    if (!built.ok) {
      toast.error("Save failed", { description: built.message })
      return
    }
    setSaving(true)
    try {
      const token = await getToken()
      const res = await apiClient.patch("/api/crm/ai-sales-rep", built.body, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const next = readSalesRepSettings(res.data)
      if (next) {
        setSettings(next)
        setDisplayName(next.salesRep.displayName)
      }
      toast.success("Online sales rep saved")
    } catch (err) {
      toast.error("Save failed", { description: salesRepErrorMessage(err, "Could not save the online sales rep.") })
    } finally {
      setSaving(false)
    }
  }

  const addRule = async () => {
    const built = buildSalesRepCoachingBody(instruction)
    if (!built.ok) {
      toast.error("Could not add the rule", { description: built.message })
      return
    }
    setAdding(true)
    try {
      const token = await getToken()
      const res = await apiClient.post("/api/crm/ai-sales-rep/coaching", built.body, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const created = readSalesRepCoachingRule(res.data)
      if (created) setRules((current) => [created, ...(current || []).filter((rule) => rule.id !== created.id)])
      else {
        const list = await apiClient.get("/api/crm/ai-sales-rep/coaching", { headers: { Authorization: `Bearer ${token}` } })
        setRules(readSalesRepCoachingList(list.data))
      }
      setInstruction("")
      toast.success("Coaching rule saved")
    } catch (err) {
      toast.error("Could not add the rule", { description: salesRepErrorMessage(err, "Please try again.") })
    } finally {
      setAdding(false)
    }
  }

  const deleteRule = async (id: string) => {
    setDeletingId(id)
    try {
      const token = await getToken()
      await apiClient.delete(`/api/crm/ai-sales-rep/coaching/${encodeURIComponent(id)}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      setRules((current) => (current || []).filter((rule) => rule.id !== id))
      toast.success("Coaching rule deleted")
    } catch (err) {
      toast.error("Could not delete the rule", { description: salesRepErrorMessage(err, "Please try again.") })
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <HubCard
      title="Online sales rep"
      description="Turn the built-in sales rep on, choose Draft or Live, and set the name customers see."
      icon={<MessageSquare className="h-4 w-4 text-primary" />}
    >
      <HubState loading={loading} error={error} onRetry={reload}>
        {settings && view === "readonly" && (
          <div className="space-y-2">
            <p className="text-sm font-semibold">{salesRepStatusLine(settings)}</p>
            <p className="text-[11px] text-muted-foreground/70">{SALES_REP_MANAGED_LINE}</p>
          </div>
        )}

        {settings && view === "edit" && (
          <div className="space-y-5">
            {!settings.envEnabled && (
              <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                The server switch for the online sales rep is off, so it will not reply until that is turned on.
              </p>
            )}

            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold">Online sales rep</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground/70">
                  {settings.salesRep.enabled
                    ? salesRepStatusLine(settings)
                    : "Off. Turn it on to draft or send replies as the sales rep."}
                </p>
              </div>
              <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
                <Switch
                  checked={settings.salesRep.enabled}
                  disabled={saving}
                  onCheckedChange={(checked) => void patchSettings({ enabled: checked })}
                  aria-label="Online sales rep"
                />
              </label>
            </div>

            <fieldset className="space-y-2" disabled={saving}>
              <legend className="text-xs font-semibold">Mode</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {MODE_OPTIONS.map((option) => {
                  const selected = settings.salesRep.mode === option.value
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        if (!selected) void patchSettings({ mode: option.value })
                      }}
                      aria-pressed={selected}
                      className={`min-h-11 rounded-xl border p-3 text-left transition-colors ${
                        selected ? "border-primary bg-primary/10" : "border-border/40 hover:bg-muted/40"
                      }`}
                    >
                      <span className="block text-xs font-semibold">{option.label}</span>
                      <span className="mt-0.5 block text-[11px] text-muted-foreground/70">{option.hint}</span>
                    </button>
                  )
                })}
              </div>
            </fieldset>

            <div className="max-w-xl space-y-1.5">
              <label htmlFor="sales-rep-display-name" className="text-xs font-semibold">Display name</label>
              <p className="text-[11px] text-muted-foreground/70">Customers see this name on sales-rep replies.</p>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  id="sales-rep-display-name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  maxLength={AI_AGENT_NAME_MAX_LENGTH}
                  disabled={saving}
                  aria-invalid={nameInvalid || undefined}
                  className="max-w-xs"
                />
                <Button
                  type="button"
                  className="h-9"
                  disabled={saving || !nameDirty || nameInvalid || !cleanedName}
                  onClick={() => void patchSettings({ displayName: cleanedName })}
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Save name"}
                </Button>
              </div>
              {nameInvalid && (
                <p role="alert" className="text-[11px] text-red-600 dark:text-red-400">Use at least one letter in the name.</p>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <p className="text-xs font-semibold">Coaching</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground/70">Short rules the sales rep follows on later replies.</p>
              </div>
              <div className="space-y-2">
                <label htmlFor="sales-rep-coaching" className="sr-only">New coaching rule</label>
                <Textarea
                  id="sales-rep-coaching"
                  value={instruction}
                  onChange={(event) => setInstruction(event.target.value)}
                  maxLength={SALES_REP_COACHING_MAX_LENGTH}
                  rows={3}
                  placeholder="Example: When a customer asks about Saturday, offer a morning appointment."
                  className="resize-none text-sm"
                />
                <Button type="button" className="h-9" disabled={adding || !instruction.trim()} onClick={() => void addRule()}>
                  {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Add rule"}
                </Button>
              </div>
              <HubState
                loading={false}
                error={null}
                empty={rules && !rules.length ? "No coaching rules yet." : false}
              >
                <ul aria-label="Online sales rep coaching rules" className="space-y-2">
                  {rules?.map((rule) => (
                    <li key={rule.id} className="flex items-start gap-3 rounded-xl border border-border/40 p-3">
                      <div className="min-w-0 flex-1">
                        <p className="whitespace-pre-wrap break-words text-xs">{rule.instruction}</p>
                        <p className="mt-1 text-[11px] text-muted-foreground/70">
                          {[rule.createdByName || "Team member", formatHubDate(rule.updatedAt || rule.createdAt)].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-9 w-9 shrink-0 p-0"
                        disabled={deletingId === rule.id}
                        onClick={() => void deleteRule(rule.id)}
                        aria-label="Delete coaching rule"
                      >
                        {deletingId === rule.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                      </Button>
                    </li>
                  ))}
                </ul>
              </HubState>
            </div>
          </div>
        )}
      </HubState>
    </HubCard>
  )
}
