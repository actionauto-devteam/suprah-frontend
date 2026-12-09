"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { useEmbedMode } from "./useEmbedMode"

export function HideOnEmbed({ children, keepInFrame = false }: { children: React.ReactNode; keepInFrame?: boolean }) {
  const pathname = usePathname()
  const embedded = useEmbedMode()
  if ((embedded && !keepInFrame) || pathname?.startsWith("/embed")) return null
  return <>{children}</>
}
