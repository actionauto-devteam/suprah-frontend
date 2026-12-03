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
import { useTeamMembers } from "@/hooks/useTeamPulse";
import { LEAD_STATUS_CATEGORIES } from "@/lib/leadStatus";

type OverviewLead = {
  _id?: string;
  status?: string;
  assignedTo?: unknown;
  splitRep?: { userId: string; name?: string; markedAt?: string; markedBy?: { userId?: string; name?: string } | null } | null;
  vehicleId?: unknown;
  vehicle?: { year?: string | number; make?: string; model?: string; stock?: string } | null;
};

const labelClass = "text-[10px] font-semibold uppercase tracking-[0.12em]";

export function LeadOverview({
  lead,
  statusOptions,
  onStatusChange,
  onAssign,
  onSplit,
  canManageSplit,
  onPickVehicle,
}: {
  lead: OverviewLead | null | undefined;
  statusOptions: WorkspaceStatusOption[];
  onStatusChange: (status: string) => void;
  onAssign?: (userId: string | null) => Promise<void>;
  onSplit?: (userId: string | null) => Promise<void>;
  canManageSplit?: boolean;
  onPickVehicle?: (vehicleId: string) => Promise<void>;
}) {
  const { userId: me } = useAuth();
  const { data: teamMembers = [] } = useTeamMembers();
  const owner = assigneeIdOf(lead?.assignedTo);
  const [taking, setTaking] = React.useState(false);
  const [confirmingRemove, setConfirmingRemove] = React.useState(false);
  const [removing, setRemoving] = React.useState(false);
  const split = lead?.splitRep?.userId ? lead.splitRep : null;
  const sold = LEAD_STATUS_CATEGORIES.Sold.includes(String(lead?.status || ""));
  const isOwner = Boolean(me) && Boolean(owner) && owner === me;
  const canEditSplit = Boolean(onSplit) && Boolean(owner) && (Boolean(canManageSplit) || (isOwner && !sold));
  const ownerName = teamMembers.find((member) => member._id === owner)?.name || "";
  const partnerName = split?.name || teamMembers.find((member) => member._id === split?.userId)?.name || "Team member";
  const markedOn = (() => {
    const at = split?.markedAt ? new Date(split.markedAt) : null;
    return at && !Number.isNaN(at.getTime())
      ? at.toLocaleDateString("en-US", { timeZone: "America/Denver", month: "short", day: "numeric" })
      : "";
  })();
  const markedLine = [markedOn ? `Marked ${markedOn}` : "", split?.markedBy?.name ? `by ${split.markedBy.name}` : ""].filter(Boolean).join(" ");

  const removeSplit = async () => {
    if (!onSplit) return;
    setRemoving(true);
    try {
      await onSplit(null);
      setConfirmingRemove(false);
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(message || "Couldn't remove the split. Please try again.");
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
          <span className="truncate text-xs">{owner ? ownerName || "Assigned" : "Unassigned"}</span>
        )}
        {!onAssign && sold ? (
          <span className="text-[11px] leading-snug" style={{ color: "var(--text-tertiary)" }} data-testid="overview-assign-locked">
            Ask a manager to change the rep on a sold lead.
          </span>
        ) : null}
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

      {split || canEditSplit || (onSplit && canManageSplit && !owner) || (onSplit && isOwner && sold) ? (
        <>
          <span className={`${labelClass} self-start pt-0.5`} style={{ color: "var(--text-tertiary)" }}>
            Split deal
          </span>
          <div className="flex min-w-0 max-w-full flex-col items-start gap-1.5" data-testid="overview-split">
            {split ? (
              <>
                <span className="flex min-w-0 max-w-full items-start gap-1.5 text-xs">
                  <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-tertiary)" }} />
                  <span className="min-w-0 break-words font-semibold [overflow-wrap:anywhere]" data-testid="overview-split-name">{partnerName}</span>
                </span>
                <span className="text-[11px] leading-snug [overflow-wrap:anywhere]" style={{ color: "var(--text-tertiary)" }}>
                  {ownerName ? `${ownerName} and ${partnerName} each get half a sale` : "Each rep gets half a sale"}
                </span>
                {markedLine ? (
                  <span className="text-[11px] leading-snug [overflow-wrap:anywhere]" style={{ color: "var(--text-tertiary)" }}>
                    {markedLine}
                  </span>
                ) : null}
                {canEditSplit && onSplit ? (
                  confirmingRemove ? (
                    <span className="flex flex-wrap items-center gap-1.5 text-[11px]" data-testid="overview-split-remove-confirm">
                      <span>Remove the split? {ownerName || "The main rep"} gets the full sale.</span>
                      <button
                        type="button"
                        onClick={() => void removeSplit()}
                        disabled={removing}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-red-500/40 bg-red-500/10 px-2 font-semibold text-red-700 transition hover:bg-red-500/20 disabled:opacity-50 max-lg:h-11 dark:text-red-300"
                        data-testid="overview-split-remove-yes"
                      >
                        {removing ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                        Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingRemove(false)}
                        disabled={removing}
                        className="inline-flex h-7 items-center rounded-md border px-2 font-semibold transition hover:bg-black/5 disabled:opacity-50 max-lg:h-11 dark:hover:bg-white/5"
                        style={{ borderColor: "var(--border-1)" }}
                      >
                        Keep
                      </button>
                    </span>
                  ) : (
                    <span className="flex flex-wrap items-center gap-1.5">
                      <AssigneePicker
                        key={`split:${lead?._id || ""}:${split.userId}`}
                        currentAssignedTo={split.userId}
                        excludeIds={[owner]}
                        hideQuickActions
                        triggerLabel="Change"
                        errorMessage="Couldn't save the split deal. Please try again."
                        onAssign={onSplit}
                        className="h-7 max-lg:h-11"
                        testId="overview-split-change"
                      />
                      <button
                        type="button"
                        onClick={() => setConfirmingRemove(true)}
                        className="inline-flex h-7 items-center rounded-md border px-2 text-[11px] font-semibold transition hover:bg-black/5 max-lg:h-11 dark:hover:bg-white/5"
                        style={{ borderColor: "var(--border-1)" }}
                        data-testid="overview-split-remove"
                      >
                        Remove split
                      </button>
                    </span>
                  )
                ) : null}
                {!canEditSplit && isOwner && sold && onSplit ? (
                  <span className="text-[11px] leading-snug" style={{ color: "var(--text-tertiary)" }}>
                    Ask a manager to change the split on a sold lead.
                  </span>
                ) : null}
              </>
            ) : canEditSplit && onSplit ? (
              <AssigneePicker
                key={`split:${lead?._id || ""}:none`}
                currentAssignedTo={null}
                excludeIds={[owner]}
                hideQuickActions
                emptyLabel="Split with…"
                errorMessage="Couldn't save the split deal. Please try again."
                onAssign={onSplit}
                className="h-7 max-lg:h-11"
                testId="overview-split-with"
              />
            ) : (
              <span className="text-[11px] leading-snug" style={{ color: "var(--text-tertiary)" }}>
                {owner ? "Ask a manager to split a sold lead." : "Assign the lead first to split it."}
              </span>
            )}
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
