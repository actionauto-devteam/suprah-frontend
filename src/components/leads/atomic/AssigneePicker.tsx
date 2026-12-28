"use client";

import * as React from "react";
import { Check, Search, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useTeamMembers } from "@/hooks/useTeamPulse";
import { useAuth } from "@/providers/AuthProvider";
import { cn } from "@/lib/utils";

interface AssigneePickerProps {
  currentAssignedTo?: string | null;
  onAssign: (userId: string | null) => void | Promise<void>;
  disabled?: boolean;
  className?: string;
  excludeIds?: Array<string | null | undefined>;
  hideQuickActions?: boolean;
  emptyLabel?: string;
  triggerLabel?: string;
  errorMessage?: string;
  testId?: string;
  ariaLabel?: string;
  memberFilter?: (memberId: string) => boolean;
  selfAllowed?: boolean;
}

export function AssigneePicker({
  currentAssignedTo,
  onAssign,
  disabled,
  className,
  excludeIds,
  hideQuickActions,
  emptyLabel = "Unassigned",
  triggerLabel,
  errorMessage = "Couldn't save the assignment. Please try again.",
  testId,
  ariaLabel,
  memberFilter,
  selfAllowed = true,
}: AssigneePickerProps) {
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const { data: teamMembers = [], isSuccess: teamLoaded } = useTeamMembers();
  const { userId: currentUserId } = useAuth();
  const excluded = (excludeIds || []).filter(Boolean).join(",");
  const members = React.useMemo(
    () => {
      const skip = new Set(excluded ? excluded.split(",") : []);
      return [...teamMembers]
        .filter((member) => !skip.has(member._id) && (!memberFilter || memberFilter(member._id)))
        .sort((a, b) =>
          String(a.name || a.email || "").localeCompare(String(b.name || b.email || ""), "en", { sensitivity: "base" })
        );
    },
    [teamMembers, excluded, memberFilter]
  );

  const currentMember = React.useMemo(
    () => teamMembers.find((member) => member._id === currentAssignedTo),
    [teamMembers, currentAssignedTo]
  );
  const currentLabel = currentAssignedTo
    ? currentMember?.name || (teamLoaded ? "Former team member" : "Team member")
    : emptyLabel;

  const needle = query.trim().replace(/\s+/g, " ").toLowerCase();
  const shownMembers = React.useMemo(
    () =>
      needle
        ? members.filter((member) =>
            `${member.name || ""} ${member.email || ""}`.replace(/\s+/g, " ").toLowerCase().includes(needle)
          )
        : members,
    [members, needle]
  );

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery("");
  };

  const handlePick = async (userId: string | null) => {
    if ((userId || null) === (currentAssignedTo || null)) {
      handleOpenChange(false);
      return;
    }
    setSaving(true);
    try {
      await onAssign(userId);
      handleOpenChange(false);
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(message || errorMessage);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          data-testid={testId}
          aria-label={ariaLabel}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md border border-border bg-transparent px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted/60 disabled:opacity-50",
            className
          )}
        >
          <UserRound className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{triggerLabel || currentLabel}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="z-200 w-64 p-1.5" align="start">
        <div className="relative mb-1.5">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search team…"
            aria-label="Search team members"
            autoComplete="off"
            className="h-8 w-full rounded-md border border-border bg-transparent pl-7 pr-2 text-[16px] text-foreground outline-none placeholder:text-muted-foreground focus:border-primary max-lg:h-11 md:text-xs"
            data-testid="assignee-search"
          />
        </div>
        <div className="max-h-64 overflow-y-auto">
          {!needle && currentUserId && selfAllowed && !hideQuickActions ? (
            <button
              type="button"
              onClick={() => void handlePick(currentUserId)}
              disabled={saving}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted max-lg:min-h-11",
                currentAssignedTo === currentUserId && "bg-muted font-semibold"
              )}
            >
              <span>Assign to me</span>
              {currentAssignedTo === currentUserId ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
            </button>
          ) : null}

          {!needle && currentAssignedTo && !hideQuickActions ? (
            <button
              type="button"
              onClick={() => void handlePick(null)}
              disabled={saving}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-muted-foreground hover:bg-muted max-lg:min-h-11"
            >
              <X className="h-3.5 w-3.5 shrink-0" />
              Unassign
            </button>
          ) : null}

          {!needle && !hideQuickActions ? <div className="my-1 border-t border-border" /> : null}

          {shownMembers.map((member) => (
            <button
              key={member._id}
              type="button"
              onClick={() => void handlePick(member._id)}
              disabled={saving}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted max-lg:min-h-11",
                currentAssignedTo === member._id && "bg-muted font-semibold"
              )}
            >
              <span className="truncate">{member.name}</span>
              {currentAssignedTo === member._id ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
            </button>
          ))}

          {members.length === 0 ? (
            <p className="px-2 py-2 text-xs text-muted-foreground">No team members found</p>
          ) : shownMembers.length === 0 ? (
            <p className="px-2 py-2 text-xs text-muted-foreground" data-testid="assignee-search-empty">
              No one matches &quot;{query.trim()}&quot;
            </p>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
