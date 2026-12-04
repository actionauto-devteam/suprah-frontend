import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

/** Whether the customer's lead is open or closed in the CRM. */
export function LeadState({ closed }: { closed: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 text-[13px] font-semibold",
        closed ? "border-border bg-muted text-muted-foreground" : "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-300",
      )}
    >
      {closed && <Lock className="size-3" aria-hidden />} {closed ? "Closed" : "Open"}
    </span>
  );
}
