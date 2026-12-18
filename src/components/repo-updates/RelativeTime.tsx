"use client";

import { format, formatDistance } from "date-fns";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function formatExactTime(value: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return format(date, "MMM d, yyyy 'at' h:mm a");
}

export function RelativeTime({
  value,
  now,
  className,
  prefix,
  withExact = true,
}: {
  value?: string;
  now: Date;
  className?: string;
  prefix?: string;
  withExact?: boolean;
}) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return <span className={className}>{value}</span>;
  }
  const exact = format(date, "MMM d, yyyy 'at' h:mm a");
  const relative = formatDistance(date, now, { addSuffix: true });
  const label = prefix ? `${prefix} ${relative}` : relative;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <time
          dateTime={date.toISOString()}
          className={cn("cursor-default", className)}
          suppressHydrationWarning
        >
          {label}
          {withExact ? (
            <span className="hidden text-muted-foreground/70 sm:inline" suppressHydrationWarning>
              {" "}
              · {exact}
            </span>
          ) : null}
        </time>
      </TooltipTrigger>
      <TooltipContent>{exact}</TooltipContent>
    </Tooltip>
  );
}
