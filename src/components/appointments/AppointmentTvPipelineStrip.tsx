"use client"

import { ChevronRight, Flame } from "lucide-react"
import { cn } from "@/lib/utils"
import type { TvAppointmentLeadIn, TvDealStageCount } from "@/lib/appointment-tv-pipeline"

type AppointmentTvPipelineStripProps = {
  appointments: TvAppointmentLeadIn
  stages: TvDealStageCount[]
  tight?: boolean
}

function LeadPill({
  label,
  value,
  tight,
}: {
  label: string
  value: number
  tight?: boolean
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col justify-center rounded-xl border border-white/10 bg-white/[0.04] px-2.5",
        tight ? "py-1" : "py-1.5",
      )}
    >
      <p className={cn("whitespace-nowrap font-semibold uppercase tracking-[0.08em] text-white/45", tight ? "text-[9px]" : "text-[10px]")}>
        {label}
      </p>
      <p className={cn("font-semibold tabular-nums tracking-tight text-white", tight ? "text-lg" : "text-xl sm:text-2xl")}>
        {value}
      </p>
    </div>
  )
}

function StageCard({ stage, tight }: { stage: TvDealStageCount; tight?: boolean }) {
  return (
    <article
      data-tv-pipeline-stage={stage.stage}
      className={cn(
        "relative min-w-0 overflow-hidden rounded-xl border border-white/10 bg-white/[0.04]",
        tight ? "px-2 py-1" : "px-2.5 py-1.5",
      )}
    >
      <span aria-hidden className={cn("absolute inset-x-0 top-0 h-0.5 opacity-90", stage.dot)} />
      <div className="flex items-center gap-1.5">
        <span className={cn("size-1.5 shrink-0 rounded-full", stage.dot)} />
        <p className={cn("truncate font-medium text-white/70", tight ? "text-[10px]" : "text-[11px] sm:text-xs")}>
          {stage.label}
        </p>
      </div>
      <div className="mt-0.5 flex items-baseline justify-between gap-1.5">
        <p className={cn("font-semibold tabular-nums leading-none text-white", tight ? "text-xl" : "text-2xl")}>
          {stage.count}
        </p>
        {stage.late > 0 && (
          <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-400">
            <Flame className="size-2.5" />
            {stage.late} late
          </span>
        )}
      </div>
      {stage.targetMinutes != null && (
        <p className="mt-0.5 whitespace-nowrap font-mono text-[10px] text-white/40">target {stage.targetMinutes}m</p>
      )}
    </article>
  )
}

export function AppointmentTvPipelineStrip({
  appointments,
  stages,
  tight = false,
}: AppointmentTvPipelineStripProps) {
  return (
    <section
      data-testid="tv-pipeline-strip"
      aria-label="Appointments to Deal Desk to F&I"
      className={cn(
        "shrink-0 overflow-x-hidden rounded-2xl border border-white/10 bg-white/[0.03] px-3 sm:px-4",
        tight ? "py-1" : "py-1.5",
      )}
    >
      <div className="flex flex-col gap-1.5 xl:flex-row xl:items-stretch">
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 xl:w-[26rem] xl:shrink-0">
          <LeadPill label="Today" value={appointments.today} tight={tight} />
          <LeadPill label="Completed" value={appointments.completed} tight={tight} />
          <LeadPill label="Follow-up" value={appointments.followUp} tight={tight} />
          <LeadPill label="Active" value={appointments.active} tight={tight} />
        </div>
        <div className="hidden items-center text-white/30 xl:flex" aria-hidden>
          <ChevronRight className="size-5" />
        </div>
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-6">
          {stages.map((stage) => (
            <StageCard key={stage.stage} stage={stage} tight={tight} />
          ))}
        </div>
      </div>
    </section>
  )
}
