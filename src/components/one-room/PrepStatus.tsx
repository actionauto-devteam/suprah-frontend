"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Wrench } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { roomRequest, type RoomPrep } from "@/lib/one-room";
import { fmtShortDateTimeMDT } from "@/lib/timezone";
import { userErrorMessage } from "@/lib/user-error";

/** Whether a vehicle is ready for its appointment. Lot techs confirm it here, once. */
export function PrepStatus({ prep, vehicle, canConfirm }: { prep: RoomPrep; vehicle: string; canConfirm: boolean }) {
  const queryClient = useQueryClient();
  const confirm = useMutation({
    mutationFn: () => roomRequest(`/prep/${prep.id}/ready`, "post"),
    onSuccess: () => toast.success(`${vehicle} is ready. Everyone on this visit was told.`),
    onError: (error) => toast.error(userErrorMessage(error, "mark this vehicle ready")),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["one-room"] }),
  });

  if (prep.status === "ready") {
    return (
      <p className="flex items-start gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="mt-px size-3.5 shrink-0" aria-hidden />
        <span>
          Ready for appointment
          {prep.readyAt && <span className="block font-normal text-muted-foreground">{[prep.readyBy, fmtShortDateTimeMDT(prep.readyAt)].filter(Boolean).join(", ")}</span>}
        </span>
      </p>
    );
  }
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
        <Wrench className="size-3.5 shrink-0" aria-hidden /> Needs prep
      </p>
      {canConfirm && (
        <Button
          className="h-11 w-full bg-emerald-700 text-white hover:bg-emerald-800 md:h-9"
          onClick={() => confirm.mutate()}
          disabled={confirm.isPending}
          aria-label={`Ready for Appointment: ${vehicle}`}
        >
          {confirm.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCircle2 aria-hidden />}
          Ready for Appointment
        </Button>
      )}
    </div>
  );
}
