"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/api/leadIntake";
import {
  FOLLOW_UPS_KEY,
  createFollowUp,
  deleteFollowUp,
  followUpDueLabel,
  listFollowUps,
  markFollowUpDone,
  type FollowUpPreset,
} from "@/lib/api/leadFollowUps";
import { MDT_TZ, todayStrMDT } from "@/lib/timezone";
import { cn } from "@/lib/utils";

type Choice = FollowUpPreset | "custom";

function denverHour(): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: MDT_TZ, hour: "2-digit", hourCycle: "h23" }).format(new Date()));
}

export function useLeadFollowUps(leadId: string | undefined) {
  return useQuery({
    queryKey: [...FOLLOW_UPS_KEY, "lead", leadId],
    enabled: Boolean(leadId),
    queryFn: ({ signal }) => listFollowUps({ leadId, status: "open", limit: 20 }, signal),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

export function RemindMeDialog({
  open,
  onOpenChange,
  leadId,
  leadName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leadId: string;
  leadName: string;
}) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useLeadFollowUps(leadId);
  const [choice, setChoice] = React.useState<Choice>("1h");
  const [when, setWhen] = React.useState("");
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");
  const [laterToday, setLaterToday] = React.useState(true);

  React.useEffect(() => {
    if (!open) return;
    setChoice("1h");
    setWhen(`${todayStrMDT(1)}T09:00`);
    setNote("");
    setError("");
    setLaterToday(denverHour() < 16);
  }, [open]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: FOLLOW_UPS_KEY });

  const save = async () => {
    if (choice === "custom" && !when) {
      setError("Pick a day and time.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const created = await createFollowUp({
        leadId,
        ...(choice === "custom" ? { dueLocal: when } : { preset: choice }),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      await refresh();
      onOpenChange(false);
      toast.success(`Reminder set for ${followUpDueLabel(created.dueAt)}`);
    } catch (err) {
      setError(errorMessage(err, "Couldn't set the reminder. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  const finish = async (id: string, remove: boolean) => {
    setBusyId(id);
    setError("");
    try {
      if (remove) await deleteFollowUp(id);
      else await markFollowUpDone(id);
      await refresh();
    } catch (err) {
      setError(errorMessage(err, "Couldn't change the reminder. Please try again."));
    } finally {
      setBusyId(null);
    }
  };

  const options: Array<{ value: Choice; label: string; hint: string }> = [
    { value: "1h", label: "In 1 hour", hint: "" },
    ...(laterToday ? [{ value: "later_today" as Choice, label: "Later today", hint: "5:00 PM" }] : []),
    { value: "tomorrow_morning", label: "Tomorrow morning", hint: "9:00 AM" },
    { value: "custom", label: "Pick a time", hint: "" },
  ];
  const mine = data?.items || [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="z-[120] w-[calc(100vw-1rem)] sm:max-w-md max-h-[90dvh] overflow-y-auto"
        overlayClassName="z-[120]"
        data-testid="remind-me-dialog"
      >
        <DialogHeader>
          <DialogTitle>Remind me</DialogTitle>
          <DialogDescription>
            Suprah sends you a notification about {leadName} at the time you pick. Tapping it opens this lead. Only you see your reminders.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="When">
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={choice === option.value}
              onClick={() => setChoice(option.value)}
              className={cn(
                "flex min-h-11 flex-col items-start justify-center rounded-lg border px-3 py-1.5 text-left text-[13px] font-semibold transition",
                choice === option.value
                  ? "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-slate-200 text-slate-700 hover:border-emerald-400 dark:border-emerald-400/20 dark:text-slate-200",
              )}
              data-testid={`remind-me-${option.value}`}
            >
              {option.label}
              {option.hint && <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">{option.hint}</span>}
            </button>
          ))}
        </div>

        {choice === "custom" && (
          <label className="block text-[12px] text-slate-500 dark:text-slate-400">
            Day and time (Utah time)
            <input
              type="datetime-local"
              value={when}
              min={`${todayStrMDT(0)}T00:00`}
              onChange={(event) => setWhen(event.target.value)}
              className="mt-1 block h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] text-slate-800 outline-none focus:border-emerald-400 dark:border-emerald-400/20 dark:bg-[#0a1410] dark:text-slate-100"
              data-testid="remind-me-when"
            />
          </label>
        )}

        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={500}
          rows={2}
          placeholder="Note for yourself (optional)"
          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[13px] outline-none focus:border-emerald-400 dark:border-emerald-400/20 dark:bg-[#0a1410]"
          data-testid="remind-me-note"
        />

        {error && <p className="text-[12px] text-red-500">{error}</p>}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="h-9 rounded-lg px-3 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
            data-testid="remind-me-save"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Set reminder
          </button>
        </div>

        {(isLoading || mine.length > 0) && (
          <div className="border-t border-slate-100 pt-3 dark:border-emerald-400/10" data-testid="remind-me-list">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Your reminders on this lead
            </p>
            {isLoading ? (
              <p className="flex items-center gap-1.5 text-[12px] text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
              </p>
            ) : (
              <ul className="space-y-1.5">
                {mine.map((item) => (
                  <li key={item.id} className="flex items-start gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-white/5">
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-[12px] font-semibold", item.overdue ? "text-red-600 dark:text-red-400" : "text-slate-700 dark:text-slate-200")}>
                        {item.overdue ? "Due " : ""}
                        {followUpDueLabel(item.dueAt)}
                      </p>
                      {item.note && <p className="text-[12px] text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">{item.note}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => void finish(item.id, false)}
                      disabled={busyId === item.id}
                      className="flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[12px] font-semibold text-emerald-700 hover:bg-emerald-500/10 disabled:opacity-60 dark:text-emerald-300"
                      title="Mark as done"
                      data-testid="remind-me-done"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Done
                    </button>
                    <button
                      type="button"
                      onClick={() => void finish(item.id, true)}
                      disabled={busyId === item.id}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/10 hover:text-red-500 disabled:opacity-60"
                      title="Delete reminder"
                      aria-label="Delete reminder"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
