"use client"

import * as React from "react"
import { ArrowLeft, Calendar, Clock, Contact, Plus, TrendingUp, Tv, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PayPeriodSwitcher, PayPeriodSummary } from "@/components/appointments/PayPeriodControls"
import {
  PAY_PERIOD,
  appointmentPeriodLabel,
  type AppointmentPeriodChoice,
} from "@/lib/appointment-pay-period"
import { cn } from "@/lib/utils"

function PreviewStatCard({
  label,
  value,
  icon,
  sublabel,
}: {
  label: string
  value: number
  icon: React.ReactNode
  sublabel: string
}) {
  return (
    <div className="group relative overflow-hidden rounded-xl border bg-card px-4 py-4 shadow-sm">
      <div className="absolute top-0 left-0 right-0 h-0.75 rounded-t-xl bg-primary" />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground [overflow-wrap:anywhere]">
            {label}
          </p>
          <p className="mt-1 text-3xl font-bold tabular-nums leading-none">{value.toLocaleString()}</p>
          <p className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">{sublabel}</p>
        </div>
        <div className="mt-0.5 shrink-0 rounded-lg bg-primary/10 p-2 text-primary">{icon}</div>
      </div>
    </div>
  )
}

export function AppointmentsPreviewClient() {
  const [periodChoice, setPeriodChoice] = React.useState<AppointmentPeriodChoice>(PAY_PERIOD)
  const periodLabel = appointmentPeriodLabel(periodChoice, null)

  return (
    <div className="min-h-dvh min-w-0 max-w-full overflow-x-hidden bg-background">
      <div className="w-full space-y-6 px-4 pb-10 pt-6 sm:px-6">
        <div className="overflow-x-hidden md:flex md:items-start md:justify-between md:gap-6">
          <div className="min-w-0 space-y-1">
            <div className="flex min-w-0 items-center gap-3">
              <Button variant="ghost" size="sm" className="h-9 w-9 shrink-0 rounded-lg border border-border/60 p-0">
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div>
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Appointments</h1>
                <p className="text-sm text-muted-foreground">Manage events, calendar, and customer records</p>
              </div>
            </div>
          </div>
          <div className="mt-4 flex w-full flex-wrap items-center gap-2 md:mt-0 md:w-auto md:justify-end md:self-start">
            <Button asChild variant="outline" size="sm" className="gap-1.5 px-3 sm:px-4">
              <a href="#tv" aria-label="Open TV board">
                <Tv className="h-4 w-4" />
                <span className="hidden sm:inline">TV Board</span>
              </a>
            </Button>
            <Button type="button" size="sm" aria-label="Create appointment" className="gap-1.5 px-3 sm:px-4">
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">New Appointment</span>
            </Button>
          </div>
        </div>

        <PayPeriodSwitcher value={periodChoice} onChange={setPeriodChoice} label={periodLabel} />
        <PayPeriodSummary counts={{ open: 12, completed: 28, cancelled: 3, noShow: 2, duplicatesDropped: 1 }} />

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <PreviewStatCard label="Total" value={45} icon={<Calendar className="h-4 w-4" />} sublabel={periodLabel} />
          <PreviewStatCard label="Today" value={6} icon={<Clock className="h-4 w-4" />} sublabel="Scheduled today" />
          <PreviewStatCard label="Upcoming" value={12} icon={<TrendingUp className="h-4 w-4" />} sublabel="Active pipeline" />
          <PreviewStatCard label="Cust. Bookings" value={9} icon={<Users className="h-4 w-4" />} sublabel="By customers" />
          <div className={cn("col-span-2 sm:col-span-1")}>
            <PreviewStatCard label="Customers" value={31} icon={<Contact className="h-4 w-4" />} sublabel="Unique customers" />
          </div>
        </div>
      </div>
    </div>
  )
}
