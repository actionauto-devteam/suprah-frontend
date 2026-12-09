"use client"

import * as React from "react"
import { usePathname } from "next/navigation"

const EMBED_KEY = "suprah:embed"

function insideFrame() {
  try {
    return window.self !== window.top
  } catch {
    return true
  }
}

function readEmbedFlag() {
  if (typeof window === "undefined" || !insideFrame()) return false
  const asked = new URLSearchParams(window.location.search).get("embed") === "1"
  try {
    if (asked) window.sessionStorage.setItem(EMBED_KEY, "1")
    return asked || window.sessionStorage.getItem(EMBED_KEY) === "1"
  } catch {
    return asked
  }
}

const subscribe = () => () => {}

export function useEmbedMode() {
  const pathname = usePathname()
  const flagged = React.useSyncExternalStore(subscribe, readEmbedFlag, () => false)
  return flagged && (pathname === "/crm" || Boolean(pathname?.startsWith("/crm/")))
}
