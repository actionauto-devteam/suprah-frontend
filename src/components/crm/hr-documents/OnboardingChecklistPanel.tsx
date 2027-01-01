"use client";

import * as React from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { formatDocDate, PLACEHOLDER_ONBOARDING_CHECKLIST } from "@/lib/employee-documents";
import {
  getOnboardingChecklist,
  listOnboardingChecklists,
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
  const [checklistId, setChecklistId] = React.useState("");
  const [items, setItems] = React.useState<OnboardingChecklistItem[]>(
    PLACEHOLDER_ONBOARDING_CHECKLIST.map((item) => ({ ...item, checked: false })),
  );
  const [placeholder, setPlaceholder] = React.useState(true);

  React.useEffect(() => {
    if (!token || !employeeId) return;
    listOnboardingChecklists(token, { employeeId }).then(async (list) => {
      const match = list[0];
      if (!match) {
        setChecklistId("");
        setItems(PLACEHOLDER_ONBOARDING_CHECKLIST.map((item) => ({ ...item, checked: false })));
        setPlaceholder(true);
        return;
      }
      const detail = (await getOnboardingChecklist(token, match.id)) || match;
      setChecklistId(detail.id);
      setItems(detail.items);
      setPlaceholder(detail.items.length === 0);
    });
  }, [employeeId, token]);

  return (
    <div className="rounded-xl border border-border/40 bg-card p-4" data-testid="onboarding-checklist">
      <p className="text-sm font-semibold">Onboarding checklist · {employeeName}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {placeholder
          ? "Placeholder items until a completed packet starts this employee's checklist. Check items off here instead of an outside spreadsheet."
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
                if (!placeholder && checklistId) {
                  const updated = await updateOnboardingChecklistItem(token, checklistId, item.id, checked);
                  if (updated) setItems(updated.items);
                }
              }}
              className="mt-0.5"
            />
            <span>
              {item.label}
              {item.description ? <span className="mt-0.5 block text-xs text-muted-foreground">{item.description}</span> : null}
              {item.dueDate ? <span className="mt-0.5 block text-xs text-muted-foreground">Due {formatDocDate(item.dueDate)}</span> : null}
              {(item.placeholder || placeholder) && (
                <span className="ml-2 text-[10px] font-bold uppercase tracking-wide text-amber-700">Placeholder</span>
              )}
              {item.needsReview && (
                <span className="ml-2 text-[10px] font-bold uppercase tracking-wide text-amber-700">Needs review</span>
              )}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
