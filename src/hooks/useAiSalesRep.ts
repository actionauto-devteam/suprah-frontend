"use client"

import * as React from "react"
import { apiClient } from "@/lib/api-client"
import {
  readHttpStatus,
  readSalesRepCoachingList,
  readSalesRepSettings,
  salesRepErrorMessage,
  type SalesRepCoachingRule,
  type SalesRepSettingsPayload,
} from "@/lib/aiSalesRep"

type GetToken = () => Promise<string | null>

async function authHeaders(getToken: GetToken) {
  const token = await getToken()
  if (!token) throw new Error("Please sign in again")
  return { Authorization: `Bearer ${token}` }
}

export function useAiSalesRep(getToken: GetToken, enabled = true) {
  const [settings, setSettings] = React.useState<SalesRepSettingsPayload | null>(null)
  const [rules, setRules] = React.useState<SalesRepCoachingRule[] | null>(null)
  const [canToggle, setCanToggle] = React.useState(false)
  const [loading, setLoading] = React.useState(enabled)
  const [error, setError] = React.useState<string | null>(null)
  const getTokenRef = React.useRef(getToken)
  const [reloadKey, setReloadKey] = React.useState(0)

  React.useEffect(() => {
    getTokenRef.current = getToken
  }, [getToken])

  React.useEffect(() => {
    if (!enabled) {
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    const load = async () => {
      try {
        const headers = await authHeaders(getTokenRef.current)
        const settingsRes = await apiClient.get("/api/crm/ai-sales-rep", { headers })
        const nextSettings = readSalesRepSettings(settingsRes.data)
        if (!nextSettings) throw new Error("Could not load online sales rep settings")
        let nextCanToggle = false
        let nextRules: SalesRepCoachingRule[] | null = null
        try {
          const coachingRes = await apiClient.get("/api/crm/ai-sales-rep/coaching", { headers })
          nextCanToggle = true
          nextRules = readSalesRepCoachingList(coachingRes.data)
        } catch (err) {
          if (readHttpStatus(err) !== 403) throw err
        }
        if (!cancelled) {
          setSettings(nextSettings)
          setCanToggle(nextCanToggle)
          setRules(nextRules)
        }
      } catch (err) {
        if (!cancelled) setError(salesRepErrorMessage(err, "Could not load online sales rep settings"))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [enabled, reloadKey])

  const reload = React.useCallback(() => setReloadKey((key) => key + 1), [])
  return { settings, rules, canToggle, loading, error, reload, setSettings, setRules }
}
