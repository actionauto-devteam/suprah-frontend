"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn, resolveImageUrl } from "@/lib/utils";
import {
  formatShiftHours,
  initials,
  normalizeStatus,
  statusLabel,
  timeOffTypeLabel,
  type ShiftBoardEmployee,
  type TimeOffRequest,
} from "@/lib/hr-shifts";

export function ShiftAvatar({
  name,
  avatarUrl,
  live,
  size = "md",
}: {
  name: string;
  avatarUrl?: string | null;
  live?: boolean;
  size?: "sm" | "md";
}) {
  const dim = size === "sm" ? "size-7" : "size-8";
  return (
    <span className="relative shrink-0">
      <Avatar className={dim}>
        {avatarUrl ? <AvatarImage src={resolveImageUrl(avatarUrl)} alt="" /> : null}
        <AvatarFallback className="bg-emerald-600 text-[9px] font-bold text-white">
          {initials(name)}
        </AvatarFallback>
      </Avatar>
      {live ? (
        <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-background bg-emerald-500" />
      ) : null}
    </span>
  );
}

export function StatusPill({ status, className }: { status?: string | null; className?: string }) {
  const key = normalizeStatus(status);
  const tone =
    key === "on_shift" || key === "approved"
      ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
      : key === "day_off"
        ? "bg-sky-500/12 text-sky-700 dark:text-sky-300"
        : key === "time_off" || key === "pending"
          ? "bg-amber-500/12 text-amber-700 dark:text-amber-300"
          : key === "denied"
            ? "bg-rose-500/12 text-rose-700 dark:text-rose-300"
            : "bg-muted text-muted-foreground";
  return (
    <span className={cn("inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide", tone, className)}>
      {statusLabel(status)}
    </span>
  );
}

export function DepartmentBadge({ name }: { name?: string | null }) {
  if (!name) return null;
  return (
    <span className="inline-flex max-w-[9rem] truncate rounded-full border border-border/40 bg-muted/40 px-1.5 py-0.5 text-[9px] font-semibold text-muted-foreground">
      {name}
    </span>
  );
}

export function EmployeeShiftRow({ employee }: { employee: ShiftBoardEmployee }) {
  const hours = formatShiftHours(employee.startTime, employee.endTime);
  const tag =
    normalizeStatus(employee.status) === "time_off"
      ? timeOffTypeLabel(employee.timeOff?.type) || "PTO"
      : normalizeStatus(employee.status) === "day_off"
        ? "Day Off"
        : null;
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-border/30 bg-background/40 px-2.5 py-2">
      <ShiftAvatar name={employee.name} avatarUrl={employee.avatarUrl} live={employee.isOnShiftNow} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-xs font-semibold">{employee.name}</p>
          {employee.isOnShiftNow ? (
            <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" title="On shift now" />
          ) : null}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
          <DepartmentBadge name={employee.departmentName} />
        </div>
      </div>
      {tag ? <StatusPill status={employee.status} /> : hours ? (
        <span className="shrink-0 text-[10px] font-semibold tabular-nums text-muted-foreground">{hours}</span>
      ) : (
        <StatusPill status={employee.status} />
      )}
    </div>
  );
}

export function TimeOffStatusPill({ status }: { status?: string | null }) {
  return <StatusPill status={status} />;
}

export function conflictSummary(request: TimeOffRequest): string | null {
  const conflicts = request.departmentConflicts || [];
  if (!conflicts.length) return null;
  const names = conflicts.slice(0, 3).map((c) => c.name);
  const extra = conflicts.length > 3 ? ` +${conflicts.length - 3} more` : "";
  return `${names.join(", ")}${extra} already off in this department`;
}
