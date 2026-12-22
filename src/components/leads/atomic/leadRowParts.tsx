import * as React from "react";
import { Globe } from "lucide-react";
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

const FORMER_MEMBER = "Former team member";

const firstNameOf = (name: string) => name.split(" ")[0] || name;

export function AssigneeChip({
  assignedTo,
  splitRep,
  onlineRep,
  members,
}: {
  assignedTo?: string | null;
  splitRep?: { userId: string; name?: string } | null;
  onlineRep?: string | null;
  members: Array<{ _id: string; name: string }>;
}) {
  if ((!assignedTo && !onlineRep) || members.length === 0) return null;
  const salesMember = assignedTo ? members.find((candidate) => candidate._id === assignedTo) : undefined;
  const onlineMember = onlineRep ? members.find((candidate) => candidate._id === onlineRep) : undefined;
  const salesName = assignedTo ? salesMember?.name || FORMER_MEMBER : "";
  const onlineName = onlineRep ? onlineMember?.name || FORMER_MEMBER : "";
  const salesShort = salesMember ? firstNameOf(salesMember.name) : salesName;
  const onlineShort = onlineMember ? firstNameOf(onlineMember.name) : onlineName;

  const initials = salesMember
    ? salesMember.name
      .split(" ")
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
    : "?";
  const partnerName = assignedTo && splitRep?.userId && splitRep.userId !== assignedTo
    ? members.find((candidate) => candidate._id === splitRep.userId)?.name || splitRep.name || "Team member"
    : "";
  const partnerFirstName = partnerName ? firstNameOf(partnerName) : "";
  const title = [
    salesName
      ? partnerName
        ? `Sales rep: ${salesName}. Split deal: ${salesName} and ${partnerName} each get half a sale`
        : `Sales rep: ${salesName}`
      : "",
    onlineName ? `Online rep: ${onlineName}` : "",
  ].filter(Boolean).join(". ");

  return (
    <span className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1" title={title}>
      {salesName ? (
        <span
          className={cn(
            "inline-flex min-w-0 shrink items-center gap-1 rounded-full bg-emerald-500/10 py-px pl-px pr-1.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300",
            partnerName ? "max-w-[12rem]" : "max-w-[8rem]",
          )}
          data-testid="lead-card-sales-rep"
        >
          <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[8px] font-bold dark:bg-emerald-400/20">
            {initials}
          </span>
          <span className="truncate">
            <span className="sr-only">Sales rep: </span>
            {salesShort}
            {partnerFirstName ? <span data-testid="lead-card-split">{` + ${partnerFirstName} · Split`}</span> : null}
          </span>
        </span>
      ) : null}
      {onlineName ? (
        <span
          className="inline-flex min-h-[18px] min-w-0 max-w-[7rem] shrink items-center gap-1 rounded-full bg-violet-500/10 py-px pl-1 pr-1.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-400/10 dark:text-violet-300"
          data-testid="lead-card-online-rep"
        >
          <Globe className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">
            <span className="sr-only">Online rep: </span>
            {onlineShort}
          </span>
        </span>
      ) : null}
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
