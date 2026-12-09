"use client"

import * as React from "react"

export function EmbedServiceWorkerBridge() {
  React.useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "SUPRAH_OPEN_LEAD_LINK") event.ports?.[0]?.postMessage({ ok: false })
    }
    navigator.serviceWorker.addEventListener("message", onMessage)
    return () => navigator.serviceWorker.removeEventListener("message", onMessage)
  }, [])
  return null
}
