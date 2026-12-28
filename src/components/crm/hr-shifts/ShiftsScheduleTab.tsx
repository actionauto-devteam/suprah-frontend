"use client";

import * as React from "react";
import { Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { userErrorMessage } from "@/lib/user-error";
import { useHrShiftMutations, useShiftSchedules, useShiftWeek } from "@/hooks/useHrShifts";
import {
  WEEKDAYS,
  WEEKDAY_PRESET_MON_FRI,
  addDaysIso,
  formatShiftHours,
  normalizeStatus,
  startOfWeekIso,
  todayIso,
  weekdayLabel,
  type ShiftScheduleEmployee,
  type ShiftWeekDay,
  type ShiftWeekEmployee,
  type WeeklySchedule,
} from "@/lib/hr-shifts";
import { ShiftAvatar, StatusPill } from "@/components/hr/hr-shift-ui";

export function ShiftsScheduleTab({ token, canManage = true }: { token: string; canManage?: boolean }) {
  const today = todayIso();
  const [startDate, setStartDate] = React.useState(startOfWeekIso(today));
  const [departmentId, setDepartmentId] = React.useState("");
  const [search, setSearch] = React.useState("");
  const week = useShiftWeek({ startDate, departmentId: departmentId || undefined, search: search.trim() || undefined }, true, token);
  const schedules = useShiftSchedules(true, token);
  const { saveOverride, saveSchedule, bulkApply } = useHrShiftMutations(token);

  const [cell, setCell] = React.useState<{ employee: ShiftWeekEmployee; day: ShiftWeekDay } | null>(null);
  const [editEmployee, setEditEmployee] = React.useState<ShiftScheduleEmployee | null>(null);
  const [bulkOpen, setBulkOpen] = React.useState(false);

  const departments = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const employee of week.data?.employees || []) {
      if (employee.departmentId) map.set(employee.departmentId, employee.departmentName || employee.departmentId);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [week.data?.employees]);

  return (
    <div className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => setStartDate(addDaysIso(startDate, -7))}>
          Previous week
        </Button>
        <Button size="sm" variant="outline" onClick={() => setStartDate(startOfWeekIso(today))}>
          This week
        </Button>
        <Button size="sm" variant="outline" onClick={() => setStartDate(addDaysIso(startDate, 7))}>
          Next week
        </Button>
        <div className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground/50" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search team" className="h-8 pl-8 text-xs" />
        </div>
        <select
          value={departmentId}
          onChange={(e) => setDepartmentId(e.target.value)}
          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
        >
          <option value="">All departments</option>
          {departments.map((dept) => (
            <option key={dept.id} value={dept.id}>
              {dept.name}
            </option>
          ))}
        </select>
        {canManage ? (
          <Button size="sm" onClick={() => setBulkOpen(true)}>
            Bulk Apply Schedule
          </Button>
        ) : null}
      </div>

      {week.isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : week.isError ? (
        <p className="py-10 text-center text-xs text-muted-foreground">Could not load the weekly schedule.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border/40">
          <table className="w-full min-w-[640px] table-fixed text-left text-xs">
            <thead className="bg-muted/30">
              <tr>
                <th className="sticky left-0 w-40 bg-muted/30 px-3 py-2 font-bold">Employee</th>
                {(week.data?.dates || []).map((date) => (
                  <th key={date} className="px-1.5 py-2 font-bold">
                    <div>{weekdayLabel(date)}</div>
                    <div className="font-medium text-muted-foreground">
                      {(week.data?.dailySummary.find((d) => d.date === date)?.onShift ?? 0)} on
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(week.data?.employees || []).map((employee) => (
                <tr key={employee.userId} className="border-t border-border/30">
                  <td className="sticky left-0 bg-card px-3 py-2">
                    <button
                      className="flex items-center gap-2 text-left"
                      onClick={() => {
                        if (!canManage) return;
                        const found = schedules.data?.find((row) => row.userId === employee.userId);
                        setEditEmployee(
                          found || {
                            userId: employee.userId,
                            name: employee.name,
                            departmentId: employee.departmentId,
                            departmentName: employee.departmentName,
                            weekly: WEEKDAY_PRESET_MON_FRI,
                          },
                        );
                      }}
                    >
                      <ShiftAvatar name={employee.name} avatarUrl={employee.avatarUrl} size="sm" />
                      <span>
                        <span className="block font-semibold">{employee.name}</span>
                        <span className="block text-[10px] text-muted-foreground">{employee.departmentName || "No department"}</span>
                      </span>
                    </button>
                  </td>
                  {(week.data?.dates || []).map((date) => {
                    const day = employee.days.find((item) => item.date === date) || {
                      date,
                      status: "unscheduled",
                    };
                    return (
                      <td key={date} className="px-1.5 py-1.5">
                        <button
                          onClick={() => canManage && setCell({ employee, day })}
                          className="flex min-h-11 w-full flex-col items-start rounded-lg border border-border/30 bg-background/50 px-1.5 py-1 text-left hover:border-emerald-500/30"
                        >
                          <StatusPill status={day.status} />
                          <span className="mt-1 text-[10px] tabular-nums text-muted-foreground">
                            {formatShiftHours(day.startTime, day.endTime) || "—"}
                          </span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <OverrideDialog
        cell={cell}
        onClose={() => setCell(null)}
        onSave={async (body) => {
          await saveOverride.mutateAsync(body);
          toast.success("Day updated.");
          setCell(null);
        }}
        saving={saveOverride.isPending}
      />

      <ScheduleDialog
        employee={editEmployee}
        onClose={() => setEditEmployee(null)}
        onSave={async (weekly) => {
          if (!editEmployee) return;
          await saveSchedule.mutateAsync({ userId: editEmployee.userId, weekly });
          toast.success("Weekly schedule saved.");
          setEditEmployee(null);
        }}
        saving={saveSchedule.isPending}
      />

      <BulkScheduleDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        employees={schedules.data || []}
        departments={departments}
        saving={bulkApply.isPending}
        onSave={async (body) => {
          await bulkApply.mutateAsync({ ...body, employees: schedules.data || [] });
          toast.success("Schedule applied.");
          setBulkOpen(false);
        }}
      />
    </div>
  );
}

function OverrideDialog({
  cell,
  onClose,
  onSave,
  saving,
}: {
  cell: { employee: ShiftWeekEmployee; day: ShiftWeekDay } | null;
  onClose: () => void;
  onSave: (body: {
    userId: string;
    date: string;
    status: "on_shift" | "day_off" | "clear";
    startTime?: string;
    endTime?: string;
    note?: string;
  }) => Promise<void>;
  saving: boolean;
}) {
  const [status, setStatus] = React.useState<"on_shift" | "day_off" | "clear">("on_shift");
  const [startTime, setStartTime] = React.useState("09:00");
  const [endTime, setEndTime] = React.useState("18:00");
  const [note, setNote] = React.useState("");
  const [saveError, setSaveError] = React.useState("");

  React.useEffect(() => {
    if (!cell) return;
    const current = normalizeStatus(cell.day.status);
    setStatus(current === "day_off" ? "day_off" : "on_shift");
    setStartTime(cell.day.startTime || "09:00");
    setEndTime(cell.day.endTime || "18:00");
    setNote(cell.day.note || "");
    setSaveError("");
  }, [cell]);

  const save = async () => {
    if (!cell) return;
    setSaveError("");
    try {
      await onSave({
        userId: cell.employee.userId,
        date: cell.day.date,
        status,
        startTime: status === "on_shift" ? startTime : undefined,
        endTime: status === "on_shift" ? endTime : undefined,
        note: note.trim() || undefined,
      });
    } catch (error) {
      const message = userErrorMessage(error, "update this day");
      setSaveError(message);
      toast.error(message);
    }
  };

  return (
    <Dialog open={!!cell} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {cell ? `${cell.employee.name} · ${weekdayLabel(cell.day.date)}` : "Day override"}
          </DialogTitle>
          <DialogDescription>Set a one-day override, or clear it to use the weekly schedule.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-3 gap-1.5">
            {([
              ["on_shift", "On Shift"],
              ["day_off", "Day Off"],
              ["clear", "Use weekly"],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setStatus(id)}
                className={`h-8 rounded-lg border text-[11px] font-semibold ${
                  status === id ? "border-emerald-500/40 bg-emerald-500/10" : "border-border/40"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {status === "on_shift" ? (
            <div className="grid grid-cols-2 gap-2">
              <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
              <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>
          ) : null}
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note" />
          {saveError ? (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {saveError}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button disabled={!cell || saving} onClick={() => void save()}>
            Save day
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function WeeklyEditor({
  weekly,
  onChange,
}: {
  weekly: WeeklySchedule;
  onChange: (next: WeeklySchedule) => void;
}) {
  return (
    <div className="space-y-1.5">
      {WEEKDAYS.map((day) => {
        const value = weekly[day.key] || { off: true };
        return (
          <div key={day.key} className="grid grid-cols-[4.5rem_1fr_1fr_auto] items-center gap-2">
            <span className="text-xs font-semibold">{day.short}</span>
            <Input
              type="time"
              disabled={!!value.off}
              value={value.startTime || "09:00"}
              onChange={(e) => onChange({ ...weekly, [day.key]: { ...value, off: false, startTime: e.target.value } })}
            />
            <Input
              type="time"
              disabled={!!value.off}
              value={value.endTime || "18:00"}
              onChange={(e) => onChange({ ...weekly, [day.key]: { ...value, off: false, endTime: e.target.value } })}
            />
            <button
              type="button"
              onClick={() => onChange({ ...weekly, [day.key]: { ...value, off: !value.off } })}
              className={`h-8 rounded-md border px-2 text-[10px] font-bold ${
                value.off ? "border-sky-500/30 bg-sky-500/10" : "border-border/40"
              }`}
            >
              {value.off ? "Off" : "On"}
            </button>
          </div>
        );
      })}
    </div>
  );
}

function ScheduleDialog({
  employee,
  onClose,
  onSave,
  saving,
}: {
  employee: ShiftScheduleEmployee | null;
  onClose: () => void;
  onSave: (weekly: WeeklySchedule) => Promise<void>;
  saving: boolean;
}) {
  const [weekly, setWeekly] = React.useState<WeeklySchedule>(WEEKDAY_PRESET_MON_FRI);
  const [saveError, setSaveError] = React.useState("");
  React.useEffect(() => {
    if (employee) {
      setWeekly(employee.weekly || WEEKDAY_PRESET_MON_FRI);
      setSaveError("");
    }
  }, [employee]);

  const save = async () => {
    setSaveError("");
    try {
      await onSave(weekly);
    } catch (error) {
      const message = userErrorMessage(error, "save this schedule");
      setSaveError(message);
      toast.error(message);
    }
  };

  return (
    <Dialog open={!!employee} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{employee ? `${employee.name} weekly schedule` : "Schedule"}</DialogTitle>
          <DialogDescription>Edit the recurring Sunday through Saturday hours for this employee.</DialogDescription>
        </DialogHeader>
        <WeeklyEditor weekly={weekly} onChange={setWeekly} />
        {saveError ? (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {saveError}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => setWeekly(WEEKDAY_PRESET_MON_FRI)}>
            Mon–Fri 9–6
          </Button>
          <Button disabled={saving} onClick={() => void save()}>
            Save schedule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function BulkScheduleDialog({
  open,
  onOpenChange,
  employees,
  departments,
  saving,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: ShiftScheduleEmployee[];
  departments: { id: string; name: string }[];
  saving: boolean;
  onSave: (body: { userIds?: string[]; departmentId?: string; weekly: WeeklySchedule }) => Promise<void>;
}) {
  const [departmentId, setDepartmentId] = React.useState("");
  const [selected, setSelected] = React.useState<string[]>([]);
  const [weekly, setWeekly] = React.useState<WeeklySchedule>(WEEKDAY_PRESET_MON_FRI);
  const [saveError, setSaveError] = React.useState("");

  React.useEffect(() => {
    if (!open) return;
    setDepartmentId("");
    setSelected([]);
    setWeekly(WEEKDAY_PRESET_MON_FRI);
    setSaveError("");
  }, [open]);

  const visible = departmentId ? employees.filter((e) => e.departmentId === departmentId) : employees;

  const save = async () => {
    setSaveError("");
    try {
      await onSave({
        departmentId: departmentId || undefined,
        userIds: departmentId ? undefined : selected,
        weekly,
      });
    } catch (error) {
      const message = userErrorMessage(error, "apply this schedule");
      setSaveError(message);
      toast.error(message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Bulk Apply Schedule</DialogTitle>
          <DialogDescription>Apply one weekly schedule to selected employees or a whole department.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <select
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setSelected([]);
            }}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Pick employees</option>
            {departments.map((dept) => (
              <option key={dept.id} value={dept.id}>
                Whole department: {dept.name}
              </option>
            ))}
          </select>
          {!departmentId ? (
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-border/40 p-2">
              {visible.map((employee) => (
                <label key={employee.userId} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={selected.includes(employee.userId)}
                    onChange={(e) =>
                      setSelected((current) =>
                        e.target.checked ? [...current, employee.userId] : current.filter((id) => id !== employee.userId),
                      )
                    }
                  />
                  {employee.name}
                </label>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Applies to everyone in this department.</p>
          )}
          <WeeklyEditor weekly={weekly} onChange={setWeekly} />
          {saveError ? (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {saveError}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button disabled={saving || (!departmentId && selected.length === 0)} onClick={() => void save()}>
            Apply schedule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
