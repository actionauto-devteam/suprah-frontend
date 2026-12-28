"use client";

import * as React from "react";
import { AlertTriangle, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { userErrorMessage } from "@/lib/user-error";
import { useHrShiftMutations, useTimeOffRequests } from "@/hooks/useHrShifts";
import { formatIsoRange, normalizeStatus, timeOffTypeLabel } from "@/lib/hr-shifts";
import { ShiftAvatar, TimeOffStatusPill, conflictSummary } from "@/components/hr/hr-shift-ui";

const FILTERS = ["pending", "approved", "denied", "all"] as const;

export function TimeOffQueueTab({ token }: { token: string }) {
  const [status, setStatus] = React.useState<(typeof FILTERS)[number]>("pending");
  const [departmentId, setDepartmentId] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [notes, setNotes] = React.useState<Record<string, string>>({});
  const { data, isLoading, isError } = useTimeOffRequests(
    { scope: "team", status, departmentId: departmentId || undefined, search: search.trim() || undefined },
    true,
    token,
  );
  const { reviewRequest } = useHrShiftMutations(token);

  const departments = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const request of data?.requests || []) {
      if (request.departmentId) map.set(request.departmentId, request.departmentName || request.departmentId);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [data?.requests]);

  const review = async (id: string, decision: "approved" | "denied") => {
    try {
      await reviewRequest.mutateAsync({ id, decision, reviewNote: notes[id]?.trim() || undefined });
      toast.success(decision === "approved" ? "Request approved." : "Request denied.");
    } catch (error) {
      toast.error(userErrorMessage(error, `${decision === "approved" ? "approve" : "deny"} this request`));
    }
  };

  return (
    <div className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((filter) => (
          <button
            key={filter}
            onClick={() => setStatus(filter)}
            className={`rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wide ${
              status === filter ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "border-border/40 text-muted-foreground"
            }`}
          >
            {filter}
            {data?.counts ? ` ${filter === "all" ? data.counts.all : data.counts[filter]}` : ""}
          </button>
        ))}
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
        <div className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground/50" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search requests" className="h-8 pl-8 text-xs" />
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : isError ? (
        <p className="py-10 text-center text-xs text-muted-foreground">Could not load time-off requests.</p>
      ) : !data?.requests.length ? (
        <p className="py-10 text-center text-xs text-muted-foreground">No requests in this view.</p>
      ) : (
        <div className="space-y-2">
          {data.requests.map((request) => {
            const warning = conflictSummary(request);
            const pending = normalizeStatus(request.status) === "pending";
            return (
              <div key={request.id} className="rounded-2xl border border-border/40 bg-background/40 p-4">
                <div className="flex items-start gap-3">
                  <ShiftAvatar name={request.employeeName} avatarUrl={request.avatarUrl} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold">{request.employeeName}</p>
                      <TimeOffStatusPill status={request.status} />
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {timeOffTypeLabel(request.type)} · {formatIsoRange(request.startDate, request.endDate)}
                      {request.departmentName ? ` · ${request.departmentName}` : ""}
                      {request.partialDay && request.partialDay !== "full" ? ` · ${request.partialDay}` : ""}
                    </p>
                    {request.reason ? <p className="mt-1 text-xs">{request.reason}</p> : null}
                    {warning ? (
                      <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-amber-500/20 bg-amber-500/8 px-2 py-1.5 text-[11px] text-amber-800 dark:text-amber-200">
                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                        Department overlap: {warning}
                      </p>
                    ) : null}
                    {request.reviewedByName || request.reviewNote ? (
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        {request.reviewedByName ? `Reviewed by ${request.reviewedByName}` : "Reviewed"}
                        {request.reviewedAt ? ` · ${new Date(request.reviewedAt).toLocaleString()}` : ""}
                        {request.reviewNote ? ` · ${request.reviewNote}` : ""}
                      </p>
                    ) : null}
                    {pending && data.canManage ? (
                      <div className="mt-3 space-y-2">
                        <Input
                          value={notes[request.id] || ""}
                          onChange={(e) => setNotes((current) => ({ ...current, [request.id]: e.target.value }))}
                          placeholder="Optional manager note"
                          className="h-8 text-xs"
                        />
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => review(request.id, "approved")} disabled={reviewRequest.isPending}>
                            Approve
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => review(request.id, "denied")} disabled={reviewRequest.isPending}>
                            Deny
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
