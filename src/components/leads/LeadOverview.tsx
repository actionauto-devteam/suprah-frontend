"use client";

import * as React from "react";
import { Car, Loader2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { AssigneePicker } from "./atomic/AssigneePicker";
import { assigneeIdOf } from "./useConfirmedAssign";
import { VehiclePicker } from "./VehiclePicker";
import { WorkspaceStatusSelect } from "@/components/conversation-workspace/ContactDetailsPanel";
import type { WorkspaceStatusOption } from "@/components/conversation-workspace/workspace-types";
import { useAuth } from "@/providers/AuthProvider";

type OverviewLead = {
  _id?: string;
  status?: string;
  assignedTo?: unknown;
  helperReps?: Array<{ userId: string; name?: string; addedAt?: string }> | null;
  vehicleId?: unknown;
  vehicle?: { year?: string | number; make?: string; model?: string; stock?: string } | null;
};

const labelClass = "text-[10px] font-semibold uppercase tracking-[0.12em]";

export function LeadOverview({
  lead,
  statusOptions,
  onStatusChange,
  onAssign,
  onRemoveHelperRep,
  onPickVehicle,
}: {
  lead: OverviewLead | null | undefined;
  statusOptions: WorkspaceStatusOption[];
  onStatusChange: (status: string) => void;
  onAssign?: (userId: string | null) => Promise<void>;
  onRemoveHelperRep?: (userId: string) => Promise<void>;
  onPickVehicle?: (vehicleId: string) => Promise<void>;
}) {
  const { userId: me } = useAuth();
  const owner = assigneeIdOf(lead?.assignedTo);
  const [taking, setTaking] = React.useState(false);
  const [confirmingRemove, setConfirmingRemove] = React.useState<string | null>(null);
  const [removing, setRemoving] = React.useState(false);
  const helpers = (lead?.helperReps || []).filter((rep) => rep?.userId);
  const addedOn = (value?: string) => {
    const at = value ? new Date(value) : null;
    return at && !Number.isNaN(at.getTime())
      ? at.toLocaleDateString("en-US", { timeZone: "America/Denver", month: "short", day: "numeric" })
      : "";
  };

  const removeHelper = async (userId: string) => {
    if (!onRemoveHelperRep) return;
    setRemoving(true);
    try {
      await onRemoveHelperRep(userId);
      setConfirmingRemove(null);
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(message || "Couldn't remove the second rep. Please try again.");
    } finally {
      setRemoving(false);
    }
  };
  const statusId = React.useId();
  const vehicle = [lead?.vehicle?.year, lead?.vehicle?.make, lead?.vehicle?.model].filter(Boolean).join(" ");
  const stock = String(lead?.vehicle?.stock || "").trim();

  const assignToMe = async () => {
    if (!me || !onAssign) return;
    setTaking(true);
    try {
      await onAssign(me);
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(message || "Couldn't save the assignment. Please try again.");
    } finally {
      setTaking(false);
    }
  };

  return (
    <div
      className="mt-3 grid grid-cols-[86px_minmax(0,1fr)] items-center gap-x-2 gap-y-2 rounded-xl border p-3"
      style={{ borderColor: "var(--border-1)", background: "var(--bg-subtle)" }}
      data-testid="lead-overview"
    >
      <label htmlFor={statusId} className={labelClass} style={{ color: "var(--text-tertiary)" }}>
        Status
      </label>
      <WorkspaceStatusSelect
        id={statusId}
        value={lead?.status || "New"}
        options={statusOptions}
        onChange={onStatusChange}
        className="h-8 px-2"
      />

      <span className={`${labelClass} self-start pt-2.5`} style={{ color: "var(--text-tertiary)" }}>
        Assigned to
      </span>
      <div className="flex min-w-0 flex-col items-start gap-1.5">
        {onAssign ? (
          <AssigneePicker
            key={`${lead?._id || ""}:${owner || ""}`}
            currentAssignedTo={owner}
            onAssign={onAssign}
            className="h-8 w-full min-w-0"
          />
        ) : (
          <span className="truncate text-xs">{owner ? "Assigned" : "Unassigned"}</span>
        )}
        {me && onAssign && owner !== me ? (
          <button
            type="button"
            onClick={() => void assignToMe()}
            disabled={taking}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
            data-testid="overview-assign-to-me"
          >
            {taking ? <Loader2 className="h-3 w-3 animate-spin" /> : <UserPlus className="h-3 w-3" />}
            Assign to me
          </button>
        ) : null}
      </div>

      {helpers.length ? (
        <>
          <span className={`${labelClass} self-start pt-0.5`} style={{ color: "var(--text-tertiary)" }}>
            2nd rep
          </span>
          <div className="flex min-w-0 flex-col items-start gap-1.5">
            {helpers.map((rep) => (
              <div key={rep.userId} className="flex min-w-0 max-w-full flex-col items-start gap-1" data-testid="overview-second-rep">
                <span className="flex min-w-0 max-w-full items-start gap-1.5 text-xs">
                  <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-tertiary)" }} />
                  <span className="min-w-0 break-words font-semibold [overflow-wrap:anywhere]">{rep.name || "Team member"}</span>
                </span>
                <span className="text-[11px] leading-snug" style={{ color: "var(--text-tertiary)" }}>
                  {addedOn(rep.addedAt) ? `Added ${addedOn(rep.addedAt)} after replying to the customer` : "Added after replying to the customer"}
                </span>
                {onRemoveHelperRep ? (
                  confirmingRemove === rep.userId ? (
                    <span className="flex flex-wrap items-center gap-1.5 text-[11px]" data-testid="overview-remove-confirm">
                      <span>Remove {rep.name || "this rep"} from this lead?</span>
                      <button
                        type="button"
                        onClick={() => void removeHelper(rep.userId)}
                        disabled={removing}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-red-500/40 bg-red-500/10 px-2 font-semibold text-red-700 transition hover:bg-red-500/20 disabled:opacity-50 dark:text-red-300"
                        data-testid="overview-remove-yes"
                      >
                        {removing ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                        Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingRemove(null)}
                        disabled={removing}
                        className="inline-flex h-7 items-center rounded-md border px-2 font-semibold transition hover:bg-black/5 disabled:opacity-50 dark:hover:bg-white/5"
                        style={{ borderColor: "var(--border-1)" }}
                      >
                        Keep
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmingRemove(rep.userId)}
                      className="inline-flex h-7 items-center rounded-md border px-2 text-[11px] font-semibold transition hover:bg-black/5 dark:hover:bg-white/5"
                      style={{ borderColor: "var(--border-1)" }}
                      data-testid="overview-remove-second-rep"
                    >
                      Remove 2nd rep
                    </button>
                  )
                ) : null}
              </div>
            ))}
          </div>
        </>
      ) : null}

      <span className={labelClass} style={{ color: "var(--text-tertiary)" }}>
        Vehicle
      </span>
      <div className="flex min-w-0 items-start gap-1.5 text-xs" data-testid="overview-vehicle">
        <Car className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-tertiary)" }} />
        <span className="min-w-0 flex-1 leading-snug [overflow-wrap:anywhere]">
          {vehicle || "No vehicle yet"}
          {stock ? (
            <span className="ml-1 text-[11px]" style={{ color: "var(--text-tertiary)" }}>
              #{stock}
            </span>
          ) : null}
        </span>
        {onPickVehicle ? (
          <span className="shrink-0 pl-1">
            <VehiclePicker
              key={String(lead?._id || "")}
              currentVehicleId={lead?.vehicleId ? String(lead.vehicleId) : null}
              hasVehicle={Boolean(vehicle || stock)}
              onPick={onPickVehicle}
            />
          </span>
        ) : null}
      </div>
    </div>
  );
}
