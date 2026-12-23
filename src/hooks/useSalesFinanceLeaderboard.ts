"use client"

import * as React from "react"
import { apiClient } from "@/lib/api-client"
import { readStoredCrmToken } from "@/lib/crm-token"
import {
  DEFAULT_LANE,
  DEFAULT_PERIOD,
  DEFAULT_STORE,
  PERFORMANCE_PATH,
  SETTINGS_PATH,
  buildWeightsSavePayload,
  normalizePerformanceBoard,
  normalizeWeights,
  unwrapPayload,
  type LeaderboardLane,
  type LeaderboardPeriodKey,
  type PerformanceLeaderboard,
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

export function useSalesFinanceLeaderboard(enabled = true) {
  const [lane, setLaneState] = React.useState<LeaderboardLane>(DEFAULT_LANE)
  const [period, setPeriod] = React.useState<LeaderboardPeriodKey>(DEFAULT_PERIOD)
  const [store, setStoreState] = React.useState(DEFAULT_STORE)
  const [board, setBoard] = React.useState<PerformanceLeaderboard | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState("")
  const requestRef = React.useRef(0)

  const load = React.useCallback(async (quiet = false) => {
    if (!enabled) {
      setLoading(false)
      return
    }
    const id = ++requestRef.current
    if (!quiet) setLoading(true)
    try {
      const headers = analyticsHeaders()
      const res = await apiClient.get(PERFORMANCE_PATH, {
        headers,
        params: { lane, period, store },
      })
      if (id !== requestRef.current) return
      const next = normalizePerformanceBoard(res.data)
      if (!next) {
        setBoard(null)
        setError("The leaderboard returned an unexpected response.")
        return
      }
      setBoard(next)
      setError("")
    } catch (err) {
      if (id !== requestRef.current) return
      setBoard(null)
      setError(messageOf(err, "Couldn't load the Sales & Finance Leaderboard. Please try again."))
    } finally {
      if (id === requestRef.current) setLoading(false)
    }
  }, [enabled, lane, period, store])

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
    setLaneState(next)
    if (next === "finance") {
      setStoreState((current) => (current === "online" ? DEFAULT_STORE : current))
    }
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

  return {
    lane,
    setLane,
    period,
    setPeriod,
    store,
    setStore: setStoreState,
    board,
    loading,
    error,
    reload: load,
    saveWeights,
  }
}
