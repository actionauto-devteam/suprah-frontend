"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { ArrowLeft, Bot, Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { apiClient } from "@/lib/api-client"
import { useAuth } from "@/providers/AuthProvider"
import { useAiOperatingModes } from "@/hooks/useAiOperatingModes"
import { useCrmLeadGroups } from "@/hooks/useCrmLeadGroups"
import { CrmSettingsNav } from "@/components/crm/settings/CrmSettingsNav"
import { AiOperatingModesPanel } from "@/components/crm/AiOperatingModesPanel"
import { AiHubOverview, type AiAgentSettingsSummary } from "@/components/crm/aiHub/AiHubOverview"
import { ShadowDraftsPanel } from "@/components/crm/aiHub/ShadowDraftsPanel"
import { ShadowDraftDrawer } from "@/components/crm/aiHub/ShadowDraftDrawer"
import { AiUsagePanel } from "@/components/crm/aiHub/AiUsagePanel"
import { AiHistoryPanel } from "@/components/crm/aiHub/AiHistoryPanel"
import { HubCard } from "@/components/crm/aiHub/ShadowStatusBadge"
import { TrainingRulesPanel } from "@/components/crm/aiHub/TrainingRulesPanel"
import { TestingLabPanel } from "@/components/crm/aiHub/TestingLabPanel"
import { KnowledgeBasePanel } from "@/components/crm/knowledgeBase/KnowledgeBasePanel"
import { AgentSettingsPanel, normalizeFollowUpHours } from "@/components/crm/aiHub/AgentSettingsPanel"
import { OnlineSalesRepPanel } from "@/components/crm/aiHub/OnlineSalesRepPanel"
import { cleanTopicTeams, type AiHandoffTopicTeams } from "@/lib/aiHandoffTopics"
import { AutomationPanel } from "@/components/crm/aiHub/automation/AutomationPanel"
import { useTrainingStatus } from "@/hooks/useAiTraining"
import { canViewAiHub, SHADOW_DRAFT_STATUSES } from "@/lib/aiShadowDrafts"
import { AI_CHANNELS } from "@/lib/aiOperatingModes"
import type { ShadowDraftFilters } from "@/hooks/useAiShadowDrafts"
import { AI_AGENT_NAME_REQUIRED_MESSAGE, aiAgentDisplayName, configuredAiAgentName } from "@/lib/aiAgentIdentity"
import { PlanLockedPanel, usePlanAccess } from "@/components/billing/PlanLockedScreen"

const HUB_TABS = [
  { value: "overview", label: "Overview" },
  { value: "modes", label: "Modes & Settings" },
  { value: "automation", label: "Automation" },
  { value: "drafts", label: "Shadow Drafts" },
  { value: "training", label: "Training Rules" },
  { value: "knowledge", label: "Knowledge Base" },
  { value: "lab", label: "Testing Lab" },
  { value: "usage", label: "Usage" },
  { value: "history", label: "History" },
] as const
type HubTab = (typeof HUB_TABS)[number]["value"]

interface CrmUserData {
  _id: string
  fullName: string
  role: string
}

function readTab(value: string | null): HubTab {
  return HUB_TABS.some((tab) => tab.value === value) ? (value as HubTab) : "overview"
}

function readFilters(params: URLSearchParams): ShadowDraftFilters {
  const status = params.get("status") || undefined
  const channel = params.get("channel") || undefined
  const page = Number(params.get("page") || 1)
  return {
    status: status && (SHADOW_DRAFT_STATUSES as readonly string[]).includes(status) ? status : undefined,
    channel: channel && (AI_CHANNELS as readonly string[]).includes(channel) ? channel : undefined,
    sort: params.get("sort") === "oldest" ? "oldest" : "newest",
    page: Number.isInteger(page) && page > 0 ? page : 1,
  }
}

