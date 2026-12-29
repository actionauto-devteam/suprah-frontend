"use client"

import { Mail } from "lucide-react"
import { SUPPORT_EMAIL } from "@/lib/support-contact"
import type { SupportRouting } from "@/lib/customer-launch"

export function UnlinkedSupportFallback({
  routing,
  title,
}: {
  routing: SupportRouting
  title: string
}) {
  const email = routing.fallback?.email || SUPPORT_EMAIL
  const backendMessage = String(routing.fallback?.message || "").trim()
  const message =
    !backendMessage || /not linked to a dealership/i.test(backendMessage)
      ? `We can't reach your dealership from this account yet. Email ${email} and we'll help you from there.`
      : backendMessage

  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Mail className="h-5 w-5" />
      </div>
      <h1 className="mt-4 text-xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{message}</p>
      <a
        href={`mailto:${email}`}
        className="mt-4 inline-flex h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
      >
        Email {email}
      </a>
    </div>
  )
}
