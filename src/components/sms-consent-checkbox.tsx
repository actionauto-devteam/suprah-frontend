"use client";

import * as React from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

export function SmsConsentCheckbox({
  id,
  checked,
  onCheckedChange,
  text,
  className,
  textClassName,
}: {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  text: string;
  className?: string;
  textClassName?: string;
}) {
  return (
    <label
      htmlFor={id}
      className={cn("flex cursor-pointer items-start gap-2.5", className)}
    >
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(value) => onCheckedChange(value === true)}
        className="mt-0.5"
        data-testid="sms-consent-checkbox"
      />
      <span
        className={cn(
          "min-w-0 text-[12px] leading-snug text-muted-foreground [overflow-wrap:anywhere]",
          textClassName,
        )}
      >
        {text}
      </span>
    </label>
  );
}