function AiAgentHubContent() {
  const router = useRouter()
  const pathname = usePathname() || "/crm/settings/ai-agent"
  const searchParams = useSearchParams()
  const { getToken } = useAuth()
  const [user, setUser] = React.useState<CrmUserData | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [settings, setSettings] = React.useState<AiAgentSettingsSummary>({ agentName: "" })
  const [fallbackGroupId, setFallbackGroupId] = React.useState("")
  const [topicTeams, setTopicTeams] = React.useState<AiHandoffTopicTeams>({})
  const [settingsReady, setSettingsReady] = React.useState(false)
  const { groups } = useCrmLeadGroups()

  const getHubToken = React.useCallback(async () => {
    const crmToken = typeof window !== "undefined" ? localStorage.getItem("crm_token") : null
    return crmToken || (await getToken())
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
        const me = (res.data?.data || res.data) as CrmUserData
        setUser(me)
        if (canViewAiHub(me.role)) {
          const settingsRes = await apiClient.get("/api/crm/org-settings", { headers: { Authorization: `Bearer ${token}` } }).catch(() => null)
          const data = settingsRes ? (settingsRes.data?.data || settingsRes.data) : null
          if (data) {
            setSettings({
              agentName: configuredAiAgentName(data.aiAgentName) || "",
              followUpIntervalHours: typeof data.aiFollowUpIntervalHours === "number" ? data.aiFollowUpIntervalHours : undefined,
            })
            setFallbackGroupId(data.aiHandoffFallbackGroupId || "")
            setTopicTeams(cleanTopicTeams(data.aiHandoffTopicTeams))
            setSettingsReady(true)
          }
        }
      } catch {
        localStorage.removeItem("crm_token")
        localStorage.removeItem("crm_user")
        router.replace("/crm")
      } finally {
        setIsLoading(false)
      }
    }
    void check()
  }, [router])

  const allowed = canViewAiHub(user?.role)
  // A plan without Autrix AI (2026-11-30): the AI tabs say so; Automation stays open on every plan.
  const planAccess = usePlanAccess(Boolean(user))
  const aiLocked = Boolean(planAccess.data?.active && planAccess.data.locked?.includes("autrix_ai"))
  const isAdmin = user?.role === "admin"
  const modes = useAiOperatingModes(getHubToken)
  const requestedTab = readTab(searchParams.get("tab"))
  const repTab = requestedTab === "lab" || requestedTab === "knowledge"
  const tab: HubTab = allowed || repTab ? requestedTab : "training"
  const visibleTabs = allowed ? HUB_TABS : HUB_TABS.filter((item) => item.value === "training" || item.value === "knowledge" || item.value === "lab")
  const training = useTrainingStatus(getHubToken, Boolean(user))
  const draftId = searchParams.get("draft")
  const filters = React.useMemo(() => readFilters(new URLSearchParams(searchParams.toString())), [searchParams])
  const fallbackGroupName = groups.find((group) => group._id === fallbackGroupId)?.name
  const agentLabel = aiAgentDisplayName(settings.agentName || null)

  const updateParams = React.useCallback((patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined || value === "") next.delete(key)
      else next.set(key, value)
    }
    const query = next.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }, [pathname, router, searchParams])

  const setTab = (value: string) => updateParams({
    tab: value === "overview" ? undefined : value,
    ...(value === "drafts" ? {} : { status: undefined, channel: undefined, sort: undefined, page: undefined }),
  })
  const setFilters = (next: ShadowDraftFilters) => updateParams({
    status: next.status,
    channel: next.channel,
    sort: next.sort === "oldest" ? "oldest" : undefined,
    page: next.page && next.page > 1 ? String(next.page) : undefined,
  })
  const openDraft = (id: string) => updateParams({ draft: id })
  const closeDraft = () => updateParams({ draft: undefined })

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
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
            <h1 className="text-lg sm:text-xl font-bold tracking-tight break-words">AI Agent &amp; Automation</h1>
            <p className="text-xs text-muted-foreground/70 mt-0.5 break-words">Status, operating modes, and Shadow Training for {agentLabel}</p>
          </div>
          <Badge variant="outline" className="text-[11px] h-5 px-2 rounded-full capitalize font-semibold ml-auto hidden sm:inline-flex shrink-0">
            {user.role}
          </Badge>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-3">
            <CrmSettingsNav role={user.role} />
          </div>

          <div className="lg:col-span-9 min-w-0 space-y-4">
            {allowed && settingsReady && !settings.agentName && !aiLocked && (
              <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                <span className="min-w-0 flex-1">{AI_AGENT_NAME_REQUIRED_MESSAGE} AI replies, follow-ups, and drafts stay off until a name is saved. Manual sending still works.</span>
                {tab !== "modes" && (
                  <Button type="button" size="sm" variant="outline" className="h-8 shrink-0" onClick={() => setTab("modes")}>
                    Set the name
                  </Button>
                )}
              </div>
            )}
            <Tabs value={tab} onValueChange={setTab} className="gap-4">
              <div className="pb-1">
                <TabsList className="h-auto w-full flex-wrap justify-start gap-1">
                  {visibleTabs.map((item) => (
                    <TabsTrigger key={item.value} value={item.value} className="h-auto min-h-11 flex-none px-3 text-xs">{item.label}</TabsTrigger>
                  ))}
                </TabsList>
              </div>

              {aiLocked && tab !== "automation" && (
                <PlanLockedPanel
                  feature="autrix_ai"
                  note={allowed ? "Automation is on every plan: open the Automation tab." : undefined}
                />
              )}

              {!aiLocked && (
                <>
              <TabsContent value="training">
                <TrainingRulesPanel getToken={getHubToken} />
              </TabsContent>

              <TabsContent value="knowledge">
                <KnowledgeBasePanel getToken={getHubToken} />
              </TabsContent>

              <TabsContent value="lab">
                <TestingLabPanel getToken={getHubToken} />
              </TabsContent>
                </>
              )}

              {allowed && (
                <>
                {!aiLocked && (
                <>
                <TabsContent value="overview">
                  {modes.data ? (
                    <AiHubOverview
                      data={modes.data}
                      settings={{ ...settings, fallbackGroupName }}
                      isAdmin={isAdmin}
                      getToken={getHubToken}
                      onModesChange={modes.setData}
                      onOpenDraft={openDraft}
                      onShowDrafts={() => setTab("drafts")}
                    />
                  ) : (
                    <HubCard title="Overview" icon={<Bot className="h-4 w-4 text-primary" />}>
                      {modes.error
                        ? <p role="alert" className="text-xs text-red-600 dark:text-red-400">{modes.error}</p>
                        : <div className="h-24 rounded-xl bg-muted/50 animate-pulse" aria-busy="true" />}
                    </HubCard>
                  )}
                </TabsContent>

                <TabsContent value="modes" className="space-y-4">
                  <HubCard title="Operating modes" description="Choose, per channel, whether the AI agent is off, in training, or replying live." icon={<Bot className="h-4 w-4 text-primary" />}>
                    {!isAdmin && <p className="mb-3 text-[11px] text-muted-foreground/70">You can view the modes. Only admins can change them.</p>}
                    <AiOperatingModesPanel getToken={getHubToken} isAdmin={isAdmin} agentName={agentLabel} />
                  </HubCard>
                  <AgentSettingsPanel
                    getToken={getHubToken}
                    isAdmin={isAdmin}
                    ready={settingsReady}
                    groups={groups}
                    initial={{
                      agentName: settings.agentName,
                      fallbackGroupId,
                      topicTeams,
                      followUpIntervalHours: normalizeFollowUpHours(settings.followUpIntervalHours),
                    }}
                    onSaved={(next) => {
                      setSettings((current) => ({ ...current, agentName: next.agentName, followUpIntervalHours: next.followUpIntervalHours }))
                      setFallbackGroupId(next.fallbackGroupId)
                      setTopicTeams(next.topicTeams)
                    }}
                  />
                  <OnlineSalesRepPanel getToken={getHubToken} />
                </TabsContent>
                </>
                )}

                <TabsContent value="automation">
                  <AutomationPanel getToken={getHubToken} />
                </TabsContent>

                {!aiLocked && (
                <>
                <TabsContent value="drafts">
                  <ShadowDraftsPanel getToken={getHubToken} filters={filters} onFiltersChange={setFilters} onOpen={openDraft} />
                </TabsContent>

                <TabsContent value="usage">
                  <AiUsagePanel getToken={getHubToken} />
                </TabsContent>

                <TabsContent value="history">
                  <AiHistoryPanel getToken={getHubToken} />
                </TabsContent>
                </>
                )}
                </>
              )}
            </Tabs>
          </div>
        </div>
      </main>
      {allowed && !aiLocked && <ShadowDraftDrawer draftId={draftId} getToken={getHubToken} onClose={closeDraft} canEvaluate={Boolean(training.data?.enabled && training.data?.canReview)} />}
    </div>
  )
}

export default function AiAgentHubPage() {
  return (
    <React.Suspense fallback={<div className="min-h-screen bg-background" />}>
      <AiAgentHubContent />
    </React.Suspense>
  )
}
