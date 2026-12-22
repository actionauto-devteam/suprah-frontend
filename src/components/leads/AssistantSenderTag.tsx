import { Headset } from "lucide-react";
import { cn } from "@/lib/utils";

export function AssistantSenderTag({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 rounded-full bg-sky-500/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300",
        className,
      )}
      title="Sent from an assistant account. It doesn't count as rep credit."
      data-testid="assistant-sender-tag"
    >
      <Headset className="h-2.5 w-2.5" aria-hidden="true" />
      Assistant
    </span>
  );
}
