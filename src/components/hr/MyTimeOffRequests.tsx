"use client";

import * as React from "react";
import { CalendarOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { userErrorMessage } from "@/lib/user-error";
import { useHrShiftMutations, useTimeOffRequests } from "@/hooks/useHrShifts";
import { formatIsoRange, normalizeStatus, timeOffTypeLabel } from "@/lib/hr-shifts";
import { TimeOffStatusPill } from "@/components/hr/hr-shift-ui";
import { RequestTimeOffModal } from "@/components/hr/RequestTimeOffModal";

export function MyTimeOffRequests({ token }: { token?: string | null }) {
  const { data, isLoading, refetch } = useTimeOffRequests({ scope: "mine" }, true, token);
  const { cancelRequest } = useHrShiftMutations(token);
  const [open, setOpen] = React.useState(false);

  const cancel = async (id: string) => {
    try {
      await cancelRequest.mutateAsync(id);
      toast.success("Request canceled.");
    } catch (error) {
      toast.error(userErrorMessage(error, "cancel this request"));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold">My requests</p>
          <p className="text-[11px] text-muted-foreground">Track pending, approved, and denied time off.</p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}>
          Request Time Off
        </Button>
      </div>
      {isLoading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : !data?.requests.length ? (
        <div className="rounded-2xl border border-border/40 bg-card px-5 py-10 text-center">
          <CalendarOff className="mx-auto mb-2 size-5 text-muted-foreground/50" />
          <p className="text-sm font-semibold">No time-off requests yet</p>
          <p className="mt-1 text-xs text-muted-foreground">Request PTO, sick time, or a personal day from here.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {data.requests.map((request) => (
            <div key={request.id} className="rounded-2xl border border-border/40 bg-card px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    {timeOffTypeLabel(request.type)} · {formatIsoRange(request.startDate, request.endDate)}
                  </p>
                  <p className="mt-0.5 text-[11px] capitalize text-muted-foreground">
                    {request.partialDay && request.partialDay !== "full" ? `${request.partialDay} · ` : ""}
                    {request.reason || "No note"}
                  </p>
                  {request.reviewNote ? (
                    <p className="mt-1 text-[11px] text-muted-foreground">Manager note: {request.reviewNote}</p>
                  ) : null}
                </div>
                <TimeOffStatusPill status={request.status} />
              </div>
              {normalizeStatus(request.status) === "pending" ? (
                <div className="mt-2 flex justify-end">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={cancelRequest.isPending}
                    onClick={() => cancel(request.id)}
                  >
                    Cancel
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
      <RequestTimeOffModal open={open} onOpenChange={setOpen} token={token} onSubmitted={() => refetch()} />
    </div>
  );
}
