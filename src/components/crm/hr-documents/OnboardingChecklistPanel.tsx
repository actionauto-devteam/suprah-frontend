"use client";

import * as React from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { PLACEHOLDER_ONBOARDING_CHECKLIST } from "@/lib/employee-documents";
import {
  getOnboardingChecklist,
  updateOnboardingChecklistItem,
  type OnboardingChecklistItem,
} from "@/lib/api/onboarding-packet-v2";

export function OnboardingChecklistPanel({
  token,
  employeeId,
  employeeName,
}: {
  token: string;
  employeeId: string;
  employeeName: string;
}) {
  const [items, setItems] = React.useState<OnboardingChecklistItem[]>(
    PLACEHOLDER_ONBOARDING_CHECKLIST.map((item) => ({ ...item, checked: false })),
  );
  const [placeholder, setPlaceholder] = React.useState(true);

  React.useEffect(() => {
    if (!token || !employeeId) return;
    getOnboardingChecklist(token, employeeId).then((checklist) => {
      if (checklist && checklist.items.length > 0) {
        setItems(checklist.items);
        setPlaceholder(checklist.placeholder);
      } else {
        setItems(PLACEHOLDER_ONBOARDING_CHECKLIST.map((item) => ({ ...item, checked: false })));
        setPlaceholder(true);
      }
    });
  }, [employeeId, token]);

  return (
    <div className="rounded-xl border border-border/40 bg-card p-4" data-testid="onboarding-checklist">
      <p className="text-sm font-semibold">Onboarding checklist · {employeeName}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {placeholder
          ? "Placeholder items until Erik's onboarding process is loaded. Check items off here instead of an outside spreadsheet."
          : "Check each item as this employee is fully onboarded."}
      </p>
      <div className="mt-3 space-y-2">
        {items.map((item) => (
          <label key={item.id} className="flex items-start gap-3 rounded-lg border border-border/30 px-3 py-2 text-sm">
            <Checkbox
              checked={item.checked}
              onCheckedChange={async (value) => {
                const checked = Boolean(value);
                setItems((current) => current.map((row) => (row.id === item.id ? { ...row, checked } : row)));
                if (!placeholder) await updateOnboardingChecklistItem(token, employeeId, item.id, checked);
              }}
              className="mt-0.5"
            />
            <span>
              {item.label}
              {(item.placeholder || placeholder) && (
                <span className="ml-2 text-[10px] font-bold uppercase tracking-wide text-amber-700">Placeholder</span>
              )}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
