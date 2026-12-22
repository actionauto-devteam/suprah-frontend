"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronRight, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useShiftBoard } from "@/hooks/useHrShifts";
import {
  addDaysIso,
  normalizeStatus,
  todayIso,
  type ShiftBoardEmployee,
} from "@/lib/hr-shifts";
import { EmployeeShiftRow } from "@/components/hr/hr-shift-ui";
import { RequestTimeOffModal } from "@/components/hr/RequestTimeOffModal";

const PREVIEW_COUNT = 8;

type CoverageTab = "on_shift" | "off" | "all";

function matchesTab(employee: ShiftBoardEmployee, tab: CoverageTab) {
  const status = normalizeStatus(employee.status);
  if (tab === "on_shift") return status === "on_shift";
  if (tab === "off") return status === "day_off" || status === "time_off";
  return true;
}

export function TeamShiftsWidget() {
  const router = useRouter();
  const today = todayIso();
  const [date, setDate] = React.useState(today);
  const [departmentId, setDepartmentId] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [tab, setTab] = React.useState<CoverageTab>("on_shift");
  const [expanded, setExpanded] = React.useState(false);
  const [requestOpen, setRequestOpen] = React.useState(false);

  const { data, isLoading, isError, refetch } = useShiftBoard({
    date,
    search: search.trim() || undefined,
  });

  const departmentEmployees = React.useMemo(() => {
    const rows = data?.employees || [];
    return departmentId ? rows.filter((employee) => employee.departmentId === departmentId) : rows;
  }, [data?.employees, departmentId]);

  const employees = React.useMemo(
    () => departmentEmployees.filter((employee) => matchesTab(employee, tab)),
    [departmentEmployees, tab],
  );
  const allCount = data?.departments.reduce((sum, dept) => sum + dept.total, 0) || data?.summary.totalEmployees || 0;
  const visible = expanded ? employees : employees.slice(0, PREVIEW_COUNT);
  const pending = data?.summary.pendingTimeOffRequests || 0;

  return (
    <section className="relative flex flex-col overflow-hidden rounded-2xl border border-border/40 bg-card/40 shadow-sm backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/20 px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <Users className="size-4 shrink-0 text-violet-500" />
          <h2 className="truncate text-base font-black tracking-tight">Team Shifts & Coverage</h2>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setRequestOpen(true)}>
            Request Time Off
          </Button>
          <button
            onClick={() => router.push("/crm/hr?tab=shifts")}
            className="flex items-center gap-1 text-xs font-bold text-muted-foreground/60 transition-colors hover:text-primary"
          >
            View full schedule
            <ChevronRight className="size-3" />
          </button>
        </div>
      </div>

      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap gap-1.5">
          <MetricPill label="On Shift" value={data?.summary.onShift ?? "—"} tone="emerald" />
          <MetricPill label="Day Off" value={data?.summary.dayOff ?? "—"} tone="sky" />
          <MetricPill label="Time Off / PTO" value={data?.summary.timeOff ?? "—"} tone="amber" />
          {pending > 0 ? (
            <button
              onClick={() => router.push("/crm/hr?tab=time-off")}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-amber-700 dark:text-amber-300"
            >
              Pending Requests
              <span className="rounded-full bg-amber-500 px-1.5 text-[10px] text-white">{pending}</span>
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <DateChip active={date === today} onClick={() => setDate(today)}>
            Today
          </DateChip>
          <DateChip active={date === addDaysIso(today, 1)} onClick={() => setDate(addDaysIso(today, 1))}>
            Tomorrow
          </DateChip>
          <label className="inline-flex items-center gap-1.5 rounded-full border border-border/40 bg-background/50 px-2 py-1 text-[10px] font-semibold text-muted-foreground">
            <CalendarDays className="size-3" />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="bg-transparent text-[11px] text-foreground outline-none"
            />
          </label>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-0.5" style={{ scrollbarWidth: "none" }}>
          <FilterChip active={!departmentId} onClick={() => setDepartmentId("")}>
            All {allCount || ""}
          </FilterChip>
          {(data?.departments || []).map((dept) => (
            <FilterChip
              key={dept.id}
              active={departmentId === dept.id}
              onClick={() => setDepartmentId(dept.id)}
            >
              {dept.name} {dept.total}
            </FilterChip>
          ))}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground/50" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employees"
            className="h-8 pl-8 text-xs"
          />
        </div>

        <div className="flex rounded-xl border border-border/30 bg-muted/20 p-0.5">
          {([
            ["on_shift", "On Shift"],
            ["off", "Off Today"],
            ["all", "All"],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                setTab(id);
                setExpanded(false);
              }}
              className={`flex-1 rounded-lg px-2 py-1.5 text-[11px] font-bold ${
                tab === id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-muted/40" />
            ))}
          </div>
        ) : isError ? (
          <div className="rounded-xl border border-border/30 px-3 py-6 text-center">
            <p className="text-xs text-muted-foreground">Could not load shift coverage.</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        ) : visible.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground/70">No one matches this view.</p>
        ) : (
          <div className="space-y-1.5">
            {visible.map((employee) => (
              <EmployeeShiftRow key={employee.userId} employee={employee} />
            ))}
          </div>
        )}

        {employees.length > PREVIEW_COUNT ? (
          <button
            onClick={() => setExpanded((v) => !v)}
            className="w-full text-center text-[11px] font-bold text-muted-foreground hover:text-foreground"
          >
            {expanded ? "Show fewer" : `Show all ${employees.length}`}
          </button>
        ) : null}
      </div>

      <RequestTimeOffModal open={requestOpen} onOpenChange={setRequestOpen} onSubmitted={() => refetch()} />
    </section>
  );
}

function MetricPill({
  label,
  value,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  tone: "emerald" | "sky" | "amber";
}) {
  const tones = {
    emerald: "border-emerald-500/20 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300",
    sky: "border-sky-500/20 bg-sky-500/8 text-sky-700 dark:text-sky-300",
    amber: "border-amber-500/20 bg-amber-500/8 text-amber-700 dark:text-amber-300",
  };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wide ${tones[tone]}`}>
      {label}
      <span className="tabular-nums">{value}</span>
    </span>
  );
}

function DateChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${
        active
          ? "border-primary/30 bg-primary/10 text-primary"
          : "border-border/40 text-muted-foreground hover:bg-muted/40"
      }`}
    >
      {children}
    </button>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
        active
          ? "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300"
          : "border-border/40 text-muted-foreground hover:bg-muted/40"
      }`}
    >
      {children}
    </button>
  );
}
