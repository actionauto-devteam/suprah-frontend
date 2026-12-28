"use client";

import { useRepSlots } from "@/hooks/useRepSlots";
import { cn } from "@/lib/utils";

export function LimitedInboxHint({ searching = false, className, testId = "limited-inbox-hint" }: { searching?: boolean; className?: string; testId?: string }) {
  const { limitedInbox } = useRepSlots();
  if (!limitedInbox || searching) return null;
  return (
    <p className={cn("text-[11px] leading-snug text-muted-foreground [overflow-wrap:anywhere]", className)} data-testid={testId}>
      You see your leads, leads with no sales rep, and leads where the customer has waited 1 hour or more for a reply. Search a name or phone to find any customer.
    </p>
  );
}
