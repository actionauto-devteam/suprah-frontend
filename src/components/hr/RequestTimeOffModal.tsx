"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { userErrorMessage } from "@/lib/user-error";
import { useHrShiftMutations } from "@/hooks/useHrShifts";
import {
  TIME_OFF_TYPES,
  todayIso,
  type TimeOffPartialDay,
  type TimeOffType,
} from "@/lib/hr-shifts";

export function RequestTimeOffModal({
  open,
  onOpenChange,
  token,
  onSubmitted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token?: string | null;
  onSubmitted?: () => void;
}) {
  const { createRequest } = useHrShiftMutations(token);
  const [type, setType] = React.useState<TimeOffType>("pto");
  const [startDate, setStartDate] = React.useState(todayIso());
  const [endDate, setEndDate] = React.useState(todayIso());
  const [partialDay, setPartialDay] = React.useState<TimeOffPartialDay>("full");
  const [reason, setReason] = React.useState("");

  React.useEffect(() => {
    if (!open) return;
    const today = todayIso();
    setType("pto");
    setStartDate(today);
    setEndDate(today);
    setPartialDay("full");
    setReason("");
  }, [open]);

  const submit = async () => {
    if (!startDate || !endDate) {
      toast.error("Pick a start and end date.");
      return;
    }
    if (endDate < startDate) {
      toast.error("End date must be on or after the start date.");
      return;
    }
    try {
      const result = await createRequest.mutateAsync({
        type,
        startDate,
        endDate,
        partialDay,
        reason: reason.trim() || undefined,
      });
      const conflicts = result.departmentConflicts || [];
      toast.success(
        conflicts.length
          ? `Request sent. ${conflicts.length} teammate${conflicts.length === 1 ? "" : "s"} in your department already off.`
          : "Time-off request sent.",
      );
      onOpenChange(false);
      onSubmitted?.();
    } catch (error) {
      toast.error(userErrorMessage(error, "send your time-off request"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Request Time Off</DialogTitle>
          <DialogDescription>
            Send a request to your manager. You can cancel it while it is still pending.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="time-off-type">Type</Label>
            <select
              id="time-off-type"
              value={type}
              onChange={(e) => setType(e.target.value as TimeOffType)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              {TIME_OFF_TYPES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="time-off-start">Start date</Label>
              <Input id="time-off-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="time-off-end">End date</Label>
              <Input id="time-off-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label>Day coverage</Label>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                ["full", "Full day"],
                ["morning", "Morning"],
                ["afternoon", "Afternoon"],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPartialDay(id)}
                  className={`h-8 rounded-lg border text-[11px] font-semibold ${
                    partialDay === id
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "border-border/40 text-muted-foreground hover:bg-muted/40"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="time-off-reason">Note (optional)</Label>
            <textarea
              id="time-off-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              className="rounded-md border border-input bg-background px-3 py-2 text-sm"
              placeholder="Anything your manager should know"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button onClick={submit} disabled={createRequest.isPending}>
            {createRequest.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            Submit request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
