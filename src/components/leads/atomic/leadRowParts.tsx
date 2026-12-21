import * as React from "react";
import { cn } from "@/lib/utils";
import { STATUS_CONFIG } from "./StatusPill";

export type ActivityTime = string | number | Date | null | undefined;

export type LeadListIdentity = {
  _id?: string;
  firstName?: string;
  lastName?: string;
  senderName?: string;
  email?: string;
  vehicle?: {
    year?: string;
    make?: string;
    model?: string;
  };
};

export const relativeActivity = (value: ActivityTime) => {
  const time = new Date(value || 0).getTime();
  if (!Number.isFinite(time) || time <= 0) return "";
  const minutes = Math.max(0, Math.round((Date.now() - time) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
};

export const shortStoreName = (name: unknown) => {
  const text = typeof name === "string" ? name.trim() : "";
  if (!text) return "";
  return text.split(" - ").pop()?.trim() || text;
};

export const leadVehicle = (lead: LeadListIdentity) =>
  [lead?.vehicle?.year, lead?.vehicle?.make, lead?.vehicle?.model]
    .filter(Boolean)
    .join(" ");

export function AssigneeChip({
  assignedTo,
  splitRep,
  members,
}: {
  assignedTo?: string | null;
  splitRep?: { userId: string; name?: string } | null;
  members: Array<{ _id: string; name: string }>;
}) {
  if (!assignedTo) return null;
  const member = members.find((candidate) => candidate._id === assignedTo);
  if (!member) return null;

  const initials =
    member.name
      .split(" ")
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?";
  const firstName = member.name.split(" ")[0] || member.name;
  const partnerName = splitRep?.userId && splitRep.userId !== assignedTo
    ? members.find((candidate) => candidate._id === splitRep.userId)?.name || splitRep.name || "Team member"
    : "";
  const partnerFirstName = partnerName ? partnerName.split(" ")[0] || partnerName : "";

  return (
    <span
      className={cn(
        "inline-flex min-w-0 shrink items-center gap-1 rounded-full bg-emerald-500/10 py-px pl-px pr-1.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300",
        partnerName ? "max-w-[12rem]" : "max-w-[8rem]",
      )}
      title={partnerName ? `Split deal: ${member.name} and ${partnerName} each get half a sale` : `Assigned to ${member.name}`}
      data-testid={partnerName ? "lead-card-split" : undefined}
    >
      <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[8px] font-bold dark:bg-emerald-400/20">
        {initials}
      </span>
      <span className="truncate">
        <span className="sr-only">Assigned to </span>
        {firstName}
        {partnerFirstName ? ` + ${partnerFirstName} · Split` : ""}
      </span>
    </span>
  );
}

export function StatusDot({ status }: { status?: string }) {
  const config = status ? STATUS_CONFIG[status] : null;
  if (!config) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-1.5 py-px text-[11px] font-medium text-slate-500 dark:border-emerald-400/15 dark:bg-[#143122] dark:text-slate-400">
      <span className={cn("h-1.5 w-1.5 rounded-full", config.dot)} />
      {config.label}
    </span>
  );
}
