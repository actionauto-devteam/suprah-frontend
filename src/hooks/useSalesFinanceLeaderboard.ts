"use client"

import * as React from "react"
import { apiClient } from "@/lib/api-client"
import { readStoredCrmToken } from "@/lib/crm-token"
import {
  DEFAULT_PERIOD,
  DEFAULT_STORE,
  PERFORMANCE_PATH,
  PREFERENCE_PATH,
  SETTINGS_PATH,
  buildWeightsSavePayload,
  defaultLaneForDepartment,
  isLane,
  isPreferredLane,
  normalizePerformanceBoard,
  normalizeWeights,
  resetStoreForLane,
  resolvePreferredLane,
  scopeBoardToLane,
  unwrapPayload,
  type LeaderboardLane,
  type LeaderboardPeriodKey,
  type PerformanceLeaderboard,
  type PreferredLane,
  type ScoringWeights,
} from "@/lib/sales-finance-leaderboard"

const REFRESH_MS = 60_000

function messageOf(error: unknown, fallback: string): string {
  const message = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message
  return typeof message === "string" && message ? message : fallback
}

function analyticsHeaders(): Record<string, string> | undefined {
  const crmToken = readStoredCrmToken()
  return crmToken ? { Authorization: `Bearer ${crmToken}` } : undefined
}

export function useSalesFinanceLeaderboard(
  enabled = true,
  viewer?: { department?: string | null; role?: string | null },
) {
  const department = viewer?.department
  const role = viewer?.role
  const [lane, setLaneState] = React.useState<LeaderboardLane>(() => defaultLaneForDepartment(department, role))
  const [preferredLane, setPreferredLane] = React.useState<PreferredLane>("auto")
  const [period, setPeriod] = React.useState<LeaderboardPeriodKey>(DEFAULT_PERIOD)
  const [store, setStoreState] = React.useState(DEFAULT_STORE)
  const [board, setBoard] = React.useState<PerformanceLeaderboard | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState("")
  const [preferenceSaving, setPreferenceSaving] = React.useState(false)
  const [preferenceError, setPreferenceError] = React.useState("")
  const requestRef = React.useRef(0)
  const userPickedLane = React.useRef(false)
  const backendDefaultLane = React.useRef<LeaderboardLane | null>(null)
  const preferenceSavingRef = React.useRef(false)

  const applyDefaultLane = React.useCallback((next: LeaderboardLane) => {
    if (userPickedLane.current) return
    setLaneState((current) => (current === next ? current : next))
    setStoreState((current) => resetStoreForLane(next, current))
  }, [])

  React.useEffect(() => {
    applyDefaultLane(resolvePreferredLane(preferredLane, department, role, backendDefaultLane.current))
  }, [applyDefaultLane, department, preferredLane, role])

  const load = React.useCallback(async (quiet = false) => {
    if (!enabled) {
      setLoading(false)
      return
    }
    const id = ++requestRef.current
    if (!quiet) setLoading(true)
    try {
      const headers = analyticsHeaders()
      let res
      try {
        res = await apiClient.get(PERFORMANCE_PATH, {
          headers,
          params: { lane, period, store: lane === "online" ? "all" : store },
        })
      } catch (err) {
        const status = (err as { response?: { status?: number } })?.response?.status
        if (lane !== "online" || status !== 400) throw err
        // Current production still accepts only sales|finance. Fall back to the
        // combined sales payload filtered to the Online store until lane=online ships.
        res = await apiClient.get(PERFORMANCE_PATH, {
          headers,
          params: { lane: "sales", period, store: "online" },
        })
      }
      if (id !== requestRef.current) return
      const next = normalizePerformanceBoard(res.data)
      if (!next) {
        setBoard(null)
        setError("The leaderboard returned an unexpected response.")
        return
      }
      const scoped = scopeBoardToLane(next, lane)
      if (isLane(next.defaultLane)) backendDefaultLane.current = next.defaultLane
      if (!preferenceSavingRef.current && isPreferredLane(next.preferredLane)) setPreferredLane(next.preferredLane)
      setBoard(scoped)
      setError("")
      if (!userPickedLane.current) {
        applyDefaultLane(resolvePreferredLane(next.preferredLane ?? preferredLane, department, role, next.defaultLane))
      }
    } catch (err) {
      if (id !== requestRef.current) return
      setBoard(null)
      setError(messageOf(err, "Couldn't load the Sales & Finance Leaderboard. Please try again."))
    } finally {
      if (id === requestRef.current) setLoading(false)
    }
  }, [applyDefaultLane, department, enabled, lane, period, preferredLane, role, store])

  React.useEffect(() => {
    void load()
  }, [load])

  React.useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true)
    }, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [load])

  const setLane = React.useCallback((next: LeaderboardLane) => {
    userPickedLane.current = true
    setLaneState(next)
    setStoreState((current) => resetStoreForLane(next, current))
  }, [])

  const saveWeights = React.useCallback(async (scoringWeights: ScoringWeights) => {
    const headers = analyticsHeaders()
    const res = await apiClient.put(SETTINGS_PATH, buildWeightsSavePayload(scoringWeights), { headers })
    const payload = unwrapPayload(res.data)
    const saved = payload && typeof payload === "object"
      ? normalizeWeights((payload as { scoringWeights?: unknown }).scoringWeights ?? scoringWeights)
      : scoringWeights
    await load(true)
    return saved
  }, [load])

  const savePreference = React.useCallback(async (next: PreferredLane) => {
    const previous = preferredLane
    setPreferredLane(next)
    setPreferenceError("")
    preferenceSavingRef.current = true
    setPreferenceSaving(true)
    const resolved = resolvePreferredLane(next, department, role, backendDefaultLane.current)
    userPickedLane.current = false
    applyDefaultLane(resolved)
    try {
      const headers = analyticsHeaders()
      const res = await apiClient.put(PREFERENCE_PATH, { defaultLane: next }, { headers })
      const payload = unwrapPayload(res.data)
      const row = payload && typeof payload === "object" ? payload as Record<string, unknown> : {}
      const savedPreferred = isPreferredLane(row.preferredLane) ? row.preferredLane : next
      const savedDefault = isLane(row.defaultLane) ? row.defaultLane : resolvePreferredLane(savedPreferred, department, role, backendDefaultLane.current)
      setPreferredLane(savedPreferred)
      backendDefaultLane.current = savedDefault
      if (!userPickedLane.current) applyDefaultLane(savedDefault)
      return { preferredLane: savedPreferred, defaultLane: savedDefault }
    } catch (err) {
      setPreferredLane(previous)
      if (!userPickedLane.current) {
        applyDefaultLane(resolvePreferredLane(previous, department, role, backendDefaultLane.current))
      }
      const message = messageOf(err, "Couldn't save your default dashboard. Please try again.")
      setPreferenceError(message)
      throw err
    } finally {
      preferenceSavingRef.current = false
      setPreferenceSaving(false)
    }
  }, [applyDefaultLane, department, preferredLane, role])

  return {
    lane,
    setLane,
    preferredLane,
    preferenceSaving,
    preferenceError,
    savePreference,
    period,
    setPeriod,
    store,
    setStore: (next: string) => setStoreState(resetStoreForLane(lane, next)),
    board,
    loading,
    error,
    reload: load,
    saveWeights,
  }
}
