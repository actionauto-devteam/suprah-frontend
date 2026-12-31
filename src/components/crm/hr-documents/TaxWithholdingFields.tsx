"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  applyExclusiveChoice,
  applyW4ComputedValues,
  exclusiveChoiceGroup,
  filingStatusShowsDependents,
  readW4Counts,
  w4FieldKind,
  type DocumentField,
} from "@/lib/employee-documents";

export function TaxWithholdingFields({
  fields,
  allFields,
  values,
  inputClass,
  onChangeValues,
}: {
  fields: DocumentField[];
  allFields: DocumentField[];
  values: Record<string, string>;
  inputClass?: string;
  onChangeValues: (next: Record<string, string>) => void;
}) {
  const filingFields = fields.filter((field) => exclusiveChoiceGroup(field) === "w4-filing-status");
  const counts = readW4Counts(values, allFields);
  const exemptField = fields.find((field) => w4FieldKind(field) === "exempt");
  const multipleJobsField = fields.find((field) => w4FieldKind(field) === "multipleJobs");
  const otherIncomeField = fields.find((field) => w4FieldKind(field) === "otherIncome");
  const deductionsField = fields.find((field) => w4FieldKind(field) === "deductions");
  const extraField = fields.find((field) => w4FieldKind(field) === "extraWithholding");
  const exempt = Boolean(exemptField && values[exemptField.name] === "true");
  const showDependents = !exempt && filingStatusShowsDependents(allFields, values);
  const [showOtherIncome, setShowOtherIncome] = React.useState(Boolean(otherIncomeField && values[otherIncomeField.name]));
  const [showDeductions, setShowDeductions] = React.useState(Boolean(deductionsField && values[deductionsField.name]));
  const [showExtra, setShowExtra] = React.useState(Boolean(extraField && values[extraField.name]));

  const setCounts = (childrenCount: number, otherDependentsCount: number) => {
    onChangeValues(applyW4ComputedValues(allFields, values, childrenCount, otherDependentsCount));
  };

  return (
    <div className="space-y-4" data-testid="tax-withholding-step">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <h3 className="text-base font-bold">Tax Withholding</h3>
          <p className="text-xs text-muted-foreground">
            Info added here is used only for tax purposes and is required by law.
          </p>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          This tells payroll how much federal income tax to take out of each paycheck. Most first jobs can leave the extra boxes blank.
        </p>
      </div>

      {exemptField && (
        <label className="flex items-start gap-3 rounded-xl border border-border/40 px-3 py-3 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={exempt}
            onChange={(event) =>
              onChangeValues({ ...values, [exemptField.name]: event.target.checked ? "true" : "" })
            }
          />
          <span>
            <span className="font-semibold">I am exempt from withholding</span>
            <span className="mt-1 block text-xs text-muted-foreground">
              Only check this if you had no federal tax liability last year and expect none this year. Most people leave this unchecked.
            </span>
          </span>
        </label>
      )}

      {!exempt && filingFields.length > 0 && (
        <fieldset className="space-y-2 rounded-xl border border-border/40 px-3 py-3">
          <legend className="px-1 text-sm font-semibold">Filing status</legend>
          <p className="text-xs text-muted-foreground">Choose the status that matches how you will file your tax return.</p>
          {filingFields.map((option) => {
            const selected = values[option.name] === "true";
            return (
              <label
                key={option.id}
                className={`flex min-h-12 items-center gap-3 rounded-xl border px-3 text-base ${
                  selected ? "border-emerald-400 bg-emerald-500/15 font-semibold text-foreground" : "border-border/50"
                }`}
              >
                <input
                  type="radio"
                  name="w4-filing-status"
                  className="h-4 w-4"
                  checked={selected}
                  onChange={() => onChangeValues(applyExclusiveChoice(allFields, values, option, true))}
                />
                {option.label}
              </label>
            );
          })}
        </fieldset>
      )}

      {showDependents && (
        <div className="space-y-3 rounded-xl border border-border/40 px-3 py-3">
          <div className="space-y-1.5">
            <Label htmlFor="w4-children-count">How many children do you have?</Label>
            <Input
              id="w4-children-count"
              type="number"
              min={0}
              inputMode="numeric"
              className={inputClass}
              value={counts.childrenCount || ""}
              onChange={(event) => setCounts(Number(event.target.value) || 0, counts.otherDependentsCount)}
            />
            <p className="text-xs text-muted-foreground">
              Count children under age 17 who live with you. We fill the official tax credit amounts on the W-4 for you.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="w4-other-dependents">Total amount of other dependents</Label>
            <Input
              id="w4-other-dependents"
              type="number"
              min={0}
              inputMode="numeric"
              className={inputClass}
              value={counts.otherDependentsCount || ""}
              onChange={(event) => setCounts(counts.childrenCount, Number(event.target.value) || 0)}
            />
            <p className="text-xs text-muted-foreground">
              Other dependents are people you support who are not qualifying children, such as a parent or an older child.
            </p>
          </div>
          <div className="rounded-lg bg-muted/30 px-3 py-2 text-sm">
            <p className="font-semibold">Total credits</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Total credits lower the tax taken from your pay. People with children or other dependents usually fill this in. If you have none, leave the counts at zero.
            </p>
            <p className="mt-2 text-sm font-semibold">
              {applyW4ComputedValues(allFields, values, counts.childrenCount, counts.otherDependentsCount)[
                allFields.find((field) => w4FieldKind(field) === "totalCredits")?.name || ""
              ] || "0"}
            </p>
          </div>
        </div>
      )}

      {!exempt && (
        <div className="space-y-3">
          {multipleJobsField && (
            <label className="flex items-start gap-3 rounded-xl border border-border/40 px-3 py-3 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={values[multipleJobsField.name] === "true"}
                onChange={(event) =>
                  onChangeValues({ ...values, [multipleJobsField.name]: event.target.checked ? "true" : "" })
                }
              />
              <span>
                <span className="font-semibold">I have more than one job, or my spouse also works</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  Check this only if that is true. It helps avoid owing tax at the end of the year.
                </span>
              </span>
            </label>
          )}

          {otherIncomeField && (
            <FollowUpAmount
              checked={showOtherIncome}
              onChecked={(checked) => {
                setShowOtherIncome(checked);
                if (!checked) onChangeValues({ ...values, [otherIncomeField.name]: "" });
              }}
              label="I have other income that is not from a job"
              help="Examples are interest or retirement income. Most first-time workers leave this blank."
              field={otherIncomeField}
              value={values[otherIncomeField.name] || ""}
              inputClass={inputClass}
              onChange={(value) => onChangeValues({ ...values, [otherIncomeField.name]: value })}
            />
          )}

          {deductionsField && (
            <FollowUpAmount
              checked={showDeductions}
              onChecked={(checked) => {
                setShowDeductions(checked);
                if (!checked) onChangeValues({ ...values, [deductionsField.name]: "" });
              }}
              label="I want to claim deductions"
              help="Deductions can lower the tax taken from your pay. Most people who take the standard deduction leave this blank."
              field={deductionsField}
              value={values[deductionsField.name] || ""}
              inputClass={inputClass}
              onChange={(value) => onChangeValues({ ...values, [deductionsField.name]: value })}
            />
          )}

          {extraField && (
            <FollowUpAmount
              checked={showExtra}
              onChecked={(checked) => {
                setShowExtra(checked);
                if (!checked) onChangeValues({ ...values, [extraField.name]: "" });
              }}
              label="I want extra tax withheld from each paycheck"
              help="Extra withholding is an additional dollar amount taken from each check. Leave this blank unless you want more tax withheld."
              field={extraField}
              value={values[extraField.name] || ""}
              inputClass={inputClass}
              onChange={(value) => onChangeValues({ ...values, [extraField.name]: value })}
            />
          )}
        </div>
      )}
    </div>
  );
}

function FollowUpAmount({
  checked,
  onChecked,
  label,
  help,
  field,
  value,
  inputClass,
  onChange,
}: {
  checked: boolean;
  onChecked: (checked: boolean) => void;
  label: string;
  help: string;
  field: DocumentField;
  value: string;
  inputClass?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-2 rounded-xl border border-border/40 px-3 py-3">
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1" checked={checked} onChange={(event) => onChecked(event.target.checked)} />
        <span>
          <span className="font-semibold">{label}</span>
          <span className="mt-1 block text-xs text-muted-foreground">{help}</span>
        </span>
      </label>
      {checked && (
        <div className="space-y-1.5">
          <Label htmlFor={`field-${field.id}`}>{field.label}</Label>
          <Input
            id={`field-${field.id}`}
            type="number"
            inputMode="decimal"
            className={inputClass}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
      )}
    </div>
  );
}
